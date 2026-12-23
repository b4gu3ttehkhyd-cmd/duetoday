import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MOBILE_DECK_BREAKPOINT_PX,
  MOBILE_LANDING_CHAPTERS,
  DEFAULT_CHAPTER_COOLDOWN_MS,
  DEFAULT_WHEEL_EDGE_THRESHOLD_PX,
  clampChapterIndex,
  resolveMobileChapterIndex,
  evaluateSwipeGesture,
  evaluateWheelChapterStep,
  evaluateTouchChapterStep,
  attachMobileLandingDeck
} from '../web/js/mobile-landing-deck.js';

function createFakeElement(tag, props = {}, ...children) {
  const attrs = new Map();
  const classes = new Set((props.className || '').split(/\s+/).filter(Boolean));
  const listeners = new Map();
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    dataset: { ...(props.dataset || {}) },
    hidden: false,
    disabled: false,
    isConnected: true,
    parentNode: null,
    textContent: '',
    children: [],
    offsetWidth: 360,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (x, force) => {
        if (force === undefined) {
          if (classes.has(x)) { classes.delete(x); return false; }
          classes.add(x); return true;
        }
        if (force) classes.add(x);
        else classes.delete(x);
        return Boolean(force);
      },
      contains: (x) => classes.has(x)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    dispatch: (type, event = {}) => {
      for (const fn of listeners.get(type) || []) fn(event);
    },
    appendChild: (child) => {
      if (child && typeof child === 'object') {
        child.parentNode = node;
        node.children.push(child);
      }
      return child;
    },
    remove: () => {
      if (node.parentNode && Array.isArray(node.parentNode.children)) {
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) node.parentNode.children.splice(idx, 1);
      }
      node.parentNode = null;
    },
    contains: (target) => {
      if (target === node) return true;
      for (const ch of node.children || []) {
        if (ch === target || (typeof ch.contains === 'function' && ch.contains(target))) {
          return true;
        }
      }
      return false;
    },
    querySelectorAll: (selector) => {
      const results = [];
      const walk = (cur) => {
        for (const ch of cur.children || []) {
          if (selector === '[data-mobile-chapter]' && ch.dataset?.mobileChapter) {
            results.push(ch);
          } else if (
            selector.includes('.sr-pending') &&
            (ch.classList?.contains('sr-pending') ||
              ch.classList?.contains('sr-animating') ||
              ch.classList?.contains('stagger-item'))
          ) {
            results.push(ch);
          } else if (
            selector.includes('mobile-chapter-enter-next') &&
            (ch.classList?.contains('mobile-chapter-enter-next') || ch.classList?.contains('mobile-chapter-enter-prev'))
          ) {
            results.push(ch);
          }
          walk(ch);
        }
      };
      walk(node);
      return results;
    }
  };

  for (const [k, v] of Object.entries(props)) {
    if (k === 'className' || k === 'dataset') continue;
    if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k.startsWith('aria-')) {
      attrs.set(k, String(v));
    } else {
      node[k] = v;
    }
  }

  for (const child of children.flat()) {
    if (typeof child === 'string' || typeof child === 'number') {
      node.textContent += String(child);
    } else if (child && typeof child === 'object') {
      child.parentNode = node;
      node.children.push(child);
    }
  }
  return node;
}

test('Mobile landing chapter mapping covers all landing section anchors and clamps bounds', () => {
  assert.equal(MOBILE_LANDING_CHAPTERS.length, 5);
  assert.equal(MOBILE_DECK_BREAKPOINT_PX, 719);

  assert.equal(resolveMobileChapterIndex('#top'), 0);
  assert.equal(resolveMobileChapterIndex('overview'), 0);
  assert.equal(resolveMobileChapterIndex('#features'), 1);
  assert.equal(resolveMobileChapterIndex('#canvas-setup'), 2);
  assert.equal(resolveMobileChapterIndex('#how-it-works'), 2);
  assert.equal(resolveMobileChapterIndex('#get-app'), 3);
  assert.equal(resolveMobileChapterIndex('#updates'), 3);
  assert.equal(resolveMobileChapterIndex('#faq'), 4);
  assert.equal(resolveMobileChapterIndex('#unknown-section'), -1);

  assert.equal(clampChapterIndex(-4), 0);
  assert.equal(clampChapterIndex(99), 4);
  assert.equal(clampChapterIndex(NaN), 0);
});

