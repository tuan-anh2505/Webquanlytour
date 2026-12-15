# Webquanlytour

Website quản lý và đặt tour cho một công ty du lịch. React hiển thị giao diện, Express tiếp nhận REST API và xử lý nghiệp vụ, MySQL `webquanlytour_v2` lưu dữ liệu trong 21 bảng. Dự án sử dụng dữ liệu và lược đồ hiện có khi khởi động.

## Khởi động

Cần Node.js 22 trở lên, npm và MySQL. Khi chạy trên máy mới, dùng `backend/.env.example` và `frontend/.env.example` để điền cấu hình tương ứng. Giữ thông tin MySQL và khóa JWT trong môi trường backend. Với máy đã cấu hình, chỉ chỉnh các biến cần thay đổi trong `.env`.

```powershell
# Terminal backend
cd backend
npm.cmd ci
npm.cmd run dev
```

```powershell
# Terminal frontend
cd frontend
npm.cmd ci
npm.cmd run dev
```

Mở [giao diện local](http://localhost:5173). Vite chuyển `/api` đến backend mặc định tại `127.0.0.1:5000`. Nếu đổi cổng, đặt `API_PROXY_TARGET` ở frontend. `GET /api/health` kiểm tra kết nối MySQL. Lịch khởi hành và bộ lọc ngày sử dụng giờ Việt Nam UTC+7.

Để Express phục vụ bản build React, chạy `npm.cmd run build` trong `frontend` và đặt `SERVE_FRONTEND=true` ở backend. Sử dụng đúng `SITE_URL` và `PUBLIC_ORIGIN` của môi trường đang chạy.

## Vai trò và phạm vi dữ liệu

| Vai trò | Nghiệp vụ |
| --- | --- |
| Guest | Tìm kiếm, xem tour, so sánh lịch và giá, đọc cẩm nang, xem đánh giá đã duyệt, gửi yêu cầu tư vấn. |
| Customer | Tạo và theo dõi đơn chính chủ, thanh toán, hủy theo điều kiện, đọc thông tin chuyến, lưu tour, nhận thông báo và đánh giá chuyến đã hoàn thành. |
| Staff | Tác nghiệp trong các phân hệ được Admin cấp quyền. Quyền đọc, ghi và đối soát thanh toán được xét độc lập. |
| Admin | Quản lý người dùng, cấp quyền Staff, cấu hình hồ sơ doanh nghiệp và truy cập các phân hệ vận hành. |

Cổng khách dùng `/login` và `/register`. Cổng vận hành mặc định ở `/operations/sign-in`, sử dụng JWT riêng và kiểm tra IP/CIDR. Khi chưa có Admin đang hoạt động, chạy `npm.cmd run create-admin` từ `backend`. Chương trình hỏi mật khẩu qua terminal. [Cấu hình cổng vận hành](docs/BAO_MAT_DANG_NHAP.md)

### Khôi phục mật khẩu Customer

Tại trang đăng nhập, chọn **Quên mật khẩu?** và nhập email đã đăng ký. Email khôi phục chứa liên kết có hiệu lực 30 phút. Mở liên kết để xác nhận yêu cầu, nhập mật khẩu mới và lưu. Sau khi lưu thành công, hệ thống thu hồi các phiên Customer cũ và chuyển về đăng nhập. Các liên kết tạo trước lần đổi mật khẩu cũng hết hiệu lực.

- Local với `EMAIL_MODE=file` lưu thư xem trước trong `.artifacts/mail`. Mở tệp JSON có tiêu đề **Đặt lại mật khẩu Webquanlytour** và mở liên kết trong nội dung. Worker kiểm tra hàng đợi theo `MAIL_INTERVAL_MS`, mặc định khoảng 15 giây.
- Để gửi vào hộp thư thật, cấu hình `EMAIL_MODE=smtp`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` và thông tin xác thực nếu máy chủ yêu cầu. Đặt `SITE_URL` đúng origin của frontend để liên kết mở đúng trang. Môi trường production dùng origin HTTPS cho khôi phục.

### Hồ sơ tự điền khi đặt tour

Customer có thể lưu số điện thoại, ngày sinh, giới tính, loại và số giấy tờ tại `/account`. Khi mở đơn mới, hệ thống điền số điện thoại liên hệ và dùng hồ sơ cho hành khách người lớn đầu tiên. Khách vẫn sửa được các trường hoặc bỏ thông tin tự điền khi đặt cho người khác. Chỉnh trực tiếp trên biểu mẫu chỉ áp dụng cho đơn đó.

Với database chưa có bốn cột hồ sơ, áp dụng [SQL bổ sung hồ sơ khách](backend/migrations/001_customer_travel_profile.sql) một lần. Bốn cột mới cho phép để trống. Trước khi áp dụng SQL, tài khoản vẫn sửa được tên và số điện thoại, còn biểu mẫu đặt tour vẫn cho nhập tay. Cặp loại và số giấy tờ có thể xóa bằng cách để trống cả hai rồi lưu. Chỉ Customer chính chủ có thể đọc hồ sơ điền sẵn qua API. Mỗi đơn giữ thông tin hành khách tại lúc đặt.

## Nghiệp vụ từ tìm tour đến hoàn thành chuyến

1. **Khám phá tour.** Guest lọc theo từ khóa, điểm đến, nơi đi, loại tour, danh mục, thời lượng, ngân sách, ngày khởi hành và số chỗ. Bộ lọc giá, ngày và sức chứa dùng cùng một lịch phù hợp. Chi tiết tour có ảnh, lịch trình, giá từng nhóm khách, điều kiện hủy và ngày đi/về. Khi bắt đầu đặt, ứng dụng giữ lịch và số khách đã chọn qua bước đăng nhập.
2. **Tư vấn.** Khách gửi yêu cầu tại `/lien-he`, `/dich-vu/combo` hoặc `/dich-vu/visa`. Phiếu gửi khi đã đăng nhập được lưu vào tài khoản. Khách chưa đăng nhập có thể dùng liên kết riêng. Admin hoặc Staff có quyền trao đổi trong phiếu tại `/admin/consultations`.
3. **Giữ chỗ và khuyến mãi.** Khách nhập liên hệ, hành khách và mã giảm giá tùy chọn. API tính lại giá và chỗ, khóa tour/lịch, kiểm tra hạn lượt mã và ghi đơn trong cùng transaction. Người lớn và trẻ em sử dụng chỗ. Em bé có giá riêng và không dùng chỗ. Mỗi đơn có ít nhất một người lớn. Thời hạn mặc định là 15 phút và kết thúc chậm nhất vào giờ khởi hành. Khóa `Idempotency-Key` bảo vệ khỏi gửi trùng đơn.
4. **Thanh toán và hủy.** Tổng bằng 0 được xác nhận trực tiếp. Với đơn có phí, hệ thống tạo giao dịch đang xử lý từ giá đã chốt. Đơn có thể hủy trước khởi hành theo điều kiện. Hủy hoặc hết hạn giải phóng chỗ một lần. Mã giảm giá của đơn chờ chưa hoàn tất được trả lượt theo luồng hủy/hết hạn. Trường hợp đã thu tiền phát sinh yêu cầu hoàn theo trạng thái giao dịch.
5. **Điều hành.** Staff có quyền nhập điểm hẹn, giờ tập trung, vận chuyển, lưu trú và hướng dẫn cho khách. Phân công hướng dẫn viên kiểm tra trùng lịch. Khi hoàn thành đúng điều kiện, hệ thống chuyển trạng thái các đơn hợp lệ. Khách chính chủ xem thông tin chuyến từ chi tiết booking.
6. **Sau chuyến.** Customer đã hoàn thành tour có thể viết đánh giá. Nội dung mới hoặc chỉnh sửa được duyệt trước khi công khai. Yêu thích, thông báo và lịch sử booking nằm trong tài khoản. Email mặc định lưu bản xem trước khi dùng `EMAIL_MODE=file`. Chế độ gửi SMTP cần cấu hình riêng.

### Trao đổi trong phiếu tư vấn

1. Khách đã đăng nhập nhận cập nhật trong mục **Thông báo** khi nhân viên trả lời. Bấm **Mở cuộc tư vấn** để xem lại lịch sử và nhắn tiếp từ tài khoản của mình, kể cả khi đã đóng tab hoặc đổi thiết bị. Khách chưa đăng nhập giữ liên kết riêng trên màn hình gửi thành công.
2. Admin hoặc Staff mở mục **Yêu cầu tư vấn**, chọn phiếu và nhập nội dung trả lời. `consultations.read` cho phép xem phiếu và lịch sử. Cần thêm `consultations.write` để trả lời, quản lý liên kết và đổi trạng thái.
3. Với phiếu đã gửi khi chưa đăng nhập hoặc phiếu cũ, mở liên kết riêng, đăng nhập và chọn **Lưu vào tài khoản** để nhận thông báo trong website. Nếu khách mất liên kết của một phiếu chưa lưu, nhân viên có thể tạo liên kết mới và gửi riêng qua kênh liên hệ đã xác nhận. Tạo liên kết mới sẽ vô hiệu hóa liên kết riêng cũ.
4. Khi đã tư vấn xong, nhân viên đánh dấu đã xử lý. Hai bên vẫn đọc được lịch sử. Đưa phiếu về chờ xử lý để tiếp tục trao đổi.

Trong lúc mở phiếu, tin nhắn và trạng thái tự cập nhật ở hai phía qua Server-Sent Events (SSE). Khi kết nối gián đoạn, giao diện tự kết nối lại và lấy lịch sử mới nhất. Nếu khách mở lại liên kết sau khi đã rời trang, hệ thống tải lịch sử đã lưu.

Các trường liên hệ trên biểu mẫu chỉ hiển thị trong màn hình vận hành. Cuộc trao đổi dùng các bản ghi thuộc phân hệ tư vấn trong bảng `notifications` hiện có. Hệ thống cần một Admin đang hoạt động để tiếp nhận phiếu mới.

## Dùng QR chuyển khoản của bạn

Chế độ `manual-qr` hiển thị mã nhận chuyển khoản do bạn cấu hình. Khách hoàn tất giao dịch trong ứng dụng ngân hàng. Website xác nhận đơn dựa trên khoản tiền nhân viên đối chiếu được trong sao kê.

### Cấu hình nhận tiền

1. Tạo và tải ảnh QR nhận tiền từ ứng dụng của ngân hàng. Chọn mã tĩnh chỉ chứa tài khoản nhận để khách nhập số tiền và mã chuyển khoản riêng của từng booking. Dùng tài khoản đơn vị vận hành đã xác nhận. [Hướng dẫn nhận chuyển khoản VietQR](https://napas.com.vn/dich-vu-chuyen-tien-nhanh-napas-247)
2. Chép ảnh vào `frontend/public/images/checkout/qr-chuyen-khoan.png`. Nếu dùng JPEG hoặc WebP, cập nhật phần mở rộng tương ứng. Tên `qr-chuyen-khoan.*` được Git bỏ qua để bạn tự quản lý tệp theo môi trường.
3. Thêm các biến sau vào `backend/.env`, rồi khởi động lại backend. Điền số tài khoản dạng chữ số để giữ cả số 0 ở đầu. Chạy lại build nếu Express đang phục vụ `frontend/dist`.

```dotenv
PAYMENT_MODE=manual-qr
QR_IMAGE_URL=/images/checkout/qr-chuyen-khoan.png
QR_BANK_NAME="Tên ngân hàng của bạn"
QR_ACCOUNT_NAME="Chủ tài khoản nhận tiền"
QR_ACCOUNT_NUMBER=
```

### Đối soát một khoản chuyển

1. Customer mở đơn còn giữ chỗ, chọn **Thanh toán** rồi chọn **Xem mã QR chuyển khoản**. Trang giao dịch hiển thị tài khoản nhận, số tiền VND và nội dung duy nhất bắt đầu bằng `QR`.
2. Admin hoặc Staff có cả `payments.read` và `payments.reconcile` mở **Thanh toán** tại `/admin/payments`. Tìm theo mã giao dịch hoặc mã booking, mở chi tiết và chọn **Đối chiếu chuyển khoản**.
3. Đối chiếu người nhận, số tiền, nội dung và mã giao dịch trên sao kê. Nhập mã và số tiền thực nhận rồi xác nhận. Hệ thống từ chối tiền sai hoặc mã giao dịch đã dùng cho đơn khác. Gửi lại cùng giao dịch đã xác nhận giữ kết quả cũ.
4. Đơn còn giữ chỗ được xác nhận. Nếu đơn đã hủy hoặc hết hạn, hệ thống ghi nhận khoản tiền và mở yêu cầu hoàn tiền. Việc chuyển tiền hoàn lại thực hiện qua ngân hàng. Website hiện theo dõi yêu cầu và chưa thực hiện lệnh chuyển hoàn.

Ảnh chụp của khách có thể giúp tìm giao dịch. Bước xác nhận phải dựa trên sao kê nhận tiền. Xử lý khoản chuyển thiếu, thừa hoặc sai nội dung với khách trước khi xác nhận. Nếu cần đổi tài khoản nhận, xử lý các giao dịch còn chờ dưới cấu hình cũ trước. Khi chuyển từ chế độ kiểm thử, giao dịch đang chờ ở kênh cũ cần được xử lý hoặc để hết hạn trước khi dùng QR cho đơn mới.

Dùng `PAYMENT_MODE=mock` khi kiểm thử. Ngân hàng, MoMo, Visa và QR trong chế độ này đều mô phỏng. Chế độ `disabled` dừng mở giao dịch mới. Quyền đối soát vẫn xử lý được khoản QR đã mở từ trước.

## Quản trị và vận hành

| Phân hệ | Điểm vào và nhiệm vụ |
| --- | --- |
| Danh mục và tour | `/admin/categories`, `/admin/tours`. Cập nhật tour, ảnh theo URL, lịch trình, lịch khởi hành và giá từng nhóm. |
| Khuyến mãi | `/admin/promotions`. Tạo mã, giới hạn thời gian, mức giảm, trần và số lần sử dụng. |
| Hồ sơ và nội dung | `/admin/company`, `/admin/articles`. Hồ sơ dùng hàng `company_profile.id=1`. Bài viết slug `policy-uu-dai` cấp nội dung cho trang ưu đãi. Các slug chính sách được liệt kê ở trang quản lý hồ sơ. |
| Yêu cầu tư vấn | `/admin/consultations`. Lọc theo chủ đề và trạng thái, trả lời khách, quản lý liên kết và đóng hoặc mở lại phiếu. |
| Booking và dòng tiền | `/admin/bookings`, `/admin/payments`, `/admin/reports`. Đọc đơn, xử lý hủy, đối soát QR, báo cáo thu/hoàn và xuất CSV. Doanh thu tách giao dịch kiểm thử. |
| Điều hành và cộng đồng | `/admin/guides`, `/admin/trips`, `/admin/reviews`. Quản lý hướng dẫn viên, chuyến và đánh giá. |
| Người dùng và hệ thống | `/admin/users`, `/admin/audit-logs`, `/admin/system`. Phân quyền, xem vết thao tác, trạng thái MySQL và metadata sao lưu. |

`VITE_ZALO_URL` và `VITE_MESSENGER_URL` dùng cho các kênh liên hệ doanh nghiệp đã xác nhận. Ảnh và video có nguồn ở `/image-credits`. Dữ liệu khởi tạo phục vụ kiểm thử, được lọc theo từng màn hình và không dùng làm đánh giá từ khách thật.

## Sao lưu và kiểm thử

Bật job bằng `BACKUP_INTERVAL_HOURS=24` và `BACKUP_KEEP_COUNT=7` nếu muốn sao lưu hằng ngày và giữ bảy bản tự động. Job kiểm tra ngay lúc khởi động và mỗi giờ. Bản mới được nén gzip và xác minh SHA-256 trước khi dọn bản tự động cũ. Dùng `BACKUP_ENCRYPTION_KEY` riêng khi cần mã hóa AES-256-GCM. Giữ khóa tách khỏi tệp sao lưu.

Chạy các lệnh dưới đây trong `backend`. Khôi phục cần database đích riêng, rỗng. Công cụ kiểm tra tranh chỗ dùng dữ liệu tạm và chỉ chạy khi người vận hành chủ động gọi ở môi trường phát triển.

```powershell
npm.cmd test
npm.cmd run backup
npm.cmd run backup:verify -- <ten-file-backup>
npm.cmd run backup:restore -- <ten-file-backup> --empty-target <database_rong_rieng>
npm.cmd run test:concurrency
```

Trong `frontend`, chạy `npm.cmd test` và `npm.cmd run build`. Bộ kiểm thử thông thường dùng dữ liệu giả lập. Kiểm thử QR bao gồm số tiền, quyền sở hữu, mã giao dịch lặp và trường hợp quá hạn.

## Tài liệu

- [Báo cáo đồ án](Bao_cao_do_an_Webquanlytour.docx)
- [Tài liệu kỹ thuật cơ sở dữ liệu và luồng API](docs/TAI_LIEU_KY_THUAT_WEBQUANLYTOUR.md)
- [Cấu hình cổng đăng nhập vận hành](docs/BAO_MAT_DANG_NHAP.md)
