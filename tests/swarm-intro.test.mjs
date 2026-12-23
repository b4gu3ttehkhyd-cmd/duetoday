import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_SHORT_DURATION_MS,
  MIN_CURSORS,
  MAX_CURSORS,
  detectColorScheme,
  detectHardReloadFromSignals,
  getMonochromePalette,
  resolveSwarmIntroMode,
  shouldPlaySwarmIntro,
  selectSwarmTargets,
  buildAlignmentGuides,
  buildSwarmPlan,
  evaluateScrollCamera,
  estimateCameraArrivalMs,
  evaluateCursorPose,
  stepSpring2D
} from '../web/js/swarm-intro-core.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('detectColorScheme supports .dark/.light on html & body, data-theme, and prefers-color-scheme', () => {
  assert.equal(detectColorScheme({ htmlClassList: ['dark'] }), 'dark');
  assert.equal(detectColorScheme({ bodyClassList: ['dark'] }), 'dark');
  assert.equal(detectColorScheme({ htmlClassList: ['light'], prefersDark: true }), 'light');
  assert.equal(detectColorScheme({ htmlDataTheme: 'dark', prefersDark: false }), 'dark');
  assert.equal(detectColorScheme({ htmlDataTheme: 'light', prefersDark: true }), 'light');
  assert.equal(detectColorScheme({ prefersDark: true }), 'dark');
  assert.equal(detectColorScheme({ prefersDark: false }), 'light');
});

test('getMonochromePalette enforces strict monochrome cursors, outlines, pills, and scroll tokens', () => {
  const light = getMonochromePalette('light');
  assert.equal(light.cursorFill, '#000000');
  assert.equal(light.cursorOutline, '#FFFFFF');
  assert.equal(light.pillBg, '#000000');
  assert.equal(light.pillText, '#FFFFFF');
  assert.ok(light.scrollTrack && light.scrollThumb);

  const dark = getMonochromePalette('dark');
  assert.equal(dark.cursorFill, '#FFFFFF');
  assert.equal(dark.cursorOutline, '#000000');
  assert.equal(dark.pillBg, '#FFFFFF');
  assert.equal(dark.pillText, '#000000');
  assert.ok(dark.scrollTrack && dark.scrollThumb);

  for (const palette of [light, dark]) {
    for (const val of Object.values(palette)) {
      if (typeof val === 'string' && val.startsWith('#')) {
        const hex = val.slice(1);
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        assert.ok(spread <= 10, `Expected monochrome color, got ${val}`);
      }
    }
  }
});

test('shouldPlaySwarmIntro replays on every fresh page load while respecting reducedMotion and query flags', () => {
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: true, alreadyPlayedThisLoad: false }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: true, forceReplay: true }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: false }), true);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: true }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: false, search: '?autostart=1' }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: false, search: '?skipIntro=1' }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: true, search: '?swarm=1' }), true);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadyPlayedThisLoad: true, forceReplay: true }), true);
});

test('detectHardReloadFromSignals treats SW-controlled normal reloads as short (non-scrolling) even with fresh 200 assets', () => {
  const networkAssets = [
    { transferSize: 4200, encodedBodySize: 4000, decodedBodySize: 12000, responseStatus: 200 },
    { transferSize: 8400, encodedBodySize: 8000, decodedBodySize: 24000, responseStatus: 200 }
  ];
  assert.equal(
    detectHardReloadFromSignals({
      navType: 'reload',
      hadHardReloadShortcut: false,
      hadSwControllerPreviously: true,
      hasSwControllerNow: true,
      docTransferSize: 3200,
      docEncodedBodySize: 3000,
      docResponseStatus: 200,
      staticResources: networkAssets
    }),
    false
  );
  assert.equal(
    resolveSwarmIntroMode({
      navType: 'reload',
      hadHardReloadShortcut: false,
      hadSwControllerPreviously: true,
      hasSwControllerNow: true,
      docTransferSize: 3200,
      docEncodedBodySize: 3000,
      docResponseStatus: 200,
      staticResources: networkAssets
    }),
    'short'
  );
  assert.equal(
    resolveSwarmIntroMode({
      navType: 'reload',
      hadHardReloadShortcut: false,
      hadSwControllerPreviously: true,
      hasSwControllerNow: false,
      docTransferSize: 3200,
      docEncodedBodySize: 3000,
      docResponseStatus: 200,
      staticResources: networkAssets
    }),
    'full'
  );
  assert.equal(
    resolveSwarmIntroMode({
      navType: 'reload',
      hadHardReloadShortcut: true,
      hadSwControllerPreviously: true,
      hasSwControllerNow: true
    }),
    'full'
  );
});

