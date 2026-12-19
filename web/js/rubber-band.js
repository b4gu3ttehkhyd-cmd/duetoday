/**
 * Rubber-band overscroll for DueToday Web workspace tabs
 * (Today, Classes, Due, Focus, Notes, Account).
 *
 * Physics spec (preserved exactly):
 * - Resistance formula: d * h * 0.55 / (h + 0.55 * d)
 *   where d = pixels past the top/bottom limit, h = viewport height,
 *   symmetrically capped at min(120px, 22% of viewport height) at both ends.
 * - Release spring: stiffness 439, damping 41.9 (critically damped, 0 overshoot),
 *   settling cleanly to exact 0 in 442ms.
 * - Single-unit animation: drives one `--y` offset on the entire `.workspace-stack`
 *   content unit and notifies synchronous frame listeners (including the fullscreen
 *   WebGL Liquid Glass stage `#lg-gl`) in the exact same animation frame so words,
 *   headings, pill navigation, buttons, toggles, and cards never separate.
 * - Immediate release on pointer/touch end, discrete wheel click, or trackpad
 *   momentum decay — never hangs stuck waiting on a 2-second OS inertia tail.
 * - Respects `prefers-reduced-motion: reduce` (no bounce, instant return to 0).
 * - Never blocks navigation clicks, taps, horizontal swipes, or normal scrolling.
 */

export const RUBBER_BAND_STIFFNESS = 439;
export const RUBBER_BAND_DAMPING = 41.9;
export const RUBBER_BAND_RESISTANCE = 0.55;
export const RUBBER_BAND_SETTLE_MS = 442;
export const RUBBER_BAND_MAX_OFFSET_PX = 120;
export const RUBBER_BAND_MAX_VIEWPORT_RATIO = 0.22;

const LINE_DELTA_PX = 24;
const PAGE_DELTA_PX = 120;
const WHEEL_IDLE_MS = 38;
const MOMENTUM_IGNORE_GAP_MS = 140;
const SETTLE_EPSILON_PX = 0.05;

const globalFrameSyncListeners = new Set();

/**
 * Registers a synchronous per-frame callback invoked whenever the unified
 * rubber-band offset commits or settles (used by the WebGL Liquid Glass stage
 * so glass cards/pills repaint in lockstep with DOM text in the same frame).
 */
export function registerRubberBandSync(listener) {
  if (typeof listener !== 'function') return () => {};
  globalFrameSyncListeners.add(listener);
  return () => {
    globalFrameSyncListeners.delete(listener);
  };
}

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Modest, symmetric overscroll cap (px) enforced consistently at both top and bottom.
 */
export function getRubberBandMaxOffset(viewportHeightPx) {
  const h = Math.max(1, Number(viewportHeightPx) || 0);
  return Math.min(RUBBER_BAND_MAX_OFFSET_PX, h * RUBBER_BAND_MAX_VIEWPORT_RATIO);
}

/**
 * Computes damped rubber-band translation in pixels for a signed overscroll distance.
 * Formula: sign(d) * min(maxOffset, (|d| * h * 0.55) / (h + 0.55 * |d|))
 */
export function computeRubberBandOffset(signedOverscrollPx, viewportHeightPx) {
  const raw = Number(signedOverscrollPx) || 0;
  const d = Math.abs(raw);
  const h = Math.max(1, Number(viewportHeightPx) || 0);
  if (d <= 0) return 0;
  const stretched = (d * h * RUBBER_BAND_RESISTANCE) / (h + RUBBER_BAND_RESISTANCE * d);
  const capped = Math.min(getRubberBandMaxOffset(h), stretched);
  return raw >= 0 ? capped : -capped;
}

/**
 * Inverse of `computeRubberBandOffset` within the capped range so catching an
 * in-flight bounce or clamping raw drag input has zero jump and zero dead-zone.
 */
export function invertRubberBandOffset(displayedOffsetPx, viewportHeightPx) {
  const raw = Number(displayedOffsetPx) || 0;
  const yAbs = Math.abs(raw);
  const h = Math.max(1, Number(viewportHeightPx) || 0);
  if (yAbs <= 0) return 0;
  const maxY = Math.min(getRubberBandMaxOffset(h), h * 0.95);
  const y = Math.min(yAbs, maxY);
  const d = (y * h) / (RUBBER_BAND_RESISTANCE * Math.max(1e-6, h - y));
  return raw >= 0 ? d : -d;
}

