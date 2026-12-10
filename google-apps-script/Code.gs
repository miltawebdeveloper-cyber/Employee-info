/**
 * Google Apps Script Web App for Employee Information Portal
 *
 * Setup steps:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Delete any existing code in Code.gs and paste this entire script.
 * 3. Project Settings (gear icon) -> Script properties -> Add script property:
 *      Property: HR_PASSWORD   Value: <HR's password, at least 10 characters>
 *    HR signs in to the HR Portal with this password. On the first sign-in the script
 *    replaces it with a salted, iterated SHA-256 hash (HR_PASSWORD_HASH) and deletes the
 *    plain text, so the password is not kept anywhere in readable form. After that, HR
 *    changes it in the HR Portal (Google Sheet settings -> Change password).
 *    Forgot the password? Add HR_PASSWORD again with a new one: everyone is signed out,
 *    and the new password works from the next sign-in.
 *    (An HR_PASSCODE property from an earlier version of this script works the same way.)
 * 4. Save (Ctrl+S), then deploy:
 *    - First time: Deploy -> New deployment. Type: Web app | Execute as: Me | Who has access: Anyone.
 *    - Updating: Deploy -> Manage deployments -> edit (pencil) -> Version: New version -> Deploy.
 *      This keeps the same URL. Don't create a second deployment, or the old one keeps running old code.
 * 5. Authorize when prompted and copy the Web App URL into the React app.
 *
 * Columns: the sheet keeps 68 columns, the 58 Excel columns followed by 10 Bank & HR columns.
 * A sheet that only has the 58 gets the 10 extra headers added on the first save.
 *
 * Access rules:
 * - Anyone with the URL can only ADD a new employee submission ("create").
 * - HR signs in with the password and gets a session token. Reading, updating, deleting,
 *   importing, header setup and password changes all need a current session.
 * - A session ends when HR signs out, after 6 hours without activity, 12 hours after
 *   signing in, or when the password is changed or reset.
 * - After 5 wrong passwords, sign-in is paused for 15 minutes.
 */

const SHEET_NAME = ''; // Leave empty to use the first sheet, or specify e.g. 'Employees'

// Actions that need a signed-in HR session (everything except adding a new submission)
const HR_ACTIONS = ['list', 'update', 'delete', 'importBatch', 'initHeaders', 'changePassword'];

// Sign-in settings
const MIN_PASSWORD_LENGTH = 10;
// Bytes of salt + password hashed per check (see passwordHashHex_). Built-in hashing does
// 8 MB in a few tens of milliseconds, while each guess costs an attacker the same 8 MB of work.
const PASSWORD_HASH_BYTES = 8 * 1024 * 1024;
const SESSION_IDLE_SECONDS = 6 * 60 * 60; // the longest CacheService keeps an entry
const SESSION_MAX_MS = 12 * 60 * 60 * 1000;
const MAX_SIGN_IN_ATTEMPTS = 5;
const SIGN_IN_PAUSE_SECONDS = 15 * 60;
const SIGN_IN_ATTEMPTS_KEY = 'hr_sign_in_attempts';

const EXCEL_HEADERS = [
  'Name',
  'Date of Birth',
  'Gender',
  'Blood Group',
  'Marital Status',
  'Email ID',
  'Phone number- 1',
  'Phone number- 2',
  'Emergency Contact Number',
  'Emergency Contact Name & Relation',
  'Present Address With Pincode',
  'Permanent Address With Pincode',
  'Father Name',
  'Mother Name',
  'Spouse Name (If applicable)',
  'No of Children (If applicable)',
  'Aadhaar Number',
  'Pan Number',
  'Driving License',
  'Voter ID',
  'Passport',
  'ESIC Number',
  'PF/ UAN Number',
  '10th School Name',
  '10th Percentage',
  'Year of Passing',
  '12th School Name',
  '12th Percentage',
  'Year of Passing',
  'UG Degree',
  'Major',
  'Name of the College',
  'Percentage',
  'Year of Passing',
  'PG Degree',
  'Major',
  'Name of the College',
  'Percentage',
  'Year of Passing',
  '1. Name of the Company',
  'Designation',
  'From',
  'To',
  'Annual Salary',
  'Reason for Resigning',
  '2. Name of the Company',
  'Designation',
  'From',
  'To',
  'Annual Salary',
  'Reason for Resigning',
  '3. Name of the Company',
  'Designation',
  'From',
  'To',
  'Annual Salary',
  'Reason for Resigning',
  'Do you agree to the above declaration & consent?'
];

