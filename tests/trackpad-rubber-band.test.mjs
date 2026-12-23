import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  attachRubberBandOverscroll,
  createWheelInputClassifier,
  createWheelRubberBandEngine,
  isReducedMotionPreferred
} from '../web/js/rubber-band.js';
import {
  initGlobalHoverWheelScrolling,
  normalizeWheelDelta,
  resolveHorizontalContainerWheelDelta
} from '../web/js/wheel-scroll.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

class MockElement {
  constructor({
    scrollTop = 0,
    scrollLeft = 0,
    scrollHeight = 1400,
    clientHeight = 800,
    scrollWidth = 300,
    clientWidth = 300,
    overflowX = 'visible',
    overflowY = 'visible',
    classes = []
  } = {}) {
    this.scrollTop = scrollTop;
    this.scrollLeft = scrollLeft;
    this.scrollHeight = scrollHeight;
    this.clientHeight = clientHeight;
    this.scrollWidth = scrollWidth;
    this.clientWidth = clientWidth;
    this._overflowX = overflowX;
    this._overflowY = overflowY;
    this.isConnected = true;
    this.parentElement = null;
    this._listeners = new Map();
    this._attrs = new Map();
    this._styleProps = new Map();
    const classSet = new Set(classes);
    this._classSet = classSet;
    this.classList = {
      add(...names) {
        for (const n of names) classSet.add(n);
      },
      remove(...names) {
        for (const n of names) classSet.delete(n);
      },
      contains(name) {
        return classSet.has(name);
      }
    };
    const styleProps = this._styleProps;
    this.style = {
      transform: '',
      setProperty(k, v) {
        styleProps.set(k, String(v));
      },
      removeProperty(k) {
        styleProps.delete(k);
      },
      getPropertyValue(k) {
        return styleProps.get(k) || '';
      }
    };
  }

  setAttribute(k, v) {
    this._attrs.set(k, String(v));
  }

  removeAttribute(k) {
    this._attrs.delete(k);
  }

  getAttribute(k) {
    return this._attrs.has(k) ? this._attrs.get(k) : null;
  }

  hasAttribute(k) {
    return this._attrs.has(k);
  }

  matches(selector) {
    const parts = selector.split(',').map((s) => s.trim());
    for (const part of parts) {
      if (part.startsWith('.') && this._classSet.has(part.slice(1))) {
        return true;
      }
    }
    return false;
  }

  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }

  addEventListener(type, fn, opts) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push({ fn, opts });
  }

  removeEventListener(type, fn) {
    const list = this._listeners.get(type);
    if (!list) return;
    this._listeners.set(
      type,
      list.filter((entry) => entry.fn !== fn)
    );
  }

  listenerCount(type) {
    return (this._listeners.get(type) || []).length;
  }

  listenerOptions(type) {
    return (this._listeners.get(type) || []).map((entry) => entry.opts);
  }

  dispatch(type, event) {
    const list = [...(this._listeners.get(type) || [])];
    for (const entry of list) {
      entry.fn(event);
    }
  }
}

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      listeners.set(
        type,
        list.filter((entry) => entry.fn !== fn)
      );
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
    dispatch(type, event = {}) {
      const list = [...(listeners.get(type) || [])];
      for (const entry of list) {
        entry.fn(event);
      }
    }
  };
}

function createMockWheelEvent({
  deltaY = 0,
  deltaX = 0,
  deltaMode = 0,
  wheelDeltaY,
  shiftKey = false,
  ctrlKey = false,
  cancelable = true,
  target = null
} = {}) {
  const event = {
    deltaY,
    deltaX,
    deltaMode,
    shiftKey,
    ctrlKey,
    cancelable,
    defaultPrevented: false,
    propagationStopped: false,
    target,
    preventDefault() {
      if (this.cancelable) {
        this.defaultPrevented = true;
      }
    },
    stopPropagation() {
      this.propagationStopped = true;
    }
  };
  if (typeof wheelDeltaY === 'number') {
    event.wheelDeltaY = wheelDeltaY;
  }
  return event;
}

