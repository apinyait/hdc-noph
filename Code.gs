/**
 * ระบบติดตามการส่งข้อมูลเข้า HDC จ.นครนายก · ฐานข้อมูลและระบบสมาชิก
 * ฐานข้อมูล: Google Sheets
 *   Users    สมาชิก (รหัสผ่านเก็บเป็นค่าแฮช)       Audit    บันทึกการใช้งาน
 *   Batches  ไฟล์ที่นำเข้า (1 แถว/ไฟล์)              Uploads  รายการนำเข้าทุกแถว [batch, code, upload_at, status, raw_name]
 *   Units    รายชื่อหน่วยบริการ (ตัวหาร)             Settings เกณฑ์ วันหยุดราชการ
 * เซิร์ฟเวอร์: Google Apps Script Web App
 * พัฒนาโดย นางสาวอภิญญา บำรุงสุข กลุ่มงานสุขภาพดิจิทัล สสจ.นครนายก · Created by APINYA Digital © 2026
 *
 * วิธีติดตั้งโดยย่อ (ดูคู่มือฉบับเต็มใน README):
 * 1) สร้าง Google Sheet ใหม่ → ส่วนขยาย → Apps Script → วางโค้ดนี้แทนทั้งหมด → บันทึก
 * 2) รีเฟรช Google Sheet → เมนู "🛡 HDC Admin" → "ตั้งค่าครั้งแรก"
 * 3) Apps Script → ทำให้ใช้งานได้ → การทำให้ใช้งานได้รายการใหม่ → เว็บแอป
 *    ดำเนินการในฐานะ: ฉัน · ผู้มีสิทธิ์เข้าถึง: ทุกคน → คัดลอก URL ที่ลงท้าย /exec
 * 4) ใส่ URL ในไฟล์ api-config.json บน GitHub
 * 5) สมัครสมาชิกที่หน้า admin.html → กลับมาที่ Sheet เลือกแถวของตนเอง → เมนู "อนุมัติแถวที่เลือกเป็นผู้ดูแลระบบ (admin)"
 * 6) เข้าสู่ระบบ admin.html → กด "ย้ายข้อมูลตั้งต้นเข้า Google Sheets" (ครั้งเดียว)
 */

const CFG = {
  USERS: 'Users',
  AUDIT: 'Audit',
  SESSION_MIN: 30,          // ออกจากระบบอัตโนมัติเมื่อไม่ใช้งาน (นาที)
  MAX_FAIL: 5,              // ใส่รหัสผิดได้กี่ครั้ง
  LOCK_MIN: 15,             // ระงับกี่นาทีเมื่อผิดเกิน
  HASH_ROUNDS: 5000,        // จำนวนรอบการแฮชรหัสผ่าน
  REG_LIMIT: 20,            // จำกัดการสมัครทั้งระบบต่อ 10 นาที (กันการสมัครถล่ม)
  ROLES: ['admin', 'editor'],
  STATUSES: ['pending', 'approved', 'rejected', 'disabled']
};
const USER_COLS = ['username', 'fullname', 'position', 'unit', 'email', 'phone', 'role', 'status',
  'salt', 'hash', 'created_at', 'approved_by', 'approved_at', 'last_login', 'consent_at'];
