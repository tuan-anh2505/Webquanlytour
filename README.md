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

Để thử luồng khách, chọn tour và lịch, đăng nhập Customer rồi nhập thông tin hành khách. Từ chi tiết đặt chỗ, mở **Chọn phương thức thanh toán**, chọn ngân hàng, MoMo, Visa hoặc QR, sau đó mô phỏng giao dịch thành công hay thất bại. Dùng **Đổi phương thức** khi giao dịch còn chờ và thời gian giữ chỗ còn hiệu lực. Thời hạn giữ chỗ tiếp tục tính từ lúc tạo booking. QR chứa thông báo kiểm thử để quét bằng camera. Xem trạng thái tại `/bookings`. Nhân viên vào `/admin/bookings` và `/admin/payments` bằng cổng nội bộ.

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

- `/admin/reports` thống kê thu, hoàn và ròng bằng VND theo ngày giao dịch thành công, tour và cổng thanh toán. Có thể xuất CSV. Phạm vi mặc định là **Vận hành**. Chọn **Bộ dữ liệu kiểm thử** để xem giao dịch được tạo khi khởi tạo dự án.
- `/admin/audit-logs`: nhật ký booking, webhook, hoàn tiền và thao tác quản trị. Audit tài chính nằm trong cùng transaction; audit thao tác quản trị và đăng nhập được ghi best effort, lỗi ghi được đưa vào giám sát. Không ghi request body, JWT, mật khẩu hay giấy tờ.
- `/admin/system`: MySQL, số request/lỗi/độ trễ/bộ nhớ, lỗi gần đây và metadata backup. Staff cần được Admin cấp riêng `reports.read`, `logs.read`, `system.read`; không tự mở rộng quyền cũ.
- Backup snapshot InnoDB chỉ đọc đủ 21 bảng, gzip, checksum SHA-256, hỗ trợ AES-256-GCM bằng khóa riêng. Có CLI xác minh/phục hồi vào database rỗng khác; job định kỳ tùy chọn. Log lỗi cấu trúc lưu riêng ở `backend/.artifacts/logs`.
- Bổ sung CSP, Permissions-Policy, HSTS khi production dùng HTTPS và giới hạn timeout HTTP; có CLI kiểm tra cấu hình/quyền/sức chứa chỉ đọc. Các mục cấu hình production được để cho lần triển khai sau, không ghi đè `.env`.
- Kiểm thử cạnh tranh chỗ bằng MySQL thật dùng fixture riêng rồi dọn đúng các ID vừa tạo. Test thông thường dùng repository giả, không chạy CLI này tự động.

### Dữ liệu trong nước đã nhập

Đã nhập trực tiếp vào `webquanlytour_v2`: **9 tour**, **4 danh mục**, **18 bản ghi ảnh tour dùng 12 file ảnh**, **22 ngày lịch trình**, **27 lịch tương lai + 9 chuyến mẫu đã hoàn thành**, **6 bài cẩm nang**, **18 đánh giá demo**. Điểm đến gồm Hạ Long, Đà Nẵng/Hội An, Ninh Bình, Sa Pa, Phú Quốc và Đà Lạt. Có 18 booking/18 thanh toán mock và 3 Customer demo để minh họa báo cáo/đánh giá; các tài khoản này dùng email `example.invalid` và mật khẩu ngẫu nhiên không công bố.

Tour có slug `demo-vn-*` và đơn khởi tạo có mã `DEMO-VN-*` để truy vết. Nhận xét từ tài khoản khởi tạo được giữ trong cơ sở dữ liệu phục vụ kiểm thử, và bị loại khỏi trang chủ, điểm sao, danh sách công khai và hàng chờ kiểm duyệt. Danh sách người dùng, đơn đặt tour, thanh toán và dashboard vận hành loại các bản ghi khởi tạo tương ứng. Giá và lịch tour hiện dùng làm thông tin tham khảo.

