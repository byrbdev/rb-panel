// ============================================================================
// RB Panel — Google Apps Script untuk spreadsheet KODE AKSES (satu file untuk tiap tool)
// ============================================================================
// Spreadsheet HANYA dipakai untuk kode akses. Semua data panel (Sales, Tools, Setting, Laporan) ada di Supabase.
// Panel memanggil script ini saat:
//   - penjualan disetujui  → add_row   (menambah kode akses)
//   - admin mengubah kode  → update_row / set_status / reset_hwid / extend / delete_row   (selalu, agar tool pelanggan sinkron)
//   - tombol "Sinkron"     → list
//
// Kolom sheet kode akses (baris 1 = header):
//   A kode | B username | C mulai | D expire | E hwid | F status | G tipe | H tgl_daftar
//
// Cara pasang (per spreadsheet tool) — lihat docs/PANDUAN.md:
//   1. Extensions → Apps Script → tempel seluruh file ini.
//   2. Project Settings → Script properties:
//        TOKEN         = string acak ≥ 32 karakter (SAMA dengan yang diisi di panel: Setting → Hubungkan). WAJIB.
//        SHEET_NAME    = nama tab kode akses (opsional, default Sheet1)
//        PANEL_URL     = (opsional) https://NAMA-APP.vercel.app  → HWID yang didaftarkan pelanggan langsung tampil di panel
//        TOOL_ID       = (opsional) ID tool dari panel (Setting → Hubungkan menampilkannya) — wajib bila PANEL_URL diisi
//        LOCK_HWID     = (opsional) 1 = kode yang sudah terikat ke satu HWID tidak bisa didaftarkan ke HWID lain
//   3. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
//   4. Salin URL /exec ke panel.
//
// Keamanan: semua aksi admin wajib TOKEN. Hanya `register_hwid` yang terbuka tanpa token (dipanggil aplikasi
// tool milik pelanggan, sama seperti sebelumnya) — tanpa TOKEN, script ini MENOLAK semua aksi admin.
// ============================================================================

var TZ = 'Asia/Jakarta';
var PUBLIC_ACTIONS = ['register_hwid'];
var LICENSE_HEADERS = ['kode', 'username', 'mulai', 'expire', 'hwid', 'status', 'tipe', 'tgl_daftar'];

function props_() { return PropertiesService.getScriptProperties(); }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

function fmtDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function addDays_(isoDate, days) {
  var p = isoDate.split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  d.setUTCDate(d.getUTCDate() + days);
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}

// Perbandingan string waktu-konstan (anti timing attack pada TOKEN).
function safeEq_(a, b) {
  a = String(a || ''); b = String(b || '');
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || '';
  try {
    if (PUBLIC_ACTIONS.indexOf(action) < 0) {
      var token = props_().getProperty('TOKEN');
      // TOKEN WAJIB diset. (Versi lama membiarkan semua aksi terbuka bila TOKEN kosong.)
      if (!token || token.length < 16) return out_({ success: false, message: 'TOKEN belum diset di Script properties (minimal 16 karakter)' });
      if (!safeEq_(p.token, token)) return out_({ success: false, message: 'Token tidak valid' });
    }

    if (action === 'ping') return out_(ping_(p));

    var isWrite = ['list', 'ping'].indexOf(action) < 0;
    var lock = null;
    if (isWrite) { lock = LockService.getScriptLock(); lock.waitLock(15000); }
    try {
      switch (action) {
        case 'list':          return out_(listLicenses_(p));
        case 'register_hwid': return out_(registerHwid_(p));
        case 'reset_hwid':    return out_(setCell_(p, 5, '-', 'HWID direset'));
        case 'set_status':    return out_(setCell_(p, 6, String(p.status || 'AKTIF').toUpperCase(), 'Status diperbarui'));
        case 'add_row':       return out_(addRow_(p));
        case 'add_rows':      return out_(addRows_(p));
        case 'delete_rows':   return out_(deleteRows_(p));
        case 'update_row':    return out_(updateRow_(p));
        case 'delete_row':    return out_(deleteRow_(p));
        case 'extend_expire': return out_(extendExpire_(p));
        default:              return out_({ success: false, message: 'Action tidak dikenal' });
      }
    } finally {
      if (lock) lock.releaseLock();
    }
  } catch (err) {
    return out_({ success: false, message: String(err) });
  }
}

// ── Sheet kode akses ────────────────────────────────────────────────────────
function licenseSheet_(p) {
  var name = p.sheet || props_().getProperty('SHEET_NAME') || 'Sheet1';
  var ws = ss_().getSheetByName(name);
  if (!ws) throw new Error('Tab "' + name + '" tidak ditemukan di spreadsheet ini');
  if (ws.getLastRow() === 0) ws.appendRow(LICENSE_HEADERS);
  return ws;
}

