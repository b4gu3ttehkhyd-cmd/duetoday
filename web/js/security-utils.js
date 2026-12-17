/**
 * Shared defensive input-validation, canonicalization, and safe JSON parsing helpers.
 * Pure ES module with zero DOM dependencies so it runs identically in browsers and Node tests.
 */

const CONTROL_AND_BIDI_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const EMAIL_LOCAL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const EMAIL_DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export const MAX_EMAIL_LENGTH = 254;
export const MAX_EMAIL_LOCAL_LENGTH = 64;
export const MAX_DISPLAY_NAME_LENGTH = 80;
export const MAX_PASSWORD_LENGTH = 1024;
export const MIN_PASSWORD_LENGTH = 6;

/**
 * Strips invisible control, zero-width, and Unicode bidirectional override characters
 * and applies NFKC normalization to prevent visual spoofing / confusable collisions.
 */
export function stripInvisibleAndControlChars(raw) {
  const str = String(raw ?? '');
  const normalized = typeof str.normalize === 'function' ? str.normalize('NFKC') : str;
  return normalized.replace(CONTROL_AND_BIDI_RE, '');
}

/**
 * Strictly validates and canonicalizes an email address without silently truncating
 * (preventing truncation-collision account confusion).
 * Returns `{ ok: true, email }` or `{ ok: false, error }`.
 */
export function canonicalizeEmail(raw) {
  const rawStr = String(raw ?? '');
  if (rawStr.length > 512) {
    return { ok: false, error: `Email address is too long (maximum ${MAX_EMAIL_LENGTH} characters).` };
  }
  const cleaned = stripInvisibleAndControlChars(rawStr).trim().toLowerCase();
  if (!cleaned) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }
  if (cleaned.length > MAX_EMAIL_LENGTH) {
    return { ok: false, error: `Email address is too long (maximum ${MAX_EMAIL_LENGTH} characters).` };
  }
  if (/\s/.test(cleaned)) {
    return { ok: false, error: 'Email address cannot contain spaces.' };
  }
  // Reject non-ASCII confusables (e.g. Cyrillic 'а' vs Latin 'a') in email identifiers
  if (/[^\x20-\x7E]/.test(cleaned)) {
    return { ok: false, error: 'Please use standard Latin characters in your email address.' };
  }
  const atIdx = cleaned.indexOf('@');
  if (atIdx <= 0 || atIdx !== cleaned.lastIndexOf('@')) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }
  const local = cleaned.slice(0, atIdx);
  const domain = cleaned.slice(atIdx + 1);
  if (
    local.length > MAX_EMAIL_LOCAL_LENGTH ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !EMAIL_LOCAL_RE.test(local)
  ) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }
  if (domain.length < 3 || domain.length > 253 || !domain.includes('.')) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }
  const labels = domain.split('.');
  if (labels.some((lbl) => !EMAIL_DOMAIN_LABEL_RE.test(lbl)) || labels[labels.length - 1].length < 2) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }
  const normalizedEmail = `${local}@${domain}`;
  return { ok: true, email: normalizedEmail, value: normalizedEmail };
}

/**
 * Validates password length boundaries (minimum 6, maximum 1024 to prevent DoS / truncation issues).
 */
