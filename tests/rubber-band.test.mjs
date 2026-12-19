import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RUBBER_BAND_STIFFNESS,
  RUBBER_BAND_DAMPING,
  RUBBER_BAND_RESISTANCE,
  RUBBER_BAND_SETTLE_MS,
  RUBBER_BAND_MAX_OFFSET_PX,
  RUBBER_BAND_MAX_VIEWPORT_RATIO,
  getRubberBandMaxOffset,
  computeRubberBandOffset,
  invertRubberBandOffset,
  evaluateRubberBandSpring,
  registerRubberBandSync,
  attachRubberBandOverscroll
} from '../web/js/rubber-band.js';

/**
 * Minimal deterministic DOM + animation-frame harness for unit testing
 * attachRubberBandOverscroll across PC wheel/trackpad, mouse drag, phone touch,
 * interruption, cleanup, and reduced-motion paths.
 */
function createHarness({
  viewportHeight = 800,
  clientHeight = 800,
  scrollHeight = 1600,
  scrollTop = 0,
  reducedMotion = false
} = {}) {
  let now = 0;
  let nextRafId = 1;
  const rafQueue = new Map();
  let reduced = reducedMotion;
  const mediaListeners = new Set();

  function makeEventTarget() {
    const map = new Map();
    return {
      addEventListener(type, fn, opts) {
        const capture = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
        const signal = typeof opts === 'object' && opts ? opts.signal : null;
        if (signal && signal.aborted) return;
        const entry = { type, fn, capture };
        if (!map.has(type)) map.set(type, new Set());
        map.get(type).add(entry);
        if (signal) {
          signal.addEventListener('abort', () => {
            map.get(type)?.delete(entry);
          });
        }
      },
      removeEventListener(type, fn) {
        const set = map.get(type);
        if (!set) return;
        for (const entry of set) {
          if (entry.fn === fn) set.delete(entry);
        }
      },
      dispatch(type, eventObj = {}) {
        let defaultPrevented = Boolean(eventObj.defaultPrevented);
        let stopped = false;
        const ev = {
          type,
          ...eventObj,
          get defaultPrevented() {
            return defaultPrevented;
          },
          preventDefault() {
            if (eventObj.cancelable !== false) defaultPrevented = true;
          },
          stopPropagation() {
            stopped = true;
          }
        };
        const set = map.get(type);
        if (set) {
          for (const entry of Array.from(set)) {
            entry.fn(ev);
          }
        }
        return { event: ev, defaultPrevented, stopped };
      },
      listenerCount(type) {
        if (type) return map.get(type)?.size || 0;
        let total = 0;
        for (const s of map.values()) total += s.size;
        return total;
      }
    };
  }

  function makeElement(tag, { classes = [], role = '', attrs = {} } = {}) {
    const target = makeEventTarget();
    const classSet = new Set(classes);
    const attrMap = new Map(Object.entries(attrs));
    if (role) attrMap.set('role', role);
    const styleProps = new Map();
    const style = {
      get translate() {
        return styleProps.get('translate') || '';
      },
      set translate(v) {
        if (!v) styleProps.delete('translate');
        else styleProps.set('translate', String(v));
      },
      get transform() {
        return styleProps.get('transform') || '';
      },
      set transform(v) {
        if (!v) styleProps.delete('transform');
        else styleProps.set('transform', String(v));
      },
      get willChange() {
        return styleProps.get('will-change') || '';
      },
      set willChange(v) {
        if (!v) styleProps.delete('will-change');
        else styleProps.set('will-change', String(v));
      },
      setProperty(k, v) {
        styleProps.set(k, String(v));
      },
      getPropertyValue(k) {
        return styleProps.get(k) || '';
      },
      removeProperty(k) {
        styleProps.delete(k);
      },
      snapshot() {
        return Object.fromEntries(styleProps.entries());
      }
    };

    const el = {
      tagName: tag.toUpperCase(),
      parentElement: null,
      children: [],
      style,
      classList: {
        add(...names) {
          names.forEach((n) => classSet.add(n));
        },
        remove(...names) {
          names.forEach((n) => classSet.delete(n));
        },
        contains(n) {
          return classSet.has(n);
        }
      },
      setAttribute(k, v) {
        attrMap.set(k, String(v));
      },
      getAttribute(k) {
        return attrMap.has(k) ? attrMap.get(k) : null;
      },
      hasAttribute(k) {
        return attrMap.has(k);
      },
      removeAttribute(k) {
        attrMap.delete(k);
      },
      appendChild(child) {
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      matches(selector) {
        const parts = selector.split(',').map((s) => s.trim());
        for (const p of parts) {
          if (p.startsWith('.') && classSet.has(p.slice(1))) return true;
          if (p.startsWith('[')) {
            const m = p.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            if (m) {
              if (m[2] !== undefined ? attrMap.get(m[1]) === m[2] : attrMap.has(m[1])) return true;
            }
          } else if (p.toLowerCase() === tag.toLowerCase()) {
            return true;
          }
        }
        return false;
      },
      closest(selector) {
        let cur = el;
        while (cur) {
          if (cur.matches && cur.matches(selector)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      ...target
    };
    return el;
  }

  const winTarget = makeEventTarget();
  const win = {
    innerHeight: viewportHeight,
    matchMedia(query) {
      return {
        media: query,
        get matches() {
          return query.includes('prefers-reduced-motion') ? reduced : false;
        },
        addEventListener(type, fn) {
          if (type === 'change') mediaListeners.add(fn);
        },
        removeEventListener(type, fn) {
          if (type === 'change') mediaListeners.delete(fn);
        }
      };
    },
    ...winTarget
  };

  const docTarget = makeEventTarget();
  const doc = {
    hidden: false,
    ...docTarget
  };

  const scrollEl = makeElement('main', { classes: ['workspace-main'] });
  scrollEl.clientHeight = clientHeight;
  scrollEl.scrollHeight = scrollHeight;
  scrollEl.scrollTop = scrollTop;

  const listEl = makeElement('div', { classes: ['workspace-stack'] });
  listEl.offsetHeight = scrollHeight;
  scrollEl.appendChild(listEl);

  // Representative content unit children: heading text, pill navigation, card, button, toggle
  const headingEl = makeElement('h1', { classes: ['heading-lg'] });
  const bodyTextEl = makeElement('p', { classes: ['muted'] });
  const pillNavEl = makeElement('div', {
    classes: ['segmented-control'],
    attrs: { 'data-lg-slider-id': 'due-filter-slider' }
  });
  const pillBtnEl = makeElement('button', { classes: ['seg-btn'], role: 'tab' });
  pillNavEl.appendChild(pillBtnEl);
  const cardEl = makeElement('div', { classes: ['card'] });
  const actionBtnEl = makeElement('button', { classes: ['btn', 'btn-outline'] });
  const toggleEl = makeElement('button', { classes: ['switch'], role: 'switch' });
  cardEl.appendChild(actionBtnEl);
  cardEl.appendChild(toggleEl);
  listEl.appendChild(headingEl);
  listEl.appendChild(bodyTextEl);
  listEl.appendChild(pillNavEl);
  listEl.appendChild(cardEl);

  const offsetLog = [];
  const cleanup = attachRubberBandOverscroll(scrollEl, listEl, {
    windowObj: win,
    documentObj: doc,
    now: () => now,
    requestFrame: (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      rafQueue.delete(id);
    },
    getReducedMotion: () => reduced,
    getViewportHeight: () => win.innerHeight,
    onOffsetChange: (y) => {
      // Snapshot the DOM `--y` at the exact instant the frame sync callback fires
      const domY = listEl.style.getPropertyValue('--y');
      offsetLog.push({ t: now, y, domY });
    }
  });

  function stepFrame(dtMs = 16) {
    now += dtMs;
    const pending = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of pending) {
      cb(now);
    }
    return now;
  }

  function advanceMs(totalMs, frameMs = 16) {
    const target = now + totalMs;
    while (now < target) {
      const step = Math.min(frameMs, target - now);
      stepFrame(step);
    }
  }

  function setReducedMotion(nextVal) {
    reduced = Boolean(nextVal);
    for (const fn of mediaListeners) {
      fn({ matches: reduced });
    }
  }

  return {
    win,
    doc,
    scrollEl,
    listEl,
    headingEl,
    bodyTextEl,
    pillNavEl,
    pillBtnEl,
    cardEl,
    actionBtnEl,
    toggleEl,
    offsetLog,
    cleanup,
    getNow: () => now,
    pendingRafCount: () => rafQueue.size,
    stepFrame,
    advanceMs,
    setReducedMotion,
    getCurrentY() {
      const raw = listEl.style.getPropertyValue('--y');
      return raw ? parseFloat(raw) : 0;
    }
  };
}

test('Exact spring constants and critically damped curve (439 / 41.9 / 0.55 / 442ms)', () => {
  assert.equal(RUBBER_BAND_STIFFNESS, 439);
  assert.equal(RUBBER_BAND_DAMPING, 41.9);
  assert.equal(RUBBER_BAND_RESISTANCE, 0.55);
  assert.equal(RUBBER_BAND_SETTLE_MS, 442);

  // Resistance formula matches exact 0.55 formula inside the cap
  const expected100 = (100 * 800 * 0.55) / (800 + 0.55 * 100);
  assert.ok(Math.abs(computeRubberBandOffset(100, 800) - expected100) < 1e-9);
  assert.ok(Math.abs(computeRubberBandOffset(-100, 800) + expected100) < 1e-9);
  assert.ok(Math.abs(invertRubberBandOffset(expected100, 800) - 100) < 1e-6);

  // Spring evaluation matches the exact 439 / 41.9 / 442ms curve with zero overshoot
  assert.equal(evaluateRubberBandSpring(100, 0), 100);
  const atStep1 = evaluateRubberBandSpring(100, (1 / 22) * 442); // CSS linear stop 1 = 0.067 -> remaining ~93.3
  const atStep2 = evaluateRubberBandSpring(100, (2 / 22) * 442); // CSS linear stop 2 = 0.206 -> remaining ~79.4
  const atStep3 = evaluateRubberBandSpring(100, (3 / 22) * 442); // CSS linear stop 3 = 0.360 -> remaining ~64.0
  assert.ok(Math.abs((100 - atStep1) / 100 - 0.067) < 0.002);
  assert.ok(Math.abs((100 - atStep2) / 100 - 0.206) < 0.002);
  assert.ok(Math.abs((100 - atStep3) / 100 - 0.36) < 0.002);

  // Strictly monotonic decay to exact 0 at 442ms, symmetric for negative (bottom) overscroll
  let prev = 100;
  for (let ms = 10; ms <= 442; ms += 10) {
    const val = evaluateRubberBandSpring(100, ms);
    assert.ok(val >= 0 && val <= prev, `Spring must decay monotonically at ${ms}ms`);
    assert.ok(Math.abs(evaluateRubberBandSpring(-100, ms) + val) < 1e-9, 'Spring must be symmetric');
    prev = val;
  }
  assert.equal(evaluateRubberBandSpring(100, 442), 0);
  assert.equal(evaluateRubberBandSpring(-100, 442), 0);
  assert.equal(evaluateRubberBandSpring(100, 600), 0);
});

test('Consistent modest overscroll cap at both top and bottom for long and short content', () => {
  assert.equal(RUBBER_BAND_MAX_OFFSET_PX, 120);
  assert.equal(RUBBER_BAND_MAX_VIEWPORT_RATIO, 0.22);
  assert.equal(getRubberBandMaxOffset(800), 120);
  assert.equal(getRubberBandMaxOffset(400), 88);

  // Huge drags at top and bottom both hit exact symmetric cap
  assert.equal(computeRubberBandOffset(100000, 800), 120);
  assert.equal(computeRubberBandOffset(-100000, 800), -120);
  assert.equal(computeRubberBandOffset(100000, 400), 88);
  assert.equal(computeRubberBandOffset(-100000, 400), -88);

  // Long content: huge mouse drag at top caps at +120px and immediately unwinds on reverse (no dead-zone)
  const hTop = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hTop.scrollEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 200, clientY: 100, target: hTop.cardEl });
  hTop.win.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 1600 });
  hTop.stepFrame(16);
  assert.equal(hTop.getCurrentY(), 120);

  // Reversing by 60px immediately unwinds below 120px (no accumulated dead-zone beyond cap)
  hTop.win.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 1540 });
  hTop.stepFrame(16);
  assert.ok(hTop.getCurrentY() > 80 && hTop.getCurrentY() < 115, `Expected immediate unwind, got ${hTop.getCurrentY()}`);
  hTop.cleanup();

  // Long content: huge mouse drag at bottom caps symmetrically at -120px
  const hBot = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 800 });
  hBot.scrollEl.dispatch('pointerdown', { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 200, clientY: 700, target: hBot.cardEl });
  hBot.win.dispatch('pointermove', { pointerId: 2, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: -900 });
  hBot.stepFrame(16);
  assert.equal(hBot.getCurrentY(), -120);
  hBot.cleanup();

  // Short content (maxScroll === 0): overscroll works symmetrically at both top and bottom
  const hShort = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 500, scrollTop: 0 });
  hShort.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: hShort.cardEl });
  hShort.stepFrame(16);
  assert.ok(hShort.getCurrentY() > 0 && hShort.getCurrentY() <= 120);
  hShort.advanceMs(500);
  assert.equal(hShort.getCurrentY(), 0);

  hShort.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 100, deltaMode: 0, target: hShort.cardEl });
  hShort.stepFrame(16);
  assert.ok(hShort.getCurrentY() < 0 && hShort.getCurrentY() >= -120);
  hShort.advanceMs(500);
  assert.equal(hShort.getCurrentY(), 0);
  hShort.cleanup();
});

