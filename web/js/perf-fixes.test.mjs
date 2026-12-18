import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), 'utf8');
}

test('v144 perf: liquid-glass-nav defines readOpacityEnabled, guards uniforms & transformOrigin, caches clip styles and slider ranges, ignores sr-* mutations, and captures pointer on pointerdown', () => {
  const lg = readWebFile('js/liquid-glass-nav.js');

  // Fix regression: readOpacityEnabled must be declared before its usage
  const declIdx = lg.indexOf('const readOpacityEnabled =');
  const useIdx = lg.indexOf('if ((readOpacityEnabled || hasSrAnimating)');
  assert.ok(declIdx > 0, 'readOpacityEnabled must be declared');
  assert.ok(useIdx > declIdx, 'readOpacityEnabled must be declared before use');

  // Uniforms only rebound when dirty (stage + dock)
  assert.match(lg, /let uniformsDirty = true;/);
  assert.match(lg, /if \(uniformsDirty\) \{\s*bindSharedUniforms\(gl, U, isLightMode\);/);
  assert.match(lg, /let dockUniformsDirty = true;/);
  assert.match(lg, /if \(dockUniformsDirty\) \{\s*bindSharedUniforms\(gl, U, isLightMode\);/);

  // Cached clip ancestor styles & scrolling window skip for getComputedStyle
  assert.match(lg, /const clipStyleCache = new WeakMap\(\);/);
  assert.match(lg, /scrollingUntil = performance\.now\(\) \+ 150;/);

  // Stage MutationObserver ignores scroll-reveal / drag / overflow class toggles
  assert.match(lg, /target\.classList\.contains\('sr-pending'\)/);
  assert.match(lg, /target\.classList\.contains\('sr-animating'\)/);
  assert.match(lg, /target\.classList\.contains\('has-overflow-left'\)/);
  assert.match(lg, /target\.classList\.contains\('dt-is-scrolling'\)/);

  // transformOrigin writes guarded against sub-0.5px churn
  assert.match(lg, /Math\.abs\(nextOriginX - lastDockOriginX\) < 0\.5/);
  assert.match(lg, /Math\.abs\(originY - lastLensOrigin\) < 0\.5/);
  assert.match(lg, /Math\.abs\(originX - lastLensOrigin\) < 0\.5/);

  // Slider unlocked range cached during syncLensLayout()
  assert.match(lg, /let cachedUnlockedRange = null;/);
  assert.match(lg, /if \(cachedUnlockedRange\) return cachedUnlockedRange;/);

  // Slider captures pointer immediately on pointerdown and calls finishDrag on track pointerup/pointercancel
  const sliderDownBlock = lg.slice(
    lg.indexOf("track.addEventListener('pointerdown'"),
    lg.indexOf('function handleLiveDragMove(')
  );
  assert.match(sliderDownBlock, /track\.setPointerCapture\(e\.pointerId\)/);

  const sliderUpBlock = lg.slice(
    lg.indexOf("track.addEventListener('pointerup'"),
    lg.indexOf("track.addEventListener('lostpointercapture'")
  );
  assert.match(sliderUpBlock, /finishDrag\(false\)/);
  assert.match(sliderUpBlock, /finishDrag\(true\)/);
});

test('v144 perf: wheel-scroll caches horizontal maxScroll, drops offsetParent read, and keeps responsive reversal cooldown', () => {
  const wheelJs = readWebFile('js/wheel-scroll.js');

  assert.match(wheelJs, /const horizMetricsCache = new WeakMap\(\);/);
  assert.match(wheelJs, /function getCachedHorizMaxScroll\(node\)/);
  assert.doesNotMatch(wheelJs, /b\.offsetParent\s*!==\s*null/);
  assert.match(wheelJs, /const COOLDOWN_MS = 160;/);
});

test('v144 perf: rubber-band caches root/modal flags and getAnimations() conflict checks', () => {
  const rbJs = readWebFile('js/rubber-band.js');

  assert.match(rbJs, /let cachedHasLandingShell = false;/);
  assert.match(rbJs, /let cachedHasOpenModal = false;/);
  assert.match(rbJs, /function refreshRootModalFlags\(\)/);
  assert.match(rbJs, /if \(cachedHasLandingShell && !cachedHasOpenModal\)/);
  assert.match(rbJs, /const ANIM_CONFLICT_CACHE = new WeakMap\(\);/);
});

test('v144 perf: motion-effects caches spotlight card rect and filters border-beam MutationObserver', () => {
  const motionJs = readWebFile('js/motion-effects.js');

  assert.match(motionJs, /let activeSpotRect = null;/);
  assert.match(motionJs, /if \(!activeSpotRect \|\| activeSpotlightCard !== card\)/);
  assert.match(motionJs, /const nodeHasBeam = \(node\) =>/);
  assert.match(motionJs, /if \(!hasBeamCandidate \|\| scanRaf\) return;/);
});

test('v144 perf: app.js rAF-throttles visualViewport scroll/resize metrics and caches --env-safe-bottom', () => {
  const appJs = readWebFile('js/app.js');

  assert.match(appJs, /let cachedRawSafeBottom = null;/);
  assert.match(appJs, /const scheduleSync = \(\) =>/);
  assert.match(appJs, /vv\.addEventListener\('scroll', scheduleSync, \{ passive: true \}\)/);
  assert.match(appJs, /vv\.addEventListener\('resize', scheduleSync, \{ passive: true \}\)/);
});

test('v144 perf: styles.css removes background-attachment: fixed, idle will-change, redundant WebGL double-blur, and freezes hover lifts while scrolling', () => {
  const css = readWebFile('styles.css');

  assert.doesNotMatch(css, /background-attachment:\s*fixed/);
  assert.match(css, /body\.no-webgl::before\s*\{[\s\S]*position:\s*fixed/);

  assert.doesNotMatch(css, /\.brand-icon\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.fab-extended\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.progress-fill\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.gemini-overlay\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.note-detail-overlay\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.odometer-track\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.onboarding-step-stage\s*\{[^}]*will-change:/);

  // Scoped will-change kept only during active animations
  assert.match(css, /\.gemini-overlay\.is-entering\s*\{[^}]*will-change:\s*transform,\s*opacity/);
  assert.match(css, /\.note-detail-overlay\.is-entering\s*\{[^}]*will-change:\s*transform,\s*opacity/);
  assert.match(css, /\.odometer-track\.is-rolling\s*\{[^}]*will-change:\s*transform/);

  // No redundant CSS backdrop-filter in default WebGL mode on dock or slider thumb
  assert.doesNotMatch(css, /^\.lg-dock\s*\{[^}]*backdrop-filter:/m);
  assert.match(css, /\.mobile-bottom-nav-wrap\.no-webgl \.lg-dock\s*\{[^}]*backdrop-filter:\s*blur\(14px\)/);
  assert.doesNotMatch(css, /^\.lg-slider-ready\s*>\s*\.lg-seg-thumb\s*\{[^}]*backdrop-filter:/m);
  assert.match(css, /\.lg-slider-ready\.is-dragging\s*>\s*\.lg-seg-thumb\s*\{\s*transition:\s*none;\s*\}/);

  // Card hover transforms frozen during active scroll
  assert.match(css, /html\.dt-is-scrolling\s+:is\(\.item-card,[^)]+\):hover\s*\{\s*transform:\s*none;\s*\}/);
});
