# Webquanlytour

Website quản lý và kinh doanh tour cho **một công ty**, sử dụng React, Express và MySQL `webquanlytour_v2` hiện có. Không có Vendor. Guest xem tour và lịch khởi hành tự do; đăng nhập chỉ bắt buộc khi bắt đầu đặt tour hoặc truy cập tài khoản.

## Chạy dự án

Yêu cầu: Node.js 22+, npm và MySQL đang chạy với 21 bảng đã tạo. Dự án **không tự chạy migration, seed, tạo lại bảng hoặc xóa dữ liệu**.

Từ thư mục `Webquanlytour`, mở terminal thứ nhất:

```powershell
cd backend
npm install
npm run dev
```

Giữ nguyên `backend/.env` hiện có. Khi cài trên máy mới, tham khảo `backend/.env.example`: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `PUBLIC_ORIGIN`. `JWT_SECRET` phải có ít nhất 32 byte. `JWT_EXPIRES_IN` mặc định `8h`, nhận đơn vị `s`, `m`, `h`, `d`. Lịch khởi hành được lưu và hiển thị theo giờ Việt Nam `+07:00`.

Mở terminal thứ hai từ `Webquanlytour`:

```powershell
cd frontend
npm install
npm run dev
```

Truy cập **http://localhost:5173**. Frontend chuyển `/api` tới backend **http://127.0.0.1:5000** trong chế độ phát triển. Nếu đổi cổng backend, cấu hình `API_PROXY_TARGET` ở frontend; nếu gọi trực tiếp backend, cấu hình `VITE_API_URL` và thêm đúng origin frontend vào `PUBLIC_ORIGIN` (danh sách cách nhau bằng dấu phẩy). Biến frontend không được chứa mật khẩu DB hay JWT secret.

## Admin đầu tiên

Nếu chưa có Admin đang hoạt động, chạy trong thư mục `backend`:

```powershell
npm run create-admin
```

Nhập họ tên, email và mật khẩu trực tiếp trong terminal; mật khẩu được ẩn. Lệnh này **chỉ ghi tài khoản mới khi bạn chủ động chạy**, từ chối nếu đã có Admin đang hoạt động, không có mật khẩu mặc định. Sau đó đăng nhập tại **http://localhost:5173/operations/sign-in**, vào `/admin`, tạo Staff và cấp quyền.

## Hai cổng đăng nhập

Khách dùng `/login`, `/register` và API `/api/auth`. Admin/Staff dùng trang `/operations/sign-in` và API `/api/operations/auth`. Phiên và chữ ký JWT được tách; đăng nhập sai cổng bị từ chối với thông báo chung. Phiên cũ từ Giai đoạn 1 cần đăng nhập lại.

Cổng vận hành không có liên kết trong menu khách, có giới hạn thử đăng nhập riêng và API chỉ nhận IP/CIDR thuộc `INTERNAL_ALLOWED_IPS` (mặc định loopback). **Đường dẫn không phải bí mật bảo mật**; xem [giới hạn và cấu hình cổng nội bộ](docs/BAO_MAT_DANG_NHAP.md) khi dùng VPN hoặc reverse proxy.

## Phạm vi Giai đoạn 1

- Đăng ký Customer, đăng nhập JWT, mật khẩu bcrypt, hồ sơ chính chủ, đăng xuất trên trình duyệt.
- Admin quản lý tài khoản, khóa tài khoản, cấp/thu hồi quyền Staff; bảo vệ Admin hoạt động cuối cùng.
- Quản lý danh mục, tour, URL ảnh, ngày lịch trình và lịch khởi hành cơ bản. Dùng trạng thái để ẩn/ngừng mở bán, không có endpoint xóa bản ghi nghiệp vụ.
- Guest tìm kiếm, lọc, xem tour `active` và lịch khởi hành `open` trong tương lai; không cần token.
- Nút Đặt tour giữ lựa chọn qua đăng nhập rồi mở biểu mẫu hành khách; nghiệp vụ đặt chỗ được mô tả ở Giai đoạn 2 bên dưới.
- Frontend dùng dữ liệu từ API, có trạng thái trống khi database chưa có nội dung. Không tự thêm dữ liệu khi server khởi động; Giai đoạn 4 có CLI nhập demo chủ động.

