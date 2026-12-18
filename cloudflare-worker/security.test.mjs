import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

import {
  extractClientIp as workerExtractClientIp,
  checkRateLimit as workerCheckRateLimit,
  resetRateLimitsForTest as workerResetRateLimits,
  hasDisallowedQueryToken as workerHasDisallowedQueryToken,
  isAllowedCanvasHost as workerIsAllowedCanvasHost,
  isAllowedFirebaseAppId as workerIsAllowedFirebaseAppId,
  verifyFirebaseIdToken as workerVerifyFirebaseIdToken,
  verifyClientAttestationForAppCheck as workerVerifyAttestation,
  corsHeadersFor as workerCorsHeadersFor,
  jsonResponse as workerJsonResponse
} from './worker.js';

import {
  buildSafeCanonicalServerRedirect,
  extractClientIp as serverExtractClientIp,
  checkRateLimit as serverCheckRateLimit,
  resetRateLimitsForTest as serverResetRateLimits,
  hasDisallowedQueryToken as serverHasDisallowedQueryToken,
  isAllowedCanvasHost as serverIsAllowedCanvasHost,
  isAllowedFirebaseAppId as serverIsAllowedFirebaseAppId,
  verifyFirebaseIdToken as serverVerifyFirebaseIdToken,
  verifyServerAppCheckAttestation,
  evaluateServerAiEntitlement
} from '../server.mjs';

import {
  buildSafeAuthContinueUrl,
  canonicalizeEmail,
  isAllowedAppOrigin,
  resolveSafeCanonicalRedirect,
  sanitizeSafeRelativePath,
  validatePasswordBounds,
  sanitizeDisplayName,
  safeJsonParse,
  splitCanvasBracketSummary
} from '../web/js/security-utils.js';

import { parseCanvasIcsText } from '../web/js/canvas.js';
import {
  parseScheduleFromPlainText,
  cleanCardTitle,
  computeSafeOcrDimensions
} from '../web/js/schedule-scanner.js';

const PROJECT_ID = 'gen-lang-client-0478206806';
const NOW_SEC = 1_750_000_000;

function toBase64Url(input) {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createTestRsaKeypair(kid = 'test-key-1') {
  const pair = await webcrypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['sign', 'verify']
  );
  const publicJwk = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
  publicJwk.kid = kid;
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';
  return { privateKey: pair.privateKey, jwks: [publicJwk], kid };
}

async function signJwt(header, payload, privateKey) {
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const sig = privateKey
    ? await webcrypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        privateKey,
        new TextEncoder().encode(signingInput)
      )
    : Buffer.from('unsigned');
  return `${signingInput}.${toBase64Url(sig)}`;
}

function validPayload(overrides = {}) {
  return {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    sub: 'uid_student_123',
    user_id: 'uid_student_123',
    iat: NOW_SEC - 60,
    auth_time: NOW_SEC - 60,
    exp: NOW_SEC + 3600,
    email: 'student@example.com',
    email_verified: true,
    ...overrides
  };
}

test('JWT verification pins RS256, iss, aud, exp, size, and JWK type on Worker and Server', async () => {
  const { privateKey, jwks, kid } = await createTestRsaKeypair();
  const opts = { jwksOverride: jwks, nowSec: NOW_SEC };

  const goodJwt = await signJwt({ alg: 'RS256', typ: 'JWT', kid }, validPayload(), privateKey);
  for (const verify of [workerVerifyFirebaseIdToken, serverVerifyFirebaseIdToken]) {
    const ok = await verify(goodJwt, PROJECT_ID, opts);
    assert.equal(ok.uid, 'uid_student_123');

    // alg: none rejected
    const noneJwt = await signJwt({ alg: 'none', typ: 'JWT', kid }, validPayload(), null);
    await assert.rejects(() => verify(noneJwt, PROJECT_ID, opts));

    // alg: HS256 rejected (algorithm confusion)
    const hsJwt = await signJwt({ alg: 'HS256', typ: 'JWT', kid }, validPayload(), privateKey);
    await assert.rejects(() => verify(hsJwt, PROJECT_ID, opts));

    // wrong issuer rejected
    const badIssJwt = await signJwt(
      { alg: 'RS256', typ: 'JWT', kid },
      validPayload({ iss: 'https://evil.example.com/' }),
      privateKey
    );
    await assert.rejects(() => verify(badIssJwt, PROJECT_ID, opts));

    // wrong audience rejected
    const badAudJwt = await signJwt(
      { alg: 'RS256', typ: 'JWT', kid },
      validPayload({ aud: 'other-project' }),
      privateKey
    );
    await assert.rejects(() => verify(badAudJwt, PROJECT_ID, opts));

    // expired token rejected (beyond 30s clock-skew tolerance)
    const expiredJwt = await signJwt(
      { alg: 'RS256', typ: 'JWT', kid },
      validPayload({ exp: NOW_SEC - 60 }),
      privateKey
    );
    await assert.rejects(() => verify(expiredJwt, PROJECT_ID, opts));

    // oversized token (>8192) rejected
    await assert.rejects(() => verify('a'.repeat(9000), PROJECT_ID, opts));

    // non-RSA JWK rejected
    const badJwk = [{ ...jwks[0], kty: 'oct' }];
    await assert.rejects(() => verify(goodJwt, PROJECT_ID, { jwksOverride: badJwk, nowSec: NOW_SEC }));
  }
});

