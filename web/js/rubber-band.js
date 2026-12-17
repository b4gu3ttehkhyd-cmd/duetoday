/**
 * Subtle, compositor-only rubber-band overscroll for DueToday Web/PWA.
 * - Gently stretches vertical scroll panes (.workspace-main, .modal-sheet, .privacy-modal-body,
 *   .note-detail-scroll) and horizontal strips (.chip-scroll, .grade-strip, .day-strip,
 *   .theme-preset-strip) past scroll edges on touch pull, then springs back smoothly.
 * - Never jumps layout, never traps reverse scroll, skips under prefers-reduced-motion,
 *   and defers when swipe-card actions, note drag-lift, or Liquid Glass sliders are active.
 */

const BOUND_CONTAINERS = new WeakSet();
let observerStarted = false;
let rescanRaf = 0;

function isReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getRubberBandTransformTarget(container, axis) {
  if (!(container instanceof HTMLElement)) return null;
  if (axis === 'y') {
    if (container.classList.contains('workspace-main')) {
      return container.querySelector('.workspace-stack') || container;
    }
    if (container.classList.contains('note-detail-scroll')) {
      return container.querySelector('.note-detail-content') || container;
    }
    if (container.classList.contains('privacy-modal-body') || container.classList.contains('modal-sheet')) {
      return container;
    }
    return container;
  }
  return container;
}

function dampedStretch(rawPull, maxStretch, damping) {
  if (!rawPull) return 0;
  const abs = Math.abs(rawPull);
  const offset = maxStretch * (1 - Math.exp(-abs / damping));
  return Math.sign(rawPull) * Math.round(offset * 10) / 10;
}

