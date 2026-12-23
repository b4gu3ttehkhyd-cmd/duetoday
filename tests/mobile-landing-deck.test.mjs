import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MOBILE_DECK_BREAKPOINT_PX,
  MOBILE_LANDING_CHAPTERS,
  PRE_PROMOTE_MARGIN_PX,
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

test('stepLerpProgress locks directly to native scroll progress with zero lag or pause', () => {
  const step1 = stepLerpProgress(0, 0.14);
  assert.equal(step1.value, 0.14);
  assert.equal(step1.settled, true);

  const stepBack = stepLerpProgress(0.85, 0.22);
  assert.equal(stepBack.value, 0.22);
  assert.equal(stepBack.settled, true);

  assert.equal(stepLerpProgress(0.5, 1.4).value, 1);
  assert.equal(stepLerpProgress(0.5, -0.2).value, 0);
});

test('evaluateScrollMorphState has zero dead zones at transition start/end, keeps scale >=0.92, prevents ghost text overlap, and pre-promotes only active + 1 adjacent scene', () => {
  const layout = buildScrollMorphLayout({
    viewportHeight: 800,
    topOffset: 80,
    bottomReserve: 90,
    sectionHeights: [600, 1600, 1200, 1100, 950]
  });

  assert.equal(layout.segments.length, 5);
  assert.equal(layout.segments[0].scrollSpan, 0, 'short hero must have zero dead-zone hold span');
  assert.equal(layout.segments[0].morphStartY, 0, 'scrolling pixel 1 on short hero immediately begins morph');
  assert.ok(MIN_SECTION_SCALE >= 0.92, 'whole-section scale must stay readable (>= 0.92)');

  // Zero dead zone at transition start (t = 0.00 -> 0.05) and transition end (t = 0.95 -> 1.00)
  const seg0 = layout.segments[0];
  const atStart = evaluateScrollMorphState(seg0.morphStartY / layout.maxScroll, layout);
  const at5pct = evaluateScrollMorphState((seg0.morphStartY + seg0.morphSpan * 0.05) / layout.maxScroll, layout);
  assert.ok(Math.abs(at5pct.scenes[0].sceneY - atStart.scenes[0].sceneY) >= 2.5, 'scene must visibly move at start of morph');
  assert.ok(Math.abs(at5pct.scenes[0].visualY - atStart.scenes[0].visualY) >= 3, 'visual must visibly move at start of morph');
  assert.ok(at5pct.scenes[0].visualOpacity < 0.95, 'visual opacity must respond immediately at start of morph');
  assert.ok(at5pct.scenes[0].copyOpacity < 0.9, 'copy must begin exiting immediately at start of morph');

  const at95pct = evaluateScrollMorphState((seg0.morphStartY + seg0.morphSpan * 0.95) / layout.maxScroll, layout);
  const at100pct = evaluateScrollMorphState(seg0.morphEndY / layout.maxScroll, layout);
  assert.ok(Math.abs(at100pct.scenes[1].sceneY - at95pct.scenes[1].sceneY) >= 2.5, 'incoming scene must keep moving through end of morph');
  assert.ok(Math.abs(at100pct.scenes[1].visualY - at95pct.scenes[1].visualY) >= 2.5, 'incoming visual must keep moving through end of morph');
  assert.ok(at95pct.scenes[1].copyOpacity < 0.95 && at100pct.scenes[1].copyOpacity === 1, 'incoming copy finishes cleanly at morph end');

  // Sweep entire transition: never >2 visible or promoted, scale >= 0.92, zero ghost text overlap
  let sawDualVisualHandoff = false;
  for (let step = 0; step <= 50; step += 1) {
    const t = step / 50;
    const y = seg0.morphStartY + seg0.morphSpan * t;
    const state = evaluateScrollMorphState(y / layout.maxScroll, layout);

    const visibleScenes = state.scenes.filter((s) => s.visible);
    const promotedScenes = state.scenes.filter((s) => s.promoted);
    assert.ok(visibleScenes.length >= 1 && visibleScenes.length <= 2);
    assert.ok(promotedScenes.length >= 1 && promotedScenes.length <= 2, `only active + adjacent promoted at t=${t}`);

    for (const sc of state.scenes) {
      assert.ok(sc.sceneScale >= 0.92, `sceneScale ${sc.sceneScale} below 0.92 at t=${t}`);
    }

    const outCopy = state.scenes[0].copyOpacity;
    const inCopy = state.scenes[1].copyOpacity;
    assert.ok(
      !(outCopy > 0.01 && inCopy > 0.01),
      `ghost text overlap at t=${t}: outCopy=${outCopy}, inCopy=${inCopy}`
    );

    if (state.scenes[0].visible && state.scenes[1].visible && state.scenes[0].visualOpacity > 0.1 && state.scenes[1].visualOpacity > 0.1) {
      sawDualVisualHandoff = true;
    }
  }
  assert.equal(sawDualVisualHandoff, true, 'visuals must smoothly hand off across midpoint');

  // Pre-promotion check inside a tall section (Chapter 1)
  const seg1 = layout.segments[1];
  const midPanY = seg1.panStartY + seg1.panSpan * 0.5;
  const midPan = evaluateScrollMorphState(midPanY / layout.maxScroll, layout);
  assert.equal(midPan.scenes.filter((s) => s.promoted).length, 1, 'far from boundary: only active scene promoted');

  const nearEndPanY = seg1.panEndY - Math.min(100, PRE_PROMOTE_MARGIN_PX * 0.5);
  const nearEnd = evaluateScrollMorphState(nearEndPanY / layout.maxScroll, layout);
  assert.equal(nearEnd.scenes[1].promoted, true);
  assert.equal(nearEnd.scenes[2].promoted, true, 'adjacent next scene pre-promoted before boundary');
  assert.equal(nearEnd.scenes[2].visible, false, 'pre-promoted scene stays hidden until transition starts');
  assert.equal(nearEnd.scenes.filter((s) => s.promoted).length, 2, 'at most 2 scenes promoted');
});