function createMockDomEnv({ reducedMotion = false } = {}) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevElement = globalThis.Element;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;

  let nowMs = 1000;
  let rafSeq = 1;
  let timerSeq = 1;
  const rafQueue = new Map();
  const timers = new Map();

  const mockWindow = {
    ...createMockEventTarget(),
    matchMedia(query) {
      return {
        matches: query.includes('prefers-reduced-motion: reduce') ? reducedMotion : false
      };
    },
    getComputedStyle(node) {
      return {
        overflowY: node?._overflowY || 'visible',
        overflowX: node?._overflowX || 'visible'
      };
    }
  };

  const mockDocument = {
    ...createMockEventTarget(),
    hidden: false,
    body: new MockElement(),
    documentElement: new MockElement()
  };

  globalThis.Element = MockElement;
  globalThis.window = mockWindow;
  globalThis.document = mockDocument;
  globalThis.performance = {
    now() {
      return nowMs;
    }
  };
  globalThis.requestAnimationFrame = (cb) => {
    const id = rafSeq++;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  globalThis.setTimeout = (fn, delay = 0) => {
    const id = timerSeq++;
    timers.set(id, { fn, dueAt: nowMs + Math.max(0, Number(delay) || 0) });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timers.delete(id);
  };

  const advanceTimersTo = (targetNow) => {
    while (true) {
      let nextEntry = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.dueAt <= targetNow && (!nextEntry || entry.dueAt < nextEntry.dueAt)) {
          nextEntry = { id, ...entry };
        }
      }
      if (!nextEntry) break;
      timers.delete(nextEntry.id);
      if (nextEntry.dueAt > nowMs) {
        nowMs = nextEntry.dueAt;
      }
      nextEntry.fn();
    }
    if (targetNow > nowMs) {
      nowMs = targetNow;
    }
  };

  return {
    window: mockWindow,
    document: mockDocument,
    setReducedMotion(val) {
      reducedMotion = Boolean(val);
    },
    getNow() {
      return nowMs;
    },
    advance(ms) {
      advanceTimersTo(nowMs + ms);
    },
    pendingRafCount() {
      return rafQueue.size;
    },
    pendingTimerCount() {
      return timers.size;
    },
    stepRaf(stepMs = 16) {
      const targetNow = nowMs + stepMs;
      advanceTimersTo(targetNow);
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) {
        cb(nowMs);
      }
      advanceTimersTo(targetNow);
    },
    flushRafUntilSettled(maxFrames = 120, stepMs = 16) {
      let frames = 0;
      while (rafQueue.size > 0 && frames < maxFrames) {
        this.stepRaf(stepMs);
        frames += 1;
      }
      return frames;
    },
    restore() {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
      if (prevElement === undefined) delete globalThis.Element;
      else globalThis.Element = prevElement;
      if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
      else globalThis.requestAnimationFrame = prevRaf;
      if (prevCancelRaf === undefined) delete globalThis.cancelAnimationFrame;
      else globalThis.cancelAnimationFrame = prevCancelRaf;
      if (prevPerf === undefined) delete globalThis.performance;
      else globalThis.performance = prevPerf;
      if (prevSetTimeout === undefined) delete globalThis.setTimeout;
      else globalThis.setTimeout = prevSetTimeout;
      if (prevClearTimeout === undefined) delete globalThis.clearTimeout;
      else globalThis.clearTimeout = prevClearTimeout;
    }
  };
}

/* ---------- 1. HARD TRACKPAD FLICK + 1.5s OS MOMENTUM TAIL ---------- */

