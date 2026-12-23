import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, 'web');
const PORT =
  process.env.NODE_ENV === 'production'
    ? Number(process.env.PORT) || 3000
    : Number(process.env.DEV_PORT) || 3000;
const HOST = '0.0.0.0';

const DUETODAY_DEFAULT_PROJECT_ID = 'gen-lang-client-0478206806';
const DUETODAY_DEFAULT_PROJECT_NUMBER = '657237958495';
const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIREBASE_APP_CHECK_AUDIENCE =
  'https://firebaseappcheck.googleapis.com/google.firebase.appcheck.v1.TokenExchangeService';
const METADATA_BASE_URL = 'http://metadata.google.internal/computeMetadata/v1';

const DEFAULT_ALLOWED_CANVAS_HOSTS = ['hkaa.instructure.com'];

const ALLOWED_CANVAS_PATH_PATTERNS = [
  /^\/api\/v1\/users\/self$/,
  /^\/api\/v1\/users\/self\/enrollments$/,
  /^\/api\/v1\/users\/self\/todo$/,
  /^\/api\/v1\/users\/self\/missing_submissions$/,
  /^\/api\/v1\/users\/self\/upcoming_events$/,
  /^\/api\/v1\/courses$/,
  /^\/api\/v1\/courses\/\d+\/assignments$/,
  /^\/api\/v1\/courses\/\d+\/assignments\/\d+$/,
  /^\/api\/v1\/courses\/\d+\/students\/submissions$/,
  /^\/api\/v1\/courses\/\d+\/assignments\/\d+\/submissions\/self$/,
  /^\/api\/v1\/courses\/\d+\/pages$/,
  /^\/api\/v1\/courses\/\d+\/pages\/(?!.*\.\.)(?!.*%2[fFeE])[a-zA-Z0-9._~%-]{1,200}$/,
  /^\/api\/v1\/courses\/\d+\/files$/,
  /^\/api\/v1\/courses\/\d+\/files\/\d+$/,
  /^\/api\/v1\/files\/\d+$/,
  /^\/courses\/\d+\/files\/\d+\/download$/,
  /^\/files\/\d+\/download$/,
  /^\/api\/v1\/planner\/items$/,
  /^\/api\/v1\/announcements$/
];

const CANVAS_FILE_DOWNLOAD_PATH_PATTERNS = [
  /^\/courses\/\d+\/files\/\d+\/download$/,
  /^\/files\/\d+\/download$/
];

const CANVAS_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_CANVAS_REDIRECT_HOPS = 5;
const SAME_HOST_FILE_DOWNLOAD_PATH_RE = /^\/(?:(?:courses|users|groups|accounts)\/\d+\/)?files\/\d+\/download$/;
const S3_ENDPOINT_HOST_RE = /^s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/;
const INSTRUCTURE_S3_BUCKET_PATH_RE = /^\/(?:instructure-uploads|inst-fs|canvas-[a-z0-9-]*uploads|notorious-prod)[a-z0-9-]*\//i;

function isCanvasFileDownloadPath(pathname) {
  return CANVAS_FILE_DOWNLOAD_PATH_PATTERNS.some((rx) => rx.test(String(pathname || '')));
}

function isAllowedCanvasFileCdnHost(rawHost, canvasHost) {
  const host = String(rawHost || '').trim().toLowerCase();
  if (!host || host.includes('..')) return false;
  if (host === String(canvasHost || '').trim().toLowerCase()) return true;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.canvas-user-content\.com$/.test(host)) return true;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.inscloudgate\.net$/.test(host)) return true;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.instructure-uploads\.com$/.test(host)) return true;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.instructuremedia\.com$/.test(host)) return true;
  if (/^instructure-uploads[a-z0-9-]*\.s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host)) return true;
  if (/^inst-fs[a-z0-9-]*\.s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host)) return true;
  if (/^canvas-[a-z0-9-]*uploads[a-z0-9-]*\.s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host)) return true;
  if (/^notorious-prod[a-z0-9-]*\.s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host)) return true;
  return false;
}

function isAllowedCanvasFileCdnUrl(urlObj, canvasHost) {
  if (!urlObj || urlObj.protocol !== 'https:') return false;
  const host = String(urlObj.hostname || '').trim().toLowerCase();
  if (isAllowedCanvasFileCdnHost(host, canvasHost)) return true;
  if (S3_ENDPOINT_HOST_RE.test(host) && INSTRUCTURE_S3_BUCKET_PATH_RE.test(String(urlObj.pathname || ''))) {
    return true;
  }
  return false;
}

function redirectLeaksCanvasToken(searchParams, authHeader) {
  if (!searchParams) return false;
  const rawToken = String(authHeader || '').replace(/^bearer\s+/i, '').trim();
  for (const [key, value] of searchParams.entries()) {
    const lowerKey = String(key || '').trim().toLowerCase();
    if (lowerKey === 'access_token' || lowerKey === 'authorization') {
      return true;
    }
    if (rawToken && value) {
      if (value === rawToken || (rawToken.length >= 12 && value.includes(rawToken))) {
        return true;
      }
    }
  }
  return false;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive'
};

const DEFAULT_DOWNLOADS_UPSTREAM_BASE = 'https://b4gu3ttehkhyd-cmd.github.io/duetoday';
const SAFE_APK_FILENAME_RE = /^DueToday(?:-[0-9a-f]{7,40})?\.apk$/;
const BUILD_INFO_CACHE_TTL_MS = 5 * 60 * 1000;
const WEB_VERSION_CACHE_TTL_MS = 60 * 1000;
const WEB_VERSION_FORCE_COOLDOWN_MS = 10 * 1000;

const MAX_JWT_LENGTH = 8192;
const MAX_CANVAS_PATH_LENGTH = 512;
const MAX_CANVAS_QUERY_LENGTH = 2048;
const MAX_CANVAS_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_CANVAS_FILE_DOWNLOAD_BYTES = 15 * 1024 * 1024;
const CANVAS_UPSTREAM_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_RATE_BUCKETS = 2048;
const RATE_LIMITS = {
  appcheckIp: { limit: 30, windowMs: RATE_LIMIT_WINDOW_MS },
  appcheckUid: { limit: 20, windowMs: RATE_LIMIT_WINDOW_MS },
  canvasIp: { limit: 180, windowMs: RATE_LIMIT_WINDOW_MS },
  canvasUid: { limit: 120, windowMs: RATE_LIMIT_WINDOW_MS }
};

let cachedJwks = null;
let cachedJwksExpiresAtMs = 0;
let cachedSaFingerprint = '';
let cachedSaCryptoKey = null;
let cachedOAuthToken = '';
let cachedOAuthTokenExpMs = 0;
let cachedBuildInfo = null;
let cachedBuildInfoExpiresAtMs = 0;
let cachedUpstreamWebVersion = null;
let cachedUpstreamWebVersionExpiresAtMs = 0;
let lastWebVersionFetchAtMs = 0;
const rateLimitStore = new Map();

function extractClientIp(req) {
  if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
    const cfIp = String(req?.headers?.['cf-connecting-ip'] || '').trim();
    if (cfIp && cfIp.length <= 64) return cfIp;
  }
  // Never trust spoofable X-Forwarded-For / X-Real-IP headers for rate limiting.
  const remote = String(req?.socket?.remoteAddress || '').trim();
  return remote && remote.length <= 64 ? remote : 'unknown';
}

function checkRateLimit(bucketKey, limit, windowMs = RATE_LIMIT_WINDOW_MS, nowMs = Date.now()) {
  if (!bucketKey || limit <= 0) return { allowed: true, retryAfterSec: 0 };
  if (rateLimitStore.size > MAX_RATE_BUCKETS) {
    for (const [k, entry] of rateLimitStore.entries()) {
      if (nowMs >= entry.resetAt) rateLimitStore.delete(k);
      if (rateLimitStore.size <= MAX_RATE_BUCKETS / 2) break;
    }
  }
  let entry = rateLimitStore.get(bucketKey);
  if (!entry || nowMs >= entry.resetAt) {
    entry = { count: 0, resetAt: nowMs + windowMs };
    rateLimitStore.set(bucketKey, entry);
  }
  entry.count += 1;
  if (entry.count > limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000))
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function resetRateLimitsForTest() {
  rateLimitStore.clear();
}

function hasDisallowedQueryToken(search) {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    for (const key of params.keys()) {
      const lower = String(key || '').trim().toLowerCase();
      if (lower === 'access_token' || lower === 'token' || lower === 'authorization') {
        return true;
      }
    }
  } catch {
    return true;
  }
  return false;
}

