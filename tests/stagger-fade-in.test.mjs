import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STAGGER_STEP_MS,
  STAGGER_STEP_CSS_MS,
  STAGGER_DURATION_MS,
  STAGGER_MAX_INDEX,
  STAGGER_MAX_DELAY_MS,
  clampStaggerIndex,
  computeStaggerDelayMs,
  markStaggerItem,
  observeScrollReveals,
  resetAllScrollRevealScopes,
  isScrollRevealKeySeen
} from '../web/js/scroll-reveal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

/* ---------- MINIMAL DOM + OBSERVER HARNESS FOR STAGGER ENGINE ---------- */

function createDomEnv({
  reducedMotion = false,
  ioMode = 'normal', // 'normal' | 'missing' | 'throws'
  draggingRubberBand = false
} = {}) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevElement = globalThis.Element;
  const prevIO = globalThis.IntersectionObserver;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;

  let nextTimerId = 1;
  const timers = new Map();
  const observedElements = [];
  const docListeners = new Map();

  class FakeElement {
    constructor(tag = 'div', rect = { top: 40, bottom: 140, height: 100 }) {
      this.tagName = tag.toUpperCase();
      this.dataset = {};
      this.children = [];
      this.parentElement = null;
      this.isConnected = true;
      this._rect = rect;
      this._classes = new Set();
      this._attrs = new Map();
      this._styles = new Map();
      this._listeners = new Map();
      this.classList = {
        add: (...names) => names.forEach((n) => this._classes.add(n)),
        remove: (...names) => names.forEach((n) => this._classes.delete(n)),
        contains: (n) => this._classes.has(n)
      };
      this.style = {
        setProperty: (k, v) => this._styles.set(k, String(v)),
        getPropertyValue: (k) => this._styles.get(k) || '',
        removeProperty: (k) => this._styles.delete(k)
      };
    }

    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    }

    setAttribute(k, v) {
      this._attrs.set(k, String(v));
    }

    hasAttribute(k) {
      return this._attrs.has(k);
    }

    removeAttribute(k) {
      this._attrs.delete(k);
    }

    getBoundingClientRect() {
      return { ...this._rect };
    }

    addEventListener(type, fn, opts) {
      const once = Boolean(opts && opts.once);
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add({ fn, once });
    }

    removeEventListener(type, fn) {
      const set = this._listeners.get(type);
      if (!set) return;
      for (const entry of set) {
        if (entry.fn === fn) set.delete(entry);
      }
    }

    dispatchEvent(type, ev = {}) {
      const set = this._listeners.get(type);
      if (!set) return;
      for (const entry of Array.from(set)) {
        if (entry.once) set.delete(entry);
        entry.fn({ type, target: this, ...ev });
      }
    }

    querySelector(selector) {
      if (selector === '.rubber-band-list[data-dragging]') {
        return draggingRubberBand ? this : null;
      }
      return null;
    }

    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (selector === '.scroll-reveal' && ch.classList.contains('scroll-reveal')) {
            out.push(ch);
          }
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
  }

  globalThis.Element = FakeElement;

  globalThis.window = {
    innerHeight: 800,
    matchMedia: (q) => ({
      matches: q.includes('prefers-reduced-motion') ? reducedMotion : false
    }),
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
    requestAnimationFrame: (cb) => {
      cb(16);
      return 1;
    }
  };
  globalThis.requestAnimationFrame = globalThis.window.requestAnimationFrame;
  globalThis.setTimeout = globalThis.window.setTimeout;
  globalThis.clearTimeout = globalThis.window.clearTimeout;

  globalThis.document = {
    hidden: false,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(type, ev = {}) {
      const set = docListeners.get(type);
      if (!set) return;
      for (const fn of Array.from(set)) fn({ type, ...ev });
    }
  };

  let lastObserver = null;
  if (ioMode === 'missing') {
    globalThis.IntersectionObserver = undefined;
  } else if (ioMode === 'throws') {
    globalThis.IntersectionObserver = class BrokenObserver {
      constructor() {
        throw new Error('Simulated IntersectionObserver failure');
      }
    };
  } else {
    globalThis.IntersectionObserver = class FakeIntersectionObserver {
      constructor(cb, opts) {
        this.cb = cb;
        this.opts = opts;
        this.elements = new Set();
        lastObserver = this;
      }
      observe(el) {
        this.elements.add(el);
        observedElements.push(el);
      }
      unobserve(el) {
        this.elements.delete(el);
      }
      disconnect() {
        this.elements.clear();
      }
      triggerIntersect(els, isIntersecting = true) {
        this.cb(
          els.map((target) => ({ target, isIntersecting, intersectionRatio: isIntersecting ? 0.5 : 0 })),
          this
        );
      }
    };
  }

  function flushAllTimers() {
    const entries = Array.from(timers.entries());
    timers.clear();
    for (const [, t] of entries) t.fn();
  }

  function restore() {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.Element = prevElement;
    globalThis.IntersectionObserver = prevIO;
    globalThis.requestAnimationFrame = prevRAF;
    globalThis.setTimeout = prevSetTimeout;
    globalThis.clearTimeout = prevClearTimeout;
    resetAllScrollRevealScopes();
  }

  return {
    FakeElement,
    getObserver: () => lastObserver,
    observedElements,
    timers,
    flushAllTimers,
    setDragging: (v) => {
      draggingRubberBand = v;
    },
    restore
  };
}

