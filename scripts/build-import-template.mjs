/**
 * Builds public/employee-import-template.xlsx, the blank sheet HR downloads from the portal
 * and fills in to bulk-import employees.
 *
 * The columns come straight from src/data/employeeSchema.js, in the exact order the import
 * reads them (by position), so run `npm run template` again whenever that schema changes.
 *
 * The file is written as raw spreadsheet XML (no extra dependencies) so it can carry what the
 * xlsx library can't write: coloured headings, a frozen header row, drop-down lists, date
 * checks, help text on every column and text-formatted columns that keep leading zeros.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCEL_COLUMNS, EXTENDED_COLUMNS, FORM_SECTIONS } from '../src/data/employeeSchema.js';

const OUT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../public/employee-import-template.xlsx');
const LAST_ROW = 2000; // drop-downs, date checks and help text cover rows 2 to this

// ---------------------------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------------------------

const SECTION_FILLS = {
  personal: 'FFDBEAFE',
  emergency: 'FFFEE2E2',
  address: 'FFFEF3C7',
  family: 'FFDCFCE7',
  identity: 'FFE0E7FF',
  education: 'FFCFFAFE',
  employment: 'FFF3E8FF',
  declaration: 'FFFCE7F3',
  bank: 'FFD1FAE5',
  hr: 'FFE5E7EB',
};

// What to type in each column, and a made-up example for the Instructions sheet
const DATE_HINT = 'Date as YYYY-MM-DD.';
const PHONE_HINT = '10-digit mobile number, with or without +91.';
const GUIDE = {
  name: ['Full legal name.', 'Priya Sharma'],
  dob: [DATE_HINT, '1996-04-12'],
  email: ['Personal email address.', 'priya.sharma@example.com'],
  ph1: [PHONE_HINT, '+91 98765 43210'],
  ph2: ['Alternate number. ' + PHONE_HINT, '+91 91234 56789'],
  ecNo: [PHONE_HINT, '+91 99887 76655'],
  ecName: ['Contact person and their relation.', 'Ramesh Sharma (Father)'],
  presAddr: ['Door no, street, area, city, state - pincode.', '12, Gandhi Street, T. Nagar, Chennai, Tamil Nadu - 600017'],
  permAddr: ['Door no, street, area, city, state - pincode.', '12, Gandhi Street, T. Nagar, Chennai, Tamil Nadu - 600017'],
  father: ["Father's full name.", 'Ramesh Sharma'],
  mother: ["Mother's full name.", 'Lakshmi Sharma'],
  spouse: ['Leave blank if not married.', ''],
  kids: ['A number, e.g. 0, 1 or 2. Leave blank if not applicable.', '0'],
  aadhaar: ['12-digit Aadhaar number. Spaces are fine.', 'XXXX XXXX XXXX'],
  pan: ['10 characters: 5 letters, 4 digits, 1 letter.', 'ABCDE1234F'],
  dl: ['Driving licence number. Leave blank if none.', ''],
  voter: ['Voter ID number. Leave blank if none.', ''],
  passport: ['Passport number. Leave blank if none.', ''],
  esic: ['ESIC number. Leave blank if none.', ''],
  pf: ['PF / UAN number. Leave blank if none.', ''],
  s10: ['Name of the school.', 'Govt. Higher Secondary School'],
  p10: ['Percentage or CGPA.', '86'],
  y10: ['4-digit year.', '2012'],
  s12: ['Name of the school (or Diploma institute).', 'Govt. Higher Secondary School'],
  p12: ['Percentage or CGPA.', '82'],
  y12: ['4-digit year.', '2014'],
  ugDeg: ['Degree name.', 'B.Com'],
  ugMajor: ['Major / specialisation.', 'Accounting & Finance'],
  ugCol: ['Name of the college.', 'ABC College of Arts & Science'],
  ugPct: ['Percentage or CGPA.', '78'],
  ugYear: ['4-digit year.', '2017'],
  pgDeg: ['Leave the PG columns blank if there is no PG degree.', 'MBA'],
  pgMajor: ['Major / specialisation.', 'Finance'],
  pgCol: ['Name of the college.', 'XYZ School of Management'],
  pgPct: ['Percentage or CGPA.', '74'],
  pgYear: ['4-digit year.', '2019'],
  consent: ['Yes or No. "Yes" shows as Agreed in the portal.', 'Yes'],
  acctName: ['Name exactly as on the bank account.', 'Priya Sharma'],
  bank: ['Bank name and branch.', 'State Bank of India, T. Nagar'],
  acctNo: ['Bank account number. Kept as text, so leading zeros stay.', '012345678901'],
  ifsc: ['11 characters; the 5th is zero.', 'SBIN0001234'],
  hrId: ['Company employee ID.', 'EMP0001'],
  hrTitle: ['Job title / designation.', 'Accounts Executive'],
  hrDept: ['Department.', 'Finance'],
  hrStart: [DATE_HINT, '2024-01-15'],
  hrMgr: ['Name of the reporting manager.', 'Anand Kumar'],
};
const EMPLOYER_GUIDE = (n) => ({
  [`c${n}Co`]: [
    n === 1
      ? 'Most recent previous employer. Leave all Employer columns blank for freshers.'
      : `Employer ${n}. Leave blank if none.`,
    n === 1 ? 'XYZ Solutions Pvt Ltd' : '',
  ],
  [`c${n}Des`]: ['Designation held there.', n === 1 ? 'Accounts Assistant' : ''],
  [`c${n}From`]: [DATE_HINT, n === 1 ? '2017-07-01' : ''],
  [`c${n}To`]: [DATE_HINT, n === 1 ? '2021-03-31' : ''],
  [`c${n}Sal`]: ['Annual salary in rupees, numbers only.', n === 1 ? '360000' : ''],
  [`c${n}Why`]: ['Reason for leaving.', n === 1 ? 'Career growth' : ''],
});
Object.assign(GUIDE, EMPLOYER_GUIDE(1), EMPLOYER_GUIDE(2), EMPLOYER_GUIDE(3));

const fieldInfo = new Map();
for (const section of FORM_SECTIONS) {
  const fields = section.fields || section.groups.flatMap((g) => g.fields);
  for (const field of fields) fieldInfo.set(field.key, { field, section });
}

const columns = [...EXCEL_COLUMNS, ...EXTENDED_COLUMNS].map((col, i) => {
  const info = fieldInfo.get(col.key);
  if (!info) throw new Error(`Column "${col.key}" has no matching form field`);
  const { field, section } = info;
  const options = field.type === 'select' ? field.options : null;
  const [hint, example] = GUIDE[col.key] || ['', ''];
  return {
    ...col,
    letter: columnLetter(i + 1),
    section,
    required: Boolean(field.required),
    isDate: field.type === 'date',
    options,
    hint: options ? `Pick from the list: ${options.join(', ')}.${hint ? ` ${hint}` : ''}` : hint,
    example: example || (options ? options[0] : ''),
  };
});

function columnLetter(n) {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// ---------------------------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------------------------

const sectionIds = Object.keys(SECTION_FILLS);
const FILL_BASE = 2; // fills 0 and 1 are reserved by Excel
const INSTR_HEAD_FILL = FILL_BASE + sectionIds.length;

const XF = {
  text: 1,
  date: 2,
  title: 3,
  note: 4,
  tableHead: 5,
  cell: 6,
  cellRequired: 7,
  cellMuted: 8,
  // then two heading styles (optional / required) per section
  heading: (sectionId, required) => 9 + sectionIds.indexOf(sectionId) * 2 + (required ? 1 : 0),
};

const font = (extra, size = 11, color = 'FF111827') =>
  `<font>${extra}<sz val="${size}"/><color rgb="${color}"/><name val="Calibri"/><family val="2"/></font>`;
const solidFill = (rgb) =>
  `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
const thinBorder =
  '<border>' +
  ['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="FFCBD5E1"/></${s}>`).join('') +
  '<diagonal/></border>';
const wrapTop = '<alignment vertical="top" wrapText="1"/>';

const cellXfs = [
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>`,
  `<xf numFmtId="49" fontId="1" fillId="${INSTR_HEAD_FILL}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${wrapTop}</xf>`,
  `<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${wrapTop}</xf>`,
  `<xf numFmtId="49" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">${wrapTop}</xf>`,
  `<xf numFmtId="49" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">${wrapTop}</xf>`,
];
sectionIds.forEach((id, i) => {
  for (const required of [false, true]) {
    cellXfs.push(
      `<xf numFmtId="49" fontId="${required ? 3 : 1}" fillId="${FILL_BASE + i}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>`
    );
  }
});

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="5">${font('')}${font('<b/>')}${font('<b/>', 14)}${font('<b/>', 11, 'FFB91C1C')}${font('', 11, 'FF6B7280')}</fonts>
<fills count="${INSTR_HEAD_FILL + 1}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${sectionIds
  .map((id) => solidFill(SECTION_FILLS[id]))
  .join('')}${solidFill('FFE2E8F0')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${thinBorder}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${cellXfs.length}">${cellXfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---------------------------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------------------------

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textCell = (ref, value, style) =>
  `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

function employeesSheet() {
  const last = columns[columns.length - 1].letter;
  const cols = columns
    .map((c, i) => {
      const width = /Address/.test(c.header) ? 42 : Math.min(Math.max(c.header.length + 4, 15), 30);
      // The column's own format applies to everything typed below the heading
      return `<col min="${i + 1}" max="${i + 1}" width="${width}" style="${c.isDate ? XF.date : XF.text}" customWidth="1"/>`;
    })
    .join('');
  const headings = columns
    .map((c) => textCell(`${c.letter}1`, c.header, XF.heading(c.section.id, c.required)))
    .join('');

  const validations = columns.map((c) => {
    const sqref = `${c.letter}2:${c.letter}${LAST_ROW}`;
    const prompt = `promptTitle="${esc(clip(c.header, 32))}" prompt="${esc(
      clip(`${c.required ? 'Required.' : 'Optional.'} ${c.hint}`, 255)
    )}"`;
    if (c.options) {
      return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Pick from the list" error="${esc(
        `Choose one of: ${c.options.join(', ')}`
      )}" ${prompt} sqref="${sqref}"><formula1>"${esc(c.options.join(','))}"</formula1></dataValidation>`;
    }
    if (c.isDate) {
      return `<dataValidation type="date" operator="between" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Date needed" error="Type the date as YYYY-MM-DD, for example 1996-04-12." ${prompt} sqref="${sqref}"><formula1>1</formula1><formula2>73050</formula2></dataValidation>`;
    }
    return `<dataValidation allowBlank="1" showInputMessage="1" ${prompt} sqref="${sqref}"/>`;
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${last}1"/>
<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="A2" sqref="A2"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData><row r="1" ht="48" customHeight="1">${headings}</row></sheetData>
<dataValidations count="${validations.length}">${validations.join('')}</dataValidations>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
<ignoredErrors><ignoredError sqref="A2:${last}${LAST_ROW}" numberStoredAsText="1"/></ignoredErrors>
</worksheet>`;
}

const NOTES = [
  'Fill in one employee per row on the "Employees" sheet, starting from row 2. Row 1 holds the column headings.',
  'Do not rename, move, insert or delete columns. The portal reads the columns by position, so a moved column puts data in the wrong field.',
  'Only the first sheet ("Employees") is imported. This Instructions sheet is ignored.',
  'Red headings are required. Every row needs a Name; rows without one are skipped.',
  'Each row is added as a new employee, so leave out employees who are already in the portal.',
  'Type dates as YYYY-MM-DD, for example 1996-04-12. Columns with a drop-down list only take the listed values.',
  'Click any cell on the Employees sheet to see a short note on what to enter there.',
  'Missing or invalid details don\'t stop the import. The portal flags those employees under the "Incomplete" filter so HR can finish them later.',
  'Save the file as .xlsx, then in the HR Portal choose Import → Upload Excel / CSV file.',
];

function instructionsSheet() {
  const rows = [];
  rows.push(`<row r="1" ht="22" customHeight="1">${textCell('A1', 'Employee Import Template: how to fill it in', XF.title)}</row>`);
  NOTES.forEach((note, i) => {
    const r = i + 3;
    rows.push(`<row r="${r}">${textCell(`A${r}`, `${i + 1}.`, XF.note)}${textCell(`B${r}`, note, XF.note)}</row>`);
  });

  const head = NOTES.length + 4;
  const headers = ['Column', 'Heading on the Employees sheet', 'Section', 'Required?', 'What to enter', 'Example'];
  rows.push(
    `<row r="${head}">${headers.map((h, i) => textCell(`${columnLetter(i + 1)}${head}`, h, XF.tableHead)).join('')}</row>`
  );
  columns.forEach((c, i) => {
    const r = head + 1 + i;
    rows.push(
      `<row r="${r}">` +
        textCell(`A${r}`, c.letter, XF.cell) +
        textCell(`B${r}`, c.header, XF.cell) +
        textCell(`C${r}`, c.section.title, XF.cell) +
        textCell(`D${r}`, c.required ? 'Required' : 'Optional', c.required ? XF.cellRequired : XF.cellMuted) +
        textCell(`E${r}`, c.hint, XF.cell) +
        textCell(`F${r}`, c.example, XF.cell) +
        '</row>'
    );
  });
  const lastRow = head + columns.length;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:F${lastRow}"/>
<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${head}" topLeftCell="A${head + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${head + 1}" sqref="A${head + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols><col min="1" max="1" width="9" customWidth="1"/><col min="2" max="2" width="44" customWidth="1"/><col min="3" max="3" width="30" customWidth="1"/><col min="4" max="4" width="11" customWidth="1"/><col min="5" max="5" width="58" customWidth="1"/><col min="6" max="6" width="40" customWidth="1"/></cols>
<sheetData>${rows.join('')}</sheetData>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
</worksheet>`;
}

// ---------------------------------------------------------------------------------------------
// Package
// ---------------------------------------------------------------------------------------------

const MAIN_NS = 'http://schemas.openxmlformats.org/officeDocument/2006';
const PKG_NS = 'http://schemas.openxmlformats.org/package/2006';
const parts = {
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${PKG_NS}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG_NS}/relationships"><Relationship Id="rId1" Type="${MAIN_NS}/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${MAIN_NS}/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Employees" sheetId="1" r:id="rId1"/><sheet name="Instructions" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG_NS}/relationships"><Relationship Id="rId1" Type="${MAIN_NS}/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${MAIN_NS}/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${MAIN_NS}/relationships/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': stylesXml,
  'xl/worksheets/sheet1.xml': employeesSheet(),
  'xl/worksheets/sheet2.xml': instructionsSheet(),
};

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  // Fixed timestamp (2025-01-01 00:00) keeps the file identical between builds
  const dosTime = 0;
  const dosDate = ((2025 - 1980) << 9) | (1 << 5) | 1;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);

    offset += local.length + nameBuf.length + packed.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

mkdirSync(dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, zip(parts));
console.log(`Wrote ${OUT_FILE} (${columns.length} columns)`);