Trang chủ có bộ lọc nhanh, thẻ điểm đến, cẩm nang và ba video Hạ Long, Hội An và Đà Lạt. Tour phù hợp hiển thị video của điểm đến. Video lưu trong `frontend/public/media/destinations` và phát khi khách bấm. Trang `/image-credits` ghi tác giả, giấy phép và thay đổi của ảnh và video lấy từ Wikimedia Commons. [Danh mục ảnh](frontend/public/image-credits.json), [Danh mục video](frontend/src/data/destination-films.json)

Chạy trong thư mục `backend`:

```bash
npm run backup
npm run backup:verify -- <ten-file-backup>
npm run seed:domestic
npm run test:concurrency
npm run audit:security
```

`seed:domestic` tự sao lưu và xác minh trước khi nhập, rồi commit toàn bộ dữ liệu trong một transaction. `seed:images` chỉ cần khi muốn tải lại ảnh; bộ ảnh đã có trong project. Các lệnh nhập demo và kiểm thử MySQL từ chối chạy khi `NODE_ENV=production`.

`npm run refresh:domestic` xem trước những trường nội dung gốc có thể cập nhật. `npm run refresh:domestic -- --apply` xác minh backup rồi biên tập lại các trường vẫn khớp bản khởi tạo. Công cụ giữ phần chỉnh sửa riêng của quản trị viên. Các bài cẩm nang hỗ trợ tiêu đề mục bắt đầu bằng `##` và các đoạn cách nhau bằng dòng trống.

Backup được lưu trong `backend/.artifacts/backups` và bị Git bỏ qua. Bản tự động nén gzip, kiểm tra toàn vẹn sau khi ghi và giữ theo số lượng. Cấu hình mặc định được chọn cho máy local là **24 giờ một lần, giữ 7 bản tự động gần nhất**. Khi một bản mới đã được xác minh, hệ thống dọn các bản tự động cũ vượt giới hạn. Bản CLI và bản sao trước khi nhập dữ liệu nằm ngoài giới hạn này.

Trong `backend/.env`, đặt `BACKUP_INTERVAL_HOURS=24`, `BACKUP_KEEP_COUNT=7` và cấu hình khóa riêng `BACKUP_ENCRYPTION_KEY` gồm 64 ký tự hex để mã hóa AES-256-GCM. Khởi động lại backend sau khi đổi cấu hình. Backend kiểm tra ngay khi khởi động và mỗi giờ khi đang chạy. Nếu máy tắt lúc đến hạn, lịch được kiểm tra lại lần khởi động tiếp theo. Xem lịch, bản sao và kích thước tại **Giám sát & sao lưu** (`/admin/system`). Cất khóa mã hóa tách khỏi file backup để có thể phục hồi nếu máy gặp sự cố.

Dung lượng phụ thuộc kích thước bản nén, xấp xỉ kích thước một bản nhân số phiên bản được giữ. Công cụ hiện gom snapshot trong RAM. Khi database lớn hơn, chuyển sang công cụ sao lưu theo luồng để giới hạn RAM.

Chỉ phục hồi vào database rỗng **khác** `DB_NAME`, do người vận hành tạo sẵn:

```bash
npm run backup:restore -- <ten-file-backup> --empty-target <database_rong_rieng>
```

Tool không DROP/TRUNCATE và từ chối đích có bảng. Nếu phục hồi gặp lỗi DDL, đích có thể còn bảng rỗng; kiểm tra đích trước khi thử lại. Đã kiểm tra checksum/giải nén và round-trip mã hóa; chưa chạy phục hồi lên MySQL thật hay thiết lập bản sao ngoài máy. Log tối đa 5 MiB/ngày, cần người vận hành quản lý lưu trữ dài hạn. Giám sát hiện thuộc một tiến trình, chưa tích hợp dịch vụ cảnh báo bên ngoài.

Chi tiết chức năng và công dụng hàm: [Giai đoạn 4](docs/GIAI_DOAN_4.md). **Deploy frontend/backend/database được hoãn theo yêu cầu.** Nếu dùng Express phục vụ bản build local, đặt `SERVE_FRONTEND=true`, đồng bộ `SITE_URL` và `PUBLIC_ORIGIN` với origin đang mở để tải được module JavaScript có CORS.

## Danh mục, tư vấn và khuyến mãi

