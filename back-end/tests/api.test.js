// Kiểm thử Api.gs trên bản giả lập Apps Script. Chạy: node back-end/tests/api.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { createEnv } = require('./gas-mock');
const env = createEnv(['Schema.gs', 'Setup.gs', 'Api.gs']);
const { ctx, tokens, store, sheetsById, filesById, foldersById, FakeFile, ROOT } = env;

// Dựng dữ liệu như hướng dẫn cài đặt.
ctx.buoc1_TaoCoSoDuLieu();
const seed = foldersById[store.SEED_FOLDER_ID];
const upload = (dir, folder) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) upload(path.join(dir, e.name), folder.createFolder(e.name));
    else new FakeFile(e.name, fs.readFileSync(path.join(dir, e.name)), folder);
  }
};
upload(path.join(ROOT, 'data'), seed);
ctx.buoc2_NapDuLieuMau();
const ss = sheetsById[store.SPREADSHEET_ID];
store.CLIENT_ID = 'client-123';
ss.getSheetByName('nguoidung').appendRow(['admin@example.com', 'Quản trị', 'quantri', 'hoatdong']);
ss.getSheetByName('nguoidung').appendRow(['bt@example.com', 'Biên tập', 'bientap', 'hoatdong']);
ss.getSheetByName('nguoidung').appendRow(['khoa@example.com', 'Bị khóa', 'bientap', 'khoa']);

const exp = Math.floor(Date.now() / 1000) + 3600;
const tok = (email, extra = {}) => ({ aud: 'client-123', iss: 'https://accounts.google.com', email, email_verified: 'true', exp: String(exp), ...extra });
tokens.tAdmin = tok('Admin@Example.com');
tokens.tBt = tok('bt@example.com');
tokens.tKhoa = tok('khoa@example.com');
tokens.tLa = tok('la@example.com');
tokens.tSaiApp = tok('admin@example.com', { aud: 'khac' });

const get = (action) => JSON.parse(ctx.doGet({ parameter: { action } }).body);
const post = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).body);
const fail = (res, re) => { assert.strictEqual(res.ok, false, 'phải lỗi'); assert.match(res.error, re); };

// Đọc công khai
let all = get('all');
assert.ok(all.ok);
assert.strictEqual(all.data.qd.length, 23);
assert.strictEqual(all.data.vb.length, 13);
assert.ok(all.data.cfg.quytrinh.buoc.length > 0);
assert.ok(!('nguoidung' in all.data) && !('nhatky' in all.data), 'không lộ bảng nội bộ');
assert.ok(!('nguoiCapNhat' in all.data.qd[0]), 'không lộ email người cập nhật');
assert.ok(get('ping').ok);

// Đăng nhập
fail(post({ action: 'me' }), /Cần đăng nhập/);
fail(post({ action: 'me', idToken: 'rac' }), /không hợp lệ/);
fail(post({ action: 'me', idToken: 'tSaiApp' }), /không dành cho/);
fail(post({ action: 'me', idToken: 'tLa' }), /chưa được cấp quyền/);
fail(post({ action: 'me', idToken: 'tKhoa' }), /chưa được cấp quyền/);
const me = post({ action: 'me', idToken: 'tAdmin' });
assert.deepStrictEqual(me.data, { email: 'admin@example.com', hoTen: 'Quản trị', vaiTro: 'quantri' });

