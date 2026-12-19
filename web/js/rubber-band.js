/**
 * Rubber-band overscroll for DueToday Web workspace tabs
 * (Today, Classes, Due, Focus, Notes, Account).
 *
 * Physics spec:
 * - Resistance formula: d * h * 0.55 / (h + 0.55 * d)
 *   where d = pixels past the top/bottom limit, h = window height.
 * - Release spring: stiffness 439, damping 41.9 (critically damped, 0 overshoot),
 *   settling cleanly in 442ms via CSS `translate` + `linear(...)`.
 * - Respects `prefers-reduced-motion: reduce`.
 * - Never blocks navigation clicks, taps, horizontal swipes, or normal scrolling.
 */

export const RUBBER_BAND_STIFFNESS = 439;
export const RUBBER_BAND_DAMPING = 41.9;
export const RUBBER_BAND_RESISTANCE = 0.55;
export const RUBBER_BAND_SETTLE_MS = 442;

const LINE_DELTA_PX = 24;
const PAGE_DELTA_PX = 120;
const WHEEL_RELEASE_MS = 85;

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Computes damped rubber-band translation in pixels for a signed overscroll distance.
 * Formula: sign(d) * (|d| * h * 0.55) / (h + 0.55 * |d|)
 */
export function computeRubberBandOffset(signedOverscrollPx, viewportHeightPx) {
  const raw = Number(signedOverscrollPx) || 0;
  const d = Math.abs(raw);
  const h = Math.max(1, Number(viewportHeightPx) || 0);
  if (d <= 0) return 0;
  const stretched = (d * h * RUBBER_BAND_RESISTANCE) / (h + RUBBER_BAND_RESISTANCE * d);
  return raw >= 0 ? stretched : -stretched;
}

function isExcludedTarget(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, option, [contenteditable="true"], .note-drag-handle, [data-lg-slider-id], .lg-slider-track, .theme-slider-row'
    )
  );
}

