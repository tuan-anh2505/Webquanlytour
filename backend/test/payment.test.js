const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'payment-tests-customer-secret-with-thirty-two-bytes';
process.env.INTERNAL_JWT_SECRET = 'payment-tests-operations-secret-with-thirty-two-bytes';
process.env.NODE_ENV = 'test';
process.env.PAYMENT_MODE = 'mock';
process.env.PAYMENT_WEBHOOK_SECRET = 'payment-tests-webhook-secret-with-thirty-two-bytes';
const pool = require('../src/config/db');
const Booking = require('../src/models/BookingModel');
const bookingService = require('../src/services/bookingService');
const service = require('../src/services/paymentService');
const validate = require('../src/validators/paymentValidator');
const { getPaymentConfig } = require('../src/config/payment');

/** Repository giả mô phỏng khóa/commit; không kết nối hay ghi MySQL hiện hữu. */
function fixture(t, overrides = {}) {
    // Kiểm thử thanh toán tách riêng outbox; notification.test kiểm tra gửi thư và transaction.
    t.mock.method(require('../src/models/NotificationModel'), 'enqueue', async () => {});
    const ctx = {
        now: '2027-03-01 07:00:00', tour: { id: '1', status: 'active' },
        schedule: { id: '2', status: 'open', departure_date: '2027-03-02 08:00:00' },
        booking: { id: '3', customer_id: '10', booking_code: 'BK-test', status: 'pending', currency: 'VND', total_price: '100.01', hold_expires_at: '2027-03-01 07:15:00', ...overrides }
    };
    const state = { ctx, payments: [], refunds: [], confirms: 0, releases: 0, commits: 0, refundRequests: 0, inserts: 0 };
    function joined(payment) {
        return { ...payment, customer_id: ctx.booking.customer_id, booking_code: ctx.booking.booking_code, booking_status: ctx.booking.status, hold_expires_at: ctx.booking.hold_expires_at, booking_total: ctx.booking.total_price, booking_currency: ctx.booking.currency, server_now: ctx.now };
    }
    t.mock.method(pool, 'query', async (sql, params) => {
        if (sql.includes('FROM payments p JOIN bookings b') && sql.includes('p.payment_reference=?')) {
            const item = state.payments.find((payment) => payment.payment_reference === params[0]);
            return [item && (params.length < 2 || String(params[1]) === ctx.booking.customer_id) ? [joined(item)] : []];
        }
        if (sql.includes('FROM refunds WHERE payment_id=?')) return [state.refunds.filter((refund) => refund.payment_id === params[0]).map((refund) => ({ ...refund }))];
        throw new Error(`Truy vấn pool chưa được giả lập: ${sql}`);
    });
    ctx.connection = {
        async query(sql, params) {
            if (sql.startsWith('INSERT INTO audit_logs')) return [{ insertId: 1 }];
            if (sql.startsWith('SELECT * FROM payments WHERE booking_id=')) return [state.payments.filter((payment) => payment.booking_id === params[0] && ['processing', 'success'].includes(payment.status)).sort((a, b) => Number(b.status === 'success') - Number(a.status === 'success')).map((row) => ({ ...row }))];
            if (sql.startsWith('SELECT * FROM payments WHERE payment_reference=')) return [state.payments.filter((payment) => payment.payment_reference === params[0] && payment.booking_id === params[1]).map((row) => ({ ...row }))];
            if (sql.startsWith('SELECT id FROM payments WHERE payment_gateway=')) return [state.payments.filter((payment) => payment.payment_gateway === params[0] && payment.provider_transaction_id === params[1] && payment.id !== params[2]).map((row) => ({ ...row }))];
            if (/^SELECT id(?:,amount,currency)? FROM payments WHERE booking_id=/.test(sql)) return [state.payments.filter((payment) => payment.booking_id === params[0] && payment.status === 'success' && payment.id !== params[1]).map((row) => ({ ...row }))];
            if (sql.startsWith('INSERT INTO payments')) {
                state.inserts++;
                const [bookingId, reference, gateway, amount, currency] = params.length === 5 ? params : [...params.slice(0, 2), 'mock', ...params.slice(2)];
                state.payments.push({ id: String(state.payments.length + 1), booking_id: bookingId, payment_reference: reference, payment_gateway: gateway, amount, currency, status: 'processing', provider_transaction_id: null, created_at: ctx.now });
                return [{ insertId: state.payments.length }];
            }
            if (sql.startsWith("UPDATE payments SET status='failed',provider_transaction_id=")) {
                const payment = state.payments.find(item => item.id === params[1]);
                assert.equal(payment.status, 'processing');
                Object.assign(payment, { status: 'failed', provider_transaction_id: params[0], paid_at: null });
                return [{ affectedRows: 1 }];
            }
            if (sql.startsWith('UPDATE payments SET')) {
                const payment = state.payments.find((item) => item.id === params[3]);
                Object.assign(payment, { status: params[0], provider_transaction_id: params[1], paid_at: params[0] === 'success' ? ctx.now : null });
                return [{ affectedRows: 1 }];
            }
            if (sql.startsWith('SELECT * FROM refunds')) return [state.refunds.filter((refund) => refund.payment_id === params[0]).map((refund) => ({ ...refund }))];
            if (sql.startsWith('SELECT amount FROM refunds')) return [state.refunds.filter((refund) => refund.payment_id === params[0] && refund.status === 'success').map((refund) => ({ amount: refund.amount }))];
            if (sql.startsWith('UPDATE refunds SET')) {
                const refund = state.refunds.find((item) => item.id === params[2]);
                Object.assign(refund, { status: 'success', provider_refund_id: params[0], reason: params[1], processed_at: ctx.now });
                return [{ affectedRows: 1 }];
            }
            throw new Error(`Truy vấn transaction chưa được giả lập: ${sql}`);
        }
    };
    let queue = Promise.resolve();
    t.mock.method(Booking, 'withLockedBooking', (id, work) => {
        const result = queue.then(async () => {
            if (String(id) !== ctx.booking.id) throw Object.assign(new Error('Không tìm thấy booking.'), { status: 404 });
            const value = await work(ctx); state.commits++; return value;
        });
        queue = result.catch(() => {});
        return result;
    });
    t.mock.method(bookingService, 'expireLocked', async () => {
        if (ctx.booking.status === 'pending' && (ctx.booking.hold_expires_at <= ctx.now || ctx.schedule.departure_date <= ctx.now || ctx.schedule.status === 'cancelled')) {
            ctx.booking.status = 'expired'; state.releases++; return true;
        }
        return false;
    });
    t.mock.method(bookingService, 'confirmLocked', async () => {
        assert.ok(state.payments.some((payment) => payment.status === 'success' && payment.amount === ctx.booking.total_price));
        ctx.booking.status = 'confirmed'; state.confirms++; return ctx.booking;
    });
    t.mock.method(Booking, 'requestRefundLocked', async (context, payment, reason) => {
        state.refundRequests++;
        const existing = state.refunds.find((refund) => refund.payment_id === payment.id);
        if (existing) return existing;
        const refund = { id: String(state.refunds.length + 1), payment_id: payment.id, amount: payment.amount, reason, status: 'requested' };
        state.refunds.push(refund); return refund;
    });
    state.addPayment = (overrides = {}) => {
        const payment = { id: String(state.payments.length + 1), booking_id: ctx.booking.id, payment_reference: `PAY-fixture-${state.payments.length + 1}`, payment_gateway: 'mock', amount: ctx.booking.total_price, currency: 'VND', status: 'processing', provider_transaction_id: null, ...overrides };
        state.payments.push(payment); return payment;
    };
    state.event = (payment, overrides = {}) => Buffer.from(JSON.stringify({ payment_reference: payment.payment_reference, provider_transaction_id: 'mock-provider-1', gateway: 'mock', amount: String(payment.amount), currency: payment.currency, status: 'success', ...overrides }));
    return state;
}