export function validatePasswordBounds(rawPassword) {
  const pwd = String(rawPassword ?? '');
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (pwd.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.` };
  }
  return { ok: true, password: pwd, value: pwd };
}

/**
 * Canonicalizes a user display name safely: NFKC normalized, control/bidi chars removed,
 * whitespace collapsed, and length bounded.
 */
export function sanitizeDisplayName(raw, maxLength = MAX_DISPLAY_NAME_LENGTH) {
  const cleaned = stripInvisibleAndControlChars(raw)
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned;
}

/**
 * Sanitizes untrusted imported text (ICS titles, descriptions, schedule text) with explicit bounds.
 */
export function sanitizeImportedText(raw, maxLength = 500, { preserveNewlines = false } = {}) {
  let str = String(raw ?? '');
  // Cap raw length generously before Unicode normalization to prevent CPU spikes on huge strings
  if (str.length > maxLength * 4 + 2048) {
    str = str.slice(0, maxLength * 4 + 2048);
  }
  if (preserveNewlines) {
    str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const normalized = typeof str.normalize === 'function' ? str.normalize('NFKC') : str;
    // Strip control chars except \n (0x0A) and \t (0x09), plus bidi/zero-width chars
    const stripped = normalized.replace(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,
      ''
    );
    return stripped.trim().slice(0, maxLength);
  }
  return stripInvisibleAndControlChars(str).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/**
 * Prototype-pollution-safe JSON parser with explicit input-size guard.
 * Strips `__proto__`, `constructor`, and `prototype` keys from parsed objects.
 */
export function safeJsonParse(rawText, { maxLength = 2_000_000, fallback = null } = {}) {
  if (typeof rawText !== 'string' || !rawText || rawText.length > maxLength) {
    return fallback;
  }
  try {
    return JSON.parse(rawText, (key, value) => {
      if (FORBIDDEN_JSON_KEYS.has(key)) {
        return undefined;
      }
      return value;
    });
  } catch {
    return fallback;
  }
}

/**
 * Linear-time parser for Canvas ICS summary lines of the form "Title [Course Name]"
 * without backtracking regexes.
 */
export function splitCanvasBracketSummary(rawSummary) {
  const s = sanitizeImportedText(rawSummary, 500);
  if (!s) return { title: '', courseName: '' };
  if (!s.endsWith(']')) return { title: s, courseName: '' };
  const openIdx = s.lastIndexOf('[');
  if (openIdx <= 0) return { title: s, courseName: '' };
  const inner = s.slice(openIdx + 1, -1).trim();
  const prefix = s.slice(0, openIdx).trim();
  if (!inner || !prefix) return { title: s, courseName: '' };
  return { title: prefix, courseName: inner };
}

export const CANONICAL_APP_ORIGIN = 'https://duetodays.com';

export const ALLOWED_APP_ORIGINS = Object.freeze([
  'https://duetodays.com',
  'https://www.duetodays.com',
  'https://b4gu3ttehkhyd-cmd.github.io',
  'https://duetoday-657237958495.europe-west1.run.app',
  'https://duetoday.ai.studio'
]);

const ALLOWED_APP_ORIGIN_SET = new Set(ALLOWED_APP_ORIGINS);
const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i;

/**
 * Checks whether an origin matches DueToday's exact allowlist (production + explicit dev origins).
 * Rejects wildcards, subdomain spoofs, non-http(s) protocols, credentials/userinfo, and trailing paths.
 */
export function isAllowedAppOrigin(rawOrigin) {
  if (typeof rawOrigin !== 'string') return false;
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed.length > 200 || /[\s\\@?#]/.test(trimmed)) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  // Input must be strictly an origin with no path, query, hash, or credentials
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname && parsed.pathname !== '/')
  ) {
    return false;
  }
  const normalized = parsed.origin.toLowerCase();
  if (trimmed.replace(/\/$/, '').toLowerCase() !== normalized) {
    return false;
  }
  if (ALLOWED_APP_ORIGIN_SET.has(normalized)) {
    return true;
  }
  if (LOCAL_DEV_ORIGIN_RE.test(normalized)) {
    const port = parsed.port ? Number(parsed.port) : 80;
    return Number.isInteger(port) && port >= 1 && port <= 65535;
  }
  return false;
}

/**
 * Sanitizes an app-internal relative path for redirects and auth continue URLs.
 * Rejects external URLs, protocol-relative paths (`//evil.com`), backslashes,
 * percent-encoded slashes/backslashes (`%2f`, `%5c`, `%252f`), control chars, and `..` traversal.
 */
export function sanitizeSafeRelativePath(rawPath) {
  if (typeof rawPath !== 'string') return '/';
  const str = rawPath.trim();
  if (!str || str.length > 512) return '/';
  if (CONTROL_AND_BIDI_RE.test(str) || /[\r\n\t\\]/.test(str)) return '/';
  if (!str.startsWith('/') || str.startsWith('//')) return '/';
  // Reject scheme-like prefixes or encoded slash/backslash tricks
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(str)) return '/';
  if (/%2f|%5c|%252f|%255c|%00|%0a|%0d/i.test(str)) return '/';
  const segments = str.split('/');
  if (segments.some((seg) => seg === '..' || seg === '.')) return '/';
  const collapsed = str.replace(/\/{2,}/g, '/');
  if (!collapsed.startsWith('/') || collapsed.startsWith('//')) return '/';
  return collapsed === '/index.html' ? '/' : collapsed;
}

/**
 * Builds a strict, allowlisted Firebase Auth continueUrl.
 * Never trusts query-supplied `next`/`return`/`redirect` URLs; always pins origin to
 * DueToday's exact allowlist (canonicalizing www -> apex) and a sanitized relative path.
 */
export function buildSafeAuthContinueUrl({ origin = '', pathname = '/' } = {}) {
  const safePath = sanitizeSafeRelativePath(pathname);
  if (!isAllowedAppOrigin(origin)) {
    return `${CANONICAL_APP_ORIGIN}${safePath}`;
  }
  const normalizedOrigin = new URL(origin.trim()).origin.toLowerCase();
  const canonicalOrigin =
    normalizedOrigin === 'https://www.duetodays.com' ? CANONICAL_APP_ORIGIN : normalizedOrigin;
  return `${canonicalOrigin}${safePath}`;
}

/**
 * Resolves a canonical redirect target strictly onto https://duetodays.com for known legacy/alias hosts.
 * Returns null if no redirect is needed or if the host is not an exact DueToday alias.
 * Never reads `next`/`return`/`redirect` params and blocks open/protocol-relative/encoded redirects.
 */
export function resolveSafeCanonicalRedirect({
  href = '',
  hostname = '',
  protocol = 'https:',
  pathname = '/',
  search = '',
  hash = ''
} = {}) {
  const host = String(hostname || '').trim().toLowerCase();
  const proto = String(protocol || '').trim().toLowerCase();
  const rawPath = String(pathname || '/');
  if (!host) return null;
  if (
    rawPath.includes('/downloads/') ||
    rawPath.includes('/__/auth/') ||
    rawPath.includes('/canvas-proxy')
  ) {
    return null;
  }

  let candidatePath = null;
  if (host === 'www.duetodays.com') {
    candidatePath = rawPath;
  } else if (host === 'duetodays.com' && proto === 'http:') {
    candidatePath = rawPath;
  } else if (host === 'b4gu3ttehkhyd-cmd.github.io') {
    candidatePath = rawPath.replace(/^\/duetoday(?=\/|$)/i, '') || '/';
  } else {
    return null;
  }

  const safePath = sanitizeSafeRelativePath(candidatePath);
  const safeSearch =
    typeof search === 'string' && search.startsWith('?') && !/[\r\n]/.test(search) ? search : '';
  const safeHash =
    typeof hash === 'string' && hash.startsWith('#') && !/[\r\n]/.test(hash) ? hash : '';
  const targetUrl = `${CANONICAL_APP_ORIGIN}${safePath}${safeSearch}${safeHash}`;

  try {
    const verified = new URL(targetUrl);
    if (verified.origin !== CANONICAL_APP_ORIGIN) return null;
  } catch {
    return null;
  }
  return targetUrl === href ? null : targetUrl;
}

