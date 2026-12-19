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
 * - Single-unit animation: drives one `--y` offset on `.workspace-stack` via CSS
 *   `translate` (independent of child card `transform` animations) and notifies
 *   synchronous frame listeners (including the WebGL Liquid Glass stage `#lg-gl`)
 *   in the exact same animation frame.
 * - Hold/hand-only & single gentle bounce back: holds stretch ONLY while touch/pointer
 *   is actually down; immediately springs back to 0 on touchend, touchcancel, pointerup,
 *   pointercancel, mouseup, lostpointercapture, window blur, contextmenu, dragstart,
 *   or pointer leaving with button released. Wheel/trackpad gestures (no pointer down)
 *   stretch strictly on active hand pull, release into ONE single gentle 442ms bounce back,
 *   and lock out same-direction trackpad inertia for the entire bounce-back and OS coasting
 *   tail (using a decaying upper envelope, never Math.min) so pulling hard at the top or
 *   bottom can NEVER bounce twice.
 * - Respects `prefers-reduced-motion: reduce` (no bounce, instant return to 0).
 */

export const RUBBER_BAND_STIFFNESS = 439;
export const RUBBER_BAND_DAMPING = 41.9;
export const RUBBER_BAND_RESISTANCE = 0.55;
export const RUBBER_BAND_SETTLE_MS = 442;
export const RUBBER_BAND_MAX_OFFSET_PX = 120;
export const RUBBER_BAND_MAX_VIEWPORT_RATIO = 0.22;