const SANDBOX_TMN = 'TESTV200';
const SANDBOX_SECRET = 'vnpay-fixture-secret-for-test-only';
const SANDBOX_ORIGIN = 'https://test.example';

function vnpayFixture(t) {
    const settings = { PAYMENT_MODE: 'vnpay-sandbox', VNPAY_TMN_CODE: SANDBOX_TMN, VNPAY_HASH_SECRET: SANDBOX_SECRET, VNPAY_PUBLIC_ORIGIN: SANDBOX_ORIGIN };
    const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
    Object.assign(process.env, settings);
    t.after(() => {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });
    return fixture(t, { total_price: '2690000.00' });
}

function signedVnpay(reference, overrides = {}) {
    const params = {
        vnp_Amount: '269000000', vnp_BankCode: 'NCB', vnp_OrderInfo: 'Thanh toan dat tour BK-test',
        vnp_ResponseCode: '00', vnp_TmnCode: SANDBOX_TMN, vnp_TransactionNo: '1703289984',
        vnp_TransactionStatus: '00', vnp_TxnRef: reference, ...overrides
    };
    const canonical = Object.keys(params).sort().map(key => `${key}=${encodeURIComponent(params[key]).replaceAll('%20', '+')}`).join('&');
    return { ...params, vnp_SecureHash: createHmac('sha512', SANDBOX_SECRET).update(canonical).digest('hex') };
}

function manualQrFixture(t) {
    const settings = { PAYMENT_MODE: 'manual-qr', QR_IMAGE_URL: '/images/checkout/qr-chuyen-khoan.png',
        QR_BANK_NAME: 'Ngân hàng kiểm thử', QR_ACCOUNT_NAME: 'Đơn vị kiểm thử', QR_ACCOUNT_NUMBER: '0012345678' };
    const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
    Object.assign(process.env, settings);
    t.after(() => {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key]; else process.env[key] = value;
        }
    });
    return fixture(t, { total_price: '2690000.00' });
}