function ping_(p) {
  var ss = ss_();
  var name = p.sheet || props_().getProperty('SHEET_NAME') || 'Sheet1';
  var ws = ss.getSheetByName(name);
  return { success: true, message: 'Terhubung', spreadsheet: ss.getName(), sheet: name, sheet_found: !!ws, rows: ws ? Math.max(ws.getLastRow() - 1, 0) : 0 };
}

// Hanya membaca kolom A (kode) — jauh lebih cepat daripada membaca seluruh sheet.
function findRow_(ws, kode) {
  var last = ws.getLastRow();
  if (last < 2) return -1;
  var col = ws.getRange(2, 1, last - 1, 1).getValues();
  var k = String(kode || '').toUpperCase();
  for (var i = 0; i < col.length; i++) {
    if (String(col[i][0]).toUpperCase() === k) return i + 2;
  }
  return -1;
}

function listLicenses_(p) {
  var ws = licenseSheet_(p);
  var last = ws.getLastRow();
  var rows = [];
  if (last >= 2) {
    var data = ws.getRange(2, 1, last - 1, 8).getValues();
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      var kode = String(r[0]).trim().toUpperCase();
      if (!kode) continue;
      rows.push({
        kode: kode, username: String(r[1]).trim(), mulai: fmtDate_(r[2]), expire: fmtDate_(r[3]),
        hwid: String(r[4]).trim().toUpperCase() || '-', status: String(r[5]).trim().toUpperCase() || 'AKTIF',
        tipe: String(r[6]).trim().toUpperCase() || 'REGULAR', daftar: fmtDate_(r[7]), row: i + 2
      });
    }
  }
  return { success: true, rows: rows };
}

function setCell_(p, col, value, msg) {
  var ws = licenseSheet_(p);
  var r = findRow_(ws, p.kode);
  if (r < 0) return { success: false, message: 'Kode tidak ditemukan' };
  ws.getRange(r, col).setValue(value);
  return { success: true, message: msg };
}

// Dipanggil aplikasi tool pelanggan (tanpa token). Setelah tersimpan, panel diberi tahu agar tampil realtime.
function registerHwid_(p) {
  var hwid = String(p.hwid || '').trim();
  if (!hwid) return { success: false, message: 'HWID kosong' };
  var ws = licenseSheet_(p);
  var r = findRow_(ws, p.kode);
  if (r < 0) return { success: false, message: 'Kode tidak ditemukan' };
  if (props_().getProperty('LOCK_HWID') === '1') {
    var cur = String(ws.getRange(r, 5).getValue()).trim().toUpperCase();
    if (cur && cur !== '-' && cur !== hwid.toUpperCase()) return { success: false, message: 'Kode sudah terikat ke perangkat lain' };
  }
  ws.getRange(r, 5).setValue(hwid);
  notifyPanel_(String(p.kode || ''), hwid);
  return { success: true, message: 'HWID terdaftar' };
}

function hex_(bytes) {
  return bytes.map(function (b) { return ((b < 0 ? b + 256 : b)).toString(16).padStart(2, '0'); }).join('');
}

// Beri tahu panel (best-effort — kegagalan TIDAK boleh menggagalkan pendaftaran HWID pelanggan).
// TOKEN tidak ikut dikirim; hanya tanda tangan HMAC-SHA256 yang berlaku 5 menit.
function notifyPanel_(kode, hwid) {
  try {
    var url = props_().getProperty('PANEL_URL'), toolId = props_().getProperty('TOOL_ID'), token = props_().getProperty('TOKEN');
    if (!url || !toolId || !token) return;
    var ts = Math.floor(Date.now() / 1000);
    var sig = hex_(Utilities.computeHmacSha256Signature(toolId + '|' + kode + '|' + hwid + '|' + ts, token));
    var res = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/api/hooks/hwid', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ tool_id: toolId, kode: kode, hwid: hwid, ts: ts, sig: sig })
    });
    if (res.getResponseCode() !== 200) console.error('notifyPanel gagal: HTTP ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  } catch (err) {
    console.error('notifyPanel error: ' + err); // lihat di Apps Script → Executions
  }
}

// ▶ JALANKAN SEKALI dari editor (pilih fungsi ini → Run): memberi izin "connect to an external service" dan memeriksa
//   PANEL_URL/TOOL_ID. Hasil di Execution log. Setelah itu: Deploy → Manage deployments → Versi baru.
function testPanelHook() {
  var pr = props_();
  var url = pr.getProperty('PANEL_URL'), toolId = pr.getProperty('TOOL_ID');
  if (!url) return console.log('❌ PANEL_URL belum diisi di Script properties');
  if (!toolId) return console.log('❌ TOOL_ID belum diisi');
  if (!pr.getProperty('TOKEN')) return console.log('❌ TOKEN belum diisi');
  var res = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/api/hooks/hwid', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ tool_id: toolId, kode: 'TES-HOOK', hwid: 'TES', ts: Math.floor(Date.now() / 1000), sig: '0'.repeat(64) })
  });
  var code = res.getResponseCode();
  console.log(code === 401 ? '✅ Panel terjangkau (HTTP 401 = tanda tangan uji sengaja salah, NORMAL). Webhook siap.' : '⚠️ Respons tak terduga: HTTP ' + code);
}

