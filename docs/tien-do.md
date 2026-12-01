# Tiến độ

Cập nhật sau mỗi phần việc. Mới nhất ở trên.

## Kế hoạch 5 giai đoạn

| # | Giai đoạn | Trạng thái |
| --- | --- | --- |
| 1 | Chuẩn bị: tài khoản Google chung (bật xác minh 2 bước), danh sách email cán bộ | Chủ dự án đang làm |
| 2 | Dữ liệu: bảng tính, thư mục Drive, nạp dữ liệu mẫu và 23 PDF | **Mã xong, chờ chạy trên tài khoản chung** |
| 3 | API Apps Script: đọc công khai có bộ đệm, ghi có kiểm tra đăng nhập, tải tệp, nhật ký | **Mã xong, chờ triển khai trên tài khoản chung** |
| 4 | Giao diện React: 7 màn hình như file mẫu, tìm kiếm không dấu, khu quản trị | Chưa làm |
| 5 | Thử nghiệm, đo tốc độ, kiểm tra hạn mức, đưa lên Cloudflare Pages | Chưa làm |

## Nhật ký

### 2026-12-01: giai đoạn 3 (API)

- `back-end/Api.gs`: `doGet` (`all`, `ping`), `doPost` (`me`, `save`, `delete`, `upload`, `saveCfg`, `users`, `saveUser`, `log`). Danh sách và định dạng ở đầu tệp.
- Quyền: `bientap` thêm/sửa/tải tệp/sửa hướng dẫn; `quantri` thêm quyền xóa bản ghi, quản lý người dùng, xem nhật ký.
- Đăng nhập: kiểm tra ID token qua `oauth2.googleapis.com/tokeninfo` (aud = Script Property `CLIENT_ID`), đệm 10 phút.
- Bộ đệm dữ liệu công khai: CacheService chia mảnh 90 KB, 6 giờ, xóa khi có ghi.
- Tệp: chỉ PDF/ảnh, tối đa 10 MB, kiểm tra chữ ký `%PDF`; xóa bản ghi thì tệp vào thùng rác.
- `back-end/tests/gas-mock.js` (giả lập dùng chung), `back-end/tests/api.test.js`.
- Việc tiếp theo: chủ dự án làm bước 6–8 trong `docs/huong-dan-cai-dat.md`; tôi làm giai đoạn 4 (React).

### 2026-12-01: giai đoạn 2 (dữ liệu)

- `tools/extract_sample.py`: tách từ file mẫu ra `data/seed/*.csv`, `cfg.json`, `seed.json`,
  23 PDF (`data/files/pdf/<id>.pdf`), 7 ảnh tin bài, logo và banner (`data/files/brand/`).
- `back-end/Schema.gs`: khai báo 9 trang tính, cột, giá trị lựa chọn.
- `back-end/Setup.gs`: `buoc1_TaoCoSoDuLieu`, `buoc2_NapDuLieuMau` (chạy lại an toàn).
- `back-end/tests/setup.test.js`: giả lập Apps Script, kiểm tra tạo bảng và nạp đủ dữ liệu.
- Việc tiếp theo: chủ dự án chạy theo `docs/huong-dan-cai-dat.md`, rồi làm giai đoạn 3.
