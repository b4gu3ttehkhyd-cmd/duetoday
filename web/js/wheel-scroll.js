/**
 * Smooth, proportional, capped mouse-wheel & trackpad scrolling for DueToday Web:
 * - Normalises wheel deltas across pixel / line / page modes and mouse wheels vs trackpads.
 * - Caps per-event travel and smooth-animation lead so a single scroll never jumps to start/end.
 * - Uses critically damped exponential animation (no snapping, no spring overshoot).
 * - Releases the wheel at boundaries so normal page scrolling is never trapped.
 * - Preserves touch, pointer drag, keyboard, and native scrollbar interactions.
 */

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

function handleRangeInputWheel(input, e) {
  if (input.disabled || input.readOnly) return false;
  const normPx = normalizeWheelDelta(e, 'x');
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

  // Release wheel at boundaries so normal page scrolling is never trapped
  if (normPx > 0 && effectivePos >= max - 1e-6 && effectiveTarget >= max - 1e-6) {
    return false;
  }
  if (normPx < 0 && effectivePos <= min + 1e-6 && effectiveTarget <= min + 1e-6) {
    return false;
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

function handlePlainSegmentedWheel(container, e) {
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

  const normPx = normalizeWheelDelta(e, 'x');
  if (!normPx) return false;

  // Release wheel at boundaries so normal page/modal scrolling is never trapped
  if (normPx > 0 && activeIdx >= buttons.length - 1) return false;
  if (normPx < 0 && activeIdx <= 0) return false;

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

function isHorizontalScrollableElement(node) {
  if (!(node instanceof Element)) return false;
  if (
    node === document.body ||
    node === document.documentElement ||
    node.classList.contains('workspace-main') ||
    node.classList.contains('desktop-rail') ||
    node.classList.contains('modal-sheet')
  ) {
    return false;
  }
  const maxScroll = node.scrollWidth - node.clientWidth;
  if (maxScroll <= 1) return false;
  const cs = window.getComputedStyle(node);
  const ox = cs.overflowX;
  return ox === 'auto' || ox === 'scroll';
}

function handleHorizontalScrollContainerWheel(container, e) {
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  if (maxScroll <= 1) return false;

  const normPx = normalizeWheelDelta(e, 'x');
  if (!normPx) return false;

  const existing = scrollAnimMap.get(container);
  const currentPos = container.scrollLeft;
  const currentTarget = existing ? existing.target : currentPos;

  // Release wheel at start/end so the page scrolls normally instead of trapping the wheel
  if (normPx > 0 && currentPos >= maxScroll - 0.75 && currentTarget >= maxScroll - 0.75) {
    cancelScrollAnim(container);
    return false;
  }
  if (normPx < 0 && currentPos <= 0.75 && currentTarget <= 0.75) {
    cancelScrollAnim(container);
    return false;
  }

  e.preventDefault();
  e.stopPropagation();

  const stepPx = computeScrollWheelStepPx(normPx, maxScroll);
  if (!stepPx) return true;

  if (prefersReducedMotion()) {
    container.scrollLeft = Math.max(0, Math.min(maxScroll, currentPos + stepPx));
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
    // Sync if external scroll (e.g., hint button or programmatic scroll) moved scrollLeft
    state.pos = container.scrollLeft;
    state.target = container.scrollLeft;
  }

  const maxLead = Math.min(130, Math.max(48, maxScroll * 0.45));
  const rawNextTarget = state.target + stepPx;
  const leadClamped = Math.max(
    state.pos - maxLead,
    Math.min(state.pos + maxLead, rawNextTarget)
  );
  state.target = Math.max(0, Math.min(maxScroll, leadClamped));

  const maxSpeedPerSec = Math.min(920, Math.max(320, container.clientWidth * 1.15));

  const tick = (now) => {
    const s = scrollAnimMap.get(container);
    if (!s || !container.isConnected) {
      scrollAnimMap.delete(container);
      return;
    }
    s.raf = 0;

    // Abort smoothly if native scrollbar / touch moved scrollLeft externally
    if (Math.abs(container.scrollLeft - s.pos) > 3) {
      scrollAnimMap.delete(container);
      return;
    }

    const liveMax = Math.max(0, container.scrollWidth - container.clientWidth);
    s.target = Math.max(0, Math.min(liveMax, s.target));

    const dt = (now - s.lastTs) / 1000;
    s.lastTs = now;

    s.pos = stepCriticallyDamped(s.pos, s.target, dt, 14, maxSpeedPerSec);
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

export function initGlobalHoverWheelScrolling() {
  if (globalHoverWheelBound || typeof window === 'undefined') return;
  globalHoverWheelBound = true;

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey) return;
      const target = e.target;
      if (!(target instanceof Element)) return;

      // Skip inside text editors / selects / Liquid Glass tracks (which handle their own wheel)
      if (target.closest('textarea, select, [contenteditable="true"]')) return;

      // 1. Native <input type="range"> slider (directly hovered or inside .theme-slider-row)
      const rangeInput = target.matches('input[type="range"]')
        ? target
        : target.closest('.theme-slider-row')?.querySelector('input[type="range"]');
      if (rangeInput) {
        handleRangeInputWheel(rangeInput, e);
        return;
      }

      // If inside a Liquid Glass slider or dock that chose to let the wheel pass through
      // (e.g. at its boundary), do NOT steal it unless an outer horizontal scroller exists.
      let node = target;
      while (node && node !== document.body && node !== document.documentElement) {
        if (
          node.matches('.admin-seg-tabs, .segmented') &&
          !node.hasAttribute('data-lg-slider-id')
        ) {
          if (handlePlainSegmentedWheel(node, e)) return;
        }
        if (isHorizontalScrollableElement(node)) {
          if (handleHorizontalScrollContainerWheel(node, e)) return;
        }
        node = node.parentElement;
      }
    },
    { passive: false }
  );
}