const EXTENDED_HEADERS = [
  'Account Holder Name',
  'Bank Name and Branch',
  'Account Number',
  'IFSC Code',
  'Employee ID',
  'Job Title',
  'Department',
  'Employment Start Date',
  'Employment Status',
  'Reporting To'
];

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (SHEET_NAME) {
    return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  }
  return ss.getSheets()[0];
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function findHeaderRow_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) return 0;
  const maxCheck = Math.min(lastRow, 5);
  const colA = sheet.getRange(1, 1, maxCheck, 1).getDisplayValues();
  for (let i = 0; i < colA.length; i++) {
    if (String(colA[i][0] || '').trim() === 'Name') {
      return i + 1;
    }
  }
  return 1;
}

function ensureHeaders_(sheet, includeExtended) {
  const targetHeaders = includeExtended
    ? EXCEL_HEADERS.concat(EXTENDED_HEADERS)
    : EXCEL_HEADERS;

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, targetHeaders.length).setValues([targetHeaders]);
    styleHeaderRow_(sheet, 1, targetHeaders.length);
    return { colCount: targetHeaders.length, headerRow: 1 };
  }

  const headerRow = findHeaderRow_(sheet);

  // A 58-column sheet gets the 10 Bank & HR headers added to the right of its existing
  // columns (once), formatted like the last existing header. Existing data is not moved.
  if (includeExtended) {
    const firstHeader = String(sheet.getRange(headerRow, 1).getValue() || '').trim();
    const extraStart = EXCEL_HEADERS.length + 1;
    const extraRange = sheet.getRange(headerRow, extraStart, 1, EXTENDED_HEADERS.length);
    const extraEmpty = extraRange.getDisplayValues()[0].every(function (v) { return String(v).trim() === ''; });
    if (firstHeader === 'Name' && extraEmpty) {
      extraRange.setValues([EXTENDED_HEADERS]);
      sheet
        .getRange(headerRow, EXCEL_HEADERS.length)
        .copyFormatToRange(sheet, extraStart, extraStart + EXTENDED_HEADERS.length - 1, headerRow, headerRow);
    }
  }

  return {
    colCount: Math.max(sheet.getLastColumn(), targetHeaders.length),
    headerRow: headerRow || 1,
  };
}

function styleHeaderRow_(sheet, headerRow, colCount) {
  const range = sheet.getRange(headerRow, 1, 1, colCount);
  range.setFontWeight('bold');
  range.setBackground('#1e293b');
  range.setFontColor('#ffffff');
  sheet.setFrozenRows(headerRow);
}

function normalizeRowValues_(values, colCount) {
  const out = [];
  for (let i = 0; i < colCount; i++) {
    const v = values && i < values.length ? values[i] : '';
    if (v instanceof Date) {
      out.push(Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd'));
    } else {
      out.push(v == null ? '' : String(v));
    }
  }
  return out;
}

// ---- HR sign-in --------------------------------------------------------------------------
// No database: the password hash lives in Script properties (only people who can edit this
// Apps Script can see them), and sessions and the wrong-password counter live in CacheService.

// A password typed into Script properties by the sheet owner (first setup or a reset),
// waiting to be replaced by its hash at the next sign-in
function pendingPassword_(props) {
  return String(props.HR_PASSWORD || props.HR_PASSCODE || '').trim();
}

function passwordNotSet_() {
  return {
    ok: false,
    code: 'PASSWORD_NOT_SET',
    error:
      'The HR password is not set up yet. In Apps Script open Project Settings -> Script properties and add HR_PASSWORD.'
  };
}

function signIn_(password) {
  const store = PropertiesService.getScriptProperties();
  const props = store.getProperties();
  if (!props.HR_PASSWORD_HASH && !pendingPassword_(props)) return passwordNotSet_();

  const denied = checkPassword_(store, props, password, 'Incorrect HR password.');
  if (denied) return denied;

  // The employee list comes back with the token, so signing in takes a single request
  const epoch = pendingPassword_(props) ? store.getProperty('HR_SESSION_EPOCH') : props.HR_SESSION_EPOCH;
  const result = listEmployees_(getSheet_());
  result.token = createSession_(epoch);
  return result;
}

function signOut_(token) {
  if (token) CacheService.getScriptCache().remove(sessionCacheKey_(token));
}

// HR must already be signed in (checked in doPost); the current password is asked again
function changePassword_(token, currentPassword, newPassword) {
  newPassword = String(newPassword || '');
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      code: 'WEAK_PASSWORD',
      error: 'The new password must be at least ' + MIN_PASSWORD_LENGTH + ' characters long.'
    };
  }
  if (newPassword === String(currentPassword || '')) {
    return { ok: false, code: 'WEAK_PASSWORD', error: 'Choose a new password that is different from the current one.' };
  }

  const store = PropertiesService.getScriptProperties();
  const denied = checkPassword_(store, store.getProperties(), currentPassword, 'The current password is not correct.');
  if (denied) return denied;
  const epoch = storePasswordHash_(store, newPassword); // also signs out every session, on every device
  signOut_(token);
  return { ok: true, token: createSession_(epoch) };
}

