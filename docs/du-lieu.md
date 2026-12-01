# Mô hình dữ liệu

Một bảng tính Google tên **"Thi đua – Khen thưởng – Dữ liệu"**, mỗi bảng dưới đây là
một trang tính, dòng 1 là tên cột. Nguồn chuẩn: `apps-script/Schema.gs`.

Mọi bảng nghiệp vụ có thêm 2 cột hệ thống ở cuối: `capNhat` (thời điểm ISO) và
`nguoiCapNhat` (email). Mọi ô lưu dạng văn bản. Ngày dạng `YYYY-MM-DD`.

## Bảng nghiệp vụ (công khai)

| Trang tính | Nội dung | Cột | Bắt buộc | Dữ liệu mẫu |
| --- | --- | --- | --- | --- |
| `qd` | Quyết định khen thưởng | id, cap, so, ngay, nam, coQuan, hinhThuc, trichYeu, link, fileId | cap, so, trichYeu | 23 |
| `sk` | Quyết định công nhận sáng kiến | id, so, ngay, coQuan, trichYeu, danhSach, link, fileId | so, trichYeu | 0 |
| `vb` | Văn bản pháp luật | id, loai, so, ngay, coQuan, trichYeu, hieuLuc, tinhTrang, ghiChu, link, fileId, thuTu | so, trichYeu | 13 |
| `ck` | Tài liệu cụm, khối thi đua | id, loai, so, ngay, coQuan, trichYeu, link, fileId | trichYeu | 2 |
| `tt` | Tuyên truyền | id, loai, tieuDe, nguon, ngay, noiBat, tomTat, link, anhId, fileId | tieuDe | 7 |
| `bm` | Biểu mẫu | id, ten, nhom, canCu, ghiChu, link, fileId, thuTu | ten | 7 |
| `cfg` | Nội dung hướng dẫn | khoa, giaTri (JSON) | khoa | 2 (`quytrinh`, `cumkhoi`) |

Giá trị trong `cfg.giaTri`: `{"tieuDe", "canCu", "ghiChu", "buoc": [{"tieuDe", "noiDung"}]}`.

## Bảng nội bộ (không trả ra cho người xem)

| Trang tính | Nội dung | Cột |
| --- | --- | --- |
| `nguoidung` | Người được quyền cập nhật | email, hoTen, vaiTro (`quantri` / `bientap`), trangThai (`hoatdong` / `khoa`) |
| `nhatky` | Nhật ký thay đổi | thoiGian, email, hanhDong, bang, banGhi, noiDung |

## Giá trị lựa chọn

| Cột | Giá trị |
| --- | --- |
| `qd.cap` | `phuong` (cấp phường), `tp` (cấp thành phố), `tw` (cấp trung ương) |
| `vb.tinhTrang` | `con` (còn hiệu lực), `het` (hết hiệu lực), `kt` (cần kiểm tra) |
| `vb.loai` | Luật, Nghị định, Quyết định của Thủ tướng, Thông tư, Văn bản TP.HCM, Văn bản phường, Khác |
| `ck.loai` | Hướng dẫn, Quy chế, Kế hoạch, Giao ước thi đua, Bảng tiêu chí chấm điểm, Biên bản, Báo cáo, Khác |
| `tt.loai` | Bài báo, Tin, bài của phường, Gương điển hình, Video, Khác |
| `tt.noiBat` | `1` = đưa lên Tin nổi bật ở trang chủ, trống = không |
| `bm.nhom` | Báo cáo thành tích, Hồ sơ đề nghị khen thưởng, Sáng kiến, Khác |

## Tệp đính kèm trên Drive

```
Thi dua - Khen thuong/                 (thư mục gốc, trong Drive tài khoản chung)
├── Thi đua – Khen thưởng – Dữ liệu    (bảng tính)
├── Tep-dinh-kem/
│   ├── qd/  sk/  vb/  ck/  tt/  bm/   (PDF, ảnh theo bảng)
└── Du-lieu-nap-ban-dau/               (chỗ tải dữ liệu mẫu lên, dùng một lần)
```

Tệp của văn bản đã công bố được chia sẻ "Bất kỳ ai có đường liên kết đều xem được".
ID bảng tính và thư mục lưu trong Script Properties của dự án Apps Script
(`SPREADSHEET_ID`, `ROOT_FOLDER_ID`, `FILES_FOLDER_ID`, `SEED_FOLDER_ID`).