test('Canvas host allowlist restricts to HKAA Canvas and blocks SSRF / wildcard bypasses', () => {
  const allowed = ['hkaa.instructure.com', 'HKAA.INSTRUCTURE.COM'];
  const blocked = [
    'https://hkaa.instructure.com/',
    'evil.instructure.com',
    'other-school.instructure.com',
    'localhost',
    '127.0.0.1',
    '169.254.169.254',
    'hkaa.instructure.com.evil.com',
    ''
  ];

  for (const host of allowed) {
    assert.equal(workerIsAllowedCanvasHost(host, {}), true, `Worker should allow ${host}`);
    assert.equal(serverIsAllowedCanvasHost(host), true, `Server should allow ${host}`);
  }
  for (const host of blocked) {
    assert.equal(workerIsAllowedCanvasHost(host, {}), false, `Worker should block ${host}`);
    assert.equal(serverIsAllowedCanvasHost(host), false, `Server should block ${host}`);
  }
});

test('Firebase App Check appId validation fails closed on unknown projects/apps', () => {
  assert.equal(
    workerIsAllowedFirebaseAppId('1:657237958495:web:2c4b47d176ef89166fb468', PROJECT_ID, {}),
    true
  );
  assert.equal(
    serverIsAllowedFirebaseAppId('1:657237958495:web:2c4b47d176ef89166fb468', PROJECT_ID),
    true
  );
  assert.equal(workerIsAllowedFirebaseAppId('1:999999999999:web:attacker', PROJECT_ID, {}), false);
  assert.equal(serverIsAllowedFirebaseAppId('1:999999999999:web:attacker', PROJECT_ID), false);
  assert.equal(workerIsAllowedFirebaseAppId('1:657237958495:web:2c4b47d176ef89166fb468', 'unknown-proj', {}), false);
  assert.equal(serverIsAllowedFirebaseAppId('1:657237958495:web:2c4b47d176ef89166fb468', 'unknown-proj'), false);
});

test('Rate limiter ignores spoofed X-Forwarded-For headers and enforces window limits', () => {
  workerResetRateLimits();
  serverResetRateLimits();

  const workerReq = new Request('https://duetoday.app/api/v1/courses', {
    headers: {
      'CF-Connecting-IP': '203.0.113.10',
      'X-Forwarded-For': '1.2.3.4, 5.6.7.8',
      'X-Real-IP': '9.9.9.9'
    }
  });
  assert.equal(workerExtractClientIp(workerReq), '203.0.113.10');

  const spoofOnlyWorkerReq = new Request('https://duetoday.app/api/v1/courses', {
    headers: { 'X-Forwarded-For': '1.2.3.4' }
  });
  assert.equal(workerExtractClientIp(spoofOnlyWorkerReq), 'unknown');

  const mockNodeReq = {
    headers: { 'x-forwarded-for': '8.8.8.8', 'cf-connecting-ip': '198.51.100.7' },
    socket: { remoteAddress: '192.0.2.42' }
  };
  assert.equal(serverExtractClientIp(mockNodeReq), '192.0.2.42');

  for (const checkLimit of [workerCheckRateLimit, serverCheckRateLimit]) {
    const key = `test-bucket-${Math.random()}`;
    const t0 = 1_750_000_000_000;
    assert.equal(checkLimit(key, 2, 60_000, t0).allowed, true);
    assert.equal(checkLimit(key, 2, 60_000, t0 + 100).allowed, true);
    assert.equal(checkLimit(key, 2, 60_000, t0 + 200).allowed, false);
    assert.equal(checkLimit(key, 2, 60_000, t0 + 61_000).allowed, true);
  }
});

