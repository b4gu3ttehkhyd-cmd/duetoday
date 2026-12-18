import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  NAV_SNAP_LAMBDA,
  NAV_WHEEL_SETTLE_DELAY_MS,
  TAB_BAR_WHEEL_OPTIONS,
  computeSliderWheelStepFraction,
  evaluateHorizontalBoundaryWheel,
  findNearestUnlockedIndex,
  interpolateTabExtent,
  stepCriticallyDamped,
  stepDirectNavWheelPosition
} from './wheel-scroll.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), 'utf8');
}

test('v145 pill tuning: TAB_BAR_WHEEL_OPTIONS slows wheel gain to match ~235ms tab transition while default slider options preserve v144', () => {
  const defaultSmall = computeSliderWheelStepFraction(12);
  const tabBarSmall = computeSliderWheelStepFraction(12, TAB_BAR_WHEEL_OPTIONS);
  assert.ok(tabBarSmall > 0 && tabBarSmall < defaultSmall, 'Tab bar small wheel nudge must be calmer/slower than default v144 bars');
  assert.ok(Math.abs(defaultSmall - 12 / 82) < 1e-4, 'Default slider gain must stay at v144 stepPxRef=82');

  const tabBarNotch = computeSliderWheelStepFraction(100, TAB_BAR_WHEEL_OPTIONS);
  assert.ok(tabBarNotch > 0 && tabBarNotch <= 0.48, 'Single mouse wheel notch must not teleport an entire tab');

  const tabBarHuge = computeSliderWheelStepFraction(500, TAB_BAR_WHEEL_OPTIONS);
  assert.ok(tabBarHuge > 0 && tabBarHuge <= 0.48, 'Tab bar wheel step must stay strictly bounded <= 0.48 tabs per event');

  const defaultHuge = computeSliderWheelStepFraction(500);
  assert.ok(defaultHuge > 0 && defaultHuge <= 0.62, 'Default slider wheel cap must stay at v144 maxEventFrac=0.62');

  // Verify NAV_SNAP_LAMBDA reaches ~96% arrival right as the 235ms tab transition finishes
  assert.ok(NAV_WHEEL_SETTLE_DELAY_MS >= 105 && NAV_WHEEL_SETTLE_DELAY_MS <= 150);
  let pos = 0;
  const target = 100;
  const dt = 1 / 60;
  const framesTo235ms = Math.round(0.235 / dt);
  for (let i = 0; i < framesTo235ms; i++) {
    pos = stepCriticallyDamped(pos, target, dt, NAV_SNAP_LAMBDA);
  }
  assert.ok(pos >= 92 && pos <= 98.5, `Expected pill ~96% settled at 235ms, got ${pos.toFixed(2)}%`);
});

test('v145 pill fix: stepDirectNavWheelPosition moves 1:1 with zero velocity, clamps ends, and reverses on first tick', () => {
  const fwd = stepDirectNavWheelPosition({ currentPos: 40, stepDelta: 14, minPos: 5, maxPos: 260 });
  assert.equal(fwd.pos, 54);
  assert.equal(fwd.velocity, 0);
  assert.equal(fwd.moved, true);

  const rev = stepDirectNavWheelPosition({ currentPos: fwd.pos, stepDelta: -10, minPos: 5, maxPos: 260 });
  assert.equal(rev.pos, 44);
  assert.equal(rev.velocity, 0);

  // Rapid reversal stress across repeated ticks
  let live = 100;
  for (const delta of [12, 18, -14, -22, 8, -30, 50, -50]) {
    const res = stepDirectNavWheelPosition({ currentPos: live, stepDelta: delta, minPos: 5, maxPos: 260 });
    assert.equal(res.velocity, 0);
    assert.equal(res.pos, Math.max(5, Math.min(260, live + delta)));
    live = res.pos;
  }

  const clampMin = stepDirectNavWheelPosition({ currentPos: 8, stepDelta: -50, minPos: 5, maxPos: 260 });
  assert.equal(clampMin.pos, 5);
  assert.equal(clampMin.velocity, 0);

  const clampMax = stepDirectNavWheelPosition({ currentPos: 255, stepDelta: 50, minPos: 5, maxPos: 260 });
  assert.equal(clampMax.pos, 260);
  assert.equal(clampMax.velocity, 0);

  const zero = stepDirectNavWheelPosition({ currentPos: 120, stepDelta: 0, minPos: 5, maxPos: 260 });
  assert.equal(zero.moved, false);
  assert.equal(zero.pos, 120);
});

test('v145 pill fix: interpolateTabExtent glides smoothly and findNearestUnlockedIndex skips locked tabs', () => {
  const geoms = [
    { left: 0, width: 60, center: 30 },
    { left: 60, width: 100, center: 110 },
    { left: 160, width: 80, center: 200 }
  ];
  assert.equal(interpolateTabExtent(geoms, 10), 60);
  assert.equal(interpolateTabExtent(geoms, 70), 80); // midpoint between 30 (w=60) and 110 (w=100)
  assert.equal(interpolateTabExtent(geoms, 250), 80);

  assert.equal(findNearestUnlockedIndex(geoms, 108), 1);
  assert.equal(findNearestUnlockedIndex(geoms, 108, (i) => i === 1, 0), 0);
});

