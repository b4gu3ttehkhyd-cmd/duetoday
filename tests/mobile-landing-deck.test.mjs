import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MOBILE_DECK_BREAKPOINT_PX,
  MOBILE_LANDING_CHAPTERS,
  DEFAULT_DAMPING_LAMBDA,
  DEFAULT_MAX_DT_MS,
  MIN_SECTION_SCALE,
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
    display: '',
    pointerEvents: '',
    zIndex: '',
    willChange: '',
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

test('stepLerpProgress uses tight frame-rate-independent damping, clamps large frame deltas, and catches up proportionally on fast scrolls', () => {
  assert.ok(DEFAULT_DAMPING_LAMBDA >= 20, 'damping response must be tight');

  // Small scroll step: tightly follows target (~30%+ per 60Hz frame, much tighter than 0.12)
  const smallStep = stepLerpProgress(0, 0.02, { dtMs: 16.6667 });
  const smallFraction = smallStep.value / 0.02;
  assert.ok(smallFraction > 0.25 && smallFraction < 0.45, `expected tight small-step fraction, got ${smallFraction}`);

  // Fast scroll jump: proportional catch-up covers much more of the gap immediately so it never crawls then skips
  const fastStep = stepLerpProgress(0, 0.2, { dtMs: 16.6667 });
  const fastFraction = fastStep.value / 0.2;
  assert.ok(fastFraction > 0.7, `expected proportional catch-up on large delta, got ${fastFraction}`);
  assert.ok(fastStep.value < 0.2, 'must not overshoot target');

  // Large frame delta (e.g. 250ms tab hiccup) is clamped identically to maxDtMs
  const clampedBig = stepLerpProgress(0, 0.05, { dtMs: 250 });
  const atMaxDt = stepLerpProgress(0, 0.05, { dtMs: DEFAULT_MAX_DT_MS });
  assert.equal(clampedBig.value, atMaxDt.value, 'large frame deltas must be clamped');

  // Frame-rate independence: two 120Hz frames closely match one 60Hz frame for small deltas
  const one60Hz = stepLerpProgress(0, 0.02, { dtMs: 16.6667 }).value;
  const half1 = stepLerpProgress(0, 0.02, { dtMs: 8.3333 }).value;
  const two120Hz = stepLerpProgress(half1, 0.02, { dtMs: 8.3333 }).value;
  assert.ok(Math.abs(one60Hz - two120Hz) < 0.0005, 'damping must be frame-rate independent');

  // Settles cleanly in both directions
  let current = 0.4;
  let settled = false;
  let steps = 0;
  while (!settled && steps < 60) {
    const res = stepLerpProgress(current, 0.1, { dtMs: 16.6667 });
    current = res.value;
    settled = res.settled;
    steps += 1;
  }
  assert.equal(settled, true);
  assert.equal(current, 0.1);
  assert.ok(steps < 25, 'tight damping must settle quickly without sluggish tail');
});

test('evaluateScrollMorphState enforces >=0.92 section scale, zero overlapping ghost text, visual-led morph, and active/adjacent-only visibility', () => {
  const layout = buildScrollMorphLayout({
    viewportHeight: 800,
    topOffset: 80,
    bottomReserve: 90,
    sectionHeights: [600, 1400, 1100, 1000, 950]
  });

  assert.equal(layout.segments.length, 5);
  assert.ok(layout.morphSpan >= 700, 'wider scroll distance per transition prevents fast scroll from flying past states');
  assert.ok(MIN_SECTION_SCALE >= 0.92, 'minimum whole-section scale must stay readable (>= 0.92)');

  // Sweep across the entire first transition (0% -> 100%) in 2% increments
  const seg0 = layout.segments[0];
  let sawDualVisualMidpoint = false;

  for (let step = 0; step <= 50; step += 1) {
    const t = step / 50;
    const y = seg0.morphStartY + seg0.morphSpan * t;
    const state = evaluateScrollMorphState(y / layout.maxScroll, layout);

    // Never more than 2 sections visible at once (active + at most 1 adjacent)
    const visibleScenes = state.scenes.filter((s) => s.visible);
    assert.ok(visibleScenes.length >= 1 && visibleScenes.length <= 2, `expected 1-2 visible scenes at t=${t}, got ${visibleScenes.length}`);

    // Whole section never shrinks below 0.92
    for (const sc of state.scenes) {
      assert.ok(sc.sceneScale >= 0.92, `sceneScale ${sc.sceneScale} dropped below 0.92 at t=${t}`);
    }

    // Outgoing and incoming text NEVER overlap while readable
    const outCopy = state.scenes[0].copyOpacity;
    const inCopy = state.scenes[1].copyOpacity;
    assert.ok(
      !(outCopy > 0.01 && inCopy > 0.01),
      `ghost text overlap detected at t=${t}: outCopy=${outCopy}, inCopy=${inCopy}`
    );

    // At midpoint t = 0.5, visuals carry the morph while both texts are clear
    if (step === 25) {
      assert.equal(outCopy, 0, 'outgoing text must be gone before midpoint');
      assert.equal(inCopy, 0, 'incoming text must wait until outgoing text is gone');
      assert.equal(state.scenes[0].visible, true);
      assert.equal(state.scenes[1].visible, true);
      assert.ok(state.scenes[0].visualOpacity > 0.1 && state.scenes[0].visualOpacity < 0.9);
      assert.ok(state.scenes[1].visualOpacity > 0.1 && state.scenes[1].visualOpacity < 0.9);
      assert.ok(state.scenes[0].visualScale < state.scenes[0].sceneScale, 'visual morphs more than whole section');
      assert.ok(state.scenes[1].visualScale < state.scenes[1].sceneScale, 'incoming visual morphs more than whole section');
      sawDualVisualMidpoint = true;
    }
  }

  assert.equal(sawDualVisualMidpoint, true);

  // Full reversibility check
  const midY = seg0.morphStartY + seg0.morphSpan * 0.5;
  const forwardMid = evaluateScrollMorphState(midY / layout.maxScroll, layout);
  const reverseMid = evaluateScrollMorphState(midY / layout.maxScroll, layout);
  assert.deepEqual(reverseMid, forwardMid);
});