test('Worker responses set private/no-store Cache-Control and proper Vary headers', () => {
  const cors = workerCorsHeadersFor('https://duetoday.app', {});
  const res = workerJsonResponse({ ok: true }, 200, cors);
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store, no-cache, must-revalidate');
  assert.equal(res.headers.get('Pragma'), 'no-cache');
  const vary = res.headers.get('Vary') || '';
  assert.ok(vary.includes('Origin'));
  assert.ok(vary.includes('Authorization'));
  assert.ok(vary.includes('X-Canvas-Host'));
  assert.ok(vary.includes('X-Firebase-Auth'));
});

test('Query tokens are rejected on both Worker and Server', () => {
  assert.equal(workerHasDisallowedQueryToken(new URLSearchParams('?access_token=secret')), true);
  assert.equal(workerHasDisallowedQueryToken(new URLSearchParams('?token=abc')), true);
  assert.equal(workerHasDisallowedQueryToken(new URLSearchParams('?per_page=100')), false);

  assert.equal(serverHasDisallowedQueryToken('?access_token=secret'), true);
  assert.equal(serverHasDisallowedQueryToken('?authorization=Bearer+x'), true);
  assert.equal(serverHasDisallowedQueryToken('?per_page=100'), false);
});

test('Email canonicalization prevents Unicode confusables, bidi chars, and truncation collisions', () => {
  const good = canonicalizeEmail('  Student.Name@Example.COM  ');
  assert.equal(good.ok, true);
  assert.equal(good.email, 'student.name@example.com');

  // Cyrillic 'а' homoglyph rejected
  const homoglyph = canonicalizeEmail('st\u0430ff@example.com');
  assert.equal(homoglyph.ok, false);

  // Over-long email (>254) rejected rather than truncated
  const overlong = canonicalizeEmail(`${'a'.repeat(60)}@${'b'.repeat(200)}.com`);
  assert.equal(overlong.ok, false);

  // Password bounds
  assert.equal(validatePasswordBounds('short').ok, false);
  assert.equal(validatePasswordBounds('a'.repeat(1025)).ok, false);
  assert.equal(validatePasswordBounds('validPass123!').ok, true);

  // Display name strips control chars and bounds length
  const cleanName = sanitizeDisplayName('  Alice\u202E\u0000  Student  ');
  assert.equal(cleanName, 'Alice Student');
  assert.ok(sanitizeDisplayName('x'.repeat(200)).length <= 80);
});

test('safeJsonParse blocks prototype pollution and parsers resist ReDoS / oversized inputs', () => {
  const parsed = safeJsonParse('{"ok":1,"__proto__":{"polluted":true},"constructor":{"bad":1},"nested":{"prototype":{"x":1}}}');
  assert.equal(parsed.ok, 1);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.nested, 'prototype'), false);

  // Linear-time bracket splitter on normal and pathological inputs
  const normalSplit = splitCanvasBracketSummary('Homework 3 [MATH-101]');
  assert.equal(normalSplit.title, 'Homework 3');
  assert.equal(normalSplit.courseName, 'MATH-101');

  const evilSummary = `${'['.repeat(20_000)}Homework [MATH-101]`;
  const t0 = performance.now();
  const split = splitCanvasBracketSummary(evilSummary);
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 50, `Expected linear-time parsing (<50ms), got ${elapsedMs.toFixed(1)}ms`);
  assert.ok(split.title.length <= 500);

  // Oversized ICS & plain text inputs bounded without throwing or hanging
  const hugeIcs = 'BEGIN:VCALENDAR\n' + 'SUMMARY:Test\n'.repeat(50_000) + 'END:VCALENDAR';
  const icsRes = parseCanvasIcsText(hugeIcs, 'hkaa.instructure.com');
  assert.ok(Array.isArray(icsRes.items));

  const hugePlain = 'Monday 9:00 AM - 10:00 AM Physics\n'.repeat(10_000);
  const plainRes = parseScheduleFromPlainText(hugePlain);
  assert.ok(Array.isArray(plainRes.classes));
});