function evalSpringDecayFactor(seconds) {
  const gamma = RUBBER_BAND_DAMPING / 2;
  const disc = RUBBER_BAND_STIFFNESS - gamma * gamma;
  if (disc > 1e-6) {
    const wd = Math.sqrt(disc);
    return Math.exp(-gamma * seconds) * (Math.cos(wd * seconds) + (gamma / wd) * Math.sin(wd * seconds));
  }
  if (disc < -1e-6) {
    const s = Math.sqrt(-disc);
    const r1 = -gamma + s;
    const r2 = -gamma - s;
    return (r1 * Math.exp(r2 * seconds) - r2 * Math.exp(r1 * seconds)) / (r1 - r2);
  }
  return Math.exp(-gamma * seconds) * (1 + gamma * seconds);
}

const SPRING_END_DECAY = evalSpringDecayFactor(RUBBER_BAND_SETTLE_MS / 1000);

/**
 * Evaluates the exact damped spring return (stiffness 439, damping 41.9, settle 442ms)
 * from `initialOffsetPx` at `elapsedMs`, reaching exact 0 at `elapsedMs >= 442`.
 */
export function evaluateRubberBandSpring(initialOffsetPx, elapsedMs) {
  const y0 = Number(initialOffsetPx) || 0;
  if (Math.abs(y0) < 0.001) return 0;
  const ms = Number(elapsedMs) || 0;
  if (ms <= 0) return y0;
  if (ms >= RUBBER_BAND_SETTLE_MS) return 0;

  const progress = ms / RUBBER_BAND_SETTLE_MS;
  const rawDecay = evalSpringDecayFactor(ms / 1000);
  const ratio = Math.max(0, Math.min(1, rawDecay - SPRING_END_DECAY * progress));
  return y0 * ratio;
}

function isExcludedTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'input, textarea, select, option, [contenteditable="true"], .note-drag-handle, [data-lg-slider-id], .lg-slider-track, .theme-slider-row'
    )
  );
}

function isInteractiveControlTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'button, a, [role="tab"], [role="button"], [role="switch"], .switch, .chip, label, input, textarea, select'
    )
  );
}

