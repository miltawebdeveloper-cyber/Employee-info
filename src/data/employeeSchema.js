export const DECLARATION_TEXT =
  'I hereby declare that the information provided above is true and correct to the best of my knowledge. I understand that any false information may lead to disciplinary action, including termination of employment. I agree to inform HR promptly of any changes to these details.';

/**
 * Exact 58 Excel / CSV columns from the user's specification, in exact positional order.
 * Note: Some header strings repeat across sections (e.g., "Year of Passing", "Designation"),
 * so mapping between rows and record objects must always be positional (by column index).
 */
export const EXCEL_COLUMNS = [
  { key: 'name', header: 'Name' },
  { key: 'dob', header: 'Date of Birth' },
  { key: 'gender', header: 'Gender' },
  { key: 'blood', header: 'Blood Group' },
  { key: 'marital', header: 'Marital Status' },
  { key: 'email', header: 'Email ID' },
  { key: 'ph1', header: 'Phone number- 1' },
  { key: 'ph2', header: 'Phone number- 2' },
  { key: 'ecNo', header: 'Emergency Contact Number' },
  { key: 'ecName', header: 'Emergency Contact Name & Relation' },
  { key: 'presAddr', header: 'Present Address With Pincode' },
  { key: 'permAddr', header: 'Permanent Address With Pincode' },
  { key: 'father', header: 'Father Name' },
  { key: 'mother', header: 'Mother Name' },
  { key: 'spouse', header: 'Spouse Name (If applicable)' },
  { key: 'kids', header: 'No of Children (If applicable)' },
  { key: 'aadhaar', header: 'Aadhaar Number' },
  { key: 'pan', header: 'Pan Number' },
  { key: 'dl', header: 'Driving License' },
  { key: 'voter', header: 'Voter ID' },
  { key: 'passport', header: 'Passport' },
  { key: 'esic', header: 'ESIC Number' },
  { key: 'pf', header: 'PF/ UAN Number' },
  { key: 's10', header: '10th School Name' },
  { key: 'p10', header: '10th Percentage' },
  { key: 'y10', header: 'Year of Passing' },
  { key: 's12', header: '12th School Name' },
  { key: 'p12', header: '12th Percentage' },
  { key: 'y12', header: 'Year of Passing' },
  { key: 'ugDeg', header: 'UG Degree' },
  { key: 'ugMajor', header: 'Major' },
  { key: 'ugCol', header: 'Name of the College' },
  { key: 'ugPct', header: 'Percentage' },
  { key: 'ugYear', header: 'Year of Passing' },
  { key: 'pgDeg', header: 'PG Degree' },
  { key: 'pgMajor', header: 'Major' },
  { key: 'pgCol', header: 'Name of the College' },
  { key: 'pgPct', header: 'Percentage' },
  { key: 'pgYear', header: 'Year of Passing' },
  { key: 'c1Co', header: '1. Name of the Company' },
  { key: 'c1Des', header: 'Designation' },
  { key: 'c1From', header: 'From' },
  { key: 'c1To', header: 'To' },
  { key: 'c1Sal', header: 'Annual Salary' },
  { key: 'c1Why', header: 'Reason for Resigning' },
  { key: 'c2Co', header: '2. Name of the Company' },
  { key: 'c2Des', header: 'Designation' },
  { key: 'c2From', header: 'From' },
  { key: 'c2To', header: 'To' },
  { key: 'c2Sal', header: 'Annual Salary' },
  { key: 'c2Why', header: 'Reason for Resigning' },
  { key: 'c3Co', header: '3. Name of the Company' },
  { key: 'c3Des', header: 'Designation' },
  { key: 'c3From', header: 'From' },
  { key: 'c3To', header: 'To' },
  { key: 'c3Sal', header: 'Annual Salary' },
  { key: 'c3Why', header: 'Reason for Resigning' },
  { key: 'consent', header: 'Do you agree to the above declaration & consent?' },
];

/**
 * Additional fields present in the HTML Employee Information form (Bank & HR Use Only).
 */
export const EXTENDED_COLUMNS = [
  { key: 'acctName', header: 'Account Holder Name' },
  { key: 'bank', header: 'Bank Name and Branch' },
  { key: 'acctNo', header: 'Account Number' },
  { key: 'ifsc', header: 'IFSC Code' },
  { key: 'hrId', header: 'Employee ID' },
  { key: 'hrTitle', header: 'Job Title' },
  { key: 'hrDept', header: 'Department' },
  { key: 'hrStart', header: 'Employment Start Date' },
  { key: 'hrStatus', header: 'Employment Status' },
  { key: 'hrMgr', header: 'Reporting To' },
];

