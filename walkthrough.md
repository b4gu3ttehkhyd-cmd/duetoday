# DueToday Defensive Security & Hardening Walkthrough

## Security Summary

A full defensive audit was completed against the 26 findings across DueToday's Firestore security rules (`firestore.rules`), Cloudflare Worker (`cloudflare-worker/worker.js`), Cloud Run web server (`server.mjs`), Web PWA (`web/js/`), and Android app (`app/src/main/java/`). Every finding was audited against the current codebase before patching: **1 was already fixed**, **25 were fixed**, and **0 were false positives**.

### Already Fixed Prior to Audit

1. **Web Calendar Summary Parsing (`web/js/canvas.js`, `web/js/security-utils.js`)**
   - `parseCanvasIcsText` bounds input length, line count, event count, and field sizes, and delegates bracket suffix parsing to linear-time `splitCanvasBracketSummary` (`.endsWith(']')`, `.lastIndexOf('[')`, `.slice()` — zero backtracking regexes).

### Fixed Across Firestore Rules, Server, Worker, Web & Android

1. **Server & Firestore AI Entitlement, Receipt Replay, Billing Cycle & Profile Deletion (`firestore.rules`, `server.mjs`, `CloudSyncRepository.kt`, `web/js/firebase.js`)**
   - Added an immutable `/ai_receipt_claims/{receiptHash}` ledger (`update`/`delete: false`) and atomic claim verification (`!exists` + `existsAfter`) so payment receipts cannot be replayed after resubmission or admin cleanup.
   - Removed self-approval/auto-approved receipt paths in Firestore rules; student requests are restricted to `PENDING`, `aiVerified == false`, and `needsAdminReview == true`.
   - Enforced unexpired bucket windows (`bucketExpiry > request.time.toMillis()`) and unexpired legacy windows (`expiresAtMillis > request.time.toMillis()`), plus exact server-clock UTC `YYYY-MM` rollover (`serverCurrentCycleKey()`) so future `cycleKey` tampering or cheaper-tier renewal of expired quotas is blocked.
   - Restricted deletion of `ai_access/subscription` and `ai_payment_requests` to verified admins so account deletion cannot erase lifetime allowances (`freeLiteUsed`, `circleTrialClaimed`) or receipt history; updated web account deletion to skip admin-only collections cleanly.
   - Optimized `isValidAiSubscriptionUpdate` with single-pass `affectedKeys` short-circuiting so bucket/legacy updates stay well within Firestore's 1,000-expression ceiling.
   - Enforced server-side Firebase ID token verification, Firestore subscription quota lookup/deduction, and unpaid/unverified-admin gating on `server.mjs` (`/api/ai/generate`, `/canvas-proxy/ai/generate`, `/appcheck-token`).
   - Required `emailVerified == true` on all Android, Web, Server, and Firestore admin checks.
2. **App Check Attestation Enforcement (`cloudflare-worker/worker.js`, `server.mjs`, `AppCheckHelper.kt`, `web/js/firebase.js`)**
   - Required verified Origin + Turnstile/reCAPTCHA (`:web:`) or Play Integrity (`:android:`) before minting App Check tokens (failing closed without configuring secrets), and wired native Play Integrity on Android.
3. **Sign-Out, Account Switch & Deletion Isolation (`CanvasRepository.kt`, `MainViewModel.kt`, `MainActivity.kt`, `ScreenAssistService.kt`, `ScreenAssistState.kt`, `AccountCoursesScreen.kt`, `web/js/app.js`, `web/js/firebase.js`)**
   - Gated `MainUiState` publishing and Focus Timer state/notification reconciliation behind `accountIsolated`.
   - Added Firebase auth listener + sign-out cleanup to stop `ScreenAssistService` and clear answers/workspace context.
   - Cleared Canvas/widget snapshots and persisted filters on sign-out/account switch, and guarded manual cloud uploads (`pushAllLocalToCloud`) with `ensureLocalAccountIsolation()` and owner verification.
   - Added monotonic `authSessionGeneration` guards around async Canvas persistence on Web, and re-verified the active signed-in UID before every destructive account deletion batch and `deleteUser` call.
4. **Home Screen Widget Ownership & Per-Record Action Tokens (`WidgetActionAuth.kt`, `WidgetActionReceiver.kt`, `WidgetRenderer.kt`, `DueTodayWidgetListService.kt`, `WidgetConfigStore.kt`, `WidgetDataSnapshot.kt`)**
   - Bound widget snapshots and remote adapter queries to `ownerUid`, returning empty/signed-out states when logged out or mismatched.
   - Signed widget buttons and list fill-in templates with an app-private HMAC-SHA256 token tied to `(ownerUid, appWidgetId, kindId, action, targetId)`, verified placed widget kinds/actions, and rotated the HMAC secret on sign-out/account switch.
