/**
 * Dựng cơ sở dữ liệu (Google Sheets + thư mục Drive) và nạp dữ liệu mẫu.
 *
 * Chạy trong trình soạn thảo Apps Script, đăng nhập bằng TÀI KHOẢN GOOGLE CHUNG
 * của bộ phận, theo thứ tự:
 *   1. buoc1_TaoCoSoDuLieu  - tạo bảng tính, các trang tính, thư mục Drive.
 *   2. (tay) tải nội dung thư mục data/ lên thư mục "Du-lieu-nap-ban-dau" vừa tạo.
 *   3. buoc2_NapDuLieuMau   - đọc CSV, chuyển PDF/ảnh vào kho tệp, ghi vào bảng tính.
 *   4. (tay) thêm email cán bộ vào trang tính "nguoidung".
 * Chạy lại an toàn: bản ghi đã có (trùng id) sẽ được bỏ qua.
 *
 * Hướng dẫn từng bước: docs/huong-dan-cai-dat.md
 */

var PROP = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  ROOT_FOLDER_ID: 'ROOT_FOLDER_ID',
  FILES_FOLDER_ID: 'FILES_FOLDER_ID',
  SEED_FOLDER_ID: 'SEED_FOLDER_ID'
};
var NAMES = {
  root: 'Thi dua - Khen thuong',
  spreadsheet: 'Thi đua – Khen thưởng – Dữ liệu',
  files: 'Tep-dinh-kem',
  seed: 'Du-lieu-nap-ban-dau'
};
var MAX_ROWS_VALIDATION = 2000;

function props_() {
  return PropertiesService.getScriptProperties();
}

/** Lấy thư mục theo ID đã lưu, hoặc tạo mới trong parent và lưu ID. */
function ensureFolder_(propKey, name, parent) {
  var id = props_().getProperty(propKey);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* bị xóa: tạo lại */ }
  }
  var folder = parent ? parent.createFolder(name) : DriveApp.createFolder(name);
  props_().setProperty(propKey, folder.getId());
  return folder;
}

function ensureSpreadsheet_(root) {
  var id = props_().getProperty(PROP.SPREADSHEET_ID);
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* bị xóa: tạo lại */ }
  }
  var ss = SpreadsheetApp.create(NAMES.spreadsheet);
  DriveApp.getFileById(ss.getId()).moveTo(root);
  ss.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
  props_().setProperty(PROP.SPREADSHEET_ID, ss.getId());
  return ss;
}

/** Tạo (hoặc bổ sung cột cho) một trang tính theo SCHEMA. */
function ensureSheet_(ss, key) {
  var cols = columnsOf_(key);
  var sh = ss.getSheetByName(key) || ss.insertSheet(key);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var current = sh.getRange(1, 1, 1, lastCol).getValues()[0].filter(String);
  // Giữ cột người dùng tự thêm; chỉ bổ sung cột còn thiếu vào cuối.
  var missing = cols.filter(function (c) { return current.indexOf(c) < 0; });
  var header = current.concat(missing);
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#e3edff');
  sh.setFrozenRows(1);
  // Lưu mọi ô dạng văn bản để Sheets không tự đổi ngày, số quyết định, số 0 ở đầu.
  sh.getRange(2, 1, MAX_ROWS_VALIDATION, header.length).setNumberFormat('@');
  var enums = SCHEMA[key].enums || {};
  Object.keys(enums).forEach(function (col) {
    var idx = header.indexOf(col);
    if (idx < 0) return;
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(enums[col].filter(String), true)
      .setAllowInvalid(false)
      .build();
    sh.getRange(2, idx + 1, MAX_ROWS_VALIDATION, 1).setDataValidation(rule);
  });
  var note = SCHEMA[key].title;
  sh.getRange(1, 1).setNote(note);
  return sh;
}

