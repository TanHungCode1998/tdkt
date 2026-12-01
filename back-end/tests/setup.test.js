// Kiểm thử Setup.gs bằng bản giả lập Apps Script (back-end/tests/gas-mock.js).
// Chạy: node back-end/tests/setup.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { createEnv } = require('./gas-mock');
const { ctx, store, sheetsById, filesById, foldersById, FakeFile, ROOT } = createEnv(['Schema.gs', 'Setup.gs']);

// ---------- Chạy thử ----------
ctx.buoc1_TaoCoSoDuLieu();
const ss = sheetsById[store.SPREADSHEET_ID];
assert.deepStrictEqual(ss.sheets.map((s) => s.name), ['qd', 'sk', 'vb', 'ck', 'tt', 'bm', 'cfg', 'nguoidung', 'nhatky']);
assert.deepStrictEqual(ss.getSheetByName('qd').cells[0], ['id', 'cap', 'so', 'ngay', 'nam', 'coQuan', 'hinhThuc', 'trichYeu', 'link', 'fileId', 'capNhat', 'nguoiCapNhat']);

// Giả lập việc tải thư mục data/ lên thư mục nạp ban đầu (giữ cấu trúc thư mục con).
const seedFolder = foldersById[store.SEED_FOLDER_ID];
const upload = (dir, folder) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) upload(path.join(dir, e.name), folder.createFolder(e.name));
    else new FakeFile(e.name, fs.readFileSync(path.join(dir, e.name)), folder);
  }
};
const dataDir = path.join(ROOT, 'data');
if (!fs.existsSync(path.join(dataDir, 'files', 'pdf'))) {
  console.error('Thiếu data/files: chạy tools/extract_sample.py trước.');
  process.exit(1);
}
upload(dataDir, seedFolder);

ctx.buoc2_NapDuLieuMau();
const qd = ss.getSheetByName('qd');
assert.strictEqual(qd.getLastRow(), 24, 'qd phải có 23 dòng dữ liệu');
const fileCol = qd.cells[0].indexOf('fileId');
const fid = qd.cells[1][fileCol];
assert.ok(filesById[fid], 'fileId phải là ID tệp Drive');
assert.deepStrictEqual(filesById[fid].sharing, ['ANYONE_WITH_LINK', 'VIEW']);
assert.strictEqual(filesById[fid].parent.name, 'qd', 'PDF phải nằm trong Tep-dinh-kem/qd');
assert.strictEqual(ss.getSheetByName('vb').getLastRow(), 14);
assert.strictEqual(ss.getSheetByName('tt').getLastRow(), 8);
assert.strictEqual(ss.getSheetByName('cfg').getLastRow(), 3);
const qt = JSON.parse(ss.getSheetByName('cfg').cells[1][1]);
assert.ok(Array.isArray(qt.buoc) && qt.buoc.length > 0, 'cfg quytrinh phải có các bước');

// Chạy lại không được nhân đôi dữ liệu.
ctx.buoc2_NapDuLieuMau();
assert.strictEqual(qd.getLastRow(), 24, 'chạy lại không được thêm trùng');
assert.strictEqual(ss.getSheetByName('cfg').getLastRow(), 3);
assert.ok(ss.getSheetByName('nhatky').getLastRow() >= 3, 'phải ghi nhật ký');

console.log('OK: Setup.gs tạo đủ 9 trang tính và nạp dữ liệu mẫu đúng, chạy lại an toàn.');