test('Email & password validators expose consistent .email/.password and .value fields', () => {
  const emailRes = canonicalizeEmail('Student@HKAA.edu.hk');
  assert.equal(emailRes.ok, true);
  assert.equal(emailRes.email, 'student@hkaa.edu.hk');
  assert.equal(emailRes.value, 'student@hkaa.edu.hk');

  const pwdRes = validatePasswordBounds('SecurePass123!');
  assert.equal(pwdRes.ok, true);
  assert.equal(pwdRes.password, 'SecurePass123!');
  assert.equal(pwdRes.value, 'SecurePass123!');
});

test('OAuth & redirect allowlist blocks external, protocol-relative, encoded, backslash, and subdomain-spoof URLs', () => {
  // Exact production & local dev origins allowed
  const allowedOrigins = [
    'https://duetodays.com',
    'https://www.duetodays.com',
    'https://b4gu3ttehkhyd-cmd.github.io',
    'https://duetoday-657237958495.europe-west1.run.app',
    'https://duetoday.ai.studio',
    'http://localhost:8080',
    'http://127.0.0.1:3000'
  ];
  for (const origin of allowedOrigins) {
    assert.equal(isAllowedAppOrigin(origin), true, `Expected allowed origin: ${origin}`);
  }

  // Disallowed external, subdomain spoofs, userinfo, non-HTTPS prod, wildcards, and path-bearing inputs
  const rejectedOrigins = [
    '',
    '*',
    'https://*.duetodays.com',
    'https://evil.com',
    'https://duetodays.com.evil.com',
    'https://evil-duetodays.com',
    'https://sub.duetodays.com',
    'https://duetodays.com@evil.com',
    'http://duetodays.com',
    'javascript:alert(1)',
    'data:text/html,<h1>x</h1>',
    'https://duetodays.com/extra-path',
    'https://duetodays.com?next=https://evil.com',
    'https://localhost.evil.com',
    'http://localhost:99999'
  ];
  for (const origin of rejectedOrigins) {
    assert.equal(isAllowedAppOrigin(origin), false, `Expected rejected origin: ${origin}`);
  }

  // Safe relative path sanitization rejects open/encoded/backslash/traversal paths
  assert.equal(sanitizeSafeRelativePath('/'), '/');
  assert.equal(sanitizeSafeRelativePath('/index.html'), '/');
  assert.equal(sanitizeSafeRelativePath('/privacy.html'), '/privacy.html');
  assert.equal(sanitizeSafeRelativePath('/accessibility.html'), '/accessibility.html');

  const maliciousPaths = [
    'https://evil.com',
    'http://evil.com/login',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\evil.com',
    '/%2f%2fevil.com',
    '/%2Fevil.com',
    '/%5cevil.com',
    '/%252f%252fevil.com',
    '/%255cevil.com',
    '/javascript:alert(1)',
    '/../etc/passwd',
    '/privacy.html\r\nLocation: https://evil.com'
  ];
  for (const badPath of maliciousPaths) {
    assert.equal(sanitizeSafeRelativePath(badPath), '/', `Expected fallback '/' for ${badPath}`);
    assert.equal(
      buildSafeCanonicalServerRedirect(badPath, ''),
      'https://duetodays.com/',
      `Server redirect must sanitize ${badPath}`
    );
  }

  // Auth continueUrl pins allowed origins (canonicalizing www -> apex) and rejects spoofed origins
  assert.equal(
    buildSafeAuthContinueUrl({ origin: 'https://www.duetodays.com', pathname: '/index.html' }),
    'https://duetodays.com/'
  );
  assert.equal(
    buildSafeAuthContinueUrl({ origin: 'https://duetodays.com.evil.com', pathname: '//evil.com' }),
    'https://duetodays.com/'
  );
  assert.equal(
    buildSafeAuthContinueUrl({ origin: 'http://localhost:8080', pathname: '/%2f%2fevil.com' }),
    'http://localhost:8080/'
  );

  // Canonical redirect helper never redirects unknown/spoofed hosts and always lands on https://duetodays.com
  assert.equal(
    resolveSafeCanonicalRedirect({
      href: 'https://www.duetodays.com/accessibility.html',
      hostname: 'www.duetodays.com',
      protocol: 'https:',
      pathname: '/accessibility.html'
    }),
    'https://duetodays.com/accessibility.html'
  );
  assert.equal(
    resolveSafeCanonicalRedirect({
      href: 'https://www.duetodays.com//evil.com',
      hostname: 'www.duetodays.com',
      protocol: 'https:',
      pathname: '//evil.com'
    }),
    'https://duetodays.com/'
  );
  assert.equal(
    resolveSafeCanonicalRedirect({
      href: 'https://duetodays.com.evil.com/',
      hostname: 'duetodays.com.evil.com',
      protocol: 'https:',
      pathname: '/'
    }),
    null
  );

  // Worker CORS does not echo spoofed origins
  for (const spoof of ['https://evil.com', 'https://duetodays.com.evil.com', 'https://evil-duetodays.com']) {
    const cors = workerCorsHeadersFor(spoof, {});
    assert.notEqual(cors['Access-Control-Allow-Origin'], spoof);
  }
});

