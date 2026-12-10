/**
 * HR password for when NO Google Sheet is connected (records live only in this browser).
 * The browser keeps only a salted PBKDF2-SHA-256 hash, never the password itself.
 * There is no default password: the first person to open the HR Portal in this browser
 * creates one. With a sheet connected, the Apps Script checks the password instead.
 */

const HASH_KEY = 'employee_info_hr_password_v2';
const LEGACY_PLAIN_KEY = 'employee_info_hr_passcode_v1'; // plain-text passcode from earlier versions
const ITERATIONS = 310000;

export const MIN_PASSWORD_LENGTH = 10;

const toHex = (buffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

const fromHex = (hex) => new Uint8Array((hex.match(/../g) || []).map((h) => parseInt(h, 16)));

async function pbkdf2Hex(password, saltHex, iterations) {
  if (!window.crypto?.subtle) {
    throw new Error('The HR password needs the site to be opened over https (or on localhost).');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations },
    key,
    256
  );
  return toHex(bits);
}

// Compares without stopping at the first difference
function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  }
  return diff === 0;
}

export function hasLocalPassword() {
  return Boolean(localStorage.getItem(HASH_KEY) || localStorage.getItem(LEGACY_PLAIN_KEY));
}

export async function setLocalPassword(password) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2Hex(password, salt, ITERATIONS);
  localStorage.setItem(HASH_KEY, ['pbkdf2-sha256', ITERATIONS, salt, hash].join('$'));
  localStorage.removeItem(LEGACY_PLAIN_KEY);
}

export async function verifyLocalPassword(password) {
  if (!password) return false;
  const stored = localStorage.getItem(HASH_KEY);

  // A plain-text passcode saved by an earlier version is replaced by a hash once it is used
  const legacy = localStorage.getItem(LEGACY_PLAIN_KEY);
  if (!stored && legacy) {
    if (!sameText(password, legacy)) return false;
    await setLocalPassword(password);
    return true;
  }

  const [scheme, iterations, salt, hash] = (stored || '').split('$');
  if (scheme !== 'pbkdf2-sha256' || !salt || !hash) return false;
  return sameText(await pbkdf2Hex(password, salt, Number(iterations)), hash);
}

/** Checks a new password and its confirmation; returns a message, or '' when it is fine. */
export function newPasswordProblem(password, confirmation) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== confirmation) return 'The two passwords do not match.';
  return '';
}