// Checks the password and counts wrong ones; returns an error response, or null when it is right.
// There is no lock and no delay, to keep sign-in fast: after MAX_SIGN_IN_ATTEMPTS wrong passwords
// in a row, sign-in is refused for 15 minutes, so guessing gets nowhere.
function checkPassword_(store, props, password, wrongMessage) {
  const cache = CacheService.getScriptCache();
  const used = Number(cache.get(SIGN_IN_ATTEMPTS_KEY) || 0);
  if (used >= MAX_SIGN_IN_ATTEMPTS) return signInPaused_();
  if (!verifyPassword_(store, props, password)) {
    cache.put(SIGN_IN_ATTEMPTS_KEY, String(used + 1), SIGN_IN_PAUSE_SECONDS);
    return { ok: false, code: 'WRONG_PASSWORD', error: wrongPasswordMessage_(wrongMessage, used + 1) };
  }
  if (used) cache.remove(SIGN_IN_ATTEMPTS_KEY);
  return null;
}

function verifyPassword_(store, props, password) {
  password = String(password || '');
  if (!password) return false;

  const pending = pendingPassword_(props);
  if (pending) {
    if (!safeEqual_(password, pending)) return false;
    storePasswordHash_(store, pending);
    return true;
  }

  const parts = String(props.HR_PASSWORD_HASH || '').split('$');
  if (parts.length !== 4) return false;
  if (parts[0] === 's2k-sha256') {
    return safeEqual_(passwordHashHex_(password, parts[2], Number(parts[1])), parts[3]);
  }
  // A hash saved by the previous version of this script: checked once the slow way, then
  // replaced by the fast hash. Sessions stay signed in.
  if (parts[0] === 'pbkdf2-sha256' && safeEqual_(pbkdf2Hex_(password, parts[2], Number(parts[1])), parts[3])) {
    store.setProperty('HR_PASSWORD_HASH', makePasswordHash_(password));
    return true;
  }
  return false;
}

// Salted, iterated SHA-256: OpenPGP's "iterated and salted" key derivation (RFC 4880, 3.7.1.3).
// The salt and password are repeated to `byteCount` characters and hashed in one built-in call,
// which runs as fast native code instead of a slow JavaScript loop.
function passwordHashHex_(password, saltHex, byteCount) {
  const unit = saltHex + password;
  const text = unit.repeat(Math.ceil(byteCount / unit.length)).slice(0, Math.max(byteCount, unit.length));
  return sha256Hex_(text);
}

function makePasswordHash_(password) {
  const salt = randomHex_().slice(0, 32);
  return ['s2k-sha256', PASSWORD_HASH_BYTES, salt, passwordHashHex_(password, salt, PASSWORD_HASH_BYTES)].join('$');
}

// Keeps only a salted hash of the password, deletes any plain-text copy, and ends all sessions.
// Returns the new session epoch.
function storePasswordHash_(store, password) {
  const epoch = randomHex_().slice(0, 16);
  store.setProperties({
    HR_PASSWORD_HASH: makePasswordHash_(password),
    HR_SESSION_EPOCH: epoch
  });
  store.deleteProperty('HR_PASSWORD');
  store.deleteProperty('HR_PASSCODE');
  return epoch;
}