function hasScrollableInnerVerticalAncestor(target, pullDirectionY, scrollEl) {
  if (!(target instanceof Element) || !pullDirectionY) return false;
  let node = target;
  while (node && node !== scrollEl && node !== document.body && node !== document.documentElement) {
    const maxScroll = node.scrollHeight - node.clientHeight;
    if (maxScroll > 1) {
      const oy = window.getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        if (pullDirectionY > 0 && node.scrollTop > 0.5) return true;
        if (pullDirectionY < 0 && node.scrollTop < maxScroll - 0.5) return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Attaches rubber-band overscroll to a scrollable tab container (`scrollEl`) and
 * its inner list element (`listEl`). Returns a cleanup function that detaches all
 * listeners and resets `--y` cleanly.
 */
export function attachRubberBandOverscroll(scrollEl, listEl) {
  if (!scrollEl || !listEl || typeof window === 'undefined') {
    return () => {};
  }

  listEl.classList.add('rubber-band-list');
  listEl.removeAttribute('data-dragging');
  listEl.style.setProperty('--y', '0px');

  const controller = new AbortController();
  const { signal } = controller;

  let drag = null;
  let overPx = 0;
  let wheelOverPx = 0;
  let isStretched = false;
  let wheelReleaseTimer = 0;
  let suppressClickUntil = 0;
  let windowDragBound = false;

  const getViewportHeight = () => Math.max(1, window.innerHeight || scrollEl.clientHeight || 800);

  const getBoundaryState = () => {
    const rawMax = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    const naturalMax = listEl.offsetHeight > 0
      ? Math.max(0, listEl.offsetHeight - scrollEl.clientHeight)
      : rawMax;
    const maxScroll = Math.min(rawMax, naturalMax);
    const top = scrollEl.scrollTop;
    return {
      atTop: top <= 0.5,
      atBottom: top >= maxScroll - 0.5,
      maxScroll
    };
  };

  const applyStretch = (signedD) => {
    if (prefersReducedMotion()) {
      listEl.removeAttribute('data-dragging');
      listEl.style.setProperty('--y', '0px');
      isStretched = false;
      return;
    }
    const y = computeRubberBandOffset(signedD, getViewportHeight());
    if (!listEl.hasAttribute('data-dragging')) {
      listEl.setAttribute('data-dragging', '');
    }
    listEl.style.setProperty('--y', `${y.toFixed(2)}px`);
    isStretched = Math.abs(y) > 0.01;
  };

  const clearWheelTimer = () => {
    if (wheelReleaseTimer) {
      clearTimeout(wheelReleaseTimer);
      wheelReleaseTimer = 0;
    }
  };

  const releaseStretch = () => {
    clearWheelTimer();
    overPx = 0;
    wheelOverPx = 0;
    if (!isStretched && !listEl.hasAttribute('data-dragging')) {
      listEl.style.setProperty('--y', '0px');
      return;
    }
    isStretched = false;
    if (listEl.hasAttribute('data-dragging')) {
      // Commit stretched before-change style so CSS transition always glides gently back to 0
      void listEl.offsetWidth;
      listEl.removeAttribute('data-dragging');
    }
    listEl.style.setProperty('--y', '0px');
  };

  const unbindWindowDrag = () => {
    if (!windowDragBound) return;
    windowDragBound = false;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerEnd);
    window.removeEventListener('pointercancel', onPointerEnd);
    window.removeEventListener('blur', onPointerEnd);
  };

  const finishDrag = () => {
    unbindWindowDrag();
    if (drag && drag.maxAbsOver > 12) {
      suppressClickUntil = performance.now() + 80;
    }
    drag = null;
    releaseStretch();
  };

  const handleVerticalStep = (clientX, clientY) => {
    if (!drag) return false;
    if (prefersReducedMotion()) {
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
        if (isStretched) releaseStretch();
        return false;
      }
      if (Math.abs(dyTotal) < 4) return false;
      drag.axis = 'y';
    }

    if (Math.abs(stepDy) < 0.01) return isStretched;

    if (!isStretched && hasScrollableInnerVerticalAncestor(drag.target, stepDy, scrollEl)) {
      return false;
    }

    const { atTop, atBottom } = getBoundaryState();

    if (overPx !== 0) {
      overPx += stepDy;
      if (overPx < 0 && !atBottom) {
        overPx = 0;
        isStretched = false;
        listEl.style.setProperty('--y', '0px');
        return false;
      }
      if (overPx > 0 && !atTop) {
        overPx = 0;
        isStretched = false;
        listEl.style.setProperty('--y', '0px');
        return false;
      }
    } else if ((atTop && stepDy > 0) || (atBottom && stepDy < 0)) {
      overPx += stepDy;
    } else {
      return false;
    }

    if (overPx !== 0) {
      drag.maxAbsOver = Math.max(drag.maxAbsOver, Math.abs(overPx));
      applyStretch(overPx);
      if (drag.pointerType === 'mouse' && drag.maxAbsOver > 6) {
        try {
          window.getSelection?.()?.removeAllRanges?.();
        } catch {
          // Ignore selection API errors
        }
      }
      return true;
    }

    return false;
  };

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.pointerType === 'mouse' && (e.buttons & 1) === 0) {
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
      if (prefersReducedMotion()) return;
      if (e.isPrimary === false) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isExcludedTarget(e.target)) return;

      clearWheelTimer();
      wheelOverPx = 0;
      overPx = 0;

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

      if (!windowDragBound) {
        windowDragBound = true;
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerEnd, { passive: true });
        window.addEventListener('pointercancel', onPointerEnd, { passive: true });
        window.addEventListener('blur', onPointerEnd, { passive: true });
      }
    },
    { passive: true, signal }
  );

  // Prevent browser pull-to-refresh / pointercancel ONLY when actively overscrolling via touch
  scrollEl.addEventListener(
    'touchmove',
    (e) => {
      if (!drag || drag.pointerType !== 'touch' || prefersReducedMotion()) return;
      if (!e.touches || e.touches.length !== 1) return;
      const t = e.touches[0];
      const { atTop, atBottom } = getBoundaryState();
      const stepHint = t.clientY - drag.lastY;
      const wouldOverscroll =
        isStretched ||
        ((Math.abs(t.clientY - drag.startY) > Math.abs(t.clientX - drag.startX)) &&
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

  // Passive wheel/trackpad overscroll at top and bottom boundaries on desktop
  scrollEl.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || drag || prefersReducedMotion()) return;
      const dx = Number(e.deltaX) || 0;
      const dyRaw = Number(e.deltaY) || 0;
      if (Math.abs(dx) > Math.abs(dyRaw)) return;
      const mode = Number(e.deltaMode) || 0;
      const scale = mode === 1 ? LINE_DELTA_PX : mode === 2 ? PAGE_DELTA_PX : 1;
      const dy = dyRaw * scale;
      if (Math.abs(dy) < 0.5) return;

      const pullDy = -dy;
      if (hasScrollableInnerVerticalAncestor(e.target, pullDy, scrollEl)) return;

      const { atTop, atBottom } = getBoundaryState();
      if ((atTop && pullDy > 0) || (atBottom && pullDy < 0)) {
        const maxWheelD = getViewportHeight() * 0.55;
        wheelOverPx = Math.max(-maxWheelD, Math.min(maxWheelD, wheelOverPx + pullDy * 0.65));
        applyStretch(wheelOverPx);
        clearWheelTimer();
        wheelReleaseTimer = setTimeout(() => {
          wheelReleaseTimer = 0;
          wheelOverPx = 0;
          releaseStretch();
        }, WHEEL_RELEASE_MS);
      } else if (wheelOverPx !== 0) {
        wheelOverPx = 0;
        releaseStretch();
      }
    },
    { passive: true, signal }
  );

  // Suppress stray click only after a real rubber-band drag release (>12px overscroll)
  scrollEl.addEventListener(
    'click',
    (e) => {
      if (suppressClickUntil && performance.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true, signal }
  );

  return () => {
    unbindWindowDrag();
    clearWheelTimer();
    controller.abort();
    drag = null;
    overPx = 0;
    wheelOverPx = 0;
    isStretched = false;
    listEl.removeAttribute('data-dragging');
    listEl.style.setProperty('--y', '0px');
  };
}
