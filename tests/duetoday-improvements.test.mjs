import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PRESENCE_EXPIRY_MS,
  extractGreetingName,
  resolveGreetingName,
  isPresenceRecordOnline,
  normalizePresenceRecord,
  findCourseForClassSession,
  formatAnnouncementsHeaderMeta
} from '../web/js/formatters.js';
import { normalizeWheelDelta } from '../web/js/wheel-scroll.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

/* ---------- C.1 GREETING NAME SELECTION & NO-WRONG-NAME ISOLATION ---------- */

test('C.1 greeting resolves Jeffrey and never Yue or Ho for Jeffrey account', () => {
  // Case 1: Google Auth displayName is "Jeffrey Ho", while Firestore/Canvas profile has legal name "Ho, Yue Dung"
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-jeffrey', displayName: 'Jeffrey Ho', email: 'jeffrey.ho@hkaa.edu.hk' },
      profile: { userId: 'uid-jeffrey', displayName: 'Ho, Yue Dung' },
      canvasConn: { studentName: 'Ho, Yue Dung' }
    }),
    'Jeffrey'
  );

  // Case 2: User displayName missing, legal name in profile, school email jeffrey.ho@hkaa.edu.hk
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-jeffrey', displayName: '', email: 'jeffrey.ho@hkaa.edu.hk' },
      profile: { userId: 'uid-jeffrey', displayName: 'Ho, Yue Dung' },
      canvasConn: null
    }),
    'Jeffrey'
  );

  // Case 3: Parenthetical preferred English name inside legal Canvas format
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-jeffrey', displayName: '', email: 'jeffreythepie@gmail.com' },
      profile: { userId: 'uid-jeffrey', displayName: 'Ho, Yue Dung (Jeffrey)' },
      canvasConn: null
    }),
    'Jeffrey'
  );

  // Case 4: Canvas legal format "Ho, Jeffrey"
  assert.equal(
    extractGreetingName('Ho, Jeffrey'),
    'Jeffrey'
  );

  // Case 5: Direct email cross-check prefers "Jeffrey" over surname "Ho" or legal middle name "Yue"
  assert.equal(
    extractGreetingName('Ho, Yue Dung', 'jeffrey.ho@hkaa.edu.hk'),
    'Jeffrey'
  );
  assert.equal(
    extractGreetingName('Ho Yue Dung', 'jeffrey.ho@hkaa.edu.hk'),
    'Jeffrey'
  );
  // Case 6: Canvas studentName passed directly
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-jeffrey', displayName: '', email: 'jeffrey.ho@hkaa.edu.hk' },
      profile: { userId: 'uid-jeffrey', displayName: 'Ho, Yue Dung' },
      canvasStudentName: 'Jeffrey Ho'
    }),
    'Jeffrey'
  );
});

test('C.1 greeting rejects cross-user profile contamination and never returns placeholder Student', () => {
  // Mismatched profile.userId must be completely ignored!
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-alice', displayName: '', email: 'student9921@hkaa.edu.hk' },
      profile: { userId: 'uid-other-user', displayName: 'Yue Ho' },
      canvasConn: null
    }),
    ''
  );

  // Even when a user has no name anywhere, fallback is empty string (no "Student" placeholder)
  assert.equal(
    resolveGreetingName({
      user: { uid: 'uid-anon', displayName: '', email: '20261234@hkaa.edu.hk' },
      profile: { userId: 'uid-anon', displayName: '' },
      canvasConn: null
    }),
    ''
  );

  assert.equal(extractGreetingName(''), '');
  assert.equal(extractGreetingName('Student'), '');
  assert.equal(extractGreetingName('123456'), '');
});

/* ---------- C.2 PRESENCE EXPIRY AT 1 DAY (24 HOURS) ---------- */