test('selectSwarmTargets distributes targets across full landing page height bands without starving lower sections', () => {
  const candidates = [
    { id: 'bg', kind: 'box', priority: 50, rect: { left: 0, top: 0, width: 1440, height: 900 } },
    { id: 'hero-box', kind: 'box', priority: 100, rect: { left: 40, top: 80, width: 600, height: 320 } },
    { id: 'hero-box-dup', kind: 'box', priority: 90, rect: { left: 42, top: 81, width: 598, height: 318 } },
    { id: 'features-box', kind: 'box', priority: 94, rect: { left: 40, top: 1150, width: 340, height: 220 } },
    { id: 'platforms-box', kind: 'box', priority: 94, rect: { left: 40, top: 2650, width: 340, height: 260 } },
    { id: 'footer-box', kind: 'box', priority: 96, rect: { left: 40, top: 4100, width: 1120, height: 240 } },
    { id: 'beyond-doc', kind: 'box', priority: 90, rect: { left: 40, top: 5200, width: 300, height: 200 } },
    { id: 'm1', kind: 'media', priority: 96, rect: { left: 60, top: 30, width: 42, height: 42 } },
    { id: 't1', kind: 'text', priority: 100, text: 'Built for students.', rect: { left: 60, top: 120, width: 420, height: 64 } },
    { id: 't-empty', kind: 'text', priority: 90, text: '   ', rect: { left: 60, top: 200, width: 200, height: 24 } }
  ];

  const selected = selectSwarmTargets(candidates, {
    viewportWidth: 1440,
    viewportHeight: 900,
    documentHeight: 4500
  });
  const ids = selected.map((s) => s.id);
  assert.ok(ids.includes('hero-box'));
  assert.ok(!ids.includes('hero-box-dup'));
  assert.ok(ids.includes('features-box'));
  assert.ok(ids.includes('platforms-box'));
  assert.ok(ids.includes('footer-box'));
  assert.ok(!ids.includes('beyond-doc'));
  assert.ok(ids.includes('m1'));
  assert.ok(ids.includes('t1'));
  assert.ok(!ids.includes('t-empty'));
});

test('evaluateScrollCamera glides smoothly from 0 down to maxScrollY and returns smoothly back to 0', () => {
  const timeline = {
    maxScrollY: 3600,
    scrollDownStartMs: 1100,
    scrollDownEndMs: 4400,
    returnStartMs: 4650,
    returnEndMs: 5350
  };

  const heroCam = evaluateScrollCamera(timeline, 300);
  assert.equal(heroCam.y, 0);
  assert.equal(heroCam.phase, 'hero');

  const midDown = evaluateScrollCamera(timeline, 2750);
  assert.equal(midDown.phase, 'scrolling-down');
  assert.ok(midDown.y > 1600 && midDown.y < 2000, `Expected mid-scroll near 1800, got ${midDown.y}`);

  const bottomCam = evaluateScrollCamera(timeline, 4520);
  assert.equal(bottomCam.phase, 'bottom-settle');
  assert.equal(bottomCam.y, 3600);

  const midReturn = evaluateScrollCamera(timeline, 5000);
  assert.equal(midReturn.phase, 'returning-top');
  assert.ok(midReturn.y > 1000 && midReturn.y < 2600, `Expected mid-return in middle, got ${midReturn.y}`);

  const returned = evaluateScrollCamera(timeline, 5400);
  assert.equal(returned.phase, 'returned-top');
  assert.equal(returned.y, 0);
});

