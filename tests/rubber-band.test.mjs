import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RUBBER_BAND_STIFFNESS,
  RUBBER_BAND_DAMPING,
  RUBBER_BAND_RESISTANCE,
  RUBBER_BAND_SETTLE_MS,
  RUBBER_BAND_MAX_OFFSET_PX,
  RUBBER_BAND_MAX_VIEWPORT_RATIO,
  RUBBER_BAND_WHEEL_IDLE_MS,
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
  hShort.advanceMs(RUBBER_BAND_WHEEL_IDLE_MS + 500);
  assert.equal(hShort.getCurrentY(), 0);

  hShort.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 100, deltaMode: 0, target: hShort.cardEl });
  hShort.stepFrame(16);
  assert.ok(hShort.getCurrentY() < 0 && hShort.getCurrentY() >= -120);
  hShort.advanceMs(RUBBER_BAND_WHEEL_IDLE_MS + 500);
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

test('Pointer drag hold-and-pause keeps stretch indefinitely until release, then bounces gently to exact 0', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });

  h.scrollEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 220, clientY: 120, target: h.cardEl });
  h.win.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 220, clientY: 260 });
  h.stepFrame(16);
  const heldY = h.getCurrentY();
  assert.ok(heldY > 50 && heldY <= 120, `Expected visible stretch, got ${heldY}`);

  // Native text selection attempt while holding must be prevented so drag is not hijacked
  const selRes = h.doc.dispatch('selectstart', { cancelable: true });
  assert.equal(selRes.defaultPrevented, true);

  // Hold completely still for 3 seconds: must NOT bounce back, spring back, or time out
  h.advanceMs(3000);
  assert.equal(h.getCurrentY(), heldY, 'Stretch must remain steady while pointer is held still');
  assert.equal(h.listEl.hasAttribute('data-dragging'), true);

  // Release -> bounces gently and settles cleanly at exact 0 in 442ms
  h.win.dispatch('pointerup', { pointerId: 1 });
  h.stepFrame(32);
  const midBounceY = h.getCurrentY();
  assert.ok(midBounceY > 0 && midBounceY < heldY, `Expected smooth return after release: ${heldY} -> ${midBounceY}`);

  // Interrupting mid-bounce with a new pointerdown catches seamlessly without a jump
  h.scrollEl.dispatch('pointerdown', { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 220, clientY: 200, target: h.cardEl });
  h.advanceMs(600);
  assert.equal(h.getCurrentY(), midBounceY, 'Catching mid-bounce and holding must keep exact caught offset');

  // pointercancel releases safely so it can never get stuck
  h.win.dispatch('pointercancel', { pointerId: 2 });
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.translate, 'none');
  assert.equal(h.pendingRafCount(), 0);
  h.cleanup();
});

test('PC trackpad continuous momentum stays stable while arriving and bounces gently after input stops', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });

  // Simulate trackpad pull followed by decaying continuous momentum
  const momentumStream = [-28, -36, -30, -22, -16, -12, -8, -5, -3, -2];
  let prevY = 0;

  for (let i = 0; i < momentumStream.length; i++) {
    h.scrollEl.dispatch('wheel', {
      deltaX: 0,
      deltaY: momentumStream[i],
      deltaMode: 0,
      target: h.cardEl
    });
    h.stepFrame(16);
    const curY = h.getCurrentY();
    // Must NEVER fight or yank back while momentum events are still arriving
    assert.ok(curY >= prevY - 0.01 && curY <= 120, `Must not fight momentum at step ${i}: ${prevY} -> ${curY}`);
    prevY = curY;
  }

  const peakY = h.getCurrentY();
  assert.ok(peakY > 30 && peakY <= 120, `Expected capped stretch after momentum, got ${peakY}`);

  // During the short idle debounce, stretch stays stable
  h.advanceMs(64);
  assert.equal(h.getCurrentY(), peakY, 'Should not snap back before wheel idle debounce completes');

  // Once input has genuinely stopped past RUBBER_BAND_WHEEL_IDLE_MS, gentle spring return begins
  h.advanceMs(RUBBER_BAND_WHEEL_IDLE_MS);
  assert.ok(h.getCurrentY() < peakY, 'Spring return must begin after wheel input stops');

  // Settles cleanly at exact 0 with zero leftover styles or rAFs
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.getPropertyValue('--y'), '');
  assert.equal(h.listEl.style.willChange, '');
  assert.equal(h.listEl.style.translate, 'none');
  assert.equal(h.pendingRafCount(), 0);
  h.cleanup();
});

