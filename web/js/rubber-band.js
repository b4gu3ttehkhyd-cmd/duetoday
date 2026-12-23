/**
 * Android-faithful Rubber-Band Overscroll Container for DueToday Web.
 *
 * Replicates Motion.kt's `DueTodayRubberBand` & `RubberBandOverscrollContainer`
 * on all 6 scrollable workspace tabs and full-screen detail overlays:
 * - Resistance formula: d(raw, h) = (raw * h * 0.55) / (h + 0.55 * raw)
 * - Release spring: critically damped (stiffness = 439, damping = 41.9, ~442ms settle)
 * - Zero overshoot, zero double-bounce, zero stuck transforms
 * - Supports touch drag at top/bottom bounds AND wheel/trackpad boundary overscroll
 * - Strictly respects prefers-reduced-motion: reduce
 */
import {
  ANDROID_SPRINGS,
  RUBBER_BAND_CONSTANTS,
  computeRubberBandOffset,
  evaluateSpringAtTime,
  invertRubberBandOffset,
  isReducedMotionPreferred
} from './android-springs.js?v=1';

export { isReducedMotionPreferred };

const activeControllers = new WeakMap();

function getNow() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function isInteractiveScrollChild(target, scrollEl, { includeHorizontalScrollers = false } = {}) {
  let node = typeof Element !== 'undefined' && target instanceof Element ? target : null;
  const getStyle =
    typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle.bind(window)
      : null;
  while (node && node !== scrollEl) {
    if (
      typeof node.matches === 'function' &&
      node.matches(
        'input, textarea, select, [contenteditable="true"], .lg-nav-wrapper, .lg-dock, [data-lg-slider-id], .segmented, .admin-seg-tabs, .day-strip, .theme-hue-track'
      )
    ) {
      return true;
    }
    if (getStyle) {
      const style = getStyle(node);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        return true;
      }
      if (includeHorizontalScrollers) {
        const ox = style.overflowX;
        if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 1) {
          return true;
        }
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Classifies WheelEvents into trackpad (true) vs discrete mouse wheel (false)
 * across macOS, Windows Precision Touchpads, ChromeOS, and Linux, using a short
 * gesture latch so high-velocity trackpad flicks stay classified as trackpad.
 */
export function createWheelInputClassifier() {
  let trackpadUntilTs = 0;
  let lastWheelTs = 0;
  let lastDeltaY = 0;
  let rapidZeroModeCount = 0;

  return function isTrackpadWheelEvent(e, nowOverride) {
    if (!e) return false;
    const now =
      typeof nowOverride === 'number'
        ? nowOverride
        : typeof performance !== 'undefined'
          ? performance.now()
          : Date.now();
    const dt = lastWheelTs > 0 ? Math.max(0, now - lastWheelTs) : Infinity;

    // DOM_DELTA_LINE (1) or DOM_DELTA_PAGE (2) are discrete mouse wheels.
    if (e.deltaMode && e.deltaMode !== 0) {
      trackpadUntilTs = 0;
      rapidZeroModeCount = 0;
      lastWheelTs = now;
      lastDeltaY = Number(e.deltaY) || 0;
      return false;
    }

    const dx = Number(e.deltaX) || 0;
    const dy = Number(e.deltaY) || 0;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const wdY =
      typeof e.wheelDeltaY === 'number'
        ? e.wheelDeltaY
        : typeof e.wheelDelta === 'number'
          ? e.wheelDelta
          : null;
    const absWdY = wdY !== null ? Math.abs(wdY) : null;

    // Discrete mouse wheels on Blink/WebKit expose wheelDeltaY in exact multiples
    // of 120, whereas trackpads typically report wheelDeltaY === -deltaY * 3 or
    // non-120-multiple pixel values.
    const hasExactMouseWheelDelta =
      absWdY !== null && absWdY >= 120 && absWdY % 120 === 0;
    const looksLikeTrackpad3xWheelDelta =
      absWdY !== null && absDy > 0 && Math.abs(absWdY - absDy * 3) < 1;
    const isDiscreteMouseDetent =
      absDx === 0 &&
      Number.isInteger(dy) &&
      (absWdY !== null
        ? hasExactMouseWheelDelta && !looksLikeTrackpad3xWheelDelta
        : absDy >= 48);

    const hasHorizontalDrift = absDx > 0;
    const hasFractionalDelta = !Number.isInteger(dy) || !Number.isInteger(dx);
    const hasNonDetentWheelDelta =
      absWdY !== null && absWdY > 0 && absWdY % 120 !== 0;
    const hasSmallPixelStep =
      absDy > 0 &&
      absDy < 48 &&
      (!hasExactMouseWheelDelta || looksLikeTrackpad3xWheelDelta);

    if (dt > 0 && dt < 28 && !isDiscreteMouseDetent) {
      rapidZeroModeCount += 1;
    } else if (dt > 80) {
      rapidZeroModeCount = 0;
    }
    const hasTrackpadCadence = rapidZeroModeCount >= 2 && lastDeltaY !== dy;

    const strongTrackpadSignal =
      hasHorizontalDrift ||
      hasFractionalDelta ||
      hasNonDetentWheelDelta ||
      hasSmallPixelStep ||
      looksLikeTrackpad3xWheelDelta ||
      hasTrackpadCadence;

    const withinTrackpadGesture = now <= trackpadUntilTs;

    lastWheelTs = now;
    lastDeltaY = dy;

    if (strongTrackpadSignal) {
      trackpadUntilTs = now + 280;
      return true;
    }

    if (withinTrackpadGesture) {
      if (isDiscreteMouseDetent && dt >= 120) {
        trackpadUntilTs = 0;
        return false;
      }
      trackpadUntilTs = now + 220;
      return true;
    }

    return !isDiscreteMouseDetent;
  };
}

/**
 * Pure, deterministic, DOM-free momentum-aware rubber-band overscroll engine.
 * Shared across vertical scrollers (`attachRubberBandOverscroll`) and horizontal
 * pill strips (`wheel-scroll.js`).
 *
 * State phases: `idle` -> `pulling` -> `releasing` (+ `tailLatch`).
 * Sign convention (identical for vertical and horizontal axes):
 * - Pushing past start (top / left): `delta < 0` -> `pullSign = +1`, `offset > 0`
 * - Pushing past end (bottom / right): `delta > 0` -> `pullSign = -1`, `offset < 0`
 */
export function createWheelRubberBandEngine(options = {}) {
  const {
    maxRawCap = 280,
    maxRawExtentRatio = 0.48,
    mouseGain = 0.42,
    trackpadGain = 0.50,
    unwindGain = 0.85,
    maxImpulse = 68,
    trackpadIdleMs = 60,
    mouseIdleMs = 95,
    tailLatchGapMs = 130,
    tailAbsorbScale = 1.35,
    tailAbsorbBias = 4,
    tailBreakScale = 1.85,
    tailBreakBias = 10,
    decelStreakTrigger = 3,
    decelPeakRatio = 0.52,
    decelLowAbsPx = 12,
    decelHighPeakPx = 16,
    microTailMaxDelta = 2.5,
    microTailMinOffsetPx = 4,
    microTailMinElapsedMs = 45,
    saturationRatio = 0.85,
    saturationHoldMs = 90,
    noAccelBudgetMs = 180,
    maxPullDurationMs = 420,
    maxHardPullDurationMs = 480
  } = options || {};

  let phase = 'idle';
  let offset = 0;
  let velocity = 0;
  let rawPull = 0;
  let pullSign = 0;
  let peakAbsDelta = 0;
  let lastAbsDelta = 0;
  let decelStreak = 0;
  let pullStartTs = null;
  let lastStrongTs = null;
  let lastWheelTs = null;
  let saturatedSinceTs = null;
  let lastIsTrackpad = false;

  let springStartTs = 0;
  let springStartOffset = 0;
  let springStartVel = 0;

  let tailLatch = {
    active: false,
    sign: 0,
    refAbsDelta: 0,
    lastTs: 0
  };

  const clearTailLatch = () => {
    tailLatch = {
      active: false,
      sign: 0,
      refAbsDelta: 0,
      lastTs: 0
    };
  };

  const clearPullTracking = () => {
    peakAbsDelta = 0;
    lastAbsDelta = 0;
    decelStreak = 0;
    pullStartTs = null;
    lastStrongTs = null;
    lastWheelTs = null;
    saturatedSinceTs = null;
  };

  const snapZeroState = ({ clearTail = false } = {}) => {
    phase = 'idle';
    offset = 0;
    velocity = 0;
    rawPull = 0;
    pullSign = 0;
    springStartTs = 0;
    springStartOffset = 0;
    springStartVel = 0;
    clearPullTracking();
    if (clearTail) {
      clearTailLatch();
    }
  };

  const getState = () => ({
    phase,
    offset,
    velocity,
    rawPull,
    pullSign,
    isDragging: phase === 'pulling',
    tailLatch: { ...tailLatch },
    idleTimeoutMs: lastIsTrackpad ? trackpadIdleMs : mouseIdleMs
  });

  const beginRelease = (now = getNow(), { activateTailLatch = false, refAbsDelta = 1 } = {}) => {
    const releaseSign = pullSign || (offset > 0 ? 1 : offset < 0 ? -1 : 0);
    const shouldLatch = Boolean(activateTailLatch) && releaseSign !== 0;
    if (shouldLatch) {
      tailLatch = {
        active: true,
        sign: releaseSign,
        refAbsDelta: Math.max(0.5, Number(refAbsDelta) || 1),
        lastTs: now
      };
    }

    if (Math.abs(offset) < 0.1) {
      snapZeroState({ clearTail: !shouldLatch });
      return {
        started: false,
        phase,
        offset: 0,
        velocity: 0,
        isDragging: false
      };
    }

    phase = 'releasing';
    pullSign = releaseSign;
    springStartTs = now;
    springStartOffset = offset;
    springStartVel = lastIsTrackpad
      ? clamp(velocity * 0.25, -450, 450)
      : clamp(velocity * 0.35, -1400, 1400);
    rawPull = 0;
    clearPullTracking();

    return {
      started: true,
      phase,
      offset,
      velocity,
      isDragging: false
    };
  };

  const onIdleTimeout = (now = getNow()) => {
    if (phase !== 'pulling') {
      return {
        started: false,
        phase,
        offset,
        velocity,
        isDragging: false
      };
    }
    return beginRelease(now, {
      activateTailLatch: lastIsTrackpad,
      refAbsDelta: Math.max(1, lastAbsDelta)
    });
  };

  const stepSpring = (now = getNow(), { reducedMotion = false } = {}) => {
    if (phase !== 'releasing') {
      return {
        active: false,
        settled: true,
        phase,
        offset,
        velocity
      };
    }

    if (reducedMotion || Math.abs(springStartOffset) < 0.1) {
      // Preserve tailLatch if active so trailing OS inertia cannot re-grab after settle
      snapZeroState({ clearTail: false });
      return {
        active: false,
        settled: true,
        phase: 'idle',
        offset: 0,
        velocity: 0
      };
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

    // Critically damped guard: never cross zero (no double-bounce)
    const crossedZero =
      (springStartOffset > 0 && sample.value < 0) ||
      (springStartOffset < 0 && sample.value > 0);

    if (
      crossedZero ||
      elapsedSec > 1.2 ||
      (Math.abs(sample.value) <= RUBBER_BAND_CONSTANTS.SETTLE_EPSILON_PX &&
        Math.abs(sample.velocity) <= RUBBER_BAND_CONSTANTS.SETTLE_VELOCITY_EPSILON)
    ) {
      // Do NOT clear tailLatch on spring settle — OS inertia tails can last 1.5-2.5s
      // well past the ~442ms spring settle duration.
      snapZeroState({ clearTail: false });
      return {
        active: false,
        settled: true,
        phase: 'idle',
        offset: 0,
        velocity: 0
      };
    }

    offset = sample.value;
    velocity = sample.velocity;
    return {
      active: true,
      settled: false,
      phase: 'releasing',
      offset,
      velocity
    };
  };

  const reset = ({ clearTail = true } = {}) => {
    snapZeroState({ clearTail });
    return getState();
  };

  const onWheel = ({
    delta = 0,
    isTrackpad = false,
    atStart = false,
    atEnd = false,
    extent = 600,
    now = getNow(),
    reducedMotion = false
  } = {}) => {
    const makeResult = ({
      handled = false,
      preventDefault = false,
      startSpring = false,
      stopSpring = false,
      armIdleTimerMs = 0,
      action = 'noop'
    }) => ({
      handled,
      preventDefault,
      phase,
      offset,
      velocity,
      rawPull,
      isDragging: phase === 'pulling',
      startSpring,
      stopSpring,
      armIdleTimerMs,
      action
    });

    // 1. Reduced motion: snap immediately and never stretch
    if (reducedMotion) {
      const hadOffset = Math.abs(offset) > 0 || phase !== 'idle';
      snapZeroState({ clearTail: true });
      return makeResult({
        handled: false,
        preventDefault: false,
        stopSpring: hadOffset,
        action: 'reduced-motion'
      });
    }

    const numericDelta = Number(delta) || 0;
    const absDelta = Math.abs(numericDelta);

    // 2. Tiny / zero delta noop
    if (absDelta < 0.01) {
      return makeResult({ action: 'noop' });
    }

    const h = Math.max(120, Number(extent) || 600);
    const maxRaw = Math.min(maxRawCap, h * maxRawExtentRatio);
    const desiredPullSign = numericDelta < 0 ? 1 : -1;
    const pushingBoundary = (atStart && numericDelta < 0) || (atEnd && numericDelta > 0);
    const activeSign = pullSign || (offset > 0 ? 1 : offset < 0 ? -1 : 0);
    const idleMs = isTrackpad ? trackpadIdleMs : mouseIdleMs;

    // 3. Trackpad tailLatch evaluation (non-trackpad input clears latch)
    if (!isTrackpad) {
      if (tailLatch.active) {
        clearTailLatch();
      }
    } else if (tailLatch.active) {
      if (desiredPullSign === -tailLatch.sign) {
        // Opposite direction immediately breaks tail latch and hands off to native scroll
        clearTailLatch();
        if (phase === 'releasing' || Math.abs(offset) > 0.08) {
          snapZeroState({ clearTail: true });
          return makeResult({
            handled: false,
            preventDefault: false,
            stopSpring: true,
            action: 'handoff-opposite'
          });
        }
      } else if (desiredPullSign === tailLatch.sign) {
        if (phase === 'idle' && !pushingBoundary) {
          // Scrolled away from boundary while idle; drop latch and allow normal scroll
          clearTailLatch();
        } else {
          const dtFromTail = now - tailLatch.lastTs;
          const breakThreshold = tailLatch.refAbsDelta * tailBreakScale + tailBreakBias;
          const absorbThreshold = tailLatch.refAbsDelta * tailAbsorbScale + tailAbsorbBias;
          if (dtFromTail >= tailLatchGapMs || absDelta > breakThreshold) {
            // Fresh deliberate swipe (pause >= 130ms or sharp re-acceleration)
            clearTailLatch();
          } else {
            // Silently absorb trailing OS inertia tick (including coalesced frames
            // between absorbThreshold and breakThreshold — zero deadband gap!)
            if (absDelta <= absorbThreshold) {
              tailLatch.refAbsDelta = Math.min(tailLatch.refAbsDelta, absDelta);
            }
            tailLatch.lastTs = now;
            return makeResult({
              handled: true,
              preventDefault: pushingBoundary || Math.abs(offset) > 0.08,
              startSpring: false,
              stopSpring: false,
              armIdleTimerMs: 0,
              action: 'absorb-tail'
            });
          }
        }
      }
    }

    // 4. Opposite direction while releasing: snap to 0 and hand off immediately to native scroll
    if (phase === 'releasing' && activeSign !== 0 && desiredPullSign === -activeSign) {
      snapZeroState({ clearTail: true });
      return makeResult({
        handled: false,
        preventDefault: false,
        stopSpring: true,
        action: 'handoff-opposite'
      });
    }

    // 5. Opposite direction while actively pulling: smoothly unwind back toward 0
    if (phase === 'pulling' && activeSign !== 0 && desiredPullSign === -activeSign) {
      clearTailLatch();
      const unwindDelta = clamp(-numericDelta * unwindGain, -maxImpulse * 1.5, maxImpulse * 1.5);
      const nextRaw = rawPull + unwindDelta;
      if ((rawPull > 0 && nextRaw <= 0) || (rawPull < 0 && nextRaw >= 0) || Math.abs(nextRaw) < 0.05) {
        snapZeroState({ clearTail: true });
        return makeResult({
          handled: true,
          preventDefault: true,
          stopSpring: true,
          armIdleTimerMs: 0,
          action: 'unwind-zero'
        });
      }
      const prevOffset = offset;
      const dtSec =
        lastWheelTs !== null ? clamp((now - lastWheelTs) / 1000, 0.008, 0.1) : 1 / 12;
      rawPull = nextRaw;
      offset = computeRubberBandOffset(rawPull, h);
      velocity = (offset - prevOffset) / dtSec;
      lastAbsDelta = absDelta;
      lastWheelTs = now;
      lastIsTrackpad = Boolean(isTrackpad);
      if (Math.abs(rawPull) < maxRaw * saturationRatio) {
        saturatedSinceTs = null;
      }
      return makeResult({
        handled: true,
        preventDefault: true,
        stopSpring: true,
        armIdleTimerMs: idleMs,
        action: 'unwind'
      });
    }

    // 6. Not pushing a boundary: release any active pull or pass through to native scroll
    if (!pushingBoundary) {
      if (phase === 'pulling' && Math.abs(offset) > 0.08) {
        const rel = beginRelease(now, {
          activateTailLatch: Boolean(isTrackpad),
          refAbsDelta: Math.max(1, lastAbsDelta)
        });
        return makeResult({
          handled: false,
          preventDefault: false,
          startSpring: rel.started,
          action: 'passthrough'
        });
      }
      return makeResult({
        handled: false,
        preventDefault: false,
        action: 'passthrough'
      });
    }

    // 7. Pushing boundary: start new pull or continue active pull
    const applySoftPull = (isFirstFrame) => {
      const fillRatio = maxRaw > 0 ? Math.min(1, Math.abs(rawPull) / maxRaw) : 1;
      const softFactor = Math.max(0.08, (1 - fillRatio) * (1 - fillRatio * 0.35));
      const gain = isTrackpad ? trackpadGain : mouseGain;
      const baseImpulse = clamp(-numericDelta * gain, -maxImpulse, maxImpulse);
      const nextRaw = clamp(rawPull + baseImpulse * softFactor, -maxRaw, maxRaw);
      const prevOffset = offset;
      rawPull = nextRaw;
      offset = computeRubberBandOffset(rawPull, h);
      if (isFirstFrame || lastWheelTs === null) {
        velocity = (offset - prevOffset) * 12;
      } else {
        const dtSec = clamp((now - lastWheelTs) / 1000, 0.008, 0.1);
        velocity = (offset - prevOffset) / dtSec;
      }
      if (Math.abs(rawPull) >= maxRaw * saturationRatio) {
        if (saturatedSinceTs === null) {
          saturatedSinceTs = now;
        }
      } else {
        saturatedSinceTs = null;
      }
    };

    if (phase !== 'pulling' || pullSign !== desiredPullSign) {
      // Starting a new pull (or catching a same-sign release mid-air)
      const catchingSameSign = Math.abs(offset) > 0.08 && Math.sign(offset) === desiredPullSign;
      rawPull = catchingSameSign ? invertRubberBandOffset(offset, h) : 0;
      if (!catchingSameSign) {
        offset = 0;
        velocity = 0;
      }
      phase = 'pulling';
      pullSign = desiredPullSign;
      peakAbsDelta = absDelta;
      lastAbsDelta = absDelta;
      decelStreak = 0;
      pullStartTs = now;
      lastStrongTs = now;
      saturatedSinceTs = null;
      lastIsTrackpad = Boolean(isTrackpad);
      applySoftPull(true);
      lastWheelTs = now;
      return makeResult({
        handled: true,
        preventDefault: true,
        stopSpring: true,
        armIdleTimerMs: idleMs,
        action: 'pull'
      });
    }

    // Continuing active pull in same direction
    lastIsTrackpad = Boolean(isTrackpad);
    const isNewPeak = absDelta > peakAbsDelta * 1.04;
    const isReAccel = absDelta > lastAbsDelta * 1.18 + 2;
    if (isNewPeak) {
      peakAbsDelta = absDelta;
    }
    if (isNewPeak || isReAccel) {
      lastStrongTs = now;
      decelStreak = 0;
      saturatedSinceTs = null;
    } else if (absDelta <= lastAbsDelta + 0.5) {
      // Plateau-safe: quantized OS inertia ticks (-14, -14, -2, -2, -1, -1) increment decelStreak
      decelStreak += 1;
    }

    // Trackpad inertia & max-pull release triggers (never gets stuck!)
    if (isTrackpad) {
      const pullElapsed = pullStartTs !== null ? now - pullStartTs : 0;
      const sinceStrong = lastStrongTs !== null ? now - lastStrongTs : 0;

      const triggerMonotonicDecay =
        decelStreak >= decelStreakTrigger &&
        (absDelta <= peakAbsDelta * decelPeakRatio ||
          (peakAbsDelta >= decelHighPeakPx && absDelta <= decelLowAbsPx));
      const triggerMicroTail =
        absDelta <= microTailMaxDelta &&
        Math.abs(offset) >= microTailMinOffsetPx &&
        pullElapsed >= microTailMinElapsedMs;
      const triggerPeakSaturation =
        saturatedSinceTs !== null &&
        now - saturatedSinceTs >= saturationHoldMs &&
        !isNewPeak &&
        !isReAccel;
      const triggerMaxPullBudget =
        sinceStrong >= noAccelBudgetMs ||
        (pullElapsed >= maxPullDurationMs && decelStreak >= 1) ||
        pullElapsed >= maxHardPullDurationMs;

      if (
        triggerMonotonicDecay ||
        triggerMicroTail ||
        triggerPeakSaturation ||
        triggerMaxPullBudget
      ) {
        const rel = beginRelease(now, {
          activateTailLatch: true,
          refAbsDelta: absDelta
        });
        return makeResult({
          handled: true,
          preventDefault: true,
          startSpring: rel.started,
          stopSpring: false,
          armIdleTimerMs: 0,
          action: 'trigger-release'
        });
      }
    }

    applySoftPull(false);
    lastAbsDelta = absDelta;
    lastWheelTs = now;

    return makeResult({
      handled: true,
      preventDefault: true,
      stopSpring: true,
      armIdleTimerMs: idleMs,
      action: 'pull'
    });
  };

  return {
    getState,
    onWheel,
    beginRelease,
    onIdleTimeout,
    stepSpring,
    reset
  };
}

/**
 * Attaches Android DueTodayRubberBand overscroll physics to a scroll container
 * and translates its inner content element smoothly via GPU `translate3d`.
 */
export function attachRubberBandOverscroll(scrollEl, contentEl, options = {}) {
  if (!scrollEl || !contentEl) return () => {};
  const existing = activeControllers.get(scrollEl);
  if (existing) {
    existing.destroy();
  }

  const pullToRefreshThresholdPx = Number(options?.pullToRefreshThresholdPx) || 72;
  const onPullProgress = typeof options?.onPullProgress === 'function' ? options.onPullProgress : null;
  const onPullRefresh = typeof options?.onPullRefresh === 'function' ? options.onPullRefresh : null;

  contentEl.classList.add('rubber-band-list');

  let offset = 0;
  let velocity = 0;
  let rawPull = 0;
  let pullReady = false;
  let isTouching = false;
  let isPulling = false;
  let isDraggingAttr = false;
  let touchStartY = 0;
  let touchStartX = 0;
  let lastTouchY = 0;
  let lastTouchTs = 0;
  let wheelSettleTimer = null;
  let watchdogTimer = null;
  let springBackupTimer = null;
  let springRaf = 0;
  let springMode = 'none'; // 'none' | 'touch' | 'wheel'
  let springStartTs = 0;
  let springStartOffset = 0;
  let springStartVel = 0;
  let destroyed = false;

  const isTrackpadWheel = createWheelInputClassifier();
  const wheelEngine = createWheelRubberBandEngine();

  const setDraggingAttr = (active) => {
    const next = Boolean(active);
    if (next === isDraggingAttr) return;
    isDraggingAttr = next;
    if (next) {
      if (typeof contentEl.setAttribute === 'function') {
        contentEl.setAttribute('data-dragging', '1');
      }
    } else if (typeof contentEl.removeAttribute === 'function') {
      contentEl.removeAttribute('data-dragging');
    }
  };

  const applyTransform = (val) => {
    offset = val;
    if (Math.abs(val) < 0.08) {
      offset = 0;
      contentEl.style.transform = '';
      contentEl.classList.remove('is-overscrolling');
      if (!isPulling && wheelEngine.getState().phase !== 'pulling') {
        setDraggingAttr(false);
      }
      return;
    }
    contentEl.classList.add('is-overscrolling');
    contentEl.style.transform = `translate3d(0, ${val.toFixed(2)}px, 0)`;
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

  const snapZeroImmediately = () => {
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    wheelEngine.reset({ clearTail: true });
    rawPull = 0;
    velocity = 0;
    isPulling = false;
    setDraggingAttr(false);
    applyTransform(0);
  };

  const armSpringBackupTimer = () => {
    clearSpringBackupTimer();
    springBackupTimer = setTimeout(() => {
      springBackupTimer = null;
      if (destroyed || isTouching) return;
      if (Math.abs(offset) > 0.08 || springRaf) {
        snapZeroImmediately();
      }
    }, 1350);
  };

  const startTouchReleaseSpring = () => {
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    setDraggingAttr(false);
    if (Math.abs(offset) < 0.1 || isReducedMotionPreferred() || typeof requestAnimationFrame !== 'function') {
      snapZeroImmediately();
      return;
    }
    springMode = 'touch';
    springStartTs = getNow();
    springStartOffset = offset;
    // Clamp release velocity so rapid flicks stay smooth & never bounce past zero
    springStartVel = clamp(velocity * 0.35, -1400, 1400);
    rawPull = 0;
    isPulling = false;
    armSpringBackupTimer();

    const tick = (now) => {
      if (destroyed || springMode !== 'touch') return;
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

      // Critically damped guard: never cross zero (no double-bounce)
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
    setDraggingAttr(false);
    const engineState = wheelEngine.getState();
    if (
      engineState.phase !== 'releasing' ||
      Math.abs(engineState.offset) < 0.1 ||
      isReducedMotionPreferred() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      wheelEngine.stepSpring(getNow(), { reducedMotion: true });
      rawPull = 0;
      velocity = 0;
      applyTransform(0);
      return;
    }

    springMode = 'wheel';
    armSpringBackupTimer();

    const tick = (now) => {
      if (destroyed || springMode !== 'wheel') return;
      const step = wheelEngine.stepSpring(now, { reducedMotion: isReducedMotionPreferred() });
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
      if (destroyed || isTouching) return;
      const rel = wheelEngine.onIdleTimeout(getNow());
      setDraggingAttr(false);
      if (rel.started) {
        startWheelReleaseSpring();
      } else if (Math.abs(offset) > 0.08 && !springRaf) {
        snapZeroImmediately();
      }
    }, delayMs);
  };

  const armWatchdog = () => {
    clearWatchdog();
    watchdogTimer = setTimeout(() => {
      watchdogTimer = null;
      if (destroyed || isTouching || springRaf || Math.abs(offset) < 0.08) return;
      if (wheelEngine.getState().phase === 'pulling') {
        const rel = wheelEngine.onIdleTimeout(getNow());
        setDraggingAttr(false);
        if (rel.started) {
          startWheelReleaseSpring();
          return;
        }
      }
      snapZeroImmediately();
    }, 320);
  };

  const getBounds = () => {
    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    const atTop = scrollEl.scrollTop <= 1;
    const atBottom = scrollEl.scrollTop >= maxScroll - 1;
    return { maxScroll, atTop, atBottom };
  };

  const onTouchStart = (e) => {
    if (destroyed || isReducedMotionPreferred()) return;
    if (!e.touches || e.touches.length !== 1) return;
    if (isInteractiveScrollChild(e.target, scrollEl)) return;

    const currentOffset = offset;
    stopSpring();
    clearWheelTimer();
    clearWatchdog();
    wheelEngine.reset({ clearTail: true });
    isTouching = true;
    isPulling = Math.abs(currentOffset) > 0.5;
    touchStartY = lastTouchY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    lastTouchTs = getNow();
    rawPull = isPulling ? invertRubberBandOffset(currentOffset, scrollEl.clientHeight) : 0;
    velocity = 0;
    setDraggingAttr(isPulling);
  };

  const onTouchMove = (e) => {
    if (destroyed || !isTouching || !e.touches || e.touches.length !== 1) return;
    if (isReducedMotionPreferred()) return;

    const touch = e.touches[0];
    const dy = touch.clientY - lastTouchY;
    const totalDx = touch.clientX - touchStartX;
    const totalDy = touch.clientY - touchStartY;
    const now = getNow();
    const dt = Math.max(0.008, (now - lastTouchTs) / 1000);
    lastTouchY = touch.clientY;
    lastTouchTs = now;

    // Respect horizontal swipe gestures (tab swipe / card swipe)
    if (!isPulling && Math.abs(totalDx) > Math.abs(totalDy) * 1.15 && Math.abs(totalDx) > 8) {
      isTouching = false;
      setDraggingAttr(false);
      return;
    }

    const { atTop, atBottom } = getBounds();
    const pullingTop = atTop && dy > 0;
    const pullingBottom = atBottom && dy < 0;

    if (!isPulling) {
      if (pullingTop || pullingBottom) {
        isPulling = true;
        rawPull = dy;
      } else {
        return;
      }
    } else {
      const nextRaw = rawPull + dy;
      // If user pushed back to neutral, hand back cleanly to native scroll
      if ((rawPull > 0 && nextRaw <= 0) || (rawPull < 0 && nextRaw >= 0)) {
        rawPull = 0;
        isPulling = false;
        pullReady = false;
        velocity = 0;
        setDraggingAttr(false);
        applyTransform(0);
        if (onPullProgress) onPullProgress({ offset: 0, progress: 0, ready: false });
        return;
      }
      rawPull = nextRaw;
    }

    if (e.cancelable) {
      e.preventDefault();
    }
    setDraggingAttr(true);
    const nextOffset = computeRubberBandOffset(rawPull, scrollEl.clientHeight);
    velocity = (nextOffset - offset) / dt;
    applyTransform(nextOffset);
    if (onPullProgress) {
      if (nextOffset > 0 && rawPull > 0) {
        const progress = Math.min(1, nextOffset / pullToRefreshThresholdPx);
        pullReady = nextOffset >= pullToRefreshThresholdPx;
        onPullProgress({ offset: nextOffset, progress, ready: pullReady });
      } else {
        pullReady = false;
        onPullProgress({ offset: 0, progress: 0, ready: false });
      }
    }
  };

  const onTouchEnd = () => {
    if (!isTouching) return;
    isTouching = false;
    setDraggingAttr(false);
    const shouldRefresh = pullReady && offset >= pullToRefreshThresholdPx && rawPull > 0;
    pullReady = false;
    if (onPullProgress) onPullProgress({ offset: 0, progress: 0, ready: false });
    if (shouldRefresh && onPullRefresh) {
      try {
        onPullRefresh();
      } catch {
        // Ignore pull-to-refresh handler errors
      }
    }
    if (Math.abs(offset) > 0.1) {
      startTouchReleaseSpring();
    } else {
      snapZeroImmediately();
    }
  };

  const onWheel = (e) => {
    if (destroyed || isTouching || e.ctrlKey || e.defaultPrevented) return;

    if (isReducedMotionPreferred()) {
      if (Math.abs(offset) > 0 || wheelSettleTimer || springRaf || watchdogTimer) {
        snapZeroImmediately();
      }
      return;
    }

    if (isInteractiveScrollChild(e.target, scrollEl, { includeHorizontalScrollers: true })) return;

    const now = getNow();
    const isTrackpad = isTrackpadWheel(e, now);

    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) return;

    let deltaY = Number(e.deltaY) || 0;
    if (e.deltaMode === 1) deltaY *= 32;
    else if (e.deltaMode === 2) deltaY *= scrollEl.clientHeight || 600;
    if (!deltaY) return;

    const { atTop, atBottom } = getBounds();

    // If a touch spring was still settling when wheel input arrives, resolve cleanly
    if (springMode === 'touch' && Math.abs(offset) > 0.08) {
      const touchSign = offset > 0 ? 1 : -1;
      const desiredSign = deltaY < 0 ? 1 : -1;
      const pushingSameBoundary =
        (touchSign > 0 && atTop && deltaY < 0) || (touchSign < 0 && atBottom && deltaY > 0);
      if (desiredSign === -touchSign || !pushingSameBoundary) {
        snapZeroImmediately();
        if (desiredSign === -touchSign) return;
      } else {
        stopSpring();
      }
    }

    const res = wheelEngine.onWheel({
      delta: deltaY,
      isTrackpad,
      atStart: atTop,
      atEnd: atBottom,
      extent: scrollEl.clientHeight || 600,
      now,
      reducedMotion: false
    });

    if (res.preventDefault && e.cancelable) {
      e.preventDefault();
    }

    if (res.stopSpring) {
      stopSpring();
    }

    if (res.armIdleTimerMs > 0) {
      armWheelIdleTimer(res.armIdleTimerMs);
    } else {
      clearWheelTimer();
    }

    setDraggingAttr(res.isDragging);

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

    if (Math.abs(offset) > 0.08 && !springRaf && !isTouching) {
      armWatchdog();
    } else if (Math.abs(offset) < 0.08) {
      clearWatchdog();
    }
  };

  const onFailsafeReset = () => {
    if (!destroyed) {
      snapZeroImmediately();
    }
  };

  const onVisibilityChange = () => {
    if (!destroyed && typeof document !== 'undefined' && document.hidden) {
      snapZeroImmediately();
    }
  };

  const onScrollDrift = () => {
    if (destroyed || isTouching || Math.abs(offset) < 0.08) return;
    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    if ((offset > 0 && scrollEl.scrollTop > 2) || (offset < 0 && scrollEl.scrollTop < maxScroll - 2)) {
      snapZeroImmediately();
    }
  };

  scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
  scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
  scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
  scrollEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
  scrollEl.addEventListener('wheel', onWheel, { passive: false });
  scrollEl.addEventListener('scroll', onScrollDrift, { passive: true });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('blur', onFailsafeReset);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  const destroy = () => {
    destroyed = true;
    snapZeroImmediately();
    scrollEl.removeEventListener('touchstart', onTouchStart);
    scrollEl.removeEventListener('touchmove', onTouchMove);
    scrollEl.removeEventListener('touchend', onTouchEnd);
    scrollEl.removeEventListener('touchcancel', onTouchEnd);
    scrollEl.removeEventListener('wheel', onWheel);
    scrollEl.removeEventListener('scroll', onScrollDrift);
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('blur', onFailsafeReset);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    activeControllers.delete(scrollEl);
  };

  const controller = {
    destroy,
    reset: snapZeroImmediately
  };
  activeControllers.set(scrollEl, controller);
  return destroy;
}