/* ---------- 1. EXACT SCSS TIMING CONSTANTS & CAP ---------- */

test('Stagger timing constants match exact SCSS formula: i * sin(45deg) * 100ms, 500ms ease-out, capped at item 5', () => {
  assert.equal(STAGGER_DURATION_MS, 500);
  assert.equal(STAGGER_MAX_INDEX, 5);
  assert.ok(Math.abs(STAGGER_STEP_MS - Math.sin(Math.PI / 4) * 100) < 1e-9);
  assert.equal(STAGGER_STEP_CSS_MS, 70.71);

  // Items 1..5 delays: ~71, 141, 212, 283, 354ms
  const expected = [70.71, 141.42, 212.13, 282.84, 353.55];
  for (let i = 1; i <= 5; i++) {
    assert.equal(clampStaggerIndex(i), i);
    const delay = computeStaggerDelayMs(i);
    assert.ok(Math.abs(delay - expected[i - 1]) < 0.02, `Item ${i} delay ${delay} != ${expected[i - 1]}`);
  }

  // Items 6..20 must be capped at item 5's delay (~353.55ms / ~354ms)
  for (const i of [6, 7, 10, 20, 100]) {
    assert.equal(clampStaggerIndex(i), 5);
    assert.equal(computeStaggerDelayMs(i), STAGGER_MAX_DELAY_MS);
    assert.ok(Math.abs(computeStaggerDelayMs(i) - 353.553) < 0.01);
  }
});

/* ---------- 2. CSS RULES: KEYFRAMES, FILL MODE, COMPOSITOR-ONLY, REDUCED MOTION ---------- */

