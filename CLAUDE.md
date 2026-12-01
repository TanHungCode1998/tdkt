# CLAUDE.md

Tệp này là bộ nhớ của dự án cho Claude và cho người tiếp nhận. **Đọc tệp này và
`docs/tien-do.md` trước khi làm bất cứ việc gì.** Cập nhật `docs/tien-do.md` sau mỗi
phần việc; ghi quyết định mới vào `docs/quyet-dinh.md`.

## Dự án là gì

Hệ thống tra cứu và quản lý **thi đua – khen thưởng**: quyết định khen thưởng, quyết
định công nhận sáng kiến, văn bản pháp luật, tài liệu cụm/khối thi đua, tuyên truyền,
biểu mẫu và quy trình đề xuất. Người xem tra cứu công khai; cán bộ đăng nhập để cập nhật.

- Đây là **hệ thống riêng biệt**, không thuộc và không dùng hạ tầng của phuongtanhung.gov.vn.
- Giao diện lấy theo file mẫu `hdtdkt.tanhung.html` (một Claude Artifact đã tải về,
  nằm trong thư mục dự án của chủ dự án, không có trong kho này).
- Ngôn ngữ giao diện, tài liệu, chú thích mã: **tiếng Việt**.

## Công nghệ (đã chốt, xem docs/quyet-dinh.md)

| Phần | Lựa chọn |
| --- | --- |
| Front-end | React + Vite, CSS lấy từ file mẫu, không thư viện giao diện |
| Back-end | Google Apps Script, triển khai Web app (chạy bằng tài khoản Google chung) |
| Dữ liệu | Google Sheets (một bảng tính, mỗi bảng một trang tính) |
| Tệp PDF, ảnh | Google Drive của tài khoản chung, thư mục `Tep-dinh-kem/<bang>` |
| Đăng nhập | Google Identity Services, ID token kiểm tra ở Apps Script, theo trang tính `nguoidung` |
| Host | Cloudflare Pages, giai đoạn đầu dùng địa chỉ `*.pages.dev` miễn phí |
| Mã nguồn | Kho GitHub `TanHungCode1998/tdkt` (tài khoản TunPham cũ đã bị khóa) |

## Cấu trúc kho

```
back-end/        Mã Google Apps Script (Schema.gs, Setup.gs, Api.gs)
data/seed/       Dữ liệu mẫu đã tách từ file mẫu (CSV + JSON), có trong git
data/files/      PDF, ảnh, logo tách từ file mẫu (KHÔNG đưa vào git, tạo lại bằng tools/)
docs/            Quyết định, mô hình dữ liệu, tiến độ, hướng dẫn cài đặt
tools/           Script hỗ trợ (tách dữ liệu từ file mẫu)
back-end/tests/  Kiểm thử chạy bằng Node (giả lập Apps Script)
front-end/       (giai đoạn 4) ứng dụng React (Vite)
```

## Lệnh thường dùng

```bash
python3 -I tools/extract_sample.py <file-mau.html> data   # tách dữ liệu, PDF, ảnh
node back-end/tests/setup.test.js && node back-end/tests/api.test.js        # kiểm thử Apps Script (cần data/files)
```

## Quy ước

- Thứ tự cột của mỗi bảng khai báo ở `back-end/Schema.gs` (SCHEMA) và phải khớp
  `COLUMNS` trong `tools/extract_sample.py`. Đổi cột thì sửa cả hai và `docs/du-lieu.md`.
- Mọi ô trong Sheets lưu dạng văn bản; ngày theo dạng `YYYY-MM-DD`.
- Cột tệp (`fileId`, `anhId`) chứa **ID tệp Google Drive**.
- Không ghi bí mật (Client ID OAuth thì được, nó công khai; không ghi mật khẩu, token) vào kho.
- Apps Script không trả lời preflight CORS: front-end gửi POST với `Content-Type: text/plain`,
  ID token nằm trong thân yêu cầu, không dùng header `Authorization`.
- Mọi thay đổi dữ liệu từ khu quản trị phải ghi vào trang tính `nhatky`.

## Tiết kiệm token (yêu cầu của chủ dự án, bắt buộc)

- Chỉ đọc đúng phần cần: dùng `grep`, `head`, đọc theo dòng; không đọc nguyên tệp lớn.
- Không bao giờ đọc nguyên file mẫu `hdtdkt.tanhung.html` (35 MB): dữ liệu đã tách sẵn ở
  `data/seed/`; cần gì thêm thì trích bằng script, chỉ in kết quả ngắn.
- Không mở PDF, ảnh, `seed.json` nếu không thật cần; xem CSV bằng `head`.
- Trước một bước phải đọc hoặc viết rất nhiều nội dung (cả thư mục, nhiều tệp lớn,
  sinh hàng nghìn dòng mã), báo chủ dự án trước và đề xuất cách gọn hơn.
- Chạy lại kiểm thử chỉ phần liên quan; không lặp lại việc đã làm. Trả lời ngắn.
