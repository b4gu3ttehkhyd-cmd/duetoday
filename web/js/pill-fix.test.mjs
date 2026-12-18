import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  TAB_BAR_WHEEL_OPTIONS,
  computeSliderWheelStepFraction,
  evaluateHorizontalBoundaryWheel,
  findNearestUnlockedIndex,
  interpolateTabExtent,
  stepDirectNavWheelPosition
} from './wheel-scroll.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), 'utf8');
}

test('v145 pill fix: TAB_BAR_WHEEL_OPTIONS has faster bounded gain while default slider options preserve v144', () => {
  const defaultSmall = computeSliderWheelStepFraction(12);
  const tabBarSmall = computeSliderWheelStepFraction(12, TAB_BAR_WHEEL_OPTIONS);
  assert.ok(tabBarSmall > defaultSmall * 1.5, 'Tab bar small nudge must respond faster than default v144 bars');
  assert.ok(Math.abs(defaultSmall - 12 / 82) < 1e-4, 'Default slider gain must stay at v144 stepPxRef=82');

  const tabBarHuge = computeSliderWheelStepFraction(500, TAB_BAR_WHEEL_OPTIONS);
  assert.ok(tabBarHuge > 0 && tabBarHuge <= 0.96, 'Tab bar wheel step must stay strictly bounded < 1.0');

  const defaultHuge = computeSliderWheelStepFraction(500);
  assert.ok(defaultHuge > 0 && defaultHuge <= 0.62, 'Default slider wheel cap must stay at v144 maxEventFrac=0.62');
});

test('v145 pill fix: stepDirectNavWheelPosition moves 1:1 with zero velocity, clamps ends, and reverses on first tick', () => {
  const fwd = stepDirectNavWheelPosition({ currentPos: 40, stepDelta: 14, minPos: 5, maxPos: 260 });
  assert.equal(fwd.pos, 54);
  assert.equal(fwd.velocity, 0);
  assert.equal(fwd.moved, true);

  const rev = stepDirectNavWheelPosition({ currentPos: fwd.pos, stepDelta: -10, minPos: 5, maxPos: 260 });
  assert.equal(rev.pos, 44);
  assert.equal(rev.velocity, 0);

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