test('Single shared offset/transform moves words, pill nav, cards, controls, and WebGL stage as one unit', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  const globalWebGlFrames = [];
  const unregisterSync = registerRubberBandSync((y) => {
    globalWebGlFrames.push({ t: h.getNow(), y, domY: h.listEl.style.getPropertyValue('--y') });
  });

  try {
    // Pull far over >1 second (exceeds the old 320ms WebGL wake window that caused text/card separation)
    h.scrollEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 300, clientY: 100, target: h.headingEl });
    for (let i = 1; i <= 40; i++) {
      h.win.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 300, clientY: 100 + i * 25 });
      h.stepFrame(32); // 40 * 32ms = 1280ms of continuous dragging
    }

    assert.equal(h.getCurrentY(), 120);

    // ONLY listEl carries the transform; zero competing child transforms on words, pill nav, cards, buttons, or toggles
    for (const child of [h.headingEl, h.bodyTextEl, h.pillNavEl, h.pillBtnEl, h.cardEl, h.actionBtnEl, h.toggleEl]) {
      assert.equal(child.style.getPropertyValue('--y'), '');
      assert.equal(child.style.translate, '');
      assert.equal(child.style.transform, '');
    }

    // Release and run full 442ms spring return
    h.win.dispatch('pointerup', { pointerId: 1 });
    h.advanceMs(500);

    // Every single frame sync to WebGL (#lg-gl) matched the exact DOM `--y` at that instant
    assert.ok(globalWebGlFrames.length >= 20, 'WebGL stage must repaint on every active stretch & spring frame');
    for (const frame of globalWebGlFrames) {
      const expectedDom = frame.y === 0 ? '' : `${frame.y.toFixed(2)}px`;
      assert.equal(frame.domY, expectedDom, `WebGL sync diverged from DOM at t=${frame.t}ms`);
    }
    assert.equal(globalWebGlFrames[globalWebGlFrames.length - 1].y, 0);
  } finally {
    unregisterSync();
    h.cleanup();
  }
});

