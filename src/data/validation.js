import { FORM_SECTIONS } from './employeeSchema';

/**
 * Field checks shared by the employee / HR form, the HR list flags and Excel import.
 * A field is checked for being filled in when it has `required: true`, and for its shape
 * when it has a `format` (or is an email). Format rules only run once a value is entered.
 */

// Aadhaar numbers end in a Verhoeff check digit, which catches a mistyped or swapped digit
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function verhoeffValid(digits) {
  let check = 0;
  [...digits].reverse().forEach((digit, i) => {
    check = VERHOEFF_D[check][VERHOEFF_P[i % 8][Number(digit)]];
  });
  return check === 0;
}

const withoutSpaces = (value) => value.replace(/[\s-]/g, '');

// 10-digit Indian number, optionally written with +91 / 91 / 0 in front; other
// international numbers (+ and a different country code) are accepted at 8–15 digits
function validPhone(value) {
  let digits = value.replace(/[\s\-().]/g, '');
  if (/^\+(?!91)/.test(digits)) return /^\+\d{8,15}$/.test(digits);
  digits = digits.replace(/^\+91/, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^\d{10}$/.test(digits);
}

export const FORMATS = {
  email: {
    valid: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    message: 'Enter a valid email address, e.g. name@example.com',
  },
  phone: {
    valid: validPhone,
    message: 'Enter a 10-digit phone number (with or without +91)',
  },
  aadhaar: {
    valid: (v) => /^[2-9]\d{11}$/.test(withoutSpaces(v)) && verhoeffValid(withoutSpaces(v)),
    message: 'Enter a valid 12-digit Aadhaar number (please check for typos)',
  },
  pan: {
    valid: (v) => /^[A-Z]{5}\d{4}[A-Z]$/.test(withoutSpaces(v).toUpperCase()),
    message: 'PAN should look like ABCDE1234F',
  },
  ifsc: {
    valid: (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(withoutSpaces(v).toUpperCase()),
    message: 'IFSC should look like SBIN0001234 (11 characters, 5th is zero)',
  },
};

const formatOf = (field) => FORMATS[field.format || (field.type === 'email' ? 'email' : '')];

/** Returns { fieldKey: message } for empty mandatory fields and badly formatted values. */
export function validateFields(data, fields) {
  const errors = {};
  for (const field of fields) {
    const value = String(data?.[field.key] ?? '').trim();
    const format = formatOf(field);
    if (field.required && !value) {
      errors[field.key] = 'This field is mandatory';
    } else if (value && format && !format.valid(value)) {
      errors[field.key] = format.message;
    }
  }
  return errors;
}

export const fieldsOf = (section) => section.fields || section.groups.flatMap((g) => g.fields);

/** Every field a saved record keeps (all 68 sheet columns), for checking saved records. */
export function storedFields() {
  return FORM_SECTIONS.flatMap(fieldsOf);
}

/** Missing and invalid field labels for a saved record, e.g. for the HR list flags. */
export function recordIssues(record, fields) {
  const errors = validateFields(record, fields);
  const missing = [];
  const invalid = [];
  for (const field of fields) {
    if (!errors[field.key]) continue;
    (String(record?.[field.key] ?? '').trim() ? invalid : missing).push(field.label);
  }
  return { missing, invalid };
}