test('QR riêng chỉ hiện cho chủ đơn còn giữ chỗ, giữ đúng giá và dùng lại mã chuyển khoản', async t => {
    const state = manualQrFixture(t);
    await assert.rejects(service.create('3', '19', 'qr'), { status: 404 });
    const first = await service.create('3', '10', 'qr');
    const second = await service.create('3', '10', 'qr');
    assert.deepEqual(first, second);
    assert.equal(state.inserts, 1);
    assert.match(first.payment_reference, /^QR[A-F0-9]{32}$/);
    assert.equal(first.transfer.memo, first.payment_reference);
    assert.equal(first.amount, '2690000.00');
    assert.equal((await service.detail(first.payment_reference, { operator: true })).transfer, undefined);
    await assert.rejects(service.simulate(first.payment_reference, '10', 'success'), { status: 503 });
    state.ctx.now = state.ctx.booking.hold_expires_at;
    assert.equal((await service.detail(first.payment_reference, { customerId: '10' })).transfer, undefined);
});

test('đối soát QR kiểm tra số tiền và ghi nhận đúng một lần', async t => {
    const state = manualQrFixture(t);
    const row = state.addPayment({ payment_gateway: 'manual-qr' });
    const evidence = validate.reconciliation({ bank_transaction_id: 'Bank-2027/01', amount: '2690000', verified: true });
    assert.throws(() => validate.reconciliation({ bank_transaction_id: 'ABC', amount: '2690000', verified: false }), { status: 400 });
    await assert.rejects(service.reconcileManual(row.payment_reference, { ...evidence, amount: '100' }, '11'), { status: 409 });
    const result = await service.reconcileManual(row.payment_reference, evidence, '11');
    assert.equal(result.bank_transaction_id, 'BANK-2027/01');
    assert.equal(result.booking.status, 'confirmed');
    await service.reconcileManual(row.payment_reference, evidence, '11');
    assert.equal(state.confirms, 1);
    const second = state.addPayment({ payment_gateway: 'manual-qr' });
    await assert.rejects(service.reconcileManual(second.payment_reference, evidence, '11'), { status: 409 });
});

test('khoản QR phát hiện sau hạn tạo yêu cầu hoàn, giữ trạng thái hết hạn', async t => {
    const state = manualQrFixture(t);
    const row = state.addPayment({ payment_gateway: 'manual-qr' });
    state.ctx.now = state.ctx.booking.hold_expires_at;
    const result = await service.reconcileManual(row.payment_reference, { provider_transaction_id: 'BANK-LATE', amount: '2690000' }, '11');
    assert.equal(result.booking.status, 'expired');
    assert.equal(result.refunds[0].status, 'requested');
    assert.equal(state.confirms, 0);
});