test('Immediate release scheduling on trackpad 2-second momentum tail (no 2-second hang)', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });

  // Simulate realistic macOS / Windows Precision Touchpad flick at top:
  // Initial active push (0..32ms), followed by 2,000ms of decaying OS momentum ticks down to -1px
  const momentumStream = [
    -32, -44, -36, -24, -16, -11, -8, -6, -4, -3, -2, -2,
    ...Array.from({ length: 110 }, () => -1) // ~1.76s of -1px trailing OS inertia
  ];

  let peakY = 0;
  let settledAtMs = -1;

  for (let i = 0; i < momentumStream.length; i++) {
    h.scrollEl.dispatch('wheel', {
      deltaX: 0,
      deltaY: momentumStream[i],
      deltaMode: 0,
      target: h.cardEl
    });
    h.stepFrame(16);
    const curY = h.getCurrentY();
    if (curY > peakY) peakY = curY;
    if (peakY > 10 && curY === 0 && settledAtMs === -1) {
      settledAtMs = h.getNow();
    }
  }

  assert.ok(peakY > 20 && peakY <= 120, `Expected visible overscroll before release, got ${peakY}`);
  assert.ok(settledAtMs > 0 && settledAtMs < 650, `Expected return well under 650ms (no ~2s hang), settled at ${settledAtMs}ms`);
  assert.equal(h.getCurrentY(), 0, 'Trailing -1px OS momentum must never re-stretch after settling');
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.translate, 'none');
  h.cleanup();
});