function getDownloadsUpstreamBase() {
  const raw = String(process.env.DUETODAY_DOWNLOADS_ORIGIN || DEFAULT_DOWNLOADS_UPSTREAM_BASE).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    }
  } catch {
    // Fall back to fixed GitHub Pages base
  }
  return DEFAULT_DOWNLOADS_UPSTREAM_BASE;
}

function isValidBuildInfoPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return Boolean(
    (typeof data.versionName === 'string' && data.versionName.trim()) ||
    (typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes) && data.sizeBytes > 0) ||
    (typeof data.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(data.sha256.trim())) ||
    (typeof data.builtAtIso === 'string' && data.builtAtIso.trim())
  );
}

async function fetchUpstreamBuildInfo() {
  const now = Date.now();
  if (cachedBuildInfo && now < cachedBuildInfoExpiresAtMs) {
    return cachedBuildInfo;
  }
  const upstreamUrl = `${getDownloadsUpstreamBase()}/downloads/build-info.json`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(upstreamUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DueToday-Server/1.0 (+https://duetodays.com/)'
      },
      signal: controller.signal
    });
    if (!res.ok) {
      return cachedBuildInfo || null;
    }
    const parsed = await res.json();
    if (!isValidBuildInfoPayload(parsed)) {
      return cachedBuildInfo || null;
    }
    cachedBuildInfo = parsed;
    cachedBuildInfoExpiresAtMs = now + BUILD_INFO_CACHE_TTL_MS;
    return cachedBuildInfo;
  } catch {
    return cachedBuildInfo || null;
  } finally {
    clearTimeout(timeout);
  }
}

function parseWebVersionNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  const match = String(raw || '').trim().match(/^v?(\d+)$/i);
  return match ? Number(match[1]) : 0;
}

function isValidWebVersionPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const num = parseWebVersionNumber(data.versionNumber || data.version);
  return num > 0;
}

function readLocalWebVersion() {
  const localVerPath = path.join(WEB_ROOT, 'web-version.json');
  try {
    if (fs.existsSync(localVerPath)) {
      const parsed = JSON.parse(fs.readFileSync(localVerPath, 'utf8'));
      if (isValidWebVersionPayload(parsed)) return parsed;
    }
  } catch {
    // Fall back to baseline
  }
  return {
    version: 'v176',
    versionNumber: 176,
    swCacheName: 'duetoday-shell-v176'
  };
}