test('API đối soát QR yêu cầu phiên vận hành và riêng quyền ghi nhận', async t => {
    const state = manualQrFixture(t);
    const payment = state.addPayment({ payment_gateway: 'manual-qr' });
    const User = require('../src/models/UserModel');
    const { getPortalConfig } = require('../src/config/authPortal');
    t.mock.method(User, 'findById', async id => ({ id, status: 'active', role: id === '10' ? 'customer' : 'staff' }));
    t.mock.method(User, 'permissionsFor', async id => id === '12' ? ['payments.read', 'payments.reconcile'] : ['payments.read']);
    t.mock.method(require('../src/models/AuditModel'), 'record', async () => {});
    const server = require('../src/app').listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/api/manage/payments/${payment.payment_reference}/reconcile`;
    function submit(id, portal) {
        const config = getPortalConfig(portal);
        const token = jwt.sign({ portal }, config.secret, { subject: id, issuer: config.issuer, audience: config.audience, expiresIn: '1h' });
        return fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ bank_transaction_id: 'BANK-HTTP', amount: '2690000', verified: true }) });
    }
    assert.equal((await submit('10', 'customer')).status, 401);
    assert.equal((await submit('11', 'operations')).status, 403);
    assert.equal((await submit('12', 'operations')).status, 200);
    assert.equal(state.confirms, 1);
});

test('Sandbox khóa số tiền và hạn giữ chỗ, ký URL VNPAY và tái sử dụng cùng lần thanh toán', async t => {
    const state = vnpayFixture(t);
    await assert.rejects(service.createVnpayCheckout('3', '19', '127.0.0.1'), { status: 404 });
    await assert.rejects(service.create('3', '10'), { status: 503 });
    const results = await Promise.all([service.createVnpayCheckout('3', '10', '::ffff:127.0.0.1'), service.createVnpayCheckout('3', '10', '::1')]);
    assert.deepEqual(results[0], results[1]);
    assert.equal(state.inserts, 1);
    assert.equal(state.payments[0].payment_gateway, 'vnpay-sandbox');
    const url = new URL(results[0].checkout_url);
    assert.equal(url.origin + url.pathname, 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
    assert.equal(url.searchParams.get('vnp_Amount'), '269000000');
    assert.equal(url.searchParams.get('vnp_CreateDate'), '20270301070000');
    assert.equal(url.searchParams.get('vnp_ExpireDate'), '20270301071500');
    assert.equal(url.searchParams.get('vnp_TxnRef'), results[0].payment_reference);
    assert.equal(url.searchParams.get('vnp_ReturnUrl'), `${SANDBOX_ORIGIN}/api/payments/vnpay/return`);
    const [canonical, signature] = url.search.slice(1).split('&vnp_SecureHash=');
    assert.match(canonical, /vnp_OrderInfo=Thanh\+toan\+dat\+tour\+BK-test/);
    assert.equal(signature, createHmac('sha512', SANDBOX_SECRET).update(canonical).digest('hex'));
});

test('Return VNPAY chỉ điều hướng; IPN đối chiếu chữ ký, merchant, số tiền rồi xác nhận đúng một lần', async t => {
    const state = vnpayFixture(t);
    const { payment_reference: reference } = await service.createVnpayCheckout('3', '10', '127.0.0.1');
    const event = signedVnpay(reference);
    assert.equal(await service.vnpayReturnPath(event), `/payments/${reference}`);
    assert.equal(state.payments[0].status, 'processing');
    await assert.rejects(service.processVnpayIpn({ ...event, vnp_Amount: '10000' }), { rspCode: '97' });
    await assert.rejects(service.processVnpayIpn({ ...event, vnp_Amount: [event.vnp_Amount, event.vnp_Amount] }), { rspCode: '97' });
    await assert.rejects(service.processVnpayIpn(signedVnpay(reference, { vnp_TmnCode: 'OTHERV20' })), { rspCode: '97' });
    await assert.rejects(service.processVnpayIpn(signedVnpay(reference, { vnp_Amount: '10000' })), { rspCode: '04' });
    assert.equal((await service.processVnpayIpn(event)).replayed, false);
    assert.equal((await service.processVnpayIpn(event)).replayed, true);
    assert.equal(state.confirms, 1);
    assert.equal(state.payments[0].status, 'success');
});

test('IPN đến sau khi hết hạn không xác nhận lại booking và chỉ tạo một yêu cầu hoàn thử nghiệm', async t => {
    const state = vnpayFixture(t);
    const { payment_reference: reference } = await service.createVnpayCheckout('3', '10', '127.0.0.1');
    state.ctx.now = '2027-03-01 07:15:01';
    const event = signedVnpay(reference);
    await service.processVnpayIpn(event);
    await service.processVnpayIpn(event);
    assert.equal(state.ctx.booking.status, 'expired');
    assert.equal(state.confirms, 0);
    assert.equal(state.refundRequests, 1);
    assert.equal(state.releases, 1);
});

test('Express gắn Sandbox đúng tuyến và chỉ IPN hợp lệ thay đổi trạng thái booking', async t => {
    const state = vnpayFixture(t);
    const User = require('../src/models/UserModel');
    const { getPortalConfig } = require('../src/config/authPortal');
    t.mock.method(User, 'findById', async id => ({ id, status: 'active', role: 'customer' }));
    const server = require('../src/app').listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}/api/payments/vnpay`;
    const config = getPortalConfig('customer');
    function checkout(id, body = {}) {
        const token = id ? jwt.sign({ portal: 'customer' }, config.secret, { subject: id, issuer: config.issuer, audience: config.audience, expiresIn: '1h' }) : '';
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        return fetch(`${base}/bookings/3`, { method: 'POST', headers, body: JSON.stringify(body) });
    }
    assert.equal((await checkout()).status, 401);
    assert.equal((await checkout('19')).status, 404);
    assert.equal((await checkout('10', { amount: '10000' })).status, 400);
    const opened = await checkout('10');
    assert.equal(opened.status, 201);
    const { data } = await opened.json();
    const query = new URLSearchParams(signedVnpay(data.payment_reference));
    const returned = await fetch(`${base}/return?${query}`, { redirect: 'manual' });
    assert.equal(returned.status, 303);
    assert.equal(returned.headers.get('Location'), `/payments/${data.payment_reference}`);
    assert.equal(state.confirms, 0);
    const ipn = await fetch(`${base}/ipn?${query}`);
    assert.equal(ipn.status, 200);
    assert.deepEqual(await ipn.json(), { RspCode: '00', Message: 'Confirm Success' });
    const repeated = await fetch(`${base}/ipn?${query}`);
    assert.equal((await repeated.json()).RspCode, '02');
    const invalid = await fetch(`${base}/ipn?${query}&vnp_Amount=1`);
    assert.equal((await invalid.json()).RspCode, '97');
    assert.equal(state.confirms, 1);
});

test('webhook xác minh chữ ký, body nguyên bản và timestamp chống giả mạo', () => {
    const body = Buffer.from(JSON.stringify({ payment_reference: 'PAY-a', provider_transaction_id: 'tx-a', gateway: 'mock', amount: '100.01', currency: 'VND', status: 'success' }));
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = service.signWebhook(body, timestamp);
    assert.equal(service.verifyWebhook(body, signature, timestamp).amount, '100.01');
    for (const candidate of [undefined, signature.replace(/.$/, (value) => value === '0' ? '1' : '0'), service.signWebhook(body, timestamp - 301), service.signWebhook(body, timestamp + 301)]) {
        assert.throws(() => service.verifyWebhook(body, candidate, timestamp), { status: 401 });
    }
    assert.throws(() => service.verifyWebhook(Buffer.from(body.toString() + ' '), signature, timestamp), { status: 401 });
    assert.throws(() => service.verifyWebhook({}, signature, timestamp), { status: 400 });
});