test('PC discrete mouse wheel notches stay stable across continuous turns and bounce gently on stop (bottom edge)', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 800 });

  // First discrete mouse wheel notch pushing past bottom (deltaMode: 1 = lines)
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 3, deltaMode: 1, target: h.cardEl });
  h.stepFrame(16);
  const notch1Y = h.getCurrentY();
  assert.ok(notch1Y < -10 && notch1Y >= -120, `Notch 1 should show bottom overscroll, got ${notch1Y}`);

  // Next frame (16ms later) MUST NOT immediately snap back (no single-event instant release)
  h.stepFrame(16);
  assert.equal(h.getCurrentY(), notch1Y, 'Single wheel notch must not immediately snap back on next frame');

  // Second notch 64ms later accumulates smoothly deeper without fighting
  h.advanceMs(64);
  h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 3, deltaMode: 1, target: h.cardEl });
  h.stepFrame(16);
  const notch2Y = h.getCurrentY();
  assert.ok(notch2Y < notch1Y && notch2Y >= -120, `Notch 2 should deepen stretch smoothly: ${notch1Y} -> ${notch2Y}`);

  // After wheel stops past RUBBER_BAND_WHEEL_IDLE_MS, gently springs back to exact 0
  h.advanceMs(RUBBER_BAND_WHEEL_IDLE_MS + 32);
  assert.ok(Math.abs(h.getCurrentY()) < Math.abs(notch2Y), 'Should begin gentle spring return once wheel stops');
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.listEl.hasAttribute('data-dragging'), false);
  assert.equal(h.listEl.style.getPropertyValue('--y'), '');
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