test('Immediate next-frame release on discrete PC mouse wheel and clean bottom overscroll', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 800 });

  // Single discrete mouse wheel notch pushing past bottom (deltaMode: 1 = lines)
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 3, deltaMode: 1, target: h.cardEl });
  h.stepFrame(16);
  const frame1Y = h.getCurrentY();
  assert.ok(frame1Y < -10 && frame1Y >= -120, `Frame 1 should show bottom overscroll, got ${frame1Y}`);

  // Very next animation frame (16ms later) MUST already be returning toward 0 (no debounce freeze!)
  h.stepFrame(16);
  const frame2Y = h.getCurrentY();
  assert.ok(Math.abs(frame2Y) < Math.abs(frame1Y), `Release must start immediately on next frame: ${frame1Y} -> ${frame2Y}`);

  // Settles cleanly at exact 0 at 442ms
  h.advanceMs(442);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.getPropertyValue('--y'), '');
  assert.equal(h.listEl.style.translate, 'none');
  assert.equal(h.pendingRafCount(), 0);
  h.cleanup();
});

test('Slow trackpad push without momentum releases within ~2 frames and cleans up completely', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });

  for (let i = 0; i < 4; i++) {
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -10, deltaMode: 0, target: h.cardEl });
    h.stepFrame(16);
  }
  const peakY = h.getCurrentY();
  assert.ok(peakY > 8);

  // Stop sending wheel events: watchdog triggers spring return after ~38ms (~2-3 frames)
  h.advanceMs(64);
  assert.ok(h.getCurrentY() < peakY, 'Spring return must begin right after trackpad stops');

  // Fully settled at exact 0 within 442ms of release start
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.getPropertyValue('--y'), '');
  assert.equal(h.listEl.style.willChange, '');
  assert.equal(h.listEl.style.translate, 'none');
  assert.equal(h.pendingRafCount(), 0);
  h.cleanup();
});

