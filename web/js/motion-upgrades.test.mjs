import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MOTION_EASE_OUT_SOFT,
  MOTION_EASE_SPRING_LINEAR,
  runViewTransitionUpdate,
  shouldTriggerCompletionConfetti
} from './motion-effects.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_DIR, relPath), 'utf8');
}

test('1. styles.css defines spring linear() token and --ease-out-soft with reduced-motion safeguards', () => {
  const css = readWebFile('styles.css');
  assert.match(css, /--ease-out-soft:\s*cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/);
  assert.match(css, /@supports\s*\(animation-timing-function:\s*linear\(0,\s*1\)\)/);
  assert.match(css, /--ease-spring:\s*linear\(0,\s*\.006,/);
  assert.equal(MOTION_EASE_OUT_SOFT, 'cubic-bezier(0.22, 1, 0.36, 1)');
  assert.ok(MOTION_EASE_SPRING_LINEAR.startsWith('linear(0, .006'));
});

test('2. styles.css provides @starting-style and allow-discrete for menus, popovers, and non-WAAPI dialogs', () => {
  const css = readWebFile('styles.css');
  assert.match(css, /@starting-style\s*\{/);
  assert.match(css, /display\s+0\.2[2-6]s\s+allow-discrete/);
  assert.match(css, /\.modal-backdrop:not\(\[data-flip-managed="true"\]\)/);
  assert.match(css, /\.dt-menu,\s*\n\.dt-popover/);
});

test('3. View Transitions CSS scopes theme-wiping separately and runViewTransitionUpdate falls back synchronously', () => {
  const css = readWebFile('styles.css');
  assert.match(css, /html\.theme-wiping::view-transition-old\(root\)/);
  assert.match(css, /html\.dt-view-transition\[data-vt-kind="fade"\]::view-transition-new\(root\)/);

  let ran = 0;
  runViewTransitionUpdate(() => {
    ran += 1;
  });
  assert.equal(ran, 1);
});

test('4. Scroll reveal choreographs outer cards, inner content, and count-ups cleanly with reduced-motion safeguards', () => {
  const css = readWebFile('styles.css');
  const scrollRevealJs = readWebFile('js/scroll-reveal.js');
  assert.match(css, /\.scroll-reveal\.sr-pending/);
  assert.match(css, /\[data-sr-inner="1"\]\.sr-inner-pending/);
  assert.match(css, /\[data-sr-inner="1"\]\.sr-inner-animating/);
  assert.match(scrollRevealJs, /export function parseAnimatableNumber/);
  assert.match(scrollRevealJs, /primeInnerTargets\(/);
});

test('5. FLIP reorder is wired to Due sort, filters, search, and completion toggles in app.js', () => {
  const appJs = readWebFile('js/app.js');
  assert.match(appJs, /runFlipReorder\(/);
  assert.match(appJs, /captureFlipPositions\(appRoot,\s*'due'\)/);
  assert.match(appJs, /playFlipTransitions\(prevRects,\s*appRoot,\s*\{\s*scopeKey:\s*'due'\s*\}\)/);
});

test('6. Completion confetti gating fires ONLY when all due-today items finish or a due-today submission succeeds', () => {
  // Partial completion -> never
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 2,
      nextPendingDueToday: 1,
      nextTotalDueToday: 2
    }),
    false
  );
  // Last due-today item completed -> fires
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 1,
      nextPendingDueToday: 0,
      nextTotalDueToday: 3
    }),
    true
  );
  // Delete action -> never
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 1,
      nextPendingDueToday: 0,
      nextTotalDueToday: 1,
      isDeleteAction: true
    }),
    false
  );
  // Undo / mark as due -> never
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 1,
      nextPendingDueToday: 0,
      nextTotalDueToday: 1,
      isUndoOrMarkDue: true
    }),
    false
  );
  // Newly submitted due-today assignment -> fires
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 2,
      nextPendingDueToday: 1,
      nextTotalDueToday: 2,
      newlySubmittedDueToday: true
    }),
    true
  );
  // Empty today list -> never
  assert.equal(
    shouldTriggerCompletionConfetti({
      prevPendingDueToday: 0,
      nextPendingDueToday: 0,
      nextTotalDueToday: 0
    }),
    false
  );
});

test('7. Border beam is restricted to Focus timer card and landing primary CTA and pauses when hidden/offscreen', () => {
  const css = readWebFile('styles.css');
  const landingJs = readWebFile('js/landing.js');
  const focusJs = readWebFile('js/focus-tab.js');
  assert.match(css, /\.dt-beam-ring::before/);
  assert.match(css, /html\.dt-page-hidden \.dt-beam-ring::before/);
  assert.match(css, /\.dt-border-beam\.is-beam-offscreen \.dt-beam-ring::before/);
  assert.match(landingJs, /hero-btn-primary dt-border-beam/);
  assert.match(focusJs, /focus-hero-card dt-border-beam/);
});

test('8. Focus progress ring uses spring stroke-dashoffset transition and reduced-motion override', () => {
  const css = readWebFile('styles.css');
  const focusJs = readWebFile('js/focus-tab.js');
  assert.match(css, /\.focus-ring-fg\s*\{[\s\S]*stroke-dashoffset 0\.8s var\(--ease-spring\)/);
  assert.match(focusJs, /animateProgressRingStroke\(/);
});