test('lần gọi tạo payment lặp/đồng thời dùng cùng giao dịch và giá snapshot của booking', async (t) => {
    const state = fixture(t);
    const [first, second] = await Promise.all([service.create('3', '10'), service.create('3', '10')]);
    assert.equal(state.inserts, 1);
    assert.equal(first.payment_reference, second.payment_reference);
    assert.equal(first.amount, '100.01');
    assert.equal(first.checkout_path, `/payments/${first.payment_reference}`);
    assert.equal(first.mode, 'mock');
    assert.equal(first.payment_method, null);
});

test('giữ phương thức đã chọn khi đọc lại giao dịch và khi hai tab chọn khác nhau', async (t) => {
    const state = fixture(t);
    const original = await service.create('3', '10', 'qr');
    const resumed = await service.create('3', '10', 'visa');
    assert.equal(state.inserts, 1);
    assert.equal(resumed.payment_reference, original.payment_reference);
    assert.equal(resumed.payment_method, 'qr');
    assert.equal(resumed.payment_gateway, 'mock');

    await service.simulate(original.payment_reference, '10', 'failed');
    const retry = await service.create('3', '10', 'momo');
    assert.notEqual(retry.payment_reference, original.payment_reference);
    assert.equal(retry.payment_method, 'momo');
});

test('đổi phương thức giữ nguyên thời hạn và chặn yêu cầu từ phiên cũ', async t => {
    const state = fixture(t);
    const first = await service.create('3', '10', 'qr');
    const changed = await service.changeMethod(first.payment_reference, '10', 'bank');
    assert.notEqual(changed.payment_reference, first.payment_reference);
    assert.equal(changed.payment_method, 'bank');
    assert.equal(changed.amount, first.amount);
    assert.equal(changed.booking.hold_expires_at, first.booking.hold_expires_at);
    assert.equal(state.payments.filter(payment => payment.status === 'processing').length, 1);
    assert.equal(state.releases, 0);

    const replaced = await service.detail(first.payment_reference, { customerId: '10' });
    assert.equal(replaced.replaced, true);
    assert.equal(Object.hasOwn(replaced, 'provider_transaction_id'), false);
    await assert.rejects(service.simulate(first.payment_reference, '10', 'success'), { status: 409 });
    const staleWebhook = state.event(replaced);
    await assert.rejects(service.processWebhook(staleWebhook, service.signWebhook(staleWebhook)), { status: 409 });
    assert.equal(state.confirms, 0);
    assert.equal((await service.simulate(changed.payment_reference, '10', 'success')).booking.status, 'confirmed');
    await assert.rejects(service.changeMethod(changed.payment_reference, '10', 'visa'), { status: 409 });
});