test('M4: App Check minting rejects unattested requests, bad origins, and unconfigured verifiers, and succeeds only with valid attestation', async () => {
  const webAppId = '1:657237958495:web:2c4b47d176ef89166fb468';
  const androidAppId = '1:657237958495:android:c99c8e18e6ef89166fb468';

  for (const verifyFn of [workerVerifyAttestation, verifyServerAppCheckAttestation]) {
    // Web request without Origin rejected
    const noOrigin = await verifyFn({
      appId: webAppId,
      body: { turnstileToken: 'tok_123' },
      origin: '',
      clientIp: '203.0.113.10',
      env: { TURNSTILE_SECRET_KEY: 'secret_ts' }
    });
    assert.equal(noOrigin.ok, false);
    assert.equal(noOrigin.status, 403);

    // Web request with disallowed Origin rejected
    const badOrigin = await verifyFn({
      appId: webAppId,
      body: { turnstileToken: 'tok_123' },
      origin: 'https://evil.example.com',
      clientIp: '203.0.113.10',
      env: { TURNSTILE_SECRET_KEY: 'secret_ts' }
    });
    assert.equal(badOrigin.ok, false);
    assert.equal(badOrigin.status, 403);

    // Web request with identity/appId only (no attestation token) rejected
    const identityOnly = await verifyFn({
      appId: webAppId,
      body: {},
      origin: 'https://duetodays.com',
      clientIp: '203.0.113.10',
      env: { TURNSTILE_SECRET_KEY: 'secret_ts' }
    });
    assert.equal(identityOnly.ok, false);
    assert.equal(identityOnly.status, 403);

    // Web Turnstile fails closed with 503 if secret not configured
    const unconfigured = await verifyFn({
      appId: webAppId,
      body: { turnstileToken: 'tok_123' },
      origin: 'https://duetodays.com',
      clientIp: '203.0.113.10',
      env: {}
    });
    assert.equal(unconfigured.ok, false);
    assert.equal(unconfigured.status, 503);

    // Web Turnstile rejects hostname mismatch
    const hostMismatch = await verifyFn({
      appId: webAppId,
      body: { turnstileToken: 'tok_123' },
      origin: 'https://duetodays.com',
      clientIp: '203.0.113.10',
      env: { TURNSTILE_SECRET_KEY: 'secret_ts' },
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: true, hostname: 'attacker.example.com' }), { status: 200 })
    });
    assert.equal(hostMismatch.ok, false);
    assert.equal(hostMismatch.status, 403);

    // Web Turnstile succeeds when verified and hostname matches
    const webOk = await verifyFn({
      appId: webAppId,
      body: { turnstileToken: 'tok_valid' },
      origin: 'https://duetodays.com',
      clientIp: '203.0.113.10',
      env: { TURNSTILE_SECRET_KEY: 'secret_ts' },
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: true, hostname: 'duetodays.com' }), { status: 200 })
    });
    assert.equal(webOk.ok, true);
    assert.equal(webOk.method, 'turnstile');

    // Android without Play Integrity token rejected
    const androidNoToken = await verifyFn({
      appId: androidAppId,
      body: {},
      origin: '',
      clientIp: '203.0.113.10',
      accessToken: 'goog_tok',
      env: { PLAY_INTEGRITY_PACKAGE_NAME: 'com.aistudio.duetoday.qvxrmk' }
    });
    assert.equal(androidNoToken.ok, false);
    assert.equal(androidNoToken.status, 403);

    // Android fails closed if verifier/credentials unconfigured
    const androidUnconfigured = await verifyFn({
      appId: androidAppId,
      body: { playIntegrityToken: 'integrity_tok' },
      origin: '',
      clientIp: '203.0.113.10',
      accessToken: '',
      env: {}
    });
    assert.equal(androidUnconfigured.ok, false);
    assert.equal(androidUnconfigured.status, 503);

    // Android rejects weak integrity verdict
    const androidWeak = await verifyFn({
      appId: androidAppId,
      body: { playIntegrityToken: 'integrity_tok' },
      origin: '',
      clientIp: '203.0.113.10',
      accessToken: 'goog_tok',
      env: { PLAY_INTEGRITY_PACKAGE_NAME: 'com.aistudio.duetoday.qvxrmk' },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            tokenPayloadExternal: {
              requestDetails: { requestPackageName: 'com.aistudio.duetoday.qvxrmk' },
              appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' },
              deviceIntegrity: { deviceRecognitionVerdict: [] }
            }
          }),
          { status: 200 }
        )
    });
    assert.equal(androidWeak.ok, false);
    assert.equal(androidWeak.status, 403);

    // Android succeeds with genuine Play Integrity verdict
    const androidOk = await verifyFn({
      appId: androidAppId,
      body: { playIntegrityToken: 'integrity_tok' },
      origin: '',
      clientIp: '203.0.113.10',
      accessToken: 'goog_tok',
      env: { PLAY_INTEGRITY_PACKAGE_NAME: 'com.aistudio.duetoday.qvxrmk' },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            tokenPayloadExternal: {
              requestDetails: { requestPackageName: 'com.aistudio.duetoday.qvxrmk' },
              appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED' },
              deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] }
            }
          }),
          { status: 200 }
        )
    });
    assert.equal(androidOk.ok, true);
    assert.equal(androidOk.method, 'play_integrity');
  }
});