test('C.2 presence expires strictly after 1 day (86,400,000 ms)', () => {
  assert.equal(PRESENCE_EXPIRY_MS, 24 * 60 * 60 * 1000);
  const nowMs = Date.UTC(2026, 11, 19, 12, 0, 0);

  // Fresh online record (5 minutes ago) -> Online
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs - 5 * 60 * 1000 }, nowMs),
    true
  );

  // Still inside 1-day window (23h 59m ago) -> Online
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs - (PRESENCE_EXPIRY_MS - 60_000) }, nowMs),
    true
  );

  // Exactly 1 day old -> Expired (NOT Online)
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs - PRESENCE_EXPIRY_MS }, nowMs),
    false
  );

  // 25 hours old -> Expired (NOT Online)
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs - (PRESENCE_EXPIRY_MS + 3_600_000) }, nowMs),
    false
  );

  // Explicitly offline even if recent -> Offline
  assert.equal(
    isPresenceRecordOnline({ online: false, lastChangedAtMillis: nowMs - 10_000 }, nowMs),
    false
  );

  // Missing or zero timestamp -> NOT Online
  assert.equal(isPresenceRecordOnline({ online: true, lastChangedAtMillis: 0 }, nowMs), false);
  assert.equal(isPresenceRecordOnline({ online: true }, nowMs), false);

  // Minor client clock skew (+2 min) tolerated; huge future skew (+15 min) rejected
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs + 2 * 60 * 1000 }, nowMs),
    true
  );
  assert.equal(
    isPresenceRecordOnline({ online: true, lastChangedAtMillis: nowMs + 15 * 60 * 1000 }, nowMs),
    false
  );

  // normalizePresenceRecord flips stale online records to offline + flags expired
  const staleNormalized = normalizePresenceRecord(
    { userId: 'u1', online: true, lastChangedAtMillis: nowMs - PRESENCE_EXPIRY_MS - 1000 },
    nowMs
  );
  assert.equal(staleNormalized.online, false);
  assert.equal(staleNormalized.expired, true);

  const freshNormalized = normalizePresenceRecord(
    { userId: 'u2', online: true, lastChangedAtMillis: nowMs - 60_000 },
    nowMs
  );
  assert.equal(freshNormalized.online, true);
  assert.equal(freshNormalized.expired, false);
});

/* ---------- D.1 CLASSES NAVIGATION (COURSE MATCHING & CLICK-VS-EDIT) ---------- */

test('D.1 findCourseForClassSession maps class cards to matching Canvas courses', () => {
  const courses = [
    { courseId: 'c-math', courseCode: 'MATH 11', name: 'IB Mathematics AA SL' },
    { courseId: 'c-phys', courseCode: 'PHYS 11', name: 'Physics Higher Level' },
    { courseId: 'c-eng', courseCode: 'ENG 11', name: 'English Literature' }
  ];

  // Exact course code match
  assert.equal(
    findCourseForClassSession({ courseCode: 'MATH 11', courseName: 'Math' }, courses)?.courseId,
    'c-math'
  );

  // Exact normalized course name match
  assert.equal(
    findCourseForClassSession({ courseCode: '', courseName: 'English Literature' }, courses)?.courseId,
    'c-eng'
  );

  // Partial name match
  assert.equal(
    findCourseForClassSession({ courseCode: '', courseName: 'Physics' }, courses)?.courseId,
    'c-phys'
  );

  // Unmatched class returns null cleanly
  assert.equal(
    findCourseForClassSession({ courseCode: 'ART 10', courseName: 'Ceramics' }, courses),
    null
  );
});

