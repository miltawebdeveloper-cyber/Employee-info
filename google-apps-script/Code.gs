/**
 * Google Apps Script Web App for Employee Information Portal
 *
 * Setup steps:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Delete any existing code in Code.gs and paste this entire script.
 * 3. Save (Ctrl+S), then click Deploy -> New deployment.
 * 4. Type: Web app | Execute as: Me | Who has access: Anyone.
 * 5. Authorize when prompted and copy the Web App URL into the React app.
 */

const SHEET_NAME = ''; // Leave empty to use the first sheet, or specify e.g. 'Employees'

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

  // If extended columns are requested and sheet currently only has 58 columns, append extended headers
  if (includeExtended && lastCol < targetHeaders.length) {
    const firstHeader = String(sheet.getRange(headerRow, 1).getValue() || '').trim();
    if (firstHeader === 'Name') {
      const extraHeaders = EXTENDED_HEADERS;
      sheet
        .getRange(headerRow, EXCEL_HEADERS.length + 1, 1, extraHeaders.length)
        .setValues([extraHeaders]);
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

function doGet(e) {
  try {
    const sheet = getSheet_();
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    const headerRow = findHeaderRow_(sheet);

    if (lastRow === 0 || lastCol === 0 || headerRow === 0) {
      return jsonResponse_({
        ok: true,
        headers: [],
        rows: [],
        sheetName: sheet.getName(),
        headerRow: 0
      });
    }

    const colCount = Math.max(lastCol, EXCEL_HEADERS.length);
    const headers = sheet.getRange(headerRow, 1, 1, colCount).getDisplayValues()[0];

    if (lastRow <= headerRow) {
      return jsonResponse_({
        ok: true,
        headers: headers,
        rows: [],
        sheetName: sheet.getName(),
        headerRow: headerRow
      });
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

    return jsonResponse_({
      ok: true,
      headers: headers,
      rows: rows,
      sheetName: sheet.getName(),
      headerRow: headerRow
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action || 'create';
    const includeExtended = Boolean(body.includeExtended);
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