const AUDIT_COLS = ['at', 'username', 'action', 'detail', 'result'];
const BATCH_COLS = ['batch', 'file', 'n', 'from', 'to', 'imported_at', 'imported_by', 'rows_in_file', 'new_rows', 'updated_rows', 'duplicate_rows'];
const UPLOAD_COLS = ['batch', 'code', 'upload_at', 'status', 'raw_name'];
const UNIT_COLS = ['code', 'unit', 'unit_type', 'tambon', 'amphoe'];
const SET_COLS = ['key', 'value'];
const SHEETS = { BATCHES: 'Batches', UPLOADS: 'Uploads', UNITS: 'Units', SETTINGS: 'Settings' };
const MAX_IMPORT_ROWS = 50000;
const STATUS_TH = { pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', rejected: 'ไม่อนุมัติ', disabled: 'ระงับการใช้งาน' };
const ROLE_TH = { admin: 'ผู้ดูแลระบบ', editor: 'ผู้นำเข้าข้อมูล' };

/* ===================== เมนูใน Google Sheet ===================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🛡 HDC Admin')
    .addItem('ตั้งค่าครั้งแรก (สร้างแผ่นงาน + กุญแจ)', 'setup')
    .addSeparator()
    .addItem('อนุมัติแถวที่เลือกเป็นผู้ดูแลระบบ (admin)', 'menuApproveAdmin')
    .addItem('อนุมัติแถวที่เลือกเป็นผู้นำเข้าข้อมูล (editor)', 'menuApproveEditor')
    .addItem('ระงับการใช้งานแถวที่เลือก', 'menuDisable')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  sheet_(CFG.USERS, USER_COLS);
  sheet_(CFG.AUDIT, AUDIT_COLS);
  sheet_(SHEETS.BATCHES, BATCH_COLS);
  sheet_(SHEETS.UPLOADS, UPLOAD_COLS);
  sheet_(SHEETS.UNITS, UNIT_COLS);
  sheet_(SHEETS.SETTINGS, SET_COLS);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PEPPER')) props.setProperty('PEPPER', randomHex_(32));
  // ซ่อนคอลัมน์ salt / hash เพื่อไม่ให้เห็นโดยไม่ตั้งใจ
  const u = ss.getSheetByName(CFG.USERS);
  u.hideColumns(USER_COLS.indexOf('salt') + 1, 2);
  audit_('system', 'ตั้งค่าครั้งแรก', 'สร้างแผ่นงานและกุญแจเข้ารหัส', 'ok');
  try { SpreadsheetApp.getUi().alert('ตั้งค่าเรียบร้อย\n\nขั้นต่อไป: Apps Script → ทำให้ใช้งานได้ → เว็บแอป (ดำเนินการในฐานะ: ฉัน · ผู้มีสิทธิ์เข้าถึง: ทุกคน)'); } catch (e) {}
}

function menuApproveAdmin() { menuSet_('approved', 'admin'); }
function menuApproveEditor() { menuSet_('approved', 'editor'); }
function menuDisable() { menuSet_('disabled', null); }
function menuSet_(status, role) {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== CFG.USERS) { ui.alert('กรุณาเลือกแถวในแผ่นงาน Users'); return; }
  const row = sh.getActiveRange().getRow();
  if (row < 2) { ui.alert('กรุณาเลือกแถวของสมาชิก (ไม่ใช่แถวหัวตาราง)'); return; }
  const username = String(sh.getRange(row, 1).getValue());
  if (!username) { ui.alert('แถวนี้ว่าง'); return; }
  const me = Session.getActiveUser().getEmail() || 'เจ้าของ Sheet';
  const patch = { status: status };
  if (role) patch.role = role;
  if (status === 'approved') { patch.approved_by = me; patch.approved_at = now_(); }
  updateUser_(username, patch);
  audit_(me, status === 'approved' ? 'อนุมัติสมาชิก' : 'ระงับสมาชิก', username + (role ? ' · ' + ROLE_TH[role] : ''), 'ok (เมนู Sheet)');
  ui.alert('บันทึกแล้ว: ' + username + ' → ' + STATUS_TH[status] + (role ? ' · ' + ROLE_TH[role] : ''));
}

/* ===================== Web App API ===================== */
// อ่านข้อมูลแดชบอร์ด (สาธารณะ อ่านอย่างเดียว ไม่มีข้อมูลส่วนบุคคล)
function doGet(e) {
  const action = String((e && e.parameter && e.parameter.action) || '');
  if (action === 'data') {
    try { return ContentService.createTextOutput(dataJson_()).setMimeType(ContentService.MimeType.JSON); }
    catch (err) { console.error('data', err); return json_({ ok: false, error: 'อ่านข้อมูลไม่สำเร็จ' }); }
  }
  return json_({ ok: true, service: 'HDC NYK API', version: '2.0' });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'รูปแบบคำขอไม่ถูกต้อง' });
  }
  const action = String(body.action || '');
  const handlers = {
    register: register_, login: login_, me: me_, logout: logout_, changePassword: changePassword_,
    users: listUsers_, setStatus: setStatus_, setRole: setRole_, audit: listAudit_, log: clientLog_,
    importBatch: importBatch_, deleteBatch: deleteBatch_, saveSettings: saveSettings_, migrate: migrate_
  };
  const fn = handlers[action];
  if (!fn) return json_({ ok: false, error: 'ไม่รู้จักคำสั่ง' });
  try {
    return json_(fn(body));
  } catch (err) {
    if (!(err && err.userMessage)) console.error(action, err);
    return json_({ ok: false, error: err && err.userMessage ? err.userMessage : 'ระบบขัดข้อง กรุณาลองใหม่', code: (err && err.code) || '' });
  }
}