async function fetchUpstreamWebVersion(forceRefresh = false) {
  const now = Date.now();
  const canForce = forceRefresh && now - lastWebVersionFetchAtMs >= WEB_VERSION_FORCE_COOLDOWN_MS;
  if (!canForce && cachedUpstreamWebVersion && now < cachedUpstreamWebVersionExpiresAtMs) {
    return cachedUpstreamWebVersion;
  }
  lastWebVersionFetchAtMs = now;
  const upstreamUrl = `${getDownloadsUpstreamBase()}/web-version.json`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(upstreamUrl, {
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
        'User-Agent': 'DueToday-Server/1.0 (+https://duetodays.com/)'
      },
      signal: controller.signal
    });
    if (!res.ok) {
      return cachedUpstreamWebVersion || null;
    }
    const parsed = await res.json();
    if (!isValidWebVersionPayload(parsed)) {
      return cachedUpstreamWebVersion || null;
    }
    cachedUpstreamWebVersion = parsed;
    cachedUpstreamWebVersionExpiresAtMs = now + WEB_VERSION_CACHE_TTL_MS;
    return cachedUpstreamWebVersion;
  } catch {
    return cachedUpstreamWebVersion || null;
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveWebVersionInfo(forceRefresh = false) {
  const local = readLocalWebVersion();
  const localNum = parseWebVersionNumber(local.versionNumber || local.version);
  const upstream = await fetchUpstreamWebVersion(forceRefresh);
  const upstreamNum = upstream ? parseWebVersionNumber(upstream.versionNumber || upstream.version) : 0;
  if (upstream && upstreamNum >= localNum) {
    return {
      ...upstream,
      versionNumber: upstreamNum,
      version: `v${upstreamNum}`
    };
  }
  return {
    ...local,
    versionNumber: localNum || 175,
    version: `v${localNum || 175}`
  };
}

function base64UrlEncodeBytes(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlEncodeJson(obj) {
  return base64UrlEncodeBytes(Buffer.from(JSON.stringify(obj), 'utf-8'));
}

function base64UrlDecodeToBytes(b64url) {
  const normalized = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return new Uint8Array(Buffer.from(normalized + pad, 'base64'));
}

function base64UrlDecodeJson(b64url) {
  return JSON.parse(Buffer.from(base64UrlDecodeToBytes(b64url)).toString('utf-8'));
}

function getAllowedCanvasHosts() {
  const configured = String(process.env.ALLOWED_CANVAS_HOSTS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_CANVAS_HOSTS;
}

function isAllowedCanvasHost(rawHost) {
  if (!rawHost || typeof rawHost !== 'string') return false;
  const host = rawHost.trim().toLowerCase();
  if (host.length < 4 || host.length > 200) return false;
  if (!/^[a-z0-9.-]+$/.test(host)) return false;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  // Strictly allow only configured school Canvas hosts (default: hkaa.instructure.com)
  return getAllowedCanvasHosts().includes(host);
}

async function fetchGoogleSecureTokenJwks(forceRefresh = false) {
  if (!forceRefresh && cachedJwks && Date.now() < cachedJwksExpiresAtMs) {
    return cachedJwks;
  }
  const res = await fetch(GOOGLE_SECURETOKEN_JWKS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google JWKS (HTTP ${res.status})`);
  }
  const json = await res.json();
  const keys = Array.isArray(json?.keys) ? json.keys : [];
  if (!keys.length) {
    throw new Error('Google JWKS response contained no keys');
  }
  const cc = res.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.max(60, Math.min(86400, Number(match[1]))) : 3600;
  cachedJwks = keys;
  cachedJwksExpiresAtMs = Date.now() + maxAgeSec * 1000;
  return keys;
}

async function verifyFirebaseIdToken(idToken, expectedProjectId, options = {}) {
  const tokenText = String(idToken || '').trim();
  if (!tokenText || tokenText.length > MAX_JWT_LENGTH) {
    throw new Error('Malformed or oversized Firebase ID token.');
  }
  const parts = tokenText.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  let header;
  let payload;
  try {
    header = base64UrlDecodeJson(parts[0]);
    payload = base64UrlDecodeJson(parts[1]);
  } catch {
    throw new Error('Unreadable Firebase ID token payload.');
  }

  if (
    !header ||
    typeof header !== 'object' ||
    header.alg !== 'RS256' ||
    (header.typ !== undefined && header.typ !== 'JWT') ||
    typeof header.kid !== 'string' ||
    !header.kid.trim() ||
    header.kid.length > 128
  ) {
    throw new Error('Unsupported Firebase ID token algorithm or missing kid.');
  }

  const nowSec = typeof options.nowSec === 'number' ? options.nowSec : Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload?.aud !== expectedProjectId) {
    throw new Error('Firebase ID token project audience mismatch.');
  }
  if (payload?.iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload?.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject (uid) is missing.');
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload?.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }
  if (typeof payload?.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }

  let keys = Array.isArray(options.jwksOverride)
    ? options.jwksOverride
    : await fetchGoogleSecureTokenJwks(false);
  let jwk = keys.find((k) => k?.kid === header.kid);
  if (!jwk && !Array.isArray(options.jwksOverride)) {
    keys = await fetchGoogleSecureTokenJwks(true);
    jwk = keys.find((k) => k?.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Signing key for Firebase ID token was not found.');
  }
  if (
    jwk.kty !== 'RSA' ||
    (jwk.alg && jwk.alg !== 'RS256') ||
    (jwk.use && jwk.use !== 'sig')
  ) {
    throw new Error('Signing key parameters are not valid for RS256 verification.');
  }

  const publicKey = await crypto.webcrypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const signingInputBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signatureBytes = base64UrlDecodeToBytes(parts[2]);
  const valid = await crypto.webcrypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signatureBytes,
    signingInputBytes
  );
  if (!valid) {
    throw new Error('Invalid Firebase ID token signature.');
  }
  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    emailVerified: payload.email_verified === true
  };
}

function isAllowedFirebaseAppId(appId, projectId) {
  const clean = String(appId || '').trim();
  if (!/^1:\d+:(web|android):[a-fA-F0-9]+$/.test(clean)) return false;
  const explicitList = String(process.env.ALLOWED_APP_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (explicitList.length > 0) {
    return explicitList.includes(clean);
  }
  if (projectId === DUETODAY_DEFAULT_PROJECT_ID) {
    return (
      clean.startsWith(`1:${DUETODAY_DEFAULT_PROJECT_NUMBER}:web:`) ||
      clean.startsWith(`1:${DUETODAY_DEFAULT_PROJECT_NUMBER}:android:`)
    );
  }
  const envProjNum = String(process.env.FIREBASE_PROJECT_NUMBER || '').trim();
  if (envProjNum) {
    return (
      clean.startsWith(`1:${envProjNum}:web:`) ||
      clean.startsWith(`1:${envProjNum}:android:`)
    );
  }
  return false;
}

function parseServiceAccountFromEnv() {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  const projectId = String(parsed?.project_id || '').trim();
  const clientEmail = String(parsed?.client_email || '').trim();
  const privateKeyPem = String(parsed?.private_key || '').replace(/\\n/g, '\n').trim();
  if (!projectId || !clientEmail || !privateKeyPem) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.');
  }
  return { projectId, clientEmail, privateKeyPem };
}

async function importServiceAccountPrivateKey(sa) {
  const fingerprint = `${sa.projectId}:${sa.clientEmail}:${sa.privateKeyPem.length}`;
  if (cachedSaCryptoKey && cachedSaFingerprint === fingerprint) {
    return cachedSaCryptoKey;
  }
  const pemBody = sa.privateKeyPem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const der = Buffer.from(pemBody, 'base64');
  const key = await crypto.webcrypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  cachedSaCryptoKey = key;
  cachedSaFingerprint = fingerprint;
  return key;
}

async function signRs256Jwt(payload, cryptoKey) {
  const headerSegment = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const payloadSegment = base64UrlEncodeJson(payload);
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const sigBuf = await crypto.webcrypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const sigSegment = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return `${signingInput}.${sigSegment}`;
}

async function getServiceAccountAccessToken(sa, cryptoKey) {
  if (cachedOAuthToken && Date.now() + 120_000 < cachedOAuthTokenExpMs) {
    return cachedOAuthToken;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const assertion = await signRs256Jwt(
    {
      iss: sa.clientEmail,
      sub: sa.clientEmail,
      aud: GOOGLE_OAUTH_TOKEN_URL,
      scope: 'https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/firebase',
      iat: nowSec,
      exp: nowSec + 3600
    },
    cryptoKey
  );
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion
  });
  const res = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.access_token) {
    throw new Error(json?.error_description || json?.error || `HTTP ${res.status}`);
  }
  cachedOAuthToken = String(json.access_token);
  cachedOAuthTokenExpMs = Date.now() + (Number(json.expires_in) || 3600) * 1000;
  return cachedOAuthToken;
}

async function getCloudRunMetadataCredentials() {
  const headers = { 'Metadata-Flavor': 'Google' };
  const [tokenRes, emailRes] = await Promise.all([
    fetch(`${METADATA_BASE_URL}/instance/service-accounts/default/token`, { headers }),
    fetch(`${METADATA_BASE_URL}/instance/service-accounts/default/email`, { headers })
  ]);
  if (!tokenRes.ok || !emailRes.ok) {
    return null;
  }
  const tokenJson = await tokenRes.json().catch(() => ({}));
  const email = (await emailRes.text()).trim();
  if (!tokenJson?.access_token || !email) return null;
  return { accessToken: String(tokenJson.access_token), clientEmail: email };
}

function parseExpireTimeMillis(token, ttlRaw) {
  const ttlSec = parseFloat(String(ttlRaw || '').replace(/s$/i, ''));
  if (Number.isFinite(ttlSec) && ttlSec > 0) {
    return Date.now() + Math.floor(ttlSec * 1000);
  }
  try {
    const parts = String(token || '').split('.');
    if (parts.length >= 2) {
      const payload = base64UrlDecodeJson(parts[1]);
      if (payload?.exp) return Number(payload.exp) * 1000;
    }
  } catch {
    // Ignore
  }
  return Date.now() + 55 * 60 * 1000;
}

function readRequestBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

const SERVER_ADMIN_EMAILS = ['jeffreythepie@gmail.com', 'jeffrey.ho@hkaa.edu.hk'];
const SERVER_FREE_LITE_LIMIT = 100;
const SERVER_MODEL_MAP = {
  FREE_LITE: 'gemini-2.5-flash-lite',
  FLASH_38: 'gemini-2.5-flash',
  HYDROGEN: 'gemini-2.5-flash',
  NEON: 'gemini-2.5-pro'
};
const DEFAULT_ALLOWED_APPCHECK_ORIGINS = [
  'https://duetodays.com',
  'https://www.duetodays.com',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
];

function getAllowedAppCheckOrigins() {
  const configured = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_APPCHECK_ORIGINS;
}

function serverCurrentCycleKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function normalizeServerAiTier(rawModel) {
  const cleaned = String(rawModel || '').trim().toUpperCase();
  if (!cleaned) return '';
  if (cleaned === 'FREE_LITE' || cleaned === 'FLASH_LITE' || cleaned === 'GEMINI-2.5-FLASH-LITE') {
    return 'FREE_LITE';
  }
  if (cleaned === 'FLASH_38' || cleaned === 'FLASH' || cleaned === 'GEMINI-2.5-FLASH') {
    return 'FLASH_38';
  }
  if (cleaned === 'HYDROGEN') {
    return 'HYDROGEN';
  }
  if (cleaned === 'NEON' || cleaned === 'GEMINI-2.5-PRO') {
    return 'NEON';
  }
  return '';
}

function evaluateServerAiEntitlement({
  email = '',
  emailVerified = false,
  requestedModel = '',
  subscription = null,
  nowMs = Date.now()
}) {
  const tier = normalizeServerAiTier(requestedModel);
  if (!tier) {
    return {
      allowed: false,
      statusCode: 400,
      tier: '',
      geminiModel: '',
      reason: 'Unsupported or unrecognized AI model requested.'
    };
  }
  const geminiModel = SERVER_MODEL_MAP[tier];
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (emailVerified === true && SERVER_ADMIN_EMAILS.includes(normalizedEmail)) {
    return {
      allowed: true,
      statusCode: 200,
      tier,
      geminiModel,
      isAdmin: true,
      consumePatch: null,
      reason: 'Verified administrator access.'
    };
  }

  const sub = subscription && typeof subscription === 'object' ? subscription : null;
  if (tier === 'FREE_LITE') {
    const freeUsed = Math.max(0, Math.floor(Number(sub?.freeLiteUsed || 0)));
    if (freeUsed >= SERVER_FREE_LITE_LIMIT) {
      return {
        allowed: false,
        statusCode: 403,
        tier,
        geminiModel,
        reason: 'Free Flash-Lite allowance has been used up. Upgrade to a paid pack to continue.'
      };
    }
    return {
      allowed: true,
      statusCode: 200,
      tier,
      geminiModel,
      isAdmin: false,
      consumePatch: { mode: 'freeLite', nextFreeLiteUsed: freeUsed + 1 },
      reason: 'Free-tier allowance available.'
    };
  }

  if (!sub) {
    return {
      allowed: false,
      statusCode: 403,
      tier,
      geminiModel,
      reason: `An active paid ${tier} AI subscription is required for this model.`
    };
  }

  const bucketConfig =
    tier === 'NEON'
      ? { limitField: 'neonLimit', usedField: 'neonUsed', expField: 'neonExpiresAtMillis' }
      : tier === 'HYDROGEN'
        ? { limitField: 'hydrogenLimit', usedField: 'hydrogenUsed', expField: 'hydrogenExpiresAtMillis' }
        : { limitField: 'flashLimit', usedField: 'flashUsed', expField: 'flashExpiresAtMillis' };

  const bucketLimit = Math.max(0, Math.floor(Number(sub[bucketConfig.limitField] || 0)));
  const bucketUsed = Math.max(0, Math.floor(Number(sub[bucketConfig.usedField] || 0)));
  const bucketExp = Math.max(0, Math.floor(Number(sub[bucketConfig.expField] || 0)));

  if (bucketLimit > 0 && bucketExp > nowMs) {
    if (bucketUsed >= bucketLimit) {
      return {
        allowed: false,
        statusCode: 403,
        tier,
        geminiModel,
        reason: `${tier} quota has been reached for this period.`
      };
    }
    return {
      allowed: true,
      statusCode: 200,
      tier,
      geminiModel,
      isAdmin: false,
      consumePatch: {
        mode: 'bucket',
        usedField: bucketConfig.usedField,
        nextUsed: bucketUsed + 1,
        nextRequestsUsed: Math.max(0, Math.floor(Number(sub.requestsUsed || 0))) + 1
      },
      reason: 'Active model bucket quota available.'
    };
  }

  // Legacy single-pool subscription check (only if no explicit buckets and not expired)
  const hasBuckets =
    Number(sub.neonLimit || 0) > 0 ||
    Number(sub.hydrogenLimit || 0) > 0 ||
    Number(sub.flashLimit || 0) > 0;
  const legacyPlan = String(sub.plan || '').trim().toUpperCase();
  const legacyExp = Math.max(0, Math.floor(Number(sub.expiresAtMillis || 0)));
  const legacyLimit = Math.max(0, Math.floor(Number(sub.monthlyLimit || 0)));
  const planCoversTier =
    legacyPlan === 'BUNDLE_ALL' ||
    legacyPlan === tier;

  if (!hasBuckets && planCoversTier && legacyLimit > 0 && legacyExp > nowMs) {
    const cycleNow = serverCurrentCycleKey(nowMs);
    const prevCycle = String(sub.cycleKey || '').trim();
    const prevUsed = Math.max(0, Math.floor(Number(sub.requestsUsed || 0)));
    const effectiveUsed = prevCycle === cycleNow ? prevUsed : prevCycle < cycleNow ? 0 : legacyLimit;
    if (effectiveUsed >= legacyLimit) {
      return {
        allowed: false,
        statusCode: 403,
        tier,
        geminiModel,
        reason: 'Monthly AI request quota has been reached.'
      };
    }
    return {
      allowed: true,
      statusCode: 200,
      tier,
      geminiModel,
      isAdmin: false,
      consumePatch: {
        mode: 'legacy',
        cycleKey: cycleNow,
        nextRequestsUsed: effectiveUsed + 1
      },
      reason: 'Active legacy subscription quota available.'
    };
  }

  return {
    allowed: false,
    statusCode: 403,
    tier,
    geminiModel,
    reason: `No active, unexpired paid ${tier} AI quota was found on your account.`
  };
}

function decodeFirestoreRestValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return String(val.timestampValue);
  return null;
}

async function fetchServerFirestoreSubscription(uid, projectId, accessToken, fetchImpl = fetch) {
  const databaseId =
    String(process.env.FIRESTORE_DATABASE_ID || '').trim() ||
    readDatabaseIdFromXml() ||
    (projectId === DUETODAY_DEFAULT_PROJECT_ID
      ? 'ai-studio-android-duetoday-35bd3707-3e5f-4150-9d57-74cf43f3b6eb'
      : '(default)');
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(uid)}/ai_access/subscription`;
  const res = await fetchImpl(docUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore subscription lookup failed (HTTP ${res.status})`);
  }
  const json = await res.json().catch(() => ({}));
  const fields = json?.fields || {};
  const decoded = {};
  for (const [k, v] of Object.entries(fields)) {
    decoded[k] = decodeFirestoreRestValue(v);
  }
  return decoded;
}

async function verifyServerAppCheckAttestation({
  appId,
  body,
  origin,
  clientIp,
  accessToken = '',
  env = process.env,
  fetchImpl = fetch
}) {
  const match = /^1:\d+:(web|android):[a-fA-F0-9]+$/.exec(String(appId || '').trim());
  const platform = match ? match[1] : '';
  if (!platform) {
    return { ok: false, status: 400, error: 'Invalid Firebase appId.' };
  }

  if (platform === 'web') {
    const allowedOrigins = getAllowedAppCheckOrigins();
    if (!origin || !allowedOrigins.includes(origin)) {
      return {
        ok: false,
        status: 403,
        error: 'Web App Check minting requires an allowed Origin header.'
      };
    }
    let expectedHost = '';
    try {
      expectedHost = new URL(origin).hostname.toLowerCase();
    } catch {
      return { ok: false, status: 403, error: 'Invalid Origin header.' };
    }

    const turnstileToken = String(body?.turnstileToken || '').trim();
    const recaptchaToken = String(body?.recaptchaToken || '').trim();

    if (turnstileToken) {
      const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
      if (!secret) {
        return { ok: false, status: 503, error: 'Turnstile attestation verifier is not configured.' };
      }
      const form = new URLSearchParams({ secret, response: turnstileToken });
      if (clientIp && clientIp !== 'unknown') form.set('remoteip', clientIp);
      const r = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const j = await r.json().catch(() => ({}));
      const host = String(j?.hostname || '').trim().toLowerCase();
      if (!r.ok || j?.success !== true || (host && host !== expectedHost)) {
        return { ok: false, status: 403, error: 'Turnstile client attestation failed.' };
      }
      return { ok: true, method: 'turnstile' };
    }

    if (recaptchaToken) {
      const entApiKey = String(env.RECAPTCHA_ENTERPRISE_API_KEY || '').trim();
      const entSiteKey = String(env.RECAPTCHA_ENTERPRISE_SITE_KEY || '').trim();
      const entProjectId = String(env.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
      if (entApiKey && entSiteKey) {
        const assessUrl = `https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(entProjectId)}/assessments?key=${encodeURIComponent(entApiKey)}`;
        const r = await fetchImpl(assessUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: {
              token: recaptchaToken,
              siteKey: entSiteKey,
              expectedAction: String(body?.attestationAction || 'APP_CHECK').slice(0, 64)
            }
          })
        });
        const j = await r.json().catch(() => ({}));
        const props = j?.tokenProperties || {};
        const score = Number(j?.riskAnalysis?.score);
        const tokenHost = String(props?.hostname || '').trim().toLowerCase();
        if (!r.ok || props.valid !== true || !Number.isFinite(score) || score < 0.5 || (tokenHost && tokenHost !== expectedHost)) {
          return { ok: false, status: 403, error: 'reCAPTCHA Enterprise attestation failed.' };
        }
        return { ok: true, method: 'recaptcha_enterprise' };
      }

      const secret = String(env.RECAPTCHA_SECRET_KEY || '').trim();
      if (!secret) {
        return { ok: false, status: 503, error: 'reCAPTCHA attestation verifier is not configured.' };
      }
      const form = new URLSearchParams({ secret, response: recaptchaToken });
      if (clientIp && clientIp !== 'unknown') form.set('remoteip', clientIp);
      const r = await fetchImpl('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const j = await r.json().catch(() => ({}));
      const host = String(j?.hostname || '').trim().toLowerCase();
      const score = j?.score === undefined ? 1 : Number(j.score);
      if (!r.ok || j?.success !== true || !Number.isFinite(score) || score < 0.5 || (host && host !== expectedHost)) {
        return { ok: false, status: 403, error: 'reCAPTCHA attestation failed.' };
      }
      return { ok: true, method: 'recaptcha_v3' };
    }

    return {
      ok: false,
      status: 403,
      error: 'Client attestation token (reCAPTCHA or Turnstile) is required before minting App Check tokens.'
    };
  }

  const integrityToken = String(body?.playIntegrityToken || '').trim();
  if (!integrityToken || integrityToken.length > 16384) {
    return { ok: false, status: 403, error: 'Android Play Integrity attestation token is required.' };
  }
  const packageName = String(env.PLAY_INTEGRITY_PACKAGE_NAME || '').trim();
  if (!packageName || !accessToken) {
    return { ok: false, status: 503, error: 'Android Play Integrity verification is not configured.' };
  }
  const r = await fetchImpl(
    `https://playintegrity.googleapis.com/v1/${encodeURIComponent(packageName)}:decodeIntegrityToken`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ integrity_token: integrityToken })
    }
  );
  const j = await r.json().catch(() => ({}));
  const payload = j?.tokenPayloadExternal || {};
  const reqPkg = String(payload?.requestDetails?.requestPackageName || '').trim();
  const appVerdict = String(payload?.appIntegrity?.appRecognitionVerdict || '').trim();
  const deviceVerdicts = Array.isArray(payload?.deviceIntegrity?.deviceRecognitionVerdict)
    ? payload.deviceIntegrity.deviceRecognitionVerdict
    : [];
  const hasDeviceIntegrity =
    deviceVerdicts.includes('MEETS_DEVICE_INTEGRITY') ||
    deviceVerdicts.includes('MEETS_STRONG_INTEGRITY');
  if (!r.ok || reqPkg !== packageName || appVerdict !== 'PLAY_RECOGNIZED' || !hasDeviceIntegrity) {
    return { ok: false, status: 403, error: 'Android Play Integrity verification failed.' };
  }
  return { ok: true, method: 'play_integrity' };
}

async function resolveServerGoogleAccessToken(projectId) {
  const sa = parseServiceAccountFromEnv();
  if (sa) {
    const cryptoKey = await importServiceAccountPrivateKey(sa);
    const accessToken = await getServiceAccountAccessToken(sa, cryptoKey);
    return { accessToken, targetProjectId: sa.projectId, sa, cryptoKey };
  }
  const meta = await getCloudRunMetadataCredentials().catch(() => null);
  if (!meta) return null;
  return { accessToken: meta.accessToken, targetProjectId: projectId, meta };
}

async function handleServerAiGenerateRequest(req, res) {
  const clientIp = extractClientIp(req);
  const ipLimit = checkRateLimit(`ai:ip:${clientIp}`, RATE_LIMITS.appcheckIp.limit);
  if (!ipLimit.allowed) {
    sendJson(res, 429, { error: 'Too many AI requests. Please try again shortly.' }, false, {
      'Retry-After': String(ipLimit.retryAfterSec)
    });
    return;
  }

  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    sendJson(res, 401, { error: 'Sign in with Google before using Gemini AI.' });
    return;
  }
  const firebaseIdToken = authHeader.slice('Bearer '.length).trim();

  let body;
  try {
    body = JSON.parse(await readRequestBody(req, 256 * 1024));
  } catch {
    sendJson(res, 400, { error: 'Request body must be valid JSON.' });
    return;
  }

  const projectId = String(process.env.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
  let verified;
  try {
    verified = await verifyFirebaseIdToken(firebaseIdToken, projectId);
  } catch (err) {
    sendJson(res, 401, { error: `Unauthorized: ${err.message}` });
    return;
  }

  const uidLimit = checkRateLimit(`ai:uid:${verified.uid}`, RATE_LIMITS.appcheckUid.limit);
  if (!uidLimit.allowed) {
    sendJson(res, 429, { error: 'Too many AI requests for this account.' }, false, {
      'Retry-After': String(uidLimit.retryAfterSec)
    });
    return;
  }

  const creds = await resolveServerGoogleAccessToken(projectId);
  if (!creds) {
    sendJson(res, 503, { error: 'Server-side AI entitlement verification credentials are not configured.' });
    return;
  }

  let subscription = null;
  try {
    subscription = await fetchServerFirestoreSubscription(
      verified.uid,
      creds.targetProjectId,
      creds.accessToken
    );
  } catch (err) {
    sendJson(res, 502, { error: `Could not verify AI subscription status: ${err.message}` });
    return;
  }

  const entitlement = evaluateServerAiEntitlement({
    email: verified.email,
    emailVerified: verified.emailVerified,
    requestedModel: body?.modelTier || body?.model || '',
    subscription,
    nowMs: Date.now()
  });
  if (!entitlement.allowed) {
    sendJson(res, entitlement.statusCode || 403, { error: entitlement.reason });
    return;
  }

  const geminiApiKey = String(process.env.GEMINI_SERVER_API_KEY || '').trim();
  if (!geminiApiKey) {
    sendJson(res, 503, { error: 'Server-side Gemini upstream is not configured.' });
    return;
  }

  const contents = Array.isArray(body?.contents) ? body.contents : null;
  if (!contents || contents.length === 0) {
    sendJson(res, 400, { error: 'Request must include non-empty contents.' });
    return;
  }

  // Deduct quota server-side before invoking Gemini upstream for non-admin accounts
  if (!entitlement.isAdmin && entitlement.consumePatch) {
    try {
      const databaseId =
        String(process.env.FIRESTORE_DATABASE_ID || '').trim() ||
        readDatabaseIdFromXml() ||
        (creds.targetProjectId === DUETODAY_DEFAULT_PROJECT_ID
          ? 'ai-studio-android-duetoday-35bd3707-3e5f-4150-9d57-74cf43f3b6eb'
          : '(default)');
      const docName = `projects/${creds.targetProjectId}/databases/${databaseId}/documents/users/${verified.uid}/ai_access/subscription`;
      const patch = entitlement.consumePatch;
      const fields = {};
      const fieldPaths = [];
      if (patch.mode === 'freeLite') {
        fields.freeLiteUsed = { integerValue: String(patch.nextFreeLiteUsed) };
        fieldPaths.push('freeLiteUsed');
        if (!subscription) {
          fields.userId = { stringValue: verified.uid };
          fields.email = { stringValue: verified.email || '' };
          fields.displayName = { stringValue: '' };
          fields.plan = { stringValue: 'NONE' };
          fields.monthlyLimit = { integerValue: '0' };
          fields.requestsUsed = { integerValue: '0' };
          fields.cycleKey = { stringValue: serverCurrentCycleKey() };
          fields.expiresAtMillis = { integerValue: '0' };
          fields.approvedBy = { stringValue: 'free-tier' };
          fieldPaths.push('userId', 'email', 'displayName', 'plan', 'monthlyLimit', 'requestsUsed', 'cycleKey', 'expiresAtMillis', 'approvedBy');
        }
      } else if (patch.mode === 'bucket') {
        fields[patch.usedField] = { integerValue: String(patch.nextUsed) };
        fields.requestsUsed = { integerValue: String(patch.nextRequestsUsed) };
        fieldPaths.push(patch.usedField, 'requestsUsed');
      } else if (patch.mode === 'legacy') {
        fields.cycleKey = { stringValue: patch.cycleKey };
        fields.requestsUsed = { integerValue: String(patch.nextRequestsUsed) };
        fieldPaths.push('cycleKey', 'requestsUsed');
      }
      const nowIso = new Date().toISOString();
      fields.updatedAt = { timestampValue: nowIso };
      fieldPaths.push('updatedAt');
      if (!subscription) {
        fields.createdAt = { timestampValue: nowIso };
        fieldPaths.push('createdAt');
      }
      const maskParams = fieldPaths.map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`).join('&');
      const patchUrl = `https://firestore.googleapis.com/v1/${docName}?${maskParams}`;
      const patchRes = await fetch(patchUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ fields })
      });
      if (!patchRes.ok) {
        sendJson(res, 502, { error: `Failed to record server AI quota usage (HTTP ${patchRes.status}).` });
        return;
      }
    } catch (err) {
      sendJson(res, 502, { error: `Quota accounting error: ${err.message}` });
      return;
    }
  }

  try {
    const upstreamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(entitlement.geminiModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        ...(body?.systemInstruction ? { systemInstruction: body.systemInstruction } : {}),
        ...(body?.generationConfig ? { generationConfig: body.generationConfig } : {})
      })
    });
    const upstreamJson = await upstreamRes.json().catch(() => ({}));
    if (!upstreamRes.ok) {
      sendJson(res, upstreamRes.status, {
        error: upstreamJson?.error?.message || `Gemini API returned HTTP ${upstreamRes.status}`
      });
      return;
    }
    sendJson(res, 200, {
      tier: entitlement.tier,
      model: entitlement.geminiModel,
      response: upstreamJson
    });
  } catch (err) {
    sendJson(res, 502, { error: `Gemini upstream error: ${err.message}` });
  }
}