/** BƯỚC 1: tạo bảng tính, trang tính và thư mục. */
function buoc1_TaoCoSoDuLieu() {
  var root = ensureFolder_(PROP.ROOT_FOLDER_ID, NAMES.root, null);
  var files = ensureFolder_(PROP.FILES_FOLDER_ID, NAMES.files, root);
  var seed = ensureFolder_(PROP.SEED_FOLDER_ID, NAMES.seed, root);
  var ss = ensureSpreadsheet_(root);

  Object.keys(SCHEMA).forEach(function (key) { ensureSheet_(ss, key); });
  Object.keys(SCHEMA).forEach(function (key) {
    if (!files.getFoldersByName(key).hasNext()) files.createFolder(key);
  });
  // Xóa trang tính mặc định do Google tạo.
  ss.getSheets().forEach(function (sh) {
    if (!SCHEMA[sh.getName()] && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  Logger.log('Bảng tính: ' + ss.getUrl());
  Logger.log('Thư mục gốc: ' + root.getUrl());
  Logger.log('Tải nội dung thư mục data/ (seed/ và files/) lên: ' + seed.getUrl());
}

/** Tìm tệp theo tên trong một thư mục và các thư mục con. */
function findFileByName_(folder, name) {
  var it = folder.getFilesByName(name);
  if (it.hasNext()) return it.next();
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var f = findFileByName_(subs.next(), name);
    if (f) return f;
  }
  return null;
}

/** Chuyển tệp vào kho tệp của bảng, mở quyền xem bằng liên kết, trả về ID. */
function adoptFile_(seedFolder, filesFolder, table, name, log) {
  if (!name) return '';
  if (name.indexOf('.') < 0) return name; // đã là ID Drive từ lần chạy trước
  var file = findFileByName_(seedFolder, name);
  if (!file) {
    log.push('Không thấy tệp ' + name + ' trong thư mục nạp ban đầu');
    return '';
  }
  var dest = filesFolder.getFoldersByName(table);
  file.moveTo(dest.hasNext() ? dest.next() : filesFolder);
  try {
    // Dữ liệu nạp ban đầu đều là văn bản đã công bố.
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    log.push('Không mở được quyền xem cho ' + name + ': ' + e.message);
  }
  return file.getId();
}

function readCsv_(seedFolder, name) {
  var file = findFileByName_(seedFolder, name);
  if (!file) return null;
  return Utilities.parseCsv(file.getBlob().getDataAsString('UTF-8'));
}

/** BƯỚC 2: nạp dữ liệu mẫu đã tách từ file hdtdkt.tanhung.html. */
function buoc2_NapDuLieuMau() {
  var p = props_();
  if (!p.getProperty(PROP.SPREADSHEET_ID)) throw new Error('Chưa chạy buoc1_TaoCoSoDuLieu');
  var ss = SpreadsheetApp.openById(p.getProperty(PROP.SPREADSHEET_ID));
  var seed = DriveApp.getFolderById(p.getProperty(PROP.SEED_FOLDER_ID));
  var files = DriveApp.getFolderById(p.getProperty(PROP.FILES_FOLDER_ID));
  var now = new Date().toISOString();
  var me = Session.getEffectiveUser().getEmail();
  var log = [];

  ['qd', 'sk', 'vb', 'ck', 'tt', 'bm'].forEach(function (key) {
    var rows = readCsv_(seed, key + '.csv');
    if (!rows) { log.push('Thiếu ' + key + '.csv'); return; }
    var head = rows.shift();
    var sh = ensureSheet_(ss, key);
    var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var idCol = header.indexOf('id');
    var have = {};
    if (sh.getLastRow() > 1) {
      sh.getRange(2, idCol + 1, sh.getLastRow() - 1, 1).getValues()
        .forEach(function (r) { if (r[0]) have[r[0]] = true; });
    }
    var out = [];
    rows.forEach(function (r) {
      var rec = {};
      head.forEach(function (h, i) { rec[h] = r[i]; });
      if (!rec.id || have[rec.id]) return;
      SCHEMA[key].files.forEach(function (col) {
        rec[col] = adoptFile_(seed, files, key, rec[col], log);
      });
      rec.capNhat = now;
      rec.nguoiCapNhat = me;
      out.push(header.map(function (h) { return rec[h] == null ? '' : String(rec[h]); }));
    });
    if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, header.length).setValues(out);
    log.push(key + ': thêm ' + out.length + ', bỏ qua ' + (rows.length - out.length));
  });

  // Nội dung hướng dẫn (quy trình, cụm khối): mỗi khóa một dòng, giá trị là JSON.
  var cfgFile = findFileByName_(seed, 'cfg.json');
  if (cfgFile) {
    var cfg = JSON.parse(cfgFile.getBlob().getDataAsString('UTF-8'));
    var sh = ensureSheet_(ss, 'cfg');
    var existing = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(String) : [];
    Object.keys(cfg).forEach(function (k) {
      if (existing.indexOf(k) >= 0) { log.push('cfg ' + k + ': đã có, bỏ qua'); return; }
      sh.appendRow([k, JSON.stringify(cfg[k]), now, me]);
      log.push('cfg ' + k + ': đã thêm');
    });
  } else {
    log.push('Thiếu cfg.json');
  }

  writeLog_(ss, me, 'napDuLieuMau', '', '', log.join('\n'));
  Logger.log(log.join('\n'));
}

/** Ghi một dòng vào trang tính nhatky. */
function writeLog_(ss, email, action, table, id, detail) {
  var sh = ss.getSheetByName('nhatky') || ensureSheet_(ss, 'nhatky');
  sh.appendRow([new Date().toISOString(), email, action, table, id, String(detail).slice(0, 45000)]);
}