test('Phone touch overscroll holds stretch while finger pauses (even with pointermove before touchmove) and releases on touchend/touchcancel', () => {
  const h = createHarness({ viewportHeight: 750, clientHeight: 750, scrollHeight: 1500, scrollTop: 0 });

  h.scrollEl.dispatch('pointerdown', { pointerId: 5, pointerType: 'touch', clientX: 180, clientY: 200, target: h.cardEl });
  // Chromium fires pointermove BEFORE touchmove on the same gesture frame;
  // touchmove must still detect vertical overscroll and prevent pull-to-refresh!
  h.win.dispatch('pointermove', { pointerId: 5, pointerType: 'touch', clientX: 180, clientY: 203 });
  const tmInitial = h.scrollEl.dispatch('touchmove', {
    cancelable: true,
    touches: [{ clientX: 180, clientY: 203 }]
  });
  assert.equal(tmInitial.defaultPrevented, true, 'Initial small touch pull at top must prevent browser pull-to-refresh');

  h.win.dispatch('pointermove', { pointerId: 5, pointerType: 'touch', clientX: 180, clientY: 260 });
  const tmOver = h.scrollEl.dispatch('touchmove', {
    cancelable: true,
    touches: [{ clientX: 180, clientY: 260 }]
  });
  assert.equal(tmOver.defaultPrevented, true);
  h.stepFrame(16);
  const stretchedY = h.getCurrentY();
  assert.ok(stretchedY > 20 && stretchedY <= 120);

  // Pause and hold finger still for 2.5 seconds: must NOT auto-return while finger stays down
  h.advanceMs(2500);
  assert.equal(h.getCurrentY(), stretchedY, 'Touch hold-and-pause must keep content stretched until release');

  // Release via touchend -> starts returning smoothly on next animation frame
  h.scrollEl.dispatch('touchend', {});
  h.stepFrame(16);
  assert.ok(h.getCurrentY() < stretchedY);
  h.advanceMs(442);
  assert.equal(h.getCurrentY(), 0);

  // Verify touchcancel also releases cleanly without ever sticking
  h.scrollEl.dispatch('pointerdown', { pointerId: 6, pointerType: 'touch', clientX: 180, clientY: 200, target: h.cardEl });
  h.win.dispatch('pointermove', { pointerId: 6, pointerType: 'touch', clientX: 180, clientY: 300 });
  h.stepFrame(16);
  assert.ok(h.getCurrentY() > 25);
  h.scrollEl.dispatch('touchcancel', {});
  h.advanceMs(460);
  assert.equal(h.getCurrentY(), 0);
  assert.equal(h.pendingRafCount(), 0);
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

test('Release bug regression: returns immediately to 0 across ALL release & cancel paths (top, bottom, slow, fast, touchend, touchcancel, pointercancel, mouseup, lostpointercapture, pointerleave, pure touch)', () => {
  // 1. Slow drag past TOP + release -> returns immediately to 0, card clickable after
  const hTopSlow = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hTopSlow.scrollEl.dispatch('pointerdown', { pointerId: 11, pointerType: 'touch', clientX: 160, clientY: 180, target: hTopSlow.cardEl });
  for (let i = 1; i <= 10; i++) {
    hTopSlow.win.dispatch('pointermove', { pointerId: 11, pointerType: 'touch', clientX: 160, clientY: 180 + i * 12 });
    hTopSlow.stepFrame(32);
  }
  const slowTopPeak = hTopSlow.getCurrentY();
  assert.ok(slowTopPeak > 40 && slowTopPeak <= 120);
  hTopSlow.win.dispatch('pointerup', { pointerId: 11 });
  hTopSlow.stepFrame(16);
  assert.ok(hTopSlow.getCurrentY() < slowTopPeak, 'Slow top drag must start bouncing back immediately on first frame after release');
  hTopSlow.advanceMs(450);
  assert.equal(hTopSlow.getCurrentY(), 0);
  assert.equal(hTopSlow.listEl.hasAttribute('data-dragging'), false);
  assert.equal(hTopSlow.scrollEl.dispatch('click', { target: hTopSlow.actionBtnEl, cancelable: true }).defaultPrevented, false);
  hTopSlow.cleanup();

  // 2. Fast flick past BOTTOM + release -> returns immediately to 0
  const hBotFast = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 800 });
  hBotFast.scrollEl.dispatch('pointerdown', { pointerId: 12, pointerType: 'touch', clientX: 160, clientY: 620, target: hBotFast.cardEl });
  hBotFast.win.dispatch('pointermove', { pointerId: 12, pointerType: 'touch', clientX: 160, clientY: 220 });
  hBotFast.stepFrame(8);
  const fastBotPeak = hBotFast.getCurrentY();
  assert.ok(fastBotPeak < -50 && fastBotPeak >= -120);
  hBotFast.win.dispatch('pointerup', { pointerId: 12 });
  hBotFast.stepFrame(16);
  assert.ok(Math.abs(hBotFast.getCurrentY()) < Math.abs(fastBotPeak), 'Fast bottom flick must immediately bounce back on release');
  hBotFast.advanceMs(450);
  assert.equal(hBotFast.getCurrentY(), 0);
  assert.equal(hBotFast.listEl.hasAttribute('data-dragging'), false);
  hBotFast.cleanup();

  // 3. Window-level touchend (finger lifted outside scrollEl, pointerup never fires) -> returns immediately to 0
  const hWinTouchEnd = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hWinTouchEnd.scrollEl.dispatch('pointerdown', { pointerId: 13, pointerType: 'touch', clientX: 160, clientY: 200, target: hWinTouchEnd.cardEl });
  hWinTouchEnd.win.dispatch('pointermove', { pointerId: 13, pointerType: 'touch', clientX: 160, clientY: 360 });
  hWinTouchEnd.stepFrame(16);
  assert.ok(hWinTouchEnd.getCurrentY() > 40);
  hWinTouchEnd.win.dispatch('touchend', { touches: [] });
  hWinTouchEnd.stepFrame(16);
  assert.ok(hWinTouchEnd.getCurrentY() < 120);
  hWinTouchEnd.advanceMs(450);
  assert.equal(hWinTouchEnd.getCurrentY(), 0);
  hWinTouchEnd.cleanup();

  // 4. Window-level touchcancel mid-drag (bottom) -> returns immediately to 0
  const hTouchCancel = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 800 });
  hTouchCancel.scrollEl.dispatch('pointerdown', { pointerId: 14, pointerType: 'touch', clientX: 160, clientY: 500, target: hTouchCancel.cardEl });
  hTouchCancel.win.dispatch('pointermove', { pointerId: 14, pointerType: 'touch', clientX: 160, clientY: 320 });
  hTouchCancel.stepFrame(16);
  assert.ok(hTouchCancel.getCurrentY() < -30);
  hTouchCancel.win.dispatch('touchcancel', { touches: [] });
  hTouchCancel.advanceMs(450);
  assert.equal(hTouchCancel.getCurrentY(), 0);
  hTouchCancel.cleanup();

  // 5. mouseup fallback when pointerup is missed
  const hMouseUp = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hMouseUp.scrollEl.dispatch('pointerdown', { pointerId: 15, pointerType: 'mouse', button: 0, clientX: 200, clientY: 120, target: hMouseUp.cardEl });
  hMouseUp.win.dispatch('pointermove', { pointerId: 15, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 280 });
  hMouseUp.stepFrame(16);
  assert.ok(hMouseUp.getCurrentY() > 40);
  hMouseUp.win.dispatch('mouseup', { button: 0 });
  hMouseUp.advanceMs(450);
  assert.equal(hMouseUp.getCurrentY(), 0);
  hMouseUp.cleanup();

  // 6. lostpointercapture on scrollEl releases immediately
  const hLostCap = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hLostCap.scrollEl.dispatch('pointerdown', { pointerId: 16, pointerType: 'mouse', button: 0, clientX: 200, clientY: 120, target: hLostCap.cardEl });
  hLostCap.win.dispatch('pointermove', { pointerId: 16, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 280 });
  hLostCap.stepFrame(16);
  assert.ok(hLostCap.getCurrentY() > 40);
  hLostCap.scrollEl.dispatch('lostpointercapture', { pointerId: 16 });
  hLostCap.advanceMs(450);
  assert.equal(hLostCap.getCurrentY(), 0);
  hLostCap.cleanup();

  // 7. document pointerleave with buttons === 0 (mouse released outside browser window) releases immediately
  const hLeave = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hLeave.scrollEl.dispatch('pointerdown', { pointerId: 17, pointerType: 'mouse', button: 0, clientX: 200, clientY: 120, target: hLeave.cardEl });
  hLeave.win.dispatch('pointermove', { pointerId: 17, pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 280 });
  hLeave.stepFrame(16);
  assert.ok(hLeave.getCurrentY() > 40);
  hLeave.doc.dispatch('pointerleave', { pointerId: 17, buttons: 0 });
  hLeave.advanceMs(450);
  assert.equal(hLeave.getCurrentY(), 0);
  hLeave.cleanup();

  // 8. Pure touch fallback (touchstart -> touchmove -> touchend with NO pointer events, e.g. iOS Safari)
  const hPureTouch = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  hPureTouch.scrollEl.dispatch('touchstart', {
    touches: [{ identifier: 99, clientX: 160, clientY: 200 }],
    target: hPureTouch.cardEl
  });
  hPureTouch.scrollEl.dispatch('touchmove', {
    cancelable: true,
    touches: [{ identifier: 99, clientX: 160, clientY: 360 }],
    target: hPureTouch.cardEl
  });
  hPureTouch.stepFrame(16);
  const pureTouchPeak = hPureTouch.getCurrentY();
  assert.ok(pureTouchPeak > 40 && pureTouchPeak <= 120, `Pure touch drag should stretch, got ${pureTouchPeak}`);
  hPureTouch.win.dispatch('touchend', { touches: [] });
  hPureTouch.stepFrame(16);
  assert.ok(hPureTouch.getCurrentY() < pureTouchPeak, 'Pure touch drag must bounce back immediately on touchend');
  hPureTouch.advanceMs(450);
  assert.equal(hPureTouch.getCurrentY(), 0);
  hPureTouch.cleanup();
});

