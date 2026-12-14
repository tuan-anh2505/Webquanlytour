/** Slug ổn định để chân trang, biểu mẫu và bài viết do doanh nghiệp biên tập cùng trỏ đến một nơi. */
export const sitePolicies = [
  { slug: 'dat-tour', title: 'Hướng dẫn đặt tour', paragraphs: [
    'Chọn tour, ngày khởi hành và kiểm tra giá theo từng nhóm hành khách. Bạn có thể xem lịch và gửi yêu cầu tư vấn mà không cần đăng nhập.',
    'Khi đặt tour, đăng nhập để lưu thông tin đơn. Sau khi điền thông tin hành khách, hệ thống kiểm tra lại giá và số chỗ, rồi hiển thị hạn giữ chỗ và trạng thái trong mục Booking của tôi.'
  ] },
  { slug: 'hoan-huy', title: 'Chính sách hoàn hủy', paragraphs: [
    'Điều kiện áp dụng cho từng chuyến được công bố trong phần Chính sách hủy trên trang chi tiết tour. Hãy đọc điều kiện của lịch và dịch vụ bạn chọn trước khi đặt.',
    'Bạn có thể kiểm tra khả năng hủy ở trang chi tiết đơn. Nếu đã thanh toán, theo dõi yêu cầu hoàn tiền tại giao dịch liên quan. Hãy liên hệ công ty khi cần xác nhận chi phí hoặc thay đổi hành trình.'
  ] },
  { slug: 'thanh-toan', title: 'Hình thức thanh toán', paragraphs: [
    'Các phương thức đang khả dụng được hiển thị tại bước thanh toán cùng với số tiền và thời hạn giữ chỗ.',
    'Trạng thái thanh toán và trạng thái đặt chỗ có thể cập nhật ở những thời điểm khác nhau. Xem lại giao dịch và đơn của bạn trước khi thử thanh toán lần nữa.'
  ] },
  { slug: 'dieu-khoan', title: 'Điều khoản sử dụng', paragraphs: [
    'Kiểm tra tên hành khách, thông tin liên hệ, lịch, giá và dịch vụ trước khi xác nhận yêu cầu đặt tour.',
    'Dùng trang chi tiết đơn để theo dõi xác nhận và liên hệ công ty bằng mã đặt chỗ khi cần hỗ trợ.'
  ] },
  { slug: 'bao-mat', title: 'Thông tin về quyền riêng tư', paragraphs: [
    'Biểu mẫu tư vấn nhận thông tin liên hệ và nhu cầu chuyến đi. Khi đặt tour, hệ thống lưu các thông tin cần thiết để lập đơn và điều hành chuyến đi.',
    'Không điền số thẻ, mã xác thực hoặc ảnh giấy tờ vào nội dung tư vấn. Sử dụng trang Liên hệ nếu cần hỏi về thông tin đã gửi.'
  ] }
];

export function publicArticlePath(slug) {
  if (slug === 'policy-uu-dai') return '/uu-dai';
  if (sitePolicies.some(policy => `policy-${policy.slug}` === slug)) return '/chinh-sach/' + slug.slice(7);
  return '/articles/' + encodeURIComponent(slug);
}

export function contactLinks(company) {
  const phone = company?.hotline?.replace(/[\s().-]/g, '');
  const email = company?.email;
  const links = [];
  if (/^\+?\d{6,15}$/.test(phone || '')) links.push({ label: company.hotline, href: 'tel:' + phone });
  if (/^[^\s@\x00-\x1f?&#/]+@[^\s@\x00-\x1f?&#/]+\.[^\s@\x00-\x1f?&#/]+$/.test(email || '')) links.push({ label: email, href: 'mailto:' + email });

  const environment = import.meta.env || {};
  for (const [label, value, hosts] of [
    ['Zalo', environment.VITE_ZALO_URL, ['zalo.me', 'oa.zalo.me']],
    ['Messenger', environment.VITE_MESSENGER_URL, ['m.me']]
  ]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && hosts.includes(url.host) && !url.username && !url.password && url.pathname !== '/') {
        links.push({ label, href: url.href, external: true });
      }
    } catch { /* Bỏ qua đường dẫn kênh hỗ trợ chưa được cấu hình đúng. */ }
  }
  return links;
}