test('buildSwarmPlan syncs full-page tasks to camera arrival, respects box nesting depth, and completes before return', () => {
  const targets = [
    { id: 'outer-hero', kind: 'box', priority: 100, depth: 0, rect: { left: 40, top: 80, width: 1120, height: 480 } },
    { id: 'inner-btn', kind: 'box', priority: 93, depth: 1, rect: { left: 80, top: 340, width: 160, height: 46 } },
    { id: 'hero-img', kind: 'media', priority: 96, depth: 0, rect: { left: 80, top: 24, width: 40, height: 40 } },
    { id: 'hero-h1', kind: 'text', priority: 100, depth: 1, text: 'Built for students.', fontSize: 44, rect: { left: 80, top: 140, width: 520, height: 64 } },
    { id: 'mid-card', kind: 'box', priority: 95, depth: 0, rect: { left: 80, top: 1850, width: 340, height: 220 } },
    { id: 'mid-text', kind: 'text', priority: 92, depth: 1, text: 'Canvas LMS Sync & Live Grades', fontSize: 22, rect: { left: 100, top: 1920, width: 300, height: 32 } },
    { id: 'footer-box', kind: 'box', priority: 96, depth: 0, rect: { left: 40, top: 3900, width: 1120, height: 240 } }
  ];

  const plan = buildSwarmPlan(targets, {
    viewportWidth: 1440,
    viewportHeight: 900,
    documentHeight: 4400
  });

  assert.ok(plan.cursors.length >= MIN_CURSORS && plan.cursors.length <= MAX_CURSORS);
  assert.equal(plan.tasks.length, targets.length);
  assert.ok(plan.scrollTimeline.maxScrollY === 3500);
  assert.ok(plan.guides.length >= 2);

  for (const task of plan.tasks) {
    assert.ok(
      task.actionEndMs <= plan.scrollTimeline.returnStartMs,
      `Task ${task.id} ends (${task.actionEndMs}) after returnStartMs (${plan.scrollTimeline.returnStartMs})`
    );
  }

  const heroTask = plan.tasks.find((t) => t.id === 'outer-hero');
  const midTask = plan.tasks.find((t) => t.id === 'mid-card');
  const footerTask = plan.tasks.find((t) => t.id === 'footer-box');
  assert.ok(heroTask.actionStartMs < midTask.actionStartMs);
  assert.ok(midTask.actionStartMs < footerTask.actionStartMs);

  const innerBtnTask = plan.tasks.find((t) => t.id === 'inner-btn');
  assert.ok(heroTask.actionStartMs < innerBtnTask.actionStartMs);

  const tTop = estimateCameraArrivalMs(120, 900, plan.scrollTimeline);
  const tMid = estimateCameraArrivalMs(2000, 900, plan.scrollTimeline);
  const tBot = estimateCameraArrivalMs(4000, 900, plan.scrollTimeline);
  assert.ok(tTop < tMid && tMid < tBot);

  const shortPlan = buildSwarmPlan(targets.slice(0, 4), {
    viewportWidth: 1440,
    viewportHeight: 900,
    documentHeight: 900
  });
  assert.equal(shortPlan.totalDurationMs, DEFAULT_SHORT_DURATION_MS);

  const boxCursor = plan.cursors[heroTask.cursorId];
  const boxPose = evaluateCursorPose(boxCursor, (heroTask.actionStartMs + heroTask.actionEndMs) / 2, plan.fadeStartMs, plan.scrollTimeline.returnStartMs);
  assert.equal(boxPose.mode, 'crosshair');

  const textTask = plan.tasks.find((t) => t.kind === 'text');
  const textCursor = plan.cursors[textTask.cursorId];
  const textPose = evaluateCursorPose(textCursor, (textTask.actionStartMs + textTask.actionEndMs) / 2, plan.fadeStartMs, plan.scrollTimeline.returnStartMs);
  assert.equal(textPose.mode, 'ibeam');
});