test('D.1 Classes tab label is preserved, class cards use sibling Edit buttons, and color bar is clipped inside rounded card corners', () => {
  const appJs = readRepoFile('web/js/app.js');
  const demoJs = readRepoFile('web/js/sample-demo.js');
  const stylesCss = readRepoFile('web/styles.css');

  assert.match(appJs, /\{\s*id:\s*'classes',\s*label:\s*'Classes'/);
  assert.match(demoJs, /\{\s*id:\s*'classes',\s*label:\s*'Classes'/);
  assert.match(appJs, /className:\s*'class-card-main-btn'/);
  assert.match(appJs, /className:\s*'btn btn-ghost btn-sm class-card-edit-btn'/);
  assert.match(demoJs, /className:\s*'class-card-main-btn'/);
  assert.match(demoJs, /className:\s*'btn btn-ghost btn-sm class-card-edit-btn'/);

  const classCardRowRule = stylesCss.match(/\.class-card-row\s*\{[\s\S]*?\}/);
  assert.ok(classCardRowRule, '.class-card-row rule must exist');
  assert.match(classCardRowRule[0], /padding:\s*14px\s+16px/);
  assert.match(classCardRowRule[0], /gap:\s*12px/);
  assert.match(classCardRowRule[0], /overflow:\s*hidden/);
  assert.match(classCardRowRule[0], /isolation:\s*isolate/);

  const classCardBarRule = stylesCss.match(/\.class-card-row\s*>\s*\.accent-bar\s*\{[\s\S]*?\}/);
  assert.ok(classCardBarRule, '.class-card-row > .accent-bar rule must exist');
  assert.match(classCardBarRule[0], /width:\s*4px/);
  assert.match(classCardBarRule[0], /min-height:\s*38px/);
  assert.match(classCardBarRule[0], /border-radius:\s*999px/);
  assert.match(classCardBarRule[0], /pointer-events:\s*none/);
});

/* ---------- D.2 ANNOUNCEMENTS COLLAPSIBLE COUNT & PERSISTENCE ---------- */

test('D.2 formatAnnouncementsHeaderMeta reports counts when collapsed and expanded', () => {
  const collapsedObj = formatAnnouncementsHeaderMeta({
    totalCount: 3,
    visibleCount: 3,
    unreadCount: 1,
    collapsed: true
  });
  assert.equal(collapsedObj.heading, 'Announcements');
  assert.equal(collapsedObj.countBadge, '3 · 1 unread');
  assert.equal(collapsedObj.summary, '3 announcements · 1 unread');
  assert.equal(collapsedObj.toggleLabel, 'Show (3)');

  const collapsedRead = formatAnnouncementsHeaderMeta({
    totalCount: 3,
    visibleCount: 3,
    unreadCount: 0,
    collapsed: true
  });
  assert.equal(collapsedRead.countBadge, '3');
  assert.equal(collapsedRead.summary, '3 announcements');
  assert.equal(collapsedRead.toggleLabel, 'Show (3)');

  const single = formatAnnouncementsHeaderMeta(1, 1, true);
  assert.equal(single.countText, '1 announcement');
  assert.equal(single.countBadge, '1 · 1 unread');
  assert.equal(single.toggleLabel, 'Show (1)');

  const expanded = formatAnnouncementsHeaderMeta({
    totalCount: 3,
    visibleCount: 3,
    unreadCount: 1,
    collapsed: false
  });
  assert.equal(expanded.heading, 'Announcements');
  assert.equal(expanded.countBadge, '1 unread · 3');
  assert.equal(expanded.toggleLabel, 'Collapse');
});

test('D.2 Announcements collapsed preference is persisted per user and cleared on purge', () => {
  const appJs = readRepoFile('web/js/app.js');
  assert.match(appJs, /duetoday_announcements_collapsed_v1_/);
  assert.match(appJs, /loadAnnouncementsCollapsed/);
  assert.match(appJs, /saveAnnouncementsCollapsed/);
  assert.match(appJs, /announcementsCollapsedStorageKey\(uid\)/);
});

/* ---------- D.3 HORIZONTAL CONTAINMENT TRAP FIX ---------- */

test('D.3 normalizeWheelDelta never hijacks vertical scroll on horizontal containers', () => {
  // Pure vertical wheel scroll must NOT produce horizontal delta
  assert.equal(normalizeWheelDelta({ deltaX: 0, deltaY: 120, deltaMode: 0, shiftKey: false }, 'x'), 0);
  assert.equal(normalizeWheelDelta({ deltaX: 0, deltaY: -100, deltaMode: 0, shiftKey: false }, 'x'), 0);

  // Diagonal mostly-vertical trackpad scroll must NOT be hijacked
  assert.equal(normalizeWheelDelta({ deltaX: 12, deltaY: 90, deltaMode: 0, shiftKey: false }, 'x'), 0);

  // Genuine horizontal swipe IS handled
  assert.equal(normalizeWheelDelta({ deltaX: 80, deltaY: 5, deltaMode: 0, shiftKey: false }, 'x'), 80);

  // Explicit Shift+wheel horizontal scroll IS handled
  assert.equal(normalizeWheelDelta({ deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: true }, 'x'), 100);

  // Vertical axis still works normally
  assert.equal(normalizeWheelDelta({ deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: false }, 'y'), 100);
});

/* ---------- A & B & VERSIONS: CLEANUP, COPY, LEGAL, METADATA ---------- */

test('A/B/Versions: monotonic web/android versions, clean support email, synchronized Terms, llms.txt, and zero paid-AI/.ics', () => {
  const webVer = JSON.parse(readRepoFile('web/web-version.json'));
  const webVerMatch = String(webVer.version || '').match(/^v(\d+)$/);
  assert.ok(webVerMatch, `Expected web-version.json version to match ^v\\d+$, got ${webVer.version}`);
  assert.ok(
    Number.isInteger(webVer.versionNumber) && webVer.versionNumber >= 175,
    `Expected web-version.json versionNumber >= 175, got ${webVer.versionNumber}`
  );
  assert.equal(webVer.version, `v${webVer.versionNumber}`);
  assert.equal(webVer.swCacheName, `duetoday-shell-v${webVer.versionNumber}`);

  const swJs = readRepoFile('web/sw.js');
  const swCacheMatch = swJs.match(/CACHE_NAME\s*=\s*'duetoday-shell-v(\d+)'/);
  assert.ok(swCacheMatch, 'Expected web/sw.js CACHE_NAME to match duetoday-shell-v<N>');
  const swCacheVersion = Number(swCacheMatch[1]);
  assert.ok(swCacheVersion >= 175, `Expected web/sw.js CACHE_NAME version >= 175, got ${swCacheVersion}`);
  assert.ok(
    swCacheVersion >= webVer.versionNumber,
    `Expected web/sw.js CACHE_NAME version (${swCacheVersion}) >= web-version.json (${webVer.versionNumber})`
  );
  assert.match(swJs, /rubber-band\.js/);
  assert.match(swJs, /\.\/js\/scroll-reveal\.js\?v=[1-9]\d*/);
  assert.doesNotMatch(swJs, /\/ai\.js/);

  const indexHtml = readRepoFile('web/index.html');
  const indexVerMatch = indexHtml.match(/name="duetoday-web-version"\s+content="v(\d+)"/);
  assert.ok(indexVerMatch, 'Expected web/index.html duetoday-web-version meta tag');
  const indexVerNum = Number(indexVerMatch[1]);
  assert.ok(indexVerNum >= 175, `Expected web/index.html version >= 175, got ${indexVerNum}`);
  assert.equal(indexVerNum, webVer.versionNumber);
  assert.doesNotMatch(indexHtml, /rubber-band\.js/);
  assert.match(indexHtml, /mailto:duetodaysupport@gmail\.com/);
  assert.doesNotMatch(indexHtml, /\.ics/i);
  assert.doesNotMatch(indexHtml, /b4gu3ttehkhyd@/i);

  const serverMjs = readRepoFile('server.mjs');
  const serverVerMatch = serverMjs.match(/version:\s*'v(\d+)'/);
  const serverCacheMatch = serverMjs.match(/swCacheName:\s*'duetoday-shell-v(\d+)'/);
  assert.ok(serverVerMatch, 'Expected server.mjs fallback version');
  assert.ok(serverCacheMatch, 'Expected server.mjs fallback swCacheName');
  assert.ok(Number(serverVerMatch[1]) >= 175, `Expected server.mjs fallback version >= 175, got ${serverVerMatch[1]}`);
  assert.equal(serverVerMatch[1], serverCacheMatch[1], 'server.mjs fallback version and swCacheName must match');

  const gradle = readRepoFile('app/build.gradle.kts');
  const versionCodeMatch = gradle.match(/versionCode\s*=\s*.*:\s*(\d+)/);
  assert.ok(versionCodeMatch, 'Expected app/build.gradle.kts fallback versionCode');
  assert.ok(Number(versionCodeMatch[1]) >= 296, `Expected versionCode >= 296, got ${versionCodeMatch[1]}`);
  const versionNameMatch = gradle.match(/"1\.0\.(\d+)"/);
  assert.ok(versionNameMatch, 'Expected app/build.gradle.kts versionName matching 1.0.<N>');
  assert.ok(Number(versionNameMatch[1]) >= 196, `Expected versionName patch >= 196, got ${versionNameMatch[1]}`);

  // Dead paid-AI files removed
  for (const removed of [
    'web/js/ai.js',
    'web/js/alipayhk-qr-data.js',
    'web/js/screen-assist.js',
    'web/js/gemini-tab.js'
  ]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, removed)), false, `${removed} should be deleted`);
  }

  // llms.txt requirements
  const llmsTxt = readRepoFile('web/llms.txt');
  assert.match(llmsTxt, /duetodaysupport@gmail\.com/);
  assert.match(llmsTxt, /free/i);
  assert.match(llmsTxt, /independent/i);
  assert.match(llmsTxt, /HKAA/);
  assert.match(llmsTxt, /read-only/i);
  assert.match(llmsTxt, /device/i);
  assert.match(llmsTxt, /assignments/i);
  assert.match(llmsTxt, /announcements/i);
  assert.match(llmsTxt, /grades/i);
  assert.match(llmsTxt, /timetable/i);
  assert.match(llmsTxt, /focus/i);
  assert.match(llmsTxt, /notes/i);
  assert.match(llmsTxt, /zero ads/i);
  assert.match(llmsTxt, /not affiliated/i);
  assert.doesNotMatch(llmsTxt, /\.ics/i);
  assert.doesNotMatch(llmsTxt, /Alipay|paywall|paid AI|HK\$/i);
  assert.doesNotMatch(llmsTxt, /b4gu3ttehkhyd@/i);

  // Synchronized Terms (in-page + standalone), Privacy, Accessibility, robots.txt, sitemap.xml
  const termsHtml = readRepoFile('web/terms.html');
  const termsContent = readRepoFile('web/js/terms-content.js');
  const privacyHtml = readRepoFile('web/privacy.html');
  const accessibilityHtml = readRepoFile('web/accessibility.html');
  const robotsTxt = readRepoFile('web/robots.txt');
  const sitemapXml = readRepoFile('web/sitemap.xml');

  for (const doc of [termsHtml, termsContent, privacyHtml, accessibilityHtml]) {
    assert.match(doc, /duetodaysupport@gmail\.com/);
    assert.doesNotMatch(doc, /b4gu3ttehkhyd@/i);
    assert.doesNotMatch(doc, /\.ics/i);
    assert.doesNotMatch(doc, /Alipay|HK\$|paid AI/i);
  }

  assert.match(robotsTxt, /Disallow:\s*\/canvas-proxy/);
  assert.match(robotsTxt, /Sitemap:\s*https:\/\/duetodays\.com\/sitemap\.xml/);
  assert.match(sitemapXml, /https:\/\/duetodays\.com\/terms\.html/);
  assert.match(sitemapXml, /https:\/\/duetodays\.com\/privacy\.html/);
  assert.match(sitemapXml, /https:\/\/duetodays\.com\/accessibility\.html/);
  assert.doesNotMatch(sitemapXml, /canvas-proxy|circle-stage/i);

  // Exact feedback entry point wording
  const landingJs = readRepoFile('web/js/landing.js');
  const modalsJs = readRepoFile('web/js/modals.js');
  const appJs = readRepoFile('web/js/app.js');
  assert.match(landingJs, /Send feedback directly to DueToday/);
  assert.match(modalsJs, /Send feedback directly to DueToday/);
  assert.match(appJs, /Send feedback directly to DueToday/);
  assert.doesNotMatch(landingJs, /View GitHub Releases|View releases|SHA-256/i);
});