test('Hard trackpad pull down at top produces ONE single gentle bounce back (zero double bounce under jittery OS inertia) with words, pills, and cards locked together', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  const webGlFrames = [];
  const unregisterSync = registerRubberBandSync((y) => {
    webGlFrames.push({ t: h.getNow(), y, domY: h.listEl.style.getPropertyValue('--y') });
  });

  try {
    // 1. Active hard trackpad pull down at top, followed by 1000ms+ of macOS/Windows
    //    frame-coalesced OS inertia with realistic 2x spikes (e.g. 24 -> 46, 18 -> 34, 10 -> 19)
    const activePull = [-35, -75, -120, -135, -110, -88, -65, -48];
    const jitteryInertia = [
      -36, -18, -34, -15, -28, -12, -22, -10, -19, -8,
      -15, -6, -11, -5, -9, -4, -7, -3, -6, -2,
      -4, -2, -3, -1, -2, -1, -1, -1, -1, -1,
      -2, -1, -1, -1, -1, -1, -1, -1, -1, -1,
      -1, -1, -1, -1, -1, -1, -1, -1, -1, -1
    ];
    const fullStream = [...activePull, ...jitteryInertia];

    const ySeries = [];
    for (const dy of fullStream) {
      const res = h.scrollEl.dispatch('wheel', {
        deltaX: 0,
        deltaY: dy,
        deltaMode: 0,
        cancelable: true,
        target: h.cardEl
      });
      // Boundary wheel events MUST preventDefault so native browser bounce never double-fires
      assert.equal(res.defaultPrevented, true, 'Boundary overscroll wheel must prevent native elastic double-bounce');
      h.stepFrame(16);
      ySeries.push(h.getCurrentY());
    }

    // Drain any remaining spring frames after the inertia stream ends
    for (let i = 0; i < 45; i++) {
      h.stepFrame(16);
      ySeries.push(h.getCurrentY());
    }

    // Verify EXACTLY ONE rise phase and ONE strictly monotonic return to 0 (NO double bounce!)
    const peakY = Math.max(...ySeries);
    assert.equal(peakY, 120, 'Hard pull should reach the modest 120px cap cleanly');

    let phase = 'rising'; // 'rising' -> 'returning' -> 'settled'
    for (let i = 1; i < ySeries.length; i++) {
      const prev = ySeries[i - 1];
      const curr = ySeries[i];
      if (phase === 'rising') {
        if (curr < prev - 0.01) {
          phase = 'returning';
        }
      } else if (phase === 'returning') {
        assert.ok(
          curr <= prev + 0.01,
          `Double bounce detected at frame ${i}: y jumped back up from ${prev} to ${curr}`
        );
        if (curr === 0) {
          phase = 'settled';
        }
      } else {
        assert.equal(
          curr,
          0,
          `Second bounce detected after settling at frame ${i}: y became ${curr}`
        );
      }
    }

    assert.equal(phase, 'settled', 'Must settle cleanly back to 0');
    assert.equal(h.getCurrentY(), 0);
    assert.equal(h.listEl.hasAttribute('data-dragging'), false);
    assert.equal(h.pendingRafCount(), 0);

    // Words, pills, cards, and WebGL stage stayed 100% locked together on every single frame
    for (const child of [h.headingEl, h.bodyTextEl, h.pillNavEl, h.pillBtnEl, h.cardEl, h.actionBtnEl, h.toggleEl]) {
      assert.equal(child.style.getPropertyValue('--y'), '');
      assert.equal(child.style.translate, '');
      assert.equal(child.style.transform, '');
    }
    assert.ok(webGlFrames.length >= 20);
    for (const frame of webGlFrames) {
      const expectedDom = frame.y === 0 ? '' : `${frame.y.toFixed(2)}px`;
      assert.equal(frame.domY, expectedDom, `WebGL sync diverged from DOM at t=${frame.t}ms`);
    }

    // 2. After a clean quiet pause (>220ms), a genuinely fresh pull works normally
    h.advanceMs(300);
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -80, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    assert.ok(h.getCurrentY() > 20, 'Fresh pull after quiet gap should engage smoothly');
    h.advanceMs(RUBBER_BAND_WHEEL_IDLE_MS + 500);
    assert.equal(h.getCurrentY(), 0);
  } finally {
    unregisterSync();
    h.cleanup();
  }
});

