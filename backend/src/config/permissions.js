// Danh sách cố định để Admin cấp quyền Staff; không cần thêm bảng permission mới.
const PERMISSIONS = Object.freeze([
  { key: 'tours.read', label: 'Xem nội dung tour trong trang quản trị' },
  { key: 'tours.write', label: 'Tạo, sửa tour, hình ảnh và lịch trình' },
  { key: 'categories.read', label: 'Xem danh mục trong trang quản trị' },
  { key: 'categories.write', label: 'Tạo và sửa danh mục' },
  { key: 'company.write', label: 'Cập nhật hồ sơ doanh nghiệp công khai' },
  { key: 'consultations.read', label: 'Xem yêu cầu tư vấn, thông tin liên hệ và nội dung trao đổi' },
  { key: 'consultations.write', label: 'Trả lời, cấp liên kết và cập nhật trạng thái yêu cầu tư vấn' },
  { key: 'promotions.read', label: 'Xem mã giảm giá và lượt đã sử dụng' },
  { key: 'promotions.write', label: 'Tạo và sửa mã giảm giá' },
  { key: 'schedules.read', label: 'Xem lịch khởi hành trong trang quản trị' },
  { key: 'schedules.write', label: 'Tạo và sửa lịch khởi hành' },
  { key: 'bookings.read', label: 'Xem booking và thông tin hành khách' },
  { key: 'bookings.write', label: 'Xác nhận và hủy booking' },
  { key: 'payments.read', label: 'Xem thanh toán và yêu cầu hoàn tiền' },
  { key: 'payments.write', label: 'Xử lý hoàn tiền thử nghiệm' },
  { key: 'payments.reconcile', label: 'Đối chiếu và ghi nhận chuyển khoản QR đã nhận' },
  { key: 'dashboard.read', label: 'Xem dashboard theo quyền đọc các module' },
  { key: 'guides.read', label: 'Xem hồ sơ hướng dẫn viên' },
  { key: 'guides.write', label: 'Tạo và sửa hướng dẫn viên' },
  { key: 'trips.read', label: 'Xem điều hành chuyến đi' },
  { key: 'trips.write', label: 'Sửa chuyến đi, phân công và hoàn thành chuyến' },
  { key: 'articles.read', label: 'Xem quản lý bài viết/tin tức' },
  { key: 'articles.write', label: 'Biên tập và xuất bản bài viết' },
  { key: 'reviews.read', label: 'Xem hàng đợi đánh giá' },
  { key: 'reviews.write', label: 'Kiểm duyệt đánh giá' },
  { key: 'reports.read', label: 'Xem và xuất báo cáo doanh thu' },
  { key: 'logs.read', label: 'Xem nhật ký thao tác hệ thống' },
  { key: 'system.read', label: 'Xem giám sát lỗi và trạng thái backup' }
]);
const PERMISSION_KEYS = Object.freeze(PERMISSIONS.map((permission) => permission.key));

module.exports = { PERMISSIONS, PERMISSION_KEYS };