test('L13 & L3: Server AI entitlement blocks unpaid paid-tier requests, exhausted free tier, expired buckets, and unverified admin claims', () => {
  const nowMs = Date.UTC(2026, 11, 17, 12, 0, 0);

  // Unpaid user requesting NEON denied
  const unpaidNeon = evaluateServerAiEntitlement({
    email: 'student@gmail.com',
    emailVerified: true,
    requestedModel: 'NEON',
    subscription: null,
    nowMs
  });
  assert.equal(unpaidNeon.allowed, false);
  assert.equal(unpaidNeon.statusCode, 403);

  // Exhausted free-lite user denied
  const exhaustedFree = evaluateServerAiEntitlement({
    email: 'student@gmail.com',
    emailVerified: true,
    requestedModel: 'FREE_LITE',
    subscription: { freeLiteUsed: 100 },
    nowMs
  });
  assert.equal(exhaustedFree.allowed, false);
  assert.equal(exhaustedFree.statusCode, 403);

  // Active free-lite allowed + returns +1 consume patch
  const freeOk = evaluateServerAiEntitlement({
    email: 'student@gmail.com',
    emailVerified: true,
    requestedModel: 'FREE_LITE',
    subscription: { freeLiteUsed: 12 },
    nowMs
  });
  assert.equal(freeOk.allowed, true);
  assert.equal(freeOk.consumePatch.mode, 'freeLite');
  assert.equal(freeOk.consumePatch.nextFreeLiteUsed, 13);

  // Expired paid bucket denied even if other tier or legacy limit looks non-zero
  const expiredNeon = evaluateServerAiEntitlement({
    email: 'student@gmail.com',
    emailVerified: true,
    requestedModel: 'NEON',
    subscription: {
      plan: 'BUNDLE_ALL',
      monthlyLimit: 180,
      expiresAtMillis: nowMs + 86_400_000,
      neonLimit: 80,
      neonUsed: 0,
      neonExpiresAtMillis: nowMs - 1000,
      flashLimit: 100,
      flashUsed: 0,
      flashExpiresAtMillis: nowMs + 86_400_000
    },
    nowMs
  });
  assert.equal(expiredNeon.allowed, false);
  assert.equal(expiredNeon.statusCode, 403);

  // Unexpired Flash bucket allowed
  const flashOk = evaluateServerAiEntitlement({
    email: 'student@gmail.com',
    emailVerified: true,
    requestedModel: 'FLASH_38',
    subscription: {
      plan: 'BUNDLE_ALL',
      monthlyLimit: 180,
      requestsUsed: 5,
      flashLimit: 100,
      flashUsed: 5,
      flashExpiresAtMillis: nowMs + 86_400_000
    },
    nowMs
  });
  assert.equal(flashOk.allowed, true);
  assert.equal(flashOk.consumePatch.mode, 'bucket');
  assert.equal(flashOk.consumePatch.nextUsed, 6);

  // L3: Admin email with emailVerified=false gets NO admin bypass
  const unverifiedAdmin = evaluateServerAiEntitlement({
    email: 'jeffreythepie@gmail.com',
    emailVerified: false,
    requestedModel: 'NEON',
    subscription: null,
    nowMs
  });
  assert.equal(unverifiedAdmin.allowed, false);
  assert.equal(Boolean(unverifiedAdmin.isAdmin), false);

  // Verified admin gets bypass
  const verifiedAdmin = evaluateServerAiEntitlement({
    email: 'jeffreythepie@gmail.com',
    emailVerified: true,
    requestedModel: 'NEON',
    subscription: null,
    nowMs
  });
  assert.equal(verifiedAdmin.allowed, true);
  assert.equal(verifiedAdmin.isAdmin, true);
});

