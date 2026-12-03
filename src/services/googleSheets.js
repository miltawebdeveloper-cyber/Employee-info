import { recordToRow, rowToRecord } from '../data/employeeSchema';

const STORAGE_KEYS = {
  RECORDS: 'employee_info_records_v1',
  SCRIPT_URL: 'employee_info_gs_url_v1',
};

export function getSavedScriptUrl() {
  return (
    localStorage.getItem(STORAGE_KEYS.SCRIPT_URL) ||
    import.meta.env.VITE_GOOGLE_SCRIPT_URL ||
    ''
  ).trim();
}

export function saveScriptUrl(url) {
  const clean = (url || '').trim();
  if (clean) {
    localStorage.setItem(STORAGE_KEYS.SCRIPT_URL, clean);
  } else {
    localStorage.removeItem(STORAGE_KEYS.SCRIPT_URL);
  }
}

export function loadLocalRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECORDS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalRecords(records) {
  try {
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

async function postToScript(scriptUrl, payload) {
  // Using text/plain avoids CORS preflight OPTIONS requests on Google Apps Script Web Apps
  let res;
  try {
    res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach Google Sheets. Check your internet connection and try again.');
  }
  if (!res.ok) {
    throw new Error(`Google Sheet request failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    // An Apps Script from before HR passcode checks doesn't know the "list" action
    const outdated = /Unknown action: list/.test(data.error || '');
    const error = new Error(
      outdated
        ? 'Your Google Apps Script is out of date. Paste the latest google-apps-script/Code.gs into Apps Script and redeploy it.'
        : data.error || 'Google Apps Script returned an error'
    );
    error.code = data.code; // e.g. UNAUTHORIZED, PASSCODE_NOT_SET
    throw error;
  }
  return data;
}

/**
 * Reading, updating, deleting, importing and header setup need the HR passcode,
 * which the Apps Script checks against its HR_PASSCODE script property.
 * Adding a new employee (createSheetEmployee) does not.
 */
export async function fetchSheetEmployees(scriptUrl, includeExtended = false, passcode = '') {
  const data = await postToScript(scriptUrl, { action: 'list', passcode });

  const hasExtendedHeaders = Array.isArray(data.headers) && data.headers.length > 58;
  const effectiveExtended = includeExtended || hasExtendedHeaders;

  const records = (data.rows || []).map((rowObj, idx) =>
    rowToRecord(rowObj.values, effectiveExtended, {
      _id: `gs_row_${rowObj.sheetRow}`,
      _sheetRow: rowObj.sheetRow,
      _idx: idx,
    })
  );

  return {
    records,
    sheetName: data.sheetName || 'Sheet1',
    columnCount: Array.isArray(data.headers) ? data.headers.length : 0,
  };
}

export async function initSheetHeaders(scriptUrl, includeExtended = false, passcode = '') {
  return postToScript(scriptUrl, {
    action: 'initHeaders',
    includeExtended,
    passcode,
  });
}

export async function createSheetEmployee(scriptUrl, record, includeExtended = false) {
  const values = recordToRow(record, includeExtended);
  return postToScript(scriptUrl, {
    action: 'create',
    includeExtended,
    values,
  });
}

export async function updateSheetEmployee(scriptUrl, record, includeExtended = false, passcode = '') {
  const values = recordToRow(record, includeExtended);
  return postToScript(scriptUrl, {
    action: 'update',
    sheetRow: record._sheetRow,
    includeExtended,
    values,
    passcode,
  });
}

export async function deleteSheetEmployee(scriptUrl, sheetRow, passcode = '') {
  return postToScript(scriptUrl, {
    action: 'delete',
    sheetRow,
    passcode,
  });
}

export async function importBatchToSheet(scriptUrl, records, includeExtended = false, passcode = '') {
  const rows = records.map((r) => recordToRow(r, includeExtended));
  return postToScript(scriptUrl, {
    action: 'importBatch',
    includeExtended,
    rows,
    passcode,
  });
}