- Trang tour lọc theo nơi đi, điểm đến, thời lượng, ngày, số chỗ cần dùng và giá. Khi lọc theo lịch, giá và chỗ còn lại thuộc cùng một lịch phù hợp. Trang chi tiết cho xem ngày đi/về, chọn số hành khách và tính tạm giá trước khi đăng nhập đặt tour.
- `/lien-he`, `/dich-vu/combo` và `/dich-vu/visa` tiếp nhận yêu cầu của khách. Nhân viên có `consultations.read` xem tại `/admin/consultations`. Quyền `consultations.write` dùng để đánh dấu trạng thái. Yêu cầu được lưu trong `notifications` với loại riêng, tách khỏi thông báo tài khoản. Hệ thống cần có ít nhất một Admin hoạt động để nhận yêu cầu.
- `/admin/company` dùng quyền `company.write` và lưu hồ sơ `company_profile.id=1`. Có thể đặt `VITE_ZALO_URL` và `VITE_MESSENGER_URL` theo kênh tư vấn doanh nghiệp xác nhận. Khối nội dung hỗ trợ trên trang quản trị liệt kê các slug bài viết dùng để công bố chính sách và ưu đãi. Dùng danh mục slug `combo` cho các sản phẩm combo đã nhập.
- `/admin/promotions` quản lý mã giảm giá, thời hạn, trần và lượt dùng. Khách kiểm tra mã tại form đặt chỗ. Backend áp dụng lại trong transaction tạo đơn và lưu giá đã chốt vào booking. Staff cần được cấp quyền đọc hoặc ghi tương ứng.

## Kiểm thử VNPAY Sandbox