/* ---------- FEEDBACK PILL OVERFLOW FIX & RUBBER-BAND OVERSCROLL ---------- */

test('Feedback type pill wraps cleanly and stays contained inside its container at all widths', () => {
  const stylesCss = readRepoFile('web/styles.css');
  const segmentedRule = stylesCss.match(/\.feedback-modal-sheet\s+\.segmented\s*\{[\s\S]*?\}/);
  assert.ok(segmentedRule, '.feedback-modal-sheet .segmented rule must exist');
  assert.match(segmentedRule[0], /display:\s*flex/);
  assert.match(segmentedRule[0], /flex-wrap:\s*wrap/);
  assert.match(segmentedRule[0], /flex-shrink:\s*0/);
  assert.match(segmentedRule[0], /border-radius:\s*20px/);
  assert.match(segmentedRule[0], /overflow:\s*hidden/);
  assert.match(segmentedRule[0], /box-sizing:\s*border-box/);

  const segBtnRule = stylesCss.match(/\.feedback-modal-sheet\s+\.seg-btn\s*\{[\s\S]*?\}/);
  assert.ok(segBtnRule, '.feedback-modal-sheet .seg-btn rule must exist');
  assert.match(segBtnRule[0], /min-width:\s*0/);
  assert.match(segBtnRule[0], /max-width:\s*100%/);
  assert.match(segBtnRule[0], /border-radius:\s*14px/);
  assert.match(segBtnRule[0], /white-space:\s*normal/);
});