async function handleAppCheckTokenProxy(req, res) {
  const clientIp = extractClientIp(req);
  const ipLimit = checkRateLimit(`appcheck:ip:${clientIp}`, RATE_LIMITS.appcheckIp.limit);
  if (!ipLimit.allowed) {
    sendJson(res, 429, { error: 'Too many token requests. Please try again shortly.' }, false, {
      'Retry-After': String(ipLimit.retryAfterSec)
    });
    return;
  }

  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    sendJson(res, 401, { error: 'Missing Firebase Auth Bearer token.' });
    return;
  }
  const firebaseIdToken = authHeader.slice('Bearer '.length).trim();

  let body;
  try {
    body = JSON.parse(await readRequestBody(req, 16384));
  } catch {
    sendJson(res, 400, { error: 'Request body must be valid JSON.' });
    return;
  }

  const projectId = String(process.env.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
  const appId = String(body?.appId || '').trim();
  if (!isAllowedFirebaseAppId(appId, projectId)) {
    sendJson(res, 400, { error: 'Invalid or disallowed Firebase appId.' });
    return;
  }

  let verified;
  try {
    verified = await verifyFirebaseIdToken(firebaseIdToken, projectId);
  } catch (err) {
    sendJson(res, 401, { error: `Unauthorized: ${err.message}` });
    return;
  }

  const uidLimit = checkRateLimit(`appcheck:uid:${verified.uid}`, RATE_LIMITS.appcheckUid.limit);
  if (!uidLimit.allowed) {
    sendJson(res, 429, { error: 'Too many token requests for this account.' }, false, {
      'Retry-After': String(uidLimit.retryAfterSec)
    });
    return;
  }

  try {
    const creds = await resolveServerGoogleAccessToken(projectId);
    if (!creds) {
      sendJson(res, 503, { error: 'App Check custom signing credentials not configured on server.' });
      return;
    }

    const origin = String(req.headers.origin || '').trim();
    const attestation = await verifyServerAppCheckAttestation({
      appId,
      body,
      origin,
      clientIp,
      accessToken: creds.accessToken
    });
    if (!attestation.ok) {
      sendJson(res, attestation.status || 403, { error: attestation.error });
      return;
    }

    // Server-side AI model entitlement check before minting AI-capable App Check tokens
    if (body?.requestedModel) {
      const subscription = await fetchServerFirestoreSubscription(
        verified.uid,
        creds.targetProjectId,
        creds.accessToken
      );
      const entitlement = evaluateServerAiEntitlement({
        email: verified.email,
        emailVerified: verified.emailVerified,
        requestedModel: body.requestedModel,
        subscription,
        nowMs: Date.now()
      });
      if (!entitlement.allowed) {
        sendJson(res, entitlement.statusCode || 403, { error: entitlement.reason });
        return;
      }
    }

    let customToken = '';
    const nowSec = Math.floor(Date.now() / 1000);
    if (creds.sa && creds.cryptoKey) {
      customToken = await signRs256Jwt(
        {
          iss: creds.sa.clientEmail,
          sub: creds.sa.clientEmail,
          aud: FIREBASE_APP_CHECK_AUDIENCE,
          iat: nowSec,
          exp: nowSec + 300,
          app_id: appId
        },
        creds.cryptoKey
      );
    } else if (creds.meta) {
      const signUrl = `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(creds.meta.clientEmail)}:signJwt`;
      const jwtPayload = JSON.stringify({
        iss: creds.meta.clientEmail,
        sub: creds.meta.clientEmail,
        aud: FIREBASE_APP_CHECK_AUDIENCE,
        iat: nowSec,
        exp: nowSec + 300,
        app_id: appId
      });
      const signRes = await fetch(signUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ payload: jwtPayload })
      });
      const signJson = await signRes.json().catch(() => ({}));
      if (!signRes.ok || !signJson?.signedJwt) {
        sendJson(res, 503, {
          error: signJson?.error?.message || `IAM signJwt unavailable (HTTP ${signRes.status})`
        });
        return;
      }
      customToken = String(signJson.signedJwt);
    }

    const safeProjectId = encodeURIComponent(creds.targetProjectId);
    const safeAppId = encodeURIComponent(appId).replace(/%3A/gi, ':');
    const exchangeUrl = `https://firebaseappcheck.googleapis.com/v1/projects/${safeProjectId}/apps/${safeAppId}:exchangeCustomToken`;
    const exchangeRes = await fetch(exchangeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ customToken })
    });
    const exchangeJson = await exchangeRes.json().catch(() => ({}));
    if (!exchangeRes.ok || !exchangeJson?.token) {
      sendJson(res, 502, {
        error: exchangeJson?.error?.message || `App Check exchange failed (HTTP ${exchangeRes.status})`
      });
      return;
    }

    const token = String(exchangeJson.token).trim();
    const ttl = String(exchangeJson.ttl || '3600s');
    const expireTimeMillis = parseExpireTimeMillis(token, ttl);
    sendJson(res, 200, { token, ttl, expireTimeMillis });
  } catch (err) {
    sendJson(res, 500, { error: `App Check minting error: ${err.message}` });
  }
}

