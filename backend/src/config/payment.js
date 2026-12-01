const { hkdfSync, randomUUID } = require('node:crypto');

const MOCK_PAYMENT_METHODS = Object.freeze(['bank', 'momo', 'visa', 'qr']);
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
 * Chỉ bật cổng thanh toán mô phỏng trong môi trường phát triển/kiểm thử.
 * Production luôn tắt mock; kết nối cổng thu tiền thật cần adapter và cấu hình riêng.
 */
function getPaymentConfig() {
    const requested = process.env.PAYMENT_MODE || (process.env.NODE_ENV === 'production' ? 'disabled' : 'mock');
    const mode = process.env.NODE_ENV === 'production' || requested !== 'mock' ? 'disabled' : 'mock';
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || (process.env.JWT_SECRET ? Buffer.from(hkdfSync(
        'sha256', process.env.JWT_SECRET, 'webquanlytour-payments-v1', 'payment-webhook-v1', 32
    )) : null);
    return { mode, enabled: mode === 'mock', webhookSecret, toleranceSeconds: 300 };
}

/** Chặn mọi thao tác thu/hoàn tiền mô phỏng khi chưa được bật hoặc thiếu khóa ký webhook. */
function requireMockPayments() {
    const config = getPaymentConfig();
    if (!config.enabled || !config.webhookSecret) {
        throw Object.assign(new Error('Thanh toán thử nghiệm hiện không khả dụng.'), { status: 503 });
    }
    return config;
}

module.exports = {
    getPaymentConfig, requireMockPayments, MOCK_PAYMENT_METHODS,
    createMockReference, mockPaymentMethod, mockReplacementMarker, mockReplacementReference
};
