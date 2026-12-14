const { hkdfSync, randomUUID } = require('node:crypto');

const MOCK_PAYMENT_METHODS = Object.freeze(['bank', 'momo', 'visa', 'qr']);
const VNPAY_SANDBOX_MODE = 'vnpay-sandbox';
const TEST_PAYMENT_GATEWAYS = Object.freeze(['mock', VNPAY_SANDBOX_MODE]);
// Dấu hai chấm nằm ngoài tập ký tự hợp lệ của mã giao dịch do webhook gửi.
const REPLACED_PREFIX = 'mock-replaced:';

/** Lưu lựa chọn vào mã tham chiếu nội bộ. Cổng đối soát vẫn là mock. */
function createMockReference(method) {
    const prefix = method ? `PAY-${method.toUpperCase()}` : 'PAY';
    return `${prefix}-${randomUUID()}`;
}

/** Giao dịch cũ và giao dịch từ cổng thật không có phương thức mô phỏng. */
function mockPaymentMethod(payment) {
    if (payment.payment_gateway !== 'mock') return null;
    const match = /^PAY-(BANK|MOMO|VISA|QR)-[0-9a-f-]{36}$/.exec(payment.payment_reference);
    return match ? match[1].toLowerCase() : null;
}

/** Lưu mã phiên mới trên giao dịch mô phỏng cũ để nhận biết việc đổi và lần gửi lại. */
function mockReplacementMarker(reference) {
    return REPLACED_PREFIX + reference;
}

function mockReplacementReference(payment) {
    if (payment?.payment_gateway !== 'mock' || payment.status !== 'failed') return null;
    const marker = payment.provider_transaction_id;
    return marker?.startsWith(REPLACED_PREFIX) ? marker.slice(REPLACED_PREFIX.length) : null;
}

/**
 * Chỉ bật cổng thanh toán thử nghiệm trong môi trường phát triển/kiểm thử.
 * Production vẫn tắt thanh toán; cổng thu tiền thật cần adapter và cấu hình riêng.
 */
function getPaymentConfig() {
    const requested = process.env.PAYMENT_MODE || (process.env.NODE_ENV === 'production' ? 'disabled' : 'mock');
    const mode = process.env.NODE_ENV === 'production' || !TEST_PAYMENT_GATEWAYS.includes(requested) ? 'disabled' : requested;
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || (process.env.JWT_SECRET ? Buffer.from(hkdfSync(
        'sha256', process.env.JWT_SECRET, 'webquanlytour-payments-v1', 'payment-webhook-v1', 32
    )) : null);
    return { mode, enabled: mode !== 'disabled', webhookSecret, toleranceSeconds: 300 };
}

/** Chặn mọi thao tác thu/hoàn tiền mô phỏng khi chưa được bật hoặc thiếu khóa ký webhook. */
function requireMockPayments() {
    const config = getPaymentConfig();
    if (config.mode !== 'mock' || !config.webhookSecret) {
        throw Object.assign(new Error('Thanh toán thử nghiệm hiện không khả dụng.'), { status: 503 });
    }
    return config;
}

/** Cấu hình riêng cho VNPAY Sandbox. Không ghi mã tích hợp hoặc khóa ký ra log. */
function vnpaySandboxConfig(env = process.env) {
    const { VNPAY_TMN_CODE: tmnCode, VNPAY_HASH_SECRET: hashSecret, VNPAY_PUBLIC_ORIGIN: value } = env;
    if (!/^[A-Za-z0-9]{8}$/.test(tmnCode || '')) throw new Error('VNPAY_TMN_CODE cần đúng 8 chữ hoặc số.');
    if (!hashSecret || hashSecret !== hashSecret.trim() || Buffer.byteLength(hashSecret) < 16) throw new Error('VNPAY_HASH_SECRET cần khóa tích hợp Sandbox hợp lệ.');
    if ([env.JWT_SECRET, env.INTERNAL_JWT_SECRET, env.PAYMENT_WEBHOOK_SECRET].includes(hashSecret)) throw new Error('VNPAY_HASH_SECRET cần khác các khóa hệ thống khác.');
    let origin;
    try { origin = new URL(value); } catch { /* Kiểm tra chung bên dưới. */ }
    if (!origin || origin.protocol !== 'https:' || origin.origin !== value.replace(/\/$/, '') || origin.hostname === 'localhost') {
        throw new Error('VNPAY_PUBLIC_ORIGIN cần origin HTTPS công khai, không chứa đường dẫn.');
    }
    return { tmnCode, hashSecret, origin: origin.origin };
}

function requireVnpaySandbox() {
    if (getPaymentConfig().mode !== VNPAY_SANDBOX_MODE) {
        throw Object.assign(new Error('Thanh toán qua VNPAY Sandbox hiện không khả dụng.'), { status: 503 });
    }
    return vnpaySandboxConfig();
}

module.exports = {
    getPaymentConfig, requireMockPayments, MOCK_PAYMENT_METHODS, VNPAY_SANDBOX_MODE, TEST_PAYMENT_GATEWAYS,
    vnpaySandboxConfig, requireVnpaySandbox,
    createMockReference, mockPaymentMethod, mockReplacementMarker, mockReplacementReference
};