test('Swipe gesture evaluator requires deliberate horizontal intent and ignores vertical scroll or jitter', () => {
  assert.equal(evaluateSwipeGesture(-70, 12), 'next');
  assert.equal(evaluateSwipeGesture(72, -10), 'prev');
  assert.equal(evaluateSwipeGesture(-30, 0), null, 'short horizontal jitter must be ignored');
  assert.equal(evaluateSwipeGesture(-60, 80), null, 'vertical scroll must not flip chapters');
  assert.equal(evaluateSwipeGesture(55, 50), null, 'diagonal scroll must not flip chapters');
});

test('evaluateWheelChapterStep scrolls freely inside chapters, flips at edges, and absorbs trackpad inertia tails', () => {
  // Mid-chapter scrolling stays untouched and resets accumulation
  const mid = evaluateWheelChapterStep({
    deltaY: 120,
    scrollY: 200,
    maxScrollY: 800,
    now: 1000,
    lastFlipAt: -Infinity,
    edgeAccum: 40
  });
  assert.equal(mid.action, null);
  assert.equal(mid.edgeAccum, 0);
  assert.equal(mid.absorbedTail, false);

  // At bottom edge: accumulates until threshold is crossed
  const edge1 = evaluateWheelChapterStep({
    deltaY: 50,
    scrollY: 800,
    maxScrollY: 800,
    now: 1100,
    lastFlipAt: -Infinity,
    edgeAccum: 0
  });
  assert.equal(edge1.action, null);
  assert.equal(edge1.edgeAccum, 50);

  const edge2 = evaluateWheelChapterStep({
    deltaY: DEFAULT_WHEEL_EDGE_THRESHOLD_PX - 40,
    scrollY: 800,
    maxScrollY: 800,
    now: 1130,
    lastFlipAt: -Infinity,
    edgeAccum: edge1.edgeAccum,
    lastWheelAt: 1100
  });
  assert.equal(edge2.action, 'next');
  assert.equal(edge2.inCooldown, true);
  assert.ok(edge2.tailLatch, 'flip sets inertia tail latch');

  // Immediate inertia tail ticks during & right after cooldown are absorbed (no double-skip)
  const tail1 = evaluateWheelChapterStep({
    deltaY: 32,
    scrollY: 0,
    maxScrollY: 0,
    now: 1200,
    lastFlipAt: 1130,
    tailLatch: edge2.tailLatch
  });
  assert.equal(tail1.action, null);
  assert.equal(tail1.absorbedTail, true);

  const tailAfterCooldown = evaluateWheelChapterStep({
    deltaY: 12,
    scrollY: 0,
    maxScrollY: 0,
    now: 1130 + DEFAULT_CHAPTER_COOLDOWN_MS + 40,
    lastFlipAt: 1130,
    tailLatch: { dir: 1, lastAt: 1130 + DEFAULT_CHAPTER_COOLDOWN_MS + 24, refAbs: 18 }
  });
  assert.equal(tailAfterCooldown.action, null);
  assert.equal(tailAfterCooldown.absorbedTail, true);

  // After a deliberate pause past cooldown, scrolling up at top edge flips to prev
  const backUp = evaluateWheelChapterStep({
    deltaY: -100,
    scrollY: 0,
    maxScrollY: 600,
    now: 3500,
    lastFlipAt: 1130,
    tailLatch: tailAfterCooldown.tailLatch
  });
  assert.equal(backUp.action, 'prev');

  // Predominantly horizontal wheel gestures do not trigger chapter switches
  const horiz = evaluateWheelChapterStep({
    deltaX: 140,
    deltaY: 20,
    scrollY: 0,
    maxScrollY: 0,
    now: 5000,
    lastFlipAt: -Infinity
  });
  assert.equal(horiz.action, null);
});