test('hai yêu cầu đổi trên cùng phiên chỉ có một hiệu lực và gửi lại cùng lựa chọn trả kết quả đã lưu', async t => {
    const state = fixture(t);
    const initial = await service.create('3', '10', 'qr');
    const same = await service.changeMethod(initial.payment_reference, '10', 'qr');
    assert.equal(same.payment_reference, initial.payment_reference);
    const results = await Promise.allSettled([
        service.changeMethod(initial.payment_reference, '10', 'momo'),
        service.changeMethod(initial.payment_reference, '10', 'visa')
    ]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
    const changed = results.find(result => result.status === 'fulfilled').value;
    const retry = await service.changeMethod(initial.payment_reference, '10', changed.payment_method);
    assert.equal(retry.payment_reference, changed.payment_reference);
    assert.equal(state.inserts, 2);
});

test('chỉ chủ đặt chỗ đổi được phương thức khi còn hạn', async t => {
    const state = fixture(t);
    const initial = await service.create('3', '10', 'qr');
    await assert.rejects(service.changeMethod(initial.payment_reference, '11', 'bank'), { status: 404 });
    state.ctx.now = state.ctx.booking.hold_expires_at;
    await assert.rejects(service.changeMethod(initial.payment_reference, '10', 'bank'), { status: 409 });
    assert.equal(state.ctx.booking.status, 'expired');
    assert.equal(state.releases, 1);
    assert.equal(state.inserts, 1);
});

test('sai chủ sở hữu hoặc booking miễn phí không được tạo giao dịch', async (t) => {
    const state = fixture(t, { total_price: '0.00' });
    await assert.rejects(service.create('3', 'other-customer'), { status: 404 });
    await assert.rejects(service.create('3', '10'), { status: 409 });
    assert.equal(state.inserts, 0);
});

test('gọi thanh toán sau hạn giữ chỗ vẫn commit hết hạn và không tạo payment', async (t) => {
    const state = fixture(t, { hold_expires_at: '2027-03-01 06:59:59' });
    await assert.rejects(service.create('3', '10'), { status: 409 });
    assert.equal(state.ctx.booking.status, 'expired');
    assert.equal(state.releases, 1);
    assert.equal(state.commits, 1);
    assert.equal(state.inserts, 0);
});

test('webhook success xác nhận đúng một lần; replay và failure sau success không hạ cấp', async (t) => {
    const state = fixture(t);
    const payment = state.addPayment();
    const body = state.event(payment);
    assert.equal((await service.processWebhook(body, service.signWebhook(body))).replayed, false);
    assert.equal(state.ctx.booking.status, 'confirmed');
    assert.equal(payment.status, 'success');
    assert.equal((await service.processWebhook(body, service.signWebhook(body))).replayed, true);
    const failed = state.event(payment, { status: 'failed' });
    assert.equal((await service.processWebhook(failed, service.signWebhook(failed))).replayed, true);
    assert.equal(payment.status, 'success');
    assert.equal(state.confirms, 1);
    assert.equal(state.refunds.length, 0);
});

test('sai số tiền/currency hoặc provider ID trùng bị từ chối trước khi ghi nhận thành công', async (t) => {
    const state = fixture(t), payment = state.addPayment();
    const wrongAmount = state.event(payment, { amount: '100.02' });
    await assert.rejects(service.processWebhook(wrongAmount, service.signWebhook(wrongAmount)), { status: 409 });
    const wrongCurrency = state.event(payment, { currency: 'USD' });
    await assert.rejects(service.processWebhook(wrongCurrency, service.signWebhook(wrongCurrency)), { status: 400 });
    state.addPayment({ booking_id: 'other-booking', provider_transaction_id: 'mock-provider-1', status: 'success' });
    const duplicateId = state.event(payment);
    await assert.rejects(service.processWebhook(duplicateId, service.signWebhook(duplicateId)), { status: 409 });
    assert.equal(payment.status, 'processing');
    assert.equal(state.confirms, 0);
});

test('webhook thành công đến muộn trả chỗ và yêu cầu hoàn tiền, không hồi sinh booking', async (t) => {
    const state = fixture(t, { hold_expires_at: '2027-03-01 06:59:59' }), payment = state.addPayment();
    const body = state.event(payment);
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(payment.status, 'success');
    assert.equal(state.ctx.booking.status, 'expired');
    assert.equal(state.releases, 1);
    assert.equal(state.confirms, 0);
    assert.equal(state.refunds[0].status, 'requested');
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(state.refunds.length, 1);
    assert.equal(state.releases, 1);
});

test('payment đến sau hủy booking cũng yêu cầu hoàn tiền, không xác nhận lại', async (t) => {
    const state = fixture(t, { status: 'cancelled' }), payment = state.addPayment();
    const body = state.event(payment);
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(state.ctx.booking.status, 'cancelled');
    assert.equal(payment.status, 'success');
    assert.equal(state.refunds.length, 1);
    assert.equal(state.confirms, 0);
});

test('booking đã xác nhận/hoàn thành thủ công nhận khoản tiền đầu tiên mà không tạo hoàn tiền', async (t) => {
    for (const status of ['confirmed', 'completed']) {
        await t.test(status, async (nested) => {
            const state = fixture(nested, { status }), payment = state.addPayment();
            const body = state.event(payment);
            await service.processWebhook(body, service.signWebhook(body));
            assert.equal(payment.status, 'success');
            assert.equal(state.ctx.booking.status, status);
            assert.equal(state.confirms, 0);
            assert.equal(state.refunds.length, 0);
        });
    }
});

test('khoản cũ đã hoàn toàn bộ không khiến khoản trả hợp lệ mới bị coi là trả trùng', async (t) => {
    const state = fixture(t, { status: 'confirmed' });
    const original = state.addPayment({ status: 'success', provider_transaction_id: 'old-provider' });
    state.refunds.push({ id: '1', payment_id: original.id, amount: original.amount, status: 'success' });
    const payment = state.addPayment(), body = state.event(payment);
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(payment.status, 'success');
    assert.equal(state.refunds.length, 1);
    assert.equal(state.refundRequests, 0);
});

test('trả tiền lần hai cho booking đã thanh toán tạo yêu cầu hoàn khoản trùng', async (t) => {
    const state = fixture(t, { status: 'confirmed' });
    state.addPayment({ status: 'success', provider_transaction_id: 'original-provider' });
    const extra = state.addPayment();
    const body = state.event(extra);
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(extra.status, 'success');
    assert.equal(state.ctx.booking.status, 'confirmed');
    assert.match(state.refunds[0].reason, /^\[DUPLICATE_PAYMENT\]/);
    assert.equal(state.confirms, 0);
});

test('failed giữ booking pending để thử lại và retry tạo payment mới sau thất bại', async (t) => {
    const state = fixture(t), payment = state.addPayment();
    const body = state.event(payment, { status: 'failed' });
    await service.processWebhook(body, service.signWebhook(body));
    assert.equal(payment.status, 'failed');
    assert.equal(state.ctx.booking.status, 'pending');
    const retry = await service.create('3', '10');
    assert.notEqual(retry.payment_reference, payment.payment_reference);
    assert.equal(retry.status, 'processing');
});

test('mô phỏng dùng cùng pipeline ký/xác minh và khách khác không đọc/thanh toán được', async (t) => {
    const state = fixture(t), payment = state.addPayment();
    await assert.rejects(service.detail(payment.payment_reference, { customerId: '11' }), { status: 404 });
    await assert.rejects(service.simulate(payment.payment_reference, '11', 'success'), { status: 404 });
    const result = await service.simulate(payment.payment_reference, '10', 'success');
    assert.equal(result.status, 'success');
    assert.equal(result.booking.status, 'confirmed');
    assert.equal(Object.hasOwn(result, 'provider_transaction_id'), false);
});

test('hai tab mô phỏng đồng thời cùng một payment nhận kết quả ổn định, không tạo giao dịch lạ', async (t) => {
    const state = fixture(t), payment = state.addPayment();
    const [first, second] = await Promise.all([
        service.simulate(payment.payment_reference, '10', 'success'),
        service.simulate(payment.payment_reference, '10', 'success')
    ]);
    assert.equal(first.status, 'success');
    assert.equal(second.status, 'success');
    assert.equal(state.confirms, 1);
    assert.equal(state.refunds.length, 0);
});

test('xác nhận hoàn mock cần requested có sẵn, đúng trạng thái booking và không vượt tiền gốc', async (t) => {
    const state = fixture(t, { status: 'cancelled' });
    const payment = state.addPayment({ status: 'success' });
    await assert.rejects(service.approveRefund(payment.payment_reference), { status: 409 });
    state.refunds.push({ id: '1', payment_id: payment.id, amount: '100.02', status: 'requested', reason: 'Khách hủy.' });
    await assert.rejects(service.approveRefund(payment.payment_reference), { status: 409 });
    state.refunds[0].amount = '100.01';
    const result = await service.approveRefund(payment.payment_reference, 'Đã kiểm tra yêu cầu.');
    assert.equal(result.refunds[0].status, 'success');
    assert.match(state.refunds[0].provider_refund_id, /^mock-refund-/);
    const firstId = state.refunds[0].provider_refund_id;
    await service.approveRefund(payment.payment_reference);
    assert.equal(state.refunds[0].provider_refund_id, firstId);
});

test('không hoàn tiền cho booking confirmed thông thường; khoản trùng cần kiểm tra giao dịch gốc', async (t) => {
    const state = fixture(t, { status: 'confirmed' }), payment = state.addPayment({ status: 'success' });
    state.refunds.push({ id: '1', payment_id: payment.id, amount: payment.amount, status: 'requested', reason: 'Yêu cầu thủ công.' });
    await assert.rejects(service.approveRefund(payment.payment_reference), { status: 409 });
    state.refunds[0].reason = '[DUPLICATE_PAYMENT] Khoản trả trùng.';
    await assert.rejects(service.approveRefund(payment.payment_reference), { status: 409 });
    state.addPayment({ status: 'success', provider_transaction_id: 'original-provider' });
    assert.equal((await service.approveRefund(payment.payment_reference)).refunds[0].status, 'success');
});

test('không hoàn khoản bảo đảm cuối khi khoản success khác đã hoàn toàn bộ hoặc một phần', async (t) => {
    const state = fixture(t, { status: 'confirmed' });
    const original = state.addPayment({ status: 'success', provider_transaction_id: 'original-provider' });
    const duplicate = state.addPayment({ status: 'success', provider_transaction_id: 'second-provider' });
    const prior = { id: '1', payment_id: original.id, amount: original.amount, status: 'success' };
    state.refunds.push(prior, { id: '2', payment_id: duplicate.id, amount: duplicate.amount, status: 'requested', reason: '[DUPLICATE_PAYMENT] Khoản trả trùng.' });
    await assert.rejects(service.approveRefund(duplicate.payment_reference), { status: 409 });
    prior.amount = '1.00';
    await assert.rejects(service.approveRefund(duplicate.payment_reference), { status: 409 });
    assert.equal(state.refunds[1].status, 'requested');
});

test('hai khoản hoàn duplicate đã yêu cầu không thể cùng lấy hết tiền bảo đảm booking', async (t) => {
    const state = fixture(t, { status: 'confirmed' });
    const first = state.addPayment({ status: 'success', provider_transaction_id: 'first-provider' });
    const second = state.addPayment({ status: 'success', provider_transaction_id: 'second-provider' });
    state.refunds.push(
        { id: '1', payment_id: first.id, amount: first.amount, status: 'requested', reason: '[DUPLICATE_PAYMENT] Request 1.' },
        { id: '2', payment_id: second.id, amount: second.amount, status: 'requested', reason: '[DUPLICATE_PAYMENT] Request 2.' }
    );
    await service.approveRefund(first.payment_reference);
    await assert.rejects(service.approveRefund(second.payment_reference), { status: 409 });
    assert.deepEqual(state.refunds.map((refund) => refund.status), ['success', 'requested']);
});

test('hoàn mock hỗ trợ lịch sử hoàn một phần và bỏ qua khoản failed, không tạo yêu cầu mới', async (t) => {
    const state = fixture(t, { status: 'cancelled', total_price: '100.00' });
    const payment = state.addPayment({ status: 'success' });
    state.refunds.push(
        { id: '1', payment_id: payment.id, amount: '40.00', status: 'success', reason: 'Đã hoàn một phần.' },
        { id: '2', payment_id: payment.id, amount: '100.00', status: 'failed', reason: 'Lần lỗi không chuyển tiền.' },
        { id: '3', payment_id: payment.id, amount: '60.00', status: 'requested', reason: 'Phần còn lại.' }
    );
    await service.approveRefund(payment.payment_reference);
    assert.deepEqual(state.refunds.map((refund) => refund.status), ['success', 'failed', 'success']);
    assert.equal(state.refunds.length, 3);
    assert.equal(state.refundRequests, 0);
    const completedId = state.refunds[2].provider_refund_id;
    await service.approveRefund(payment.payment_reference);
    assert.equal(state.refunds[2].provider_refund_id, completedId);
});

test('production luôn tắt mock dù cấu hình yêu cầu bật, không tạo hoặc hoàn tiền giả', async (t) => {
    const previousMode = process.env.NODE_ENV, previousPayment = process.env.PAYMENT_MODE;
    process.env.NODE_ENV = 'production'; process.env.PAYMENT_MODE = 'mock';
    t.after(() => { if (previousMode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousMode; if (previousPayment === undefined) delete process.env.PAYMENT_MODE; else process.env.PAYMENT_MODE = previousPayment; });
    assert.equal(getPaymentConfig().mode, 'disabled');
    await assert.rejects(service.create('3', '10'), { status: 503 });
    await assert.rejects(service.approveRefund('PAY-test'), { status: 503 });
    assert.throws(() => service.signWebhook(Buffer.from('{}')), { status: 503 });
});

test('validator chặn giá/trạng thái booking từ client và tính tiền bằng BigInt chính xác', () => {
    for (const method of ['bank', 'momo', 'visa', 'qr']) assert.equal(validate.create({ method }), method);
    assert.equal(validate.create({}), null);
    assert.throws(() => validate.create({ method: 'cash' }), { status: 400 });
    assert.throws(() => validate.create({ method: 'visa', card_number: '123' }), { status: 400 });
    assert.equal(validate.cents('9999999999.99'), 999999999999n);
    assert.throws(() => validate.simulation({ outcome: 'success', amount: '1' }), { status: 400 });
    assert.throws(() => validate.refund({ amount: 1 }), { status: 400 });
    assert.throws(() => validate.listQuery({ page: ['1'] }), { status: 400 });
    for (const invalid of ['1e3', '-1', '0.001', '10000000000']) assert.throws(() => validate.cents(invalid), { status: 400 });
});

test('HTTP giữ scope/ownership, raw webhook và Staff permissions ở đúng lớp router', async (t) => {
    const state = fixture(t);
    const payment = state.addPayment({ payment_reference: 'PAY-QR-00000000-0000-4000-a000-000000000000' });
    const User = require('../src/models/UserModel');
    const { getPortalConfig } = require('../src/config/authPortal');
    let permissions = [];
    t.mock.method(User, 'findById', async (id) => ({ id, status: 'active', role: id === '20' ? 'staff' : 'customer' }));
    t.mock.method(User, 'permissionsFor', async () => permissions);
    const routes = require('../src/routes/paymentRoutes');
    const app = express();
    app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '64kb' }), routes.webhookRouter);
    app.use(express.json());
    app.use('/api/payments', routes.customerRouter);
    app.use('/api/manage/payments', routes.manageRouter);
    app.use((error, req, res, next) => res.status(error.status || 500).json({ message: error.message }));
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    t.after(() => new Promise((resolve) => server.close(resolve)));
    function auth(id, portal) {
        const config = getPortalConfig(portal);
        return { Authorization: `Bearer ${jwt.sign({ portal }, config.secret, { subject: id, issuer: config.issuer, audience: config.audience, expiresIn: '1h' })}` };
    }
    assert.equal((await fetch(`${base}/payments/${payment.payment_reference}`)).status, 401);
    assert.equal((await fetch(`${base}/payments/${payment.payment_reference}`, { headers: auth('20', 'operations') })).status, 401);
    assert.equal((await fetch(`${base}/payments/${payment.payment_reference}`, { headers: auth('11', 'customer') })).status, 404);
    assert.equal((await fetch(`${base}/manage/payments/${payment.payment_reference}`, { headers: auth('20', 'operations') })).status, 403);
    permissions = ['payments.read'];
    assert.equal((await fetch(`${base}/manage/payments/${payment.payment_reference}`, { headers: auth('20', 'operations') })).status, 200);
    function switchMethod(actorId, body) {
        return fetch(`${base}/payments/${payment.payment_reference}/method`, {
            method: 'PATCH', headers: { ...auth(actorId, 'customer'), 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
    }
    assert.equal((await switchMethod('11', { method: 'bank' })).status, 404);
    assert.equal((await switchMethod('10', {})).status, 400);
    assert.equal((await switchMethod('10', { method: 'bank', amount: '1' })).status, 400);
    const unchanged = await switchMethod('10', { method: 'qr' });
    assert.equal(unchanged.status, 200);
    assert.equal((await unchanged.json()).data.payment_reference, payment.payment_reference);
    const badForm = await fetch(`${base}/payments/${payment.payment_reference}/simulate`, { method: 'POST', headers: { ...auth('10', 'customer'), 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome: 'success', amount: '1' }) });
    assert.equal(badForm.status, 400);
    const raw = state.event(payment);
    const webhook = await fetch(`${base}/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Payment-Signature': service.signWebhook(raw) }, body: raw });
    assert.equal(webhook.status, 200);
    assert.equal(state.ctx.booking.status, 'confirmed');
});
