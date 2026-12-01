// Giả lập tối thiểu Apps Script dùng chung cho các kiểm thử.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function createEnv(files) {
const ROOT = path.join(__dirname, '..', '..'); // gốc kho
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
  setTrashed(v) { this.trashed = v; }
}
const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
class FakeFolder {
  constructor(name) { this.id = newId('folder'); this.name = name; this.files = []; this.folders = []; foldersById[this.id] = this; }
  getId() { return this.id; }
  getUrl() { return `https://drive/${this.id}`; }
  createFolder(n) { const f = new FakeFolder(n); this.folders.push(f); return f; }
  getFoldersByName(n) { return iter(this.folders.filter((f) => f.name === n)); }
  getFolders() { return iter(this.folders.slice()); }
  createFile(blob) { return new FakeFile(blob.name, Buffer.from(blob.bytes), this); }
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
  deleteRow(r) { this.cells.splice(r - 1, 1); }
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

// Bộ đệm, khóa, mạng, phản hồi HTTP giả lập.
const cacheStore = {};
ctx.CacheService = { getScriptCache: () => ({
  get: (k) => (k in cacheStore ? cacheStore[k] : null),
  put: (k, v) => { assert.ok(String(v).length <= 100000, 'giá trị cache vượt 100 KB'); cacheStore[k] = String(v); },
  putAll: (o) => { for (const k in o) { assert.ok(String(o[k]).length <= 100000, 'giá trị cache vượt 100 KB'); cacheStore[k] = String(o[k]); } },
  getAll: (ks) => Object.fromEntries(ks.filter((k) => k in cacheStore).map((k) => [k, cacheStore[k]])),
  remove: (k) => { delete cacheStore[k]; },
}) };
ctx.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
const tokens = {}; // idToken -> nội dung tokeninfo
ctx.UrlFetchApp = { fetch: (url) => {
  const t = decodeURIComponent(url.split('id_token=')[1]);
  const info = tokens[t];
  return { getResponseCode: () => (info ? 200 : 400), getContentText: () => JSON.stringify(info || { error: 'invalid_token' }) };
} };
ctx.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ body: s, setMimeType() { return this; } }) };
Object.assign(ctx.Utilities, {
  base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
  base64EncodeWebSafe: (b) => Buffer.from(b).toString('base64url'),
  computeDigest: (_a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()),
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
  getUuid: () => require('crypto').randomUUID(),
});
vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, 'back-end', f), 'utf8'), ctx, { filename: f });

  return { ctx, tokens, cacheStore, store, logs, sheetsById, filesById, foldersById, FakeFile, ROOT };
}
module.exports = { createEnv };