async function handleCanvasProxyRequest(req, res, subPathname, search, method) {
  const isHead = method === 'HEAD';

  if (subPathname === '/health') {
    sendJson(
      res,
      200,
      {
        ok: true,
        service: 'duetoday-cloudrun-canvas-proxy',
        canvasAuthHeader: true,
        allowedCanvasHosts: getAllowedCanvasHosts()
      },
      isHead
    );
    return;
  }

  if (subPathname === '/appcheck-token') {
    if (method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /appcheck-token.' });
      return;
    }
    await handleAppCheckTokenProxy(req, res);
    return;
  }

  if (subPathname === '/ai/generate') {
    if (method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /ai/generate.' });
      return;
    }
    await handleServerAiGenerateRequest(req, res);
    return;
  }

  if (method !== 'GET') {
    sendJson(res, 405, { error: 'Only GET requests are allowed for Canvas proxy routes.' });
    return;
  }

  if (subPathname.length > MAX_CANVAS_PATH_LENGTH || String(search || '').length > MAX_CANVAS_QUERY_LENGTH) {
    sendJson(res, 414, { error: 'Request URL exceeds allowed length.' });
    return;
  }

  if (hasDisallowedQueryToken(search)) {
    sendJson(res, 400, {
      error: 'Pass Canvas credentials in the Authorization header, never in URL query parameters.'
    });
    return;
  }

  const clientIp = extractClientIp(req);
  const ipLimit = checkRateLimit(`canvas:ip:${clientIp}`, RATE_LIMITS.canvasIp.limit);
  if (!ipLimit.allowed) {
    sendJson(res, 429, { error: 'Too many Canvas sync requests. Please wait a moment.' }, false, {
      'Retry-After': String(ipLimit.retryAfterSec)
    });
    return;
  }

  const firebaseAuthHeader = String(req.headers['x-firebase-auth'] || '').trim();
  const firebaseIdToken = firebaseAuthHeader.startsWith('Bearer ')
    ? firebaseAuthHeader.slice('Bearer '.length).trim()
    : firebaseAuthHeader;
  if (!firebaseIdToken || firebaseIdToken.length < 20) {
    sendJson(res, 401, { error: 'Sign in to DueToday before syncing Canvas.' });
    return;
  }

  const expectedProjectId = String(process.env.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
  let verified;
  try {
    verified = await verifyFirebaseIdToken(firebaseIdToken, expectedProjectId);
  } catch (err) {
    sendJson(res, 401, { error: `Firebase sign-in verification failed: ${err.message}` });
    return;
  }

  const uidLimit = checkRateLimit(`canvas:uid:${verified.uid}`, RATE_LIMITS.canvasUid.limit);
  if (!uidLimit.allowed) {
    sendJson(res, 429, { error: 'Too many Canvas sync requests for this account.' }, false, {
      'Retry-After': String(uidLimit.retryAfterSec)
    });
    return;
  }

  const canvasHost = String(req.headers['x-canvas-host'] || '').trim().toLowerCase();
  if (!isAllowedCanvasHost(canvasHost)) {
    sendJson(res, 403, { error: `Canvas host "${canvasHost || 'missing'}" is not on the approved school allowlist.` });
    return;
  }

  const pathAllowed = ALLOWED_CANVAS_PATH_PATTERNS.some((rx) => rx.test(subPathname));
  if (!pathAllowed) {
    sendJson(res, 403, { error: 'Endpoint path is not allowlisted.' });
    return;
  }

  const isFileDownload = isCanvasFileDownloadPath(subPathname);
  const maxResponseBytes = isFileDownload ? MAX_CANVAS_FILE_DOWNLOAD_BYTES : MAX_CANVAS_RESPONSE_BYTES;
  const targetUrl = `https://${canvasHost}${subPathname}${search || ''}`;
  const forwardHeaders = {
    Accept: String(req.headers.accept || (isFileDownload ? '*/*' : 'application/json')),
    'Cache-Control': 'no-cache, no-store',
    'User-Agent': 'DueToday-Planner/1.0 (+https://duetodays.com/)'
  };
  const auth = String(req.headers.authorization || '').trim();
  if (auth && auth.startsWith('Bearer ')) {
    forwardHeaders.Authorization = auth;
  }

  try {
    let currentUrl = targetUrl;
    let hasLeftCanvasHost = false;
    let canSendAuth = Boolean(forwardHeaders.Authorization);
    let upstream = null;
    let hops = 0;

    while (true) {
      // Security invariant: NEVER forward the student's Canvas Authorization token on file download redirects to external hosts or verifier hops.
      const hopHeaders = {
        Accept: forwardHeaders.Accept,
        'Cache-Control': 'no-cache, no-store',
        'User-Agent': forwardHeaders['User-Agent']
      };
      if (canSendAuth && !hasLeftCanvasHost && forwardHeaders.Authorization) {
        hopHeaders.Authorization = forwardHeaders.Authorization;
      }

      upstream = await fetch(currentUrl, {
        method: 'GET',
        headers: hopHeaders,
        redirect: 'manual',
        signal: AbortSignal.timeout(CANVAS_UPSTREAM_TIMEOUT_MS)
      });

      if (!CANVAS_REDIRECT_STATUSES.has(upstream.status)) {
        break;
      }

      if (hops >= MAX_CANVAS_REDIRECT_HOPS) {
        await upstream.body?.cancel?.().catch(() => {});
        sendJson(res, 502, { error: 'Too many Canvas redirects while downloading file.' });
        return;
      }

      const location = upstream.headers.get('location') || '';
      await upstream.body?.cancel?.().catch(() => {});
      if (!location.trim()) {
        sendJson(res, 502, { error: 'Invalid Canvas redirect response.' });
        return;
      }

      let redirected;
      try {
        redirected = new URL(location, currentUrl);
      } catch {
        sendJson(res, 502, { error: 'Invalid Canvas redirect response.' });
        return;
      }

      const redirectHost = redirected.hostname.toLowerCase();
      if (redirected.protocol !== 'https:') {
        sendJson(res, 502, { error: 'Blocked insecure Canvas redirect.' });
        return;
      }

      if (redirectHost === canvasHost && /^\/login\b/i.test(redirected.pathname)) {
        sendJson(res, 401, {
          error: 'Canvas could not authorize this file download. Check your access token or open the file in Canvas.'
        });
        return;
      }

      const sameHostAllowed =
        redirectHost === canvasHost &&
        (ALLOWED_CANVAS_PATH_PATTERNS.some((rx) => rx.test(redirected.pathname)) ||
          (isFileDownload && SAME_HOST_FILE_DOWNLOAD_PATH_RE.test(redirected.pathname))) &&
        !hasDisallowedQueryToken(redirected.search);
      const signedFileCdnAllowed =
        isFileDownload &&
        redirectHost !== canvasHost &&
        isAllowedCanvasFileCdnUrl(redirected, canvasHost) &&
        !redirectLeaksCanvasToken(redirected.searchParams, auth);

      if (!sameHostAllowed && !signedFileCdnAllowed) {
        sendJson(res, 502, { error: 'Blocked cross-domain Canvas redirect.' });
        return;
      }

      if (redirectHost !== canvasHost) {
        hasLeftCanvasHost = true;
        canSendAuth = false;
      } else if (isFileDownload && redirected.searchParams.has('verifier')) {
        canSendAuth = false;
      }

      currentUrl = redirected.toString();
      hops += 1;
    }

    const declaredLen = Number(upstream.headers.get('content-length') || 0);
    if (Number.isFinite(declaredLen) && declaredLen > maxResponseBytes) {
      await upstream.body?.cancel?.().catch(() => {});
      sendJson(res, 502, { error: 'Canvas response exceeded maximum allowed size.' });
      return;
    }

    const contentEncoding = upstream.headers.get('content-encoding');
    const outHeaders = {
      'Content-Type': upstream.headers.get('content-type') || (isFileDownload ? 'application/octet-stream' : 'application/json; charset=utf-8'),
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Vary: 'Origin, Authorization, X-Canvas-Host, X-Firebase-Auth',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    };
    const contentDisp = upstream.headers.get('content-disposition');
    if (isFileDownload && contentDisp) {
      outHeaders['Content-Disposition'] = contentDisp;
    }

    if (isFileDownload && upstream.ok && upstream.body && typeof upstream.body.getReader === 'function') {
      if (!contentEncoding && Number.isFinite(declaredLen) && declaredLen > 0) {
        outHeaders['Content-Length'] = declaredLen;
      }
      res.writeHead(upstream.status, outHeaders);
      res.flushHeaders?.();
      const reader = upstream.body.getReader();
      let totalSent = 0;
      try {
        while (true) {
          if (res.destroyed) {
            await reader.cancel().catch(() => {});
            break;
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          totalSent += value.byteLength;
          if (totalSent > maxResponseBytes) {
            await reader.cancel().catch(() => {});
            if (!res.writableEnded) res.destroy(new Error('Canvas response exceeded maximum allowed size.'));
            return;
          }
          if (!res.write(Buffer.from(value)) && !res.destroyed) {
            await new Promise((resolve) => {
              const onDone = () => {
                res.off('drain', onDone);
                res.off('close', onDone);
                resolve();
              };
              res.once('drain', onDone);
              res.once('close', onDone);
            });
          }
        }
        if (!res.writableEnded) res.end();
      } catch {
        await reader.cancel().catch(() => {});
        if (!res.writableEnded) res.destroy();
      }
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > maxResponseBytes) {
      sendJson(res, 502, { error: 'Canvas response exceeded maximum allowed size.' });
      return;
    }

    outHeaders['Content-Length'] = buf.length;
    res.writeHead(upstream.status, outHeaders);
    res.end(buf);
  } catch (err) {
    sendJson(res, 502, { error: `Could not reach ${canvasHost}: ${err.message}` });
  }
}

function readDatabaseIdFromXml() {
  try {
    const xmlPath = path.resolve(__dirname, 'app', 'src', 'main', 'res', 'values', 'firebase_applet_config.xml');
    if (!fs.existsSync(xmlPath)) return '';
    const xml = fs.readFileSync(xmlPath, 'utf-8');
    const match = xml.match(/name="firestore_database_id"[^>]*>([^<]+)</);
    const dbId = match ? match[1].trim() : '';
    return dbId === '(default)' ? '' : dbId;
  } catch {
    return '';
  }
}

function buildFirebaseWebConfig() {
  const staticPath = path.join(WEB_ROOT, 'firebase-config.json');
  if (fs.existsSync(staticPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(staticPath, 'utf-8'));
      if (parsed && parsed.apiKey && parsed.projectId) {
        return {
          ...parsed,
          canvasProxyUrl: process.env.CANVAS_PROXY_URL || '/canvas-proxy',
          appCheckWorkerUrl: process.env.APP_CHECK_WORKER_URL || '/canvas-proxy'
        };
      }
    } catch {
      // Fall through to applet config
    }
  }

  try {
    const appletConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(appletConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(appletConfigPath, 'utf-8'));
      if (parsed && parsed.apiKey && parsed.projectId) {
        const isProdProject = parsed.projectId === DUETODAY_DEFAULT_PROJECT_ID;
        const resolvedDbId =
          (process.env.FIRESTORE_DATABASE_ID || '').trim() ||
          readDatabaseIdFromXml() ||
          (isProdProject
            ? 'ai-studio-android-duetoday-35bd3707-3e5f-4150-9d57-74cf43f3b6eb'
            : parsed.firestoreDatabaseId || parsed.databaseId || '');
        const defaultWebAppId = isProdProject ? '1:657237958495:web:4a1b433d3a59917ebd60ea' : '';
        const defaultRecaptchaEnterpriseKey = isProdProject
          ? '6LdC5UMuAAAAAMbjVkR4_AnJxxZirobLebtam8-p'
          : '';
        return {
          apiKey: (process.env.FIREBASE_WEB_API_KEY || '').trim() || parsed.apiKey,
          authDomain: parsed.authDomain || `${parsed.projectId}.firebaseapp.com`,
          projectId: parsed.projectId,
          storageBucket: parsed.storageBucket || '',
          messagingSenderId: parsed.messagingSenderId || '',
          appId: parsed.appId || '',
          webAppId:
            (process.env.FIREBASE_WEB_APP_ID || '').trim() ||
            parsed.webAppId ||
            defaultWebAppId ||
            parsed.appId ||
            '',
          recaptchaSiteKey: (process.env.RECAPTCHA_V3_SITE_KEY || '').trim() || parsed.recaptchaSiteKey || '',
          recaptchaEnterpriseSiteKey:
            (process.env.RECAPTCHA_ENTERPRISE_SITE_KEY || '').trim() || defaultRecaptchaEnterpriseKey,
          databaseId: resolvedDbId === '(default)' ? '' : resolvedDbId,
          canvasProxyUrl: process.env.CANVAS_PROXY_URL || '/canvas-proxy',
          appCheckWorkerUrl: process.env.APP_CHECK_WORKER_URL || '/canvas-proxy'
        };
      }
    }
  } catch {
    // Ignore malformed local config
  }

  return {};
}