test('L14, L15, L16: parseCanvasIcsText pathological brackets, cleanCardTitle punctuation, and computeSafeOcrDimensions bounds are linear and capped', () => {
  // L14: Pathological bracket SUMMARY through full parseCanvasIcsText pipeline
  const pathologicalIcs = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:evt_bracket_1',
    `SUMMARY:${'['.repeat(20_000)}Problem Set [MATH-201]`,
    'DTSTART:20261220T120000Z',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\n');
  const tIcsStart = performance.now();
  const parsedIcs = parseCanvasIcsText(pathologicalIcs, 'hkaa.instructure.com');
  const icsElapsed = performance.now() - tIcsStart;
  assert.ok(icsElapsed < 50, `Expected parseCanvasIcsText < 50ms, got ${icsElapsed.toFixed(1)}ms`);
  assert.equal(parsedIcs.items.length, 1);
  assert.ok(parsedIcs.items[0].title.length <= 400);

  // L15: Pathological trailing/leading punctuation in cleanCardTitle
  assert.equal(cleanCardTitle('•• -- Biology B | -- '), 'Biology B');
  const evilTitle = `   ${'•-| '.repeat(12_500)}AP Chemistry`;
  const tCleanStart = performance.now();
  const cleaned = cleanCardTitle(evilTitle);
  const cleanElapsed = performance.now() - tCleanStart;
  assert.ok(cleanElapsed < 50, `Expected cleanCardTitle < 50ms, got ${cleanElapsed.toFixed(1)}ms`);
  assert.equal(typeof cleaned, 'string');

  // L16: computeSafeOcrDimensions enforces <=2x upscale, <=2400px edge, <=4.5M px, and rejects huge/invalid sizes
  const smallUpscale = computeSafeOcrDimensions(800, 600);
  assert.deepEqual(smallUpscale, { width: 1600, height: 1200 });

  const tallBounded = computeSafeOcrDimensions(100, 8000);
  assert.ok(Math.max(tallBounded.width, tallBounded.height) <= 2400);
  assert.ok(tallBounded.width * tallBounded.height <= 4_500_000);

  const square4k = computeSafeOcrDimensions(4000, 4000);
  assert.ok(Math.max(square4k.width, square4k.height) <= 2400);
  assert.ok(square4k.width * square4k.height <= 4_500_000);

  assert.throws(() => computeSafeOcrDimensions(0, 500));
  assert.throws(() => computeSafeOcrDimensions(20_000, 20_000));
});