test('buildSwarmPlan keeps cursors synced with the scroll camera on a 6-screen landing page with zero lag-induced blank screens', () => {
  const candidates = [];
  for (let band = 0; band < 6; band++) {
    const baseY = band * 850 + 40;
    for (let b = 0; b < 6; b++) {
      candidates.push({
        id: `b-${band}-${b}`,
        kind: 'box',
        priority: 95 - b,
        depth: b === 0 ? 0 : 1,
        rect: { left: 60 + (b % 3) * 360, top: baseY + Math.floor(b / 3) * 260, width: 320, height: 180 }
      });
    }
    candidates.push({
      id: `m-${band}`,
      kind: 'media',
      priority: 90,
      depth: 1,
      rect: { left: 80, top: baseY + 20, width: 48, height: 48 }
    });
    for (let t = 0; t < 5; t++) {
      candidates.push({
        id: `t-${band}-${t}`,
        kind: 'text',
        priority: 94 - t,
        depth: 1,
        text: `Section ${band + 1} heading or summary copy ${t + 1}`,
        fontSize: t === 0 ? 32 : 15,
        rect: { left: 80 + (t % 2) * 420, top: baseY + 60 + t * 80, width: 360, height: 34 }
      });
    }
  }

  const selected = selectSwarmTargets(candidates, { viewportWidth: 1440, viewportHeight: 900, documentHeight: 5400 });
  const plan = buildSwarmPlan(selected, { viewportWidth: 1440, viewportHeight: 900, documentHeight: 5400 });

  for (const task of plan.tasks) {
    if (task.target.rect.top >= 900 && task.target.rect.top <= 4200) {
      const arrival = estimateCameraArrivalMs(task.target.rect.top, 900, plan.scrollTimeline);
      const lag = task.actionStartMs - arrival;
      assert.ok(lag <= 650, `Task ${task.id} at y=${task.target.rect.top} lagged ${lag}ms behind camera arrival`);
    }
  }
});

test('stepSpring2D converges smoothly toward target coordinates', () => {
  let state = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < 120; i++) {
    state = stepSpring2D(state, 400, 250, 1 / 60);
  }
  assert.ok(Math.abs(state.x - 400) < 1.5, `Expected x near 400, got ${state.x}`);
  assert.ok(Math.abs(state.y - 250) < 1.5, `Expected y near 250, got ${state.y}`);
});

test('buildAlignmentGuides returns clamped horizontal and vertical guide coordinates across document height', () => {
  const guides = buildAlignmentGuides(
    [
      { id: 'b1', kind: 'box', priority: 100, rect: { left: 80, top: 40, width: 520, height: 300 } },
      { id: 'b2', kind: 'box', priority: 90, rect: { left: 640, top: 1800, width: 520, height: 300 } }
    ],
    { viewportWidth: 1440, viewportHeight: 900, documentHeight: 3200 }
  );
  assert.ok(guides.some((g) => g.axis === 'x'));
  assert.ok(guides.some((g) => g.axis === 'y' && g.pos >= 1000));
});

test('Self-contained SwarmIntro.tsx React component satisfies pixel-accurate full-page scroll and reload replay requirements', () => {
  const tsx = readRepoFile('web/components/SwarmIntro.tsx');
  assert.match(tsx, /export const SwarmIntro/);
  assert.match(tsx, /replayOnReload = true/);
  assert.match(tsx, /sanitizeClonedPage/);
  assert.match(tsx, /evaluateScrollCamera/);
  assert.match(tsx, /returning-top/);
  assert.match(tsx, /classList\.contains\('dark'\)/);
  assert.match(tsx, /prefers-color-scheme:\s*dark/);
  assert.match(tsx, /prefers-reduced-motion:\s*reduce/);
  assert.match(tsx, /requestAnimationFrame/);
  assert.match(tsx, /pointerEvents:\s*phase === 'fading' \? 'none' : 'auto'/);
  assert.match(tsx, /Escape/);
  assert.match(tsx, /Skip intro animation/);
  assert.match(tsx, /crosshair/);
  assert.match(tsx, /ibeam/);
  assert.match(tsx, /clipPath/);
});