/* ----- สมัครสมาชิก ----- */
function register_(b) {
  const username = normUser_(b.username);
  const v = {
    fullname: clean_(b.fullname, 100), position: clean_(b.position, 100), unit: clean_(b.unit, 150),
    email: clean_(b.email, 120).toLowerCase(), phone: clean_(b.phone, 20)
  };
  if (!/^[a-z0-9._-]{4,32}$/.test(username)) fail_('ชื่อผู้ใช้ 4–32 ตัว ใช้ a–z 0–9 . _ - ได้');
  const pw = policy_(String(b.password || ''), username);
  if (pw) fail_(pw);
  if (v.fullname.length < 4) fail_('กรุณากรอกชื่อ–สกุล');
  if (!v.position) fail_('กรุณากรอกตำแหน่ง');
  if (!v.unit) fail_('กรุณากรอกหน่วยงาน');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) fail_('อีเมลไม่ถูกต้อง');
  if (v.phone && !/^[0-9+\- ]{9,20}$/.test(v.phone)) fail_('เบอร์โทรศัพท์ไม่ถูกต้อง');
  if (b.consent !== true) fail_('กรุณายินยอมให้เก็บข้อมูลเพื่อใช้ยืนยันตัวตน');

  const cache = CacheService.getScriptCache();
  const n = +(cache.get('reg_count') || 0);
  if (n >= CFG.REG_LIMIT) fail_('มีการสมัครจำนวนมากในช่วงนี้ กรุณาลองใหม่ภายหลัง');

  return withLock_(function () {
    if (findUser_(username)) fail_('ชื่อผู้ใช้นี้มีผู้ใช้แล้ว');
    if (allUsers_().some(function (u) { return String(u.email).toLowerCase() === v.email; })) fail_('อีเมลนี้สมัครไว้แล้ว');
    const salt = randomHex_(16);
    const row = Object.assign({}, v, {
      username: username, role: 'editor', status: 'pending', salt: salt, hash: hash_(String(b.password), salt),
      created_at: now_(), approved_by: '', approved_at: '', last_login: '', consent_at: now_()
    });
    sheet_(CFG.USERS, USER_COLS).appendRow(USER_COLS.map(function (k) { return cell_(row[k]); }));
    cache.put('reg_count', String(n + 1), 600);
    audit_(username, 'สมัครสมาชิก', v.fullname + ' · ' + v.unit, 'ok');
    return { ok: true, message: 'สมัครสมาชิกเรียบร้อย กรุณารอผู้ดูแลระบบอนุมัติ' };
  });
}