test('Scenario 1: Hard trackpad flick + 1.5s OS momentum tail (with quantized plateaus) releases cleanly and never re-grabs (top & bottom)', () => {
  for (const bound of ['top', 'bottom']) {
    const dir = bound === 'top' ? -1 : 1; // negative delta pulls top (+offset), positive pulls bottom (-offset)
    const expectedSign = bound === 'top' ? 1 : -1;
    const engine = createWheelRubberBandEngine();

    // Realistic macOS/Windows trackpad ramp followed by ~1.5s (90 frames @ 16ms) decaying OS inertia
    // including quantized plateaus (-14, -14, -2, -2, -1, -1)
    const ramp = [15, 35, 60, 85, 90];
    const decay = [
      72, 58, 44, 34, 26, 20, 14, 14, 13, 10, 8, 6, 5, 4, 3, 2, 2, 2, 1.5, 1.5,
      ...Array.from({ length: 70 }, () => 1)
    ];
    const stream = [...ramp, ...decay];

    let t = 0;
    let peakAbsOffset = 0;
    let releaseTs = null;
    let settledTs = null;
    let regrabbedAfterRelease = false;
    let overshotZero = false;
    let absorbedTailCount = 0;

    for (const mag of stream) {
      if (engine.getState().phase === 'releasing') {
        const step = engine.stepSpring(t);
        if (expectedSign * step.offset < -1e-4) {
          overshotZero = true;
        }
        if (step.settled && settledTs === null) {
          settledTs = t;
        }
      }

      const res = engine.onWheel({
        delta: dir * mag,
        isTrackpad: true,
        atStart: bound === 'top',
        atEnd: bound === 'bottom',
        extent: 800,
        now: t
      });

      if (Math.abs(res.offset) > peakAbsOffset) {
        peakAbsOffset = Math.abs(res.offset);
      }
      if (expectedSign * res.offset < -1e-4) {
        overshotZero = true;
      }

      if (releaseTs === null && res.action === 'trigger-release') {
        releaseTs = t;
        assert.equal(res.phase, 'releasing');
        assert.equal(res.startSpring, true);
        assert.equal(res.isDragging, false);
        assert.equal(res.preventDefault, true);
      } else if (releaseTs !== null) {
        if (res.action === 'pull') {
          regrabbedAfterRelease = true;
        }
        if (res.action === 'absorb-tail') {
          absorbedTailCount += 1;
          assert.equal(res.startSpring, false);
          assert.equal(res.stopSpring, false);
          assert.equal(res.preventDefault, true);
        }
      }

      t += 16;
    }

    // Finish stepping spring if still active
    for (let i = 0; i < 60 && engine.getState().phase === 'releasing'; i += 1) {
      const step = engine.stepSpring(t);
      if (expectedSign * step.offset < -1e-4) overshotZero = true;
      if (step.settled && settledTs === null) settledTs = t;
      t += 16;
    }

    const finalState = engine.getState();
    assert.ok(peakAbsOffset >= 40 && peakAbsOffset <= 125, `${bound}: expected plush travel 40..125px, got ${peakAbsOffset.toFixed(2)}`);
    assert.ok(releaseTs !== null && releaseTs <= 250, `${bound}: expected auto-release within 250ms, got ${releaseTs}ms`);
    assert.ok(settledTs !== null, `${bound}: spring must settle cleanly`);
    assert.ok(absorbedTailCount >= 70, `${bound}: expected >=70 absorbed tail ticks, got ${absorbedTailCount}`);
    assert.equal(regrabbedAfterRelease, false, `${bound}: trailing inertia ticks must never re-grab the spring`);
    assert.equal(overshotZero, false, `${bound}: critically damped spring must never overshoot past 0`);
    assert.equal(finalState.phase, 'idle');
    assert.equal(finalState.offset, 0);
    assert.equal(finalState.tailLatch.active, true, `${bound}: tailLatch stays armed through tail ticks`);
  }
});

/* ---------- 2. CONTINUOUS HARD HOLD & ALL 5 RELEASE TRIGGERS ---------- */

test('Scenario 2: Continuous hard holding (40x -120px) releases via max-pull budget/saturation and never pins at max', () => {
  const engine = createWheelRubberBandEngine();
  let t = 0;
  let releaseTs = null;
  let peakOffset = 0;
  let regrabbed = false;

  for (let i = 0; i < 40; i += 1) {
    if (engine.getState().phase === 'releasing') {
      engine.stepSpring(t);
    }
    const res = engine.onWheel({
      delta: -120,
      isTrackpad: true,
      atStart: true,
      atEnd: false,
      extent: 800,
      now: t
    });
    peakOffset = Math.max(peakOffset, res.offset);
    if (releaseTs === null && res.action === 'trigger-release') {
      releaseTs = t;
    } else if (releaseTs !== null && res.action === 'pull') {
      regrabbed = true;
    }
    t += 16;
  }

  for (let i = 0; i < 60 && engine.getState().phase === 'releasing'; i += 1) {
    engine.stepSpring(t);
    t += 16;
  }

  assert.ok(peakOffset >= 75 && peakOffset <= 125, `Expected refined soft-saturated peak ~75..125px, got ${peakOffset.toFixed(2)}`);
  assert.ok(releaseTs !== null && releaseTs <= 220, `Expected automatic release <= 220ms, got ${releaseTs}ms`);
  assert.equal(regrabbed, false, 'Constant hard-hold ticks after release must be absorbed, never re-grabbed');
  assert.equal(engine.getState().phase, 'idle');
  assert.equal(engine.getState().offset, 0);
});

