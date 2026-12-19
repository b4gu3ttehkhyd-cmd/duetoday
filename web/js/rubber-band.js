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

const activeControllers = new WeakMap();

function isInteractiveScrollChild(target, scrollEl) {
  let node = target instanceof Element ? target : null;
  while (node && node !== scrollEl) {
    if (
      node.matches(
        'input, textarea, select, [contenteditable="true"], .lg-nav-wrapper, [data-lg-slider-id], .ws-slider-track, .theme-hue-track'
      )
    ) {
      return true;
    }
    const style = window.getComputedStyle(node);
    const oy = style.overflowY;
    if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Attaches Android DueTodayRubberBand overscroll physics to a scroll container
 * and translates its inner content element smoothly via GPU `translate3d`.
 */
export function attachRubberBandOverscroll(scrollEl, contentEl) {
  if (!scrollEl || !contentEl) return () => {};
  const existing = activeControllers.get(scrollEl);
  if (existing) {
    existing.destroy();
  }

  contentEl.classList.add('rubber-band-list');

  let offset = 0;
  let velocity = 0;
  let rawPull = 0;
  let isTouching = false;
  let isPulling = false;
  let touchStartY = 0;
  let touchStartX = 0;
  let lastTouchY = 0;
  let lastTouchTs = 0;
  let wheelSettleTimer = null;
  let springRaf = 0;
  let springStartTs = 0;
  let springStartOffset = 0;
  let springStartVel = 0;
  let destroyed = false;

  const applyTransform = (val) => {
    offset = val;
    if (Math.abs(val) < 0.08) {
      offset = 0;
      contentEl.style.transform = '';
      contentEl.classList.remove('is-overscrolling');
      return;
    }
    contentEl.classList.add('is-overscrolling');
    contentEl.style.transform = `translate3d(0, ${val.toFixed(2)}px, 0)`;
  };

  const stopSpring = () => {
    if (springRaf) {
      cancelAnimationFrame(springRaf);
      springRaf = 0;
    }
  };

  const clearWheelTimer = () => {
    if (wheelSettleTimer) {
      clearTimeout(wheelSettleTimer);
      wheelSettleTimer = null;
    }
  };

  const snapZeroImmediately = () => {
    stopSpring();
    clearWheelTimer();
    rawPull = 0;
    velocity = 0;
    isPulling = false;
    applyTransform(0);
  };

  const startReleaseSpring = () => {
    stopSpring();
    clearWheelTimer();
    if (Math.abs(offset) < 0.1 || isReducedMotionPreferred()) {
      snapZeroImmediately();
      return;
    }
    springStartTs = performance.now();
    springStartOffset = offset;
    // Clamp release velocity so rapid flicks stay smooth & never bounce past zero
    springStartVel = Math.max(-1400, Math.min(1400, velocity * 0.35));
    rawPull = 0;
    isPulling = false;

    const tick = (now) => {
      if (destroyed) return;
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

    stopSpring();
    clearWheelTimer();
    isTouching = true;
    isPulling = Math.abs(offset) > 0.5;
    touchStartY = lastTouchY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    lastTouchTs = performance.now();
    rawPull = isPulling ? invertRubberBandOffset(offset, scrollEl.clientHeight) : 0;
    velocity = 0;
  };

  const onTouchMove = (e) => {
    if (destroyed || !isTouching || !e.touches || e.touches.length !== 1) return;
    if (isReducedMotionPreferred()) return;

    const touch = e.touches[0];
    const dy = touch.clientY - lastTouchY;
    const totalDx = touch.clientX - touchStartX;
    const totalDy = touch.clientY - touchStartY;
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastTouchTs) / 1000);
    lastTouchY = touch.clientY;
    lastTouchTs = now;

    // Respect horizontal swipe gestures (tab swipe / card swipe)
    if (!isPulling && Math.abs(totalDx) > Math.abs(totalDy) * 1.15 && Math.abs(totalDx) > 8) {
      isTouching = false;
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
        velocity = 0;
        applyTransform(0);
        return;
      }
      rawPull = nextRaw;
    }

    if (e.cancelable) {
      e.preventDefault();
    }
    const nextOffset = computeRubberBandOffset(rawPull, scrollEl.clientHeight);
    velocity = (nextOffset - offset) / dt;
    applyTransform(nextOffset);
  };

  const onTouchEnd = () => {
    if (!isTouching) return;
    isTouching = false;
    if (Math.abs(offset) > 0.1) {
      startReleaseSpring();
    } else {
      snapZeroImmediately();
    }
  };

  const onWheel = (e) => {
    if (destroyed || isReducedMotionPreferred()) return;
    if (e.ctrlKey || e.defaultPrevented) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) return;
    if (isInteractiveScrollChild(e.target, scrollEl)) return;

    let deltaY = Number(e.deltaY) || 0;
    if (e.deltaMode === 1) deltaY *= 32;
    else if (e.deltaMode === 2) deltaY *= scrollEl.clientHeight || 600;
    if (!deltaY) return;

    const { atTop, atBottom } = getBounds();
    const pushingPastTop = atTop && deltaY < 0;
    const pushingPastBottom = atBottom && deltaY > 0;
    const pullingOpposite = (offset > 0 && deltaY > 0) || (offset < 0 && deltaY < 0);

    if (!pushingPastTop && !pushingPastBottom && !pullingOpposite) {
      if (Math.abs(offset) > 0.1 && !springRaf) {
        startReleaseSpring();
      }
      return;
    }

    stopSpring();
    clearWheelTimer();

    // Scale wheel impulse gently so mouse/trackpad overscroll feels plush, never jumpy
    const impulse = Math.max(-68, Math.min(68, -deltaY * 0.42));
    if (rawPull === 0 && offset !== 0) {
      rawPull = invertRubberBandOffset(offset, scrollEl.clientHeight);
    }

    const nextRaw = rawPull + impulse;
    if (pullingOpposite && ((rawPull > 0 && nextRaw <= 0) || (rawPull < 0 && nextRaw >= 0))) {
      snapZeroImmediately();
      return;
    }

    // Cap raw wheel pull to keep rubber-band refined and responsive
    const maxWheelRaw = Math.min(260, (scrollEl.clientHeight || 600) * 0.45);
    rawPull = Math.max(-maxWheelRaw, Math.min(maxWheelRaw, nextRaw));
    const nextOffset = computeRubberBandOffset(rawPull, scrollEl.clientHeight);
    velocity = (nextOffset - offset) * 12;
    applyTransform(nextOffset);

    wheelSettleTimer = setTimeout(() => {
      wheelSettleTimer = null;
      startReleaseSpring();
    }, 95);
  };

  scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
  scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
  scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
  scrollEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
  scrollEl.addEventListener('wheel', onWheel, { passive: true });

  const destroy = () => {
    destroyed = true;
    snapZeroImmediately();
    scrollEl.removeEventListener('touchstart', onTouchStart);
    scrollEl.removeEventListener('touchmove', onTouchMove);
    scrollEl.removeEventListener('touchend', onTouchEnd);
    scrollEl.removeEventListener('touchcancel', onTouchEnd);
    scrollEl.removeEventListener('wheel', onWheel);
    activeControllers.delete(scrollEl);
  };

  const controller = {
    destroy,
    reset: snapZeroImmediately
  };
  activeControllers.set(scrollEl, controller);
  return destroy;
}