function sendJson(res, statusCode, payload, isHead = false, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
    Vary: 'Origin, Authorization, X-Canvas-Host, X-Firebase-Auth',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(isHead ? undefined : body);
}

function serveFile(res, filePath, isHead = false) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  });
  if (isHead) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

function buildSafeCanonicalServerRedirect(rawPathname = '/', rawSearch = '') {
  const str = String(rawPathname || '/').trim();
  let cleanPath = '/';
  if (
    str &&
    str.length <= 512 &&
    str.startsWith('/') &&
    !str.startsWith('//') &&
    !/[\r\n\t\\]/.test(str) &&
    !/^\/+[a-z][a-z0-9+.-]*:/i.test(str) &&
    !/%2f|%5c|%252f|%255c|%00|%0a|%0d/i.test(str) &&
    !str.split('/').some((seg) => seg === '..' || seg === '.')
  ) {
    const collapsed = str.replace(/\/{2,}/g, '/');
    cleanPath = collapsed === '/index.html' ? '/' : collapsed;
  }
  const safeSearch =
    typeof rawSearch === 'string' && rawSearch.startsWith('?') && !/[\r\n]/.test(rawSearch)
      ? rawSearch
      : '';
  const location = `https://duetodays.com${cleanPath}${safeSearch}`;
  try {
    const parsed = new URL(location);
    if (parsed.origin !== 'https://duetodays.com') {
      return 'https://duetodays.com/';
    }
  } catch {
    return 'https://duetodays.com/';
  }
  return location;
}