test('Scenario 2b: Micro-tail trigger, peak-saturation hold trigger, hard duration budget, and idle silence trigger all release cleanly', () => {
  // Trigger 2: micro-tail ticks (<= 2.5px once stretched >= 4px for >= 45ms)
  {
    const engine = createWheelRubberBandEngine();
    engine.onWheel({ delta: -24, isTrackpad: true, atStart: true, extent: 800, now: 0 });
    engine.onWheel({ delta: -20, isTrackpad: true, atStart: true, extent: 800, now: 16 });
    engine.onWheel({ delta: -18, isTrackpad: true, atStart: true, extent: 800, now: 32 });
    const res = engine.onWheel({ delta: -2, isTrackpad: true, atStart: true, extent: 800, now: 50 });
    assert.equal(res.action, 'trigger-release');
    assert.equal(res.phase, 'releasing');
    assert.equal(res.startSpring, true);
  }

  // Trigger 3: peak saturation hold (>= 85% maxRaw for >= 90ms without accelerating)
  {
    const engine = createWheelRubberBandEngine({ noAccelBudgetMs: 500 });
    // Small extent=300 => maxRaw = 144, 85% = 122.4
    let t = 0;
    let releaseTs = null;
    for (let i = 0; i < 20; i += 1) {
      const res = engine.onWheel({ delta: -120, isTrackpad: true, atStart: true, extent: 300, now: t });
      if (res.action === 'trigger-release') {
        releaseTs = t;
        break;
      }
      t += 16;
    }
    assert.ok(releaseTs !== null && releaseTs <= 180, `Peak saturation hold should release quickly, got ${releaseTs}ms`);
  }

  // Trigger 4c: maxHardPullDurationMs (480ms) catches continuous accelerating ramps
  {
    const engine = createWheelRubberBandEngine();
    let t = 0;
    let delta = -10;
    let releaseTs = null;
    for (let i = 0; i < 40; i += 1) {
      const res = engine.onWheel({ delta, isTrackpad: true, atStart: true, extent: 800, now: t });
      if (res.action === 'trigger-release') {
        releaseTs = t;
        break;
      }
      delta *= 1.08;
      t += 16;
    }
    assert.ok(releaseTs !== null && releaseTs <= 500, `Hard max pull duration should cap runaway ramps, got ${releaseTs}ms`);
  }

  // Trigger 5: idle silence (60ms trackpad / 95ms mouse)
  {
    const engine = createWheelRubberBandEngine();
    const pullRes = engine.onWheel({ delta: -14, isTrackpad: true, atStart: true, extent: 800, now: 100 });
    assert.equal(pullRes.armIdleTimerMs, 60);
    const rel = engine.onIdleTimeout(160);
    assert.equal(rel.started, true);
    assert.equal(engine.getState().phase, 'releasing');
    assert.equal(engine.getState().tailLatch.active, true);
  }
});

/* ---------- 3. SECOND DELIBERATE PULL & COALESCED TAIL ABSORPTION ---------- */

test('Scenario 3: Tail latch absorbs coalesced inertia frames with zero deadband gap and breaks cleanly on >=130ms pause or sharp re-acceleration', () => {
  // 3A. Coalesced inertia frame inside (1.35 * ref + 4, 1.85 * ref + 10] is absorbed without re-grab
  {
    const engine = createWheelRubberBandEngine();
    engine.onWheel({ delta: -40, isTrackpad: true, atStart: true, extent: 800, now: 0 });
    engine.beginRelease(16, { activateTailLatch: true, refAbsDelta: 10 });
    // ref=10 => absorbThreshold=17.5, breakThreshold=28.5; delta=-22 sits in the middle band
    const coalesced = engine.onWheel({ delta: -22, isTrackpad: true, atStart: true, extent: 800, now: 32 });
    assert.equal(coalesced.action, 'absorb-tail', 'Coalesced frame in middle band must be absorbed, never re-grab');
    assert.equal(coalesced.phase, 'releasing');
    assert.equal(coalesced.stopSpring, false);
    assert.equal(engine.getState().tailLatch.refAbsDelta, 10, 'Coalesced spike must not raise refAbsDelta');

    // Genuine sharp re-acceleration (> 28.5) breaks latch immediately and catches mid-air spring offset
    const stepMid = engine.stepSpring(80);
    assert.ok(stepMid.offset > 0, 'Spring should still be returning mid-air');
    const freshPull = engine.onWheel({ delta: -36, isTrackpad: true, atStart: true, extent: 800, now: 96 });
    assert.equal(freshPull.action, 'pull');
    assert.equal(freshPull.phase, 'pulling');
    assert.equal(freshPull.stopSpring, true);
    assert.equal(freshPull.isDragging, true);
    assert.ok(freshPull.offset > stepMid.offset, 'Fresh pull should seamlessly build on mid-air offset');
  }

  // 3B. Pause >= 130ms after settle breaks tail latch even for a gentle new pull
  {
    const engine = createWheelRubberBandEngine();
    engine.onWheel({ delta: -60, isTrackpad: true, atStart: true, extent: 800, now: 0 });
    engine.beginRelease(16, { activateTailLatch: true, refAbsDelta: 10 });
    const settled = engine.stepSpring(700);
    assert.equal(settled.settled, true);
    assert.equal(engine.getState().offset, 0);
    assert.equal(engine.getState().tailLatch.active, true);

    const secondPull = engine.onWheel({ delta: -8, isTrackpad: true, atStart: true, extent: 800, now: 750 });
    assert.equal(secondPull.action, 'pull');
    assert.equal(secondPull.phase, 'pulling');
    assert.ok(secondPull.offset > 0);
    assert.equal(secondPull.isDragging, true);
  }
});

/* ---------- 4. OPPOSITE-DIRECTION REVERSAL MID-PULL & MID-RELEASE ---------- */