export const FORM_SECTIONS = [
  {
    id: 'personal',
    title: 'Personal Details',
    subtitle: 'Basic identity and contact information',
    fields: [
      { key: 'name', label: 'Full Name', required: true, placeholder: 'Enter full legal name' },
      { key: 'dob', label: 'Date of Birth', required: true, type: 'date' },
      { key: 'gender', label: 'Gender', required: true, type: 'select', options: ['Female', 'Male', 'Other'] },
      {
        key: 'blood',
        label: 'Blood Group',
        required: true,
        type: 'select',
        options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      },
      {
        key: 'marital',
        label: 'Marital Status',
        required: true,
        type: 'select',
        options: ['Single', 'Married', 'Divorced', 'Widowed'],
      },
      { key: 'email', label: 'Email ID', required: true, type: 'email', placeholder: 'name@example.com' },
      { key: 'ph1', label: 'Phone Number 1', required: true, type: 'tel', format: 'phone', placeholder: '+91 98765 43210' },
      { key: 'ph2', label: 'Phone Number 2', type: 'tel', format: 'phone', placeholder: 'Optional alternate number' },
    ],
  },
  {
    id: 'emergency',
    title: 'Emergency Contact',
    subtitle: 'Person to notify in case of an emergency',
    fields: [
      { key: 'ecNo', label: 'Emergency Contact Number', required: true, type: 'tel', format: 'phone', placeholder: '+91 98765 43210' },
      {
        key: 'ecName',
        label: 'Emergency Contact Name & Relation',
        required: true,
        placeholder: 'e.g. Rajesh Kumar (Father)',
      },
    ],
  },
  {
    id: 'address',
    title: 'Address Details',
    subtitle: 'Residential addresses including postal pincode',
    fields: [
      {
        key: 'presAddr',
        label: 'Present Address With Pincode',
        required: true,
        type: 'textarea',
        placeholder: 'Door No, Street, Area, City, State - Pincode',
      },
      {
        key: 'permAddr',
        label: 'Permanent Address With Pincode',
        required: true,
        type: 'textarea',
        placeholder: 'Door No, Street, Area, City, State - Pincode',
      },
    ],
  },
  {
    id: 'family',
    title: 'Family Details',
    subtitle: 'Parents and dependents information',
    fields: [
      { key: 'father', label: 'Father Name', required: true },
      { key: 'mother', label: 'Mother Name', required: true },
      { key: 'spouse', label: 'Spouse Name (If applicable)' },
      { key: 'kids', label: 'No. of Children (If applicable)', type: 'number', min: 0 },
    ],
  },
  {
    id: 'identity',
    title: 'Identity & Statutory Documents',
    subtitle: 'Government IDs and statutory registration numbers',
    fields: [
      { key: 'aadhaar', label: 'Aadhaar Number', required: true, format: 'aadhaar', inputMode: 'numeric', placeholder: '12-digit Aadhaar number' },
      { key: 'pan', label: 'PAN Number', required: true, format: 'pan', uppercase: true, placeholder: 'ABCDE1234F' },
      { key: 'dl', label: 'Driving License' },
      { key: 'voter', label: 'Voter ID' },
      { key: 'passport', label: 'Passport' },
      { key: 'esic', label: 'ESIC Number' },
      { key: 'pf', label: 'PF / UAN Number' },
    ],
  },
  {
    id: 'education',
    title: 'Education Qualifications',
    subtitle: 'Schooling, undergraduate, and postgraduate details',
    groups: [
      {
        label: '10th Standard',
        fields: [
          { key: 's10', label: '10th School Name', required: true },
          { key: 'p10', label: '10th Percentage / CGPA', required: true },
          { key: 'y10', label: 'Year of Passing', required: true },
        ],
      },
      {
        label: '12th Standard / Diploma',
        fields: [
          { key: 's12', label: '12th School Name', required: true },
          { key: 'p12', label: '12th Percentage / CGPA', required: true },
          { key: 'y12', label: 'Year of Passing', required: true },
        ],
      },
      {
        label: 'Undergraduate (UG)',
        fields: [
          { key: 'ugDeg', label: 'UG Degree', required: true, placeholder: 'e.g. B.E / B.Sc / B.Com' },
          { key: 'ugMajor', label: 'Major / Specialization', required: true },
          { key: 'ugCol', label: 'Name of the College', required: true },
          { key: 'ugPct', label: 'Percentage / CGPA', required: true },
          { key: 'ugYear', label: 'Year of Passing', required: true },
        ],
      },
      {
        label: 'Postgraduate (PG)',
        fields: [
          { key: 'pgDeg', label: 'PG Degree', placeholder: 'e.g. M.E / MBA / M.Sc' },
          { key: 'pgMajor', label: 'Major / Specialization' },
          { key: 'pgCol', label: 'Name of the College' },
          { key: 'pgPct', label: 'Percentage / CGPA' },
          { key: 'pgYear', label: 'Year of Passing' },
        ],
      },
    ],
  },
  {
    id: 'employment',
    title: 'Previous Employment History',
    subtitle: 'Up to 3 most recent employers',
    groups: [
      {
        label: 'Employer 1 (Most Recent)',
        fields: [
          { key: 'c1Co', label: '1. Name of the Company' },
          { key: 'c1Des', label: 'Designation' },
          { key: 'c1From', label: 'From', type: 'date' },
          { key: 'c1To', label: 'To', type: 'date' },
          { key: 'c1Sal', label: 'Annual Salary', type: 'number', min: 0 },
          { key: 'c1Why', label: 'Reason for Resigning' },
        ],
      },
      {
        label: 'Employer 2',
        fields: [
          { key: 'c2Co', label: '2. Name of the Company' },
          { key: 'c2Des', label: 'Designation' },
          { key: 'c2From', label: 'From', type: 'date' },
          { key: 'c2To', label: 'To', type: 'date' },
          { key: 'c2Sal', label: 'Annual Salary', type: 'number', min: 0 },
          { key: 'c2Why', label: 'Reason for Resigning' },
        ],
      },
      {
        label: 'Employer 3',
        fields: [
          { key: 'c3Co', label: '3. Name of the Company' },
          { key: 'c3Des', label: 'Designation' },
          { key: 'c3From', label: 'From', type: 'date' },
          { key: 'c3To', label: 'To', type: 'date' },
          { key: 'c3Sal', label: 'Annual Salary', type: 'number', min: 0 },
          { key: 'c3Why', label: 'Reason for Resigning' },
        ],
      },
    ],
  },
  {
    id: 'bank',
    title: 'Bank & Payroll Details',
    subtitle: 'Used for salary disbursement & HR records',
    extended: true,
    fields: [
      { key: 'acctName', label: 'Account Holder Name', required: true },
      { key: 'bank', label: 'Bank Name and Branch', required: true },
      { key: 'acctNo', label: 'Account Number', required: true },
      { key: 'ifsc', label: 'IFSC Code', required: true, format: 'ifsc', uppercase: true, placeholder: 'e.g. SBIN0001234' },
    ],
  },
  {
    id: 'declaration',
    title: 'Declaration & Consent',
    subtitle: 'Employee confirmation of accuracy',
    fields: [
      {
        key: 'consent',
        label: 'Do you agree to the above declaration & consent?',
        required: true,
        type: 'select',
        options: ['Yes', 'No'],
      },
    ],
  },
  {
    id: 'hr',
    title: 'For HR Use Only',
    subtitle: 'Internal onboarding fields',
    extended: true,
    hrOnly: true,
    fields: [
      { key: 'hrId', label: 'Employee ID' },
      { key: 'hrTitle', label: 'Job Title' },
      { key: 'hrDept', label: 'Department' },
      { key: 'hrStart', label: 'Employment Start Date', type: 'date' },
      {
        key: 'hrStatus',
        label: 'Employment Status',
        type: 'select',
        options: ['Full-time', 'Part-time', 'Intern', 'Contract', 'Temporary'],
      },
      { key: 'hrMgr', label: 'Reporting To' },
    ],
  },
];