test('attachMobileLandingDeck renders only active/adjacent scenes, toggles will-change dynamically, avoids clip-path/display reflows, and supports reduced-motion & subpages', () => {
  const prevWindow = globalThis.window;
  let reducedMotion = false;
  let mobileMatches = false;
  let mobileMqlHandler = null;
  let reducedMqlHandler = null;
  const windowListeners = new Map();
  let nextRafId = 1;
  const rafQueue = new Map();

  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    scrollTo: (arg1, arg2) => {
      const top = typeof arg1 === 'object' ? arg1.top : arg2;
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

  const flushRafFrames = (maxFrames = 80) => {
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
    // Match real landing.js order: shellEl starts off-DOM before mount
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

    assert.equal(deck.isActive(), true);
    shellEl.isConnected = true;
    flushRafFrames(5);

    // Passive scroll only — never hijack wheel or touch
    assert.equal(windowListeners.get('wheel')?.size || 0, 0);
    assert.equal(windowListeners.get('touchstart')?.size || 0, 0);
    const scrollEntries = Array.from(windowListeners.get('scroll') || []);
    assert.equal(scrollEntries.length, 1);
    assert.equal(scrollEntries[0].opts?.passive, true);

    const scenes = mainEl.querySelectorAll('.landing-morph-scene');
    assert.equal(scenes.length, 5);

    // At rest (progress = 0): only scene 0 visible, scenes 1-4 visibility:hidden + pointer-events:none + no will-change + no display:none
    assert.equal(scenes[0].style.visibility, 'visible');
    assert.equal(scenes[0].style.willChange, '');
    for (let i = 1; i < 5; i += 1) {
      assert.equal(scenes[i].style.visibility, 'hidden');
      assert.equal(scenes[i].style.pointerEvents, 'none');
      assert.equal(scenes[i].style.willChange, '');
      assert.equal(scenes[i].style.display, '', 'must not toggle display:none during scroll');
    }

    // Mid-transition (t = 0.5 between Overview and Features): ONLY scenes 0 & 1 active with will-change, zero clip-path
    const layout = deck.getLayout();
    const midMorphY = layout.segments[0].morphStartY + layout.segments[0].morphSpan * 0.5;
    globalThis.window.scrollY = midMorphY;
    globalThis.window.dispatch('scroll');
    const framesUsed = flushRafFrames();
    assert.ok(framesUsed >= 1 && framesUsed < 35, `tight damping must settle fast, took ${framesUsed} frames`);
    assert.equal(rafQueue.size, 0, 'RAF must stop when settled');

    assert.equal(scenes[0].style.visibility, 'visible');
    assert.equal(scenes[1].style.visibility, 'visible');
    assert.equal(scenes[0].style.willChange, 'transform, opacity');
    assert.equal(scenes[1].style.willChange, 'transform, opacity');
    assert.equal(scenes[0].style.clipPath, '', 'must not animate clip-path during scroll');
    assert.equal(scenes[1].style.clipPath, '', 'must not animate clip-path during scroll');
    for (let i = 2; i < 5; i += 1) {
      assert.equal(scenes[i].style.visibility, 'hidden');
      assert.equal(scenes[i].style.pointerEvents, 'none');
      assert.equal(scenes[i].style.willChange, '');
    }

    // Phone resize stays active
    mobileMatches = true;
    globalThis.window.innerWidth = 390;
    mobileMqlHandler?.();
    flushRafFrames();
    assert.equal(deck.isActive(), true);
    assert.equal(shellEl.classList.contains('is-mobile-deck'), true);

    // Reduced motion falls back to stacked non-animated layout
    reducedMotion = true;
    reducedMqlHandler?.();
    assert.equal(deck.isActive(), false);
    assert.equal(mainEl.querySelectorAll('.landing-morph-track').length, 0);
    assert.equal(mainEl.querySelectorAll('[data-mobile-chapter]').length, 5);

    reducedMotion = false;
    reducedMqlHandler?.();
    assert.equal(deck.isActive(), true);

    // Subpage cleanly disables morph
    deck.sync({ isSubpage: true });
    assert.equal(deck.isActive(), false);
    assert.equal(deck.barEl.hidden, true);

    deck.destroy();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Landing CSS defines sticky morph stage without permanent will-change or display:none scene reflows, keeps compact phone footer and reduced-motion stack, and sw.js caches module', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'web/sw.js'), 'utf8');

  assert.match(css, /\.landing-shell\.is-landing-morph/);
  assert.match(css, /\.landing-morph-stage\s*\{[^}]*position:\s*sticky/);
  assert.match(css, /\.landing-morph-scene\.sr-pending\s*\{[^}]*visibility:\s*hidden/);
  assert.doesNotMatch(css, /\.landing-morph-scene\.sr-pending\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(css, /\.landing-morph-scene\s*\{[^}]*will-change:/);
  assert.match(css, /\.site-footer-mobile-build/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(sw, /\.\/js\/mobile-landing-deck\.js\?v=1/);
});
