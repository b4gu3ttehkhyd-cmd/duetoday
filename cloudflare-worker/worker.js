/**
 * DueToday — Secure Canvas LMS Read-Only CORS Proxy & Firebase App Check Custom Provider (Cloudflare Worker)
 *
 * Deploy on https://dash.cloudflare.com -> Workers & Pages -> duetoday-canvas-proxy:
 *   1. Paste this file into worker.js and click Deploy.
 *   2. Under Settings -> Variables and Secrets, add a Secret named:
 *        FIREBASE_SERVICE_ACCOUNT_JSON
 *      whose value is the full contents of the Firebase Admin SDK private key JSON
 *      downloaded from Firebase Console -> Project Settings -> Service accounts.
 *
 * Security guarantees:
 * - Canvas proxy routes are strictly GET/OPTIONS, path-allowlisted, and public-host validated.
 * - POST /appcheck-token cryptographically verifies the caller's Firebase Auth ID token
 *   against Google's official JWKS public keys (aud/iss/exp/RS256 signature) and restricts
 *   appId to DueToday's registered Firebase project before minting an App Check token.
 * - Service account credentials are read strictly from Worker Secrets (env) and never logged.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://b4gu3ttehkhyd-cmd.github.io',
  'https://duetoday-657237958495.europe-west1.run.app',
  'https://duetodays.com',
  'https://www.duetodays.com',
  'https://duetoday.ai.studio'
];

const DEFAULT_ALLOWED_CANVAS_HOSTS = [
  'hkaa.instructure.com'
];

const ALLOWED_PATH_PATTERNS = [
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

const FILE_DOWNLOAD_PATH_PATTERNS = [
  /^\/courses\/\d+\/files\/\d+\/download$/,
  /^\/files\/\d+\/download$/
];

const CANVAS_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_CANVAS_REDIRECT_HOPS = 5;
const SAME_HOST_FILE_DOWNLOAD_PATH_RE = /^\/(?:(?:courses|users|groups|accounts)\/\d+\/)?files\/\d+\/download$/;
const S3_ENDPOINT_HOST_RE = /^s3(?:-accelerate)?(?:\.dualstack)?(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/;
const INSTRUCTURE_S3_BUCKET_PATH_RE = /^\/(?:instructure-uploads|inst-fs|canvas-[a-z0-9-]*uploads|notorious-prod)[a-z0-9-]*\//i;

function isCanvasFileDownloadPath(pathname) {
  return FILE_DOWNLOAD_PATH_PATTERNS.some((rx) => rx.test(String(pathname || '')));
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

const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIREBASE_APP_CHECK_AUDIENCE =
  'https://firebaseappcheck.googleapis.com/google.firebase.appcheck.v1.TokenExchangeService';
const DUETODAY_DEFAULT_PROJECT_ID = 'gen-lang-client-0478206806';
const DUETODAY_DEFAULT_PROJECT_NUMBER = '657237958495';

const MAX_JWT_LENGTH = 8192;
const MAX_PATH_LENGTH = 512;
const MAX_QUERY_LENGTH = 2048;
const MAX_APPCHECK_BODY_BYTES = 4096;
const CANVAS_UPSTREAM_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_RATE_BUCKETS = 2048;
const RATE_LIMITS = {
  appcheckIp: { limit: 30, windowMs: RATE_LIMIT_WINDOW_MS },
  appcheckUid: { limit: 20, windowMs: RATE_LIMIT_WINDOW_MS },
  canvasIp: { limit: 180, windowMs: RATE_LIMIT_WINDOW_MS },
  canvasUid: { limit: 120, windowMs: RATE_LIMIT_WINDOW_MS },
  assistantManageIp: { limit: 20, windowMs: RATE_LIMIT_WINDOW_MS },
  assistantManageUid: { limit: 10, windowMs: RATE_LIMIT_WINDOW_MS },
  assistantReadIp: { limit: 60, windowMs: RATE_LIMIT_WINDOW_MS },
  assistantReadKey: { limit: 30, windowMs: RATE_LIMIT_WINDOW_MS },
  assistantInvalidIp: { limit: 15, windowMs: RATE_LIMIT_WINDOW_MS }
};

// In-memory isolate caches (safe to lose on cold start)
let cachedJwks = null;
let cachedJwksExpiresAtMs = 0;
let cachedSaFingerprint = '';
let cachedSaCryptoKey = null;
let cachedOAuthToken = '';
let cachedOAuthTokenExpMs = 0;
const rateLimitStore = new Map();

function extractClientIp(request) {
  // Never trust spoofable X-Forwarded-For or X-Real-IP headers; only Cloudflare's CF-Connecting-IP.
  const cfIp = String(request?.headers?.get?.('CF-Connecting-IP') || '').trim();
  return cfIp && cfIp.length <= 64 ? cfIp : 'unknown';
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

function hasDisallowedQueryToken(searchParams) {
  if (!searchParams) return false;
  for (const key of searchParams.keys()) {
    const lower = String(key || '').trim().toLowerCase();
    if (lower === 'access_token' || lower === 'token' || lower === 'authorization') {
      return true;
    }
  }
  return false;
}

function getAllowedOrigins(env) {
  const extra = String(env?.EXTRA_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ALLOWED_ORIGINS, ...extra];
}

function getAllowedCanvasHosts(env) {
  const configured = String(env?.ALLOWED_CANVAS_HOSTS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_CANVAS_HOSTS;
}

function isAllowedCanvasHost(rawHost, env) {
  if (!rawHost || typeof rawHost !== 'string') return false;
  const host = rawHost.trim().toLowerCase();
  if (host.length < 4 || host.length > 200) return false;
  if (!/^[a-z0-9.-]+$/.test(host)) return false;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  return getAllowedCanvasHosts(env).includes(host);
}

function corsHeadersFor(origin, env) {
  const allowedOrigins = getAllowedOrigins(env);
  const allowed = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Canvas-Host, X-Firebase-Auth, X-DueToday-Key, Accept',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Disposition',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin, Authorization, X-Canvas-Host, X-Firebase-Auth'
  };
}

function jsonResponse(payload, status, cors, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...extraHeaders
    }
  });
}

function base64UrlEncodeBytes(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeJson(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncodeBytes(bytes);
}

function base64UrlDecodeToBytes(b64url) {
  const normalized = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function base64UrlDecodeJson(b64url) {
  const text = new TextDecoder().decode(base64UrlDecodeToBytes(b64url));
  return JSON.parse(text);
}

function parseServiceAccount(env) {
  const raw = String(env?.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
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
  const binary = atob(pemBody);
  const der = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    der[i] = binary.charCodeAt(i);
  }
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der.buffer,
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
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const sigSegment = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return `${signingInput}.${sigSegment}`;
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
  const cc = res.headers.get('Cache-Control') || '';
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

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const signingInputBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signatureBytes = base64UrlDecodeToBytes(parts[2]);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signatureBytes,
    signingInputBytes
  );
  if (!valid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  return { uid: payload.sub };
}

function isAllowedFirebaseAppId(appId, projectId, env) {
  const clean = String(appId || '').trim();
  if (!/^1:\d+:(web|android):[a-fA-F0-9]+$/.test(clean)) {
    return false;
  }
  const explicitList = String(env?.ALLOWED_APP_IDS || '')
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
  const envProjNum = String(env?.FIREBASE_PROJECT_NUMBER || '').trim();
  if (envProjNum) {
    return (
      clean.startsWith(`1:${envProjNum}:web:`) ||
      clean.startsWith(`1:${envProjNum}:android:`)
    );
  }
  return false;
}

async function getGoogleOAuthAccessToken(sa, cryptoKey) {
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
    const detail = json?.error_description || json?.error || `HTTP ${res.status}`;
    throw new Error(`Google OAuth token exchange failed: ${detail}`);
  }
  const expiresInSec = Number(json.expires_in) || 3600;
  cachedOAuthToken = String(json.access_token);
  cachedOAuthTokenExpMs = Date.now() + expiresInSec * 1000;
  return cachedOAuthToken;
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
    // Fallback below
  }
  return Date.now() + 55 * 60 * 1000;
}

function parseAppIdPlatform(appId) {
  const match = /^1:\d+:(web|android):[a-fA-F0-9]+$/.exec(String(appId || '').trim());
  return match ? match[1] : '';
}

async function verifyClientAttestationForAppCheck({
  appId,
  body,
  origin,
  clientIp,
  env = {},
  accessToken = '',
  fetchImpl = fetch
}) {
  const platform = parseAppIdPlatform(appId);
  if (!platform) {
    return { ok: false, status: 400, error: 'Invalid Firebase appId platform.' };
  }

  if (platform === 'web') {
    const allowedOrigins = getAllowedOrigins(env);
    if (!origin || !allowedOrigins.includes(origin)) {
      return {
        ok: false,
        status: 403,
        error: 'Web App Check minting requires an allowed browser Origin header.'
      };
    }
    let expectedHost = '';
    try {
      expectedHost = new URL(origin).hostname.toLowerCase();
    } catch {
      return { ok: false, status: 403, error: 'Malformed Origin header.' };
    }

    const turnstileToken = String(body?.turnstileToken || '').trim();
    const recaptchaToken = String(body?.recaptchaToken || '').trim();

    if (turnstileToken) {
      if (turnstileToken.length > 4096) {
        return { ok: false, status: 400, error: 'Turnstile attestation token is oversized.' };
      }
      const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
      if (!secret) {
        return {
          ok: false,
          status: 503,
          error: 'Web attestation verifier (TURNSTILE_SECRET_KEY) is not configured.'
        };
      }
      const form = new URLSearchParams({ secret, response: turnstileToken });
      if (clientIp && clientIp !== 'unknown') form.set('remoteip', clientIp);
      const verifyRes = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      const verifiedHost = String(verifyJson?.hostname || '').trim().toLowerCase();
      if (!verifyRes.ok || verifyJson?.success !== true || (verifiedHost && verifiedHost !== expectedHost)) {
        return { ok: false, status: 403, error: 'Turnstile client attestation failed.' };
      }
      return { ok: true, method: 'turnstile' };
    }

    if (recaptchaToken) {
      if (recaptchaToken.length > 8192) {
        return { ok: false, status: 400, error: 'reCAPTCHA attestation token is oversized.' };
      }
      const entApiKey = String(env.RECAPTCHA_ENTERPRISE_API_KEY || '').trim();
      const entSiteKey = String(env.RECAPTCHA_ENTERPRISE_SITE_KEY || '').trim();
      const entProjectId = String(env.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
      if (entApiKey && entSiteKey) {
        const assessUrl = `https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(entProjectId)}/assessments?key=${encodeURIComponent(entApiKey)}`;
        const assessRes = await fetchImpl(assessUrl, {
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
        const assessJson = await assessRes.json().catch(() => ({}));
        const props = assessJson?.tokenProperties || {};
        const score = Number(assessJson?.riskAnalysis?.score);
        const tokenHost = String(props?.hostname || '').trim().toLowerCase();
        if (
          !assessRes.ok ||
          props.valid !== true ||
          !Number.isFinite(score) ||
          score < 0.5 ||
          (tokenHost && tokenHost !== expectedHost)
        ) {
          return { ok: false, status: 403, error: 'reCAPTCHA Enterprise attestation failed.' };
        }
        return { ok: true, method: 'recaptcha_enterprise' };
      }

      const secret = String(env.RECAPTCHA_SECRET_KEY || '').trim();
      if (!secret) {
        return {
          ok: false,
          status: 503,
          error: 'Web attestation verifier (RECAPTCHA_SECRET_KEY) is not configured.'
        };
      }
      const form = new URLSearchParams({ secret, response: recaptchaToken });
      if (clientIp && clientIp !== 'unknown') form.set('remoteip', clientIp);
      const verifyRes = await fetchImpl('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      const verifiedHost = String(verifyJson?.hostname || '').trim().toLowerCase();
      const score = verifyJson?.score === undefined ? 1 : Number(verifyJson.score);
      if (
        !verifyRes.ok ||
        verifyJson?.success !== true ||
        !Number.isFinite(score) ||
        score < 0.5 ||
        (verifiedHost && verifiedHost !== expectedHost)
      ) {
        return { ok: false, status: 403, error: 'reCAPTCHA client attestation failed.' };
      }
      return { ok: true, method: 'recaptcha_v3' };
    }

    return {
      ok: false,
      status: 403,
      error: 'Client attestation token (reCAPTCHA or Turnstile) is required. Identity alone cannot mint App Check tokens.'
    };
  }

  // Android platform: require cryptographic Play Integrity attestation token
  const integrityToken = String(body?.playIntegrityToken || '').trim();
  if (!integrityToken || integrityToken.length > 16384) {
    return {
      ok: false,
      status: 403,
      error: 'Android App Check minting requires a valid Play Integrity attestation token.'
    };
  }
  const packageName = String(env.PLAY_INTEGRITY_PACKAGE_NAME || '').trim();
  if (!packageName || !accessToken) {
    return {
      ok: false,
      status: 503,
      error: 'Android Play Integrity verification is not configured on this worker.'
    };
  }
  const decodeUrl = `https://playintegrity.googleapis.com/v1/${encodeURIComponent(packageName)}:decodeIntegrityToken`;
  const decodeRes = await fetchImpl(decodeUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ integrity_token: integrityToken })
  });
  const decodeJson = await decodeRes.json().catch(() => ({}));
  const payload = decodeJson?.tokenPayloadExternal || {};
  const reqPkg = String(payload?.requestDetails?.requestPackageName || '').trim();
  const appVerdict = String(payload?.appIntegrity?.appRecognitionVerdict || '').trim();
  const deviceVerdicts = Array.isArray(payload?.deviceIntegrity?.deviceRecognitionVerdict)
    ? payload.deviceIntegrity.deviceRecognitionVerdict
    : [];
  const hasDeviceIntegrity =
    deviceVerdicts.includes('MEETS_DEVICE_INTEGRITY') ||
    deviceVerdicts.includes('MEETS_STRONG_INTEGRITY');
  if (!decodeRes.ok || reqPkg !== packageName || appVerdict !== 'PLAY_RECOGNIZED' || !hasDeviceIntegrity) {
    return { ok: false, status: 403, error: 'Android Play Integrity attestation verification failed.' };
  }
  return { ok: true, method: 'play_integrity' };
}

async function handleAppCheckTokenRequest(request, env, cors, origin) {
  if (origin && !getAllowedOrigins(env).includes(origin)) {
    return jsonResponse({ error: 'Origin is not allowed.' }, 403, cors);
  }

  const clientIp = extractClientIp(request);
  const ipLimit = checkRateLimit(`appcheck:ip:${clientIp}`, RATE_LIMITS.appcheckIp.limit);
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: 'Too many token requests. Please try again shortly.' },
      429,
      cors,
      { 'Retry-After': String(ipLimit.retryAfterSec) }
    );
  }

  let sa;
  try {
    sa = parseServiceAccount(env);
  } catch (err) {
    return jsonResponse({ error: err.message }, 500, cors);
  }
  if (!sa) {
    return jsonResponse(
      {
        error:
          'FIREBASE_SERVICE_ACCOUNT_JSON secret is not configured on this Cloudflare Worker yet.'
      },
      503,
      cors
    );
  }

  const authHeader = String(request.headers.get('Authorization') || '').trim();
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return jsonResponse({ error: 'Missing Firebase Auth Bearer token.' }, 401, cors);
  }
  const firebaseIdToken = authHeader.slice('Bearer '.length).trim();

  let body;
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_APPCHECK_BODY_BYTES) {
      return jsonResponse({ error: 'Request body too large.' }, 413, cors);
    }
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400, cors);
  }

  const appId = String(body?.appId || '').trim();
  if (!isAllowedFirebaseAppId(appId, sa.projectId, env)) {
    return jsonResponse({ error: 'Invalid or disallowed Firebase appId.' }, 400, cors);
  }

  let verified;
  try {
    verified = await verifyFirebaseIdToken(firebaseIdToken, sa.projectId);
  } catch (err) {
    return jsonResponse({ error: `Unauthorized: ${err.message}` }, 401, cors);
  }

  const uidLimit = checkRateLimit(`appcheck:uid:${verified.uid}`, RATE_LIMITS.appcheckUid.limit);
  if (!uidLimit.allowed) {
    return jsonResponse(
      { error: 'Too many token requests for this account. Please try again shortly.' },
      429,
      cors,
      { 'Retry-After': String(uidLimit.retryAfterSec) }
    );
  }

  try {
    const cryptoKey = await importServiceAccountPrivateKey(sa);
    const accessToken = await getGoogleOAuthAccessToken(sa, cryptoKey);

    const attestation = await verifyClientAttestationForAppCheck({
      appId,
      body,
      origin,
      clientIp,
      env,
      accessToken
    });
    if (!attestation.ok) {
      return jsonResponse({ error: attestation.error }, attestation.status || 403, cors);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const customToken = await signRs256Jwt(
      {
        iss: sa.clientEmail,
        sub: sa.clientEmail,
        aud: FIREBASE_APP_CHECK_AUDIENCE,
        iat: nowSec,
        exp: nowSec + 300,
        app_id: appId
      },
      cryptoKey
    );

    const safeProjectId = encodeURIComponent(sa.projectId);
    const safeAppId = encodeURIComponent(appId).replace(/%3A/gi, ':');
    const exchangeUrl = `https://firebaseappcheck.googleapis.com/v1/projects/${safeProjectId}/apps/${safeAppId}:exchangeCustomToken`;

    const exchangeRes = await fetch(exchangeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ customToken })
    });
    const exchangeJson = await exchangeRes.json().catch(() => ({}));
    if (!exchangeRes.ok || !exchangeJson?.token) {
      const errStatus = String(exchangeJson?.error?.status || '').trim();
      const errMsg = String(exchangeJson?.error?.message || '').trim() || `HTTP ${exchangeRes.status}`;
      return jsonResponse(
        {
          error: `Firebase App Check exchange failed (${exchangeRes.status}${errStatus ? ` ${errStatus}` : ''}): ${errMsg}`
        },
        502,
        cors
      );
    }

    const token = String(exchangeJson.token).trim();
    const ttl = String(exchangeJson.ttl || '3600s');
    const expireTimeMillis = parseExpireTimeMillis(token, ttl);
    return jsonResponse({ token, ttl, expireTimeMillis }, 200, cors);
  } catch (err) {
    return jsonResponse(
      { error: `App Check custom token minting failed: ${err.message}` },
      500,
      cors
    );
  }
}

const DUETODAY_DEFAULT_FIRESTORE_DB =
  'ai-studio-android-duetoday-35bd3707-3e5f-4150-9d57-74cf43f3b6eb';
const ASSISTANT_KEY_PREFIX = 'dt_ak_';
const ASSISTANT_KEY_RE = /^dt_ak_[A-Za-z0-9_-]{32,128}$/;
const ASSISTANT_KEY_COLLECTION = 'assistant_connector_keys';
const ASSISTANT_USER_COLLECTION = 'assistant_connector_users';
const ASSISTANT_LAST_USED_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const FIRESTORE_REQUEST_TIMEOUT_MS = 12_000;

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function timingSafeEqualStrings(a, b) {
  const left = new TextEncoder().encode(String(a || ''));
  const right = new TextEncoder().encode(String(b || ''));
  if (left.length === 0 || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

function generateAssistantApiKey() {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  return `${ASSISTANT_KEY_PREFIX}${bytesToBase64Url(raw)}`;
}

function hasDisallowedAssistantQuerySecret(searchParams) {
  if (!searchParams) return false;
  for (const key of searchParams.keys()) {
    const lower = String(key || '').trim().toLowerCase();
    if (
      lower === 'key' ||
      lower === 'api_key' ||
      lower === 'apikey' ||
      lower === 'token' ||
      lower === 'access_token' ||
      lower === 'authorization' ||
      lower === 'secret'
    ) {
      return true;
    }
  }
  return false;
}

function extractAssistantApiKeyFromHeaders(request) {
  const customKey = String(request?.headers?.get?.('X-DueToday-Key') || '').trim();
  if (customKey) return customKey;
  const auth = String(request?.headers?.get?.('Authorization') || '').trim();
  if (/^bearer\s+/i.test(auth)) {
    return auth.replace(/^bearer\s+/i, '').trim();
  }
  return '';
}

function getFirestoreDatabaseId(env) {
  const configured = String(env?.FIRESTORE_DATABASE_ID || '').trim();
  return configured || DUETODAY_DEFAULT_FIRESTORE_DB;
}

function firestoreDocumentsBaseUrl(projectId, env) {
  const safeProject = encodeURIComponent(String(projectId || DUETODAY_DEFAULT_PROJECT_ID));
  const safeDb = encodeURIComponent(getFirestoreDatabaseId(env));
  return `https://firestore.googleapis.com/v1/projects/${safeProject}/databases/${safeDb}/documents`;
}

function buildFirestorePath(baseUrl, segments) {
  return `${baseUrl}/${segments.map((s) => encodeURIComponent(String(s))).join('/')}`;
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) {
    const n = Number(val.integerValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('doubleValue' in val) {
    const n = Number(val.doubleValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return arr.map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function decodeFirestoreDocument(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const fields = doc.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreValue(v);
  }
  const name = String(doc.name || '');
  const id = name ? decodeURIComponent(name.slice(name.lastIndexOf('/') + 1)) : '';
  return { id, data };
}

function encodeFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    fields[k] = encodeFirestoreValue(v);
  }
  return { fields };
}

async function fetchWithTimeout(fetchImpl, url, init = {}, timeoutMs = FIRESTORE_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function firestoreGetDoc(baseUrl, segments, accessToken, fetchImpl = fetch) {
  const url = buildFirestorePath(baseUrl, segments);
  const res = await fetchWithTimeout(fetchImpl, url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json'
    }
  });
  if (res.status === 404) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Firestore read failed: ${detail}`);
  }
  return decodeFirestoreDocument(json);
}

async function firestorePatchDoc(baseUrl, segments, dataObj, accessToken, fetchImpl = fetch) {
  const keys = Object.keys(dataObj || {});
  const maskParams = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const url = `${buildFirestorePath(baseUrl, segments)}${maskParams ? `?${maskParams}` : ''}`;
  const res = await fetchWithTimeout(fetchImpl, url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(encodeFirestoreFields(dataObj))
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Firestore write failed: ${detail}`);
  }
  return decodeFirestoreDocument(json);
}

async function firestoreListCollection(baseUrl, segments, accessToken, fetchImpl = fetch, maxPages = 4) {
  const docs = [];
  let pageToken = '';
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ pageSize: '200' });
    if (pageToken) params.set('pageToken', pageToken);
    const url = `${buildFirestorePath(baseUrl, segments)}?${params.toString()}`;
    const res = await fetchWithTimeout(fetchImpl, url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      }
    });
    if (res.status === 404) break;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = json?.error?.message || `HTTP ${res.status}`;
      throw new Error(`Firestore list failed: ${detail}`);
    }
    const items = Array.isArray(json?.documents) ? json.documents : [];
    for (let i = 0; i < items.length; i++) {
      const decoded = decodeFirestoreDocument(items[i]);
      if (decoded) docs.push(decoded);
    }
    pageToken = String(json?.nextPageToken || '').trim();
    if (!pageToken) break;
  }
  return docs;
}

function sanitizeSafeHttpsLink(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.length > 2048) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatMinuteOfDay12h(minuteOfDay) {
  const mins = Number(minuteOfDay);
  if (!Number.isFinite(mins) || mins < 0 || mins >= 1440) return null;
  const h24 = Math.floor(mins / 60);
  const m = Math.floor(mins % 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function resolveTimezoneName(rawTz) {
  const candidate = String(rawTz || '').trim();
  const tz = candidate && candidate.length <= 64 ? candidate : 'Asia/Hong_Kong';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(0));
    return tz;
  } catch {
    return 'Asia/Hong_Kong';
  }
}

function formatDateKeyInTz(epochMillis, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(epochMillis));
  const y = parts.find((p) => p.type === 'year')?.value || '1970';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function resolveIsoDayOfWeekInTz(epochMillis, timeZone) {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short'
  }).format(new Date(epochMillis));
  const map = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return map[weekday] || 1;
}

function buildAssistantSummaryPayload({
  classDocs,
  courseDocs,
  itemDocs,
  timeZone,
  nowMs = Date.now()
}) {
  const todayKey = formatDateKeyInTz(nowMs, timeZone);
  const tomorrowKey = formatDateKeyInTz(nowMs + 24 * 60 * 60 * 1000, timeZone);
  const todayDayOfWeek = resolveIsoDayOfWeekInTz(nowMs, timeZone);

  const courses = (courseDocs || [])
    .map(({ id, data }) => ({
      id: String(data?.courseId || id || ''),
      name: String(data?.name || '').trim(),
      courseCode: String(data?.courseCode || '').trim(),
      currentScore: typeof data?.currentScore === 'number' ? data.currentScore : null,
      currentGrade: data?.currentGrade ? String(data.currentGrade).trim() : null
    }))
    .filter((c) => c.name)
    .sort((a, b) => a.name.localeCompare(b.name));

  const courseCodeById = new Map(courses.map((c) => [c.id, c.courseCode]));

  const classes = (classDocs || [])
    .map(({ id, data }) => {
      const startMin = Number(data?.startMinuteOfDay);
      const endMin = Number(data?.endMinuteOfDay);
      const dayOfWeek = Number(data?.dayOfWeek);
      return {
        id: String(id || data?.localId || ''),
        className: String(data?.className || '').trim(),
        courseCode: String(data?.courseCode || '').trim(),
        location: String(data?.location || '').trim(),
        instructor: String(data?.instructor || '').trim(),
        dayOfWeek: Number.isInteger(dayOfWeek) ? dayOfWeek : 1,
        startMinuteOfDay: Number.isFinite(startMin) ? startMin : 0,
        endMinuteOfDay: Number.isFinite(endMin) ? endMin : 0,
        startTime: formatMinuteOfDay12h(startMin),
        endTime: formatMinuteOfDay12h(endMin)
      };
    })
    .filter((c) => c.className)
    .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay));

  const assignments = (itemDocs || [])
    .map(({ id, data }) => {
      const dueAtMillis = typeof data?.dueAtMillis === 'number' && data.dueAtMillis > 0
        ? data.dueAtMillis
        : null;
      const isDone = Boolean(data?.localCompleted || data?.canvasSubmitted || (data?.canvasGraded && !data?.canvasMissing));
      const isMissing = Boolean(data?.canvasMissing);
      const isLate = Boolean(data?.canvasLate);
      const isOverdue = !isDone && (isMissing || (dueAtMillis !== null && dueAtMillis < nowMs));
      const dueDateKey = dueAtMillis !== null ? formatDateKeyInTz(dueAtMillis, timeZone) : null;
      const courseId = String(data?.courseId || '');
      const rawDesc = String(data?.descriptionPlain || '').replace(/\s+/g, ' ').trim();
      return {
        id: String(data?.itemId || id || ''),
        title: String(data?.title || '').trim(),
        className: String(data?.courseName || '').trim(),
        courseCode: courseCodeById.get(courseId) || '',
        itemType: String(data?.itemType || 'ASSIGNMENT'),
        dueAt: dueAtMillis !== null ? new Date(dueAtMillis).toISOString() : null,
        dueAtMillis,
        dueDateLocal: dueDateKey,
        isAllDay: Boolean(data?.allDay),
        isDone,
        isOverdue,
        isMissing,
        isLate,
        pointsPossible: typeof data?.pointsPossible === 'number' ? data.pointsPossible : null,
        score: typeof data?.score === 'number' ? data.score : null,
        grade: data?.grade ? String(data.grade).trim() : null,
        descriptionLink: sanitizeSafeHttpsLink(data?.htmlUrl),
        descriptionPreview: rawDesc ? rawDesc.slice(0, 400) : ''
      };
    })
    .filter((a) => a.title)
    .sort((a, b) => {
      if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
      const ad = a.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
      const bd = b.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
      return ad - bd;
    });

  const openAssignments = assignments.filter((a) => !a.isDone);
  const completedAssignments = assignments.filter((a) => a.isDone);
  const overdueAssignments = openAssignments.filter((a) => a.isOverdue);
  const dueTodayAssignments = openAssignments.filter((a) => !a.isOverdue && a.dueDateLocal === todayKey);
  const dueTomorrowAssignments = openAssignments.filter((a) => !a.isOverdue && a.dueDateLocal === tomorrowKey);
  const dueNext48HoursCount = openAssignments.filter(
    (a) => a.dueAtMillis !== null && a.dueAtMillis >= nowMs && a.dueAtMillis <= nowMs + 48 * 60 * 60 * 1000
  ).length;
  const classesToday = classes.filter((c) => c.dayOfWeek === todayDayOfWeek);
  const nextUp = overdueAssignments[0] || dueTodayAssignments[0] || openAssignments[0] || null;

  const compactRef = (a) => ({
    id: a.id,
    title: a.title,
    className: a.className,
    dueAt: a.dueAt,
    dueDateLocal: a.dueDateLocal,
    isOverdue: a.isOverdue,
    descriptionLink: a.descriptionLink
  });

  return {
    readOnly: true,
    generatedAt: new Date(nowMs).toISOString(),
    timezone: timeZone,
    todaySummary: {
      date: todayKey,
      dayOfWeek: todayDayOfWeek,
      overdueCount: overdueAssignments.length,
      dueTodayCount: dueTodayAssignments.length,
      dueTomorrowCount: dueTomorrowAssignments.length,
      openAssignmentsCount: openAssignments.length,
      completedAssignmentsCount: completedAssignments.length,
      classesTodayCount: classesToday.length,
      classesToday,
      overdueAssignments: overdueAssignments.slice(0, 20).map(compactRef),
      dueTodayAssignments: dueTodayAssignments.slice(0, 20).map(compactRef),
      nextUpAssignment: nextUp ? compactRef(nextUp) : null
    },
    focusSummary: {
      recommendedFocusItem: nextUp ? compactRef(nextUp) : null,
      overdueCount: overdueAssignments.length,
      dueTodayCount: dueTodayAssignments.length,
      dueNext48HoursCount,
      note: 'Focus timer session history is stored locally on each device; this summary highlights your top-priority coursework for today.'
    },
    classes,
    courses,
    assignments
  };
}

async function resolveWorkerAdminContext(env, options = {}) {
  const sa = parseServiceAccount(env);
  if (!sa) {
    return {
      ok: false,
      status: 503,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON secret is not configured on this Cloudflare Worker yet.'
    };
  }
  const accessToken =
    typeof options.getAccessTokenImpl === 'function'
      ? await options.getAccessTokenImpl(sa)
      : await getGoogleOAuthAccessToken(sa, await importServiceAccountPrivateKey(sa));
  return {
    ok: true,
    sa,
    accessToken,
    baseUrl: firestoreDocumentsBaseUrl(sa.projectId, env)
  };
}

function normalizeWorkerPathname(rawPathname) {
  return String(rawPathname || '/').replace(/\/+$/, '') || '/';
}

function matchesAssistantRouteSuffix(pathname, suffix) {
  const normalized = normalizeWorkerPathname(pathname);
  if (normalized.length > MAX_PATH_LENGTH || normalized.includes('..')) return false;
  return normalized === suffix || normalized.endsWith(suffix);
}

async function handleAssistantKeyManageRequest(request, env, cors, origin, options = {}) {
  if (origin && !getAllowedOrigins(env).includes(origin)) {
    return jsonResponse({ error: 'Origin is not allowed.' }, 403, cors);
  }

  const incomingUrl = new URL(request.url);
  const method = request.method.toUpperCase();
  const isRevokeAlias = matchesAssistantRouteSuffix(incomingUrl.pathname, '/assistant/key/revoke');
  if (isRevokeAlias && method !== 'POST') {
    return jsonResponse({ error: 'Use POST for /assistant/key/revoke.' }, 405, cors);
  }
  if (!isRevokeAlias && method !== 'GET' && method !== 'POST' && method !== 'DELETE') {
    return jsonResponse({ error: 'Method not allowed for /assistant/key.' }, 405, cors);
  }

  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const clientIp = extractClientIp(request);
  const ipLimit = checkRateLimit(
    `assistant:manage:ip:${clientIp}`,
    RATE_LIMITS.assistantManageIp.limit,
    RATE_LIMITS.assistantManageIp.windowMs,
    nowMs
  );
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: 'Too many connector key requests. Please wait a minute and try again.' },
      429,
      cors,
      { 'Retry-After': String(ipLimit.retryAfterSec) }
    );
  }

  const authHeader = String(request.headers.get('Authorization') || '').trim();
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return jsonResponse({ error: 'Missing Firebase Auth Bearer token.' }, 401, cors);
  }
  const firebaseIdToken = authHeader.slice('Bearer '.length).trim();

  let adminCtx;
  try {
    adminCtx = await resolveWorkerAdminContext(env, options);
  } catch (err) {
    return jsonResponse({ error: err.message }, 500, cors);
  }
  if (!adminCtx.ok) {
    return jsonResponse({ error: adminCtx.error }, adminCtx.status, cors);
  }

  let verified;
  try {
    const verifyFn = options.verifyIdTokenImpl || verifyFirebaseIdToken;
    verified = await verifyFn(firebaseIdToken, adminCtx.sa.projectId);
  } catch (err) {
    return jsonResponse({ error: `Unauthorized: ${err.message}` }, 401, cors);
  }

  const uid = String(verified?.uid || '').trim();
  if (!uid || uid.length > 128 || uid.includes('/')) {
    return jsonResponse({ error: 'Invalid Firebase user ID.' }, 401, cors);
  }

  const uidLimit = checkRateLimit(
    `assistant:manage:uid:${uid}`,
    RATE_LIMITS.assistantManageUid.limit,
    RATE_LIMITS.assistantManageUid.windowMs,
    nowMs
  );
  if (!uidLimit.allowed) {
    return jsonResponse(
      { error: 'Too many connector key changes for this account. Please try again shortly.' },
      429,
      cors,
      { 'Retry-After': String(uidLimit.retryAfterSec) }
    );
  }

  const fetchImpl = options.fetchImpl || fetch;
  const endpointUrl = `${incomingUrl.origin}/v1/assistant/summary`;

  try {
    const userDoc = await firestoreGetDoc(
      adminCtx.baseUrl,
      [ASSISTANT_USER_COLLECTION, uid],
      adminCtx.accessToken,
      fetchImpl
    );
    const existingHash = String(userDoc?.data?.activeKeyHash || '').trim();

    if (method === 'GET') {
      const hasKey = Boolean(existingHash) && !(Number(userDoc?.data?.revokedAtMillis || 0) > 0);
      return jsonResponse(
        {
          hasKey,
          keyPrefix: hasKey ? String(userDoc?.data?.keyPrefix || '') : '',
          createdAtMillis: hasKey ? Number(userDoc?.data?.createdAtMillis || 0) : 0,
          lastUsedAtMillis: hasKey ? Number(userDoc?.data?.lastUsedAtMillis || 0) : 0,
          endpoint: endpointUrl
        },
        200,
        cors
      );
    }

    if (method === 'DELETE' || isRevokeAlias) {
      if (existingHash) {
        await firestorePatchDoc(
          adminCtx.baseUrl,
          [ASSISTANT_KEY_COLLECTION, existingHash],
          { revokedAtMillis: nowMs },
          adminCtx.accessToken,
          fetchImpl
        );
      }
      await firestorePatchDoc(
        adminCtx.baseUrl,
        [ASSISTANT_USER_COLLECTION, uid],
        {
          uid,
          activeKeyHash: '',
          keyPrefix: '',
          revokedAtMillis: nowMs
        },
        adminCtx.accessToken,
        fetchImpl
      );
      return jsonResponse({ revoked: true, hasKey: false, endpoint: endpointUrl }, 200, cors);
    }

    // POST /assistant/key -> create/rotate personal read-only key (show once, store hash only)
    if (existingHash) {
      await firestorePatchDoc(
        adminCtx.baseUrl,
        [ASSISTANT_KEY_COLLECTION, existingHash],
        { revokedAtMillis: nowMs },
        adminCtx.accessToken,
        fetchImpl
      );
    }

    const apiKey = generateAssistantApiKey();
    const keyHash = await sha256Hex(apiKey);
    const keyPrefix = `${apiKey.slice(0, 12)}…`;

    await firestorePatchDoc(
      adminCtx.baseUrl,
      [ASSISTANT_KEY_COLLECTION, keyHash],
      {
        uid,
        keyPrefix,
        readOnly: true,
        createdAtMillis: nowMs,
        lastUsedAtMillis: 0,
        revokedAtMillis: 0
      },
      adminCtx.accessToken,
      fetchImpl
    );

    await firestorePatchDoc(
      adminCtx.baseUrl,
      [ASSISTANT_USER_COLLECTION, uid],
      {
        uid,
        activeKeyHash: keyHash,
        keyPrefix,
        createdAtMillis: nowMs,
        lastUsedAtMillis: 0,
        revokedAtMillis: 0
      },
      adminCtx.accessToken,
      fetchImpl
    );

    return jsonResponse(
      {
        hasKey: true,
        apiKey,
        keyPrefix,
        createdAtMillis: nowMs,
        endpoint: endpointUrl,
        readOnly: true
      },
      201,
      cors
    );
  } catch (err) {
    return jsonResponse({ error: `Assistant connector operation failed: ${err.message}` }, 502, cors);
  }
}

async function handleAssistantReadRequest(request, env, cors, options = {}) {
  const noStoreHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  };

  if (request.method !== 'GET') {
    return jsonResponse(
      { error: 'Assistant connector is strictly read-only (GET only).' },
      405,
      cors,
      { ...noStoreHeaders, Allow: 'GET, OPTIONS' }
    );
  }

  const incomingUrl = new URL(request.url);
  if (hasDisallowedAssistantQuerySecret(incomingUrl.searchParams)) {
    return jsonResponse(
      { error: 'API keys must be sent in the Authorization Bearer or X-DueToday-Key header, never in the URL query string.' },
      400,
      cors,
      noStoreHeaders
    );
  }

  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const clientIp = extractClientIp(request);
  const ipLimit = checkRateLimit(
    `assistant:read:ip:${clientIp}`,
    RATE_LIMITS.assistantReadIp.limit,
    RATE_LIMITS.assistantReadIp.windowMs,
    nowMs
  );
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded. Please try again shortly.' },
      429,
      cors,
      { ...noStoreHeaders, 'Retry-After': String(ipLimit.retryAfterSec) }
    );
  }

  const rawKey = extractAssistantApiKeyFromHeaders(request);
  if (!rawKey || !ASSISTANT_KEY_RE.test(rawKey)) {
    const invalidLimit = checkRateLimit(
      `assistant:invalid:ip:${clientIp}`,
      RATE_LIMITS.assistantInvalidIp.limit,
      RATE_LIMITS.assistantInvalidIp.windowMs,
      nowMs
    );
    if (!invalidLimit.allowed) {
      return jsonResponse(
        { error: 'Too many invalid key attempts. Please try again later.' },
        429,
        cors,
        { ...noStoreHeaders, 'Retry-After': String(invalidLimit.retryAfterSec) }
      );
    }
    return jsonResponse({ error: 'Invalid or missing DueToday assistant connector key.' }, 401, cors, noStoreHeaders);
  }

  const keyHash = await sha256Hex(rawKey);
  const keyLimit = checkRateLimit(
    `assistant:read:key:${keyHash}`,
    RATE_LIMITS.assistantReadKey.limit,
    RATE_LIMITS.assistantReadKey.windowMs,
    nowMs
  );
  if (!keyLimit.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded for this connector key. Please try again shortly.' },
      429,
      cors,
      { ...noStoreHeaders, 'Retry-After': String(keyLimit.retryAfterSec) }
    );
  }

  let adminCtx;
  try {
    adminCtx = await resolveWorkerAdminContext(env, options);
  } catch (err) {
    return jsonResponse({ error: err.message }, 500, cors, noStoreHeaders);
  }
  if (!adminCtx.ok) {
    return jsonResponse({ error: adminCtx.error }, adminCtx.status, cors, noStoreHeaders);
  }

  const fetchImpl = options.fetchImpl || fetch;

  try {
    const keyDoc = await firestoreGetDoc(
      adminCtx.baseUrl,
      [ASSISTANT_KEY_COLLECTION, keyHash],
      adminCtx.accessToken,
      fetchImpl
    );
    const uid = String(keyDoc?.data?.uid || '').trim();
    const revokedAt = Number(keyDoc?.data?.revokedAtMillis || 0);
    if (!keyDoc || !uid || uid.includes('/') || revokedAt > 0) {
      const invalidLimit = checkRateLimit(
        `assistant:invalid:ip:${clientIp}`,
        RATE_LIMITS.assistantInvalidIp.limit,
        RATE_LIMITS.assistantInvalidIp.windowMs,
        nowMs
      );
      if (!invalidLimit.allowed) {
        return jsonResponse(
          { error: 'Too many invalid key attempts. Please try again later.' },
          429,
          cors,
          { ...noStoreHeaders, 'Retry-After': String(invalidLimit.retryAfterSec) }
        );
      }
      return jsonResponse({ error: 'Invalid or revoked assistant connector key.' }, 401, cors, noStoreHeaders);
    }

    const userKeyDoc = await firestoreGetDoc(
      adminCtx.baseUrl,
      [ASSISTANT_USER_COLLECTION, uid],
      adminCtx.accessToken,
      fetchImpl
    );
    const activeHash = String(userKeyDoc?.data?.activeKeyHash || '').trim();
    if (!activeHash || !timingSafeEqualStrings(activeHash, keyHash)) {
      return jsonResponse({ error: 'Invalid or revoked assistant connector key.' }, 401, cors, noStoreHeaders);
    }

    // Strictly read ONLY this student's own classes, courses, and assignments.
    // Never accesses integrations/canvas or any other student's uid.
    const [classDocs, courseDocs, itemDocs] = await Promise.all([
      firestoreListCollection(adminCtx.baseUrl, ['users', uid, 'class_sessions'], adminCtx.accessToken, fetchImpl),
      firestoreListCollection(adminCtx.baseUrl, ['users', uid, 'courses'], adminCtx.accessToken, fetchImpl),
      firestoreListCollection(adminCtx.baseUrl, ['users', uid, 'academic_items'], adminCtx.accessToken, fetchImpl)
    ]);

    const prevLastUsed = Number(keyDoc?.data?.lastUsedAtMillis || 0);
    if (nowMs - prevLastUsed >= ASSISTANT_LAST_USED_TOUCH_INTERVAL_MS) {
      await Promise.allSettled([
        firestorePatchDoc(
          adminCtx.baseUrl,
          [ASSISTANT_KEY_COLLECTION, keyHash],
          { lastUsedAtMillis: nowMs },
          adminCtx.accessToken,
          fetchImpl
        ),
        firestorePatchDoc(
          adminCtx.baseUrl,
          [ASSISTANT_USER_COLLECTION, uid],
          { lastUsedAtMillis: nowMs },
          adminCtx.accessToken,
          fetchImpl
        )
      ]);
    }

    const timeZone = resolveTimezoneName(incomingUrl.searchParams.get('tz'));
    const payload = buildAssistantSummaryPayload({
      classDocs,
      courseDocs,
      itemDocs,
      timeZone,
      nowMs
    });

    return jsonResponse(payload, 200, cors, noStoreHeaders);
  } catch (err) {
    return jsonResponse({ error: `Could not read student summary: ${err.message}` }, 502, cors, noStoreHeaders);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowedOrigins = getAllowedOrigins(env);
    const cors = corsHeadersFor(origin, env);

    if (request.method === 'OPTIONS') {
      if (origin && !allowedOrigins.includes(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    const incomingUrl = new URL(request.url);

    if (incomingUrl.pathname === '/health') {
      let appCheckConfigured = false;
      let appCheckProject = '';
      try {
        const sa = parseServiceAccount(env);
        if (sa) {
          appCheckConfigured = true;
          appCheckProject = sa.projectId;
        }
      } catch {
        appCheckConfigured = false;
      }
      return jsonResponse(
        {
          ok: true,
          service: 'duetoday-canvas-proxy',
          appCheckConfigured,
          appCheckProject,
          assistantConnector: appCheckConfigured,
          canvasAuthHeader: true,
          allowedCanvasHosts: getAllowedCanvasHosts(env)
        },
        200,
        cors
      );
    }

    if (incomingUrl.pathname === '/appcheck-token') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Use POST for /appcheck-token.' }, 405, cors);
      }
      return handleAppCheckTokenRequest(request, env, cors, origin);
    }

    if (
      matchesAssistantRouteSuffix(incomingUrl.pathname, '/assistant/key') ||
      matchesAssistantRouteSuffix(incomingUrl.pathname, '/assistant/key/revoke')
    ) {
      return handleAssistantKeyManageRequest(request, env, cors, origin);
    }

    if (
      matchesAssistantRouteSuffix(incomingUrl.pathname, '/v1/assistant/summary') ||
      matchesAssistantRouteSuffix(incomingUrl.pathname, '/assistant/summary')
    ) {
      return handleAssistantReadRequest(request, env, cors);
    }

    if (origin && !allowedOrigins.includes(origin)) {
      return jsonResponse({ error: 'Origin is not allowed.' }, 403, cors);
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Only GET requests are allowed for Canvas proxy routes.' }, 405, cors);
    }

    if (incomingUrl.pathname.length > MAX_PATH_LENGTH || incomingUrl.search.length > MAX_QUERY_LENGTH) {
      return jsonResponse({ error: 'Request URL exceeds allowed length.' }, 414, cors);
    }

    if (hasDisallowedQueryToken(incomingUrl.searchParams)) {
      return jsonResponse(
        { error: 'Pass Canvas credentials in the Authorization header, never in URL query parameters.' },
        400,
        cors
      );
    }

    const clientIp = extractClientIp(request);
    const ipLimit = checkRateLimit(`canvas:ip:${clientIp}`, RATE_LIMITS.canvasIp.limit);
    if (!ipLimit.allowed) {
      return jsonResponse(
        { error: 'Too many Canvas sync requests. Please wait a moment and try again.' },
        429,
        cors,
        { 'Retry-After': String(ipLimit.retryAfterSec) }
      );
    }

    // Require a valid, cryptographically verified Firebase Auth ID token for all Canvas proxy requests
    const firebaseAuthHeader = String(request.headers.get('X-Firebase-Auth') || '').trim();
    const firebaseIdToken = firebaseAuthHeader.startsWith('Bearer ')
      ? firebaseAuthHeader.slice('Bearer '.length).trim()
      : firebaseAuthHeader;
    if (!firebaseIdToken || firebaseIdToken.length < 20) {
      return jsonResponse({ error: 'Sign in to DueToday before syncing Canvas.' }, 401, cors);
    }
    const expectedProjectId = String(env?.FIREBASE_PROJECT_ID || DUETODAY_DEFAULT_PROJECT_ID).trim();
    let verified;
    try {
      verified = await verifyFirebaseIdToken(firebaseIdToken, expectedProjectId);
    } catch (err) {
      return jsonResponse({ error: `Firebase sign-in verification failed: ${err.message}` }, 401, cors);
    }

    const uidLimit = checkRateLimit(`canvas:uid:${verified.uid}`, RATE_LIMITS.canvasUid.limit);
    if (!uidLimit.allowed) {
      return jsonResponse(
        { error: 'Too many Canvas sync requests for this account. Please wait a moment.' },
        429,
        cors,
        { 'Retry-After': String(uidLimit.retryAfterSec) }
      );
    }

    const canvasHost = (request.headers.get('X-Canvas-Host') || '').trim().toLowerCase();

    if (!isAllowedCanvasHost(canvasHost, env)) {
      return jsonResponse(
        { error: `Canvas host "${canvasHost || 'missing'}" is not on the approved school allowlist.` },
        403,
        cors
      );
    }

    const pathAllowed = ALLOWED_PATH_PATTERNS.some((rx) => rx.test(incomingUrl.pathname));
    if (!pathAllowed) {
      return jsonResponse({ error: 'Endpoint path is not allowlisted.' }, 403, cors);
    }

    const isFileDownload = isCanvasFileDownloadPath(incomingUrl.pathname);
    const targetUrl = `https://${canvasHost}${incomingUrl.pathname}${incomingUrl.search}`;
    const forwardHeaders = new Headers();
    const auth = request.headers.get('Authorization');
    if (auth && auth.startsWith('Bearer ')) {
      forwardHeaders.set('Authorization', auth);
    }
    forwardHeaders.set('Accept', request.headers.get('Accept') || (isFileDownload ? '*/*' : 'application/json'));
    forwardHeaders.set('Cache-Control', 'no-cache, no-store');
    forwardHeaders.set('User-Agent', 'DueToday-Planner/1.0 (+https://b4gu3ttehkhyd-cmd.github.io/duetoday/)');

    const createTimeoutSignal = (timeoutMs) => {
      if (typeof AbortSignal?.timeout === 'function') {
        return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('Upstream Canvas timeout')), timeoutMs);
      return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
    };

    try {
      // Use manual redirect handling so an upstream redirect can never leak Authorization to another domain.
      let currentUrl = targetUrl;
      let hasLeftCanvasHost = false;
      let canSendAuth = forwardHeaders.has('Authorization');
      let upstream = null;
      let hops = 0;

      while (true) {
        const reqHeaders = new Headers();
        reqHeaders.set('Accept', forwardHeaders.get('Accept') || (isFileDownload ? '*/*' : 'application/json'));
        reqHeaders.set('Cache-Control', 'no-cache, no-store');
        reqHeaders.set('User-Agent', forwardHeaders.get('User-Agent') || 'DueToday-Planner/1.0');
        // Security invariant: NEVER forward Canvas Authorization after leaving canvasHost or after receiving a file verifier/CDN hop.
        if (canSendAuth && !hasLeftCanvasHost && forwardHeaders.has('Authorization')) {
          reqHeaders.set('Authorization', forwardHeaders.get('Authorization'));
        }

        const hopTimeout = createTimeoutSignal(CANVAS_UPSTREAM_TIMEOUT_MS);
        try {
          upstream = await fetch(currentUrl, {
            method: 'GET',
            headers: reqHeaders,
            redirect: 'manual',
            signal: hopTimeout.signal,
            cf: {
              cacheTtl: -1,
              cacheEverything: false
            }
          });
        } finally {
          hopTimeout.cleanup();
        }

        if (!CANVAS_REDIRECT_STATUSES.has(upstream.status)) {
          break;
        }

        if (hops >= MAX_CANVAS_REDIRECT_HOPS) {
          upstream.body?.cancel?.().catch(() => {});
          return jsonResponse({ error: 'Too many Canvas redirects while downloading file.' }, 502, cors);
        }

        const location = upstream.headers.get('Location') || '';
        upstream.body?.cancel?.().catch(() => {});
        if (!location.trim()) {
          return jsonResponse({ error: 'Invalid Canvas redirect response.' }, 502, cors);
        }

        let redirected;
        try {
          redirected = new URL(location, currentUrl);
        } catch {
          return jsonResponse({ error: 'Invalid Canvas redirect response.' }, 502, cors);
        }

        const redirectHost = redirected.hostname.toLowerCase();
        if (redirected.protocol !== 'https:') {
          return jsonResponse({ error: 'Blocked insecure Canvas redirect.' }, 502, cors);
        }

        if (redirectHost === canvasHost && /^\/login\b/i.test(redirected.pathname)) {
          return jsonResponse(
            { error: 'Canvas could not authorize this file download. Check your access token or open the file in Canvas.' },
            401,
            cors
          );
        }

        const sameHostAllowed =
          redirectHost === canvasHost &&
          (ALLOWED_PATH_PATTERNS.some((rx) => rx.test(redirected.pathname)) ||
            (isFileDownload && SAME_HOST_FILE_DOWNLOAD_PATH_RE.test(redirected.pathname))) &&
          !hasDisallowedQueryToken(redirected.searchParams);
        const signedFileCdnAllowed =
          isFileDownload &&
          redirectHost !== canvasHost &&
          isAllowedCanvasFileCdnUrl(redirected, canvasHost) &&
          !redirectLeaksCanvasToken(redirected.searchParams, auth);

        if (!sameHostAllowed && !signedFileCdnAllowed) {
          return jsonResponse({ error: 'Blocked cross-domain Canvas redirect.' }, 502, cors);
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

      const responseHeaders = new Headers(cors);
      responseHeaders.set('Content-Type', upstream.headers.get('Content-Type') || (isFileDownload ? 'application/octet-stream' : 'application/json'));
      const contentLen = upstream.headers.get('Content-Length');
      const contentEncoding = upstream.headers.get('Content-Encoding');
      if (isFileDownload && contentLen && !contentEncoding) {
        responseHeaders.set('Content-Length', contentLen);
      }
      const contentDisp = upstream.headers.get('Content-Disposition');
      if (isFileDownload && contentDisp) {
        responseHeaders.set('Content-Disposition', contentDisp);
      }
      responseHeaders.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      responseHeaders.set('Pragma', 'no-cache');
      responseHeaders.set('X-Content-Type-Options', 'nosniff');
      responseHeaders.set('Referrer-Policy', 'no-referrer');

      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders
      });
    } catch (err) {
      return jsonResponse({ error: `Could not reach ${canvasHost}: ${err.message}` }, 502, cors);
    }
  }
};

export {
  extractClientIp,
  checkRateLimit,
  resetRateLimitsForTest,
  hasDisallowedQueryToken,
  hasDisallowedAssistantQuerySecret,
  isAllowedCanvasHost,
  isCanvasFileDownloadPath,
  isAllowedCanvasFileCdnHost,
  isAllowedCanvasFileCdnUrl,
  isAllowedFirebaseAppId,
  verifyFirebaseIdToken,
  verifyClientAttestationForAppCheck,
  sha256Hex,
  generateAssistantApiKey,
  buildAssistantSummaryPayload,
  handleAssistantKeyManageRequest,
  handleAssistantReadRequest,
  corsHeadersFor,
  jsonResponse
};
