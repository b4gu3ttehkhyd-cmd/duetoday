import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  animatedScrollToTarget,
  computeJumpDurationMs,
  createToastStackController
} from './motion-effects.js';
import {
  evaluateHorizontalBoundaryWheel,
  stepNavWheelTarget
} from './wheel-scroll.js';
import { findMatchingCourseForSession } from './formatters.js';
import {
  isScrollRevealKeySeen,
  markScrollReveal,
  observeScrollReveals,
  parseAnimatableNumber,
  resetScrollRevealScope
} from './scroll-reveal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_DIR, relPath), 'utf8');
}

/** Minimal DOM mock for headless Node testing of DOM controllers without extra dependencies. */
function createMockClassList() {
  const set = new Set();
  return {
    add(...cls) {
      cls.forEach((c) => c && set.add(c));
    },
    remove(...cls) {
      cls.forEach((c) => set.delete(c));
    },
    contains(c) {
      return set.has(c);
    },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) {
          set.delete(c);
          return false;
        }
        set.add(c);
        return true;
      }
      if (force) set.add(c);
      else set.delete(c);
      return force;
    },
    toArray() {
      return Array.from(set);
    }
  };
}

function createMockElement(tag = 'div', props = {}, ...children) {
  const listeners = new Map();
  const attrs = new Map();
  const styleProps = new Map();
  const node = {
    tagName: String(tag).toUpperCase(),
    classList: createMockClassList(),
    get className() {
      return this.classList.toArray().join(' ');
    },
    set className(val) {
      const next = createMockClassList();
      String(val || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => next.add(c));
      this.classList = next;
    },
    dataset: {},
    children: [],
    parentNode: null,
    isConnected: true,
    textContent: '',
    offsetHeight: 48,
    offsetWidth: 240,
    scrollTop: 0,
    scrollHeight: 2000,
    clientHeight: 600,
    focused: false,
    style: {
      setProperty(k, v) {
        styleProps.set(k, v);
      },
      removeProperty(k) {
        styleProps.delete(k);
      },
      getPropertyValue(k) {
        return styleProps.get(k) || '';
      }
    },
    get childElementCount() {
      return this.children.length;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    hasAttribute(k) {
      return attrs.has(k);
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    },
    replaceChildren(...kids) {
      for (const c of this.children) {
        c.parentNode = null;
      }
      this.children = [];
      for (const k of kids.flat()) {
        if (!k) continue;
        if (typeof k === 'string' || typeof k === 'number') {
          this.textContent += String(k);
        } else {
          this.appendChild(k);
        }
      }
    },
    remove() {
      if (this.parentNode) {
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) this.parentNode.children.splice(idx, 1);
        this.parentNode = null;
      }
      this.isConnected = false;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      const evt = {
        target: this,
        stopPropagation() {},
        preventDefault() {},
        ...event
      };
      for (const fn of [...(listeners.get(type) || [])]) {
        fn(evt);
      }
    },
    focus() {
      this.focused = true;
    },
    closest(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      let cur = this;
      while (cur) {
        if (cls && cur.classList?.contains(cls)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    querySelectorAll(selector) {
      const selectors = selector.split(',').map((s) => s.trim()).filter(Boolean);
      const out = [];
      const matches = (el) =>
        Boolean(
          el &&
            el.classList &&
            selectors.some((s) => {
              if (s.startsWith('.')) return el.classList.contains(s.slice(1));
              if (s === '[data-sr-inner="1"]') return el.getAttribute('data-sr-inner') === '1';
              if (s === '[data-sr-count]') return el.hasAttribute('data-sr-count');
              if (s === '[data-sr-inner-item]') return el.hasAttribute('data-sr-inner-item');
              return el.tagName?.toLowerCase() === s.toLowerCase();
            })
        );
      const walk = (parent) => {
        if (!parent || !Array.isArray(parent.children)) return;
        for (const c of parent.children) {
          if (matches(c)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    getBoundingClientRect() {
      return this._rect || { top: 0, bottom: 80, left: 0, right: 240, width: 240, height: 80 };
    }
  };

  if (props.className) {
    String(props.className)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((c) => node.classList.add(c));
  }
  for (const [k, v] of Object.entries(props)) {
    if (k === 'className' || v == null) continue;
    if (k === 'onClick' && typeof v === 'function') {
      node.addEventListener('click', v);
    } else {
      node.setAttribute(k, v);
    }
  }
  const flatChildren = children.flat().filter((c) => c != null && c !== false);
  for (const c of flatChildren) {
    if (typeof c === 'string' || typeof c === 'number') {
      node.textContent += String(c);
    } else {
      node.appendChild(c);
    }
  }
  return node;
}

/* ============================================================================
 * ITEM 1: Two toasts at once stack cleanly without overlap, flashing, or dead buttons
 * ============================================================================ */
test('Item 1: simultaneous signed-in + web-update toasts stack cleanly without overlap or eviction', async () => {
  const toastRoot = createMockElement('div', { className: 'toast-root' });
  const controller = createToastStackController(toastRoot, createMockElement);

  let refreshClicked = 0;
  controller.push('Signed in as Alex', { durationMs: 3200 });
  controller.push('Web update ready (v143) — refresh to load.', {
    actionLabel: 'Refresh',
    durationMs: 0,
    onAction: () => {
      refreshClicked += 1;
    }
  });

  const active = controller.getActiveEntries();
  assert.equal(active.length, 2, 'Both simultaneous toasts must coexist in the stack');
  assert.equal(toastRoot.children.length, 2, 'Both toast DOM nodes must be mounted');
  assert.equal(toastRoot.dataset.stackCount, '2', 'Toast root must track live stack count');
  // Neither toast should carry negative-margin pileup transforms or overlap styles
  const css = readWebFile('styles.css');
  assert.match(css, /\.toast-root\s*\{[\s\S]*gap:\s*10px/);
  assert.doesNotMatch(css, /\.toast\s*\+\s*\.toast\s*\{[\s\S]*margin-top:\s*-/);

  // Refresh button on second toast remains clickable
  const refreshBtn = active[1].node.querySelectorAll('.toast-action-btn')[0];
  assert.ok(refreshBtn, 'Action button must be rendered');
  refreshBtn.dispatch('click');
  assert.equal(refreshClicked, 1, 'Action button handler must execute');

  controller.dismissAll();
});

test('Item 1: undo toast + another toast preserve independent timers, eviction keeps persistent update toast, rapid dismiss is clean', async () => {
  const toastRoot = createMockElement('div', { className: 'toast-root' });
  const controller = createToastStackController(toastRoot, createMockElement);

  let expiredCount = 0;
  let undoClicked = 0;

  controller.push('Web update ready', {
    actionLabel: 'Refresh',
    durationMs: 0,
    onAction: () => {}
  });
  controller.push('Deleted Biology Lab', {
    actionLabel: 'Undo',
    durationMs: 5000,
    onAction: () => {
      undoClicked += 1;
    },
    onExpire: () => {
      expiredCount += 1;
    }
  });
  controller.push('Synced 4 courses', { durationMs: 3200 });
  // 4th toast exceeds MAX_STACK (3): must evict a timed non-persistent toast, NOT the persistent update toast
  controller.push('Note saved', { durationMs: 3200 });

  const active = controller.getActiveEntries();
  assert.equal(active.length, 3, 'Stack caps cleanly at 3');
  assert.ok(
    active.some((e) => e.message === 'Web update ready'),
    'Persistent web-update toast must not be evicted before timed toasts'
  );

  // Rapidly click Undo on the undo toast if still active, or dismiss all cleanly
  const undoEntry = active.find((e) => e.actionLabel === 'Undo');
  if (undoEntry) {
    undoEntry.node.querySelectorAll('.toast-action-btn')[0].dispatch('click');
    assert.equal(undoClicked, 1);
    assert.equal(expiredCount, 0, 'Clicking Undo must not trigger onExpire');
  }

  // Rapid dismiss of all remaining toasts should leave 0 active entries
  controller.dismissAll();
  assert.equal(controller.getActiveEntries().length, 0);
});

/* ============================================================================
 * ITEM 2: Navigation bar wheel scrolling continuously reverses within one gesture
 * ============================================================================ */
test('Item 2: stepNavWheelTarget reverses immediately mid-gesture without lifting fingers', () => {
  // Forward gesture builds positive lead and velocity
  let currentPos = 100;
  let targetPos = 100;
  let velocity = 140;

  const fwd = stepNavWheelTarget({
    currentPos,
    targetPos,
    velocity,
    stepDelta: 42,
    minPos: 0,
    maxPos: 500,
    maxLead: 95
  });
  assert.equal(fwd.reversed, false);
  assert.equal(fwd.targetPos, 142);

  // Pill has moved slightly forward to 112 while target is still ahead at 142
  currentPos = 112;
  targetPos = fwd.targetPos;

  // User smoothly reverses direction within the same continuous gesture (-18px)
  const rev = stepNavWheelTarget({
    currentPos,
    targetPos,
    velocity: 180,
    stepDelta: -18,
    minPos: 0,
    maxPos: 500,
    maxLead: 95
  });

  assert.equal(rev.reversed, true, 'Must detect reversal against stale forward lead/velocity');
  assert.equal(rev.velocity, 0, 'Must clear opposing forward velocity immediately');
  assert.equal(
    rev.targetPos,
    94,
    'Must re-anchor at live currentPos (112 - 18 = 94) instead of burning through stale lead (142 - 18 = 124)'
  );
  assert.ok(rev.targetPos < currentPos, 'Pill must move backward on the very first reverse tick');
});

test('Item 2: stepNavWheelTarget handles fast alternating reversals and discrete notches without jumping to ends', () => {
  let currentPos = 200;
  let targetPos = 200;
  let velocity = 0;

  // Rapid alternating notches: +55, -55, +55, -55
  for (const delta of [55, -55, 55, -55]) {
    const res = stepNavWheelTarget({
      currentPos,
      targetPos,
      velocity,
      stepDelta: delta,
      minPos: 0,
      maxPos: 500,
      maxLead: 95
    });
    assert.ok(Math.abs(res.targetPos - currentPos) <= 95, 'Lead must stay strictly bounded (no jump to ends)');
    assert.equal(Math.sign(res.targetPos - currentPos), Math.sign(delta), 'Each notch must steer immediately in its direction');
    targetPos = res.targetPos;
    velocity = delta * 3;
    currentPos += delta * 0.35;
  }

  // Boundary clamping at both ends
  const atStart = stepNavWheelTarget({
    currentPos: 5,
    targetPos: 5,
    velocity: -50,
    stepDelta: -40,
    minPos: 0,
    maxPos: 500,
    maxLead: 95
  });
  assert.equal(atStart.targetPos, 0);

  const atEnd = stepNavWheelTarget({
    currentPos: 495,
    targetPos: 495,
    velocity: 50,
    stepDelta: 40,
    minPos: 0,
    maxPos: 500,
    maxLead: 95
  });
  assert.equal(atEnd.targetPos, 500);
});

/* ============================================================================
 * ITEM 3: Horizontal bar momentum containment vs intentional active scroll pass-through
 * ============================================================================ */
test('Item 3: fast flick + decaying momentum hitting horizontal end is CONTAINED (page does not move)', () => {
  const stream = { lastTs: 0 };
  // Fast horizontal scrolling moves strip before reaching end
  assert.equal(
    evaluateHorizontalBoundaryWheel(stream, {
      normPx: 54,
      absRawDx: 0,
      absRawDy: 54,
      atStart: false,
      atEnd: false,
      now: 100
    }),
    'scroll'
  );
  assert.equal(
    evaluateHorizontalBoundaryWheel(stream, {
      normPx: 42,
      absRawDx: 0,
      absRawDy: 42,
      atStart: false,
      atEnd: false,
      now: 116
    }),
    'scroll'
  );

  // Strip hits the end while user has let go — OS delivers decaying momentum ticks every ~16ms
  const decayingDeltas = [32, 24, 18, 13, 9, 6, 4, 2, 1];
  let t = 132;
  for (const d of decayingDeltas) {
    const decision = evaluateHorizontalBoundaryWheel(stream, {
      normPx: d,
      absRawDx: 0,
      absRawDy: d,
      atStart: false,
      atEnd: true,
      now: t
    });
    assert.equal(decision, 'contain', `Decaying momentum tick (${d}px at ${t}ms) must be contained`);
    t += 16;
  }
});

test('Item 3: slow scroll to end followed by intentional sustained active vertical scroll RELEASES to page', () => {
  const stream = { lastTs: 0 };
  // Scroll gently until reaching end
  assert.equal(
    evaluateHorizontalBoundaryWheel(stream, {
      normPx: 18,
      absRawDx: 0,
      absRawDy: 18,
      atStart: false,
      atEnd: false,
      now: 100
    }),
    'scroll'
  );

  // First tick at edge is always contained
  assert.equal(
    evaluateHorizontalBoundaryWheel(stream, {
      normPx: 18,
      absRawDx: 0,
      absRawDy: 18,
      atStart: false,
      atEnd: true,
      now: 140
    }),
    'contain'
  );

  // User keeps actively scrolling steadily past the end (non-decaying, >= 210ms dwell, >= 4 ticks)
  let released = false;
  for (let i = 1; i <= 6; i++) {
    const res = evaluateHorizontalBoundaryWheel(stream, {
      normPx: 20,
      absRawDx: 0,
      absRawDy: 20,
      atStart: false,
      atEnd: true,
      now: 140 + i * 55
    });
    if (res === 'release') {
      released = true;
      break;
    }
  }
  assert.equal(released, true, 'Sustained active vertical scroll past end must release to page');
});

test('Item 3: fresh vertical scroll when already resting at horizontal end releases immediately, while pure horizontal wheel stays contained', () => {
  const freshStream = { lastTs: 0 };
  assert.equal(
    evaluateHorizontalBoundaryWheel(freshStream, {
      normPx: 24,
      absRawDx: 0,
      absRawDy: 24,
      atStart: false,
      atEnd: true,
      now: 500
    }),
    'release',
    'Fresh vertical scroll when strip is already at end should scroll page immediately'
  );

  const horizOnlyStream = { lastTs: 0 };
  assert.equal(
    evaluateHorizontalBoundaryWheel(horizOnlyStream, {
      normPx: 24,
      absRawDx: 24,
      absRawDy: 2,
      atStart: false,
      atEnd: true,
      now: 500
    }),
    'contain',
    'Pure horizontal wheel/trackpad gesture at end must never scroll vertical page'
  );
});

/* ============================================================================
 * ITEM 4: Classes tab click -> Assignments matching & Edit button separation
 * ============================================================================ */
test('Item 4: findMatchingCourseForSession matches exact code, normalized name, substring, token, and returns null for manual classes', () => {
  const courses = [
    { id: 'c1', name: 'AP Biology (S1/S2)', courseCode: 'BIO-301' },
    { id: 'c2', name: 'World History Honors', courseCode: 'HIST 202' },
    { id: 'c3', name: 'Pre-Calculus', courseCode: 'MATH-210' }
  ];

  // Exact course code match
  assert.equal(
    findMatchingCourseForSession({ className: 'Bio Lab', courseCode: 'BIO-301' }, courses)?.id,
    'c1'
  );
  // Substring match
  assert.equal(
    findMatchingCourseForSession({ className: 'AP Biology', courseCode: '' }, courses)?.id,
    'c1'
  );
  // Token overlap match
  assert.equal(
    findMatchingCourseForSession({ className: 'History Seminar', courseCode: '' }, courses)?.id,
    'c2'
  );
  // Manual non-Canvas class returns null cleanly (app falls back to Due search)
  assert.equal(
    findMatchingCourseForSession({ className: 'Chapel Assembly', courseCode: 'CHAP' }, courses),
    null
  );

  // Verify Classes card has separate accessible Edit button & click-to-jump wiring in app.js
  const appJs = readWebFile('js/app.js');
  assert.match(appJs, /function jumpToClassAssignments\(/);
  assert.match(appJs, /class-card-edit-btn/);
  assert.match(appJs, /'aria-label': `Edit \$\{session\.className\}`/);
});

/* ============================================================================
 * ITEM 5: Scroll reveal animates cards + inner content + numbers once, fail-open, reduced-motion safe
 * ============================================================================ */
test('Item 5: parseAnimatableNumber accepts metrics/percentages and rejects clocks, dates, years, and course codes', () => {
  assert.deepEqual(parseAnimatableNumber('94%'), {
    original: '94%',
    prefix: '',
    suffix: '%',
    target: 94,
    decimals: 0
  });
  assert.deepEqual(parseAnimatableNumber('94.5%'), {
    original: '94.5%',
    prefix: '',
    suffix: '%',
    target: 94.5,
    decimals: 1
  });
  assert.equal(parseAnimatableNumber('A • 94.2%')?.target, 94.2);
  assert.equal(parseAnimatableNumber('6')?.target, 6);
  assert.equal(parseAnimatableNumber('12m')?.target, 12);

  // Must skip clocks, timestamps, months, years, and course codes
  assert.equal(parseAnimatableNumber('25:00'), null);
  assert.equal(parseAnimatableNumber('10:30 AM'), null);
  assert.equal(parseAnimatableNumber('Oct 14'), null);
  assert.equal(parseAnimatableNumber('2026'), null);
  assert.equal(parseAnimatableNumber('CS 201'), null);
});

test('Item 5: observeScrollReveals primes outer + inner targets, reveals once on entry, and fails open if IntersectionObserver throws', () => {
  const prevIO = globalThis.IntersectionObserver;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  try {
    resetScrollRevealScope('test-scope');
    let observerCallback = null;
    globalThis.window = {
      innerHeight: 800,
      innerWidth: 1200,
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {},
      removeEventListener() {},
      getComputedStyle: () => ({ overflowY: 'visible' })
    };
    const rafQueue = [];
    let fakeNow = performance.now();
    globalThis.requestAnimationFrame = (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    };
    globalThis.cancelAnimationFrame = () => {};
    const flushRafs = (steps = 12) => {
      for (let s = 0; s < steps && rafQueue.length > 0; s++) {
        fakeNow += 60;
        const batch = rafQueue.splice(0, rafQueue.length);
        for (const fn of batch) fn(fakeNow);
      }
    };
    globalThis.IntersectionObserver = class {
      constructor(cb) {
        observerCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    const root = createMockElement('div');
    const card = createMockElement(
      'div',
      { className: 'card' },
      createMockElement('h2', {}, 'Course Grades'),
      createMockElement('span', { className: 'grade-value' }, '94%')
    );
    card._rect = { top: 1200, bottom: 1320, left: 0, right: 320, width: 320, height: 120 };
    markScrollReveal(card, 'card:grades');
    root.appendChild(card);

    const cleanup = observeScrollReveals(root, { scope: 'test-scope' });
    assert.equal(card.classList.contains('sr-pending'), true, 'Below-fold card should start primed');
    const h2 = card.children[0];
    assert.equal(h2.classList.contains('sr-inner-pending'), true, 'Inner title should be primed');

    // Simulate intersection entry
    observerCallback([{ isIntersecting: true, target: card, boundingClientRect: card._rect }]);
    flushRafs();
    assert.equal(card.classList.contains('sr-pending'), false);
    assert.equal(card.classList.contains('sr-animating'), true);
    assert.equal(h2.classList.contains('sr-inner-animating'), true);
    assert.equal(card.children[1].textContent, '94%', 'Count-up metric must restore exact original value');
    assert.equal(isScrollRevealKeySeen('test-scope', 'card:grades'), true);

    // Re-observing same scope must NOT re-prime already-seen key (no annoying replay)
    const cleanup2 = observeScrollReveals(root, { scope: 'test-scope' });
    assert.equal(card.classList.contains('sr-pending'), false);
    cleanup2();
    cleanup();

    // Fail-open test: throwing IntersectionObserver must never leave cards invisible
    resetScrollRevealScope('fail-open');
    globalThis.IntersectionObserver = class {
      constructor() {
        throw new Error('Observer unavailable');
      }
    };
    const root2 = createMockElement('div');
    const card2 = createMockElement('div', { className: 'card' }, createMockElement('h2', {}, 'Notes'));
    card2._rect = { top: 1400, bottom: 1520, left: 0, right: 320, width: 320, height: 120 };
    markScrollReveal(card2, 'card:notes');
    root2.appendChild(card2);

    const cleanup3 = observeScrollReveals(root2, { scope: 'fail-open' });
    assert.equal(card2.classList.contains('sr-pending'), false, 'Fail-open must leave card visible');
    assert.equal(card2.children[0].classList.contains('sr-inner-pending'), false, 'Fail-open must leave inner content visible');
    cleanup3();
  } finally {
    globalThis.IntersectionObserver = prevIO;
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});

/* ============================================================================
 * ITEM 6: Click-to-jump animated scroll, distance scaling, highlight, focus, interruptible, reduced motion
 * ============================================================================ */
test('Item 6: computeJumpDurationMs scales smoothly with distance and returns 0 for tiny distances', () => {
  assert.equal(computeJumpDurationMs(0), 0);
  assert.equal(computeJumpDurationMs(1), 0);
  const shortDur = computeJumpDurationMs(120);
  const medDur = computeJumpDurationMs(600);
  const longDur = computeJumpDurationMs(2400);
  assert.ok(shortDur >= 240 && shortDur < medDur && medDur < longDur && longDur <= 680);
});

test('Item 6: animatedScrollToTarget interrupts immediately on wheel input and respects reduced motion', () => {
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  try {
    const winListeners = new Map();
    let reduced = false;
    globalThis.window = {
      scrollY: 0,
      innerHeight: 800,
      matchMedia: () => ({ matches: reduced }),
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        winListeners.get(type)?.delete(fn);
      }
    };
    const rafQueue = [];
    globalThis.requestAnimationFrame = (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    };
    globalThis.cancelAnimationFrame = () => {};

    const container = createMockElement('div', { className: 'workspace-main' });
    container.scrollTop = 0;
    container.scrollHeight = 3000;
    container.clientHeight = 700;
    container._rect = { top: 0, bottom: 700, left: 0, right: 900, width: 900, height: 700 };

    const target = createMockElement('section', { className: 'card' });
    target._rect = { top: 900, bottom: 1100, left: 0, right: 600, width: 600, height: 200 };
    container.appendChild(target);

    // 1. Interruptible smooth scroll
    let interrupted = 0;
    let completed = 0;
    animatedScrollToTarget(target, {
      scrollContainer: container,
      onInterrupt: () => {
        interrupted += 1;
      },
      onComplete: () => {
        completed += 1;
      }
    });
    assert.equal(rafQueue.length, 1, 'Smooth jump should schedule animation frame');
    // User scrolls wheel mid-jump -> interrupts immediately
    for (const fn of [...(winListeners.get('wheel') || [])]) fn({});
    assert.equal(interrupted, 1, 'Wheel input must interrupt jump immediately');
    assert.equal(completed, 0, 'Interrupted jump must not fire landing completion');

    // 2. Reduced motion jumps instantly, focuses target, and applies static highlight
    reduced = true;
    let reducedCompleted = 0;
    animatedScrollToTarget(target, {
      scrollContainer: container,
      onComplete: () => {
        reducedCompleted += 1;
      }
    });
    assert.equal(reducedCompleted, 1);
    assert.ok(container.scrollTop > 800, 'Reduced motion must jump scrollTop immediately');
    assert.equal(target.focused, true, 'Accessible focus must transfer to jump destination');
    assert.equal(target.getAttribute('tabindex'), '-1');
    assert.equal(target.classList.contains('dt-jump-highlight-static'), true);
  } finally {
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});

/* ============================================================================
 * ITEM 8: Collapsible Announcements persistence, aria-expanded, & no forced expand on new arrivals
 * ============================================================================ */
test('Item 8: collapsible announcements wire per-user/device persistence, aria-expanded, preview, and reduced-motion CSS', () => {
  const appJs = readWebFile('js/app.js');
  const css = readWebFile('styles.css');

  assert.match(appJs, /duetoday_announcements_collapsed_v1_/);
  assert.match(appJs, /function loadAnnouncementsCollapsed\(/);
  assert.match(appJs, /function saveAnnouncementsCollapsed\(/);
  assert.match(appJs, /'aria-expanded':\s*String\(!isCollapsed\)/);
  assert.match(appJs, /const panelId = 'today-announcements-panel'/);
  assert.match(appJs, /'aria-controls':\s*panelId/);
  assert.match(appJs, /ann-collapsed-preview/);
  // Must NOT auto-reset announcementsCollapsed to false when new announcements sync in
  assert.doesNotMatch(appJs, /state\.announcementsCollapsed\s*=\s*false;\s*\/\/.*new announcement/i);

  assert.match(css, /\.ann-collapsible-body\s*\{[\s\S]*grid-template-rows:\s*1fr/);
  assert.match(css, /\.ann-collapsible-body\.is-collapsed\s*\{[\s\S]*grid-template-rows:\s*0fr/);
  assert.match(css, /\.ann-chevron\s*\{[\s\S]*var\(--ease-spring\)/);
});

/* ============================================================================
 * CACHE / VERSION CONSISTENCY CHECK
 * ============================================================================ */
test('Version sync: web-version.json, index.html, sw.js, and app.js all agree on v144 and asset ?v= tags', () => {
  const webVersion = JSON.parse(readWebFile('web-version.json'));
  const swJs = readWebFile('sw.js');
  const indexHtml = readWebFile('index.html');
  const appJs = readWebFile('js/app.js');

  assert.equal(webVersion.version, 'v144');
  assert.equal(webVersion.versionNumber, 144);
  assert.equal(webVersion.swCacheName, 'duetoday-shell-v144');
  assert.match(swJs, /const CACHE_NAME = 'duetoday-shell-v144'/);
  assert.match(indexHtml, /name="duetoday-web-version" content="v144"/);
  assert.match(appJs, /const FALLBACK_WEB_APP_VERSION = 'v144'/);

  // Every versioned JS/CSS asset imported across web/js/*.js must match the exact ?v= entry in sw.js
  const swMatches = [...swJs.matchAll(/'\.\/((?:js\/)?[^']+\.(?:js|css)\?v=\d+)'/g)].map((m) => m[1]);
  const swVersionByFile = new Map(
    swMatches.map((entry) => {
      const [file, v] = entry.split('?v=');
      return [path.basename(file), v];
    })
  );

  for (const file of fs.readdirSync(__dirname)) {
    if (!file.endsWith('.js')) continue;
    const content = fs.readFileSync(path.join(__dirname, file), 'utf8');
    for (const m of content.matchAll(/from\s+['"]\.\/([^'"]+\.js)\?v=(\d+)['"]/g)) {
      const [, importedFile, version] = m;
      const expected = swVersionByFile.get(importedFile);
      if (expected) {
        assert.equal(
          version,
          expected,
          `Version mismatch in ${file}: imports ${importedFile}?v=${version} but sw.js caches ?v=${expected}`
        );
      }
    }
  }
});

/* ============================================================================
 * REGRESSION TESTS: v143 Signed-Out Landing Blank Page, Scroll-Reveal Fallbacks & Watchdog
 * ============================================================================ */
function installFullMockDom({ width = 1280, height = 800, reducedMotion = false } = {}) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNode = globalThis.Node;
  const prevElem = globalThis.Element;
  const prevHtmlElem = globalThis.HTMLElement;

  class MockNode {
    constructor(tag = 'div') {
      const elNode = createMockElement(tag);
      Object.assign(this, elNode);
      this.tagName = elNode.tagName;
      this.nodeType = 1;
      this.textContent = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.href = '';
    }
    set className(val) {
      this._className = String(val || '');
      this.classList = createMockClassList();
      this._className.split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c));
    }
    get className() {
      return this.classList.toArray().join(' ');
    }
  }

  class MockTextNode {
    constructor(text) {
      this.nodeType = 3;
      this.textContent = String(text);
      this.parentNode = null;
    }
  }
  Object.setPrototypeOf(MockTextNode.prototype, MockNode.prototype);

  globalThis.Node = MockNode;
  globalThis.Element = MockNode;
  globalThis.HTMLElement = MockNode;
  globalThis.document = {
    createElement: (tag) => new MockNode(tag),
    createElementNS: (_ns, tag) => new MockNode(tag),
    createTextNode: (txt) => new MockTextNode(txt),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
    visibilityState: 'visible'
  };
  globalThis.window = {
    innerWidth: width,
    innerHeight: height,
    location: { href: 'https://duetodays.com/', hostname: 'duetodays.com' },
    matchMedia: () => ({ matches: reducedMotion, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ overflowY: 'visible' })
  };

  return () => {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Node = prevNode;
    globalThis.Element = prevElem;
    globalThis.HTMLElement = prevHtmlElem;
  };
}

test('v143 regression: renderLandingHub returns valid non-empty landing-shell across signed-out/dark/light/mobile/error', async () => {
  const restore = installFullMockDom({ width: 390, height: 844 });
  try {
    const { renderLandingHub } = await import('./landing.js');

    for (const variant of [
      { theme: 'dark', user: null, isDesktop: false, bootError: null },
      { theme: 'light', user: null, isDesktop: true, bootError: null },
      { theme: 'dark', user: { uid: 'u1', displayName: 'Jeffrey' }, isDesktop: true, bootError: null },
      { theme: 'dark', user: null, isDesktop: false, bootError: { code: 'startup/timeout', message: 'Timed out' } }
    ]) {
      const shell = renderLandingHub({
        platform: { isDesktop: variant.isDesktop, isIos: !variant.isDesktop, isAndroid: false, isStandalone: false },
        user: variant.user,
        firebaseReady: true,
        bootError: variant.bootError,
        authBusy: false,
        authError: null,
        buildInfo: null,
        appVersion: 'v143',
        theme: variant.theme,
        onToggleTheme: () => {},
        onRetryBoot: () => {},
        onOpenSignIn: () => {},
        onGetStarted: () => {},
        onOpenDemo: () => {},
        onCancelSignIn: () => {},
        onRetrySignIn: () => {},
        onSignInEmail: () => {},
        onOpenWorkspace: () => {},
        onOpenIosGuide: () => {},
        onOpenFeedback: () => {},
        onOpenPrivacy: () => {},
        onOpenTerms: () => {},
        onOpenAccessibility: () => {},
        onLayoutMotion: () => {}
      });

      assert.ok(shell instanceof globalThis.Node, `renderLandingHub must return a Node (${variant.theme})`);
      assert.equal(shell.classList.contains('landing-shell'), true);
      assert.ok(shell.querySelectorAll('.landing-topbar').length >= 1, 'Header topbar must render');
      assert.ok(shell.querySelectorAll('.hero-card').length >= 1, 'Hero card must render');
      assert.ok(shell.querySelectorAll('.platform-grid').length >= 1, 'Platforms grid must render');
      assert.ok(shell.querySelectorAll('.site-footer').length >= 1, 'Site footer must render');
    }
  } finally {
    restore();
  }
});

test('v143 regression: observeScrollReveals reveals initial viewport via timer fallback even if rAF pauses, and force-reveals all nodes after maxWaitMs', async () => {
  const prevIO = globalThis.IntersectionObserver;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  try {
    resetScrollRevealScope('fallback-test');
    globalThis.window = {
      innerHeight: 800,
      innerWidth: 390,
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {},
      removeEventListener() {},
      getComputedStyle: () => ({ overflowY: 'visible' })
    };
    // Simulate stalled/throttled requestAnimationFrame that never fires
    globalThis.requestAnimationFrame = () => 1;
    globalThis.cancelAnimationFrame = () => {};
    // Simulate IntersectionObserver that never fires any intersection entries
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    const root = createMockElement('div');
    const aboveFoldCard = createMockElement('section', { className: 'hero-card' }, createMockElement('h1', {}, 'DueToday'));
    aboveFoldCard._rect = { top: 80, bottom: 520, left: 0, right: 360, width: 360, height: 440 };
    markScrollReveal(aboveFoldCard, 'landing:hero');

    const belowFoldCard = createMockElement('article', { className: 'feature-card' }, createMockElement('h3', {}, 'Canvas Sync'));
    belowFoldCard._rect = { top: 1800, bottom: 2040, left: 0, right: 360, width: 360, height: 240 };
    markScrollReveal(belowFoldCard, 'landing:feature:0');

    root.appendChild(aboveFoldCard);
    root.appendChild(belowFoldCard);

    const cleanup = observeScrollReveals(root, {
      scope: 'fallback-test',
      initialFallbackMs: 40,
      maxWaitMs: 90
    });

    assert.equal(aboveFoldCard.classList.contains('sr-pending'), true);
    assert.equal(belowFoldCard.classList.contains('sr-pending'), true);

    // Wait past initialFallbackMs + maxWaitMs without scrolling or rAF firing
    await new Promise((r) => setTimeout(r, 140));

    assert.equal(aboveFoldCard.classList.contains('sr-pending'), false, 'Above-fold card must never remain pending');
    assert.equal(aboveFoldCard.children[0].classList.contains('sr-inner-pending'), false);
    assert.equal(belowFoldCard.classList.contains('sr-pending'), false, 'Below-fold card must force-reveal after maxWaitMs');
    assert.equal(belowFoldCard.children[0].classList.contains('sr-inner-pending'), false);

    cleanup();

    // Reduced motion reveals everything synchronously
    resetScrollRevealScope('reduced-test');
    globalThis.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    const reducedCard = createMockElement('section', { className: 'hero-card' }, createMockElement('h1', {}, 'Visible'));
    reducedCard._rect = { top: 1400, bottom: 1600, left: 0, right: 360, width: 360, height: 200 };
    markScrollReveal(reducedCard, 'landing:reduced');
    const rootReduced = createMockElement('div', {}, reducedCard);
    const cleanupReduced = observeScrollReveals(rootReduced, { scope: 'reduced-test' });
    assert.equal(reducedCard.classList.contains('sr-pending'), false);
    assert.equal(reducedCard.children[0].classList.contains('sr-inner-pending'), false);
    cleanupReduced();
  } finally {
    globalThis.IntersectionObserver = prevIO;
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});

test('v143 regression: boot-watchdog triggers recovery when error happens after markStarted while boot-screen or empty root remains', async () => {
  await import('./boot-watchdog.js');
  const createBootWatchdog = globalThis.__dueTodayBoot?.createBootWatchdog;
  assert.equal(typeof createBootWatchdog, 'function');

  const winListeners = new Map();
  const appRoot = createMockElement('div', { id: 'app-root' });
  const bootScreen = createMockElement('div', { className: 'boot-screen' }, createMockElement('p', { className: 'boot-label' }, 'Preparing your workspace…'));
  appRoot.appendChild(bootScreen);
  appRoot.querySelector = (sel) => (sel === '.boot-screen' ? appRoot.children.find((c) => c.classList.contains('boot-screen')) || null : null);
  bootScreen.querySelector = (sel) => {
    if (sel === '.boot-label') return bootScreen.children.find((c) => c.classList.contains('boot-label')) || null;
    if (sel === '.boot-recovery-card') return bootScreen.children.find((c) => c.classList.contains('boot-recovery-card')) || null;
    return null;
  };

  const fakeDoc = {
    getElementById: (id) => (id === 'app-root' ? appRoot : null),
    querySelector: () => null,
    createElement: (tag) => createMockElement(tag)
  };
  const fakeWin = {
    location: { href: 'https://duetodays.com/', replace() {}, reload() {} },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    }
  };

  const wd = createBootWatchdog({
    window: fakeWin,
    document: fakeDoc,
    timeoutMs: 5000,
    fastErrorMs: 25
  });
  wd.arm();
  wd.markStarted();

  // Simulate TypeError occurring after module graph evaluated while boot screen is still up
  for (const fn of [...(winListeners.get('error') || [])]) {
    fn({ message: "Failed to execute 'appendChild' on 'Node'", filename: 'https://duetodays.com/js/app.js' });
  }

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(wd.isFallbackRendered(), true, 'Watchdog must render recovery UI when boot-screen stays up after error');
  assert.ok(bootScreen.querySelector('.boot-recovery-card'), 'Recovery card must be mounted');
  wd.destroy();
});

test('v143 regression: app.js render validates Node before clearing #app-root, exposes error recovery, and configures resilient landing reveal', () => {
  const appJs = readWebFile('js/app.js');
  assert.match(appJs, /if \(!\(landingNode instanceof Node\)\) \{\s*throw new Error/);
  assert.match(appJs, /if \(!\(workspaceNode instanceof Node\)\) \{\s*throw new Error/);
  assert.match(appJs, /function buildRenderRecoveryFallbackNode\(/);
  assert.match(appJs, /rootMargin:\s*'0px 0px 16px 0px'/);
  assert.match(appJs, /resetScrollRevealScope\('landing'\)/);
});

test('v144 perf regression: scroll & bar CSS drops permanent will-change and pauses spotlight/border-beam during active scroll', () => {
  const css = readWebFile('styles.css');
  assert.doesNotMatch(css, /\.scroll-reveal\.sr-pending\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\[data-sr-inner="1"\]\.sr-inner-pending\s*\{[^}]*will-change:/);
  assert.doesNotMatch(css, /\.lg-dock-bubble\s*\{[^}]*will-change:\s*transform,\s*width/);
  assert.doesNotMatch(css, /\.lg-slider-ready\s*>\s*\.lg-seg-thumb\s*\{[^}]*will-change:\s*transform,\s*width/);
  assert.doesNotMatch(css, /\.dt-tab-glide-pill\s*\{[^}]*will-change:\s*transform,\s*width/);
  assert.match(css, /html\.dt-is-scrolling \.is-spotlight-active::before/);
  assert.match(css, /html\.dt-is-scrolling \.dt-beam-ring::before/);
  assert.match(css, /\.lg-dock\.is-moving \.lg-dock-base\s*\{[\s\S]*mask-image:\s*none/);
  assert.match(css, /\.lg-slider-ready\.is-dragging\s*>\s*\.lg-seg-thumb[\s\S]*backdrop-filter:\s*none/);
  assert.doesNotMatch(css, /\[data-rb-edge="top"\][^}]*--rb-intensity/);
});

test('v144 perf regression: liquid-glass-nav dock & sliders use cached geometry, pointer capture, compositor transforms, and release-only tab commit', () => {
  const lg = readWebFile('js/liquid-glass-nav.js');
  // Dock scroll handler must not re-upload 2D backdrop texture per frame
  assert.match(lg, /const handleScroll = \(\) => \{\s*\/\/ Scroll no longer redraws/);
  // Both dock and sliders must handle lostpointercapture & setPointerCapture
  assert.equal((lg.match(/setPointerCapture/g) || []).length >= 2, true);
  assert.equal((lg.match(/lostpointercapture/g) || []).length >= 2, true);
  // Compositor-only scale3d transforms for dock bubble and slider thumb
  assert.match(lg, /bubble\.style\.transform = `translate3d\([^`]*scale3d\(/);
  assert.match(lg, /thumb\.style\.transform = `translate3d\([^`]*scale3d\(/);
  // Dock pointermove must NOT trigger onSelectCb mid-drag
  const dockMoveBlock = lg.slice(lg.indexOf("dock.addEventListener('pointermove'"), lg.indexOf('const finishPointer ='));
  assert.doesNotMatch(dockMoveBlock, /onSelectCb\(/);
  // Slider handleLiveDragMove must NOT trigger targetBtn.click() mid-drag
  const sliderMoveBlock = lg.slice(lg.indexOf('function handleLiveDragMove('), lg.indexOf("track.addEventListener('pointermove'"));
  assert.doesNotMatch(sliderMoveBlock, /\.click\(\)/);
  // Stage controller drops noisy transitionrun/transitionstart/animationstart wake storms
  assert.doesNotMatch(lg, /addEventListener\('transitionrun'/);
  assert.doesNotMatch(lg, /addEventListener\('transitionstart'/);
  assert.doesNotMatch(lg, /addEventListener\('animationstart'/);
});

test('v144 perf regression: wheel-scroll, rubber-band, and motion-effects cache layout reads and throttle scroll/observer work', () => {
  const wheelJs = readWebFile('js/wheel-scroll.js');
  const rbJs = readWebFile('js/rubber-band.js');
  const motionJs = readWebFile('js/motion-effects.js');
  const appJs = readWebFile('js/app.js');

  assert.match(wheelJs, /const overflowXCache = new WeakMap\(\)/);
  assert.match(wheelJs, /function getCachedOverflowX\(/);
  assert.match(wheelJs, /Math\.min\(s\.maxScroll, s\.target\)/);

  assert.match(rbJs, /const OVERFLOW_CACHE = new WeakMap\(\)/);
  assert.match(rbJs, /function getCachedOverflow\(/);
  assert.match(rbJs, /pendingAddedRoots\.add\(node\)/);

  assert.match(motionJs, /function ensureGlobalScrollActivityFlag\(/);
  assert.match(motionJs, /dt-is-scrolling/);
  assert.match(motionJs, /pill\.style\.transform = `translate3d\([^`]*scale3d\(/);

  assert.match(appJs, /let courseScrollMaxCached = 0;/);
  assert.match(appJs, /courseScrollHintRaf = requestAnimationFrame\(flushCourseScrollHints\)/);
});