Trong Admin, tạo danh mục → tạo tour → thêm URL ảnh/lịch trình/lịch khởi hành → chuyển tour sang `active` để xuất hiện trên trang công khai. Ảnh được quản lý bằng URL; upload file chưa nằm trong phiên bản này.

## Giai đoạn 2 đã triển khai

- Tạo booking và thông tin hành khách; Customer xem/hủy đơn chính chủ, Admin/Staff thao tác theo quyền.
- Giá chốt tại backend từ tour/lịch khởi hành, lưu snapshot theo từng hành khách; không nhận giá hoặc số chỗ do client tự gửi.
- Giữ chỗ mặc định 15 phút, khóa MySQL theo thứ tự nhất quán, chống giữ vượt sức chứa và chống tạo trùng khi gửi lại yêu cầu.
- Job hết hạn tự trả chỗ; hủy đơn trước giờ khởi hành trả chỗ một lần, lưu lịch sử trạng thái và tạo yêu cầu hoàn tiền nếu đã thanh toán.
- Thanh toán **mô phỏng**, webhook HMAC có timestamp, xử lý sự kiện lặp/đến muộn và hoàn tiền thử nghiệm. Không có giao dịch ngân hàng thật; mock luôn bị tắt trong production.
- Giao diện quản lý booking/thanh toán, sidebar xanh navy theo ảnh tham khảo; cổng đăng nhập nội bộ giữ bố cục đơn giản. Dashboard được bổ sung trong Giai đoạn 3 bên dưới.

Luồng dùng thử: chọn tour/lịch → Đặt tour → đăng nhập Customer → nhập liên hệ/hành khách → tạo booking → Thanh toán thử nghiệm → chọn thành công/thất bại. Xem trạng thái tại `/bookings`. Nhân viên vào `/admin/bookings` và `/admin/payments` bằng cổng nội bộ.

Staff cần được Admin cấp `bookings.read`, `bookings.write`, `payments.read`, `payments.write` theo công việc. Quyền đọc/ghi độc lập; để dùng biểu mẫu quản trị, cấp cả quyền đọc tương ứng.

Biến cấu hình mới có mặc định local, không cần ghi đè `.env` hiện có: `BOOKING_HOLD_MINUTES=15`, `BOOKING_EXPIRY_ENABLED=true`, `BOOKING_EXPIRY_INTERVAL_MS=60000`, `BOOKING_EXPIRY_BATCH_SIZE=100`, `PAYMENT_MODE=mock`. Webhook dùng khóa riêng dẫn xuất cho development nếu chưa có `PAYMENT_WEBHOOK_SECRET`; không đặt bí mật vào frontend.

Chi tiết hàm, API, chính sách giữ/hủy/hoàn và giới hạn thử nghiệm ở [Giai đoạn 2](docs/GIAI_DOAN_2.md).

## Giai đoạn 3 đã triển khai

- Dashboard `/admin`: số booking theo ngày, trạng thái, hành trình được đặt nhiều, tour, Customer, dòng tiền thu/hoàn và trạng thái mail. Staff chỉ nhận nhóm dữ liệu tương ứng quyền đọc; tiền mock tách khỏi tiền thật.
- `/admin/guides` và `/admin/trips`: hồ sơ hướng dẫn viên, phân công chống trùng lịch, guide trưởng, điểm/giờ tập trung, di chuyển/lưu trú/liên hệ khẩn cấp và danh sách khách theo quyền. Hoàn thành chuyến sau ngày kết thúc để mở điều kiện đánh giá.
- Bài viết `/articles`, tìm kiếm tổng hợp `/search`, biên tập tại `/admin/articles`; nháp/ẩn không có trong API Guest.
- Metadata title/description/canonical/Open Graph, JSON-LD, `/robots.txt`, `/sitemap.xml`. Khi bật `SERVE_FRONTEND=true`, Express phục vụ `frontend/dist` với metadata và nội dung công khai có sẵn trong HTML.
- Customer lưu `/wishlist`, theo dõi `/notifications`, xem `/account/reviews`; đánh giá chỉ cho khách đã hoàn thành tour và luôn chờ kiểm duyệt. Nhân viên duyệt tại `/admin/reviews`.
- Thông báo và email outbox cùng transaction booking, gửi sau commit, có lease/retry. Mặc định `EMAIL_MODE=file` lưu bản xem trước tại `.artifacts/mail`, **không gửi email thật**. Để gửi thật, cấu hình SMTP và `MAIL_FROM`; không ghi đè `.env` hiện có bằng file mẫu.