test('Scenario 4: Opposite-direction scroll unwinds cleanly mid-pull and immediately hands off mid-release without trapping native scroll', () => {
  // 4A. Mid-pull opposite unwind -> 0 -> native passthrough
  {
    const engine = createWheelRubberBandEngine();
    const p1 = engine.onWheel({ delta: -80, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 0 });
    assert.equal(p1.action, 'pull');
    assert.ok(p1.offset > 15);

    const u1 = engine.onWheel({ delta: 15, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 16 });
    assert.equal(u1.action, 'unwind');
    assert.equal(u1.preventDefault, true);
    assert.ok(u1.offset > 0 && u1.offset < p1.offset);

    const u2 = engine.onWheel({ delta: 60, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 32 });
    assert.equal(u2.action, 'unwind-zero');
    assert.equal(u2.phase, 'idle');
    assert.equal(u2.offset, 0);

    const nativeScroll = engine.onWheel({ delta: 24, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 48 });
    assert.equal(nativeScroll.action, 'passthrough');
    assert.equal(nativeScroll.handled, false);
    assert.equal(nativeScroll.preventDefault, false);
    assert.equal(nativeScroll.offset, 0);
  }

  // 4B. Mid-release opposite scroll immediately clears latch, snaps 0, and hands off to native scroll
  {
    const engine = createWheelRubberBandEngine();
    engine.onWheel({ delta: -90, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 0 });
    engine.beginRelease(16, { activateTailLatch: true, refAbsDelta: 20 });
    assert.equal(engine.getState().phase, 'releasing');

    const handoff = engine.onWheel({ delta: 14, isTrackpad: true, atStart: true, atEnd: false, extent: 800, now: 32 });
    assert.equal(handoff.action, 'handoff-opposite');
    assert.equal(handoff.handled, false);
    assert.equal(handoff.preventDefault, false);
    assert.equal(handoff.stopSpring, true);
    assert.equal(handoff.phase, 'idle');
    assert.equal(handoff.offset, 0);
    assert.equal(engine.getState().tailLatch.active, false);
  }

  // 4C. Short non-overflowing container (atStart && atEnd) unwinds top pull cleanly before pulling bottom
  {
    const engine = createWheelRubberBandEngine();
    const topPull = engine.onWheel({ delta: -50, isTrackpad: true, atStart: true, atEnd: true, extent: 800, now: 0 });
    assert.ok(topPull.offset > 0);
    const unwind = engine.onWheel({ delta: 80, isTrackpad: true, atStart: true, atEnd: true, extent: 800, now: 16 });
    assert.equal(unwind.action, 'unwind-zero');
    assert.equal(unwind.offset, 0);
    const bottomPull = engine.onWheel({ delta: 50, isTrackpad: true, atStart: true, atEnd: true, extent: 800, now: 32 });
    assert.equal(bottomPull.action, 'pull');
    assert.ok(bottomPull.offset < 0);
  }
});

/* ---------- 5. MOUSE WHEEL, TOUCH DRAG & MOCK-DOM INTEGRATION ---------- */

