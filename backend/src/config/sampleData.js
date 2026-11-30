// Dấu nhận diện dành riêng cho bộ dữ liệu tự tạo khi khởi tạo dự án.
const sampleCustomerEmails = [
  'demo.vn.1@example.invalid',
  'demo.vn.2@example.invalid',
  'demo.vn.3@example.invalid'
];
const customerEmailPlaceholders = sampleCustomerEmails.map(() => '?').join(',');
const isSampleBooking = "b.booking_code LIKE 'DEMO-VN-%'";

module.exports = { sampleCustomerEmails, customerEmailPlaceholders, isSampleBooking };