// The browser keeps only this random token, never the password. The cache key is the token's
// hash, so the cache itself holds nothing that could be used to sign in.
function sessionCacheKey_(token) {
  return 'hr_session_' + sha256Hex_(String(token));
}

function createSession_(epoch) {
  const token = randomHex_();
  const session = { created: Date.now(), epoch: epoch || '' };
  CacheService.getScriptCache().put(sessionCacheKey_(token), JSON.stringify(session), SESSION_IDLE_SECONDS);
  return token;
}

// Returns an error response unless `token` belongs to a current HR session, else null.
// Each use restarts the session's 6-hour idle timer.
function checkSession_(token) {
  const props = PropertiesService.getScriptProperties().getProperties();
  if (!props.HR_PASSWORD_HASH && !pendingPassword_(props)) return passwordNotSet_();
  if (pendingPassword_(props)) {
    return {
      ok: false,
      code: 'SESSION_EXPIRED',
      error: 'The HR password was reset. Please sign in with the new password.'
    };
  }

  const expired = { ok: false, code: 'SESSION_EXPIRED', error: 'Your HR sign-in has expired. Please sign in again.' };
  if (!token) return expired;
  const cache = CacheService.getScriptCache();
  const key = sessionCacheKey_(token);
  const raw = cache.get(key);
  let session = null;
  try {
    session = raw ? JSON.parse(raw) : null;
  } catch (err) {
    session = null;
  }
  if (
    !session ||
    session.epoch !== (props.HR_SESSION_EPOCH || '') ||
    Date.now() - session.created > SESSION_MAX_MS
  ) {
    cache.remove(key);
    return expired;
  }
  cache.put(key, raw, SESSION_IDLE_SECONDS);
  return null;
}

function signInPaused_() {
  return {
    ok: false,
    code: 'SIGN_IN_PAUSED',
    error: 'Too many wrong passwords. Sign-in is paused for 15 minutes; please try again later.'
  };
}

function wrongPasswordMessage_(message, attempt) {
  const left = MAX_SIGN_IN_ATTEMPTS - attempt;
  if (left <= 0) return message + ' Sign-in is now paused for 15 minutes.';
  return message + ' ' + left + (left === 1 ? ' try' : ' tries') + ' left before sign-in is paused for 15 minutes.';
}

// Compares without stopping at the first difference, so timing doesn't reveal how much matched
function safeEqual_(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  }
  return diff === 0;
}

// 256 random bits as hex. Utilities.getUuid() is java.util.UUID.randomUUID(), which uses SecureRandom.
function randomHex_() {
  return sha256Hex_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
}

// SHA-256 with Apps Script's built-in (native) digest
function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += ('0' + (bytes[i] & 255).toString(16)).slice(-2);
  return hex;
}

// ---- PBKDF2-HMAC-SHA-256 in plain JavaScript ----
// Used only to check a password hash saved by the previous version of this script, once; it is
// then replaced by the faster built-in hash above. (A 100,000-round JavaScript loop can take
// several seconds in Apps Script, which is why new hashes don't use it.)

const SHA256_K_ = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);
const SHA256_IV_ = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
const SHA256_W_ = new Int32Array(64);