test('Scenario 5: Discrete mouse wheel, mock-DOM attachRubberBandOverscroll (passive:false, selective preventDefault, data-dragging="1", touch drag) work with zero overshoot', () => {
  const env = createMockDomEnv({ reducedMotion: false });
  const scrollEl = new MockElement({ scrollTop: 200, scrollHeight: 1600, clientHeight: 800 });
  const contentEl = new MockElement();
  contentEl.parentElement = scrollEl;

  let detach = () => {};
  try {
    detach = attachRubberBandOverscroll(scrollEl, contentEl);

    // Must register wheel listener with { passive: false }
    const wheelOpts = scrollEl.listenerOptions('wheel');
    assert.equal(wheelOpts.length, 1);
    assert.equal(wheelOpts[0]?.passive, false);
    assert.equal(contentEl.classList.contains('rubber-band-list'), true);

    // 5A. Mid-list scroll stays 100% native (NO preventDefault, NO transform, NO data-dragging)
    const midEvt = createMockWheelEvent({ deltaY: -30, wheelDeltaY: 90, target: contentEl });
    scrollEl.dispatch('wheel', midEvt);
    assert.equal(midEvt.defaultPrevented, false, 'Mid-list wheel scroll must never call preventDefault()');
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // 5B. Trackpad pull + continuous 1.1s OS inertia tail (through AND past spring settle)
    scrollEl.scrollTop = 0;
    const flickDeltas = [
      -15, -35, -65, -80, -60, -45, -32, -20, -10, -4, -2,
      ...Array.from({ length: 55 }, () => -1)
    ];
    let sawDraggingDuringPull = false;
    let sawTransform = false;
    let settledDuringTail = false;
    let regrabbedAfterSettle = false;

    for (const dy of flickDeltas) {
      if (env.pendingRafCount() > 0) {
        env.stepRaf(16);
      } else {
        env.advance(16);
      }
      if (sawTransform && contentEl.style.transform === '' && env.pendingRafCount() === 0) {
        settledDuringTail = true;
      }
      const ev = createMockWheelEvent({ deltaY: dy, wheelDeltaY: -dy * 3, target: contentEl });
      scrollEl.dispatch('wheel', ev);
      assert.equal(ev.defaultPrevented, true, 'Boundary trackpad pull/tail must preventDefault() to stop native bounce');
      if (contentEl.getAttribute('data-dragging') === '1') {
        sawDraggingDuringPull = true;
      }
      if (contentEl.style.transform.startsWith('translate3d(0, ')) {
        sawTransform = true;
        if (settledDuringTail) {
          regrabbedAfterSettle = true;
        }
      }
    }
    assert.equal(sawDraggingDuringPull, true, 'Must set data-dragging="1" while actively pulling');
    assert.equal(sawTransform, true, 'Must apply translate3d transform during overscroll');
    assert.equal(settledDuringTail, true, 'Spring must settle cleanly to 0 even while 1px inertia ticks keep arriving');
    assert.equal(regrabbedAfterSettle, false, 'Trailing 1px inertia ticks after settle must never re-stretch');
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.classList.contains('is-overscrolling'), false);
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // 5C. Discrete mouse wheel (DOM_DELTA_LINE & 120-detent) after pause stretches and releases via 95ms timer
    env.advance(400);
    const mouseLineEvt = createMockWheelEvent({ deltaMode: 1, deltaY: -3, target: contentEl });
    scrollEl.dispatch('wheel', mouseLineEvt);
    assert.equal(mouseLineEvt.defaultPrevented, true);
    assert.match(contentEl.style.transform, /^translate3d\(0, \d+\.\d{2}px, 0\)$/);
    assert.equal(contentEl.getAttribute('data-dragging'), '1');

    // Fire 95ms discrete mouse settle timer -> launches Android release spring
    env.advance(100);
    assert.equal(contentEl.getAttribute('data-dragging'), null);
    assert.ok(env.pendingRafCount() > 0, 'Mouse wheel idle timer should launch release spring');
    const mouseFrames = env.flushRafUntilSettled(120, 16);
    assert.ok(mouseFrames > 0 && mouseFrames < 80);
    assert.equal(contentEl.style.transform, '');

    // Windows/Chromium discrete mouse detent (deltaMode=0, deltaY=-100, wheelDeltaY=120)
    env.advance(300);
    const mouseDetentEvt = createMockWheelEvent({ deltaMode: 0, deltaY: -100, wheelDeltaY: 120, target: contentEl });
    scrollEl.dispatch('wheel', mouseDetentEvt);
    assert.equal(mouseDetentEvt.defaultPrevented, true);
    assert.match(contentEl.style.transform, /^translate3d\(0, \d+\.\d{2}px, 0\)$/);
    env.advance(100);
    env.flushRafUntilSettled(120, 16);
    assert.equal(contentEl.style.transform, '');

    // 5D. Touch drag sets data-dragging="1", prevents default, springs back cleanly with zero overshoot
    let touchPrevented = false;
    scrollEl.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: contentEl });
    env.advance(16);
    scrollEl.dispatch('touchmove', {
      touches: [{ clientX: 100, clientY: 280 }],
      cancelable: true,
      preventDefault() {
        touchPrevented = true;
      }
    });
    assert.equal(touchPrevented, true);
    assert.equal(contentEl.getAttribute('data-dragging'), '1');
    assert.match(contentEl.style.transform, /^translate3d\(0, \d+\.\d{2}px, 0\)$/);

    scrollEl.dispatch('touchend', {});
    assert.equal(contentEl.getAttribute('data-dragging'), null);
    while (env.pendingRafCount() > 0) {
      env.stepRaf(16);
      if (contentEl.style.transform) {
        const m = contentEl.style.transform.match(/translate3d\(0, (-?\d+\.\d+)px, 0\)/);
        assert.ok(m && Number(m[1]) >= 0, `Touch spring overshot past 0: ${contentEl.style.transform}`);
      }
    }
    assert.equal(contentEl.style.transform, '');
  } finally {
    detach();
    env.restore();
  }
});

/* ---------- 6. REDUCED MOTION, FAILSAFES, HORIZONTAL WHEEL-SCROLL & WIRING ---------- */

