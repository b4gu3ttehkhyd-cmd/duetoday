/**
 * Smooth, proportional, capped mouse-wheel & trackpad scrolling for DueToday Web:
 * - Normalises wheel deltas across pixel / line / page modes and mouse wheels vs trackpads.
 * - Caps per-event travel and smooth-animation lead so a single scroll never jumps to start/end.
 * - Uses critically damped exponential animation (no snapping, no spring overshoot).
 * - Releases the wheel at boundaries so normal page scrolling is never trapped.
 * - Preserves touch, pointer drag, keyboard, and native scrollbar interactions.
 */

import {
  ANDROID_SPRINGS,
  RUBBER_BAND_CONSTANTS,
  computeRubberBandOffset,
  evaluateSpringAtTime,
  invertRubberBandOffset
} from './android-springs.js?v=1';
import {
  createWheelInputClassifier,
  createWheelRubberBandEngine
} from './rubber-band.js?v=2';

const LINE_DELTA_PX = 24;
const PAGE_DELTA_PX = 120;

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Extracts and normalises wheel delta to pixel-equivalent units for the requested axis.
 * - axis === 'y': uses vertical deltaY; ignores predominantly horizontal gestures.
 * - axis === 'x': ONLY consumes genuinely horizontal gestures (|deltaX| > |deltaY|) or
 *   explicit Shift+wheel so normal vertical page scrolling is NEVER trapped by horizontal
 *   chip strips, segmented controls, or sliders.
 * - Always ignores pinch-zoom gestures (ctrlKey === true).
 */
export function normalizeWheelDelta(e, axis = 'y') {
  if (!e || e.ctrlKey) return 0;
  const dx = Number(e.deltaX) || 0;
  const dy = Number(e.deltaY) || 0;

  let raw = 0;
  if (axis === 'x') {
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= 0.5) {
      raw = dx;
    } else if (e.shiftKey && Math.abs(dy) >= 0.5) {
      raw = dy;
    } else {
      return 0;
    }
  } else {
    if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dy) < 4) {
      return 0;
    }
    raw = dy;
  }

  if (Math.abs(raw) < 0.01) return 0;

  const mode = Number(e.deltaMode) || 0;
  const scale = mode === 1 ? LINE_DELTA_PX : mode === 2 ? PAGE_DELTA_PX : 1;
  return raw * scale;
}

/**
 * Resolves wheel delta for a horizontal slider, bar, or pill/scroll container:
 * - Genuine horizontal swipe (|deltaX| > |deltaY|) or Shift+wheel always takes priority.
 * - Vertical wheel scrolling (deltaY) also drives horizontal movement (down = right/next,
 *   up = left/previous) for both mouse wheels and trackpads.
 * - Boundary checks in each handler release vertical scrolling at start/end so page scrolling
 *   is never trapped when already at the end in that direction.
 */
export function resolveHorizontalContainerWheelDelta(e, _isTrackpad = false) {
  if (!e || e.ctrlKey) return 0;
  const directX = normalizeWheelDelta(e, 'x');
  if (directX) return directX;
  return normalizeWheelDelta(e, 'y');
}

/**
 * Compresses large wheel deltas smoothly while keeping small trackpad deltas 1:1 proportional,
 * and enforces a strict per-event ceiling so one wheel tick can never overshoot or jump to an end.
 */
export function compressWheelDelta(px, { softKnee = 28, maxDelta = 64 } = {}) {
  const abs = Math.abs(px);
  if (abs < 0.01) return 0;
  if (abs <= softKnee) return px;
  const excess = abs - softKnee;
  const headroom = Math.max(1, maxDelta - softKnee);
  const compressed = softKnee + headroom * (excess / (excess + headroom * 1.5));
  return Math.sign(px) * Math.min(maxDelta, compressed);
}

/**
 * Computes a bounded proportional step (in segment units) for a discrete/glass slider
 * from a single wheel event.
 * - Small trackpad tick (~10px) -> ~0.12 segments (small, smooth proportional movement)
 * - Standard mouse wheel notch (100-120px) -> ~0.58-0.61 segments (smoothly advances 1 item)
 * - Huge flick (500px+) -> hard-capped at maxEventFrac (0.62 segments; never skips multiple items)
 */
export function computeSliderWheelStepFraction(
  normalizedPx,
  { softKnee = 28, maxDelta = 64, stepPxRef = 82, maxEventFrac = 0.62 } = {}
) {
  const compressed = compressWheelDelta(normalizedPx, { softKnee, maxDelta });
  if (!compressed) return 0;
  const frac = compressed / Math.max(1, stepPxRef);
  return Math.max(-maxEventFrac, Math.min(maxEventFrac, frac));
}

/**
 * Computes a bounded proportional pixel step for continuous horizontal scroll containers.
 * Scales down automatically on narrow overflows so even short strips never jump to start/end
 * from a single wheel tick.
 */