/* ----- เข้าสู่ระบบ ----- */
function login_(b) {
  const username = normUser_(b.username);
  const cache = CacheService.getScriptCache();
  const lockKey = 'lock_' + username, failKey = 'fail_' + username;
  if (cache.get(lockKey)) { audit_(username, 'เข้าสู่ระบบ', 'ถูกระงับชั่วคราว', 'blocked'); fail_('ใส่รหัสผิดเกิน ' + CFG.MAX_FAIL + ' ครั้ง ระงับ ' + CFG.LOCK_MIN + ' นาที'); }
  const u = findUser_(username);
  const ok = u && u.hash && safeEq_(hash_(String(b.password || ''), u.salt), u.hash);
  if (!ok) {
    const f = +(cache.get(failKey) || 0) + 1;
    if (f >= CFG.MAX_FAIL) { cache.put(lockKey, '1', CFG.LOCK_MIN * 60); cache.remove(failKey); }
    else cache.put(failKey, String(f), CFG.LOCK_MIN * 60);
    audit_(username || '-', 'เข้าสู่ระบบ', 'รหัสผ่านไม่ถูกต้อง (' + f + ')', 'fail');
    fail_('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }
  cache.remove(failKey);
  if (u.status !== 'approved') {
    audit_(username, 'เข้าสู่ระบบ', 'สถานะ ' + STATUS_TH[u.status], 'denied');
    fail_(u.status === 'pending' ? 'บัญชีรอผู้ดูแลระบบอนุมัติ' : 'บัญชีนี้' + (STATUS_TH[u.status] || 'ใช้งานไม่ได้'));
  }
  const token = randomHex_(32);
  cache.put('sess_' + token, JSON.stringify({ u: username, r: u.role }), CFG.SESSION_MIN * 60);
  updateUser_(username, { last_login: now_() });
  audit_(username, 'เข้าสู่ระบบ', '', 'ok');
  return { ok: true, token: token, user: publicUser_(u), session_min: CFG.SESSION_MIN };
}

function me_(b) { const s = session_(b.token); return { ok: true, user: publicUser_(findUser_(s.u)) }; }

function logout_(b) {
  const t = String(b.token || '');
  const raw = t && CacheService.getScriptCache().get('sess_' + t);
  if (raw) { CacheService.getScriptCache().remove('sess_' + t); audit_(JSON.parse(raw).u, 'ออกจากระบบ', '', 'ok'); }
  return { ok: true };
}

function changePassword_(b) {
  const s = session_(b.token);
  const u = findUser_(s.u);
  if (!safeEq_(hash_(String(b.old || ''), u.salt), u.hash)) { audit_(s.u, 'เปลี่ยนรหัสผ่าน', 'รหัสเดิมไม่ถูกต้อง', 'fail'); fail_('รหัสผ่านเดิมไม่ถูกต้อง'); }
  const pw = policy_(String(b.new || ''), s.u);
  if (pw) fail_(pw);
  const salt = randomHex_(16);
  updateUser_(s.u, { salt: salt, hash: hash_(String(b.new), salt) });
  audit_(s.u, 'เปลี่ยนรหัสผ่าน', '', 'ok');
  return { ok: true, message: 'เปลี่ยนรหัสผ่านแล้ว' };
}

/* ----- จัดการสมาชิก (เฉพาะผู้ดูแลระบบ) ----- */
function listUsers_(b) {
  admin_(b.token);
  return { ok: true, users: allUsers_().map(publicUser_) };
}

function setStatus_(b) {
  const s = admin_(b.token);
  const username = normUser_(b.username), status = String(b.status || '');
  if (CFG.STATUSES.indexOf(status) < 0) fail_('สถานะไม่ถูกต้อง');
  const u = findUser_(username); if (!u) fail_('ไม่พบสมาชิก');
  if (username === s.u && status !== 'approved') fail_('ระงับบัญชีของตนเองไม่ได้');
  if (u.role === 'admin' && status !== 'approved' && countAdmins_() <= 1) fail_('ต้องมีผู้ดูแลระบบที่ใช้งานได้อย่างน้อย 1 คน');
  const patch = { status: status };
  if (status === 'approved') { patch.approved_by = s.u; patch.approved_at = now_(); }
  updateUser_(username, patch);
  audit_(s.u, 'เปลี่ยนสถานะสมาชิก', username + ' → ' + STATUS_TH[status], 'ok');
  return { ok: true };
}

function setRole_(b) {
  const s = admin_(b.token);
  const username = normUser_(b.username), role = String(b.role || '');
  if (CFG.ROLES.indexOf(role) < 0) fail_('บทบาทไม่ถูกต้อง');
  const u = findUser_(username); if (!u) fail_('ไม่พบสมาชิก');
  if (u.role === 'admin' && role !== 'admin' && countAdmins_() <= 1) fail_('ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน');
  updateUser_(username, { role: role });
  audit_(s.u, 'เปลี่ยนบทบาท', username + ' → ' + ROLE_TH[role], 'ok');
  return { ok: true };
}

function listAudit_(b) {
  admin_(b.token);
  const sh = sheet_(CFG.AUDIT, AUDIT_COLS);
  const last = sh.getLastRow();
  if (last < 2) return { ok: true, audit: [] };
  const start = Math.max(2, last - 199);
  const rows = sh.getRange(start, 1, last - start + 1, AUDIT_COLS.length).getValues();
  return { ok: true, audit: rows.reverse().map(function (r) { return { at: iso_(r[0]), username: r[1], action: r[2], detail: r[3], result: r[4] }; }) };
}

// บันทึกการทำงานจากหน้าเว็บ (นำเข้าไฟล์ ดาวน์โหลดไฟล์ข้อมูล ตั้งค่า)
function clientLog_(b) {
  const s = session_(b.token);
  const allowed = ['ดาวน์โหลดสำรองข้อมูล'];
  const action = String(b.what || '');
  if (allowed.indexOf(action) < 0) fail_('ไม่รู้จักรายการ');
  audit_(s.u, action, clean_(b.detail, 300), 'ok');
  return { ok: true };
}

/* ===================== ข้อมูลแดชบอร์ด ===================== */
function rows_(name, cols) {
  const sh = sheet_(name, cols); const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, cols.length).getValues();
}
function str_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm') : String(v == null ? '' : v); }
function code5_(v) { v = str_(v).replace(/^'/, '').trim(); return /^\d{1,5}$/.test(v) ? ('00000' + v).slice(-5) : v; }

function readSettings_() {
  const o = {};
  rows_(SHEETS.SETTINGS, SET_COLS).forEach(function (r) {
    const k = str_(r[0]); if (!k) return; let v = str_(r[1]);
    try { v = JSON.parse(v); } catch (e) {}
    o[k] = v;
  });
  return o;
}

function dataJson_() {
  const cache = CacheService.getScriptCache();
  const n = +(cache.get('data_n') || 0);
  if (n) {
    const parts = cache.getAll(Array.from({ length: n }, function (_, i) { return 'data_' + i; }));
    let out = ''; let okAll = true;
    for (let i = 0; i < n; i++) { if (parts['data_' + i] == null) { okAll = false; break; } out += parts['data_' + i]; }
    if (okAll) return out;
  }
  const units = rows_(SHEETS.UNITS, UNIT_COLS).filter(function (r) { return str_(r[0]); })
    .map(function (r) { return { code: code5_(r[0]), unit: str_(r[1]), unit_type: str_(r[2]), tambon: str_(r[3]), amphoe: str_(r[4]) }; });
  const meta = {};
  rows_(SHEETS.BATCHES, BATCH_COLS).forEach(function (r) {
    const b = str_(r[0]); if (!b) return;
    meta[b] = { id: b, batch: b, file: str_(r[1]), n: +r[2] || 0, from: str_(r[3]), to: str_(r[4]), imported_at: str_(r[5]), rows: [] };
  });
  rows_(SHEETS.UPLOADS, UPLOAD_COLS).forEach(function (r) {
    const b = meta[str_(r[0])]; if (!b) return;
    const row = [code5_(r[1]), str_(r[2]), str_(r[3])]; const raw = str_(r[4]); if (raw) row.push(raw);
    b.rows.push(row);
  });
  const json = JSON.stringify({ ok: true, source: 'google', updated_at: now_(), units: units,
    batches: Object.keys(meta).map(function (k) { return meta[k]; }), settings: readSettings_() });
  // เก็บแคช 10 นาที แบ่งเป็นชิ้น ๆ (ชิ้นละไม่เกิน 90 KB)
  try {
    const size = 90000, put = {}; let i = 0;
    for (let p = 0; p < json.length; p += size) put['data_' + (i++)] = json.slice(p, p + size);
    put.data_n = String(i);
    if (i <= 50) cache.putAll(put, 600);
  } catch (e) {}
  return json;
}
function bust_() { try { CacheService.getScriptCache().remove('data_n'); } catch (e) {} }

function validRows_(rows) {
  if (!Array.isArray(rows) || !rows.length) fail_('ไม่มีแถวข้อมูล');
  if (rows.length > MAX_IMPORT_ROWS) fail_('ไฟล์มีมากกว่า ' + MAX_IMPORT_ROWS + ' แถว');
  return rows.map(function (r) {
    if (!Array.isArray(r)) fail_('รูปแบบแถวไม่ถูกต้อง');
    const code = clean_(r[0], 5), at = clean_(r[1], 16), st = clean_(r[2], 40) || 'ไม่ระบุ', raw = clean_(r[3], 120);
    if (code && !/^\d{5}$/.test(code)) fail_('รหัสหน่วยบริการไม่ถูกต้อง: ' + code);
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(at)) fail_('วันเวลาไม่ถูกต้อง: ' + at);
    if (!code && !raw) fail_('แถวไม่มีทั้งรหัสและชื่อหน่วยบริการ');
    return [code, at, st, raw];
  });
}
function appendBatch_(batch, file, rows, importedAt, by, stat) {
  const ats = rows.map(function (r) { return r[1]; }).sort();
  stat = stat || { total: rows.length, added: rows.length, updated: 0, dup: 0 };
  sheet_(SHEETS.BATCHES, BATCH_COLS).appendRow([batch, cell_(file), rows.length, ats[0], ats[ats.length - 1], importedAt, cell_(by), stat.total, stat.added, stat.updated, stat.dup].map(String));
  const sh = sheet_(SHEETS.UPLOADS, UPLOAD_COLS);
  const values = rows.map(function (r) { return [batch, r[0], r[1], cell_(r[2]), cell_(r[3])]; });
  sh.getRange(sh.getLastRow() + 1, 1, values.length, UPLOAD_COLS.length).setNumberFormat('@').setValues(values);
  return { from: ats[0], to: ats[ats.length - 1] };
}

/**
 * เทียบไฟล์ใหม่กับข้อมูลเดิม (หน่วย + วันเวลา + ชื่อเมื่อจับคู่ไม่ได้ = รายการเดียวกัน)
 *  - รายการใหม่ หรือจำนวนครั้งมากกว่าเดิม → เพิ่ม
 *  - รายการเดิมที่สถานะเปลี่ยน (เช่น รอนำเข้า → นำเข้าสำเร็จ) → อัปเดตสถานะ
 *  - รายการเดิมที่เหมือนเดิมทุกอย่าง → ข้าม ไม่บันทึกซ้ำ
 */
function existingIndex_() {
  const meta = {};
  rows_(SHEETS.BATCHES, BATCH_COLS).forEach(function (r) { meta[str_(r[0])] = str_(r[5]); });
  const per = {};
  rows_(SHEETS.UPLOADS, UPLOAD_COLS).forEach(function (r) {
    const b = str_(r[0]); if (!(b in meta)) return;
    const k = JSON.stringify([code5_(r[1]), str_(r[2]), str_(r[4])]);
    (per[b] = per[b] || {}); (per[b][k] = per[b][k] || []).push(str_(r[3]));
  });
  const idx = {};
  Object.keys(per).sort(function (a, b) { return meta[a].localeCompare(meta[b]); }).forEach(function (b) {
    Object.keys(per[b]).forEach(function (k) { const sts = per[b][k]; const o = idx[k]; idx[k] = { n: Math.max(o ? o.n : 0, sts.length), sts: sts }; });
  });
  let last = '';
  Object.keys(idx).forEach(function (k) { const at = JSON.parse(k)[1]; if (at > last) last = at; });
  return { idx: idx, last: last };
}
function diffRows_(rows, idx) {
  const groups = {};
  rows.forEach(function (r) { const k = JSON.stringify([r[0], r[1], r[0] ? '' : r[3]]); (groups[k] = groups[k] || []).push(r); });
  const out = []; let added = 0, updated = 0, dup = 0; const changes = {};
  Object.keys(groups).forEach(function (k) {
    const g = groups[k], o = idx[k], sts = g.map(function (r) { return r[2]; });
    if (!o) { added += g.length; g.forEach(function (r) { out.push(r); }); return; }
    const extra = Math.max(0, g.length - o.n);
    const changed = sts.join('|') !== o.sts.slice(0, sts.length).join('|') && !(g.length < o.n && sts.every(function (x, i) { return x === o.sts[i]; }));
    if (extra || changed) {
      g.forEach(function (r) { out.push(r); });
      added += extra; const upd = g.length - extra; if (changed) { updated += upd; const key = o.sts[o.sts.length - 1] + ' → ' + sts[sts.length - 1]; changes[key] = (changes[key] || 0) + upd; } else dup += upd;
    } else dup += g.length;
  });
  return { rows: out, added: added, updated: updated, dup: dup, changes: changes };
}

function importBatch_(b) {
  const s = session_(b.token);
  const file = clean_(b.file, 120) || 'ไม่ระบุชื่อไฟล์';
  const rows = validRows_(b.rows);
  return withLock_(function () {
    const ex = existingIndex_();
    const d = diffRows_(rows, ex.idx);
    const ats = rows.map(function (r) { return r[1]; }).sort();
    const info = 'อ่าน ' + rows.length + ' แถว · ใหม่ ' + d.added + ' · อัปเดตสถานะ ' + d.updated + ' · ซ้ำ ' + d.dup + ' · ' + ats[0] + ' ถึง ' + ats[ats.length - 1];
    if (!d.rows.length) {
      audit_(s.u, 'นำเข้าไฟล์', file + ' · ' + info + ' (ไม่มีข้อมูลใหม่)', 'skip');
      return { ok: true, n: 0, added: 0, updated: 0, dup: d.dup, total: rows.length, message: 'ไม่มีข้อมูลใหม่ ทุกรายการมีอยู่แล้วและสถานะเหมือนเดิม' };
    }
    const batch = 'b' + Date.now();
    appendBatch_(batch, file, d.rows, now_(), s.u, { total: rows.length, added: d.added, updated: d.updated, dup: d.dup });
    bust_();
    audit_(s.u, 'นำเข้าไฟล์', file + ' · ' + info, 'ok');
    return { ok: true, batch: batch, n: d.rows.length, added: d.added, updated: d.updated, dup: d.dup, total: rows.length, changes: d.changes, prev_last: ex.last };
  });
}

function deleteBatch_(b) {
  const s = admin_(b.token);
  const batch = clean_(b.batch, 40);
  return withLock_(function () {
    const bs = sheet_(SHEETS.BATCHES, BATCH_COLS);
    const meta = rows_(SHEETS.BATCHES, BATCH_COLS);
    const idx = meta.findIndex(function (r) { return str_(r[0]) === batch; });
    if (idx < 0) fail_('ไม่พบไฟล์');
    const file = str_(meta[idx][1]), n = meta[idx][2];
    bs.deleteRow(idx + 2);
    const us = sheet_(SHEETS.UPLOADS, UPLOAD_COLS);
    const keep = rows_(SHEETS.UPLOADS, UPLOAD_COLS).filter(function (r) { return str_(r[0]) !== batch; }).map(function (r) { return r.map(str_); });
    const last = us.getLastRow();
    if (last >= 2) us.getRange(2, 1, last - 1, UPLOAD_COLS.length).clearContent();
    if (keep.length) us.getRange(2, 1, keep.length, UPLOAD_COLS.length).setNumberFormat('@').setValues(keep);
    bust_();
    audit_(s.u, 'ลบไฟล์', file + ' · ' + n + ' แถว', 'ok');
    return { ok: true };
  });
}

function writeSettings_(o) {
  const sh = sheet_(SHEETS.SETTINGS, SET_COLS);
  const last = sh.getLastRow(); if (last >= 2) sh.getRange(2, 1, last - 1, 2).clearContent();
  const vals = Object.keys(o).map(function (k) { return [k, typeof o[k] === 'string' ? cell_(o[k]) : JSON.stringify(o[k])]; });
  if (vals.length) sh.getRange(2, 1, vals.length, 2).setNumberFormat('@').setValues(vals);
}
function cleanSettings_(x) {
  x = x || {};
  const t = +x.target_pct, a = +x.alert_days, d = +x.deadline_days, owner = clean_(x.owner, 120);
  if (!(t >= 1 && t <= 100) || !(a >= 1 && a <= 90) || !(d >= 1 && d <= 60) || !owner) fail_('ค่าการตั้งค่าไม่ถูกต้อง');
  const hol = (Array.isArray(x.holidays) ? x.holidays : []).map(String).filter(function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(v); });
  if (hol.length > 400) fail_('วันหยุดมากเกินไป');
  const names = {};
  const src = x.holiday_names || {};
  hol.forEach(function (h) { if (src[h]) names[h] = clean_(src[h], 120); });
  return { target_pct: t, alert_days: a, deadline_days: d, owner: owner, holidays: Array.from(new Set(hol)).sort(), holiday_names: names, updated_at: now_() };
}
function saveSettings_(b) {
  const s = admin_(b.token);
  const o = cleanSettings_(b.settings);
  return withLock_(function () {
    o.updated_by = s.u; writeSettings_(o); bust_();
    audit_(s.u, 'ตั้งค่าเกณฑ์', 'เกณฑ์ ' + o.target_pct + '% · แจ้งเตือน ' + o.alert_days + ' วัน · กำหนดดำเนินการ ' + o.deadline_days + ' วัน · วันหยุด ' + o.holidays.length + ' วัน', 'ok');
    return { ok: true };
  });
}

// ย้ายข้อมูลตั้งต้นจากไฟล์บน GitHub เข้า Google Sheets (ทำได้ครั้งเดียว เมื่อยังไม่มีข้อมูล)
function migrate_(b) {
  const s = admin_(b.token);
  return withLock_(function () {
    if (rows_(SHEETS.BATCHES, BATCH_COLS).length || rows_(SHEETS.UNITS, UNIT_COLS).length) fail_('มีข้อมูลใน Google Sheets แล้ว ย้ายซ้ำไม่ได้');
    const units = (b.units || []).map(function (u) {
      const code = clean_(u.code, 5);
      if (!/^\d{5}$/.test(code) || !clean_(u.unit, 150)) fail_('รายชื่อหน่วยบริการไม่ถูกต้อง');
      return [code, cell_(clean_(u.unit, 150)), cell_(clean_(u.unit_type, 30)), cell_(clean_(u.tambon, 60)), cell_(clean_(u.amphoe, 60))];
    });
    if (!units.length || units.length > 2000) fail_('รายชื่อหน่วยบริการไม่ถูกต้อง');
    sheet_(SHEETS.UNITS, UNIT_COLS).getRange(2, 1, units.length, UNIT_COLS.length).setNumberFormat('@').setValues(units);
    let total = 0;
    (b.batches || []).forEach(function (x, i) {
      const rows = validRows_(x.rows);
      appendBatch_('m' + (i + 1) + '_' + clean_(x.batch, 30), clean_(x.file, 120) || 'ไฟล์ตั้งต้น', rows, clean_(x.imported_at, 30) || now_(), 'ย้ายข้อมูลโดย ' + s.u);
      total += rows.length;
    });
    writeSettings_(cleanSettings_(b.settings));
    bust_();
    audit_(s.u, 'ย้ายข้อมูลตั้งต้นเข้า Google Sheets', 'หน่วยบริการ ' + units.length + ' · ไฟล์ ' + (b.batches || []).length + ' · ' + total + ' แถว', 'ok');
    return { ok: true, units: units.length, rows: total };
  });
}

/* ===================== ตัวช่วย ===================== */
function session_(token) {
  const t = String(token || '');
  if (!/^[0-9a-f]{64}$/.test(t)) fail_('กรุณาเข้าสู่ระบบ', 'auth');
  const cache = CacheService.getScriptCache();
  const raw = cache.get('sess_' + t);
  if (!raw) fail_('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่', 'auth');
  const s = JSON.parse(raw);
  const u = findUser_(s.u);
  if (!u || u.status !== 'approved') { cache.remove('sess_' + t); fail_('บัญชีถูกระงับ', 'auth'); }
  s.r = u.role;
  cache.put('sess_' + t, JSON.stringify(s), CFG.SESSION_MIN * 60); // ต่ออายุเมื่อมีการใช้งาน
  return s;
}
function admin_(token) { const s = session_(token); if (s.r !== 'admin') fail_('เฉพาะผู้ดูแลระบบ'); return s; }
function fail_(msg, code) { const e = new Error(msg); e.userMessage = msg; e.code = code; throw e; }

function policy_(p, username) {
  if (p.length < 12 || p.length > 128) return 'รหัสผ่านต้องยาว 12–128 ตัวอักษร';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p) || !/[^A-Za-z0-9]/.test(p)) return 'รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ ตัวเลข และอักขระพิเศษ';
  if (username && p.toLowerCase().indexOf(username) >= 0) return 'รหัสผ่านต้องไม่มีชื่อผู้ใช้อยู่ในนั้น';
  return '';
}
function hash_(password, salt) {
  const pepper = PropertiesService.getScriptProperties().getProperty('PEPPER');
  if (!pepper) fail_('ระบบยังไม่ได้ตั้งค่าครั้งแรก');
  let h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pepper + ':' + password, Utilities.Charset.UTF_8);
  const sb = Utilities.newBlob(salt).getBytes();
  for (let i = 0; i < CFG.HASH_ROUNDS; i++) h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h.concat(sb));
  return Utilities.base64Encode(h);
}
function safeEq_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function randomHex_(bytes) { let s = ''; while (s.length < bytes * 2) s += Utilities.getUuid().replace(/-/g, ''); return s.slice(0, bytes * 2); }
function now_() { return new Date().toISOString(); }
function iso_(v) { return v instanceof Date ? v.toISOString() : String(v); }
function normUser_(u) { return String(u || '').trim().toLowerCase().slice(0, 32); }
function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
// กันสูตรแทรก (formula injection) เมื่อเขียนลง Sheet
function cell_(v) { v = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function publicUser_(u) {
  return { username: u.username, fullname: u.fullname, position: u.position, unit: u.unit, email: u.email, phone: u.phone,
    role: u.role, status: u.status, created_at: iso_(u.created_at), approved_by: u.approved_by, approved_at: iso_(u.approved_at), last_login: iso_(u.last_login) };
}

function sheet_(name, cols) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#17694f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange('A:Z').setNumberFormat('@'); // เก็บทุกค่าเป็นข้อความ
  }
  return sh;
}
function allUsers_() {
  const sh = sheet_(CFG.USERS, USER_COLS);
  const last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, USER_COLS.length).getValues().map(function (r, i) {
    const o = { _row: i + 2 }; USER_COLS.forEach(function (k, j) { o[k] = r[j]; }); o.username = normUser_(o.username); return o;
  }).filter(function (o) { return o.username; });
}
function findUser_(username) { username = normUser_(username); return allUsers_().filter(function (u) { return u.username === username; })[0] || null; }
function countAdmins_() { return allUsers_().filter(function (u) { return u.role === 'admin' && u.status === 'approved'; }).length; }
function updateUser_(username, patch) {
  return withLock_(function () {
    const u = findUser_(username); if (!u) fail_('ไม่พบสมาชิก');
    const sh = sheet_(CFG.USERS, USER_COLS);
    Object.keys(patch).forEach(function (k) { const c = USER_COLS.indexOf(k); if (c >= 0) sh.getRange(u._row, c + 1).setValue(cell_(patch[k])); });
  });
}
function audit_(username, action, detail, result) {
  try { sheet_(CFG.AUDIT, AUDIT_COLS).appendRow([now_(), cell_(username), cell_(action), cell_(detail), cell_(result)]); } catch (e) { console.error('audit', e); }
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) fail_('ระบบกำลังใช้งาน กรุณาลองใหม่');
  try { return fn(); } finally { lock.releaseLock(); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
