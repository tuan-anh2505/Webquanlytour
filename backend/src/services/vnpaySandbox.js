const { createHmac, randomUUID, timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');
const { VNPAY_SANDBOX_MODE } = require('../config/payment');
const { cents } = require('../validators/paymentValidator');

const VNPAY_PAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const REFERENCE = /^VNP[a-f0-9]{32}$/;

/** Mã tham chiếu ngẫu nhiên dùng cùng một giá trị trong MySQL và VNPAY. */
function newReference() {
    return `VNP${randomUUID().replaceAll('-', '')}`;
}

function invalid(status, message, rspCode = '99') {
    return Object.assign(new Error(message), { status, rspCode });
}

/** Mã hóa giống mẫu Node.js VNPAY 2.1.0, dùng cùng chuỗi cho URL và chữ ký. */
function serialize(fields) {
    const encode = value => encodeURIComponent(value).replace(/%20/g, '+');
    return Object.keys(fields).sort().map(key => `${encode(key)}=${encode(fields[key])}`).join('&');
}

function signature(data, secret) {
    return createHmac('sha512', secret).update(data).digest();
}

/** Định dạng DATETIME MySQL đã ở GMT+7 theo quy ước tích hợp VNPAY. */
function compactTime(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) throw invalid(409, 'Thời hạn giữ chỗ không hợp lệ.');
    return value.replace(/\D/g, '');
}

/** Chỉ nhận số tiền đã chốt từ DB, mã booking và thời hạn do backend xác định. */
function checkoutUrl({ reference, bookingCode, amount, now, expiresAt, clientIp }, config) {
    const ip = clientIp === '::1' ? '127.0.0.1' : String(clientIp || '').replace(/^::ffff:/i, '');
    if (!isIP(ip)) throw invalid(400, 'Không xác định được địa chỉ kết nối để mở thanh toán.');
    const amountInCents = cents(amount);
    if (amountInCents <= 0n || amountInCents % 100n !== 0n) throw invalid(409, 'VNPAY Sandbox yêu cầu số tiền dương, nguyên đồng Việt Nam.');
    const orderCode = String(bookingCode).replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
    const query = serialize({
        vnp_Amount: amountInCents.toString(),
        vnp_Command: 'pay',
        vnp_CreateDate: compactTime(now),
        vnp_CurrCode: 'VND',
        vnp_ExpireDate: compactTime(expiresAt),
        vnp_IpAddr: ip,
        vnp_Locale: 'vn',
        vnp_OrderInfo: `Thanh toan dat tour ${orderCode}`,
        vnp_OrderType: 'other',
        vnp_ReturnUrl: `${config.origin}/api/payments/vnpay/return`,
        vnp_TmnCode: config.tmnCode,
        vnp_TxnRef: reference,
        vnp_Version: '2.1.0'
    });
    return `${VNPAY_PAY_URL}?${query}&vnp_SecureHash=${signature(query, config.hashSecret).toString('hex')}`;
}

/** Xác minh HMAC trước khi đọc mã đơn hoặc trạng thái. Query trùng tên bị từ chối. */
function callback(query, config) {
    const { vnp_SecureHash: hash, vnp_SecureHashType: hashType, ...fields } = query;
    const entries = Object.entries(fields);
    if (typeof hash !== 'string' || !/^[a-f0-9]{128}$/i.test(hash) ||
        (hashType !== undefined && (typeof hashType !== 'string' || hashType.toLowerCase() !== 'hmacsha512')) ||
        entries.length > 30 || entries.some(([key, value]) => !/^vnp_[A-Za-z0-9]{1,64}$/.test(key) || typeof value !== 'string' || value.length > 512) ||
        !timingSafeEqual(signature(serialize(fields), config.hashSecret), Buffer.from(hash, 'hex')) || fields.vnp_TmnCode !== config.tmnCode) {
        throw invalid(401, 'Chữ ký hoặc mã đơn vị VNPAY không hợp lệ.', '97');
    }
    const status = fields.vnp_ResponseCode === '00' && fields.vnp_TransactionStatus === '00' ? 'success' : 'failed';
    if (!REFERENCE.test(fields.vnp_TxnRef || '') || !/^\d{2}$/.test(fields.vnp_ResponseCode || '') ||
        !/^\d{2}$/.test(fields.vnp_TransactionStatus || '') || !/^\d{1,15}$/.test(fields.vnp_TransactionNo || '') ||
        (status === 'success' && /^0+$/.test(fields.vnp_TransactionNo))) {
        throw invalid(400, 'Thông tin giao dịch VNPAY không hợp lệ.');
    }
    if (!/^[1-9]\d{0,11}$/.test(fields.vnp_Amount || '') || (fields.vnp_CurrCode !== undefined && fields.vnp_CurrCode !== 'VND')) {
        throw invalid(400, 'Số tiền VNPAY không hợp lệ.', '04');
    }
    const minor = BigInt(fields.vnp_Amount);
    return {
        payment_reference: fields.vnp_TxnRef,
        provider_transaction_id: /^0+$/.test(fields.vnp_TransactionNo) ? null : BigInt(fields.vnp_TransactionNo).toString(),
        gateway: VNPAY_SANDBOX_MODE,
        amount: `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`,
        currency: 'VND',
        status
    };
}

module.exports = { callback, checkoutUrl, newReference };