Staff cần thêm các quyền phù hợp: `dashboard.read`, `guides.read/write`, `trips.read/write`, `articles.read/write`, `reviews.read/write`. Xem dashboard cần quyền đọc module tương ứng; xem danh sách khách trong chuyến cần `bookings.read`; hoàn thành chuyến cần cả `trips.write` và `bookings.write`. Sau khi cấp quyền, tải lại trang để giao diện cập nhật.

Xem [Giai đoạn 3 và công dụng các hàm](docs/GIAI_DOAN_3.md) để cấu hình SMTP/SEO và nghiệm thu. Giai đoạn 3 giữ nguyên toàn bộ bảng/dữ liệu; Giai đoạn 4 có bộ dữ liệu demo nhập riêng theo yêu cầu. Ảnh vẫn quản lý bằng URL như phạm vi đã thống nhất.

## Giai đoạn 4 — Vận hành local, chưa deploy

- `/admin/reports`: báo cáo thu/hoàn/ròng theo ngày, tour và cổng; xuất CSV chống công thức bảng tính. Khoản thu thật và mock luôn tách riêng. Mặc định loại booking `DEMO-VN-*`; chọn **Chỉ dữ liệu DEMO-VN** để xem biểu đồ mẫu. Chỉ thống kê VND, theo ngày thu/hoàn thành công, không phải ngày tạo đơn.
- `/admin/audit-logs`: nhật ký booking, webhook, hoàn tiền và thao tác quản trị. Audit tài chính nằm trong cùng transaction; audit thao tác quản trị và đăng nhập được ghi best effort, lỗi ghi được đưa vào giám sát. Không ghi request body, JWT, mật khẩu hay giấy tờ.
- `/admin/system`: MySQL, số request/lỗi/độ trễ/bộ nhớ, lỗi gần đây và metadata backup. Staff cần được Admin cấp riêng `reports.read`, `logs.read`, `system.read`; không tự mở rộng quyền cũ.
- Backup snapshot InnoDB chỉ đọc đủ 21 bảng, gzip, checksum SHA-256, hỗ trợ AES-256-GCM bằng khóa riêng. Có CLI xác minh/phục hồi vào database rỗng khác; job định kỳ tùy chọn. Log lỗi cấu trúc lưu riêng ở `backend/.artifacts/logs`.
- Bổ sung CSP, Permissions-Policy, HSTS khi production dùng HTTPS và giới hạn timeout HTTP; có CLI kiểm tra cấu hình/quyền/sức chứa chỉ đọc. Các mục cấu hình production được để cho lần triển khai sau, không ghi đè `.env`.
- Kiểm thử cạnh tranh chỗ bằng MySQL thật dùng fixture riêng rồi dọn đúng các ID vừa tạo. Test thông thường dùng repository giả, không chạy CLI này tự động.

### Dữ liệu trong nước đã nhập

Đã nhập trực tiếp vào `webquanlytour_v2`: **9 tour**, **4 danh mục**, **18 bản ghi ảnh tour dùng 12 file ảnh**, **22 ngày lịch trình**, **27 lịch tương lai + 9 chuyến mẫu đã hoàn thành**, **6 bài cẩm nang**, **18 đánh giá demo**. Điểm đến gồm Hạ Long, Đà Nẵng/Hội An, Ninh Bình, Sa Pa, Phú Quốc và Đà Lạt. Có 18 booking/18 thanh toán mock và 3 Customer demo để minh họa báo cáo/đánh giá; các tài khoản này dùng email `example.invalid` và mật khẩu ngẫu nhiên không công bố.