export function computeScrollWheelStepPx(
  normalizedPx,
  maxScroll,
  { softKnee = 28, maxDelta = 64, gain = 0.85, hardCapPx = 52 } = {}
) {
  if (maxScroll <= 0) return 0;
  const compressed = compressWheelDelta(normalizedPx, { softKnee, maxDelta });
  if (!compressed) return 0;
  const effectiveCap = Math.min(hardCapPx, Math.max(20, maxScroll * 0.34));
  const scaled = compressed * gain;
  return Math.max(-effectiveCap, Math.min(effectiveCap, scaled));
}

/**
 * Computes a bounded proportional value step for native <input type="range"> controls.
 */
export function computeRangeWheelStepValue(
  normalizedPx,
  min,
  max,
  step,
  { softKnee = 28, maxDelta = 64, maxRangeFraction = 0.045 } = {}
) {
  const span = max - min;
  if (!(span > 0)) return 0;
  const compressed = compressWheelDelta(normalizedPx, { softKnee, maxDelta });
  if (!compressed) return 0;
  const baseStep = Number.isFinite(step) && step > 0 ? step : span / 100;
  const capVal = Math.max(baseStep, span * maxRangeFraction);
  return (compressed / maxDelta) * capVal;
}

/**
 * Critically damped exponential step toward target with an optional max speed limit
 * (guarantees smooth deceleration with zero overshoot).
 */
export function stepCriticallyDamped(current, target, dtSeconds, lambda = 13, maxSpeedPerSec = Infinity) {
  const diff = target - current;
  if (Math.abs(diff) < 0.001) return target;
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const alpha = 1 - Math.exp(-lambda * dt);
  let delta = diff * alpha;
  if (Number.isFinite(maxSpeedPerSec) && maxSpeedPerSec > 0) {
    const maxStep = maxSpeedPerSec * dt;
    if (Math.abs(delta) > maxStep) {
      delta = Math.sign(delta) * maxStep;
    }
  }
  const next = current + delta;
  if ((diff > 0 && next > target) || (diff < 0 && next < target)) {
    return target;
  }
  return next;
}

function quantizeToStep(value, min, max, step) {
  const clamped = Math.max(min, Math.min(max, value));
  if (!Number.isFinite(step) || step <= 0) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  const decimals = (String(step).split('.')[1] || '').length;
  const rounded = decimals > 0 ? Number(snapped.toFixed(decimals)) : Math.round(snapped);
  return Math.max(min, Math.min(max, rounded));
}

/* ============================================================================
 * GLOBAL HOVER-WHEEL CONTROLLER FOR:
 * 1. Native <input type="range"> sliders
 * 2. Non-Liquid-Glass horizontal segmented tab bars (.admin-seg-tabs, .segmented)
 * 3. Every horizontal scroll container (.chip-scroll, .theme-preset-strip, or any
 *    element with overflow-x: auto|scroll and horizontal overflow)
 * ============================================================================ */

let globalHoverWheelBound = false;
const scrollAnimMap = new WeakMap();
const rangeAnimMap = new WeakMap();
const segWheelStateMap = new WeakMap();

function cancelScrollAnim(node) {
  const state = scrollAnimMap.get(node);
  if (!state) return;
  if (state.raf) {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
  }
  scrollAnimMap.delete(node);
}

function cancelRangeAnim(input) {
  const state = rangeAnimMap.get(input);
  if (!state) return;
  if (state.raf) {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
  }
  if (state.commitTimer) {
    clearTimeout(state.commitTimer);
    state.commitTimer = 0;
  }
  rangeAnimMap.delete(input);
}

function bindScrollCancelListeners(node) {
  if (node._dtWheelCancelBound) return;
  node._dtWheelCancelBound = true;
  const cancel = () => cancelScrollAnim(node);
  node.addEventListener('pointerdown', cancel, { passive: true });
  node.addEventListener('touchstart', cancel, { passive: true });
  node.addEventListener('keydown', cancel, { passive: true });
}

function bindRangeCancelListeners(input) {
  if (input._dtWheelCancelBound) return;
  input._dtWheelCancelBound = true;
  const cancel = () => cancelRangeAnim(input);
  input.addEventListener('pointerdown', cancel, { passive: true });
  input.addEventListener('touchstart', cancel, { passive: true });
  input.addEventListener('keydown', cancel, { passive: true });
}

