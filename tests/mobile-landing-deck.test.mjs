import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MOBILE_DECK_BREAKPOINT_PX,
  MOBILE_LANDING_CHAPTERS,
  clampChapterIndex,
  resolveMobileChapterIndex,
  evaluateSwipeGesture,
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
      if (child && typeof child === 'object') node.children.push(child);
      return child;
    },
    querySelectorAll: (selector) => {
      const results = [];
      const walk = (cur) => {
        for (const ch of cur.children || []) {
          if (selector === '[data-mobile-chapter]' && ch.dataset?.mobileChapter) {
            results.push(ch);
          } else if (selector === '.sr-pending' && ch.classList?.contains('sr-pending')) {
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

test('attachMobileLandingDeck switches chapters, animates directionally, respects reduced motion, and disables on desktop/subpage', () => {
  const prevWindow = globalThis.window;
  let reducedMotion = false;
  let mobileMatches = true;
  let mqlChangeHandler = null;

  globalThis.window = {
    innerWidth: 390,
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
    assert.equal(shellEl.classList.contains('is-mobile-deck'), true);
    assert.equal(sections[0].getAttribute('data-mobile-chapter-active'), 'true');
    assert.equal(sections[1].getAttribute('data-mobile-chapter-active'), 'false');
    assert.equal(sections[0].classList.contains('sr-pending'), false, 'active chapter clears sr-pending');

    // Clamp at start
    assert.equal(deck.goPrev(), false);
    assert.equal(deck.getActiveIndex(), 0);

    // Move forward -> next animation class + scroll reset
    assert.equal(deck.goNext(), true);
    assert.equal(deck.getActiveIndex(), 1);
    assert.equal(sections[1].getAttribute('data-mobile-chapter-active'), 'true');
    assert.equal(sections[1].classList.contains('mobile-chapter-enter-next'), true);
    assert.equal(scrollTopCount, 1);

    // Jump by anchor hash to FAQ (index 4) and verify upper clamp
    assert.equal(deck.goToChapterByTarget('#faq'), true);
    assert.equal(deck.getActiveIndex(), 4);
    assert.equal(deck.goNext(), false);

    // Reduced motion switches immediately with zero animation class
    reducedMotion = true;
    assert.equal(deck.goPrev(), true);
    assert.equal(deck.getActiveIndex(), 3);
    assert.equal(sections[3].classList.contains('mobile-chapter-enter-prev'), false);
    assert.equal(sections[3].classList.contains('mobile-chapter-enter-next'), false);

    // Subpage temporarily disables chapter deck
    deck.sync({ isSubpage: true });
    assert.equal(deck.isActive(), false);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), false);
    assert.equal(deck.barEl.hidden, true);

    // Returning to home re-enables deck on mobile
    deck.sync({ isSubpage: false });
    assert.equal(deck.isActive(), true);
    assert.equal(deck.barEl.hidden, false);

    // Resizing to desktop disables deck and removes data-mobile-chapter-active
    mobileMatches = false;
    globalThis.window.innerWidth = 1280;
    mqlChangeHandler?.();
    assert.equal(deck.isActive(), false);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), false);
    assert.equal(sections[3].getAttribute('data-mobile-chapter-active'), null);

    deck.destroy();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Landing CSS scopes chapter deck and compact footer strictly to <= 719px and caches module in sw.js', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'web/sw.js'), 'utf8');

  assert.match(css, /@media \(max-width: 719px\)/);
  assert.match(css, /@keyframes mobileChapterEnterNext/);
  assert.match(css, /@keyframes mobileChapterEnterPrev/);
  assert.match(css, /\.site-footer-mobile-build/);
  assert.match(sw, /\.\/js\/mobile-landing-deck\.js\?v=1/);
});