test('CSS defines exact @keyframes stagger-fade-in, .stagger-item timing, compositor-only properties, and reduced-motion instant visibility', () => {
  const css = readRepoFile('web/styles.css');

  const keyframesMatch = css.match(/@keyframes\s+stagger-fade-in\s*\{[\s\S]*?\n\}/);
  assert.ok(keyframesMatch, '@keyframes stagger-fade-in must exist');
  assert.match(keyframesMatch[0], /opacity:\s*0/);
  assert.match(keyframesMatch[0], /transform:\s*translateY\(-15%\)/);
  assert.match(keyframesMatch[0], /opacity:\s*1/);
  assert.match(keyframesMatch[0], /transform:\s*translateY\(0\)/);
  // Compositor-only: must not animate height, margin, top, or width
  assert.doesNotMatch(keyframesMatch[0], /\b(height|margin|top|width)\s*:/);

  const staggerItemRule = css.match(/\.stagger-item\s*\{[\s\S]*?\}/);
  assert.ok(staggerItemRule, '.stagger-item rule must exist');
  assert.match(staggerItemRule[0], /stagger-fade-in/);
  assert.match(staggerItemRule[0], /500ms/);
  assert.match(staggerItemRule[0], /ease-out/);
  assert.match(staggerItemRule[0], /calc\(var\(--stagger-index,\s*1\)\s*\*\s*70\.71ms\)/);
  assert.match(staggerItemRule[0], /\bboth\b/);
  // Must NEVER block pointer events
  assert.doesNotMatch(staggerItemRule[0], /pointer-events:\s*none/);

  // Reduced-motion override guarantees instant full visibility
  assert.match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.stagger-item[\s\S]*?opacity:\s*1\s*!important[\s\S]*?transform:\s*none\s*!important[\s\S]*?animation:\s*none\s*!important/
  );

  // Tab transition animations use backwards (not both) so no residual transform stays on .workspace-stack
  assert.match(css, /\.workspace-stack\.anim-tab-next\s*\{[\s\S]*?backwards/);
  assert.match(css, /\.workspace-stack\.anim-tab-prev\s*\{[\s\S]*?backwards/);
  assert.match(css, /\.workspace-stack\.anim-tab-fade\s*\{[\s\S]*?backwards/);
});

/* ---------- 3. RUNTIME BEHAVIOR: ORDER, CAP, CLEANUP, NO-RERUN, REDUCED MOTION, FALLBACK ---------- */

test('Staggered entrance plays once in order with index capped at 5, cleans up on animationend/cancel/timeout, and never reruns', () => {
  const env = createDomEnv({ reducedMotion: false, ioMode: 'normal' });
  try {
    resetAllScrollRevealScopes();
    const container = new env.FakeElement('main', { top: 0, bottom: 800, height: 800 });

    const cards = [];
    for (let i = 0; i < 7; i++) {
      const card = markStaggerItem(
        new env.FakeElement('div', { top: 40 + i * 90, bottom: 120 + i * 90, height: 80 }),
        `due:item:a${i + 1}`,
        { group: 'due-bucket-TODAY' }
      );
      container.appendChild(card);
      cards.push(card);
    }

    observeScrollReveals(container, { scope: 'due', controllerId: 'due-test', scrollRoot: container });

    // All 7 cards in viewport should animate immediately with 1-based --stagger-index capped at 5
    const expectedIndices = ['1', '2', '3', '4', '5', '5', '5'];
    cards.forEach((card, idx) => {
      assert.equal(card.classList.contains('stagger-item'), true, `Card ${idx + 1} should have .stagger-item`);
      assert.equal(card.classList.contains('sr-animating'), true, `Card ${idx + 1} should have .sr-animating`);
      assert.equal(card.classList.contains('sr-pending'), false, `Card ${idx + 1} must not remain sr-pending`);
      assert.equal(card.style.getPropertyValue('--stagger-index'), expectedIndices[idx]);
      assert.equal(isScrollRevealKeySeen('due', `due:item:a${idx + 1}`), true);
    });

    // Card 0 finishes via animationend -> zero residual animation/transform classes or custom props
    cards[0].dispatchEvent('animationend', { animationName: 'stagger-fade-in' });
    assert.equal(cards[0].classList.contains('stagger-item'), false);
    assert.equal(cards[0].classList.contains('sr-animating'), false);
    assert.equal(cards[0].style.getPropertyValue('--stagger-index'), '');

    // Card 1 cancelled via animationcancel -> also cleans up cleanly (never stuck hidden)
    cards[1].dispatchEvent('animationcancel', {});
    assert.equal(cards[1].classList.contains('stagger-item'), false);
    assert.equal(cards[1].classList.contains('sr-animating'), false);

    // Remaining cards clean up via safety timeout even if animationend never fires
    env.flushAllTimers();
    for (const card of cards) {
      assert.equal(card.classList.contains('stagger-item'), false);
      assert.equal(card.classList.contains('sr-animating'), false);
      assert.equal(card.classList.contains('sr-pending'), false);
      assert.equal(card.style.getPropertyValue('--stagger-index'), '');
    }

    // Re-render / tab-return / refresh with same 7 keys + 1 genuinely NEW item (a8):
    // Existing 7 items must NOT rerun; ONLY genuinely new item a8 animates once!
    const container2 = new env.FakeElement('main', { top: 0, bottom: 800, height: 800 });
    const cards2 = [];
    for (let i = 0; i < 8; i++) {
      const card = markStaggerItem(
        new env.FakeElement('div', { top: 40 + i * 90, bottom: 120 + i * 90, height: 80 }),
        `due:item:a${i + 1}`,
        { group: 'due-bucket-TODAY' }
      );
      container2.appendChild(card);
      cards2.push(card);
    }

    observeScrollReveals(container2, { scope: 'due', controllerId: 'due-test', scrollRoot: container2 });

    for (let i = 0; i < 7; i++) {
      assert.equal(cards2[i].classList.contains('stagger-item'), false, `Already-seen item a${i + 1} must NOT rerun`);
      assert.equal(cards2[i].classList.contains('sr-pending'), false);
    }
    assert.equal(cards2[7].classList.contains('stagger-item'), true, 'Genuinely new item a8 must animate once');
    assert.equal(cards2[7].style.getPropertyValue('--stagger-index'), '1');
  } finally {
    env.restore();
  }
});

test('Reduced motion renders all items instantly visible with zero fade, translate, or delay', () => {
  const env = createDomEnv({ reducedMotion: true, ioMode: 'normal' });
  try {
    resetAllScrollRevealScopes();
    const container = new env.FakeElement('main', { top: 0, bottom: 800, height: 800 });
    const cards = [1, 2, 3].map((i) => {
      const el = markStaggerItem(
        new env.FakeElement('div', { top: i * 100, bottom: i * 100 + 80, height: 80 }),
        `notes:item:n${i}`,
        { group: 'notes-list' }
      );
      container.appendChild(el);
      return el;
    });

    observeScrollReveals(container, { scope: 'notes', controllerId: 'notes-rm', scrollRoot: container });

    for (const card of cards) {
      assert.equal(card.classList.contains('sr-pending'), false);
      assert.equal(card.classList.contains('stagger-item'), false);
      assert.equal(card.classList.contains('sr-animating'), false);
      assert.equal(card.style.getPropertyValue('--stagger-index'), '');
    }
  } finally {
    env.restore();
  }
});

test('Never invisible fallback: missing or throwing IntersectionObserver leaves every item immediately visible', () => {
  for (const mode of ['missing', 'throws']) {
    const env = createDomEnv({ reducedMotion: false, ioMode: mode });
    try {
      resetAllScrollRevealScopes();
      const container = new env.FakeElement('main', { top: 0, bottom: 800, height: 800 });
      // Place cards far below viewport too — they must STILL never be hidden if IO fails
      const cards = [1, 2, 3].map((i) => {
        const el = markStaggerItem(
          new env.FakeElement('div', { top: 1200 + i * 100, bottom: 1280 + i * 100, height: 80 }),
          `classes:item:c${i}`,
          { group: 'classes-list' }
        );
        container.appendChild(el);
        return el;
      });

      observeScrollReveals(container, { scope: `classes-${mode}`, controllerId: `io-${mode}`, scrollRoot: container });

      for (const card of cards) {
        assert.equal(card.classList.contains('sr-pending'), false, `Mode ${mode} must never leave card sr-pending`);
        assert.equal(card.classList.contains('stagger-item'), false);
      }
    } finally {
      env.restore();
    }
  }
});

test('Scroll-down/scroll-up and rubber-band drag never retrigger stagger on already-seen items', () => {
  const env = createDomEnv({ reducedMotion: false, ioMode: 'normal' });
  try {
    resetAllScrollRevealScopes();
    const container = new env.FakeElement('main', { top: 0, bottom: 800, height: 800 });
    const above = markStaggerItem(
      new env.FakeElement('div', { top: 60, bottom: 150, height: 90 }),
      'today:due:d1',
      { group: 'today-due' }
    );
    const below = markStaggerItem(
      new env.FakeElement('div', { top: 1200, bottom: 1300, height: 100 }),
      'today:due:d2',
      { group: 'today-due' }
    );
    container.appendChild(above);
    container.appendChild(below);

    observeScrollReveals(container, { scope: 'today', controllerId: 'today-scroll', scrollRoot: container });

    // `above` animated immediately; finish it
    above.dispatchEvent('animationend', { animationName: 'stagger-fade-in' });
    assert.equal(above.classList.contains('stagger-item'), false);

    // `below` is pending below fold; tiny scroll bounce while rubber-band dragging must NOT fire
    env.setDragging(true);
    env.getObserver().triggerIntersect([above, below], true);
    assert.equal(above.classList.contains('stagger-item'), false, 'Already-seen item must not retrigger on intersection');
    assert.equal(below.classList.contains('stagger-item'), false, 'Rubber-band drag must not trigger below-fold stagger');

    // Release rubber-band and scroll to `below` -> `below` animates once, `above` stays static
    env.setDragging(false);
    env.getObserver().triggerIntersect([below], true);
    assert.equal(below.classList.contains('stagger-item'), true);
    below.dispatchEvent('animationend', { animationName: 'stagger-fade-in' });

    // Scroll back up so `below` leaves and re-enters viewport -> must NOT rerun
    env.getObserver().triggerIntersect([below], false);
    env.getObserver().triggerIntersect([below], true);
    assert.equal(below.classList.contains('stagger-item'), false, 'Re-entering viewport after scroll reversal must NOT rerun');
  } finally {
    env.restore();
  }
});

/* ---------- 4. COVERAGE ACROSS ALL 5 LISTS ON WEB + ANDROID ---------- */

test('All 5 lists (Home/Due, Assignments, Classes, Notes, Announcements) are wired on Web and Android Jetpack Compose', () => {
  const appJs = readRepoFile('web/js/app.js');
  const modalsJs = readRepoFile('web/js/modals.js');
  const demoJs = readRepoFile('web/js/sample-demo.js');

  // Web: no resetScrollRevealScope on tab switch (prevents reruns on returning to seen tab)
  assert.doesNotMatch(appJs, /if\s*\(switchedTab\)\s*\{\s*resetScrollRevealScope/);
  assert.doesNotMatch(demoJs, /resetScrollRevealScope\(`demo:\$\{nextTabId\}`\)/);

  // Web: all 5 lists use markStaggerItem
  for (const group of ['today-classes', 'today-overdue', 'today-due', 'today-upnext', 'today-done', 'today-ann', 'today-notes', 'notes-list']) {
    assert.match(appJs, new RegExp(`group:\\s*'${group}'`), `app.js must stagger ${group}`);
  }
  assert.match(appJs, /group:\s*`classes-day-\$\{state\.selectedClassDay\}`/);
  assert.match(appJs, /group:\s*`due-bucket-\$\{key\}`/);
  assert.match(modalsJs, /markStaggerItem\([\s\S]*?group:\s*'modal-ann'/);
  for (const group of ['demo-today-due', 'demo-today-classes', 'demo-today-ann', 'demo-today-notes', 'demo-due-list', 'demo-notes-list']) {
    assert.match(demoJs, new RegExp(`group:\\s*'${group}'`), `sample-demo.js must stagger ${group}`);
  }

  // Android Jetpack Compose: exact constants + modifier + all 5 lists + pointerInput rubber-band release hardening
  const motionKt = readRepoFile('app/src/main/java/com/example/ui/theme/Motion.kt');
  assert.match(motionKt, /object DueTodayStagger/);
  assert.match(motionKt, /sin\(Math\.PI \/ 4\.0\) \* 100\.0/);
  assert.match(motionKt, /DURATION_MS:\s*Int\s*=\s*500/);
  assert.match(motionKt, /MAX_INDEX:\s*Int\s*=\s*5/);
  assert.match(motionKt, /MAX_DELAY_MS:\s*Long\s*=\s*354L/);
  assert.match(motionKt, /OFFSET_FRACTION:\s*Float\s*=\s*-0\.15f/);
  assert.match(motionKt, /easing\s*=\s*EaseOut/);
  assert.match(motionKt, /fun Modifier\.staggerListFadeIn/);
  assert.match(motionKt, /onSizeChanged/);
  assert.match(motionKt, /StaggeredListRegistry/);
  assert.match(motionKt, /PointerEventPass\.Final/);
  assert.match(motionKt, /event\.changes\.none\s*\{\s*it\.pressed\s*\}/);

  for (const rel of [
    'app/src/main/java/com/example/ui/screens/TodayScreen.kt',
    'app/src/main/java/com/example/ui/screens/ScheduleScreen.kt',
    'app/src/main/java/com/example/ui/screens/ClassScheduleScreen.kt',
    'app/src/main/java/com/example/ui/screens/NotesScreen.kt',
    'app/src/main/java/com/example/ui/components/AnnouncementSheets.kt'
  ]) {
    const src = readRepoFile(rel);
    assert.match(src, /\.staggerListFadeIn\(/, `${rel} must apply staggerListFadeIn`);
  }
});
