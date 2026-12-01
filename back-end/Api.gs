/**
 * API Web app cho front-end React.
 *
 * GET  ?action=all            -> toàn bộ dữ liệu công khai (có bộ đệm)
 * GET  ?action=ping           -> kiểm tra API sống
 * POST (Content-Type: text/plain, thân là JSON) { action, idToken, ... }
 *   me                         -> thông tin người đăng nhập và quyền
 *   save    {table, data}      -> thêm (không có data.id) hoặc sửa bản ghi
 *   delete  {table, id}        -> xóa bản ghi (chỉ quantri), tệp đính kèm vào thùng rác
 *   upload  {table, file:{name, mimeType, base64}} -> tải tệp lên Drive, trả về fileId
 *   saveCfg {key, value}       -> sửa nội dung hướng dẫn (quytrinh, cumkhoi)
 *   users                      -> danh sách người dùng (chỉ quantri)
 *   saveUser {data}            -> thêm/sửa người dùng (chỉ quantri)
 *   log     {limit}            -> nhật ký gần nhất (chỉ quantri)
 *
 * Mọi phản hồi: { ok: true, data } hoặc { ok: false, error }.
 * Vì sao text/plain: Apps Script không trả lời preflight CORS (xem docs/quyet-dinh.md).
 */

var PUBLIC_TABLES = ['qd', 'sk', 'vb', 'ck', 'tt', 'bm'];
var MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
var ALLOWED_MIME = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];
var CACHE_TTL = 6 * 60 * 60; // giây, tối đa của CacheService
var CACHE_CHUNK = 90 * 1000; // ký tự mỗi khóa (giới hạn 100 KB/khóa)

function doGet(e) {
  return respond_(function () {
    var action = (e && e.parameter && e.parameter.action) || 'all';
    if (action === 'ping') return { time: new Date().toISOString() };
    if (action === 'all') return getPublicData_();
    throw new Error('Không hỗ trợ action ' + action);
  });
}

function doPost(e) {
  return respond_(function () {
    var body;
    try { body = JSON.parse(e.postData.contents); } catch (err) { throw new Error('Thân yêu cầu không phải JSON'); }
    var user = authenticate_(body.idToken);
    switch (body.action) {
      case 'me': return user;
      case 'save': requireRole_(user, ['quantri', 'bientap']); return saveRecord_(user, body.table, body.data || {});
      case 'delete': requireRole_(user, ['quantri']); return deleteRecord_(user, body.table, body.id);
      case 'upload': requireRole_(user, ['quantri', 'bientap']); return uploadFile_(user, body.table, body.file || {});
      case 'saveCfg': requireRole_(user, ['quantri', 'bientap']); return saveCfg_(user, body.key, body.value);
      case 'users': requireRole_(user, ['quantri']); return readTable_('nguoidung');
      case 'saveUser': requireRole_(user, ['quantri']); return saveUser_(user, body.data || {});
      case 'log': requireRole_(user, ['quantri']); return readLog_(body.limit);
      default: throw new Error('Không hỗ trợ action ' + body.action);
    }
  });
}

