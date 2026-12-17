# DueToday Motion, Logo Reveal & Defensive Security Walkthrough

## Security Summary

A full defensive code and configuration audit was performed across DueToday's Cloudflare Worker proxy (`cloudflare-worker/worker.js`), Cloud Run web server (`server.mjs`), Web PWA (`web/js/`), Android app (`app/src/main/java/`), and Firestore security rules (`firestore.rules`).

### Proven Gaps Fixed

1. **Strict Canvas Host Allowlist on Cloud Run Proxy (`server.mjs`)**
   - Removed the wildcard `*.instructure.com` fallback so both the Cloudflare Worker and Node server strictly forward Canvas requests only to configured hosts (defaulting to `hkaa.instructure.com`) and reject bare IPs, `localhost`, `.local`/`.internal`, and protocol-prefixed host headers.
2. **Sliding-Window Rate Limiting Keyed on Trusted Network Identity (`cloudflare-worker/worker.js`, `server.mjs`)**
   - Added bounded sliding-window rate limits per IP and per verified Firebase UID on Canvas proxy and App Check endpoints.
   - Worker keys exclusively on `CF-Connecting-IP` (never `X-Forwarded-For` or `X-Real-IP`). Node server keys on `req.socket.remoteAddress` (using `cf-connecting-ip` only when `TRUST_CF_CONNECTING_IP=true`).
3. **Private Caching, Vary Headers & Query Token Rejection (`cloudflare-worker/worker.js`, `server.mjs`)**
   - Enforced `Cache-Control: private, no-store, no-cache, must-revalidate`, `Pragma: no-cache`, and `Vary: Origin, Authorization, X-Canvas-Host, X-Firebase-Auth` on authenticated and Canvas proxy responses.
   - Rejected requests attempting to pass Canvas or auth credentials in URL query parameters (`access_token`, `token`, `authorization`).
   - Added upstream timeouts (15s) and response size limits (5MB) on `server.mjs`, plus leading-slash normalization on canonical redirects to prevent open redirects.
4. **Hardened Firebase ID Token & App Check Verification (`cloudflare-worker/worker.js`, `server.mjs`)**
   - Enforced strict JWT token length bounds (<=8192 bytes), `typ === 'JWT'`, `alg === 'RS256'`, pinned Google issuer and project audience, `auth_time` checks, and RSA JWK key-type/algorithm/use checks.
   - Changed Firebase App Check `appId` verification to fail closed when a project has no configured allowlist.
5. **Email Canonicalization, Unicode/Confusable Defense & Input Bounds (`web/js/security-utils.js`, `web/js/firebase.js`, `GoogleAuthHelper.kt`)**
   - Canonicalized auth emails with NFKC normalization, stripped invisible/bidirectional control characters, rejected non-ASCII homoglyphs and over-254-char addresses (no silent truncation collisions), enforced password length bounds (6–1024), and sanitized display names (<=80 chars).
6. **Prototype Pollution & Backtracking/Oversized Input Protections (`web/js/security-utils.js`, `web/js/canvas.js`, `web/js/schedule-scanner.js`, `web/js/ai.js`, `IcsFeedParser.kt`, `UrlSecurityValidator.kt`, `MhtmlTextExtractor.kt`)**
   - Added `safeJsonParse` stripping `__proto__`, `constructor`, and `prototype` keys.
   - Replaced backtracking bracket regexes with linear-time `splitCanvasBracketSummary` on Web and Android.
   - Bounded ICS, schedule text, HTML-to-plain, URL, and MHTML extraction sizes across both Web and Android.

### Already Strong / Platform-Handled / Not Applicable

- **Firestore Access Control (`firestore.rules`)**: Already enforces default-deny, strict per-user ownership (`isOwner(userId)`), verified-email admin checks, `accessToken == ''` on Canvas integration docs, and field/size whitelists. No rule changes were needed.
- **SAML, GraphQL, Custom 2FA, Custom WebSockets, XML/XXE**: Not present in the codebase (`DOMParser` only parses `text/html`).
- **Randomness & Cryptography**: No hand-rolled crypto or `Math.random()` security tokens; Android uses Keystore AES-256-GCM (`SecureCredentialsStore.kt`) with `allowBackup="false"`, and auth tokens remain device-local.
- **HTTP/2 Rapid Reset & Layer-4 Floods**: Handled at the Cloudflare / Cloud Run / Firebase edge, complemented in code by the new bounded rate limiters and input caps.

---

## PoC Verification

All checks ran locally using safe unit tests and ephemeral test keys (no live services attacked, no real account deletion tested):

- **Proxy & Web Security Test Suite (`node --test cloudflare-worker/security.test.mjs`)** — **8/8 passing**:
  1. Verifies valid RS256 Firebase ID tokens with ephemeral RSA test keys and rejects `alg=none`, `HS256`, wrong issuer, wrong audience, expired tokens, oversized tokens (>8192), and non-RSA JWKs on both Worker and Node server.
  2. Verifies `hkaa.instructure.com` is allowed while `evil.instructure.com`, `localhost`, `127.0.0.1`, `169.254.169.254`, and protocol-prefixed hosts are blocked on both proxies.
  3. Verifies Firebase App Check `appId` validation fails closed on unknown projects/apps.
  4. Verifies Worker ignores spoofed `X-Forwarded-For`/`X-Real-IP` headers (uses `CF-Connecting-IP` only), Node server ignores `x-forwarded-for`, and sliding-window rate limits trigger at threshold.
  5. Verifies `Cache-Control: private, no-store, no-cache, must-revalidate` and `Vary` headers on Worker responses.
  6. Verifies query-string token rejection (`?access_token=...`, `?token=...`).
  7. Verifies email canonicalization blocks Cyrillic homoglyphs, bidirectional control chars, and >254-char truncation collisions.
  8. Verifies `safeJsonParse` strips prototype-pollution keys and linear/bounded parsers process pathological repeated `[` and oversized ICS/schedule inputs in milliseconds.
- **Syntax, Build & Android Verification**:
  - `npm run lint` and `npm run build` passed.
  - `node --check` passed on all modified/created JS & MJS files.
  - Android `compile_applet` and `./gradlew :app:testDebugUnitTest` passed.
  - `.github/scripts/detect_android_changes.py` verified web-only files classify as `non-android` and `app/` files classify as `android`.
  - Zero remaining `linear` CSS timings or `LinearEasing` Compose specs verified via `grep`.