Tour có slug `demo-vn-*`, đơn có mã `DEMO-VN-*`; nhận xét ghi rõ **không phải trải nghiệm khách thật**. Giá, lịch và dịch vụ là dữ liệu trình diễn. Bộ seed không sửa tài khoản hiện hữu, không UPDATE/DELETE nội dung cũ và không ALTER/CREATE bảng. Chạy lại không tạo trùng; server khởi động không tự seed.

Trang chủ bổ sung ảnh bìa, bộ lọc nhanh, 6 thẻ điểm đến, thẻ tour, cẩm nang và nhận xét theo dữ liệu API. Ảnh được tải từ Wikimedia Commons về `frontend/public/images/domestic`; tác giả, nguồn, giấy phép nằm trong [image-credits.json](frontend/public/image-credits.json), hiển thị tại `/image-credits` và liên kết ở footer. Ảnh minh họa điểm đến, không cam kết cảnh quan/dịch vụ của một tour cụ thể.

Chạy trong thư mục `backend`:

```bash
npm run backup
npm run backup:verify -- <ten-file-backup>
npm run seed:domestic
npm run test:concurrency
npm run audit:security
```

`seed:domestic` tự sao lưu và xác minh trước khi nhập, rồi commit toàn bộ dữ liệu trong một transaction. `seed:images` chỉ cần khi muốn tải lại ảnh; bộ ảnh đã có trong project. Các lệnh nhập demo và kiểm thử MySQL từ chối chạy khi `NODE_ENV=production`.

Backup được lưu trong `backend/.artifacts/backups` và bị Git bỏ qua. Local hiện dùng backup không mã hóa; không chia sẻ file này. Để bật lịch, đặt `BACKUP_INTERVAL_HOURS=24`; production cần khóa riêng `BACKUP_ENCRYPTION_KEY` gồm 64 ký tự hex, giữ khóa ngoài thư mục backup. Chưa bật lịch tự động trên `.env` của bạn. Tool hiện giữ snapshot trong RAM, phù hợp database dự án nhỏ; dữ liệu lớn cần chuyển sang công cụ streaming.

Chỉ phục hồi vào database rỗng **khác** `DB_NAME`, do người vận hành tạo sẵn:

```bash
npm run backup:restore -- <ten-file-backup> --empty-target <database_rong_rieng>
```

Tool không DROP/TRUNCATE và từ chối đích có bảng. Nếu phục hồi gặp lỗi DDL, đích có thể còn bảng rỗng; kiểm tra đích trước khi thử lại. Đã kiểm tra checksum/giải nén và round-trip mã hóa; chưa chạy phục hồi lên MySQL thật hay thiết lập bản sao ngoài máy. Log tối đa 5 MiB/ngày, cần người vận hành quản lý lưu trữ dài hạn. Giám sát hiện thuộc một tiến trình, chưa tích hợp dịch vụ cảnh báo bên ngoài.

Chi tiết chức năng và công dụng hàm: [Giai đoạn 4](docs/GIAI_DOAN_4.md). **Deploy frontend/backend/database được hoãn theo yêu cầu.** Nếu dùng Express phục vụ bản build local, đặt `SERVE_FRONTEND=true`, đồng bộ `SITE_URL` và `PUBLIC_ORIGIN` với origin đang mở để tải được module JavaScript có CORS.

## Kiểm tra

Trong `backend`: `npm test`. Trong `frontend`: `npm test` và `npm run build`.

Các test dùng repository/pool giả lập và JWT/bcrypt thật, không ghi DB thật. `/api/health` truy vấn MySQL chỉ đọc, trả `503` nếu DB không sẵn sàng. Khi chạy server, MySQL phải kết nối thành công trước khi mở cổng HTTP.

Xem [chức năng Giai đoạn 1](docs/GIAI_DOAN_1.md), [Giai đoạn 2](docs/GIAI_DOAN_2.md), [Giai đoạn 3](docs/GIAI_DOAN_3.md), [hợp đồng API](docs/API.md) và [cổng đăng nhập nội bộ](docs/BAO_MAT_DANG_NHAP.md).