function respond_(fn) {
  var out;
  try {
    out = { ok: true, data: fn() };
  } catch (err) {
    out = { ok: false, error: err.message || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- dữ liệu

function ss_() {
  var id = props_().getProperty(PROP.SPREADSHEET_ID);
  if (!id) throw new Error('Chưa cài đặt cơ sở dữ liệu (chạy buoc1_TaoCoSoDuLieu)');
  return SpreadsheetApp.openById(id);
}

/** Đọc một trang tính thành mảng đối tượng; bỏ dòng trống. */
function readTable_(key) {
  var sh = ss_().getSheetByName(key);
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var head = values.shift();
  var keyCol = SCHEMA[key].columns[0];
  return values.filter(function (r) { return r[head.indexOf(keyCol)] !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { if (h) o[h] = r[i] instanceof Date ? r[i].toISOString() : String(r[i]); });
    return o;
  });
}

function getPublicData_() {
  var cached = cacheGet_('public');
  if (cached) return JSON.parse(cached);
  var out = {};
  PUBLIC_TABLES.forEach(function (k) { out[k] = readTable_(k).map(stripSystem_); });
  out.cfg = {};
  readTable_('cfg').forEach(function (r) {
    try { out.cfg[r.khoa] = JSON.parse(r.giaTri); } catch (e) { out.cfg[r.khoa] = null; }
  });
  out.capNhat = new Date().toISOString();
  cachePut_('public', JSON.stringify(out));
  return out;
}

/** Không trả email người cập nhật ra trang công khai. */
function stripSystem_(r) {
  var o = {};
  Object.keys(r).forEach(function (k) { if (k !== 'nguoiCapNhat') o[k] = r[k]; });
  return o;
}

function validate_(key, data) {
  var t = SCHEMA[key];
  var miss = t.required.filter(function (c) { return !String(data[c] || '').trim(); });
  if (miss.length) throw new Error('Vui lòng nhập: ' + miss.join(', '));
  Object.keys(t.enums || {}).forEach(function (c) {
    if (data[c] && t.enums[c].indexOf(data[c]) < 0) throw new Error('Giá trị không hợp lệ ở ' + c + ': ' + data[c]);
  });
  if (data.link && !/^https:\/\//.test(data.link)) throw new Error('Đường dẫn phải bắt đầu bằng https://');
  if (data.ngay && !/^\d{4}-\d{2}-\d{2}$/.test(data.ngay)) throw new Error('Ngày phải có dạng YYYY-MM-DD');
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Tìm số dòng (1-based) của bản ghi theo cột khóa; 0 nếu không có. */
function findRow_(sh, header, keyCol, value) {
  if (sh.getLastRow() < 2) return 0;
  var col = header.indexOf(keyCol) + 1;
  var vals = sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === String(value)) return i + 2;
  return 0;
}

function newId_(key) {
  return key + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

function saveRecord_(user, key, data) {
  if (PUBLIC_TABLES.indexOf(key) < 0) throw new Error('Bảng không hợp lệ: ' + key);
  return withLock_(function () {
    var sh = ss_().getSheetByName(key);
    var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var isNew = !data.id;
    var id = isNew ? newId_(key) : String(data.id);
    var row = isNew ? 0 : findRow_(sh, header, 'id', id);
    if (!isNew && !row) throw new Error('Không tìm thấy bản ghi ' + id);
    var before = row ? rowToObj_(header, sh.getRange(row, 1, 1, header.length).getValues()[0]) : {};
    var rec = {};
    header.forEach(function (h) {
      rec[h] = SCHEMA[key].columns.indexOf(h) >= 0 && data[h] !== undefined ? String(data[h]).trim() : (before[h] || '');
    });
    rec.id = id;
    validate_(key, rec); // kiểm tra trên bản ghi đã gộp, để sửa một phần vẫn hợp lệ
    rec.capNhat = new Date().toISOString();
    rec.nguoiCapNhat = user.email;
    var values = [header.map(function (h) { return rec[h]; })];
    if (row) sh.getRange(row, 1, 1, header.length).setValues(values);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, header.length).setValues(values);
    writeLog_(ss_(), user.email, isNew ? 'them' : 'sua', key, id, JSON.stringify({ truoc: before, sau: rec }));
    cacheClear_('public');
    return rec;
  });
}

function rowToObj_(header, row) {
  var o = {};
  header.forEach(function (h, i) { o[h] = String(row[i]); });
  return o;
}

function deleteRecord_(user, key, id) {
  if (PUBLIC_TABLES.indexOf(key) < 0) throw new Error('Bảng không hợp lệ: ' + key);
  return withLock_(function () {
    var sh = ss_().getSheetByName(key);
    var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var row = findRow_(sh, header, 'id', id);
    if (!row) throw new Error('Không tìm thấy bản ghi ' + id);
    var before = rowToObj_(header, sh.getRange(row, 1, 1, header.length).getValues()[0]);
    sh.deleteRow(row);
    // Tệp đính kèm vào thùng rác Drive (khôi phục được trong 30 ngày).
    SCHEMA[key].files.forEach(function (c) {
      if (before[c]) { try { DriveApp.getFileById(before[c]).setTrashed(true); } catch (e) { /* đã xóa */ } }
    });
    writeLog_(ss_(), user.email, 'xoa', key, id, JSON.stringify({ truoc: before }));
    cacheClear_('public');
    return { id: id };
  });
}

function uploadFile_(user, key, file) {
  if (PUBLIC_TABLES.indexOf(key) < 0) throw new Error('Bảng không hợp lệ: ' + key);
  if (ALLOWED_MIME.indexOf(file.mimeType) < 0) throw new Error('Chỉ nhận PDF hoặc ảnh');
  var bytes = Utilities.base64Decode(String(file.base64 || ''));
  if (!bytes.length) throw new Error('Tệp rỗng');
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error('Tệp vượt quá 10 MB');
  if (file.mimeType === 'application/pdf' && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') {
    throw new Error('Tệp không phải PDF hợp lệ');
  }
  var root = DriveApp.getFolderById(props_().getProperty(PROP.FILES_FOLDER_ID));
  var sub = root.getFoldersByName(key);
  var folder = sub.hasNext() ? sub.next() : root.createFolder(key);
  var name = String(file.name || 'tep').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
  var created = folder.createFile(Utilities.newBlob(bytes, file.mimeType, name));
  try { created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* chính sách tài khoản */ }
  writeLog_(ss_(), user.email, 'taiTep', key, created.getId(), name + ' (' + bytes.length + ' byte)');
  return { fileId: created.getId(), name: name };
}

function saveCfg_(user, key, value) {
  if (['quytrinh', 'cumkhoi'].indexOf(key) < 0) throw new Error('Khóa không hợp lệ: ' + key);
  if (!value || !Array.isArray(value.buoc)) throw new Error('Nội dung phải có danh sách bước');
  return withLock_(function () {
    var sh = ss_().getSheetByName('cfg');
    var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var row = findRow_(sh, header, 'khoa', key);
    var before = row ? sh.getRange(row, 2).getValues()[0][0] : '';
    var values = [[key, JSON.stringify(value), new Date().toISOString(), user.email]];
    if (row) sh.getRange(row, 1, 1, 4).setValues(values);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setValues(values);
    writeLog_(ss_(), user.email, 'suaHuongDan', 'cfg', key, String(before).slice(0, 20000));
    cacheClear_('public');
    return value;
  });
}

function saveUser_(user, data) {
  var email = String(data.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Email không hợp lệ');
  var rec = { email: email, hoTen: String(data.hoTen || ''), vaiTro: data.vaiTro, trangThai: data.trangThai || 'hoatdong' };
  validate_('nguoidung', rec);
  if (email === user.email && (rec.vaiTro !== 'quantri' || rec.trangThai !== 'hoatdong')) {
    throw new Error('Không tự hạ quyền hoặc tự khóa tài khoản của mình');
  }
  return withLock_(function () {
    var sh = ss_().getSheetByName('nguoidung');
    var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var row = findRow_(sh, header, 'email', email);
    rec.capNhat = new Date().toISOString();
    rec.nguoiCapNhat = user.email;
    var values = [header.map(function (h) { return rec[h] || ''; })];
    if (row) sh.getRange(row, 1, 1, header.length).setValues(values);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, header.length).setValues(values);
    writeLog_(ss_(), user.email, 'suaNguoiDung', 'nguoidung', email, JSON.stringify(rec));
    CacheService.getScriptCache().remove('users');
    return rec;
  });
}

function readLog_(limit) {
  var n = Math.min(Math.max(Number(limit) || 100, 1), 500);
  var rows = readTable_('nhatky');
  return rows.slice(-n).reverse();
}

// ---------------------------------------------------------------- đăng nhập

/**
 * Kiểm tra ID token của Google Identity Services và tra quyền trong trang tính nguoidung.
 * Script Property CLIENT_ID = OAuth Client ID của front-end (xem docs/huong-dan-cai-dat.md).
 */
function authenticate_(idToken) {
  if (!idToken) throw new Error('Cần đăng nhập');
  var cache = CacheService.getScriptCache();
  var digest = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  var hit = cache.get('tok:' + digest);
  var email;
  if (hit) {
    email = hit;
  } else {
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    var info = JSON.parse(res.getContentText());
    var clientId = props_().getProperty('CLIENT_ID');
    if (!clientId) throw new Error('Chưa cấu hình CLIENT_ID');
    if (info.aud !== clientId) throw new Error('Token không dành cho ứng dụng này');
    if (info.iss !== 'accounts.google.com' && info.iss !== 'https://accounts.google.com') throw new Error('Token không do Google cấp');
    if (String(info.email_verified) !== 'true') throw new Error('Email chưa được Google xác minh');
    var ttl = Math.min(600, Number(info.exp) - Math.floor(Date.now() / 1000));
    if (ttl <= 0) throw new Error('Phiên đăng nhập đã hết hạn');
    email = String(info.email).toLowerCase();
    cache.put('tok:' + digest, email, ttl);
  }
  var u = findUser_(email);
  if (!u || u.trangThai !== 'hoatdong') throw new Error('Tài khoản ' + email + ' chưa được cấp quyền cập nhật');
  return { email: email, hoTen: u.hoTen, vaiTro: u.vaiTro };
}

function findUser_(email) {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('users');
  var users = raw ? JSON.parse(raw) : null;
  if (!users) {
    users = readTable_('nguoidung').map(function (u) {
      return { email: String(u.email).trim().toLowerCase(), hoTen: u.hoTen, vaiTro: u.vaiTro, trangThai: u.trangThai || 'hoatdong' };
    });
    cache.put('users', JSON.stringify(users), 300);
  }
  for (var i = 0; i < users.length; i++) if (users[i].email === email) return users[i];
  return null;
}

function requireRole_(user, roles) {
  if (roles.indexOf(user.vaiTro) < 0) throw new Error('Bạn không có quyền thực hiện thao tác này');
}

// ---------------------------------------------------------------- bộ đệm

/** CacheService giới hạn 100 KB mỗi khóa: chia chuỗi thành nhiều mảnh. */
function cachePut_(name, str) {
  var cache = CacheService.getScriptCache();
  var parts = {};
  var n = Math.ceil(str.length / CACHE_CHUNK) || 1;
  for (var i = 0; i < n; i++) parts[name + ':' + i] = str.slice(i * CACHE_CHUNK, (i + 1) * CACHE_CHUNK);
  parts[name + ':n'] = String(n);
  cache.putAll(parts, CACHE_TTL);
}

function cacheGet_(name) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get(name + ':n'));
  if (!n) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(name + ':' + i);
  var got = cache.getAll(keys);
  if (keys.some(function (k) { return got[k] == null; })) return null;
  return keys.map(function (k) { return got[k]; }).join('');
}

function cacheClear_(name) {
  CacheService.getScriptCache().remove(name + ':n');
}