// One SHA-256 compression: hashes the 16-word block `m` onward from the 8-word state `h` and
// writes the new state to `out` (which may be `h` or `m` itself)
function sha256Block_(h, m, out) {
  const w = SHA256_W_;
  for (let i = 0; i < 16; i++) w[i] = m[i];
  for (let i = 16; i < 64; i++) {
    const x = w[i - 15];
    const y = w[i - 2];
    const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
    const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
  }
  let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (k + S1 + ((e & f) ^ (~e & g)) + SHA256_K_[i] + w[i]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  out[0] = (h[0] + a) | 0; out[1] = (h[1] + b) | 0; out[2] = (h[2] + c) | 0; out[3] = (h[3] + d) | 0;
  out[4] = (h[4] + e) | 0; out[5] = (h[5] + f) | 0; out[6] = (h[6] + g) | 0; out[7] = (h[7] + k) | 0;
}

// Hashes `bytes` onward from `state`, which has already taken in `doneLength` bytes (a multiple of 64)
function sha256Finish_(state, bytes, doneLength) {
  const total = doneLength + bytes.length;
  const padded = bytes.concat([0x80]);
  while (padded.length % 64 !== 56) padded.push(0);
  const bitsHigh = Math.floor(total / 0x20000000);
  const bitsLow = (total * 8) >>> 0;
  padded.push(
    (bitsHigh >>> 24) & 255, (bitsHigh >>> 16) & 255, (bitsHigh >>> 8) & 255, bitsHigh & 255,
    (bitsLow >>> 24) & 255, (bitsLow >>> 16) & 255, (bitsLow >>> 8) & 255, bitsLow & 255
  );
  const h = Int32Array.from(state);
  for (let i = 0; i < padded.length; i += 64) sha256Block_(h, wordsFromBytes_(padded, i), h);
  return h;
}

function wordsFromBytes_(bytes, offset) {
  const words = new Int32Array(16);
  for (let i = 0; i < 16; i++) {
    const j = offset + i * 4;
    words[i] = (bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3];
  }
  return words;
}

function wordsToBytes_(words) {
  const bytes = [];
  for (let i = 0; i < words.length; i++) {
    bytes.push((words[i] >>> 24) & 255, (words[i] >>> 16) & 255, (words[i] >>> 8) & 255, words[i] & 255);
  }
  return bytes;
}

function wordsToHex_(words) {
  let hex = '';
  for (let i = 0; i < words.length; i++) hex += ('0000000' + (words[i] >>> 0).toString(16)).slice(-8);
  return hex;
}

function hexToBytes_(hex) {
  const bytes = [];
  for (let i = 0; i + 1 < hex.length; i += 2) bytes.push(parseInt(hex.substr(i, 2), 16));
  return bytes;
}

function utf8Bytes_(text) {
  const binary = unescape(encodeURIComponent(String(text)));
  const bytes = [];
  for (let i = 0; i < binary.length; i++) bytes.push(binary.charCodeAt(i));
  return bytes;
}

// PBKDF2-HMAC-SHA-256 with a 32-byte result, as hex
function pbkdf2Hex_(password, saltHex, iterations) {
  let key = utf8Bytes_(password);
  if (key.length > 64) key = wordsToBytes_(sha256Finish_(SHA256_IV_, key, 0));
  const innerPad = [];
  const outerPad = [];
  for (let i = 0; i < 64; i++) {
    innerPad.push((key[i] || 0) ^ 0x36);
    outerPad.push((key[i] || 0) ^ 0x5c);
  }
  // HMAC's keyed first blocks are the same every round, so they are hashed once
  const innerState = new Int32Array(8);
  const outerState = new Int32Array(8);
  sha256Block_(SHA256_IV_, wordsFromBytes_(innerPad, 0), innerState);
  sha256Block_(SHA256_IV_, wordsFromBytes_(outerPad, 0), outerState);

  // A 32-byte message after a 64-byte keyed block always pads to this one block
  const block = new Int32Array(16);
  block[8] = 0x80000000 | 0;
  block[15] = (64 + 32) * 8;
  const u = new Int32Array(8);
  const result = new Int32Array(8);

  block.set(sha256Finish_(innerState, hexToBytes_(saltHex).concat([0, 0, 0, 1]), 64));
  sha256Block_(outerState, block, u);
  result.set(u);
  for (let n = 1; n < iterations; n++) {
    block.set(u);
    sha256Block_(innerState, block, block);
    sha256Block_(outerState, block, u);
    for (let i = 0; i < 8; i++) result[i] ^= u[i];
  }
  return wordsToHex_(result);
}

// Every employee row in the sheet, for the HR Portal (signed-in HR only).
// The whole sheet is read in one call: each Spreadsheet call is slow, so fewer calls is faster.
function listEmployees_(sheet) {
  const sheetName = sheet.getName();
  const data = sheet.getDataRange().getDisplayValues();
  const isBlank = function (cell) { return String(cell).trim() === ''; };

  // An empty sheet still returns its single blank cell A1
  if (!data.length || (data.length === 1 && data[0].every(isBlank))) {
    return { ok: true, headers: [], rows: [], sheetName: sheetName, headerRow: 0 };
  }

  // The header row is the one of the first 5 whose first cell is "Name" (else row 1), as in findHeaderRow_
  let headerRow = 1;
  for (let i = 0; i < Math.min(data.length, 5); i++) {
    if (String(data[i][0] || '').trim() === 'Name') {
      headerRow = i + 1;
      break;
    }
  }

  const colCount = Math.max(data[0].length, EXCEL_HEADERS.length);
  const fullWidth = function (row) {
    const out = row.slice();
    while (out.length < colCount) out.push('');
    return out;
  };

  const rows = [];
  for (let i = headerRow; i < data.length; i++) {
    if (data[i].every(isBlank)) continue;
    rows.push({ sheetRow: i + 1, values: fullWidth(data[i]) });
  }

  return {
    ok: true,
    headers: fullWidth(data[headerRow - 1]),
    rows: rows,
    sheetName: sheetName,
    headerRow: headerRow
  };
}

// Opening the URL in a browser returns no employee data
function doGet() {
  return jsonResponse_({ ok: true, service: 'Employee Information Portal' });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Invalid request.' });
  }
  const action = body.action || 'create';

  if (action === 'signIn' || action === 'signOut') {
    try {
      if (action === 'signOut') {
        signOut_(body.token);
        return jsonResponse_({ ok: true });
      }
      return jsonResponse_(signIn_(body.password));
    } catch (err) {
      return jsonResponse_({ ok: false, error: err.message });
    }
  }

  if (action !== 'create' && HR_ACTIONS.indexOf(action) === -1) {
    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  }

  // Check the session before taking the lock, so bad requests can't hold up submissions
  if (HR_ACTIONS.indexOf(action) !== -1) {
    const denied = checkSession_(body.token);
    if (denied) return jsonResponse_(denied);
  }

  if (action === 'changePassword') {
    try {
      return jsonResponse_(changePassword_(body.token, body.currentPassword, body.newPassword));
    } catch (err) {
      return jsonResponse_({ ok: false, error: err.message });
    }
  }

  if (action === 'list') {
    try {
      return jsonResponse_(listEmployees_(getSheet_()));
    } catch (err) {
      return jsonResponse_({ ok: false, error: err.message });
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    // Always keep all 68 columns (58 Excel columns + Bank & HR), so bank details and HR-only
    // fields are never dropped, whatever an older copy of the website sends
    const includeExtended = true;
    const sheet = getSheet_();

    if (action === 'initHeaders') {
      const info = ensureHeaders_(sheet, includeExtended);
      return jsonResponse_({
        ok: true,
        columns: info.colCount,
        headerRow: info.headerRow,
        sheetName: sheet.getName()
      });
    }

    const info = ensureHeaders_(sheet, includeExtended);
    const colCount = info.colCount;
    const headerRow = info.headerRow;

    if (action === 'create') {
      const row = normalizeRowValues_(body.values, colCount);
      const insertedRow = Math.max(sheet.getLastRow(), headerRow) + 1;
      const range = sheet.getRange(insertedRow, 1, 1, colCount);
      range.setNumberFormat('@');
      range.setValues([row]);
      return jsonResponse_({ ok: true, sheetRow: insertedRow });
    }

    if (action === 'update') {
      const targetRow = Number(body.sheetRow);
      if (!targetRow || targetRow <= headerRow || targetRow > sheet.getLastRow()) {
        return jsonResponse_({ ok: false, error: 'Invalid sheetRow for update.' });
      }
      const row = normalizeRowValues_(body.values, colCount);
      const range = sheet.getRange(targetRow, 1, 1, colCount);
      range.setNumberFormat('@');
      range.setValues([row]);
      return jsonResponse_({ ok: true, sheetRow: targetRow });
    }

    if (action === 'delete') {
      const targetRow = Number(body.sheetRow);
      if (!targetRow || targetRow <= headerRow || targetRow > sheet.getLastRow()) {
        return jsonResponse_({ ok: false, error: 'Invalid sheetRow for delete.' });
      }
      sheet.deleteRow(targetRow);
      return jsonResponse_({ ok: true });
    }

    if (action === 'importBatch') {
      const batch = Array.isArray(body.rows) ? body.rows : [];
      if (!batch.length) {
        return jsonResponse_({ ok: true, inserted: 0 });
      }
      const formatted = batch.map(function (r) {
        return normalizeRowValues_(r, colCount);
      });
      const startRow = Math.max(sheet.getLastRow(), headerRow) + 1;
      const range = sheet.getRange(startRow, 1, formatted.length, colCount);
      range.setNumberFormat('@');
      range.setValues(formatted);
      return jsonResponse_({ ok: true, inserted: formatted.length });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