test('Sustained hard trackpad pull hitting max hold cap still bounces back ONCE, and pure hand-off coasting into top does not bounce', () => {
  // 1. Sustained hard trackpad pull exceeding 450ms max hold followed by inertia -> ONE bounce only
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  const ySeries = [];
  for (let i = 0; i < 45; i++) {
    const dy = i < 32 ? -95 : -Math.max(4, 90 - (i - 32) * 7);
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    ySeries.push(h.getCurrentY());
  }
  for (let i = 0; i < 45; i++) {
    h.stepFrame(16);
    ySeries.push(h.getCurrentY());
  }

  let returning = false;
  let settled = false;
  for (let i = 1; i < ySeries.length; i++) {
    const prev = ySeries[i - 1];
    const curr = ySeries[i];
    if (!returning && curr < prev - 0.01) returning = true;
    else if (returning && !settled) {
      assert.ok(curr <= prev + 0.01, `Double bounce during sustained pull return: ${prev} -> ${curr}`);
      if (curr === 0) settled = true;
    } else if (settled) {
      assert.equal(curr, 0, `Second bounce after settling: ${curr}`);
    }
  }
  assert.equal(settled, true);
  h.cleanup();

  // 2. Pure decaying OS coasting from mid-page hitting scrollTop === 0 does NOT fire a momentum bounce
  const hCoast = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 400 });
  const coastDeltas = [-90, -70, -52, -38, -28, -20, -14];
  for (const dy of coastDeltas) {
    const res = hCoast.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: hCoast.cardEl });
    // Normal mid-page scrolling must NOT be prevented
    assert.equal(res.defaultPrevented, false);
    hCoast.scrollEl.scrollTop = Math.max(0, hCoast.scrollEl.scrollTop + dy);
    hCoast.stepFrame(16);
  }
  // Coasting hits top edge (scrollTop === 0) with continuing decaying inertia
  hCoast.scrollEl.scrollTop = 0;
  for (const dy of [-10, -8, -6, -4, -2, -1]) {
    hCoast.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: hCoast.cardEl });
    hCoast.stepFrame(16);
    assert.equal(hCoast.getCurrentY(), 0, 'Hand-off coasting inertia hitting top must not trigger a spurious bounce');
  }
  hCoast.cleanup();
});