test('evaluateTouchChapterStep flips only on vertical edge swipes and enforces cooldown', () => {
  // Swiping up inside a tall chapter (startScrollY not at bottom) must scroll normally, not flip
  assert.equal(
    evaluateTouchChapterStep({
      dx: 4,
      dy: -65,
      startScrollY: 120,
      endScrollY: 420,
      maxScrollY: 600,
      now: 1000,
      lastFlipAt: -Infinity
    }),
    null
  );

  // Swiping up while already at bottom edge -> next chapter
  assert.equal(
    evaluateTouchChapterStep({
      dx: -6,
      dy: -54,
      startScrollY: 598,
      endScrollY: 600,
      maxScrollY: 600,
      now: 1000,
      lastFlipAt: -Infinity
    }),
    'next'
  );

  // Cooldown prevents immediate double-skip
  assert.equal(
    evaluateTouchChapterStep({
      dx: 0,
      dy: -60,
      startScrollY: 0,
      endScrollY: 0,
      maxScrollY: 0,
      now: 1250,
      lastFlipAt: 1000
    }),
    null
  );

  // Swiping down at top edge after cooldown -> previous chapter
  assert.equal(
    evaluateTouchChapterStep({
      dx: 5,
      dy: 52,
      startScrollY: 0,
      endScrollY: 0,
      maxScrollY: 400,
      now: 2000,
      lastFlipAt: 1000
    }),
    'prev'
  );

  // Small jitter or horizontal drag ignored
  assert.equal(
    evaluateTouchChapterStep({
      dx: 80,
      dy: -40,
      startScrollY: 0,
      endScrollY: 0,
      maxScrollY: 0,
      now: 3000,
      lastFlipAt: -Infinity
    }),
    null
  );
});