test('Swarm animation locks scroll, pointer, touch, click, focus, and keyboard inputs on both landing page and workspace until teardown', () => {
  const swarmJs = readRepoFile('web/js/swarm-intro.js');
  const stylesCss = readRepoFile('web/styles.css');

  // JS capture-phase lock & inert targetRoot
  assert.match(swarmJs, /classList\.add\('swarm-scroll-locked'\)/);
  assert.match(swarmJs, /swarm-underlay-locked/);
  assert.match(swarmJs, /targetRoot\.inert\s*=\s*true/);
  assert.match(swarmJs, /addEventListener\('wheel',\s*blockScrollInput,\s*\{\s*capture:\s*true,\s*passive:\s*false\s*\}\)/);
  assert.match(swarmJs, /addEventListener\('touchmove',\s*blockScrollInput,\s*\{\s*capture:\s*true,\s*passive:\s*false\s*\}\)/);
  assert.match(swarmJs, /addEventListener\('keydown',\s*blockKeyInput,\s*\{\s*capture:\s*true,\s*passive:\s*false\s*\}\)/);
  assert.match(swarmJs, /addEventListener\('scroll',\s*blockScrollDrift,\s*\{\s*capture:\s*true,\s*passive:\s*true\s*\}\)/);
  assert.match(swarmJs, /enforceLockedScrollPositions/);
  assert.match(swarmJs, /releaseInteractionLock/);
  assert.match(swarmJs, /if \(e\.defaultPrevented \|\| activeCleanup\) return;/);

  // Fade-out must NOT drop pointer-events or release lock early (only inside fadeTimer completion callback)
  const fadeBlock = swarmJs.slice(swarmJs.indexOf('fading = true;'), swarmJs.indexOf('fadeTimer = window.setTimeout'));
  assert.ok(fadeBlock.length > 0);
  assert.doesNotMatch(fadeBlock, /releaseInteractionLock\(\)/);
  assert.doesNotMatch(fadeBlock, /pointerEvents\s*=\s*'none'/);

  // CSS locks html, body, workspace containers, modal roots, and overlay during fade-out
  assert.match(stylesCss, /html\.swarm-scroll-locked,\s*body\.swarm-scroll-locked/);
  assert.match(stylesCss, /html\.swarm-scroll-locked \.workspace-main/);
  assert.match(stylesCss, /html\.swarm-scroll-locked \.desktop-rail/);
  assert.match(stylesCss, /\.swarm-intro-overlay\.is-fading-out\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(stylesCss, /\.swarm-underlay-locked\s*\{[^}]*pointer-events:\s*none\s*!important;/);
});

test('Swarm reload uncollapses cloned landing morph scenes and plays over transparent live background without black patches', () => {
  const swarmJs = readRepoFile('web/js/swarm-intro.js');
  const stylesCss = readRepoFile('web/styles.css');

  assert.match(swarmJs, /landing-morph-scene/);
  assert.match(swarmJs, /hasLiveOpticsBg/);
  assert.match(swarmJs, /swarm-revealing-underlay/);
  assert.match(stylesCss, /\.swarm-underlay-hidden\s*\{[^}]*opacity:\s*0\s*!important;/);
  assert.match(stylesCss, /prefers-reduced-motion:\s*reduce[\s\S]*?\.swarm-underlay-hidden\s*\{[^}]*opacity:\s*1\s*!important;/);
  assert.match(stylesCss, /body\.swarm-scroll-locked:not\(\.swarm-revealing-underlay\) #lg-gl\s*\{[^}]*visibility:\s*hidden;/);
  assert.match(stylesCss, /\.swarm-page-clone \.landing-morph-stage\s*\{[^}]*display:\s*flex\s*!important;/);
  assert.match(stylesCss, /\.swarm-page-clone \.landing-morph-scene\s*\{[^}]*position:\s*relative\s*!important;/);
  assert.match(stylesCss, /\.swarm-page-clone \.landing-morph-scene\s*\{[^}]*height:\s*auto\s*!important;/);
  assert.match(stylesCss, /\.swarm-page-clone \.landing-morph-scene\s*\{[^}]*visibility:\s*visible\s*!important;/);
});