test('Scenario 6: Reduced motion, blur/visibilitychange/scroll-drift/watchdog failsafes, horizontal wheel-scroll runtime & repo wiring', () => {
  // 6A. Pure engine reducedMotion produces zero offset and preventDefault: false
  {
    const engine = createWheelRubberBandEngine();
    const res = engine.onWheel({
      delta: -80,
      isTrackpad: true,
      atStart: true,
      extent: 800,
      now: 0,
      reducedMotion: true
    });
    assert.equal(res.offset, 0);
    assert.equal(res.handled, false);
    assert.equal(res.preventDefault, false);
    assert.equal(res.action, 'reduced-motion');
  }

  // 6B. Mock-DOM reducedMotion + blur + visibilitychange + scroll-drift + watchdog + destroy cleanup
  const env = createMockDomEnv({ reducedMotion: true });
  const scrollEl = new MockElement({ scrollTop: 0, scrollHeight: 1600, clientHeight: 800 });
  const contentEl = new MockElement();
  contentEl.parentElement = scrollEl;
  let detach = () => {};
  try {
    detach = attachRubberBandOverscroll(scrollEl, contentEl);
    assert.equal(isReducedMotionPreferred(), true);

    const rmEvt = createMockWheelEvent({ deltaY: -40, wheelDeltaY: 120, target: contentEl });
    scrollEl.dispatch('wheel', rmEvt);
    assert.equal(rmEvt.defaultPrevented, false);
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // Disable reduced motion and verify blur failsafe resets immediately
    env.setReducedMotion(false);
    scrollEl.dispatch('wheel', createMockWheelEvent({ deltaY: -25, wheelDeltaY: 75, target: contentEl }));
    assert.notEqual(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), '1');
    env.window.dispatch('blur');
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // Verify visibilitychange (document.hidden = true) failsafe resets immediately
    env.advance(200);
    scrollEl.dispatch('wheel', createMockWheelEvent({ deltaY: -25, wheelDeltaY: 75, target: contentEl }));
    assert.notEqual(contentEl.style.transform, '');
    env.document.hidden = true;
    env.document.dispatch('visibilitychange');
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), null);
    env.document.hidden = false;

    // Verify mid-container scroll drift failsafe resets immediately
    env.advance(200);
    scrollEl.dispatch('wheel', createMockWheelEvent({ deltaY: -25, wheelDeltaY: 75, target: contentEl }));
    assert.notEqual(contentEl.style.transform, '');
    scrollEl.scrollTop = 45;
    scrollEl.dispatch('scroll');
    assert.equal(contentEl.style.transform, '');
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // Verify spring backup timer (1350ms) resets even if rAF is completely throttled/suspended
    scrollEl.scrollTop = 0;
    env.advance(200);
    scrollEl.dispatch('wheel', createMockWheelEvent({ deltaY: -25, wheelDeltaY: 75, target: contentEl }));
    assert.notEqual(contentEl.style.transform, '');
    // Advance past 60ms idle timer (launches rAF spring) + 1350ms backup timer WITHOUT stepping rAF
    env.advance(1500);
    assert.equal(contentEl.style.transform, '', '1350ms spring backup timer must guarantee zero stranded transform if rAF stalls');
    assert.equal(contentEl.getAttribute('data-dragging'), null);

    // Verify destroy removes ALL attached listeners cleanly
    detach();
    detach = () => {};
    assert.equal(scrollEl.listenerCount('wheel'), 0);
    assert.equal(scrollEl.listenerCount('scroll'), 0);
    assert.equal(scrollEl.listenerCount('touchstart'), 0);
    assert.equal(scrollEl.listenerCount('touchmove'), 0);
    assert.equal(scrollEl.listenerCount('touchend'), 0);
    assert.equal(scrollEl.listenerCount('touchcancel'), 0);
    assert.equal(env.window.listenerCount('blur'), 0);
    assert.equal(env.document.listenerCount('visibilitychange'), 0);

    // 6C. Live wheel-scroll.js horizontal .chip-scroll trackpad rubber-band + global blur failsafe + reduced-motion containment
    initGlobalHoverWheelScrolling();
    const chipRow = new MockElement({
      scrollLeft: 0,
      scrollWidth: 680,
      clientWidth: 320,
      overflowX: 'auto',
      classes: ['chip-scroll']
    });
    const chipBtn = new MockElement({ classes: ['chip'] });
    chipBtn.parentElement = chipRow;
    chipRow.parentElement = env.document.body;

    // Horizontal trackpad flick past left edge stretches --h-rb-x, auto-releases, settles cleanly through 1px tail
    const hStream = [-16, -34, -52, -40, -28, -18, -10, -4, -2, ...Array.from({ length: 45 }, () => -1)];
    let hSawStretch = false;
    let hSettledDuringTail = false;
    let hRegrabbed = false;
    for (const dx of hStream) {
      if (env.pendingRafCount() > 0) env.stepRaf(16);
      else env.advance(16);
      if (hSawStretch && !chipRow.classList.contains('h-rb-active') && env.pendingRafCount() === 0) {
        hSettledDuringTail = true;
      }
      const ev = createMockWheelEvent({ deltaX: dx, deltaY: 0, target: chipBtn });
      env.window.dispatch('wheel', ev);
      assert.equal(ev.defaultPrevented, true, 'Horizontal boundary overscroll/tail must prevent vertical page leak');
      assert.equal(ev.propagationStopped, true);
      if (chipRow.classList.contains('h-rb-active')) {
        hSawStretch = true;
        if (hSettledDuringTail) hRegrabbed = true;
      }
    }
    assert.equal(hSawStretch, true, 'Trackpad horizontal flick at left edge must stretch --h-rb-x');
    assert.equal(hSettledDuringTail, true, 'Horizontal trackpad spring must settle during trailing 1px tail');
    assert.equal(hRegrabbed, false, 'Horizontal tail ticks must never re-grab');
    assert.equal(chipRow.style.getPropertyValue('--h-rb-x'), '');

    // Global blur failsafe snaps active horizontal rubber-band back to 0 without per-container window listeners
    env.advance(250);
    env.window.dispatch('wheel', createMockWheelEvent({ deltaX: -28, deltaY: 0, target: chipBtn }));
    assert.equal(chipRow.classList.contains('h-rb-active'), true);
    assert.notEqual(chipRow.style.getPropertyValue('--h-rb-x'), '');
    env.window.dispatch('blur');
    assert.equal(chipRow.classList.contains('h-rb-active'), false);
    assert.equal(chipRow.style.getPropertyValue('--h-rb-x'), '');

    // Reduced-motion on horizontal strip keeps zero transform while still containing boundary scroll
    env.setReducedMotion(true);
    env.advance(250);
    const hRmEvt = createMockWheelEvent({ deltaX: -24, deltaY: 0, target: chipBtn });
    env.window.dispatch('wheel', hRmEvt);
    assert.equal(hRmEvt.defaultPrevented, true, 'Reduced-motion horizontal boundary still prevents vertical page scroll leak');
    assert.equal(chipRow.classList.contains('h-rb-active'), false);
    assert.equal(chipRow.style.getPropertyValue('--h-rb-x'), '');
  } finally {
    detach();
    env.restore();
  }

  // 6D. Cross-file wiring & architectural contracts
  const wheelScrollJs = readRepoFile('web/js/wheel-scroll.js');
  const appJs = readRepoFile('web/js/app.js');
  const sampleDemoJs = readRepoFile('web/js/sample-demo.js');
  const stylesCss = readRepoFile('web/styles.css');
  const indexHtml = readRepoFile('web/index.html');

  assert.match(wheelScrollJs, /createWheelRubberBandEngine[\s\S]*?from '\.\/rubber-band\.js\?v=1'/);
  assert.match(wheelScrollJs, /activeHorizontalRubberBands\s*=\s*new Set\(\)/);
  assert.match(wheelScrollJs, /window\.addEventListener\('blur',\s*resetActiveHorizontalRubberBands\)/);
  assert.doesNotMatch(wheelScrollJs, /Trackpad scrolling gets normal horizontal scrolling with NO rubber-band/);

  assert.match(appJs, /appRoot\.querySelector\('\.note-detail-overlay:not\(\.closing\)'\)/);
  assert.match(appJs, /detailOverlay\.querySelector\('\.note-detail-scroll'\)/);
  assert.match(appJs, /detailOverlay\.querySelector\('\.note-detail-content'\)/);
  assert.match(appJs, /if \(state\.demoMode\)\s*\{\s*detachActiveRubberBands\(\);/);
  assert.match(appJs, /if \(state\.showLanding \|\| !state\.user\)\s*\{\s*detachActiveRubberBands\(\);/);

  assert.match(sampleDemoJs, /import \{ attachRubberBandOverscroll \} from '\.\/rubber-band\.js\?v=1';/);
  assert.match(sampleDemoJs, /activeDemoRubberBandDetach\s*=\s*attachRubberBandOverscroll\(main,\s*mainStack\);/);
  assert.match(sampleDemoJs, /detachDemoRubberBand\(\)/);

  const noteDetailScrollRule = stylesCss.match(/\.note-detail-scroll\s*\{[\s\S]*?\}/);
  assert.ok(noteDetailScrollRule, '.note-detail-scroll CSS rule must exist');
  assert.match(noteDetailScrollRule[0], /overscroll-behavior-y:\s*none;/);

  assert.doesNotMatch(indexHtml, /rubber-band\.js/);
  assert.equal(typeof createWheelInputClassifier, 'function');
  assert.equal(typeof normalizeWheelDelta, 'function');
  assert.equal(typeof resolveHorizontalContainerWheelDelta, 'function');
});
