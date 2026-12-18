import { getColumns, recordToRow, rowToRecord } from '../data/employeeSchema';

// The Excel library is large, so it's only downloaded when HR imports or exports a file
const loadXlsx = () => import('xlsx');

function csvEscape(value) {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportToCsv(records, includeExtended = false) {
  const cols = getColumns(includeExtended);
  const headerLine = cols.map((c) => csvEscape(c.header)).join(',');
  const dataLines = records.map((rec) =>
    recordToRow(rec, includeExtended).map(csvEscape).join(',')
  );

  const csvContent = [headerLine, ...dataLines].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, 'employees.csv');
}

export async function exportToExcel(records, includeExtended = false) {
  const XLSX = await loadXlsx();
  const cols = getColumns(includeExtended);
  const headers = cols.map((c) => c.header);
  const rows = records.map((rec) => recordToRow(rec, includeExtended));
  const sheetData = [headers, ...rows];

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  // Set readable column widths
  worksheet['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 18) }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Employees');
  XLSX.writeFile(workbook, 'employees.xlsx');
}

export async function parseSpreadsheetFile(file) {
  const [XLSX, buffer] = await Promise.all([loadXlsx(), file.arrayBuffer()]);
  // Excel dates are read as day numbers (not JS Dates, which land a day early in India) and
  // CSV text is kept exactly as written, so "+91…" and leading zeros survive
  const workbook = XLSX.read(buffer, { type: 'array', raw: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file has no sheets.');
  }

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], {
    header: 1,
    raw: true,
    defval: '',
  });

  if (rows.length <= 1) {
    return [];
  }

  const headerRow = rows[0] || [];
  const includeExtended = headerRow.length > 58;
  const imported = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const record = rowToRecord(row, includeExtended, {
      _id: `emp_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
    });
    if (!record.name) continue;
    imported.push(record);
  }

  return imported;
}

/**
 * The blank, formatted import sheet (public/employee-import-template.xlsx, built by
 * `npm run template` from the same column list the import reads).
 */
export function downloadImportTemplate() {
  const link = document.createElement('a');
  link.href = `${import.meta.env.BASE_URL}employee-import-template.xlsx`;
  link.download = 'Employee-Import-Template.xlsx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