function addRow_(p) {
  var ws = licenseSheet_(p);
  var kode = String(p.kode || '').toUpperCase();
  if (!kode) return { success: false, message: 'Kode kosong' };
  if (findRow_(ws, kode) > 0) return { success: false, message: 'Kode sudah ada', duplicate: true };
  var stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
  var row = [kode, p.username || '', p.mulai || today_(), p.expire || '', p.hwid || '-', String(p.status || 'AKTIF').toUpperCase(), String(p.tipe || 'REGULAR').toUpperCase(), stamp];
  ws.appendRow(row);
  // Simpan tanggal sebagai teks agar tidak dikonversi Sheets ke tipe Date.
  var r = ws.getLastRow();
  ws.getRange(r, 3, 1, 2).setNumberFormat('@').setValues([[row[2], row[3]]]);
  return { success: true, message: 'Kode ditambahkan' };
}

// Tambah BANYAK kode sekaligus (satu penjualan = beberapa PC) dalam satu panggilan. Semua atau tidak sama sekali.
function addRows_(p) {
  var ws = licenseSheet_(p);
  var kodes = String(p.kodes || '').split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
  if (!kodes.length || kodes.length > 100) return { success: false, message: 'Jumlah kode tidak valid' };
  var last = ws.getLastRow();
  var have = {};
  if (last >= 2) ws.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { have[String(r[0]).toUpperCase()] = true; });
  for (var i = 0; i < kodes.length; i++) if (have[kodes[i]]) return { success: false, message: 'Kode sudah ada', duplicate: true };
  var rows = kodes.map(function (k) {
    return [k, p.username || '', p.mulai || today_(), p.expire || '', p.hwid || '-', String(p.status || 'AKTIF').toUpperCase(), String(p.tipe || 'REGULAR').toUpperCase(), Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss')];
  });
  ws.getRange(Math.max(last, 1) + 1, 1, rows.length, 8).setNumberFormat('@').setValues(rows);
  return { success: true, message: rows.length + ' kode ditambahkan' };
}

function deleteRows_(p) {
  var ws = licenseSheet_(p);
  var del = {};
  String(p.kodes || '').split(',').forEach(function (s) { s = s.trim().toUpperCase(); if (s) del[s] = true; });
  var last = ws.getLastRow(), n = 0;
  if (last >= 2) {
    var col = ws.getRange(2, 1, last - 1, 1).getValues();
    for (var i = col.length - 1; i >= 0; i--) {
      if (del[String(col[i][0]).toUpperCase()]) { ws.deleteRow(i + 2); n++; }
    }
  }
  return { success: true, message: n + ' kode dihapus' };
}

function updateRow_(p) {
  var ws = licenseSheet_(p);
  var r = findRow_(ws, p.kode);
  if (r < 0) return { success: false, message: 'Kode tidak ditemukan' };
  var range = ws.getRange(r, 1, 1, 8);
  var v = range.getValues()[0];
  if (p.username != null) v[1] = p.username;
  if (p.mulai) v[2] = p.mulai;
  if (p.expire) v[3] = p.expire;
  if (p.hwid) v[4] = p.hwid;
  if (p.status) v[5] = String(p.status).toUpperCase();
  if (p.tipe) v[6] = String(p.tipe).toUpperCase();
  range.setValues([v]);
  ws.getRange(r, 3, 1, 2).setNumberFormat('@').setValues([[fmtDate_(v[2]), fmtDate_(v[3])]]);
  return { success: true, message: 'Kode diperbarui' };
}

function deleteRow_(p) {
  var ws = licenseSheet_(p);
  var r = findRow_(ws, p.kode);
  if (r < 0) return { success: false, message: 'Kode tidak ditemukan' };
  ws.deleteRow(r);
  return { success: true, message: 'Kode dihapus' };
}

// Perpanjang dari hari ini (jika sudah expire) atau dari expire saat ini.
function extendExpire_(p) {
  var ws = licenseSheet_(p);
  var r = findRow_(ws, p.kode);
  if (r < 0) return { success: false, message: 'Kode tidak ditemukan' };
  var days = parseInt(p.days, 10);
  if (!days || days < 1 || days > 3650) return { success: false, message: 'Jumlah hari tidak valid' };
  var cell = ws.getRange(r, 4);
  var cur = fmtDate_(cell.getValue());
  var t = today_();
  var base = (/^\d{4}-\d{2}-\d{2}$/.test(cur) && cur >= t) ? cur : t;
  var next = addDays_(base, days);
  cell.setNumberFormat('@').setValue(next);
  return { success: true, message: 'Expire diperpanjang', expire: next };
}
