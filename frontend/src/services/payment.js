import { paymentStatuses } from './booking.js';

export const paymentMethods = [
  { id: 'bank', mark: 'NH', name: 'Chuyển khoản ngân hàng', description: 'Thanh toán qua tài khoản ngân hàng' },
  { id: 'momo', mark: 'MoMo', name: 'Ví MoMo', description: 'Thanh toán qua ví điện tử' },
  { id: 'visa', mark: 'VISA', name: 'Thẻ Visa', description: 'Thanh toán bằng thẻ quốc tế' },
  { id: 'qr', mark: 'QR', name: 'Quét mã QR', description: 'Xem mã bằng camera điện thoại' },
];

/** Mã lạ và giao dịch cũ không tự hiển thị thành một phương thức khác. */
export function findPaymentMethod(id) {
  return paymentMethods.find(method => method.id === id);
}
/** Phân biệt việc khách chủ động đổi phương thức với thanh toán thất bại. */
export function paymentStatusLabel(payment) {
  return payment.replaced ? 'Đã đổi phương thức' : paymentStatuses[payment.status] || payment.status;
}

export function paymentGatewayLabel(gateway) {
  if (gateway === 'mock') return 'Mô phỏng';
  if (gateway === 'manual-qr') return 'Chuyển khoản QR';
  if (gateway === 'vnpay-sandbox') return 'VNPAY Sandbox';
  return gateway;
}