test('Repeated hard trackpad pulls in a row (mid-bounce, after pause, with trickling inertia, and with touchdown micro-jitter) each stretch smoothly and bounce ONCE with zero stutter', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  const webGlFrames = [];
  const unregisterSync = registerRubberBandSync((y) => {
    webGlFrames.push({ t: h.getNow(), y, domY: h.listEl.style.getPropertyValue('--y') });
  });

  const assertMonotonicReturnSegment = (frames, label) => {
    assert.ok(frames.length >= 3, `${label}: expected multiple bounce frames`);
    for (let i = 1; i < frames.length; i++) {
      assert.ok(
        frames[i] <= frames[i - 1] + 0.01,
        `${label}: bounce stutter/double-bounce at frame ${i}: ${frames[i - 1]} -> ${frames[i]}`
      );
    }
  };

  try {
    // --- Pull #1: hard pull down -> short inertia -> starts bouncing back ---
    let pull1Peak = 0;
    for (const dy of [-45, -95, -135, -120, -85, -55, -32, -22, -15, -10, -7, -5, -4, -3, -2]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      pull1Peak = Math.max(pull1Peak, h.getCurrentY());
    }
    assert.equal(pull1Peak, 120, 'Pull #1 must reach 120px cap');

    // Wait until Bounce #1 is actively returning (mid-bounce ~45-85px)
    const bounce1Frames = [h.getCurrentY()];
    for (let i = 0; i < 14; i++) {
      h.stepFrame(16);
      bounce1Frames.push(h.getCurrentY());
      if (h.getCurrentY() < 85 && h.getCurrentY() > 35) break;
    }
    const caughtY1 = h.getCurrentY();
    assert.ok(caughtY1 > 35 && caughtY1 < 115, `Expected Pull #2 to catch mid-bounce, got ${caughtY1}`);
    assertMonotonicReturnSegment(bounce1Frames, 'Bounce #1');

    // --- Pull #2: arrives mid-bounce after a 110ms finger-reposition pause (+ accidental +1.5px touchdown micro-jitter) ---
    // Tiny +1.5px opposite micro-jitter must NOT teleport caughtY1 to 0!
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: 1.5, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    const afterJitterY = h.getCurrentY();
    assert.ok(afterJitterY > 20, `Opposite micro-jitter must not teleport bounce to 0 (got ${afterJitterY})`);

    // 110ms finger-reposition pause (spring keeps moving smoothly downward during pause)
    h.advanceMs(96);
    const beforePull2Y = h.getCurrentY();
    assert.ok(beforePull2Y > 5 && beforePull2Y < afterJitterY, `Bounce #1 should stay smooth during reposition pause, got ${beforePull2Y}`);

    // Pull #2 starts hard: MUST catch seamlessly on Tick 1 with ZERO drop or jump!
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -75, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    const pull2Tick1Y = h.getCurrentY();
    assert.ok(
      pull2Tick1Y > beforePull2Y + 5,
      `Pull #2 Tick 1 must catch smoothly without stuttering/dropping: ${beforePull2Y} -> ${pull2Tick1Y}`
    );
    let pull2Peak = pull2Tick1Y;
    for (const dy of [-115, -130, -95, -60, -35, -22, -14, -9, -6, -4, -3, -2]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      pull2Peak = Math.max(pull2Peak, h.getCurrentY());
    }
    assert.equal(pull2Peak, 120, 'Pull #2 must reach 120px cap cleanly');

    // Let Bounce #2 begin while OS inertia continues trickling (-2px per frame)
    const bounce2Frames = [h.getCurrentY()];
    for (let i = 0; i < 16; i++) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -2, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      bounce2Frames.push(h.getCurrentY());
      if (h.getCurrentY() < 95 && h.getCurrentY() > 30) break;
    }
    const beforePull3Y = h.getCurrentY();
    assert.ok(beforePull3Y > 30 && beforePull3Y < 115, `Expected Bounce #2 mid-flight before Pull #3, got ${beforePull3Y}`);
    assertMonotonicReturnSegment(bounce2Frames, 'Bounce #2');

    // --- Pull #3: arrives mid-bounce with NO 95ms pause (only 16ms after trickling inertia), sudden fresh hard pull! ---
    // Must catch immediately on Tick 1 without being poisoned by Pull #2!
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -80, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    const pull3Tick1Y = h.getCurrentY();
    assert.ok(
      pull3Tick1Y > beforePull3Y + 5,
      `Pull #3 Tick 1 must catch immediately even without pause: ${beforePull3Y} -> ${pull3Tick1Y}`
    );
    let pull3Peak = pull3Tick1Y;
    for (const dy of [-120, -130, -95, -60, -30, -18, -10, -6, -3, -2]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      pull3Peak = Math.max(pull3Peak, h.getCurrentY());
    }
    assert.equal(pull3Peak, 120, 'Pull #3 must reach 120px cap cleanly');

    // Let Bounce #3 complete all the way to 0 while tiny inertia ticks trickle
    const bounce3Frames = [];
    for (let i = 0; i < 45; i++) {
      if (i < 25) {
        h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -1, deltaMode: 0, cancelable: true, target: h.cardEl });
      }
      h.stepFrame(16);
      bounce3Frames.push(h.getCurrentY());
    }
    assertMonotonicReturnSegment(bounce3Frames, 'Bounce #3');
    assert.equal(h.getCurrentY(), 0, 'Bounce #3 must settle cleanly to exact 0');

    // --- Pull #4: arrives right after Bounce #3 settled while tail was still active ---
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -90, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    assert.ok(h.getCurrentY() > 25, `Pull #4 right after settling must engage immediately on Tick 1, got ${h.getCurrentY()}`);
    h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -125, deltaMode: 0, cancelable: true, target: h.cardEl });
    h.stepFrame(16);
    const pull4Peak = h.getCurrentY();
    assert.ok(pull4Peak > 60, `Pull #4 must stretch smoothly, got ${pull4Peak}`);

    const bounce4Frames = [];
    for (let i = 0; i < 45; i++) {
      h.stepFrame(16);
      bounce4Frames.push(h.getCurrentY());
    }
    assertMonotonicReturnSegment(bounce4Frames, 'Bounce #4');
    assert.equal(h.getCurrentY(), 0, 'Bounce #4 must settle cleanly to exact 0');
    assert.equal(h.listEl.hasAttribute('data-dragging'), false);
    assert.equal(h.pendingRafCount(), 0);

    // Every single frame across all 4 pulls kept DOM words, pills, cards, and WebGL stage locked in unison
    for (const frame of webGlFrames) {
      const expectedDom = frame.y === 0 ? '' : `${frame.y.toFixed(2)}px`;
      assert.equal(frame.domY, expectedDom, `WebGL sync diverged from DOM at t=${frame.t}ms`);
    }
  } finally {
    unregisterSync();
    h.cleanup();
  }
});