test('attachMobileLandingDeck powers both phone and desktop scroll-driven chapters, keyboard nav, reduced motion, and subpage disable', () => {
  const prevWindow = globalThis.window;
  let reducedMotion = false;
  let mobileMatches = true;
  let mqlChangeHandler = null;
  const windowListeners = new Map();

  globalThis.window = {
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      windowListeners.get(type)?.delete(fn);
    },
    dispatch: (type, event = {}) => {
      for (const fn of windowListeners.get(type) || []) fn(event);
    },
    matchMedia: (query) => {
      if (query.includes('prefers-reduced-motion')) {
        return { matches: reducedMotion };
      }
      return {
        get matches() { return mobileMatches; },
        addEventListener: (_evt, fn) => { mqlChangeHandler = fn; },
        removeEventListener: () => { mqlChangeHandler = null; }
      };
    }
  };

  try {
    const shellEl = createFakeElement('div', { className: 'landing-shell' });
    const mainEl = createFakeElement('main', { className: 'landing-inner' });
    const sections = MOBILE_LANDING_CHAPTERS.map((ch) => {
      const sec = createFakeElement('section', { className: 'sr-pending', dataset: { mobileChapter: ch.id } });
      mainEl.appendChild(sec);
      return sec;
    });

    let scrollTopCount = 0;
    const deck = attachMobileLandingDeck({
      shellEl,
      mainEl,
      elFn: createFakeElement,
      iconFn: (name) => createFakeElement('span', { dataset: { icon: name } }),
      onScrollTop: () => { scrollTopCount += 1; }
    });

    assert.equal(deck.isActive(), true);
    assert.equal(shellEl.classList.contains('is-landing-deck'), true);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), true);
    assert.equal(shellEl.dataset.activeChapter, 'overview');
    assert.equal(sections[0].getAttribute('data-mobile-chapter-active'), 'true');
    assert.equal(sections[1].getAttribute('data-mobile-chapter-active'), 'false');
    assert.equal(sections[0].classList.contains('sr-pending'), false, 'active chapter clears sr-pending');
    assert.equal(deck.scrollCueEl.hidden, false, 'scroll cue visible on chapter 1');

    // Clamp at start
    assert.equal(deck.goPrev(), false);
    assert.equal(deck.getActiveIndex(), 0);

    // Move forward -> next animation class + scroll reset + updated activeChapter
    assert.equal(deck.goNext(), true);
    assert.equal(deck.getActiveIndex(), 1);
    assert.equal(shellEl.dataset.activeChapter, 'features');
    assert.equal(sections[1].getAttribute('data-mobile-chapter-active'), 'true');
    assert.equal(sections[1].classList.contains('mobile-chapter-enter-next'), true);
    assert.equal(scrollTopCount, 1);

    // Jump by anchor hash to FAQ (index 4), scroll cue hides on last chapter
    assert.equal(deck.goToChapterByTarget('#faq'), true);
    assert.equal(deck.getActiveIndex(), 4);
    assert.equal(shellEl.dataset.activeChapter, 'faq');
    assert.equal(deck.scrollCueEl.hidden, true, 'scroll cue hides on last chapter');
    assert.equal(deck.goNext(), false);

    // Reduced motion switches immediately with zero animation class
    reducedMotion = true;
    assert.equal(deck.goPrev(), true);
    assert.equal(deck.getActiveIndex(), 3);
    assert.equal(sections[3].classList.contains('mobile-chapter-enter-prev'), false);
    assert.equal(sections[3].classList.contains('mobile-chapter-enter-next'), false);
    reducedMotion = false;

    // Subpage temporarily disables chapter deck
    deck.sync({ isSubpage: true });
    assert.equal(deck.isActive(), false);
    assert.equal(shellEl.classList.contains('is-landing-deck'), false);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), false);
    assert.equal(shellEl.dataset.activeChapter, undefined);
    assert.equal(deck.barEl.hidden, true);
    assert.equal(deck.scrollCueEl.hidden, true);

    // Returning to home re-enables deck
    deck.sync({ isSubpage: false });
    assert.equal(deck.isActive(), true);
    assert.equal(deck.barEl.hidden, false);

    // Resizing to desktop keeps unified landing deck active while clearing .is-mobile-deck
    mobileMatches = false;
    globalThis.window.innerWidth = 1280;
    mqlChangeHandler?.();
    assert.equal(deck.isActive(), true, 'deck stays active on desktop home');
    assert.equal(shellEl.classList.contains('is-landing-deck'), true);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), false);
    assert.equal(sections[3].getAttribute('data-mobile-chapter-active'), 'true');

    // Desktop keyboard navigation works and ignores editable inputs
    let prevented = false;
    globalThis.window.dispatch('keydown', {
      key: 'ArrowLeft',
      target: shellEl,
      preventDefault: () => { prevented = true; }
    });
    assert.equal(prevented, true);
    assert.equal(deck.getActiveIndex(), 2);

    const fakeInput = createFakeElement('input');
    globalThis.window.dispatch('keydown', {
      key: 'ArrowRight',
      target: fakeInput,
      preventDefault: () => {}
    });
    assert.equal(deck.getActiveIndex(), 2, 'keydown inside input must not switch chapters');

    deck.destroy();
    assert.equal(deck.isActive(), false);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Landing CSS defines unified phone/desktop scroll-driven chapter transitions, compact phone footer, and caches module in sw.js', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'web/sw.js'), 'utf8');

  assert.match(css, /\.landing-shell\.is-landing-deck/);
  assert.match(css, /@media \(min-width: 720px\)/);
  assert.match(css, /@media \(max-width: 719px\)/);
  assert.match(css, /@keyframes mobileChapterEnterNext/);
  assert.match(css, /@keyframes mobileChapterEnterPrev/);
  assert.match(css, /@keyframes desktopChapterEnterNext/);
  assert.match(css, /@keyframes desktopChapterEnterPrev/);
  assert.match(css, /\.chapter-scroll-cue/);
  assert.match(css, /\.site-footer-mobile-build/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(sw, /\.\/js\/mobile-landing-deck\.js\?v=1/);
});