test('Both Web and Android implement exact Android rubber-band overscroll physics (439 / 41.9 / 0.55) with reduced-motion support', () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'web/js/rubber-band.js')), true, 'web/js/rubber-band.js must exist');
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'web/js/android-springs.js')), true, 'web/js/android-springs.js must exist');

  const stylesCss = readRepoFile('web/styles.css');
  assert.match(stylesCss, /\.rubber-band-list/);

  const appJs = readRepoFile('web/js/app.js');
  const springsJs = readRepoFile('web/js/android-springs.js');
  const rubberBandJs = readRepoFile('web/js/rubber-band.js');
  assert.match(appJs, /rubber-band\.js/);
  assert.match(appJs, /attachRubberBandOverscroll/);
  assert.match(springsJs, /STIFFNESS:\s*439/);
  assert.match(springsJs, /DAMPING:\s*41\.9/);
  assert.match(springsJs, /RESISTANCE:\s*0\.55/);
  assert.match(rubberBandJs, /isReducedMotionPreferred/);

  const motionKt = readRepoFile('app/src/main/java/com/example/ui/theme/Motion.kt');
  const mainActivityKt = readRepoFile('app/src/main/java/com/example/MainActivity.kt');
  assert.match(motionKt, /const val STIFFNESS:\s*Float\s*=\s*439f/);
  assert.match(motionKt, /const val DAMPING:\s*Float\s*=\s*41\.9f/);
  assert.match(motionKt, /const val RESISTANCE:\s*Float\s*=\s*0\.55f/);
  assert.match(motionKt, /fun RubberBandOverscrollContainer/);
  assert.match(motionKt, /rememberReducedMotionEnabled\(\)/);
  assert.match(mainActivityKt, /RubberBandOverscrollContainer\(key = tab\)/);
});