function attachAxisRubberBand(container, axis) {
  if (!(container instanceof HTMLElement)) return;
  const key = axis === 'x' ? '_dtRbXBound' : '_dtRbYBound';
  if (container[key]) return;
  container[key] = true;

  const isHorizontal = axis === 'x';
  const maxStretch = isHorizontal ? 24 : 20;
  const damping = isHorizontal ? 105 : 130;

  let active = false;
  let pulling = false;
  let axisLocked = false;
  let startX = 0;
  let startY = 0;
  let lastCoord = 0;
  let virtualOverscroll = 0;
  let settleTimer = 0;
  let targetEl = null;

  const clearSettleTimer = () => {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  };

  const resetImmediate = () => {
    clearSettleTimer();
    const elNode = targetEl || getRubberBandTransformTarget(container, axis);
    if (elNode instanceof HTMLElement) {
      elNode.classList.remove('is-rb-pulling', 'is-rb-rebounding', 'dt-rubber-band-target');
      if (elNode.dataset.dtRbActive === axis) {
        elNode.style.transform = '';
        delete elNode.dataset.dtRbActive;
      }
    }
    active = false;
    pulling = false;
    axisLocked = false;
    virtualOverscroll = 0;
    targetEl = null;
  };

  const releaseSpring = () => {
    const elNode = targetEl;
    const hadPull = pulling && Math.abs(virtualOverscroll) > 0.4;
    active = false;
    pulling = false;
    axisLocked = false;
    virtualOverscroll = 0;

    if (!(elNode instanceof HTMLElement)) {
      targetEl = null;
      return;
    }

    if (!hadPull || isReducedMotion()) {
      elNode.classList.remove('is-rb-pulling', 'is-rb-rebounding', 'dt-rubber-band-target');
      if (elNode.dataset.dtRbActive === axis) {
        elNode.style.transform = '';
        delete elNode.dataset.dtRbActive;
      }
      targetEl = null;
      return;
    }

    elNode.classList.remove('is-rb-pulling');
    elNode.classList.add('dt-rubber-band-target', 'is-rb-rebounding');
    elNode.style.transform = 'translate3d(0, 0, 0)';

    clearSettleTimer();
    settleTimer = setTimeout(() => {
      settleTimer = 0;
      if (elNode.isConnected) {
        elNode.classList.remove('is-rb-rebounding', 'dt-rubber-band-target');
        if (elNode.dataset.dtRbActive === axis) {
          elNode.style.transform = '';
          delete elNode.dataset.dtRbActive;
        }
      }
      if (targetEl === elNode) targetEl = null;
    }, 250);
  };

  const isBlockedContext = (evtTarget) => {
    if (!(evtTarget instanceof Element)) return false;
    if (evtTarget.closest('input[type="range"], [data-lg-slider-id], .notes-reorder-list.is-reordering, .swipe-card-surface.is-swiping')) {
      return true;
    }
    if (!isHorizontal && evtTarget.closest('.chip-scroll, .grade-strip, .day-strip, .theme-preset-strip')) {
      // Allow horizontal strips inside vertical workspace to own horizontal drags first
      return false;
    }
    return false;
  };

  container.addEventListener(
    'touchstart',
    (e) => {
      if (isReducedMotion() || e.touches.length !== 1) return;
      if (isBlockedContext(e.target)) return;
      clearSettleTimer();
      active = true;
      pulling = false;
      axisLocked = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastCoord = isHorizontal ? startX : startY;
      virtualOverscroll = 0;
      targetEl = null;
    },
    { passive: true }
  );

  container.addEventListener(
    'touchmove',
    (e) => {
      if (!active || e.touches.length !== 1 || isReducedMotion()) return;
      if (e.target instanceof Element && e.target.closest('.swipe-card-surface.is-swiping, .notes-reorder-list.is-reordering')) {
        resetImmediate();
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!axisLocked) {
        const primary = isHorizontal ? Math.abs(dx) : Math.abs(dy);
        const cross = isHorizontal ? Math.abs(dy) : Math.abs(dx);
        if (primary < 8 && cross < 8) return;
        if (cross > primary * 1.1) {
          active = false;
          return;
        }
        axisLocked = true;
      }

      const coord = isHorizontal ? touch.clientX : touch.clientY;
      const step = coord - lastCoord;
      lastCoord = coord;
      if (!step) return;

      const maxScroll = isHorizontal
        ? Math.max(0, container.scrollWidth - container.clientWidth)
        : Math.max(0, container.scrollHeight - container.clientHeight);
      const pos = isHorizontal ? container.scrollLeft : container.scrollTop;

      const atStart = pos <= 0.75;
      const atEnd = maxScroll <= 1 ? pos <= 0.75 : pos >= maxScroll - 0.75;

      // If container has no overflow on horizontal strip, still allow subtle symmetric bounce
      const pullingPastStart = atStart && step > 0;
      const pullingPastEnd = atEnd && step < 0;

      if (pulling) {
        virtualOverscroll += step;
        // Reversing direction past zero hands control back cleanly to native scroll
        if (
          (virtualOverscroll <= 0 && step < 0 && pos <= 0.75 && !atEnd) ||
          (virtualOverscroll >= 0 && step > 0 && pos >= maxScroll - 0.75 && !atStart) ||
          Math.abs(virtualOverscroll) < 0.5
        ) {
          if (targetEl instanceof HTMLElement) {
            targetEl.classList.remove('is-rb-pulling', 'is-rb-rebounding', 'dt-rubber-band-target');
            if (targetEl.dataset.dtRbActive === axis) {
              targetEl.style.transform = '';
              delete targetEl.dataset.dtRbActive;
            }
          }
          pulling = false;
          virtualOverscroll = 0;
          return;
        }
      } else if (pullingPastStart || pullingPastEnd) {
        const candidate = getRubberBandTransformTarget(container, axis);
        if (!(candidate instanceof HTMLElement)) return;
        // Never fight active tab entrance or reorder animations
        if (
          candidate.classList.contains('anim-tab-next') ||
          candidate.classList.contains('anim-tab-prev') ||
          candidate.classList.contains('anim-tab-fade') ||
          candidate.classList.contains('is-reordering')
        ) {
          return;
        }
        targetEl = candidate;
        pulling = true;
        virtualOverscroll = step;
        targetEl.dataset.dtRbActive = axis;
        targetEl.classList.remove('is-rb-rebounding');
        targetEl.classList.add('dt-rubber-band-target', 'is-rb-pulling');
      } else {
        return;
      }

      if (pulling && targetEl instanceof HTMLElement) {
        const offset = dampedStretch(virtualOverscroll, maxStretch, damping);
        targetEl.style.transform = isHorizontal
          ? `translate3d(${offset}px, 0, 0)`
          : `translate3d(0, ${offset}px, 0)`;
      }
    },
    { passive: true }
  );

  container.addEventListener('touchend', releaseSpring, { passive: true });
  container.addEventListener('touchcancel', releaseSpring, { passive: true });
}

export function applyRubberBandContainers(root = document) {
  if (typeof document === 'undefined' || !root || typeof root.querySelectorAll !== 'function') return;

  const verticalSelectors = '.workspace-main, .modal-sheet, .privacy-modal-body, .note-detail-scroll';
  const horizontalSelectors = '.chip-scroll, .grade-strip, .day-strip, .theme-preset-strip';

  root.querySelectorAll(verticalSelectors).forEach((elNode) => {
    if (!BOUND_CONTAINERS.has(elNode)) {
      BOUND_CONTAINERS.add(elNode);
    }
    attachAxisRubberBand(elNode, 'y');
  });

  root.querySelectorAll(horizontalSelectors).forEach((elNode) => {
    if (!BOUND_CONTAINERS.has(elNode)) {
      BOUND_CONTAINERS.add(elNode);
    }
    attachAxisRubberBand(elNode, 'x');
  });
}

export function initRubberBandScrolling() {
  if (typeof document === 'undefined') return;
  applyRubberBandContainers(document);

  if (observerStarted || typeof MutationObserver !== 'function') return;
  observerStarted = true;

  const observer = new MutationObserver(() => {
    if (rescanRaf) return;
    rescanRaf = requestAnimationFrame(() => {
      rescanRaf = 0;
      applyRubberBandContainers(document);
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}
