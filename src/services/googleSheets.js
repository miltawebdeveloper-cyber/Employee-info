import { recordToRow, rowToRecord } from '../data/employeeSchema';

const STORAGE_KEYS = {
  RECORDS: 'employee_info_records_v1',
  SCRIPT_URL: 'employee_info_gs_url_v1',
  INCLUDE_EXTENDED: 'employee_info_extended_cols_v1',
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

export function getSavedIncludeExtended() {
  return localStorage.getItem(STORAGE_KEYS.INCLUDE_EXTENDED) === 'true';
}

export function saveIncludeExtended(val) {
  localStorage.setItem(STORAGE_KEYS.INCLUDE_EXTENDED, String(Boolean(val)));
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
  const res = await fetch(scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Google Sheet request failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Google Apps Script returned an error');
  }
  return data;
}

export async function fetchSheetEmployees(scriptUrl, includeExtended = false) {
  const res = await fetch(scriptUrl, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Failed to fetch from Google Sheet (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Could not read Google Sheet');
  }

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

export async function initSheetHeaders(scriptUrl, includeExtended = false) {
  return postToScript(scriptUrl, {
    action: 'initHeaders',
    includeExtended,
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

export async function updateSheetEmployee(scriptUrl, record, includeExtended = false) {
  const values = recordToRow(record, includeExtended);
  return postToScript(scriptUrl, {
    action: 'update',
    sheetRow: record._sheetRow,
    includeExtended,
    values,
  });
}

export async function deleteSheetEmployee(scriptUrl, sheetRow) {
  return postToScript(scriptUrl, {
    action: 'delete',
    sheetRow,
  });
}

export async function importBatchToSheet(scriptUrl, records, includeExtended = false) {
  const rows = records.map((r) => recordToRow(r, includeExtended));
  return postToScript(scriptUrl, {
    action: 'importBatch',
    includeExtended,
    rows,
  });
}