export const ALL_FIELDS = FORM_SECTIONS.flatMap((section) =>
  section.fields ? section.fields : section.groups.flatMap((group) => group.fields)
);

const DATE_KEYS = new Set(
  ALL_FIELDS.filter((f) => f.type === 'date').map((f) => f.key)
);

export function createEmptyEmployee() {
  const empty = {};
  for (const field of ALL_FIELDS) {
    empty[field.key] = '';
  }
  return empty;
}

export function getColumns(includeExtended = false) {
  return includeExtended ? [...EXCEL_COLUMNS, ...EXTENDED_COLUMNS] : EXCEL_COLUMNS;
}

export function normalizeCellValue(val, key) {
  if (val == null || val === '') return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return toISODate(val);
  }
  if (typeof val === 'number' && DATE_KEYS.has(key)) {
    return excelSerialToISODate(val);
  }
  const str = String(val).trim();
  if (!str) return '';
  if (DATE_KEYS.has(key)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      return toISODate(parsed);
    }
  }
  return str;
}

// Excel stores a date as days since 1899-12-30; counting in UTC keeps it free of time-zone shifts
function excelSerialToISODate(serial) {
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
}

function toISODate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function recordToRow(record, includeExtended = false) {
  return getColumns(includeExtended).map((col) => {
    const val = record?.[col.key];
    return val == null ? '' : String(val).trim();
  });
}

export function rowToRecord(row, includeExtended = false, meta = {}) {
  const record = createEmptyEmployee();
  const cols = getColumns(includeExtended);
  cols.forEach((col, idx) => {
    record[col.key] = normalizeCellValue(row?.[idx], col.key);
  });
  return {
    ...record,
    ...meta,
  };
}