5. **Private Host/Redirect SSRF Blocks & Workspace Calendar Ownership (`UrlSecurityValidator.kt`, `CanvasRepository.kt`, `GoogleWorkspaceSyncManager.kt`)**
   - Added `safePublicDns` (blocking loopback, RFC1918, link-local/metadata `169.254.0.0/16`, CGNAT, and private IPv6/IPv4-mapped addresses) and `executeWithSafeRedirects` (re-validating redirects and stripping `Authorization`/`Cookie` on cross-origin hops) across Canvas API and `.ics` requests while preserving `hkaa.instructure.com`.
   - Restricted Google Workspace sync via `minAccessRole=owner` and `isOwnedDueTodayCalendarEntry` so shared writer calendars named `DueToday` or primary calendars cannot be targeted.
6. **Bounded Parsers, Regexes & OCR Memory (`IcsFeedParser.kt`, `ScheduleScreenshotExtractor.kt`, `web/js/schedule-scanner.js`)**
   - Replaced quadratic Android `.ics` unfolding with single-pass `StringBuilder` bounded by char count (2 MB), raw lines (60k), field length (16 KB), and wall time (2.5s).
   - Bounded Web title cleanup (`cleanCardTitle`, `extractTrailingRoomLinear`) and OCR canvas dimensions (`<= 2x` upscale, `<= 2400px` edge, `<= 4.5M` px), fixing a misplaced `finally` cleanup block inside `web/js/schedule-scanner.js`.
   - Bounded Android screenshot streams (15 MB) with single-pass byte decode and `computeBoundedOcrDimensions` (`<= 2400px` edge, `<= 4.5M` px).

### Deployment & Configuration Follow-Up Required

- **Firestore Rules (`firestore.rules`)**: Modified and verified locally against the Firebase Emulator, **not deployed to live Firebase**. Run `firebase deploy --only firestore:rules` before shipping client changes.
- **Cloudflare Worker (`cloudflare-worker/worker.js`) & Cloud Run Server (`server.mjs`)**: Require live re-deployment and runtime verification of server environment credentials (Turnstile/reCAPTCHA/Play Integrity verifiers and server-side Gemini/Google service credentials). No API keys or secrets were added to source.

---

## PoC Verification

All checks ran safely using unit tests, Robolectric tests, local Firestore emulator rules tests, and mocks (no live attacks, no real deletion, no real payment):

- **Proxy, Server, Attestation, Entitlement & Web Parser Tests (`node --test cloudflare-worker/security.test.mjs`)** — **13/13 passed**:
  - Verified JWT pinning (`RS256`, `iss`, `aud`, `exp`, JWK type), HKAA Canvas allowlist, rate limiting, `Cache-Control: private, no-store`, query token rejection, email canonicalization, OAuth redirect allowlist, fail-closed App Check attestation (Turnstile & Play Integrity mocks), server AI entitlement checks (`FREE_LITE`, paid buckets, expired buckets, unverified admin block), linear pathological bracket ICS parsing (`< 50ms`), bounded title cleanup, and OCR dimension caps.
- **Firestore Security Rules Emulator Suite (`NODE_PATH=/usr/local/lib/node_modules FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 node --input-type=commonjs -e 'require("./firestore.test.js")'`)** — **14/14 passed**:
  - Verified unauthenticated deny, cross-user isolation, `AUTO_APPROVED` / `aiVerified` self-approval block, atomic `ai_receipt_claims` creation & replay block, immutability of receipt claims, expired bucket & expired legacy quota block, future `cycleKey` rollover block, valid server UTC cycle rollover, and retention of `ai_access/subscription` & `ai_payment_requests` across self-serve profile deletion.
- **Android Unit & Robolectric Tests (`./gradlew :app:testDebugUnitTest --no-daemon`)** — **13/13 passed** (`SecurityHardeningTest`: 7, `GradeExclusionTest`: 4, `ExampleRobolectricTest`: 1, `ExampleUnitTest`: 1):
  - Verified O(N) 5,000-line ICS unfolding + >2 MB rejection, OCR dimension caps, `ScreenAssistStateHolder.clearForSignOut()`, verified-email admin enforcement, `UrlSecurityValidator` private/metadata DNS & redirect blocking + cross-origin header stripping (`hkaa.instructure.com` preserved), shared writer calendar rejection, and `WidgetActionAuth` HMAC signing, cross-target tamper rejection, and sign-out secret rotation.
- **Compilation, Lint & CI Script Checks**:
  - `npm run lint` and `npm run build` passed.
  - `node --check cloudflare-worker/worker.js` passed.
  - Android `compile_applet` succeeded.
  - `.github/scripts/detect_android_changes.py` and `.github/scripts/compute_web_version.py` compiled and preserve independent Web auto-bump + Android change detection.