// Thêm, sửa, kiểm tra dữ liệu
fail(post({ action: 'save', idToken: 'tBt', table: 'qd', data: { so: '1/QĐ' } }), /Vui lòng nhập/);
fail(post({ action: 'save', idToken: 'tBt', table: 'qd', data: { cap: 'xa', so: '1', trichYeu: 'x' } }), /không hợp lệ ở cap/);
fail(post({ action: 'save', idToken: 'tBt', table: 'qd', data: { cap: 'tp', so: '1', trichYeu: 'x', link: 'http://a' } }), /https/);
fail(post({ action: 'save', idToken: 'tBt', table: 'nguoidung', data: {} }), /Bảng không hợp lệ/);
const added = post({ action: 'save', idToken: 'tBt', table: 'qd', data: { cap: 'tp', so: '99/QĐ-UBND', ngay: '2026-12-01', trichYeu: 'Thử nghiệm' } });
assert.ok(added.ok, added.error);
assert.match(added.data.id, /^qd-/);
all = get('all');
assert.strictEqual(all.data.qd.length, 24, 'bộ đệm phải được làm mới sau khi ghi');
const edited = post({ action: 'save', idToken: 'tBt', table: 'qd', data: { id: added.data.id, trichYeu: 'Đã sửa' } });
assert.strictEqual(edited.data.trichYeu, 'Đã sửa');
assert.strictEqual(edited.data.so, '99/QĐ-UBND', 'sửa một phần không làm mất cột khác');
fail(post({ action: 'save', idToken: 'tBt', table: 'qd', data: { id: 'khong-co', cap: 'tp', so: '1', trichYeu: 'x' } }), /Không tìm thấy/);

// Tải tệp
const pdf = Buffer.from('%PDF-1.4 thu').toString('base64');
fail(post({ action: 'upload', idToken: 'tBt', table: 'qd', file: { name: 'a.exe', mimeType: 'application/x-msdownload', base64: pdf } }), /Chỉ nhận/);
fail(post({ action: 'upload', idToken: 'tBt', table: 'qd', file: { name: 'a.pdf', mimeType: 'application/pdf', base64: Buffer.from('khong').toString('base64') } }), /không phải PDF/);
const up = post({ action: 'upload', idToken: 'tBt', table: 'qd', file: { name: 'qd/99.pdf', mimeType: 'application/pdf', base64: pdf } });
assert.ok(up.ok, up.error);
assert.strictEqual(filesById[up.data.fileId].parent.name, 'qd');
assert.strictEqual(up.data.name, 'qd_99.pdf');
post({ action: 'save', idToken: 'tBt', table: 'qd', data: { id: added.data.id, fileId: up.data.fileId } });

// Xóa: chỉ quản trị
fail(post({ action: 'delete', idToken: 'tBt', table: 'qd', id: added.data.id }), /không có quyền/);
assert.ok(post({ action: 'delete', idToken: 'tAdmin', table: 'qd', id: added.data.id }).ok);
assert.strictEqual(filesById[up.data.fileId].trashed, true, 'tệp đính kèm vào thùng rác');
assert.strictEqual(get('all').data.qd.length, 23);

// Nội dung hướng dẫn
fail(post({ action: 'saveCfg', idToken: 'tBt', key: 'khac', value: { buoc: [] } }), /Khóa không hợp lệ/);
assert.ok(post({ action: 'saveCfg', idToken: 'tBt', key: 'quytrinh', value: { tieuDe: 'Mới', buoc: [{ tieuDe: 'B1', noiDung: 'x' }] } }).ok);
assert.strictEqual(get('all').data.cfg.quytrinh.tieuDe, 'Mới');

// Người dùng, nhật ký
fail(post({ action: 'users', idToken: 'tBt' }), /không có quyền/);
assert.strictEqual(post({ action: 'users', idToken: 'tAdmin' }).data.length, 3);
fail(post({ action: 'saveUser', idToken: 'tAdmin', data: { email: 'admin@example.com', vaiTro: 'bientap' } }), /Không tự hạ quyền/);
assert.ok(post({ action: 'saveUser', idToken: 'tAdmin', data: { email: 'La@Example.com', hoTen: 'Mới', vaiTro: 'bientap' } }).ok);
assert.ok(post({ action: 'me', idToken: 'tLa' }).ok, 'người mới thêm đăng nhập được ngay');
const log = post({ action: 'log', idToken: 'tAdmin', limit: 5 });
assert.strictEqual(log.data.length, 5);
assert.strictEqual(log.data[0].hanhDong, 'suaNguoiDung', 'nhật ký mới nhất ở đầu');

console.log('OK: Api.gs đọc công khai, đăng nhập, thêm/sửa/xóa, tải tệp, hướng dẫn, người dùng, nhật ký.');
