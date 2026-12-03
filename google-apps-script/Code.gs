/**
 * Google Apps Script Web App for Employee Information Portal
 *
 * Setup steps:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Delete any existing code in Code.gs and paste this entire script.
 * 3. Project Settings (gear icon) -> Script properties -> Add script property:
 *      Property: HR_PASSCODE   Value: <your HR passcode>
 *    This is the passcode HR types to open the HR Portal. It is stored only here,
 *    never in this code or in the website.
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
 * - Reading, updating, deleting, importing and header setup all require the HR passcode.
 */

const SHEET_NAME = ''; // Leave empty to use the first sheet, or specify e.g. 'Employees'

// Actions that only HR may perform (everything except adding a new submission)
const HR_ACTIONS = ['list', 'update', 'delete', 'importBatch', 'initHeaders'];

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

// Returns an error response if the request is not allowed to run this HR action, else null
function checkHrAccess_(passcode) {
  const expected = PropertiesService.getScriptProperties().getProperty('HR_PASSCODE');
  if (!expected) {
    return {
      ok: false,
      code: 'PASSCODE_NOT_SET',
      error:
        'The HR passcode is not set up yet. In Apps Script open Project Settings -> Script properties and add HR_PASSCODE.'
    };
  }
  if (String(passcode || '') !== expected) {
    Utilities.sleep(1500); // slow down guessing
    return { ok: false, code: 'UNAUTHORIZED', error: 'Incorrect HR passcode.' };
  }
  return null;
}

// Every employee row in the sheet, for the HR Portal (HR passcode required)
function listEmployees_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  const headerRow = findHeaderRow_(sheet);

  if (lastRow === 0 || lastCol === 0 || headerRow === 0) {
    return { ok: true, headers: [], rows: [], sheetName: sheet.getName(), headerRow: 0 };
  }

  const colCount = Math.max(lastCol, EXCEL_HEADERS.length);
  const headers = sheet.getRange(headerRow, 1, 1, colCount).getDisplayValues()[0];

  if (lastRow <= headerRow) {
    return { ok: true, headers: headers, rows: [], sheetName: sheet.getName(), headerRow: headerRow };
  }

  const dataStartRow = headerRow + 1;
  const data = sheet.getRange(dataStartRow, 1, lastRow - headerRow, colCount).getDisplayValues();

  const rows = [];
  for (let i = 0; i < data.length; i++) {
    const rowValues = data[i];
    const hasAnyValue = rowValues.some(function (cell) { return String(cell).trim() !== ''; });
    if (!hasAnyValue) continue;
    rows.push({
      sheetRow: dataStartRow + i,
      values: rowValues
    });
  }

  return {
    ok: true,
    headers: headers,
    rows: rows,
    sheetName: sheet.getName(),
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

  if (action !== 'create' && HR_ACTIONS.indexOf(action) === -1) {
    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  }

  // Check the passcode before taking the lock, so failed attempts can't hold up submissions
  if (HR_ACTIONS.indexOf(action) !== -1) {
    const denied = checkHrAccess_(body.passcode);
    if (denied) return jsonResponse_(denied);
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