test('v145 follow-up 2: evaluateHorizontalBoundaryWheel strictly contains wheel at both ends across all gesture types', () => {
  for (const scenario of [
    { normPx: 40, absRawDx: 0, absRawDy: 40, atStart: false, atEnd: true },
    { normPx: -40, absRawDx: 0, absRawDy: 40, atStart: true, atEnd: false },
    { normPx: 30, absRawDx: 30, absRawDy: 0, atStart: false, atEnd: true },
    { normPx: -12, absRawDx: 12, absRawDy: 0, atStart: true, atEnd: false }
  ]) {
    const stream = { lastTs: 0 };
    for (let i = 0; i < 8; i++) {
      assert.equal(
        evaluateHorizontalBoundaryWheel(stream, { ...scenario, now: 1000 + i * 40 }),
        'contain'
      );
    }
  }
});

test('v145 dead-click regression fix: slider dispatches button click on non-drag pointerup, prevents double clicks, and dock handles direct clicks + safe lostpointercapture', () => {
  const lg = readWebFile('js/liquid-glass-nav.js');

  // Slider records pointerDownBtn on pointerdown and explicitly clicks it on non-drag pointerup
  assert.match(lg, /const hitBtn = e\.target instanceof Element \? e\.target\.closest\('button'\) : null;/);
  assert.match(lg, /let pendingHandledTapClickUntil = 0;/);
  const sliderUpBlock = lg.slice(
    lg.indexOf("track.addEventListener('pointerup'"),
    lg.indexOf("track.addEventListener('pointercancel'")
  );
  assert.match(sliderUpBlock, /const tapBtn = pointerDownBtn;/);
  assert.match(sliderUpBlock, /clearWheelState\(\);/);
  assert.match(sliderUpBlock, /tapBtn\.click\(\);/);

  // Keyboard Enter/Space clicks (detail === 0) are never suppressed by pointer tap/drag guards
  assert.match(lg, /const isTrustedPointerClick = e\.isTrusted && \(e\.detail === undefined \|\| e\.detail > 0\);/);

  // Clicking the active tab while displaced by wheel scroll snaps the pill back cleanly
  assert.match(sliderUpBlock, /if \(tapIdx === activeIdx\)[\s\S]*motionMode = 'snap';/);

  // Both dock and slider commit tab switches right when the single gentle snap starts (synchronized motion)
  const dockSnapBlock = lg.slice(
    lg.indexOf('function beginDockSingleWheelSnap('),
    lg.indexOf('function selectByIndex(')
  );
  assert.match(dockSnapBlock, /snapCommitPending = false;/);
  assert.match(dockSnapBlock, /onSelectCb\(tabs\[activeIdx\]\.id\);/);

  const sliderSnapStart = lg.indexOf('function beginSingleWheelSnap(');
  const sliderSnapBlock = lg.slice(
    sliderSnapStart,
    lg.indexOf('function tick(now)', sliderSnapStart)
  );
  assert.match(sliderSnapBlock, /snapCommitPending = false;/);
  assert.match(sliderSnapBlock, /targetBtn\.click\(\);/);

  // Dock uses startClientX (immune to lostpointercapture clientX=0) and exposes click fallback on tabButtons
  const dockFinishBlock = lg.slice(
    lg.indexOf('const finishPointer ='),
    lg.indexOf("dock.addEventListener('pointerup'")
  );
  assert.match(dockFinishBlock, /Number\.isFinite\(startClientX\) \? startClientX - baseRect\.left/);
  assert.match(dockFinishBlock, /dockHandledTapUntil = performance\.now\(\) \+ 260;/);

  const dockBtnsStart = lg.indexOf('tabButtons.forEach((btn, idx) => {');
  const dockBtnsBlock = lg.slice(
    dockBtnsStart,
    lg.indexOf("if (typeof ResizeObserver !== 'undefined') {", dockBtnsStart)
  );
  assert.match(dockBtnsBlock, /btn\.addEventListener\('click'/);
  assert.match(dockBtnsBlock, /selectByIndex\(idx, true\);/);
});

test('v145 pill fix: liquid-glass-nav scopes zero-momentum to tab bars only, preserves v144 momentum on other bars, and contains horizontal wheel', () => {
  const lg = readWebFile('js/liquid-glass-nav.js');
  const wheel = readWebFile('js/wheel-scroll.js');

  // Zero leftover old dock state names
  assert.doesNotMatch(lg, /\bdockWheelActive\b|\bdockWheelSettling\b|\bdockWheelTargetX\b|\bdockWheelSettleAt\b|\bwheelSettling\b/);

  // Dock + primary rail use TAB_BAR_WHEEL_OPTIONS + stepDirectNavWheelPosition
  assert.match(lg, /computeSliderWheelStepFraction\(normPx,\s*TAB_BAR_WHEEL_OPTIONS\)/);
  assert.match(lg, /if \(isPrimaryNavBar\)\s*\{[\s\S]*stepDirectNavWheelPosition\(/);
  assert.match(lg, /lastRenderedBx/);
  assert.match(lg, /lastRenderedCw/);

  // Non-tab-bar sliders keep v144 stepNavWheelTarget momentum path
  assert.match(lg, /stepNavWheelTarget\(\{/);
  assert.match(lg, /wheelMomentumActive\s*\|\|\s*wheelMomentumSettling/);

  // Horizontal sliders contain wheel scroll at start/end boundaries
  assert.match(lg, /if \(!isVertical && \(\(normPx > 0 && atEnd\) \|\| \(normPx < 0 && atStart\)\)\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*return true;\s*\}/);

  // Plain segmented bars also contain wheel scroll at start/end boundaries
  assert.match(wheel, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*if \(normPx > 0 && activeIdx >= buttons\.length - 1\) return true;/);

  // No stale velocity carry-over across slider re-renders
  assert.doesNotMatch(lg, /prev\.vx\s*\*\s*0\.65/);
});

test('v145 pill fix: styles.css fixes Classes-disappears vertical mask bug, softens pill/label flash, and sets overscroll-behavior-y: contain', () => {
  const css = readWebFile('styles.css');

  // Vertical rail animating/dragging MUST override :not(.is-inactive) mask-image so Classes never disappears
  assert.match(
    css,
    /\.lg-slider-ready\.is-vertical\.is-dragging\.has-lens:not\(\.is-inactive\)\s*>\s*button,\s*\.lg-slider-ready\.is-vertical\.is-animating\.has-lens:not\(\.is-inactive\)\s*>\s*button\s*\{\s*-webkit-mask-image:\s*none;\s*mask-image:\s*none;\s*\}/
  );

  // Dock label dimming & dark-mode moving luminance flash removed
  assert.doesNotMatch(css, /\.lg-dock\.is-moving \.lg-dock-tab\s*\{[^}]*opacity:\s*0\.72/);
  assert.match(css, /\.lg-dock\.is-moving \.lg-dock-tab\s*\{[^}]*opacity:\s*0\.94/);
  assert.doesNotMatch(css, /rgba\(36,\s*36,\s*46,\s*0\.88\)/);
  assert.doesNotMatch(css, /rgba\(50,\s*50,\s*62,\s*0\.88\)/);

  // Horizontal pill/chip/tab bars contain overscroll vertically too
  assert.match(css, /\.lg-slider-ready:not\(\.is-vertical\),[\s\S]*overscroll-behavior-x:\s*contain;\s*overscroll-behavior-y:\s*contain;/);
});

test('liquid glass reference parity: damping, shader compile guard, visibility/fonts/viewport guards, lens zoom, and no-webgl fallback', () => {
  const lg = readWebFile('js/liquid-glass-nav.js');
  const css = readWebFile('styles.css');

  // Exact reference damping value and shader compile failure guard
  assert.match(lg, /\bdamping:\s*26,/);
  assert.match(lg, /if \(!gl\.getShaderParameter\(sh, gl\.COMPILE_STATUS\)\)/);

  // Stage & dock visibilitychange and fonts.ready hooks; dock IntersectionObserver
  const visMatches = lg.match(/document\.addEventListener\('visibilitychange'/g) || [];
  assert.ok(visMatches.length >= 2, 'Both stage and dock must listen to visibilitychange');
  const fontMatches = lg.match(/document\.fonts\.ready\.then\(/g) || [];
  assert.ok(fontMatches.length >= 2, 'Both stage and dock must refresh on document.fonts.ready');
  assert.match(lg, /new IntersectionObserver\([\s\S]*dockInView = entries\[0\] \? entries\[0\]\.isIntersecting : true;[\s\S]*\{\s*threshold:\s*0\.01\s*\}\s*\)\.observe\(wrapper\);/);

  // Dock lens zoom factor matches reference curve
  assert.match(lg, /Math\.min\(1\.20,\s*1 \+ \(CFG\.lensZoom - 1\) \* 0\.48\)/);

  // CSS fallback blur token & dark/light dock bubble rim fallbacks
  assert.match(css, /--lg-fallback-blur:\s*10\.6px;/);
  const fallbackBlurRefs = css.match(/backdrop-filter:\s*blur\(var\(--lg-fallback-blur,\s*10\.6px\)\)\s*saturate\(160%\);/g) || [];
  assert.ok(fallbackBlurRefs.length >= 2, 'Both dark and light .no-webgl fallback blocks must use --lg-fallback-blur');
  assert.match(css, /\.mobile-bottom-nav-wrap\.no-webgl \.lg-dock-bubble\s*\{[\s\S]*border:\s*1px solid var\(--lg-thumb-rim/);
  assert.match(css, /\.mobile-bottom-nav-wrap\.no-webgl\.is-dark \.lg-dock-bubble\s*\{[\s\S]*border:\s*1px solid var\(--lg-thumb-rim/);
  assert.match(css, /\.mobile-bottom-nav-wrap\.no-webgl \.lg-dock\s*\{[\s\S]*backdrop-filter:\s*blur\(14px\)/);

  // Must not embed reference demo watermark copy
  assert.doesNotMatch(lg, /fillText\(\s*['"]LIQUID OPTICS['"]/);
});