test('Interruption by opposite wheel, normal scroll, clicks on pills/buttons/toggles, resize, and tab switch cleanup', () => {
  // 1. Opposite wheel interrupts bounce immediately
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: h.cardEl });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 15);
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 40, deltaMode: 0, target: h.cardEl });
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);

  // 2. Native scroll away from boundary (keyboard PageDown / scrollbar) clears active bounce immediately
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: h.cardEl });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 15);
  h.scrollEl.scrollTop = 120;
  h.scrollEl.dispatch('scroll', {});
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.pendingRafCount(), 0);

  // 3. Clicking pill navigation, button, or toggle during/after wheel overscroll is NEVER blocked
  h.scrollEl.scrollTop = 0;
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: h.cardEl });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 15);
  for (const control of [h.pillBtnEl, h.actionBtnEl, h.toggleEl]) {
    h.scrollEl.dispatch('pointerdown', { pointerId: 9, pointerType: 'mouse', button: 0, clientX: 50, clientY: 50, target: control });
    h.win.dispatch('pointerup', { pointerId: 9 });
    const clickRes = h.scrollEl.dispatch('click', { target: control, cancelable: true });
    assert.equal(clickRes.defaultPrevented, false, 'Control clicks must never be blocked');
    assert.equal(h.getCurrentY(), 0, 'Clicking control settles overscroll cleanly');
  }

  // 4. Resize / orientationchange settles cleanly with zero pending rAFs
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: h.cardEl });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 15);
  h.win.dispatch('resize', {});
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.pendingRafCount(), 0);

  // 5. HTML5 dragstart during mouse drag releases cleanly (never leaves stuck drag)
  h.scrollEl.dispatch('pointerdown', { pointerId: 10, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100, target: h.cardEl });
  h.win.dispatch('pointermove', { pointerId: 10, pointerType: 'mouse', buttons: 1, clientX: 100, clientY: 220 });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 20);
  h.win.dispatch('dragstart', {});
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.pendingRafCount(), 0);

  // 6. Tab switch cleanup detaches all listeners and leaves zero leftover style/attr
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: h.cardEl });
  h.stepFrame(16);
  h.cleanup();
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.getPropertyValue('--y'), '');
  assert.equal(h.listEl.style.translate, '');
  assert.equal(h.pendingRafCount(), 0);
  assert.equal(h.scrollEl.listenerCount(), 0);
});

