// Kiểm thử Setup.gs bằng một bản giả lập tối thiểu của Apps Script (SpreadsheetApp,
// DriveApp, PropertiesService...). Chạy: node tests/setup.test.js
// Không thay được việc chạy thật trên Google, nhưng bắt được lỗi logic và lỗi cú pháp.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
let idSeq = 0;
const newId = (p) => `${p}_${++idSeq}`;

// ---------- Drive giả lập ----------
const filesById = {};
const foldersById = {};
class FakeFile {
  constructor(name, content, parent) {
    this.id = newId('file'); this.name = name; this.content = content; this.parent = parent; this.sharing = null;
    filesById[this.id] = this; parent.files.push(this);
  }
  getId() { return this.id; }
  getName() { return this.name; }
  getBlob() { const c = this.content; return { getDataAsString: () => c.toString('utf8') }; }
  moveTo(folder) { this.parent.files = this.parent.files.filter((f) => f !== this); folder.files.push(this); this.parent = folder; }
  setSharing(a, p) { this.sharing = [a, p]; }
}
const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
class FakeFolder {
  constructor(name) { this.id = newId('folder'); this.name = name; this.files = []; this.folders = []; foldersById[this.id] = this; }
  getId() { return this.id; }
  getUrl() { return `https://drive/${this.id}`; }
  createFolder(n) { const f = new FakeFolder(n); this.folders.push(f); return f; }
  getFoldersByName(n) { return iter(this.folders.filter((f) => f.name === n)); }
  getFolders() { return iter(this.folders.slice()); }
  getFilesByName(n) { return iter(this.files.filter((f) => f.name === n)); }
}
const myDrive = new FakeFolder('My Drive');

// ---------- Sheets giả lập ----------
class FakeRange {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push((this.sh.cells[this.r - 1 + i] || [])[this.c - 1 + j] ?? '');
      out.push(row);
    }
    return out;
  }
  setValues(v) {
    assert.strictEqual(v.length, this.nr, 'setValues: sai số dòng');
    v.forEach((row, i) => {
      assert.strictEqual(row.length, this.nc, 'setValues: sai số cột');
      const R = this.r - 1 + i;
      this.sh.cells[R] = this.sh.cells[R] || [];
      row.forEach((x, j) => { this.sh.cells[R][this.c - 1 + j] = x; });
    });
    return this;
  }
  setFontWeight() { return this; } setBackground() { return this; } setNumberFormat() { return this; }
  setNote() { return this; } setDataValidation() { return this; }
}
class FakeSheet {
  constructor(name) { this.name = name; this.cells = []; }
  getName() { return this.name; }
  getRange(r, c, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  getLastRow() { let n = 0; this.cells.forEach((row, i) => { if (row && row.some((x) => x !== '' && x != null)) n = i + 1; }); return n; }
  getLastColumn() { return Math.max(0, ...this.cells.map((row) => (row ? row.length : 0))); }
  setFrozenRows() {}
  appendRow(row) { this.cells[this.getLastRow()] = row.slice(); }
}
const sheetsById = {};
class FakeSpreadsheet {
  constructor(name) { this.id = newId('ss'); this.name = name; this.sheets = [new FakeSheet('Trang tính1')]; sheetsById[this.id] = this; new FakeFile(name, Buffer.from(''), myDrive).id = this.id; filesById[this.id] = myDrive.files.at(-1); }
  getId() { return this.id; }
  getUrl() { return `https://sheets/${this.id}`; }
  setSpreadsheetTimeZone() {}
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n) { const s = new FakeSheet(n); this.sheets.push(s); return s; }
  getSheets() { return this.sheets.slice(); }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
}

// ---------- Môi trường Apps Script ----------
const store = {};
const logs = [];
const ctx = {
  console,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store[k] || null, setProperty: (k, v) => { store[k] = v; } }) },
  DriveApp: {
    createFolder: (n) => myDrive.createFolder(n),
    getFolderById: (id) => { if (!foldersById[id]) throw new Error('no folder'); return foldersById[id]; },
    getFileById: (id) => filesById[id],
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
    Permission: { VIEW: 'VIEW' },
  },
  SpreadsheetApp: {
    create: (n) => new FakeSpreadsheet(n),
    openById: (id) => { if (!sheetsById[id]) throw new Error('no ss'); return sheetsById[id]; },
    newDataValidation: () => { const b = { requireValueInList: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; },
  },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'chung@example.com' }) },
  Logger: { log: (m) => logs.push(String(m)) },
  Utilities: {
    // Bộ tách CSV đơn giản, có xử lý dấu ngoặc kép và xuống dòng trong ô.
    parseCsv: (s) => {
      const rows = []; let row = []; let cell = ''; let q = false;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += ch;
      }
      if (cell || row.length) { row.push(cell); rows.push(row); }
      return rows;
    },
  },
};
vm.createContext(ctx);
for (const f of ['Schema.gs', 'Setup.gs']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script', f), 'utf8'), ctx, { filename: f });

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