function hasScrollableInnerVerticalAncestor(target, pullDirectionY, scrollEl) {
  if (!target || typeof target !== 'object' || !pullDirectionY) return false;
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return false;
  let node = target;
  while (node && node !== scrollEl && node !== document.body && node !== document.documentElement) {
    const maxScroll = (node.scrollHeight || 0) - (node.clientHeight || 0);
    if (maxScroll > 1) {
      const oy = window.getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        if (pullDirectionY > 0 && (node.scrollTop || 0) > 0.5) return true;
        if (pullDirectionY < 0 && (node.scrollTop || 0) < maxScroll - 0.5) return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Attaches single-unit rubber-band overscroll to a scrollable tab container (`scrollEl`)
 * and its inner content unit (`listEl`). Returns a cleanup function that detaches all
 * listeners, cancels any active frame loop, and resets all transforms/attributes cleanly.
 */
export function attachRubberBandOverscroll(scrollEl, listEl, options = {}) {
  const hasGlobalWindow = typeof window !== 'undefined';
  if (!scrollEl || !listEl || (!hasGlobalWindow && !options.requestFrame)) {
    return () => {};
  }

  const win = options.windowObj || (hasGlobalWindow ? window : null);
  const doc = options.documentObj || (typeof document !== 'undefined' ? document : null);
  const nowMs =
    typeof options.now === 'function'
      ? options.now
      : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  const requestFrame =
    typeof options.requestFrame === 'function'
      ? options.requestFrame
      : (cb) => win.requestAnimationFrame(cb);
  const cancelFrame =
    typeof options.cancelFrame === 'function'
      ? options.cancelFrame
      : (id) => win.cancelAnimationFrame(id);
  const isReducedMotion =
    typeof options.getReducedMotion === 'function' ? options.getReducedMotion : prefersReducedMotion;
  const onOffsetChange = typeof options.onOffsetChange === 'function' ? options.onOffsetChange : null;

  const getViewportHeight =
    typeof options.getViewportHeight === 'function'
      ? () => Math.max(1, Number(options.getViewportHeight()) || 800)
      : () => Math.max(1, (win && win.innerHeight) || scrollEl.clientHeight || 800);

  listEl.classList.add('rubber-band-list');

  const controller = new AbortController();
  const { signal } = controller;

  let disposed = false;
  let drag = null;
  let overPx = 0;
  let wheelOverPx = 0;

  // Single source of truth for the displayed vertical offset (px)
  let currentY = 0;
  let pendingStretchY = null;
  let stretchRaf = 0;
  let spring = null; // { startY, startMs }
  let springRaf = 0;
  let autoSpringAfterCommit = false;

  // Trackpad / wheel gesture & OS momentum detection state
  let wheelDir = 0;
  let wheelPeakAbsDy = 0;
  let wheelPrevAbsDy = 0;
  let wheelDecayStreak = 0;
  let wheelLastTs = 0;
  let wheelWatchdogRaf = 0;
  let wheelMomentumIgnoreDir = 0;
  let wheelMomentumIgnoreTs = 0;
  let wheelMomentumLastAbsDy = 0;

  let suppressClickUntil = 0;
  let windowDragBound = false;

  const notifyFrameSync = (y) => {
    if (onOffsetChange) {
      try {
        onOffsetChange(y);
      } catch {
        // Ignore observer errors
      }
    }
    if (globalFrameSyncListeners.size > 0) {
      globalFrameSyncListeners.forEach((fn) => {
        try {
          fn(y);
        } catch {
          // Ignore sync listener errors
        }
      });
    }
  };

  const applyIdleStyles = () => {
    listEl.removeAttribute('data-dragging');
    listEl.style.removeProperty('--y');
    listEl.style.removeProperty('will-change');
    listEl.style.translate = 'none';
  };

  const commitOffset = (y, active) => {
    const safeY = Math.abs(y) < 0.005 ? 0 : y;
    currentY = safeY;
    if (!active || safeY === 0) {
      currentY = 0;
      applyIdleStyles();
      notifyFrameSync(0);
      return;
    }
    if (!listEl.hasAttribute('data-dragging')) {
      listEl.setAttribute('data-dragging', '');
    }
    if (listEl.style.translate === 'none') {
      listEl.style.removeProperty('translate');
    }
    listEl.style.setProperty('--y', `${safeY.toFixed(2)}px`);
    notifyFrameSync(safeY);
  };

  // Initialize cleanly at exact 0 with no leftover transform/will-change
  applyIdleStyles();

  const cancelStretchRaf = () => {
    if (stretchRaf) {
      cancelFrame(stretchRaf);
      stretchRaf = 0;
    }
    pendingStretchY = null;
    autoSpringAfterCommit = false;
  };

  const cancelSpring = () => {
    if (springRaf) {
      cancelFrame(springRaf);
      springRaf = 0;
    }
    spring = null;
  };

  const cancelWheelWatchdog = () => {
    if (wheelWatchdogRaf) {
      cancelFrame(wheelWatchdogRaf);
      wheelWatchdogRaf = 0;
    }
  };

  const resetWheelTracking = () => {
    cancelWheelWatchdog();
    wheelOverPx = 0;
    wheelDir = 0;
    wheelPeakAbsDy = 0;
    wheelPrevAbsDy = 0;
    wheelDecayStreak = 0;
    wheelLastTs = 0;
    wheelMomentumIgnoreDir = 0;
    wheelMomentumIgnoreTs = 0;
    wheelMomentumLastAbsDy = 0;
  };

  const getEffectiveY = () => (pendingStretchY !== null ? pendingStretchY : currentY);

  const isActiveOrStretched = () =>
    Math.abs(currentY) > 0.005 ||
    pendingStretchY !== null ||
    spring !== null ||
    listEl.hasAttribute('data-dragging');

  const settleToZeroImmediate = () => {
    cancelStretchRaf();
    cancelSpring();
    cancelWheelWatchdog();
    overPx = 0;
    wheelOverPx = 0;
    if (isActiveOrStretched() || listEl.style.translate !== 'none') {
      commitOffset(0, false);
    }
  };

  const getBoundaryState = () => {
    const rawMax = Math.max(0, (scrollEl.scrollHeight || 0) - (scrollEl.clientHeight || 0));
    const naturalMax =
      listEl.offsetHeight > 0
        ? Math.max(0, listEl.offsetHeight - (scrollEl.clientHeight || 0))
        : rawMax;
    const maxScroll = Math.min(rawMax, naturalMax);
    const top = scrollEl.scrollTop || 0;
    return {
      atTop: top <= 0.5,
      atBottom: top >= maxScroll - 0.5,
      maxScroll
    };
  };

  const clampRawInput = (signedD, viewportH) => {
    const maxD = invertRubberBandOffset(getRubberBandMaxOffset(viewportH), viewportH);
    return Math.max(-maxD, Math.min(maxD, signedD));
  };

  const stepSpring = (frameTs) => {
    springRaf = 0;
    if (disposed || !spring) return;
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    const ts = typeof frameTs === 'number' && Number.isFinite(frameTs) ? frameTs : nowMs();
    const elapsed = Math.max(0, ts - spring.startMs);
    if (elapsed >= RUBBER_BAND_SETTLE_MS) {
      settleToZeroImmediate();
      return;
    }
    const nextY = evaluateRubberBandSpring(spring.startY, elapsed);
    if (Math.abs(nextY) < SETTLE_EPSILON_PX) {
      settleToZeroImmediate();
      return;
    }
    commitOffset(nextY, true);
    springRaf = requestFrame(stepSpring);
  };

  const startSpringReturn = (originY = getEffectiveY(), startTimestamp = nowMs()) => {
    cancelStretchRaf();
    cancelSpring();
    cancelWheelWatchdog();
    overPx = 0;
    wheelOverPx = 0;

    if (isReducedMotion() || Math.abs(originY) < SETTLE_EPSILON_PX) {
      settleToZeroImmediate();
      return;
    }

    // Ensure the starting offset is reflected synchronously if a pending stretch hadn't committed yet
    if (Math.abs(currentY - originY) > 0.005) {
      commitOffset(originY, true);
    }

    spring = { startY: currentY, startMs: startTimestamp };
    springRaf = requestFrame(stepSpring);
  };

  const flushStretchFrame = (frameTs) => {
    stretchRaf = 0;
    if (disposed) return;
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    const y = pendingStretchY;
    const shouldAutoSpring = autoSpringAfterCommit;
    pendingStretchY = null;
    autoSpringAfterCommit = false;

    if (y === null) return;

    if (Math.abs(y) < 0.01) {
      commitOffset(0, false);
      return;
    }

    commitOffset(y, true);

    if (shouldAutoSpring) {
      const ts = typeof frameTs === 'number' && Number.isFinite(frameTs) ? frameTs : nowMs();
      spring = { startY: currentY, startMs: ts };
      springRaf = requestFrame(stepSpring);
    }
  };

  const scheduleStretchCommit = (nextY, { autoSpringOnNextFrame = false } = {}) => {
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    cancelSpring();
    pendingStretchY = nextY;
    autoSpringAfterCommit = autoSpringOnNextFrame;
    if (!stretchRaf) {
      stretchRaf = requestFrame(flushStretchFrame);
    }
  };

  const checkWheelIdle = (frameTs) => {
    wheelWatchdogRaf = 0;
    if (disposed || drag || spring) return;
    if (Math.abs(getEffectiveY()) < SETTLE_EPSILON_PX) return;

    const ts = typeof frameTs === 'number' && Number.isFinite(frameTs) ? frameTs : nowMs();
    const idleFor = ts - wheelLastTs;
    if (idleFor >= WHEEL_IDLE_MS) {
      wheelOverPx = 0;
      startSpringReturn(getEffectiveY(), ts);
      return;
    }
    wheelWatchdogRaf = requestFrame(checkWheelIdle);
  };

  const ensureWheelIdleWatchdog = () => {
    if (!wheelWatchdogRaf) {
      wheelWatchdogRaf = requestFrame(checkWheelIdle);
    }
  };

  const unbindWindowDrag = () => {
    if (!windowDragBound || !win) return;
    windowDragBound = false;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerEnd);
    win.removeEventListener('pointercancel', onPointerEnd);
    win.removeEventListener('blur', onPointerEnd);
    win.removeEventListener('dragstart', onPointerEnd);
    if (doc) {
      doc.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };

  const finishDrag = () => {
    unbindWindowDrag();
    if (drag && drag.maxAbsOver > 12) {
      suppressClickUntil = nowMs() + 80;
    }
    drag = null;
    startSpringReturn();
  };

  function onVisibilityChange() {
    if (doc && doc.hidden) {
      if (drag) {
        unbindWindowDrag();
        drag = null;
      }
      resetWheelTracking();
      settleToZeroImmediate();
    }
  }

  const handleVerticalStep = (clientX, clientY) => {
    if (!drag) return false;
    if (isReducedMotion()) {
      finishDrag();
      return false;
    }

    const dx = clientX - drag.startX;
    const dyTotal = clientY - drag.startY;
    const stepDy = clientY - drag.lastY;
    drag.lastY = clientY;

    if (!drag.axis) {
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dyTotal)) {
        unbindWindowDrag();
        drag = null;
        if (isActiveOrStretched()) startSpringReturn();
        return false;
      }
      if (Math.abs(dyTotal) < 4) return false;
      drag.axis = 'y';
    }

    if (Math.abs(stepDy) < 0.01) return Math.abs(getEffectiveY()) > 0.01;

    if (Math.abs(getEffectiveY()) < 0.01 && hasScrollableInnerVerticalAncestor(drag.target, stepDy, scrollEl)) {
      return false;
    }

    const { atTop, atBottom } = getBoundaryState();
    const h = getViewportHeight();

    if (overPx !== 0) {
      overPx = clampRawInput(overPx + stepDy, h);
      if (overPx < 0 && !atBottom) {
        overPx = 0;
        settleToZeroImmediate();
        return false;
      }
      if (overPx > 0 && !atTop) {
        overPx = 0;
        settleToZeroImmediate();
        return false;
      }
    } else if ((atTop && stepDy > 0) || (atBottom && stepDy < 0)) {
      overPx = clampRawInput(stepDy, h);
    } else {
      return false;
    }

    if (overPx !== 0) {
      const nextY = computeRubberBandOffset(overPx, h);
      drag.maxAbsOver = Math.max(drag.maxAbsOver, Math.abs(overPx));
      scheduleStretchCommit(nextY, { autoSpringOnNextFrame: false });
      if (drag.pointerType === 'mouse' && drag.maxAbsOver > 6 && win) {
        try {
          win.getSelection?.()?.removeAllRanges?.();
        } catch {
          // Ignore selection API errors
        }
      }
      return true;
    }

    settleToZeroImmediate();
    return false;
  };

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.pointerType === 'mouse' && typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
      finishDrag();
      return;
    }
    handleVerticalStep(e.clientX, e.clientY);
  }

  function onPointerEnd(e) {
    if (!drag) return;
    if (e && typeof e.pointerId === 'number' && e.pointerId !== drag.pointerId) return;
    finishDrag();
  }

  scrollEl.addEventListener(
    'pointerdown',
    (e) => {
      suppressClickUntil = 0;
      if (isReducedMotion()) {
        if (isActiveOrStretched()) settleToZeroImmediate();
        return;
      }
      if (e.isPrimary === false) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isExcludedTarget(e.target)) {
        resetWheelTracking();
        if (isActiveOrStretched()) settleToZeroImmediate();
        return;
      }

      // Catch in-flight bounce seamlessly if user grabs the content;
      // otherwise clear wheel state cleanly
      resetWheelTracking();
      if (spring || pendingStretchY !== null || Math.abs(currentY) > SETTLE_EPSILON_PX) {
        const caughtY = getEffectiveY();
        cancelSpring();
        cancelStretchRaf();
        if (isInteractiveControlTarget(e.target)) {
          // Settle cleanly so clicks on buttons/toggles/pills never shift mid-tap
          settleToZeroImmediate();
          overPx = 0;
        } else {
          overPx = invertRubberBandOffset(caughtY, getViewportHeight());
        }
      } else {
        overPx = 0;
      }

      drag = {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'mouse',
        startX: e.clientX,
        startY: e.clientY,
        lastY: e.clientY,
        axis: null,
        target: e.target,
        maxAbsOver: 0
      };

      if (!windowDragBound && win) {
        windowDragBound = true;
        win.addEventListener('pointermove', onPointerMove, { passive: true });
        win.addEventListener('pointerup', onPointerEnd, { passive: true });
        win.addEventListener('pointercancel', onPointerEnd, { passive: true });
        win.addEventListener('blur', onPointerEnd, { passive: true });
        win.addEventListener('dragstart', onPointerEnd, { passive: true });
        if (doc) {
          doc.addEventListener('visibilitychange', onVisibilityChange, { passive: true });
        }
      }
    },
    { passive: true, signal }
  );

  // Prevent browser pull-to-refresh / pointercancel ONLY when actively overscrolling via touch
  scrollEl.addEventListener(
    'touchmove',
    (e) => {
      if (!drag || drag.pointerType !== 'touch' || isReducedMotion()) return;
      if (!e.touches || e.touches.length !== 1) return;
      const t = e.touches[0];
      const { atTop, atBottom } = getBoundaryState();
      const stepHint = t.clientY - drag.lastY;
      const wouldOverscroll =
        Math.abs(getEffectiveY()) > 0.01 ||
        (Math.abs(t.clientY - drag.startY) > Math.abs(t.clientX - drag.startX) &&
          ((atTop && stepHint > 0) || (atBottom && stepHint < 0)));
      if (wouldOverscroll && e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false, signal }
  );

  scrollEl.addEventListener(
    'touchend',
    () => {
      if (drag && drag.pointerType === 'touch') {
        finishDrag();
      }
    },
    { passive: true, signal }
  );

  scrollEl.addEventListener(
    'touchcancel',
    () => {
      if (drag && drag.pointerType === 'touch') {
        finishDrag();
      }
    },
    { passive: true, signal }
  );

  // Passive wheel/trackpad overscroll at top and bottom boundaries on desktop.
  // Distinguishes active pulls from discrete mouse-wheel notches and OS trackpad
  // momentum tails so release begins immediately instead of hanging for ~2 seconds.
  scrollEl.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || drag) return;
      if (isReducedMotion()) {
        if (isActiveOrStretched()) settleToZeroImmediate();
        return;
      }

      const dx = Number(e.deltaX) || 0;
      const dyRaw = Number(e.deltaY) || 0;
      if (Math.abs(dx) > Math.abs(dyRaw)) return;
      const mode = Number(e.deltaMode) || 0;
      const scale = mode === 1 ? LINE_DELTA_PX : mode === 2 ? PAGE_DELTA_PX : 1;
      const dy = dyRaw * scale;
      const absDy = Math.abs(dy);
      if (absDy < 0.5) return;

      const pullDy = -dy;
      const pullDir = pullDy > 0 ? 1 : -1;
      if (hasScrollableInnerVerticalAncestor(e.target, pullDy, scrollEl)) return;

      const now = nowMs();
      const { atTop, atBottom } = getBoundaryState();
      const pushingBoundary = (atTop && pullDy > 0) || (atBottom && pullDy < 0);

      if (!pushingBoundary) {
        resetWheelTracking();
        if (isActiveOrStretched()) {
          settleToZeroImmediate();
        }
        return;
      }

      // 1. Filter out trailing decaying OS momentum ticks after release has already started
      if (wheelMomentumIgnoreDir === pullDir) {
        const gap = now - wheelMomentumIgnoreTs;
        const isFreshPush =
          gap >= MOMENTUM_IGNORE_GAP_MS ||
          absDy > Math.max(wheelMomentumLastAbsDy * 1.55 + 4, 18);
        if (!isFreshPush) {
          wheelMomentumIgnoreTs = now;
          wheelMomentumLastAbsDy = Math.min(wheelMomentumLastAbsDy, absDy);
          return;
        }
        wheelMomentumIgnoreDir = 0;
        wheelMomentumLastAbsDy = 0;
      } else if (wheelMomentumIgnoreDir !== 0) {
        wheelMomentumIgnoreDir = 0;
        wheelMomentumLastAbsDy = 0;
      }

      // 2. Track burst peak & monotonic decay to detect OS trackpad inertia vs active push
      const dt = wheelLastTs > 0 ? now - wheelLastTs : Infinity;
      const isNewBurst = dt > 120 || wheelDir !== pullDir;
      const isDiscreteWheel =
        mode !== 0 || (isNewBurst && absDy >= 90 && Number.isInteger(dyRaw));

      if (isNewBurst) {
        wheelDir = pullDir;
        wheelPeakAbsDy = absDy;
        wheelPrevAbsDy = absDy;
        wheelDecayStreak = 0;
      } else {
        if (absDy > wheelPeakAbsDy) {
          wheelPeakAbsDy = absDy;
          wheelDecayStreak = 0;
        } else if (absDy <= wheelPrevAbsDy * 0.94 + 0.25) {
          wheelDecayStreak += 1;
        } else if (absDy > wheelPrevAbsDy * 1.15 + 1.5) {
          wheelDecayStreak = 0;
        }
        wheelPrevAbsDy = absDy;
      }
      wheelLastTs = now;

      // 3. Detect trackpad OS inertia tail immediately and start the 442ms spring right away
      const activeOffset = getEffectiveY();
      const isMomentumTail =
        !isDiscreteWheel &&
        !isNewBurst &&
        Math.abs(activeOffset) > 0.5 &&
        ((wheelDecayStreak >= 2 && absDy < wheelPeakAbsDy * 0.75) ||
          (wheelPeakAbsDy >= 8 && absDy <= 4) ||
          wheelDecayStreak >= 3);

      if (isMomentumTail) {
        wheelMomentumIgnoreDir = pullDir;
        wheelMomentumIgnoreTs = now;
        wheelMomentumLastAbsDy = absDy;
        wheelOverPx = 0;
        startSpringReturn(activeOffset, now);
        return;
      }

      // 4. Seamlessly catch an in-flight spring bounce if a fresh wheel push arrives
      const h = getViewportHeight();
      if (spring) {
        const caughtY = currentY;
        cancelSpring();
        wheelOverPx = invertRubberBandOffset(caughtY, h);
      }

      wheelOverPx = clampRawInput(wheelOverPx + pullDy * 0.65, h);
      const nextY = computeRubberBandOffset(wheelOverPx, h);

      if (isDiscreteWheel) {
        // Discrete mouse wheel notch: paint the elastic nudge on this frame, then begin
        // the 442ms spring return immediately on the very next animation frame.
        wheelOverPx = 0;
        scheduleStretchCommit(nextY, { autoSpringOnNextFrame: true });
      } else {
        scheduleStretchCommit(nextY, { autoSpringOnNextFrame: false });
        ensureWheelIdleWatchdog();
      }
    },
    { passive: true, signal }
  );

  // If normal scrolling (keyboard, scrollbar drag, programmatic scroll) moves away
  // from the stretched boundary, settle overscroll cleanly to exact 0.
  scrollEl.addEventListener(
    'scroll',
    () => {
      if (!isActiveOrStretched()) return;
      const y = getEffectiveY();
      const { atTop, atBottom } = getBoundaryState();
      if ((y > 0.01 && !atTop) || (y < -0.01 && !atBottom)) {
        resetWheelTracking();
        settleToZeroImmediate();
      }
    },
    { passive: true, signal }
  );

  // Resize / orientation change settles cleanly with no stuck offset
  const onViewportChange = () => {
    if (drag) {
      unbindWindowDrag();
      drag = null;
    }
    resetWheelTracking();
    settleToZeroImmediate();
  };
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onViewportChange, { passive: true, signal });
    win.addEventListener('orientationchange', onViewportChange, { passive: true, signal });
  }

  // React dynamically if user toggles OS reduced-motion preference while page is open
  let motionMediaQuery = null;
  const onReducedMotionChange = (evt) => {
    if (evt && evt.matches) {
      if (drag) {
        unbindWindowDrag();
        drag = null;
      }
      resetWheelTracking();
      settleToZeroImmediate();
    }
  };
  if (win && typeof win.matchMedia === 'function') {
    try {
      motionMediaQuery = win.matchMedia('(prefers-reduced-motion: reduce)');
      if (motionMediaQuery && typeof motionMediaQuery.addEventListener === 'function') {
        motionMediaQuery.addEventListener('change', onReducedMotionChange);
      }
    } catch {
      motionMediaQuery = null;
    }
  }

  // Suppress stray click ONLY after a real rubber-band drag release (>12px overscroll);
  // never block normal clicks on pills, buttons, toggles, or links.
  scrollEl.addEventListener(
    'click',
    (e) => {
      if (suppressClickUntil && nowMs() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      suppressClickUntil = 0;
      if (isActiveOrStretched() && isInteractiveControlTarget(e.target)) {
        resetWheelTracking();
        settleToZeroImmediate();
      }
    },
    { capture: true, signal }
  );

  return () => {
    disposed = true;
    unbindWindowDrag();
    resetWheelTracking();
    cancelStretchRaf();
    cancelSpring();
    controller.abort();
    if (motionMediaQuery && typeof motionMediaQuery.removeEventListener === 'function') {
      try {
        motionMediaQuery.removeEventListener('change', onReducedMotionChange);
      } catch {
        // Ignore cleanup errors
      }
    }
    drag = null;
    overPx = 0;
    suppressClickUntil = 0;
    currentY = 0;
    listEl.removeAttribute('data-dragging');
    listEl.style.removeProperty('--y');
    listEl.style.removeProperty('will-change');
    listEl.style.removeProperty('translate');
    notifyFrameSync(0);
  };
}
