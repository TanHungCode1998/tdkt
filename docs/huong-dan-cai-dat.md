# Hướng dẫn cài đặt: dựng dữ liệu (giai đoạn 2)

Làm một lần, mất khoảng 15 phút. Tất cả các bước đăng nhập bằng **tài khoản Google
chung của bộ phận**, không dùng Gmail cá nhân.

## 1. Tạo dự án Apps Script

1. Vào <https://script.google.com>, chọn **Dự án mới**, đặt tên `Thi dua - Khen thuong API`.
2. Mở **Cài đặt dự án** (biểu tượng bánh răng), bật **Hiển thị tệp kê khai "appsscript.json"**.
3. Trong phần **Trình chỉnh sửa**, tạo các tệp và dán nội dung tương ứng từ thư mục
   `apps-script/` của kho này:
   - `appsscript.json` (thay toàn bộ nội dung có sẵn)
   - `Schema.gs`
   - `Setup.gs`
   - Xóa tệp `Code.gs` mặc định nếu còn trống.

(Cách khác cho người quen dòng lệnh: dùng công cụ `clasp` của Google để đẩy thư mục `apps-script/`.)

## 2. Tạo bảng tính và thư mục

1. Chọn hàm `buoc1_TaoCoSoDuLieu` ở thanh trên, bấm **Chạy**.
2. Lần đầu Google hỏi quyền: chọn tài khoản chung, **Nâng cao**, **Đi tới dự án**, **Cho phép**.
   (Cảnh báo "ứng dụng chưa được xác minh" là bình thường với dự án tự viết.)
3. Mở **Nhật ký thực thi**: có 3 đường dẫn (bảng tính, thư mục gốc, thư mục nạp ban đầu).

## 3. Tải dữ liệu mẫu lên Drive

1. Giải nén tệp `du-lieu-mau.zip` (chủ dự án nhận kèm), được thư mục `data/` gồm `seed/` và `files/`.
2. Mở đường dẫn **thư mục nạp ban đầu** (`Du-lieu-nap-ban-dau`) ở bước trước.
3. Kéo thả hai thư mục `seed` và `files` vào đó. Chờ tải xong (khoảng 27 MB).

## 4. Nạp dữ liệu

1. Quay lại Apps Script, chọn hàm `buoc2_NapDuLieuMau`, bấm **Chạy**.
2. Nhật ký phải báo: `qd: thêm 23`, `vb: thêm 13`, `ck: thêm 2`, `tt: thêm 7`, `bm: thêm 7`,
   `cfg quytrinh: đã thêm`, `cfg cumkhoi: đã thêm`.
3. PDF và ảnh được chuyển sang `Tep-dinh-kem/<bang>` và mở quyền xem bằng liên kết.
   Chạy lại hàm này không tạo dữ liệu trùng.

## 5. Thêm người được cập nhật

Mở bảng tính, trang tính `nguoidung`, mỗi cán bộ một dòng:

| email | hoTen | vaiTro | trangThai |
| --- | --- | --- | --- |
| (email Google của cán bộ) | Họ tên | `quantri` hoặc `bientap` | `hoatdong` |

`quantri` được thêm, sửa, xóa mọi thứ và quản lý người dùng; `bientap` được thêm, sửa dữ liệu.

## Khi gặp lỗi

- **"Không mở được quyền xem"**: tài khoản thuộc Google Workspace có chính sách chặn chia sẻ ra ngoài. Báo lại để đổi cách phục vụ tệp.
- **"Không thấy tệp ... trong thư mục nạp ban đầu"**: tệp chưa tải lên xong; chờ rồi chạy lại `buoc2_NapDuLieuMau`.
- Đọc `nhatky` trong bảng tính để xem lần nạp đã làm gì.

# Giai đoạn 3: bật API

## 6. Thêm mã API

Trong dự án Apps Script, tạo thêm tệp `Api.gs` và dán nội dung `apps-script/Api.gs`.

## 7. Tạo OAuth Client ID (cho nút "Đăng nhập bằng Google")

1. Vào <https://console.cloud.google.com>, đăng nhập tài khoản chung, tạo dự án `thidua-khenthuong`.
2. **APIs & Services → OAuth consent screen**: chọn **External**, điền tên ứng dụng và email hỗ trợ, lưu.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, loại **Web application**.
4. Mục **Authorized JavaScript origins** thêm: `http://localhost:5173` (chạy thử trên máy) và
   địa chỉ Cloudflare Pages sau này (vd `https://tdkt.pages.dev`).
5. Sao chép **Client ID** (dạng `....apps.googleusercontent.com`). Client ID không phải bí mật.
6. Quay lại Apps Script: **Cài đặt dự án → Thuộc tính tập lệnh → Thêm**: tên `CLIENT_ID`, giá trị là Client ID vừa chép.

## 8. Triển khai Web app

1. **Triển khai → Triển khai mới → Loại: Ứng dụng web**.
2. **Thực thi với tư cách**: Tôi (tài khoản chung). **Người có quyền truy cập**: Bất kỳ ai.
3. Bấm **Triển khai**, cho phép quyền, chép **URL ứng dụng web** (kết thúc bằng `/exec`).
4. Mở `URL/exec?action=ping` trên trình duyệt: phải thấy `{"ok":true,...}`.
5. Gửi URL đó và Client ID cho người làm front-end (giai đoạn 4).

Khi sửa mã sau này: **Triển khai → Quản lý triển khai → sửa (bút chì) → Phiên bản: Phiên bản mới**.
Không tạo triển khai mới, để URL giữ nguyên.

"Bất kỳ ai" nghĩa là ai cũng **gọi** được API, nhưng chỉ đọc được dữ liệu công khai.
Mọi lệnh ghi đều kiểm tra token Google và trang tính `nguoidung`.