1. Đăng ký thông tin kết nối ở cổng Sandbox từ tài liệu VNPAY để nhận `vnp_TmnCode` và `vnp_HashSecret` qua email. [Tài liệu kết nối VNPAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)
2. Chạy môi trường kiểm thử với database riêng. Dùng một HTTPS origin phục vụ frontend và chuyển tiếp các request `/api` tới Express. Cùng origin này được dùng khi trình duyệt khởi tạo đơn và quay về từ VNPAY.
3. Đặt `PAYMENT_MODE=vnpay-sandbox`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` và `VNPAY_PUBLIC_ORIGIN` trong môi trường backend. Khai báo IPN `<origin>/api/payments/vnpay/ipn` với VNPAY. Đường quay lại của trình duyệt là `<origin>/api/payments/vnpay/return`.
4. Đặt thử tour và mở VNPAY từ trang chọn phương thức. Kiểm tra trạng thái trên trang giao dịch và báo cáo. Chỉ IPN được xác minh mới cập nhật giao dịch. Khoản thu thử được tách khỏi doanh thu thật. Kiểm thử kỹ các trường hợp giá không khớp, gửi IPN lặp và giao dịch đến sau khi hết hạn giữ chỗ.

Để nhận tiền thật, doanh nghiệp đăng ký **cổng thanh toán website** với VNPAY, cung cấp hồ sơ theo loại hình và ký hợp đồng để được cấp thông tin production. Việc mở cổng thật còn cần kiểm thử đối soát, truy vấn trạng thái và hoàn tiền. Trong bản hiện tại, VNPAY Sandbox chỉ chạy ở môi trường thử nghiệm. [Đăng ký đối tác VNPAY](https://doitac.vnpay.vn/hdsd/pages/hdsd-merchant-omni/faq.html)

## Đưa website vào kinh doanh

1. **Chốt tour và thông tin doanh nghiệp.** Bắt đầu với 2–3 tour có giá, lịch và số chỗ đã xác nhận với đối tác. Nhập tên pháp nhân, mã số doanh nghiệp, địa chỉ, hotline và email hỗ trợ. Công bố nội dung gồm và không gồm, phụ thu, mốc hủy, điều kiện hoàn tiền, thông tin tập trung và đầu mối xử lý khiếu nại. Rà soát hồ sơ, giấy phép và điều kiện lữ hành nội địa áp dụng cho đơn vị vận hành. [Luật Du lịch](https://vanban.chinhphu.vn/default.aspx?docid=190290&pageid=27160)
2. **Hoàn tất thủ tục website và chính sách dữ liệu.** Vì website dự kiến bán tour trực tiếp và có đặt hàng trực tuyến, đối chiếu quy trình thông báo nền tảng với cơ quan phụ trách. Công bố chính sách dữ liệu cá nhân, giới hạn thông tin hành khách thu thập theo nhu cầu vận hành, quy định quyền truy cập và thời hạn lưu. Kiểm tra nghĩa vụ về dữ liệu với đơn vị tư vấn trước khi nhận thông tin giấy tờ. [Luật Thương mại điện tử](https://vanban.chinhphu.vn/?docid=216503&pageid=27160), [Nghị định 248/2026](https://vanban.chinhphu.vn/?docid=218747&pageid=27160), [Hướng dẫn Bộ Công Thương](https://online.gov.vn/tin-tuc?danhMuc=H%C6%B0%E1%BB%9Bng+d%E1%BA%ABn), [Luật Bảo vệ dữ liệu cá nhân](https://vanban.chinhphu.vn/?docid=214590&pageid=27160), [Nghị định 356/2025](https://vanban.chinhphu.vn/?docid=216387&pageid=27160)
3. **Ký hợp đồng cổng thanh toán và chạy sandbox.** Có thể bắt đầu bằng cổng hỗ trợ QR, ngân hàng và thẻ quốc tế, sau đó kết nối ví MoMo nếu cần. Xác nhận phương thức và phí với nhà cung cấp. Dùng trang thanh toán do cổng cung cấp để xử lý thông tin thẻ. Backend tạo đơn từ giá đã khóa, kiểm chữ ký webhook, mã đơn, số tiền và tiền tệ, xử lý callback lặp hoặc đến sau khi hết giữ chỗ. Đối soát thu và hoàn với báo cáo của cổng trước ngày mở bán. Bốn phương thức hiện tại dùng cho luồng mô phỏng nội bộ. [Cổng thanh toán VNPAY](https://vnpay.vn/dich-vu/0myhb8a9f2qm), [Đăng ký doanh nghiệp MoMo](https://developers.momo.vn/v3/vi/docs/payment/onboarding/merchant-profile/)
4. **Chuẩn bị môi trường vận hành độc lập.** Dùng tên miền và HTTPS, cơ sở dữ liệu riêng chỉ nạp dữ liệu đã xác minh, tài khoản MySQL giới hạn quyền, khóa JWT và webhook riêng, mã hóa backup và thử khôi phục. Cấu hình SMTP của doanh nghiệp và cảnh báo khi thanh toán lỗi hoặc webhook chậm. Giữ Staff theo đúng quyền công việc và bảo vệ khu nội bộ bằng giới hạn mạng. Kiểm tra giữ chỗ, báo đơn, hoàn tiền, nhật ký và quy trình xử lý sự cố trên staging trước khi bật cổng thật.
5. **Mở bán có kiểm soát.** Kiểm tra từng tour trên điện thoại, cho bộ phận điều hành xử lý một đợt đặt nhỏ, rồi theo dõi tỷ lệ xem tour đến đặt, tỷ lệ trả tiền thành công, thời gian phản hồi và tỷ lệ hủy. Mời khách đã đi tour chia sẻ đánh giá. Dùng ảnh/video của doanh nghiệp hoặc giữ hồ sơ tác giả và giấy phép cho tư liệu sử dụng.

## Kiểm tra

Trong `backend`: `npm test`. Trong `frontend`: `npm test` và `npm run build`.

Các test dùng repository/pool giả lập và JWT/bcrypt thật, không ghi DB thật. `/api/health` truy vấn MySQL chỉ đọc, trả `503` nếu DB không sẵn sàng. Khi chạy server, MySQL phải kết nối thành công trước khi mở cổng HTTP.

Xem [chức năng Giai đoạn 1](docs/GIAI_DOAN_1.md), [Giai đoạn 2](docs/GIAI_DOAN_2.md), [Giai đoạn 3](docs/GIAI_DOAN_3.md), [hợp đồng API](docs/API.md) và [cổng đăng nhập nội bộ](docs/BAO_MAT_DANG_NHAP.md).