test('Phone touch overscroll prevents pull-to-refresh only when overscrolling and releases immediately on touchend', () => {
  const h = createHarness({ viewportHeight: 750, clientHeight: 750, scrollHeight: 1500, scrollTop: 0 });

  h.scrollEl.dispatch('pointerdown', { pointerId: 5, pointerType: 'touch', clientX: 180, clientY: 200, target: h.cardEl });
  // Vertical pull down at top -> prevents default pull-to-refresh
  const tmOver = h.scrollEl.dispatch('touchmove', {
    cancelable: true,
    touches: [{ clientX: 180, clientY: 260 }]
  });
  assert.equal(tmOver.defaultPrevented, true);
  h.win.dispatch('pointermove', { pointerId: 5, pointerType: 'touch', clientX: 180, clientY: 260 });
  h.stepFrame(16);
  const stretchedY = h.getCurrentY();
  assert.ok(stretchedY > 20 && stretchedY <= 120);

  // Release via touchend -> starts returning on very next animation frame
  h.scrollEl.dispatch('touchend', {});
  h.stepFrame(16);
  assert.ok(h.getCurrentY() < stretchedY);
  h.advanceMs(442);
  assert.equal(h.getCurrentY(), 0);
  h.cleanup();
});

test('Respects prefers-reduced-motion: no rubber-band stretch or bounce initially or when toggled mid-bounce', () => {
  // 1. Reduced motion enabled from start
  const hReduced = createHarness({ reducedMotion: true, scrollTop: 0 });
  hReduced.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: hReduced.cardEl });
  hReduced.stepFrame(16);
  assert.equal(hReduced.getCurrentY(), 0);
  assert.equal(hReduced.listEl.hasAttribute('data-dragging'), false);
  assert.equal(hReduced.listEl.style.translate, 'none');

  hReduced.scrollEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100, target: hReduced.cardEl });
  hReduced.win.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 100, clientY: 300 });
  hReduced.stepFrame(16);
  assert.equal(hReduced.getCurrentY(), 0);
  assert.equal(hReduced.listEl.hasAttribute('data-dragging'), false);
  hReduced.cleanup();

  // 2. Reduced motion toggled ON while mid-bounce -> immediately settles to 0
  const hDyn = createHarness({ reducedMotion: false, scrollTop: 0 });
  hDyn.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, target: hDyn.cardEl });
  hDyn.stepFrame(16);
  assert.ok(hDyn.getCurrentY() > 15);
  hDyn.setReducedMotion(true);
  assert.equal(hDyn.getCurrentY(), 0);
  assert.equal(hDyn.listEl.hasAttribute('data-dragging'), false);
  assert.equal(hDyn.pendingRafCount(), 0);
  hDyn.cleanup();
});
