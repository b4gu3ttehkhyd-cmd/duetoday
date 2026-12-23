import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MOBILE_DECK_BREAKPOINT_PX,
  MOBILE_LANDING_CHAPTERS,
  DEFAULT_LERP_FACTOR,
  clampChapterIndex,
  resolveMobileChapterIndex,
  stepLerpProgress,
  buildScrollMorphLayout,
  evaluateScrollMorphState,
  attachMobileLandingDeck
} from '../web/js/mobile-landing-deck.js';

function createFakeElement(tag, props = {}, ...children) {
  const attrs = new Map();
  const classes = new Set((props.className || '').split(/\s+/).filter(Boolean));
  const listeners = new Map();
  const cssVars = new Map();
  const style = {
    transform: '',
    opacity: '',
    clipPath: '',
    visibility: '',
    pointerEvents: '',
    zIndex: '',
    height: '',
    setProperty: (k, v) => cssVars.set(k, String(v)),
    getPropertyValue: (k) => cssVars.get(k) || ''
  };
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    dataset: { ...(props.dataset || {}) },
    hidden: false,
    disabled: false,
    isConnected: true,
    parentNode: null,
    textContent: '',
    children: [],
    style,
    offsetWidth: 1080,
    offsetHeight: 720,
    scrollHeight: 720,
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
    addEventListener: (type, fn, opts) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add({ fn, opts });
    },
    removeEventListener: (type, fn) => {
      const set = listeners.get(type);
      if (!set) return;
      for (const entry of set) {
        if (entry.fn === fn) set.delete(entry);
      }
    },
    dispatch: (type, event = {}) => {
      for (const entry of listeners.get(type) || []) entry.fn(event);
    },
    appendChild: (child) => {
      if (child && typeof child === 'object') {
        if (child.parentNode && Array.isArray(child.parentNode.children)) {
          const oldIdx = child.parentNode.children.indexOf(child);
          if (oldIdx >= 0) child.parentNode.children.splice(oldIdx, 1);
        }
        child.parentNode = node;
        node.children.push(child);
      }
      return child;
    },
    insertBefore: (child, ref) => {
      if (!child || typeof child !== 'object') return child;
      if (child.parentNode && Array.isArray(child.parentNode.children)) {
        const oldIdx = child.parentNode.children.indexOf(child);
        if (oldIdx >= 0) child.parentNode.children.splice(oldIdx, 1);
      }
      child.parentNode = node;
      const idx = ref ? node.children.indexOf(ref) : -1;
      if (idx >= 0) node.children.splice(idx, 0, child);
      else node.children.push(child);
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
      const selectors = String(selector)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const matchesOne = (el, sel) => {
        if (sel === '[data-mobile-chapter]') return Boolean(el.dataset?.mobileChapter);
        if (sel.startsWith('.')) return el.classList?.contains(sel.slice(1));
        return false;
      };
      const walk = (cur) => {
        for (const ch of cur.children || []) {
          if (selectors.some((sel) => matchesOne(ch, sel))) {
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
      node.appendChild(child);
    }
  }
  return node;
}

test('Landing chapter mapping covers all landing section anchors and clamps bounds', () => {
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

test('stepLerpProgress smooths scroll progress toward target in both directions and settles cleanly', () => {
  assert.equal(DEFAULT_LERP_FACTOR, 0.12);

  let current = 0;
  let settled = false;
  let steps = 0;
  while (!settled && steps < 200) {
    const res = stepLerpProgress(current, 0.5, { dtMs: 16.6667 });
    assert.ok(res.value > current, 'progress must advance smoothly toward target');
    assert.ok(res.value <= 0.5, 'progress must never overshoot target');
    current = res.value;
    settled = res.settled;
    steps += 1;
  }
  assert.equal(settled, true, 'lerp loop must stop once settled');
  assert.equal(current, 0.5);

  // Reversing back toward 0 works smoothly too
  const backStep = stepLerpProgress(0.5, 0.1, { dtMs: 16.6667 });
  assert.ok(backStep.value < 0.5 && backStep.value > 0.1);
  assert.equal(backStep.settled, false);
});

test('evaluateScrollMorphState interpolates visuals and staggered text continuously and reversibly with zero hard cuts', () => {
  const layout = buildScrollMorphLayout({
    viewportHeight: 800,
    topOffset: 80,
    bottomReserve: 90,
    sectionHeights: [600, 1400, 1100, 1000, 950],
    morphSpanPx: 600
  });

  assert.equal(layout.segments.length, 5);
  assert.ok(layout.trackHeight > layout.maxScroll);
  assert.equal(layout.segments[0].panSpan, 0, 'short hero fits in viewport with zero pan');
  assert.ok(layout.segments[1].panSpan > 500, 'tall Features chapter gets full internal pan span');

  // At scroll 0: Chapter 0 fully visible and interactive, Chapter 1 hidden
  const start = evaluateScrollMorphState(0, layout);
  assert.equal(start.activeIndex, 0);
  assert.equal(start.morphPair, null);
  assert.equal(start.scenes[0].visible, true);
  assert.equal(start.scenes[0].opacity, 1);
  assert.equal(start.scenes[0].visualScale, 1);
  assert.equal(start.scenes[1].visible, false);

  // Halfway through morph between Chapter 0 and Chapter 1 (t = 0.5)
  const midMorphY = layout.segments[0].morphStartY + layout.segments[0].morphSpan * 0.5;
  const midProgress = midMorphY / layout.maxScroll;
  const mid = evaluateScrollMorphState(midProgress, layout);

  assert.ok(mid.morphPair, 'halfway point must be inside an active morph pair');
  assert.equal(mid.morphPair.from, 0);
  assert.equal(mid.morphPair.to, 1);
  assert.equal(mid.scenes[0].visible, true, 'outgoing scene stays visible at halfway state');
  assert.equal(mid.scenes[1].visible, true, 'incoming scene is simultaneously visible at halfway state');
  assert.ok(mid.scenes[0].visualOpacity > 0.1 && mid.scenes[0].visualOpacity < 0.9);
  assert.ok(mid.scenes[1].visualOpacity > 0.1 && mid.scenes[1].visualOpacity < 0.9);
  assert.ok(mid.scenes[0].visualScale < 1, 'outgoing visual scales down during morph');
  assert.ok(mid.scenes[1].visualScale < 1 && mid.scenes[1].visualScale > 0.88, 'incoming visual scales up during morph');
  assert.ok(mid.scenes[0].visualClipBottom > 20 && mid.scenes[0].visualClipBottom < 80, 'outgoing visual clips smoothly');
  assert.ok(mid.scenes[1].visualClipTop > 20 && mid.scenes[1].visualClipTop < 80, 'incoming visual unclips smoothly');
  assert.ok(mid.scenes[0].copyOpacity < mid.scenes[0].visualOpacity, 'outgoing copy leads visual slightly');
  assert.ok(mid.scenes[1].copyOpacity < mid.scenes[1].visualOpacity, 'incoming copy trails visual slightly');

  // Scrolling inside tall Chapter 1 pans smoothly from 0 to panSpan
  const midPanY = layout.segments[1].panStartY + layout.segments[1].panSpan * 0.5;
  const midPan = evaluateScrollMorphState(midPanY / layout.maxScroll, layout);
  assert.equal(midPan.activeIndex, 1);
  assert.equal(midPan.morphPair, null);
  assert.ok(Math.abs(midPan.scenes[1].panY - layout.segments[1].panSpan * 0.5) < 1);

  // Scrolling back to exact halfway state reproduces identical values (100% reversible)
  const reversedMid = evaluateScrollMorphState(midProgress, layout);
  assert.deepEqual(reversedMid, mid);

  // At scroll 100%: Chapter 4 (FAQ + Footer) rests at its bottom pan
  const end = evaluateScrollMorphState(1, layout);
  assert.equal(end.activeIndex, 4);
  assert.equal(end.scenes[4].visible, true);
  assert.equal(end.scenes[4].opacity, 1);
  assert.equal(end.scenes[4].panY, layout.segments[4].panSpan);
});

test('attachMobileLandingDeck uses passive scroll + RAF lerp (never wheel/touch preventDefault), supports desktop & phone, subpages, and reduced-motion stacked layout', () => {
  const prevWindow = globalThis.window;
  let reducedMotion = false;
  let mobileMatches = false;
  let mobileMqlHandler = null;
  let reducedMqlHandler = null;
  const windowListeners = new Map();
  let nextRafId = 1;
  const rafQueue = new Map();
  const scrollToCalls = [];

  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    scrollTo: (arg1, arg2) => {
      const top = typeof arg1 === 'object' ? arg1.top : arg2;
      scrollToCalls.push(top);
      globalThis.window.scrollY = top;
    },
    requestAnimationFrame: (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id) => {
      rafQueue.delete(id);
    },
    addEventListener: (type, fn, opts) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add({ fn, opts });
    },
    removeEventListener: (type, fn) => {
      const set = windowListeners.get(type);
      if (!set) return;
      for (const entry of set) {
        if (entry.fn === fn) set.delete(entry);
      }
    },
    dispatch: (type, event = {}) => {
      for (const entry of windowListeners.get(type) || []) entry.fn(event);
    },
    matchMedia: (query) => {
      if (query.includes('prefers-reduced-motion')) {
        return {
          get matches() { return reducedMotion; },
          addEventListener: (_evt, fn) => { reducedMqlHandler = fn; },
          removeEventListener: () => { reducedMqlHandler = null; }
        };
      }
      return {
        get matches() { return mobileMatches; },
        addEventListener: (_evt, fn) => { mobileMqlHandler = fn; },
        removeEventListener: () => { mobileMqlHandler = null; }
      };
    }
  };

  const flushRafFrames = (maxFrames = 180) => {
    let ran = 0;
    let t = 16.6667;
    while (rafQueue.size > 0 && ran < maxFrames) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) {
        cb(t);
      }
      t += 16.6667;
      ran += 1;
    }
    return ran;
  };

  try {
    // Match real landing.js order: shellEl starts off-DOM (isConnected: false) before mount
    const shellEl = createFakeElement('div', { className: 'landing-shell', isConnected: false });
    const mainEl = createFakeElement('main', { className: 'landing-inner' });
    MOBILE_LANDING_CHAPTERS.forEach((ch) => {
      const copyEl = createFakeElement('div', { className: ch.id === 'overview' ? 'hero-copy' : 'section-intro' });
      const visualEl = createFakeElement('div', { className: ch.id === 'overview' ? 'hero-preview-window' : 'feature-grid' });
      const sec = createFakeElement(
        'section',
        { className: 'sr-pending', dataset: { mobileChapter: ch.id } },
        copyEl,
        visualEl
      );
      mainEl.appendChild(sec);
    });

    const deck = attachMobileLandingDeck({
      shellEl,
      mainEl,
      elFn: createFakeElement
    });

    assert.equal(deck.isActive(), true, 'must initialize cleanly while shellEl is off-DOM');
    assert.equal(shellEl.classList.contains('is-landing-deck'), true);
    assert.equal(shellEl.classList.contains('is-landing-morph'), true);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), false);

    // Simulate landing.js appending shellEl into #app-root, then first RAF measuring real heights
    shellEl.isConnected = true;
    flushRafFrames(5);
    assert.equal(deck.isActive(), true);

    // Must never attach wheel or touch chapter-flip listeners
    assert.equal(windowListeners.get('wheel')?.size || 0, 0, 'must not intercept wheel scrolling');
    assert.equal(windowListeners.get('touchstart')?.size || 0, 0, 'must not intercept touch scrolling');
    const scrollEntries = Array.from(windowListeners.get('scroll') || []);
    assert.equal(scrollEntries.length, 1);
    assert.equal(scrollEntries[0].opts?.passive, true, 'scroll listener must be passive');

    // Continuous scroll midway between Overview & Features smoothly lerps and stops RAF when settled
    const layout = deck.getLayout();
    assert.ok(layout && layout.maxScroll > 0);
    const midMorphY = layout.segments[0].morphStartY + layout.segments[0].morphSpan * 0.5;
    globalThis.window.scrollY = midMorphY;
    globalThis.window.dispatch('scroll');
    assert.ok(rafQueue.size > 0, 'scroll schedules RAF lerp');

    const framesUsed = flushRafFrames();
    assert.ok(framesUsed > 1 && framesUsed < 180, 'lerp runs smoothly and stops when settled');
    assert.equal(rafQueue.size, 0, 'RAF loop must stop once settled');
    assert.ok(Math.abs(deck.getProgress() - midMorphY / layout.maxScroll) < 0.001);

    // Verify intermediate morph styles are applied to both outgoing and incoming scenes
    const scenes = mainEl.querySelectorAll('.landing-morph-scene');
    assert.equal(scenes.length, 5);
    assert.equal(scenes[0].getAttribute('data-morph-visible'), 'true');
    assert.equal(scenes[1].getAttribute('data-morph-visible'), 'true');
    assert.ok(Number(scenes[0].style.opacity) > 0 && Number(scenes[0].style.opacity) < 1);
    assert.ok(Number(scenes[1].style.opacity) > 0 && Number(scenes[1].style.opacity) < 1);

    // Phone resize keeps continuous morph active and sets .is-mobile-deck
    mobileMatches = true;
    globalThis.window.innerWidth = 390;
    mobileMqlHandler?.();
    flushRafFrames();
    assert.equal(deck.isActive(), true);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), true);

    // Indicator jump scrolls smoothly along continuous track
    assert.equal(deck.goToChapterByTarget('#faq'), true);
    assert.ok(scrollToCalls.length >= 1);

    // Reduced motion unwraps cleanly into a simple non-animated stacked layout
    reducedMotion = true;
    reducedMqlHandler?.();
    assert.equal(deck.isActive(), false);
    assert.equal(shellEl.classList.contains('is-landing-morph'), false);
    assert.equal(deck.barEl.hidden, true);
    assert.equal(mainEl.querySelectorAll('.landing-morph-track').length, 0);
    assert.equal(mainEl.querySelectorAll('[data-mobile-chapter]').length, 5);

    // Turning reduced motion off restores morph track
    reducedMotion = false;
    reducedMqlHandler?.();
    assert.equal(deck.isActive(), true);
    assert.equal(mainEl.querySelectorAll('.landing-morph-track').length, 1);

    // Subpage disables morph cleanly
    deck.sync({ isSubpage: true });
    assert.equal(deck.isActive(), false);
    assert.equal(shellEl.classList.contains('is-landing-morph'), false);
    assert.equal(deck.barEl.hidden, true);

    deck.destroy();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Landing CSS defines sticky continuous scroll-morph stage, compact phone footer, reduced-motion stack, and sw.js caches module', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'web/sw.js'), 'utf8');

  assert.match(css, /\.landing-shell\.is-landing-morph/);
  assert.match(css, /\.landing-morph-track/);
  assert.match(css, /\.landing-morph-stage[\s\S]*?position:\s*sticky/);
  assert.match(css, /\.landing-morph-scene/);
  assert.match(css, /\.morph-progress-fill/);
  assert.match(css, /@media \(min-width: 720px\)/);
  assert.match(css, /@media \(max-width: 719px\)/);
  assert.match(css, /\.site-footer-mobile-build/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(sw, /\.\/js\/mobile-landing-deck\.js\?v=1/);
});