const LINE_DELTA_PX = 24;
const PAGE_DELTA_PX = 120;
export const RUBBER_BAND_WHEEL_IDLE_MS = 140;
export const RUBBER_BAND_WHEEL_MAX_HOLD_MS = 450;
export const RUBBER_BAND_WHEEL_TAIL_DELTA_PX = 6;
export const RUBBER_BAND_WHEEL_TAIL_VELOCITY_PX_S = 260;
export const RUBBER_BAND_WHEEL_MICRO_DELTA_PX = 1.5;
export const RUBBER_BAND_WHEEL_TAIL_RELEASE_SAMPLES = 2;
export const RUBBER_BAND_WHEEL_TAIL_GAP_MS = 220;
export const RUBBER_BAND_WHEEL_FRESH_PAUSE_MS = 95;
export const RUBBER_BAND_WHEEL_FRESH_PAUSE_MIN_DELTA_PX = 6;
export const RUBBER_BAND_WHEEL_TAIL_LOCK_MS = 40;
export const RUBBER_BAND_WHEEL_SURGE_MIN_SMOOTH_PX = 14;
export const RUBBER_BAND_WHEEL_SURGE_MIN_DELTA_PX = 18;
export const RUBBER_BAND_WHEEL_SURGE_RATIO = 1.45;
export const RUBBER_BAND_WHEEL_INSTANT_SURGE_MIN_DELTA_PX = 44;
export const RUBBER_BAND_WHEEL_INSTANT_SURGE_MIN_SMOOTH_PX = 26;
export const RUBBER_BAND_WHEEL_INSTANT_SURGE_RATIO = 2.2;
export const RUBBER_BAND_WHEEL_REENGAGE_MIN_DELTA_PX = 18;
export const RUBBER_BAND_WHEEL_REENGAGE_RATIO = 1.45;
const WHEEL_OPPOSITE_JITTER_MAX_PX = 3;
const WHEEL_COAST_ENTRY_DECAY_SAMPLES = 5;
const WHEEL_COAST_ENTRY_GAP_MS = 80;
const WHEEL_MIN_DT_MS = 8;
const WHEEL_MAX_DT_MS = 80;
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
  const customClock = typeof options.now === 'function';
  const nowMs = customClock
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
  let springSafetyTimer = 0;

  // Wheel / trackpad session & momentum-tail tracking.
  // A wheel gesture has no pointer/finger down and is NEVER held indefinitely:
  // stretches smoothly on active hand pull, releases into ONE single gentle 442ms
  // spring return, and distinguishes same-flick decaying OS inertia from a genuine
  // repeated hand pull so repeated hard trackpad pulls catch seamlessly without stutter.
  let wheelSessionActive = false;
  let wheelSessionStartTs = 0;
  let wheelLastActiveTs = 0;
  let wheelPrevEventTs = 0;
  let wheelPrevAbsDy = 0;
  let wheelPeakAbsDy = 0;
  let wheelSessionLastSmoothAbsDy = 0;
  let wheelSessionMinSmoothAbsDy = 0;
  let wheelEventCount = 0;
  let wheelDecayCount = 0;
  let wheelDirection = 0; // +1 (top overscroll pull-down) or -1 (bottom overscroll pull-up)
  let wheelLastWasDiscrete = false;
  let wheelWatchdogRaf = 0;
  let wheelSafetyTimer = 0;

  // Mid-page coasting tracker: detects pure decaying OS inertia reaching a boundary
  // after the user's hand already lifted off the trackpad ("hold/hand only").
  let scrollCoastDir = 0;
  let scrollCoastPeakAbsDy = 0;
  let scrollCoastPrevAbsDy = 0;
  let scrollCoastPrevTs = 0;
  let scrollCoastDecayCount = 0;

  // Post-release single-bounce inertia filter:
  // Tracks ONLY the decaying 2-sample smoothed floor of the inertia tail (never inflated),
  // so 2x-3x frame-coalescing jitter can never double-bounce, while a genuine repeated
  // hard pull (after a finger-reposition pause or fresh hand acceleration surge) catches
  // seamlessly from `currentY` just like touch with zero drop or stutter.
  let wheelTailActive = false;
  let wheelTailDirection = 0;
  let wheelTailPrevAbsDy = 0;
  let wheelTailMinSmoothAbsDy = 0;
  let wheelTailSurgeStreak = 0;
  let wheelTailLastTs = 0;
  let wheelTailStartTs = 0;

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

  const applyIdleStyles = (hadVisibleOffset = false) => {
    listEl.style.removeProperty('--y');
    listEl.style.removeProperty('will-change');
    listEl.style.translate = 'none';
    if (hadVisibleOffset && listEl.hasAttribute('data-dragging') && typeof listEl.offsetHeight === 'number') {
      void listEl.offsetHeight;
    }
    listEl.removeAttribute('data-dragging');
  };

  const commitOffset = (y, active) => {
    const prevY = currentY;
    const safeY = Math.abs(y) < 0.005 ? 0 : y;
    currentY = safeY;
    if (!active || safeY === 0) {
      currentY = 0;
      applyIdleStyles(Math.abs(prevY) > 0.5);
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
  applyIdleStyles(false);

  const cancelStretchRaf = () => {
    if (stretchRaf) {
      cancelFrame(stretchRaf);
      stretchRaf = 0;
    }
    pendingStretchY = null;
  };

  const cancelSpring = () => {
    if (springRaf) {
      cancelFrame(springRaf);
      springRaf = 0;
    }
    if (springSafetyTimer) {
      clearTimeout(springSafetyTimer);
      springSafetyTimer = 0;
    }
    spring = null;
  };

  const cancelWheelWatchdog = () => {
    if (wheelWatchdogRaf) {
      cancelFrame(wheelWatchdogRaf);
      wheelWatchdogRaf = 0;
    }
    if (wheelSafetyTimer) {
      clearTimeout(wheelSafetyTimer);
      wheelSafetyTimer = 0;
    }
  };

  const clearScrollCoastTracking = () => {
    scrollCoastDir = 0;
    scrollCoastPeakAbsDy = 0;
    scrollCoastPrevAbsDy = 0;
    scrollCoastPrevTs = 0;
    scrollCoastDecayCount = 0;
  };

  const clearWheelTail = () => {
    wheelTailActive = false;
    wheelTailDirection = 0;
    wheelTailPrevAbsDy = 0;
    wheelTailMinSmoothAbsDy = 0;
    wheelTailSurgeStreak = 0;
    wheelTailLastTs = 0;
    wheelTailStartTs = 0;
  };

  const resetWheelTracking = (clearTail = true) => {
    cancelWheelWatchdog();
    wheelOverPx = 0;
    wheelSessionActive = false;
    wheelSessionStartTs = 0;
    wheelLastActiveTs = 0;
    wheelPrevEventTs = 0;
    wheelPrevAbsDy = 0;
    wheelPeakAbsDy = 0;
    wheelSessionLastSmoothAbsDy = 0;
    wheelSessionMinSmoothAbsDy = 0;
    wheelEventCount = 0;
    wheelDecayCount = 0;
    wheelDirection = 0;
    wheelLastWasDiscrete = false;
    if (clearTail) {
      clearWheelTail();
    }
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
    resetWheelTracking(false);
    overPx = 0;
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

  const stepSpring = () => {
    springRaf = 0;
    if (disposed || !spring) return;
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    // Always use the exact same clock as `spring.startMs` so Safari/WebView rAF
    // timestamp epoch differences can never freeze `elapsed` at 0.
    const ts = nowMs();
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
    resetWheelTracking(false);
    overPx = 0;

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

    // Wall-clock safety backstop in real browsers so suspended/throttled rAF can never leave displacement stuck
    if (!customClock && typeof setTimeout === 'function') {
      springSafetyTimer = setTimeout(() => {
        springSafetyTimer = 0;
        if (!disposed && spring) {
          settleToZeroImmediate();
        }
      }, RUBBER_BAND_SETTLE_MS + 120);
    }
  };

  const flushStretchFrame = () => {
    stretchRaf = 0;
    if (disposed) return;
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    const y = pendingStretchY;
    pendingStretchY = null;

    if (y === null) return;

    if (Math.abs(y) < 0.01) {
      commitOffset(0, false);
      return;
    }

    commitOffset(y, true);
  };

  const scheduleStretchCommit = (nextY) => {
    if (isReducedMotion()) {
      settleToZeroImmediate();
      return;
    }
    cancelSpring();
    pendingStretchY = nextY;
    if (!stretchRaf) {
      stretchRaf = requestFrame(flushStretchFrame);
    }
  };

  const releaseWheelToSpring = (
    ts = nowMs(),
    tailDir = wheelDirection,
    lastAbsDy = wheelPrevAbsDy,
    lastSmoothAbsDy = wheelSessionLastSmoothAbsDy,
    activateTail = !wheelLastWasDiscrete,
    lastEventTs = wheelPrevEventTs || ts
  ) => {
    const releaseY = getEffectiveY();
    const effectiveDir = tailDir || (releaseY > 0 ? 1 : releaseY < 0 ? -1 : 0);
    const shouldAbsorbTail = Boolean(activateTail && effectiveDir);
    const safeLastAbsDy = Math.max(0, Number(lastAbsDy) || 0);
    const safeLastSmooth = Math.max(safeLastAbsDy, Number(lastSmoothAbsDy) || 0);
    resetWheelTracking(false);
    if (shouldAbsorbTail) {
      wheelTailActive = true;
      wheelTailDirection = effectiveDir;
      wheelTailPrevAbsDy = safeLastAbsDy;
      wheelTailMinSmoothAbsDy = safeLastSmooth;
      wheelTailSurgeStreak = 0;
      wheelTailLastTs = lastEventTs;
      wheelTailStartTs = ts;
    } else {
      clearWheelTail();
    }
    startSpringReturn(releaseY, ts);
  };

  const checkWheelIdle = () => {
    wheelWatchdogRaf = 0;
    if (disposed || drag || spring) return;
    if (!wheelSessionActive || Math.abs(getEffectiveY()) < SETTLE_EPSILON_PX) {
      resetWheelTracking(false);
      return;
    }

    const ts = nowMs();
    const activeIdleFor = ts - wheelLastActiveTs;
    const sessionElapsed = ts - wheelSessionStartTs;
    if (
      activeIdleFor >= RUBBER_BAND_WHEEL_IDLE_MS ||
      sessionElapsed >= RUBBER_BAND_WHEEL_MAX_HOLD_MS
    ) {
      releaseWheelToSpring(
        ts,
        wheelDirection,
        wheelPrevAbsDy,
        wheelSessionLastSmoothAbsDy,
        !wheelLastWasDiscrete,
        wheelPrevEventTs || ts
      );
      return;
    }
    wheelWatchdogRaf = requestFrame(checkWheelIdle);
  };

  const ensureWheelIdleWatchdog = (rearmSafetyTimer = false) => {
    if (!wheelWatchdogRaf) {
      wheelWatchdogRaf = requestFrame(checkWheelIdle);
    }
    if (!customClock && typeof setTimeout === 'function') {
      if (wheelSafetyTimer && !rearmSafetyTimer) {
        return;
      }
      if (wheelSafetyTimer) {
        clearTimeout(wheelSafetyTimer);
        wheelSafetyTimer = 0;
      }
      const ts = nowMs();
      const remainingActiveMs = Math.max(0, RUBBER_BAND_WHEEL_IDLE_MS - (ts - wheelLastActiveTs));
      const remainingSessionMs = Math.max(0, RUBBER_BAND_WHEEL_MAX_HOLD_MS - (ts - wheelSessionStartTs));
      const waitMs = Math.min(remainingActiveMs, remainingSessionMs) + 25;
      wheelSafetyTimer = setTimeout(() => {
        wheelSafetyTimer = 0;
        if (
          !disposed &&
          !drag &&
          !spring &&
          wheelSessionActive &&
          Math.abs(getEffectiveY()) >= SETTLE_EPSILON_PX
        ) {
          const now = nowMs();
          const activeIdleFor = now - wheelLastActiveTs;
          const sessionElapsed = now - wheelSessionStartTs;
          if (
            activeIdleFor >= RUBBER_BAND_WHEEL_IDLE_MS - 10 ||
            sessionElapsed >= RUBBER_BAND_WHEEL_MAX_HOLD_MS - 10
          ) {
            releaseWheelToSpring(
              now,
              wheelDirection,
              wheelPrevAbsDy,
              wheelSessionLastSmoothAbsDy,
              !wheelLastWasDiscrete,
              wheelPrevEventTs || now
            );
          } else {
            ensureWheelIdleWatchdog(true);
          }
        }
      }, waitMs);
    }
  };

  function onSelectStart(e) {
    if (drag && drag.pointerType === 'mouse' && (Math.abs(overPx) > 0.01 || Math.abs(getEffectiveY()) > 0.01)) {
      if (e && e.cancelable !== false && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
    }
  }

  const unbindWindowDrag = () => {
    if (!windowDragBound || !win) return;
    windowDragBound = false;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerEnd, true);
    win.removeEventListener('pointercancel', onPointerEnd, true);
    win.removeEventListener('mouseup', onMouseUp, true);
    win.removeEventListener('touchend', onGlobalTouchEnd, true);
    win.removeEventListener('touchcancel', onGlobalTouchCancel, true);
    win.removeEventListener('dragstart', onForcedRelease, true);
    win.removeEventListener('contextmenu', onForcedRelease, true);
    if (doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('selectstart', onSelectStart);
      doc.removeEventListener('pointerleave', onDocumentPointerLeave);
      doc.removeEventListener('mouseleave', onDocumentPointerLeave);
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

  // Fail-safe release if displacement somehow exists without an active drag or spring
  const ensureReleasedIfStretched = () => {
    if (drag) {
      finishDrag();
    } else if (isActiveOrStretched() && !spring && !wheelWatchdogRaf) {
      startSpringReturn();
    }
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

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisibilityChange, { passive: true, signal });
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

    // While holding still in a stretched position, keep current offset steadily until release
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
      scheduleStretchCommit(nextY);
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
    if (!drag) {
      // Defensive recovery: if mouse moves with no buttons down while somehow stuck stretched
      if (
        e &&
        e.pointerType === 'mouse' &&
        typeof e.buttons === 'number' &&
        e.buttons === 0 &&
        isActiveOrStretched() &&
        !spring &&
        !wheelWatchdogRaf
      ) {
        startSpringReturn();
      }
      return;
    }
    if (drag.pointerId !== null && typeof e.pointerId === 'number' && e.pointerId !== drag.pointerId) return;
    if (drag.pointerType === 'mouse' && typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
      finishDrag();
      return;
    }
    drag.pointerMovedAtY = e.clientY;
    handleVerticalStep(e.clientX, e.clientY);
  }

  function onPointerEnd(e) {
    if (!drag) {
      ensureReleasedIfStretched();
      return;
    }
    // Always finish on pointercancel or matching pointerId (or missing pointerId / touch)
    if (
      e &&
      e.type !== 'pointercancel' &&
      drag.pointerId !== null &&
      typeof e.pointerId === 'number' &&
      e.pointerId !== drag.pointerId
    ) {
      return;
    }
    finishDrag();
  }

  function onMouseUp() {
    if (drag && drag.pointerType === 'mouse') {
      finishDrag();
      return;
    }
    ensureReleasedIfStretched();
  }

  function onGlobalTouchEnd(e) {
    // When no touches remain active on screen, release unconditionally
    if (!e || !e.touches || e.touches.length === 0) {
      if (drag) {
        finishDrag();
      } else {
        ensureReleasedIfStretched();
      }
      return;
    }
    if (drag && drag.touchId !== null) {
      const stillDown = Array.from(e.touches).some((t) => t.identifier === drag.touchId);
      if (!stillDown) {
        finishDrag();
      }
    }
  }

  function onGlobalTouchCancel() {
    if (drag) {
      finishDrag();
    } else {
      ensureReleasedIfStretched();
    }
  }

  function onForcedRelease() {
    if (drag) {
      finishDrag();
    } else {
      ensureReleasedIfStretched();
    }
  }

  function onDocumentPointerLeave(e) {
    if (!drag || drag.pointerType !== 'mouse') return;
    // If the mouse left the viewport/iframe without the primary button held (or button state unknown), release
    if (!e || typeof e.buttons !== 'number' || (e.buttons & 1) === 0) {
      finishDrag();
    }
  }

  const bindWindowDrag = () => {
    if (windowDragBound || !win) return;
    windowDragBound = true;
    win.addEventListener('pointermove', onPointerMove, { passive: true });
    win.addEventListener('pointerup', onPointerEnd, { capture: true, passive: true });
    win.addEventListener('pointercancel', onPointerEnd, { capture: true, passive: true });
    win.addEventListener('mouseup', onMouseUp, { capture: true, passive: true });
    win.addEventListener('touchend', onGlobalTouchEnd, { capture: true, passive: true });
    win.addEventListener('touchcancel', onGlobalTouchCancel, { capture: true, passive: true });
    win.addEventListener('dragstart', onForcedRelease, { capture: true, passive: true });
    win.addEventListener('contextmenu', onForcedRelease, { capture: true, passive: true });
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('selectstart', onSelectStart);
      doc.addEventListener('pointerleave', onDocumentPointerLeave, { passive: true });
      doc.addEventListener('mouseleave', onDocumentPointerLeave, { passive: true });
    }
  };

  const beginDragSession = ({ pointerId = null, touchId = null, pointerType = 'mouse', clientX, clientY, target }) => {
    resetWheelTracking();
    clearScrollCoastTracking();
    if (spring || pendingStretchY !== null || Math.abs(currentY) > SETTLE_EPSILON_PX) {
      const caughtY = getEffectiveY();
      cancelSpring();
      cancelStretchRaf();
      if (isInteractiveControlTarget(target)) {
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
      pointerId,
      touchId,
      pointerType,
      startX: clientX,
      startY: clientY,
      lastY: clientY,
      touchLastY: clientY,
      pointerMovedAtY: null,
      axis: null,
      target,
      maxAbsOver: 0
    };

    bindWindowDrag();
  };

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

      beginDragSession({
        pointerId: typeof e.pointerId === 'number' ? e.pointerId : null,
        touchId: null,
        pointerType: e.pointerType || 'mouse',
        clientX: e.clientX,
        clientY: e.clientY,
        target: e.target
      });
    },
    { passive: true, signal }
  );

  // Touch fallback: if a touch browser begins a gesture without pointerdown, or to record touchId
  scrollEl.addEventListener(
    'touchstart',
    (e) => {
      if (isReducedMotion()) {
        if (isActiveOrStretched()) settleToZeroImmediate();
        return;
      }
      if (!e.touches || e.touches.length !== 1) return;
      if (isExcludedTarget(e.target)) return;
      const t = e.touches[0];
      if (drag && drag.pointerType === 'touch') {
        drag.touchId = typeof t.identifier === 'number' ? t.identifier : null;
        return;
      }
      if (!drag) {
        beginDragSession({
          pointerId: null,
          touchId: typeof t.identifier === 'number' ? t.identifier : null,
          pointerType: 'touch',
          clientX: t.clientX,
          clientY: t.clientY,
          target: e.target
        });
      }
    },
    { passive: true, signal }
  );

  scrollEl.addEventListener(
    'lostpointercapture',
    () => {
      if (drag) finishDrag();
    },
    { passive: true, signal }
  );

  // Prevent browser pull-to-refresh / pointercancel ONLY when actively overscrolling via touch.
  // Tracks `drag.touchLastY` independently of `drag.lastY` so pointermove ordering never zeroes step deltas,
  // and drives vertical stretch directly if a touch-only browser omits pointermove.
  scrollEl.addEventListener(
    'touchmove',
    (e) => {
      if (!drag || drag.pointerType !== 'touch' || isReducedMotion()) return;
      if (!e.touches || e.touches.length !== 1) return;
      const t = e.touches[0];
      const touchStepDy = t.clientY - drag.touchLastY;
      drag.touchLastY = t.clientY;
      const totalDy = t.clientY - drag.startY;
      const totalDx = t.clientX - drag.startX;

      // If pointermove did NOT already process this Y coordinate (e.g. iOS Safari after preventDefault),
      // drive handleVerticalStep directly from touchmove so stretch tracks finger smoothly.
      if (drag.pointerMovedAtY === null || Math.abs(drag.pointerMovedAtY - t.clientY) > 0.5) {
        handleVerticalStep(t.clientX, t.clientY);
      }

      if (Math.abs(overPx) > 0.01 || Math.abs(getEffectiveY()) > 0.01) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const { atTop, atBottom } = getBoundaryState();
      const pullIntent = Math.abs(touchStepDy) > 0.01 ? touchStepDy : totalDy;
      const isVertical = Math.abs(totalDy) >= Math.abs(totalDx);
      const wouldOverscroll =
        isVertical &&
        ((atTop && pullIntent > 0) || (atBottom && pullIntent < 0)) &&
        !hasScrollableInnerVerticalAncestor(drag.target, pullIntent, scrollEl);
      if (wouldOverscroll && e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false, signal }
  );

  scrollEl.addEventListener(
    'touchend',
    (e) => {
      onGlobalTouchEnd(e);
    },
    { passive: true, signal }
  );

  scrollEl.addEventListener(
    'touchcancel',
    () => {
      onGlobalTouchCancel();
    },
    { passive: true, signal }
  );

  // Wheel/trackpad overscroll at top and bottom boundaries on desktop.
  // - Prevents native browser elastic bounce strictly when pushing past a boundary so
  //   macOS Safari/Chrome never double-bounce alongside our unified JS rubber-band.
  // - Stretches smoothly ONCE on active hand pull, never releasing prematurely mid-pull.
  // - Once the single gentle 442ms spring return starts, locks out ALL same-direction
  //   trackpad events during the entire bounce-back AND throughout any continuing OS
  //   inertia tail (using a decaying upper envelope, never Math.min) so a hard pull
  //   at top or bottom can NEVER bounce twice.
  scrollEl.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || drag) return;
      if (isReducedMotion()) {
        resetWheelTracking(true);
        clearScrollCoastTracking();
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
      if (absDy < 0.01) return;

      const pullDy = -dy;
      const dir = pullDy > 0 ? 1 : -1;
      if (hasScrollableInnerVerticalAncestor(e.target, pullDy, scrollEl)) return;

      const now = nowMs();
      const isDiscreteWheel = mode !== 0;
      const { atTop, atBottom } = getBoundaryState();
      const pushingBoundary = (atTop && pullDy > 0) || (atBottom && pullDy < 0);

      if (!pushingBoundary) {
        // Ignore tiny finger-reposition / touch-down micro-jitter on trackpads so
        // an incidental 1-2px opposite tick between repeated pulls never teleports
        // an active stretch or bounce straight to 0.
        if (!isDiscreteWheel && absDy < WHEEL_OPPOSITE_JITTER_MAX_PX && isActiveOrStretched()) {
          return;
        }
        resetWheelTracking(true);
        if (isActiveOrStretched()) {
          settleToZeroImmediate();
        }
        // Track pure decaying mid-page trackpad coasting so hand-off inertia hitting
        // scrollTop === 0 / maxScroll does not fire a spurious momentum bounce.
        if (!isDiscreteWheel && absDy >= 0.5) {
          if (
            scrollCoastDir !== dir ||
            now - scrollCoastPrevTs > WHEEL_COAST_ENTRY_GAP_MS
          ) {
            scrollCoastDir = dir;
            scrollCoastPeakAbsDy = absDy;
            scrollCoastPrevAbsDy = absDy;
            scrollCoastPrevTs = now;
            scrollCoastDecayCount = 0;
          } else {
            if (absDy > scrollCoastPeakAbsDy) {
              scrollCoastPeakAbsDy = absDy;
              scrollCoastDecayCount = 0;
            } else if (absDy <= scrollCoastPrevAbsDy * 1.08 && absDy <= scrollCoastPeakAbsDy * 0.72) {
              scrollCoastDecayCount += 1;
            } else if (absDy > scrollCoastPrevAbsDy * 1.25 && absDy >= 10) {
              scrollCoastDecayCount = 0;
            }
            scrollCoastPrevAbsDy = absDy;
            scrollCoastPrevTs = now;
          }
        } else {
          clearScrollCoastTracking();
        }
        return;
      }

      // Strictly at boundary and pushing further past it: prevent native browser elastic
      // overscroll (e.g. macOS Safari negative scrollTop) so ONLY our single unified JS bounce runs.
      if (e.cancelable !== false && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }

      // Sub-pixel noise (<0.5px): never initiates overscroll and never extends hold.
      if (absDy < 0.5) {
        if (wheelTailActive && dir === wheelTailDirection) {
          wheelTailLastTs = now;
          wheelTailPrevAbsDy = absDy;
          wheelTailMinSmoothAbsDy = Math.min(wheelTailMinSmoothAbsDy, absDy);
        }
        return;
      }

      // Hand-off coasting entry guard: if pure decaying OS inertia scrolled from inside
      // the page and just slammed into top/bottom with no hand actively pushing, absorb it.
      if (
        !isDiscreteWheel &&
        !wheelSessionActive &&
        !wheelTailActive &&
        !spring &&
        scrollCoastDir === dir &&
        scrollCoastDecayCount >= WHEEL_COAST_ENTRY_DECAY_SAMPLES &&
        now - scrollCoastPrevTs <= WHEEL_COAST_ENTRY_GAP_MS &&
        absDy <= Math.max(scrollCoastPrevAbsDy * 1.15, scrollCoastPeakAbsDy * 0.65)
      ) {
        wheelTailActive = true;
        wheelTailDirection = dir;
        wheelTailPrevAbsDy = absDy;
        wheelTailMinSmoothAbsDy = Math.max(absDy, scrollCoastPrevAbsDy);
        wheelTailLastTs = now;
        wheelTailStartTs = now;
        clearScrollCoastTracking();
        return;
      }
      clearScrollCoastTracking();

      // 1. Single-bounce inertia filter & smooth repeated-pull catch:
      // - Absorbs same-flick decaying OS inertia (even under 2x-3x frame-coalescing jitter,
      //   because the 2-sample smoothed floor never inflates and a single 3x spike cannot
      //   pass the two-tier surge check).
      // - Immediately lets a genuine new hand pull (finger-reposition pause >= 95ms with
      //   absDy >= 6, full quiet gap > 220ms, an immediate hard pull surge, or 2 consecutive
      //   elevated pull ticks) catch `currentY` seamlessly just like touch — zero dropped
      //   pulls, zero stutter, zero double bounce.
      if (wheelTailActive) {
        const gap = now - wheelTailLastTs;
        const sameDir = dir === wheelTailDirection;
        const tailElapsed = now - wheelTailStartTs;

        if (isDiscreteWheel || !sameDir) {
          clearWheelTail();
        } else if (gap > RUBBER_BAND_WHEEL_TAIL_GAP_MS) {
          clearWheelTail();
        } else if (
          gap >= RUBBER_BAND_WHEEL_FRESH_PAUSE_MS &&
          absDy >= RUBBER_BAND_WHEEL_FRESH_PAUSE_MIN_DELTA_PX
        ) {
          clearWheelTail();
        } else {
          const smoothAbsDy = (wheelTailPrevAbsDy + absDy) * 0.5;
          const instantSurgeThreshold = Math.max(
            RUBBER_BAND_WHEEL_INSTANT_SURGE_MIN_SMOOTH_PX,
            wheelTailMinSmoothAbsDy * RUBBER_BAND_WHEEL_INSTANT_SURGE_RATIO
          );
          const sustainedSurgeThreshold = Math.max(
            RUBBER_BAND_WHEEL_SURGE_MIN_SMOOTH_PX,
            wheelTailMinSmoothAbsDy * RUBBER_BAND_WHEEL_SURGE_RATIO
          );
          const isInstantHardPull =
            tailElapsed >= RUBBER_BAND_WHEEL_TAIL_LOCK_MS &&
            absDy >= RUBBER_BAND_WHEEL_INSTANT_SURGE_MIN_DELTA_PX &&
            smoothAbsDy >= instantSurgeThreshold;
          const isCandidateSurgeTick =
            tailElapsed >= RUBBER_BAND_WHEEL_TAIL_LOCK_MS &&
            absDy >= RUBBER_BAND_WHEEL_SURGE_MIN_DELTA_PX &&
            smoothAbsDy >= sustainedSurgeThreshold;

          if (isInstantHardPull) {
            clearWheelTail();
          } else if (isCandidateSurgeTick && wheelTailSurgeStreak >= 1) {
            clearWheelTail();
          } else {
            wheelTailSurgeStreak = isCandidateSurgeTick ? wheelTailSurgeStreak + 1 : 0;
            wheelTailLastTs = now;
            wheelTailPrevAbsDy = absDy;
            if (!isCandidateSurgeTick && smoothAbsDy < wheelTailMinSmoothAbsDy) {
              wheelTailMinSmoothAbsDy = smoothAbsDy;
            }
            return;
          }
        }
      }

      const h = getViewportHeight();

      // 2. Seamlessly catch an in-flight spring bounce on genuine fresh input (zero jump/stutter)
      if (spring) {
        const caughtY = currentY;
        cancelSpring();
        wheelOverPx = invertRubberBandOffset(caughtY, h);
        wheelSessionActive = false;
      }

      // 3. Handle sign/direction reversal while overscrolled (e.g. short content at top & bottom)
      if (wheelSessionActive && wheelDirection !== 0 && dir !== wheelDirection) {
        wheelSessionActive = false;
        wheelOverPx = 0;
      }

      // 4. Start or evaluate the current wheel overscroll session
      let isGenuineActiveInput = true;
      wheelLastWasDiscrete = isDiscreteWheel;
      if (!wheelSessionActive) {
        wheelSessionActive = true;
        wheelSessionStartTs = now;
        wheelLastActiveTs = now;
        wheelPrevEventTs = now;
        wheelPrevAbsDy = absDy;
        wheelPeakAbsDy = absDy;
        wheelSessionLastSmoothAbsDy = absDy;
        wheelSessionMinSmoothAbsDy = absDy;
        wheelEventCount = 1;
        wheelDecayCount = 0;
        wheelDirection = dir;
      } else {
        const gapFromPrev = now - wheelPrevEventTs;
        const smoothAbsDy = (wheelPrevAbsDy + absDy) * 0.5;
        const isFreshPullInSession =
          !isDiscreteWheel &&
          ((gapFromPrev >= RUBBER_BAND_WHEEL_FRESH_PAUSE_MS &&
            absDy >= RUBBER_BAND_WHEEL_FRESH_PAUSE_MIN_DELTA_PX) ||
            (wheelDecayCount >= 2 &&
              absDy >= RUBBER_BAND_WHEEL_SURGE_MIN_DELTA_PX &&
              smoothAbsDy >=
                Math.max(
                  24,
                  wheelSessionMinSmoothAbsDy * 1.65
                )));

        if (isFreshPullInSession) {
          // A genuine repeated pull arrived before the previous idle bounce even started:
          // start a clean session window so this new pull is never cut off mid-gesture.
          wheelSessionStartTs = now;
          wheelLastActiveTs = now;
          wheelPrevEventTs = now;
          wheelPrevAbsDy = absDy;
          wheelPeakAbsDy = absDy;
          wheelSessionLastSmoothAbsDy = absDy;
          wheelSessionMinSmoothAbsDy = absDy;
          wheelDecayCount = 0;
          isGenuineActiveInput = true;
        } else {
          const sessionElapsed = now - wheelSessionStartTs;
          const activeIdleFor = now - wheelLastActiveTs;

          // Hard cap: a wheel/trackpad gesture (no pointer down) can never postpone bounce-back indefinitely
          if (
            sessionElapsed >= RUBBER_BAND_WHEEL_MAX_HOLD_MS ||
            activeIdleFor >= RUBBER_BAND_WHEEL_IDLE_MS
          ) {
            releaseWheelToSpring(
              now,
              dir,
              absDy,
              smoothAbsDy,
              !isDiscreteWheel,
              now
            );
            return;
          }

          const dt = Math.max(WHEEL_MIN_DT_MS, Math.min(WHEEL_MAX_DT_MS, gapFromPrev));
          const velocity = (absDy / dt) * 1000;
          wheelEventCount += 1;

          if (isDiscreteWheel) {
            // Discrete line/page wheel detents are deliberate turns (still bounded by max session cap)
            wheelPeakAbsDy = Math.max(wheelPeakAbsDy, absDy);
            wheelSessionLastSmoothAbsDy = absDy;
            wheelDecayCount = 0;
            wheelLastActiveTs = now;
            wheelPrevEventTs = now;
            wheelPrevAbsDy = absDy;
            isGenuineActiveInput = true;
          } else {
            // Pixel-mode stream (precision trackpad / smooth wheel): track active hand pull vs decaying inertia
            const isBelowTailThreshold =
              (absDy <= RUBBER_BAND_WHEEL_TAIL_DELTA_PX &&
                velocity <= RUBBER_BAND_WHEEL_TAIL_VELOCITY_PX_S) ||
              (wheelPeakAbsDy >= 6 && absDy <= RUBBER_BAND_WHEEL_MICRO_DELTA_PX);

            const isNonIncreasing = absDy <= wheelPrevAbsDy * 1.12;
            const isDecayingFromPeak =
              isNonIncreasing &&
              (absDy <= wheelPeakAbsDy * 0.72 || absDy <= RUBBER_BAND_WHEEL_TAIL_DELTA_PX);

            if (absDy > wheelPeakAbsDy) {
              wheelPeakAbsDy = absDy;
              wheelDecayCount = 0;
            } else if (absDy > wheelPrevAbsDy * 1.25 && absDy >= 8) {
              // Genuine fresh finger acceleration mid-gesture
              wheelDecayCount = 0;
            } else if (isDecayingFromPeak) {
              wheelDecayCount += 1;
            }

            wheelSessionLastSmoothAbsDy = smoothAbsDy;
            if (smoothAbsDy < wheelSessionMinSmoothAbsDy) {
              wheelSessionMinSmoothAbsDy = smoothAbsDy;
            }

            const atOverscrollCap = Math.abs(getEffectiveY()) >= getRubberBandMaxOffset(h) - 0.5;
            const isSustainedDecayAfterCap =
              atOverscrollCap && wheelDecayCount >= 3 && absDy <= wheelPeakAbsDy * 0.55;
            const isDeepSustainedDecay =
              wheelDecayCount >= 5 && absDy <= wheelPeakAbsDy * 0.4;

            if (isBelowTailThreshold || isSustainedDecayAfterCap || isDeepSustainedDecay) {
              // Decaying inertia tail: stop advancing active timer so release happens cleanly once
              isGenuineActiveInput = false;
            } else {
              isGenuineActiveInput = true;
              wheelLastActiveTs = now;
            }

            wheelPrevEventTs = now;
            wheelPrevAbsDy = absDy;
          }
        }
      }

      wheelOverPx = clampRawInput(wheelOverPx + pullDy * 0.65, h);
      const nextY = computeRubberBandOffset(wheelOverPx, h);

      scheduleStretchCommit(nextY);
      ensureWheelIdleWatchdog(isGenuineActiveInput);
    },
    { passive: false, signal }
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
        resetWheelTracking(true);
        settleToZeroImmediate();
      }
    },
    { passive: true, signal }
  );

  // Resize / orientation change / window blur settle cleanly with no stuck offset
  const onViewportChange = () => {
    if (drag) {
      unbindWindowDrag();
      drag = null;
    }
    resetWheelTracking(true);
    settleToZeroImmediate();
  };
  const onWindowBlur = () => {
    if (drag) {
      finishDrag();
      return;
    }
    if (wheelSessionActive || wheelTailActive || isActiveOrStretched()) {
      resetWheelTracking(true);
      startSpringReturn();
    }
  };
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onViewportChange, { passive: true, signal });
    win.addEventListener('orientationchange', onViewportChange, { passive: true, signal });
    win.addEventListener('blur', onWindowBlur, { passive: true, signal });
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
    clearScrollCoastTracking();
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