const server = http.createServer(async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();

  let parsedUrl;
  let pathname;
  try {
    parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostNoPort = rawHost.replace(/:\d+$/, '');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  // Enforce canonical https://duetodays.com for www or plain-HTTP requests (never affects localhost or *.run.app previews)
  if (
    pathname !== '/canvas-proxy' &&
    !pathname.startsWith('/canvas-proxy/') &&
    (hostNoPort === 'www.duetodays.com' || (hostNoPort === 'duetodays.com' && forwardedProto === 'http'))
  ) {
    const location = buildSafeCanonicalServerRedirect(parsedUrl.pathname, parsedUrl.search);
    res.writeHead(301, {
      Location: location,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    });
    res.end();
    return;
  }

  // Same-origin hardened Canvas LMS & App Check proxy for Cloud Run / custom domain
  if (pathname === '/canvas-proxy' || pathname.startsWith('/canvas-proxy/')) {
    const subPathname = pathname.slice('/canvas-proxy'.length) || '/';
    try {
      await handleCanvasProxyRequest(req, res, subPathname, parsedUrl.search, method);
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err?.message || 'Proxy error.' });
      }
    }
    return;
  }

  // Server-enforced AI generation proxy endpoint
  if (pathname === '/api/ai/generate') {
    if (method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST for /api/ai/generate.' });
      return;
    }
    try {
      await handleServerAiGenerateRequest(req, res);
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err?.message || 'AI proxy error.' });
      }
    }
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }
  const isHead = method === 'HEAD';

  if (pathname === '/firebase-config.json') {
    sendJson(res, 200, buildFirebaseWebConfig(), isHead);
    return;
  }

  if (pathname === '/web-version.json') {
    const forceRefresh = parsedUrl.searchParams.has('t') || parsedUrl.searchParams.has('refresh');
    const resolvedVer = await resolveWebVersionInfo(forceRefresh);
    sendJson(res, 200, resolvedVer, isHead);
    return;
  }

  if (pathname === '/sw.js') {
    const swPath = path.join(WEB_ROOT, 'sw.js');
    if (fs.existsSync(swPath)) {
      try {
        let swBody = fs.readFileSync(swPath, 'utf8');
        const resolvedVer = await resolveWebVersionInfo(false);
        const safeCacheName =
          typeof resolvedVer?.swCacheName === 'string' && /^[a-z0-9._-]{4,64}$/i.test(resolvedVer.swCacheName)
            ? resolvedVer.swCacheName
            : '';
        if (safeCacheName) {
          const existingMatch = swBody.match(/const\s+CACHE_NAME\s*=\s*'([^']*)'/);
          const existingVerMatch = existingMatch ? existingMatch[1].match(/v(\d+)$/i) : null;
          const incomingVerMatch = safeCacheName.match(/v(\d+)$/i);
          const existingVer = existingVerMatch ? Number(existingVerMatch[1]) : 0;
          const incomingVer = incomingVerMatch ? Number(incomingVerMatch[1]) : 0;
          if (!existingVer || incomingVer >= existingVer) {
            swBody = swBody.replace(/(const\s+CACHE_NAME\s*=\s*')[^']*(')/, `$1${safeCacheName}$2`);
          }
        }
        const buf = Buffer.from(swBody, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Content-Length': buf.length,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
        });
        res.end(isHead ? undefined : buf);
        return;
      } catch {
        // Fall through to static file serving
      }
    }
  }

  const normalizedRel = pathname === '/' ? '/index.html' : pathname;
  const segments = normalizedRel.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.') || seg.includes('\0'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const candidatePath = path.resolve(WEB_ROOT, `.${normalizedRel}`);
  if (candidatePath !== WEB_ROOT && !candidatePath.startsWith(WEB_ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let fileToServe = null;
  try {
    if (fs.existsSync(candidatePath)) {
      const stat = fs.statSync(candidatePath);
      if (stat.isFile()) {
        fileToServe = candidatePath;
      } else if (stat.isDirectory()) {
        const indexInDir = path.join(candidatePath, 'index.html');
        if (fs.existsSync(indexInDir) && fs.statSync(indexInDir).isFile()) {
          fileToServe = indexInDir;
        }
      }
    }
  } catch {
    fileToServe = null;
  }

  if (!fileToServe) {
    const hasExtension = Boolean(path.extname(normalizedRel));
    const acceptsHtml = String(req.headers.accept || '').includes('text/html');
    const fallbackIndex = path.join(WEB_ROOT, 'index.html');
    if (!hasExtension && acceptsHtml && fs.existsSync(fallbackIndex)) {
      fileToServe = fallbackIndex;
    }
  }

  if (!fileToServe && pathname === '/downloads/build-info.json') {
    const upstreamBuildInfo = await fetchUpstreamBuildInfo();
    if (upstreamBuildInfo) {
      sendJson(res, 200, upstreamBuildInfo, isHead);
      return;
    }
  }

  if (!fileToServe && pathname.startsWith('/downloads/')) {
    const apkFile = pathname.slice('/downloads/'.length);
    if (SAFE_APK_FILENAME_RE.test(apkFile)) {
      const targetUrl = `${getDownloadsUpstreamBase()}/downloads/${apkFile}`;
      res.writeHead(302, {
        Location: targetUrl,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end();
      return;
    }
  }

  if (!fileToServe) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    res.end('Not Found');
    return;
  }

  if (fileToServe === path.join(WEB_ROOT, 'index.html')) {
    try {
      let html = fs.readFileSync(fileToServe, 'utf8');
      const resolvedVer = await resolveWebVersionInfo(false);
      if (typeof resolvedVer?.version === 'string' && /^v\d+$/.test(resolvedVer.version)) {
        html = html.replace(
          /(<meta\s+name="duetoday-web-version"\s+content=")[^"]*("\s*\/?>)/i,
          `$1${resolvedVer.version}$2`
        );
      }
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': buf.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
      });
      res.end(isHead ? undefined : buf);
      return;
    } catch {
      // Fall through to standard static serving
    }
  }

  serveFile(res, fileToServe, isHead);
});

server.on('error', (err) => {
  console.error(`DueToday web server failed to listen on http://${HOST}:${PORT}:`, err);
  process.exit(1);
});

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  server.listen(PORT, HOST, () => {
    console.log(`DueToday web server listening on http://${HOST}:${PORT}`);
  });

  function shutdown() {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export {
  server,
  buildSafeCanonicalServerRedirect,
  extractClientIp,
  checkRateLimit,
  resetRateLimitsForTest,
  hasDisallowedQueryToken,
  isAllowedCanvasHost,
  isAllowedFirebaseAppId,
  verifyFirebaseIdToken,
  verifyServerAppCheckAttestation,
  evaluateServerAiEntitlement,
  normalizeServerAiTier
};
