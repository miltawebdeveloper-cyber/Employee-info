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

async function postToScript(scriptUrl, payload, { keepalive = false } = {}) {
  // Using text/plain avoids CORS preflight OPTIONS requests on Google Apps Script Web Apps
  let res;
  try {
    res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      keepalive,
    });
  } catch {
    throw new Error('Could not reach Google Sheets. Check your internet connection and try again.');
  }
  if (!res.ok) {
    throw new Error(`Google Sheet request failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    // An Apps Script from before HR sign-in doesn't know these actions
    const outdated = /Unknown action: (list|signIn|changePassword)/.test(data.error || '');
    const error = new Error(
      outdated
        ? 'Your Google Apps Script is out of date. Paste the latest google-apps-script/Code.gs into Apps Script and redeploy it.'
        : data.error || 'Google Apps Script returned an error'
    );
    error.code = data.code; // e.g. WRONG_PASSWORD, SESSION_EXPIRED, SIGN_IN_PAUSED, PASSWORD_NOT_SET
    throw error;
  }
  return data;
}

/** Errors that mean HR is no longer signed in to the Apps Script and must sign in again. */
export function isSessionError(err) {
  return err?.code === 'SESSION_EXPIRED' || err?.code === 'PASSWORD_NOT_SET';
}

/**
 * HR signs in with the password and gets a session token back, together with the employee
 * list, so signing in takes one request. The Apps Script keeps only a hash of the password;
 * the website keeps only the token, never the password.
 * Resolves to { token, records, sheetName, columnCount }.
 */
export async function signInToSheet(scriptUrl, password, includeExtended = false) {
  const data = await postToScript(scriptUrl, { action: 'signIn', password });
  // An Apps Script from just before this change returns only the token
  const list = Array.isArray(data.rows)
    ? toEmployeeList(data, includeExtended)
    : await fetchSheetEmployees(scriptUrl, includeExtended, data.token);
  return { token: data.token, ...list };
}

/** keepalive lets the request finish even if HR closes the tab right after signing out */
export async function signOutOfSheet(scriptUrl, token) {
  return postToScript(scriptUrl, { action: 'signOut', token }, { keepalive: true });
}

/** Returns a new session token; every other session (on any device) is signed out. */
export async function changeSheetPassword(scriptUrl, token, currentPassword, newPassword) {
  const data = await postToScript(scriptUrl, {
    action: 'changePassword',
    token,
    currentPassword,
    newPassword,
  });
  return data.token;
}

/**
 * Reading, updating, deleting, importing and header setup need HR's session token.
 * Adding a new employee (createSheetEmployee) does not.
 */
export async function fetchSheetEmployees(scriptUrl, includeExtended = false, token = '') {
  const data = await postToScript(scriptUrl, { action: 'list', token });
  return toEmployeeList(data, includeExtended);
}

function toEmployeeList(data, includeExtended) {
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

export async function initSheetHeaders(scriptUrl, includeExtended = false, token = '') {
  return postToScript(scriptUrl, {
    action: 'initHeaders',
    includeExtended,
    token,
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

export async function updateSheetEmployee(scriptUrl, record, includeExtended = false, token = '') {
  const values = recordToRow(record, includeExtended);
  return postToScript(scriptUrl, {
    action: 'update',
    sheetRow: record._sheetRow,
    includeExtended,
    values,
    token,
  });
}

export async function deleteSheetEmployee(scriptUrl, sheetRow, token = '') {
  return postToScript(scriptUrl, {
    action: 'delete',
    sheetRow,
    token,
  });
}

export async function importBatchToSheet(scriptUrl, records, includeExtended = false, token = '') {
  const rows = records.map((r) => recordToRow(r, includeExtended));
  return postToScript(scriptUrl, {
    action: 'importBatch',
    includeExtended,
    rows,
    token,
  });
}