test('Rapid back-to-back trackpad pulls before idle bounce reset session cleanly and execute ONE smooth bounce on stop', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  try {
    // Pull #1 (~176ms): hard pull + brief decay
    for (const dy of [-50, -100, -130, -110, -80, -50, -30, -20, -14, -10, -8]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
    }
    assert.equal(h.getCurrentY(), 120);

    // Pull #2 arrives at t ~ 224ms (before Bounce #1 starts) -> resets session window cleanly
    h.advanceMs(48);
    for (const dy of [-60, -110, -135, -115, -90, -70, -55, -45, -40, -35, -30, -25, -20, -18, -16]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
    }
    // Total elapsed > 450ms since Pull #1 started, yet Pull #2 must NOT have been sliced off mid-pull
    assert.equal(h.getCurrentY(), 120, 'Rapid Pull #2 must not be prematurely chopped by Pull #1 max-hold clock');

    // Now input stops -> single smooth monotonic bounce back to 0
    const returnFrames = [];
    for (let i = 0; i < 45; i++) {
      h.stepFrame(16);
      returnFrames.push(h.getCurrentY());
    }
    let returning = false;
    for (let i = 1; i < returnFrames.length; i++) {
      if (!returning && returnFrames[i] < returnFrames[i - 1] - 0.01) returning = true;
      else if (returning) {
        assert.ok(
          returnFrames[i] <= returnFrames[i - 1] + 0.01,
          `Must bounce back monotonically once after rapid double pull: ${returnFrames[i - 1]} -> ${returnFrames[i]}`
        );
      }
    }
    assert.equal(h.getCurrentY(), 0);
    assert.equal(h.pendingRafCount(), 0);
  } finally {
    h.cleanup();
  }
});

