# Các quyết định của dự án

Mới nhất ở trên. Mỗi quyết định ghi ngày, nội dung và lý do.

| Ngày | Quyết định | Lý do |
| --- | --- | --- |
| 2026-12-01 | Giai đoạn đầu dùng địa chỉ `*.pages.dev` miễn phí; mua tên miền riêng sau khi dùng thử | Dùng thử trước khi chi tiền; tên miền thêm sau không phải làm lại gì |
| 2026-12-01 | Mã nguồn đặt trong kho GitHub `TanHungCode1998/tdkt` (tài khoản TunPham bị khóa) | Lưu phiên bản; Cloudflare Pages tự build từ GitHub |
| 2026-12-01 | Host front-end trên Cloudflare Pages | Hệ thống riêng biệt, không dùng hosting/tên miền của phuongtanhung.gov.vn |
| 2026-12-01 | Back-end Google Apps Script, front-end React (Vite) | Lượt truy cập mỗi ngày ít, nằm trong hạn mức miễn phí; không phải duy trì máy chủ PHP |
| 2026-12-01 | Dữ liệu ở Google Sheets, tệp ở Google Drive của một tài khoản Google chung do bộ phận đứng tên | Miễn phí (15 GB), cán bộ quen dùng bảng tính |
| 2026-12-01 | Đăng nhập bằng tài khoản Google theo danh sách email (trang tính `nguoidung`) | Không phải tự lưu mật khẩu |
| 2026-12-01 | Giao diện theo file mẫu `hdtdkt.tanhung.html` | Yêu cầu của chủ dự án |

## Các phương án đã cân nhắc và không chọn

- **PHP + Google Sheets trên hosting LiteSpeed** (giống phuongtanhung.gov.vn): chủ dự án muốn dùng React và không phụ thuộc hosting PHP.
- **Cloudflare Workers làm API**: nhanh hơn nhưng phải tự quản lý OAuth và token; để dành nếu Apps Script quá chậm.
- **Firebase**: dữ liệu không nằm ở Drive/Sheets, cán bộ không sửa bằng bảng tính được.

## Giới hạn đã biết của Apps Script (cần kiểm tra lại khi chạy thật)

- Không có preflight CORS: chỉ gửi được "simple request" (`text/plain`).
- Web app phải mở "Bất kỳ ai" (ANYONE_ANONYMOUS); quyền ghi do mã tự kiểm tra bằng ID token.
- Mỗi lần gọi thường 1 đến 3 giây; cần bộ đệm (CacheService + trình duyệt).
- Hạn mức tài khoản Gmail: 6 phút mỗi lần chạy, khoảng 30 lần chạy đồng thời (theo trí nhớ, chưa đối chiếu tài liệu Google).
- Tải tệp qua base64 trong thân yêu cầu: giới hạn PDF khoảng 10 MB.