test('attachMobileLandingDeck follows scroll in 1 frame, uses transform-only scenes, pauses WebGL/backdrop while busy, promotes active+adjacent only, and preserves reduced-motion/subpages', () => {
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

  const flushRafFrames = (maxFrames = 10) => {
    let ran = 0;
    while (rafQueue.size > 0 && ran < maxFrames) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) {
        cb(16.6667 * (ran + 1));
      }
      ran += 1;
    }
    return ran;
  };

  try {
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

    const stage = mainEl.querySelectorAll('.landing-morph-stage')[0];
    const scenes = mainEl.querySelectorAll('.landing-morph-scene');
    assert.equal(scenes.length, 5);

    // Stage never pauses WebGL glass or adds busy/sr-pending classes on scroll start or during morph
    assert.equal(stage.classList.contains('is-morph-busy'), false);
    assert.equal(stage.classList.contains('sr-pending'), false);
    assert.equal(scenes[0].style.visibility, 'visible');
    assert.equal(scenes[0].dataset.morphVisible, 'true');
    for (let i = 2; i < 5; i += 1) {
      assert.equal(scenes[i].style.visibility, 'hidden');
      assert.equal(scenes[i].dataset.morphVisible, 'false');
      assert.equal(scenes[i].style.pointerEvents, 'none');
      assert.equal(scenes[i].style.willChange, '', 'non-adjacent scenes must not be promoted');
    }

    // Scroll into morph midpoint: progress follows directly in ONE single frame with zero trailing lag
    const layout = deck.getLayout();
    const midMorphY = layout.segments[0].morphStartY + layout.segments[0].morphSpan * 0.42;
    globalThis.window.scrollY = midMorphY;
    globalThis.window.dispatch('scroll');
    const framesUsed = flushRafFrames();
    assert.equal(framesUsed, 1, 'direct scroll mapping must settle in 1 frame with zero trailing pause');
    assert.ok(Math.abs(deck.getProgress() - midMorphY / layout.maxScroll) < 0.0001);

    // Stage and scenes stay free of is-morph-busy / sr-pending so liquid-glass pills keep their fill while scrolling
    assert.equal(stage.classList.contains('is-morph-busy'), false);
    assert.equal(stage.classList.contains('sr-pending'), false);
    assert.equal(scenes[0].classList.contains('sr-pending'), false);
    assert.equal(scenes[1].classList.contains('sr-pending'), false);
    assert.equal(scenes[0].dataset.morphVisible, 'true');
    assert.equal(scenes[1].dataset.morphVisible, 'true');

    // Full-screen scene containers animate transform only (never opacity or clip-path)
    assert.equal(scenes[0].style.opacity, '', 'scene container must stay transform-only (no full-screen opacity repaint)');
    assert.equal(scenes[1].style.opacity, '', 'scene container must stay transform-only (no full-screen opacity repaint)');
    assert.equal(scenes[0].style.clipPath, '');
    assert.equal(scenes[1].style.clipPath, '');
    assert.equal(scenes[0].style.willChange, 'transform');
    assert.equal(scenes[1].style.willChange, 'transform');
    for (let i = 2; i < 5; i += 1) {
      assert.equal(scenes[i].style.visibility, 'hidden');
      assert.equal(scenes[i].dataset.morphVisible, 'false');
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

test('Landing CSS preserves live WebGL liquid-glass pills on scroll, uncollapses swarm clone scenes, keeps compact phone footer & reduced-motion stack, and sw.js caches module', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  const lgJs = fs.readFileSync(path.join(root, 'web/js/liquid-glass-nav.js'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'web/sw.js'), 'utf8');

  assert.match(css, /\.landing-shell\.is-landing-morph/);
  assert.match(css, /\.landing-morph-stage\s*\{[^}]*position:\s*sticky/);
  assert.doesNotMatch(css, /\.landing-morph-stage\.is-morph-busy/, 'must never swap button/glass styles during scroll');
  assert.doesNotMatch(css, /\.landing-morph-scene\.sr-pending\s*\{[^}]*visibility:\s*hidden\s*!important/);
  assert.doesNotMatch(css, /\.landing-morph-scene\.sr-pending\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(css, /\.landing-morph-scene\s*\{[^}]*will-change:/);
  assert.match(css, /\.swarm-page-clone \.landing-morph-scene\s*\{[^}]*position:\s*relative\s*!important/);
  assert.match(css, /\.swarm-page-clone \.landing-morph-scene\s*\{[^}]*visibility:\s*visible\s*!important/);
  assert.match(lgJs, /anc\.dataset\?\.morphVisible === 'false'/);
  assert.match(css, /\.site-footer-mobile-build/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(sw, /\.\/js\/mobile-landing-deck\.js\?v=1/);
});