test('Extreme 3x coalesced OS inertia spikes and stray late 1px ticks still produce strictly ONE single bounce back', () => {
  const h = createHarness({ viewportHeight: 800, clientHeight: 800, scrollHeight: 1600, scrollTop: 0 });
  try {
    const activePull = [-45, -95, -135, -120, -88, -62];
    const coalesced3xInertia = [
      -60, -18, -17, -50, -15, -14, -42, -12, -11,
      -34, -10, -9, -26, -8, -7, -19, -6, -5,
      -14, -4, -3, -9, -3, -2, -5, -2, -1
    ];

    const ySeries = [];
    for (const dy of [...activePull, ...coalesced3xInertia]) {
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      ySeries.push(h.getCurrentY());
    }

    // Also inject stray late 1px inertia ticks spaced 110ms apart during/after settling
    for (let k = 0; k < 5; k++) {
      for (let f = 0; f < 7; f++) {
        h.stepFrame(16);
        ySeries.push(h.getCurrentY());
      }
      h.scrollEl.dispatch('wheel', { deltaX: 0, deltaY: -1, deltaMode: 0, cancelable: true, target: h.cardEl });
      h.stepFrame(16);
      ySeries.push(h.getCurrentY());
    }

    let phase = 'rising';
    for (let i = 1; i < ySeries.length; i++) {
      const prev = ySeries[i - 1];
      const curr = ySeries[i];
      if (phase === 'rising') {
        if (curr < prev - 0.01) phase = 'returning';
      } else if (phase === 'returning') {
        assert.ok(curr <= prev + 0.01, `3x coalesced inertia caused double bounce at frame ${i}: ${prev} -> ${curr}`);
        if (curr === 0) phase = 'settled';
      } else {
        assert.equal(curr, 0, `Stray late 1px tick caused micro-bounce at frame ${i}: ${curr}`);
      }
    }
    assert.equal(phase, 'settled');
    assert.equal(h.getCurrentY(), 0);
  } finally {
    h.cleanup();
  }
});