function handleRangeInputWheel(input, e, isTrackpad = false) {
  if (input.disabled || input.readOnly) return false;
  const normPx = resolveHorizontalContainerWheelDelta(e, isTrackpad);
  if (!normPx) return false;

  const min = input.min !== '' && Number.isFinite(Number(input.min)) ? Number(input.min) : 0;
  const max = input.max !== '' && Number.isFinite(Number(input.max)) ? Number(input.max) : 100;
  if (!(max > min)) return false;

  const rawStep = input.step && input.step !== 'any' ? Number(input.step) : NaN;
  const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : 1;
  const currentDomVal = Number.isFinite(Number(input.value)) ? Number(input.value) : min;
  const existing = rangeAnimMap.get(input);
  const effectivePos = existing ? existing.current : currentDomVal;
  const effectiveTarget = existing ? existing.target : currentDomVal;

  // Keep scrolling over a horizontal range slider from scrolling the page underneath at min/max
  if (normPx > 0 && effectivePos >= max - 1e-6 && effectiveTarget >= max - 1e-6) {
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  if (normPx < 0 && effectivePos <= min + 1e-6 && effectiveTarget <= min + 1e-6) {
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  e.preventDefault();
  e.stopPropagation();

  const span = max - min;
  const deltaVal = computeRangeWheelStepValue(normPx, min, max, step);
  if (!deltaVal) return true;

  if (prefersReducedMotion()) {
    const nextVal = quantizeToStep(currentDomVal + deltaVal, min, max, step);
    if (nextVal !== currentDomVal) {
      input.value = String(nextVal);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }

  bindRangeCancelListeners(input);

  let state = existing;
  if (!state) {
    state = {
      current: currentDomVal,
      target: currentDomVal,
      lastDispatched: currentDomVal,
      lastTs: performance.now(),
      raf: 0,
      commitTimer: 0
    };
    rangeAnimMap.set(input, state);
  }

  // Clamp lead distance so rapid inertia ticks stay gentle & proportional
  const maxLead = Math.max(step * 2, span * 0.08);
  const unclampedTarget = state.target + deltaVal;
  const leadClamped = Math.max(
    state.current - maxLead,
    Math.min(state.current + maxLead, unclampedTarget)
  );
  state.target = Math.max(min, Math.min(max, leadClamped));

  // Ensure a small intentional scroll that moves at least half a step actually registers
  if (Math.abs(state.target - state.current) < step * 0.5 && Math.abs(normPx) >= 24) {
    state.target = Math.max(min, Math.min(max, state.current + Math.sign(deltaVal) * step));
  }

  if (state.commitTimer) {
    clearTimeout(state.commitTimer);
  }
  state.commitTimer = setTimeout(() => {
    const s = rangeAnimMap.get(input);
    if (!s) return;
    s.commitTimer = 0;
    if (!s.raf) {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      rangeAnimMap.delete(input);
    }
  }, 190);

  const maxSpeedPerSec = Math.max(step * 18, span * 0.55);

  const tick = (now) => {
    const s = rangeAnimMap.get(input);
    if (!s || !input.isConnected) {
      if (s && s.commitTimer) clearTimeout(s.commitTimer);
      rangeAnimMap.delete(input);
      return;
    }
    s.raf = 0;
    const dt = (now - s.lastTs) / 1000;
    s.lastTs = now;

    s.current = stepCriticallyDamped(s.current, s.target, dt, 15, maxSpeedPerSec);
    const quantized = quantizeToStep(s.current, min, max, step);
    if (quantized !== s.lastDispatched) {
      s.lastDispatched = quantized;
      input.value = String(quantized);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    if (Math.abs(s.target - s.current) > step * 0.08) {
      s.raf = requestAnimationFrame(tick);
    } else {
      s.current = s.target;
      const finalVal = quantizeToStep(s.current, min, max, step);
      if (finalVal !== s.lastDispatched) {
        s.lastDispatched = finalVal;
        input.value = String(finalVal);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (!s.commitTimer) {
        input.dispatchEvent(new Event('change', { bubbles: true }));
        rangeAnimMap.delete(input);
      }
    }
  };

  if (!state.raf) {
    state.lastTs = performance.now();
    state.raf = requestAnimationFrame(tick);
  }
  return true;
}

function handlePlainSegmentedWheel(container, e, isTrackpad = false) {
  const buttons = Array.from(container.querySelectorAll(':scope > button')).filter(
    (b) => !b.disabled && b.offsetParent !== null
  );
  if (buttons.length < 2) return false;

  const activeIdx = buttons.findIndex(
    (b) =>
      b.classList.contains('active') ||
      b.classList.contains('selected') ||
      b.classList.contains('is-active') ||
      b.getAttribute('aria-selected') === 'true'
  );
  if (activeIdx < 0) return false;

  const normPx = resolveHorizontalContainerWheelDelta(e, isTrackpad);
  if (!normPx) return false;

  // Keep scrolling over a horizontal segmented slider from scrolling the page underneath at start/end
  if (normPx > 0 && activeIdx >= buttons.length - 1) {
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  if (normPx < 0 && activeIdx <= 0) {
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  e.preventDefault();
  e.stopPropagation();

  const compressed = compressWheelDelta(normPx, { softKnee: 28, maxDelta: 64 });
  const now = performance.now();
  let st = segWheelStateMap.get(container);
  if (!st) {
    st = { accum: 0, lastStepAt: 0, resetTimer: 0 };
    segWheelStateMap.set(container, st);
  }
  if ((st.accum > 0 && compressed < 0) || (st.accum < 0 && compressed > 0)) {
    st.accum = 0;
  }
  st.accum += compressed;
  if (st.resetTimer) clearTimeout(st.resetTimer);
  st.resetTimer = setTimeout(() => {
    st.accum = 0;
    st.resetTimer = 0;
  }, 220);

  const THRESHOLD = 40;
  const COOLDOWN_MS = 260;
  if (Math.abs(st.accum) < THRESHOLD) return true;
  if (now - st.lastStepAt < COOLDOWN_MS) {
    st.accum = 0;
    return true;
  }

  const dir = st.accum > 0 ? 1 : -1;
  st.accum = 0;
  st.lastStepAt = now;

  const nextIdx = Math.max(0, Math.min(buttons.length - 1, activeIdx + dir));
  if (nextIdx !== activeIdx && buttons[nextIdx]) {
    buttons[nextIdx].click();
  }
  return true;
}

const hRubberBandMap = new WeakMap();
const hSuppressClickUntilMap = new WeakMap();
const activeHorizontalRubberBands = new Set();

function getOrCreateHorizontalRubberBand(container) {
  let rb = hRubberBandMap.get(container);
  if (rb) return rb;

  let offset = 0;
  let velocity = 0;
  let rawPull = 0;
  let springRaf = 0;
  let springMode = 'none'; // 'none' | 'manual' | 'wheel'
  let springStartTs = 0;
  let springStartOffset = 0;
  let springStartVel = 0;
  let wheelSettleTimer = null;
  let watchdogTimer = null;
  let springBackupTimer = null;

  const wheelEngine = createWheelRubberBandEngine({
    maxRawCap: 200,
    maxRawExtentRatio: 0.48,
    maxImpulse: 56
  });

  const applyTransform = (val) => {
    offset = val;
    if (Math.abs(val) < 0.08) {
      offset = 0;
      container.classList.remove('h-rb-active');
      container.style.removeProperty('--h-rb-x');
      if (rb) activeHorizontalRubberBands.delete(rb);
      return;
    }
    container.classList.add('h-rb-active');
    container.style.setProperty('--h-rb-x', `${val.toFixed(2)}px`);
    if (rb) activeHorizontalRubberBands.add(rb);
  };

  const clearSpringBackupTimer = () => {
    if (springBackupTimer) {
      clearTimeout(springBackupTimer);
      springBackupTimer = null;
    }
  };

  const stopSpring = () => {
    if (springRaf) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(springRaf);
      }
      springRaf = 0;
    }
    springMode = 'none';
    clearSpringBackupTimer();
  };

  const clearWheelTimer = () => {
    if (wheelSettleTimer) {
      clearTimeout(wheelSettleTimer);
      wheelSettleTimer = null;
    }
  };

  const clearWatchdog = () => {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const snapZero = () => {
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    wheelEngine.reset({ clearTail: true });
    rawPull = 0;
    velocity = 0;
    applyTransform(0);
  };

  const armSpringBackupTimer = () => {
    clearSpringBackupTimer();
    springBackupTimer = setTimeout(() => {
      springBackupTimer = null;
      if (Math.abs(offset) > 0.08 || springRaf) {
        snapZero();
      }
    }, 1350);
  };

  const releaseSpring = () => {
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    wheelEngine.reset({ clearTail: true });
    if (Math.abs(offset) < 0.1 || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      snapZero();
      return;
    }
    springMode = 'manual';
    springStartTs = performance.now();
    springStartOffset = offset;
    springStartVel = Math.max(-1400, Math.min(1400, velocity * 0.35));
    rawPull = 0;
    armSpringBackupTimer();

    const tick = (now) => {
      if (springMode !== 'manual') return;
      if (!container.isConnected) {
        stopSpring();
        if (rb) activeHorizontalRubberBands.delete(rb);
        return;
      }
      const elapsedSec = Math.max(0, (now - springStartTs) / 1000);
      const sample = evaluateSpringAtTime({
        initialValue: springStartOffset,
        targetValue: 0,
        initialVelocity: springStartVel,
        timeSeconds: elapsedSec,
        stiffness: ANDROID_SPRINGS.rubberBandRelease.stiffness,
        damping: ANDROID_SPRINGS.rubberBandRelease.damping,
        mass: 1
      });
      const crossedZero =
        (springStartOffset > 0 && sample.value < 0) ||
        (springStartOffset < 0 && sample.value > 0);
      if (
        crossedZero ||
        elapsedSec > 1.2 ||
        (Math.abs(sample.value) <= RUBBER_BAND_CONSTANTS.SETTLE_EPSILON_PX &&
          Math.abs(sample.velocity) <= RUBBER_BAND_CONSTANTS.SETTLE_VELOCITY_EPSILON)
      ) {
        springRaf = 0;
        springMode = 'none';
        clearSpringBackupTimer();
        velocity = 0;
        applyTransform(0);
        return;
      }
      velocity = sample.velocity;
      applyTransform(sample.value);
      springRaf = requestAnimationFrame(tick);
    };

    springRaf = requestAnimationFrame(tick);
  };

  const startWheelReleaseSpring = () => {
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    const engineState = wheelEngine.getState();
    if (
      engineState.phase !== 'releasing' ||
      Math.abs(engineState.offset) < 0.1 ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      wheelEngine.stepSpring(performance.now(), { reducedMotion: true });
      rawPull = 0;
      velocity = 0;
      applyTransform(0);
      return;
    }

    springMode = 'wheel';
    armSpringBackupTimer();

    const tick = (now) => {
      if (springMode !== 'wheel') return;
      if (!container.isConnected) {
        stopSpring();
        wheelEngine.reset({ clearTail: true });
        if (rb) activeHorizontalRubberBands.delete(rb);
        return;
      }
      const step = wheelEngine.stepSpring(now, { reducedMotion: prefersReducedMotion() });
      velocity = step.velocity;
      rawPull = 0;
      if (step.settled) {
        springRaf = 0;
        springMode = 'none';
        clearSpringBackupTimer();
        applyTransform(0);
        return;
      }
      applyTransform(step.offset);
      springRaf = requestAnimationFrame(tick);
    };

    springRaf = requestAnimationFrame(tick);
  };

  const armWheelIdleTimer = (delayMs) => {
    clearWheelTimer();
    wheelSettleTimer = setTimeout(() => {
      wheelSettleTimer = null;
      if (!container.isConnected) {
        snapZero();
        return;
      }
      const rel = wheelEngine.onIdleTimeout(performance.now());
      if (rel.started) {
        startWheelReleaseSpring();
      } else if (Math.abs(offset) > 0.08 && !springRaf) {
        snapZero();
      }
    }, delayMs);
  };

  const armWatchdog = () => {
    clearWatchdog();
    watchdogTimer = setTimeout(() => {
      watchdogTimer = null;
      if (!container.isConnected) {
        snapZero();
        return;
      }
      if (springRaf || Math.abs(offset) < 0.08) return;
      if (wheelEngine.getState().phase === 'pulling') {
        const rel = wheelEngine.onIdleTimeout(performance.now());
        if (rel.started) {
          startWheelReleaseSpring();
          return;
        }
      }
      snapZero();
    }, 320);
  };

  rb = {
    get offset() {
      return offset;
    },
    get rawPull() {
      return rawPull;
    },
    setPull(nextRaw, dtSec = 0.016) {
      if (prefersReducedMotion()) {
        snapZero();
        return;
      }
      stopSpring();
      clearWheelTimer();
      clearWatchdog();
      wheelEngine.reset({ clearTail: true });
      const span = Math.max(120, container.clientWidth || 320);
      const maxRaw = Math.min(220, span * 0.48);
      rawPull = Math.max(-maxRaw, Math.min(maxRaw, nextRaw));
      const nextOffset = computeRubberBandOffset(rawPull, span);
      velocity = (nextOffset - offset) / Math.max(0.008, dtSec);
      applyTransform(nextOffset);
    },
    handleWheel({ delta, isTrackpad = false, atLeft = false, atRight = false, now }) {
      if (springMode === 'manual' && Math.abs(offset) > 0.08) {
        const manualSign = offset > 0 ? 1 : -1;
        const desiredSign = delta < 0 ? 1 : -1;
        if (desiredSign === -manualSign) {
          snapZero();
          return {
            handled: false,
            preventDefault: false,
            phase: 'idle',
            offset: 0,
            velocity: 0,
            rawPull: 0,
            isDragging: false,
            startSpring: false,
            stopSpring: true,
            armIdleTimerMs: 0,
            action: 'handoff-opposite'
          };
        }
        stopSpring();
      }

      const ts = typeof now === 'number' ? now : performance.now();
      const span = Math.max(120, container.clientWidth || 320);
      const res = wheelEngine.onWheel({
        delta,
        isTrackpad,
        atStart: atLeft,
        atEnd: atRight,
        extent: span,
        now: ts,
        reducedMotion: prefersReducedMotion()
      });

      if (res.stopSpring) {
        stopSpring();
      }

      if (res.armIdleTimerMs > 0) {
        armWheelIdleTimer(res.armIdleTimerMs);
      } else {
        clearWheelTimer();
      }

      if (
        res.action === 'pull' ||
        res.action === 'unwind' ||
        res.action === 'unwind-zero' ||
        res.action === 'handoff-opposite' ||
        res.action === 'reduced-motion'
      ) {
        rawPull = res.rawPull;
        velocity = res.velocity;
        applyTransform(res.offset);
      }

      if (res.startSpring) {
        startWheelReleaseSpring();
      }

      if (Math.abs(offset) > 0.08 && !springRaf) {
        armWatchdog();
      } else if (Math.abs(offset) < 0.08) {
        clearWatchdog();
      }

      return res;
    },
    releaseSpring,
    snapZero
  };

  hRubberBandMap.set(container, rb);
  return rb;
}

function isHorizontalScrollableElement(node) {
  if (!(node instanceof Element)) return false;
  if (
    node === document.body ||
    node === document.documentElement ||
    node.classList.contains('workspace-main') ||
    node.classList.contains('desktop-rail') ||
    node.classList.contains('modal-sheet') ||
    node.classList.contains('modal-body') ||
    node.classList.contains('global-search-results')
  ) {
    return false;
  }
  const maxScroll = node.scrollWidth - node.clientWidth;
  if (maxScroll <= 1) return false;
  const cs = window.getComputedStyle(node);
  const ox = cs.overflowX;
  return ox === 'auto' || ox === 'scroll';
}

function findHorizontalScrollContainer(target) {
  if (!(target instanceof Element)) return null;
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], [data-lg-slider-id], .lg-dock, .chip-scroll-hint-btn'
    )
  ) {
    return null;
  }
  let node = target;
  while (node && node !== document.body && node !== document.documentElement) {
    if (isHorizontalScrollableElement(node)) return node;
    node = node.parentElement;
  }
  return null;
}

function handleHorizontalScrollContainerWheel(container, e, isTrackpad) {
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  if (maxScroll <= 1) return false;

  const directX = normalizeWheelDelta(e, 'x');
  const normPx = directX || normalizeWheelDelta(e, 'y');
  if (!normPx) return false;

  const rb = getOrCreateHorizontalRubberBand(container);
  const existing = scrollAnimMap.get(container);
  const currentPos = container.scrollLeft;
  const currentTarget = existing ? existing.target : currentPos;
  const atLeft = currentPos <= 0.75 && currentTarget <= 0.75;
  const atRight = currentPos >= maxScroll - 0.75 && currentTarget >= maxScroll - 0.75;
  const pushingPastLeft = atLeft && normPx < 0;
  const pushingPastRight = atRight && normPx > 0;

  // Both trackpad and discrete mouse wheel share the momentum-aware rubber-band
  // engine at left/right boundaries and never leak into vertical page scroll.
  const wheelRes = rb.handleWheel({
    delta: normPx,
    isTrackpad,
    atLeft,
    atRight,
    now: performance.now()
  });

  if (wheelRes.handled) {
    cancelScrollAnim(container);
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  if (pushingPastLeft || pushingPastRight) {
    // Keep boundary scroll contained (e.g., under prefers-reduced-motion) so it
    // never leaks into scrolling the vertical screen underneath.
    cancelScrollAnim(container);
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  if (Math.abs(rb.offset) > 0.08 && !atLeft && !atRight) {
    rb.snapZero();
  }

  e.preventDefault();
  e.stopPropagation();

  const stepPx = isTrackpad
    ? Math.max(-96, Math.min(96, normPx * 1.15))
    : computeScrollWheelStepPx(normPx, maxScroll, { softKnee: 36, maxDelta: 96, gain: 0.95, hardCapPx: 88 });
  if (!stepPx) return true;

  if (prefersReducedMotion()) {
    container.scrollLeft = Math.max(0, Math.min(maxScroll, container.scrollLeft + stepPx));
    return true;
  }

  bindScrollCancelListeners(container);

  let state = existing;
  if (!state) {
    state = {
      pos: currentPos,
      target: currentPos,
      lastTs: performance.now(),
      raf: 0
    };
    scrollAnimMap.set(container, state);
  } else if (Math.abs(container.scrollLeft - state.pos) > 2) {
    state.pos = container.scrollLeft;
    state.target = container.scrollLeft;
  }

  const maxLead = Math.min(180, Math.max(64, maxScroll * 0.55));
  const rawNextTarget = state.target + stepPx;
  const leadClamped = Math.max(
    state.pos - maxLead,
    Math.min(state.pos + maxLead, rawNextTarget)
  );
  state.target = Math.max(0, Math.min(maxScroll, leadClamped));

  const maxSpeedPerSec = Math.min(1100, Math.max(380, container.clientWidth * 1.4));

  const tick = (now) => {
    const s = scrollAnimMap.get(container);
    if (!s || !container.isConnected) {
      scrollAnimMap.delete(container);
      return;
    }
    s.raf = 0;

    if (Math.abs(container.scrollLeft - s.pos) > 3) {
      scrollAnimMap.delete(container);
      return;
    }

    const liveMax = Math.max(0, container.scrollWidth - container.clientWidth);
    s.target = Math.max(0, Math.min(liveMax, s.target));

    const dt = (now - s.lastTs) / 1000;
    s.lastTs = now;

    s.pos = stepCriticallyDamped(s.pos, s.target, dt, 16, maxSpeedPerSec);
    container.scrollLeft = s.pos;

    if (Math.abs(s.target - s.pos) > 0.4) {
      s.raf = requestAnimationFrame(tick);
    } else {
      container.scrollLeft = s.target;
      scrollAnimMap.delete(container);
    }
  };

  if (!state.raf) {
    state.lastTs = performance.now();
    state.raf = requestAnimationFrame(tick);
  }
  return true;
}

function initHorizontalPointerDragAndTouchRubberBand() {
  // Capture-phase click guard: suppress click ONLY immediately after an actual horizontal drag,
  // so plain clicks/taps on any pill always select it normally.
  window.addEventListener(
    'click',
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      let node = target;
      while (node && node !== document.body && node !== document.documentElement) {
        const until = hSuppressClickUntilMap.get(node);
        if (until && performance.now() < until) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        node = node.parentElement;
      }
    },
    true
  );

  // Mouse / pen click-and-drag horizontal scrolling with momentum & edge rubber-band
  let activeDrag = null;

  window.addEventListener('pointerdown', (e) => {
    // Touch uses native horizontal scrolling + touch rubber-band handler below.
    if (e.pointerType === 'touch') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const container = findHorizontalScrollContainer(e.target);
    if (!container) return;

    const rb = getOrCreateHorizontalRubberBand(container);
    cancelScrollAnim(container);

    activeDrag = {
      container,
      rb,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragAnchorX: e.clientX,
      startScrollLeft: container.scrollLeft,
      baseMaxScroll: Math.max(0, container.scrollWidth - container.clientWidth),
      lastX: e.clientX,
      lastTs: performance.now(),
      vx: 0,
      dragging: false
    };
  });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
      const { container, rb } = activeDrag;
      if (!container.isConnected) {
        activeDrag = null;
        return;
      }

      const dx = e.clientX - activeDrag.startX;
      const dy = e.clientY - activeDrag.startY;
      const now = performance.now();
      const dt = Math.max(0.008, (now - activeDrag.lastTs) / 1000);

      if (!activeDrag.dragging) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          activeDrag = null;
          return;
        }
        if (Math.abs(dx) < 5) return;

        activeDrag.dragging = true;
        activeDrag.dragAnchorX = e.clientX;
        activeDrag.startScrollLeft = container.scrollLeft;
        activeDrag.lastX = e.clientX;
        activeDrag.lastTs = now;
        container.classList.add('is-h-dragging');
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const moveDx = e.clientX - activeDrag.lastX;
      activeDrag.vx = activeDrag.vx * 0.45 + (moveDx / dt) * 0.55;
      activeDrag.lastX = e.clientX;
      activeDrag.lastTs = now;

      if (rb.offset === 0) {
        activeDrag.baseMaxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      }
      const maxScroll = activeDrag.baseMaxScroll;
      const desired = activeDrag.startScrollLeft - (e.clientX - activeDrag.dragAnchorX);

      if (desired < 0) {
        container.scrollLeft = 0;
        rb.setPull(-desired, dt);
      } else if (desired > maxScroll) {
        container.scrollLeft = maxScroll;
        rb.setPull(maxScroll - desired, dt);
      } else {
        if (rb.offset !== 0) rb.snapZero();
        container.scrollLeft = desired;
      }
    },
    { passive: false }
  );

  const finishPointerDrag = (e) => {
    if (!activeDrag || (e.pointerId !== undefined && e.pointerId !== activeDrag.pointerId)) return;
    const drag = activeDrag;
    activeDrag = null;
    drag.container.classList.remove('is-h-dragging');

    if (!drag.dragging) return;

    hSuppressClickUntilMap.set(drag.container, performance.now() + 260);

    if (Math.abs(drag.rb.offset) > 0.1) {
      drag.rb.releaseSpring();
      return;
    }

    // Smooth horizontal release inertia for mouse drag
    if (prefersReducedMotion() || Math.abs(drag.vx) < 70) return;

    const container = drag.container;
    const rb = drag.rb;
    let vel = -drag.vx; // scrollLeft velocity (positive = scroll right)
    let lastTs = performance.now();
    const state = { pos: container.scrollLeft, target: container.scrollLeft, lastTs, raf: 0 };
    scrollAnimMap.set(container, state);

    const stepInertia = (now) => {
      if (scrollAnimMap.get(container) !== state || !container.isConnected) return;
      state.raf = 0;
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      const next = container.scrollLeft + vel * dt;
      vel *= Math.exp(-6.5 * dt);

      if (next <= 0 && vel < 0) {
        container.scrollLeft = 0;
        scrollAnimMap.delete(container);
        rb.setPull(Math.min(72, Math.abs(vel) * 0.045), dt);
        rb.releaseSpring();
        return;
      }
      if (next >= maxScroll && vel > 0) {
        container.scrollLeft = maxScroll;
        scrollAnimMap.delete(container);
        rb.setPull(-Math.min(72, Math.abs(vel) * 0.045), dt);
        rb.releaseSpring();
        return;
      }

      container.scrollLeft = Math.max(0, Math.min(maxScroll, next));
      state.pos = container.scrollLeft;
      state.target = container.scrollLeft;

      if (Math.abs(vel) > 28) {
        state.raf = requestAnimationFrame(stepInertia);
      } else {
        scrollAnimMap.delete(container);
      }
    };

    state.raf = requestAnimationFrame(stepInertia);
  };

  window.addEventListener('pointerup', finishPointerDrag);
  window.addEventListener('pointercancel', finishPointerDrag);

  // Touch horizontal rubber-band overscroll at left/right boundaries (touch keeps rubber-band!)
  let activeTouch = null;

  window.addEventListener(
    'touchstart',
    (e) => {
      if (prefersReducedMotion() || !e.touches || e.touches.length !== 1) return;
      const container = findHorizontalScrollContainer(e.target);
      if (!container) return;
      const rb = getOrCreateHorizontalRubberBand(container);
      const touch = e.touches[0];
      activeTouch = {
        container,
        rb,
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastTs: performance.now(),
        baseMaxScroll: Math.max(0, container.scrollWidth - container.clientWidth),
        pulling: Math.abs(rb.offset) > 0.5,
        rawPull:
          Math.abs(rb.offset) > 0.5
            ? invertRubberBandOffset(rb.offset, Math.max(120, container.clientWidth || 320))
            : 0
      };
    },
    { passive: true }
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (!activeTouch || !e.touches || e.touches.length !== 1) return;
      const { container, rb } = activeTouch;
      if (!container.isConnected) {
        activeTouch = null;
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - activeTouch.lastX;
      const totalDx = touch.clientX - activeTouch.startX;
      const totalDy = touch.clientY - activeTouch.startY;
      const now = performance.now();
      const dt = Math.max(0.008, (now - activeTouch.lastTs) / 1000);
      activeTouch.lastX = touch.clientX;
      activeTouch.lastTs = now;

      if (!activeTouch.pulling && Math.abs(totalDy) > Math.abs(totalDx) * 1.15 && Math.abs(totalDy) > 8) {
        activeTouch = null;
        return;
      }

      if (!activeTouch.pulling && rb.offset === 0) {
        activeTouch.baseMaxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      }
      const maxScroll = activeTouch.baseMaxScroll;
      const atLeft = container.scrollLeft <= 1;
      const atRight = container.scrollLeft >= maxScroll - 1;
      const pullingLeftEdge = atLeft && dx > 0;
      const pullingRightEdge = atRight && dx < 0;

      if (!activeTouch.pulling) {
        if (pullingLeftEdge || pullingRightEdge) {
          activeTouch.pulling = true;
          activeTouch.rawPull = dx;
        } else {
          return;
        }
      } else {
        const nextRaw = activeTouch.rawPull + dx;
        if (
          (activeTouch.rawPull > 0 && nextRaw <= 0) ||
          (activeTouch.rawPull < 0 && nextRaw >= 0)
        ) {
          activeTouch.rawPull = 0;
          activeTouch.pulling = false;
          rb.snapZero();
          return;
        }
        activeTouch.rawPull = nextRaw;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      rb.setPull(activeTouch.rawPull, dt);
    },
    { passive: false }
  );

  const finishTouch = () => {
    if (!activeTouch) return;
    const { rb } = activeTouch;
    activeTouch = null;
    if (Math.abs(rb.offset) > 0.1) {
      rb.releaseSpring();
    } else {
      rb.snapZero();
    }
  };

  window.addEventListener('touchend', finishTouch, { passive: true });
  window.addEventListener('touchcancel', finishTouch, { passive: true });
}

export function initGlobalHoverWheelScrolling() {
  if (globalHoverWheelBound || typeof window === 'undefined') return;
  globalHoverWheelBound = true;

  const isTrackpadWheel = createWheelInputClassifier();
  initHorizontalPointerDragAndTouchRubberBand();

  const resetActiveHorizontalRubberBands = () => {
    if (activeHorizontalRubberBands.size === 0) return;
    Array.from(activeHorizontalRubberBands).forEach((rb) => {
      try {
        rb.snapZero();
      } catch {
        // Ignore errors on detached horizontal containers
      }
    });
    activeHorizontalRubberBands.clear();
  };
  window.addEventListener('blur', resetActiveHorizontalRubberBands);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        resetActiveHorizontalRubberBands();
      }
    });
  }

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey) return;
      const target = e.target;
      if (!(target instanceof Element)) return;

      const isTrackpad = isTrackpadWheel(e);

      // Skip inside text editors / selects
      if (target.closest('textarea, select, [contenteditable="true"]')) return;

      // 1. Native <input type="range"> slider (directly hovered or inside .theme-slider-row)
      const rangeInput = target.matches('input[type="range"]')
        ? target
        : target.closest('.theme-slider-row')?.querySelector('input[type="range"]');
      if (rangeInput) {
        handleRangeInputWheel(rangeInput, e, isTrackpad);
        return;
      }

      // 2. Non-Liquid-Glass segmented controls & every horizontal scrollable pill/chip row
      let node = target;
      while (node && node !== document.body && node !== document.documentElement) {
        if (
          node.matches('.admin-seg-tabs, .segmented') &&
          !node.hasAttribute('data-lg-slider-id')
        ) {
          if (handlePlainSegmentedWheel(node, e, isTrackpad)) return;
        }
        if (isHorizontalScrollableElement(node)) {
          if (handleHorizontalScrollContainerWheel(node, e, isTrackpad)) return;
        } else if (
          node.matches('.chip-scroll, .theme-preset-strip') &&
          normalizeWheelDelta(e, 'x') !== 0
        ) {
          // Trap horizontal wheel/trackpad overscroll even when a pill row fits without overflowing;
          // vertical wheel still passes through freely so page scrolling is never blocked.
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        node = node.parentElement;
      }
    },
    { passive: false }
  );
}
