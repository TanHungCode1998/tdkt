/**
 * Cấu trúc dữ liệu của hệ thống. Mỗi bảng là một trang tính trong Google Sheets,
 * dòng 1 là tên cột. Thứ tự cột phải khớp với COLUMNS trong tools/extract_sample.py.
 *
 * Tài liệu đầy đủ: docs/du-lieu.md
 */

/** Cột hệ thống, tự thêm vào cuối mọi bảng nghiệp vụ. */
var SYSTEM_COLUMNS = ['capNhat', 'nguoiCapNhat'];

/** Danh sách lựa chọn dùng chung (giống file mẫu). */
var ENUMS = {
  cap: ['phuong', 'tp', 'tw'],
  tinhTrang: ['con', 'het', 'kt'],
  loaiVb: ['Luật', 'Nghị định', 'Quyết định của Thủ tướng', 'Thông tư', 'Văn bản TP.HCM', 'Văn bản phường', 'Khác'],
  loaiCk: ['Hướng dẫn', 'Quy chế', 'Kế hoạch', 'Giao ước thi đua', 'Bảng tiêu chí chấm điểm', 'Biên bản', 'Báo cáo', 'Khác'],
  loaiTt: ['Bài báo', 'Tin, bài của phường', 'Gương điển hình', 'Video', 'Khác'],
  nhomBm: ['Báo cáo thành tích', 'Hồ sơ đề nghị khen thưởng', 'Sáng kiến', 'Khác'],
  vaiTro: ['quantri', 'bientap'],
  trangThai: ['hoatdong', 'khoa']
};

/**
 * key: tên trang tính. columns: cột nghiệp vụ. required: bắt buộc nhập.
 * files: cột chứa ID tệp trên Drive. enums: cột -> danh sách lựa chọn.
 * public: true nếu người xem không đăng nhập được đọc.
 */
var SCHEMA = {
  qd: {
    title: 'Quyết định khen thưởng',
    columns: ['id', 'cap', 'so', 'ngay', 'nam', 'coQuan', 'hinhThuc', 'trichYeu', 'link', 'fileId'],
    required: ['cap', 'so', 'trichYeu'],
    files: ['fileId'],
    enums: { cap: ENUMS.cap },
    public: true
  },
  sk: {
    title: 'Quyết định công nhận sáng kiến',
    columns: ['id', 'so', 'ngay', 'coQuan', 'trichYeu', 'danhSach', 'link', 'fileId'],
    required: ['so', 'trichYeu'],
    files: ['fileId'],
    enums: {},
    public: true
  },
  vb: {
    title: 'Văn bản pháp luật',
    columns: ['id', 'loai', 'so', 'ngay', 'coQuan', 'trichYeu', 'hieuLuc', 'tinhTrang', 'ghiChu', 'link', 'fileId', 'thuTu'],
    required: ['so', 'trichYeu'],
    files: ['fileId'],
    enums: { loai: ENUMS.loaiVb, tinhTrang: ENUMS.tinhTrang },
    public: true
  },
  ck: {
    title: 'Tài liệu cụm, khối thi đua',
    columns: ['id', 'loai', 'so', 'ngay', 'coQuan', 'trichYeu', 'link', 'fileId'],
    required: ['trichYeu'],
    files: ['fileId'],
    enums: { loai: ENUMS.loaiCk },
    public: true
  },
  tt: {
    title: 'Tuyên truyền',
    columns: ['id', 'loai', 'tieuDe', 'nguon', 'ngay', 'noiBat', 'tomTat', 'link', 'anhId', 'fileId'],
    required: ['tieuDe'],
    files: ['anhId', 'fileId'],
    enums: { loai: ENUMS.loaiTt, noiBat: ['', '1'] },
    public: true
  },
  bm: {
    title: 'Biểu mẫu',
    columns: ['id', 'ten', 'nhom', 'canCu', 'ghiChu', 'link', 'fileId', 'thuTu'],
    required: ['ten'],
    files: ['fileId'],
    enums: { nhom: ENUMS.nhomBm },
    public: true
  },
  cfg: {
    title: 'Nội dung hướng dẫn (JSON)',
    columns: ['khoa', 'giaTri'],
    required: ['khoa'],
    files: [],
    enums: {},
    public: true
  },
  nguoidung: {
    title: 'Người được quyền cập nhật',
    columns: ['email', 'hoTen', 'vaiTro', 'trangThai'],
    required: ['email', 'vaiTro'],
    files: [],
    enums: { vaiTro: ENUMS.vaiTro, trangThai: ENUMS.trangThai },
    public: false
  },
  nhatky: {
    title: 'Nhật ký thay đổi',
    columns: ['thoiGian', 'email', 'hanhDong', 'bang', 'banGhi', 'noiDung'],
    required: [],
    files: [],
    enums: {},
    public: false,
    noSystemColumns: true
  }
};

/** Toàn bộ cột của một bảng, kể cả cột hệ thống. */
function columnsOf_(key) {
  var t = SCHEMA[key];
  return t.noSystemColumns ? t.columns.slice() : t.columns.concat(SYSTEM_COLUMNS);
}
