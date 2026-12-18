/**
 * Visible, subtle, themed, compositor-only rubber-band overscroll for DueToday Web/PWA.
 * - Works on BOTH touch (mobile/tablet) AND desktop mouse wheel / trackpad at scroll edges.
 * - Covers vertical scroll panes (.workspace-main, .modal-body, .modal-sheet, .privacy-modal-body,
 *   .note-detail-scroll, .landing-shell / window) and horizontal strips (.chip-scroll, .grade-strip,
 *   .day-strip, .theme-preset-strip, .lg-seg-track overflow).
 * - Never calls preventDefault() on wheel, so scroll is NEVER trapped and hover-wheel behavior in
 *   wheel-scroll.js (scroll down -> right, scroll up -> left) is 100% preserved.
 * - Zero layout jump (uses translate3d + subtle themed edge sheen via data-rb-edge / --rb-intensity).
 * - Strictly disabled under prefers-reduced-motion: reduce.
 */

const VERTICAL_SELECTORS =
  '.workspace-main, .modal-body, .modal-sheet, .privacy-modal-body, .note-detail-scroll, .admin-presence-scroll';
const HORIZONTAL_SELECTORS =
  '.chip-scroll, .grade-strip, .day-strip, .theme-preset-strip';

let observerStarted = false;
let wheelListenerBound = false;
let windowTouchBound = false;
let rescanRaf = 0;

const WHEEL_STATES = new WeakMap();

export function isReducedMotionPreferred() {
  return Boolean(
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function dampedStretch(rawPull, maxStretch = 36, damping = 88) {
  if (!rawPull) return 0;
  const abs = Math.abs(rawPull);
  const offset = maxStretch * (1 - Math.exp(-abs / damping));
  return Math.sign(rawPull) * Math.round(offset * 10) / 10;
}

function getRubberBandTransformTarget(container, axis) {
  if (container === window || container === document.documentElement || container === document.body) {
    return document.querySelector('.landing-inner') || document.querySelector('.landing-shell');
  }
  if (!(container instanceof HTMLElement)) return null;
  if (axis === 'y') {
    if (container.classList.contains('workspace-main')) {
      return container.querySelector('.workspace-stack') || container;
    }
    if (container.classList.contains('note-detail-scroll')) {
      return container.querySelector('.note-detail-content') || container;
    }
    if (container.classList.contains('privacy-modal-body')) {
      return container.firstElementChild instanceof HTMLElement ? container.firstElementChild : container;
    }
    if (container.classList.contains('modal-sheet')) {
      const body = container.querySelector(':scope > .modal-body');
      return body instanceof HTMLElement ? body : container;
    }
    return container;
  }
  return container;
}

function getEdgeHostElement(container) {
  if (container === window || container === document.documentElement || container === document.body) {
    return document.querySelector('.landing-shell');
  }
  return container instanceof HTMLElement ? container : null;
}

function isAnimationConflict(elNode) {
  if (!(elNode instanceof HTMLElement)) return true;
  return (
    elNode.classList.contains('anim-tab-next') ||
    elNode.classList.contains('anim-tab-prev') ||
    elNode.classList.contains('anim-tab-fade') ||
    elNode.classList.contains('is-reordering')
  );
}

function setEdgeCue(hostEl, edge, intensity) {
  if (!(hostEl instanceof HTMLElement)) return;
  if (!edge || intensity <= 0.02) {
    delete hostEl.dataset.rbEdge;
    hostEl.style.removeProperty('--rb-intensity');
    return;
  }
  hostEl.dataset.rbEdge = edge;
  hostEl.style.setProperty('--rb-intensity', String(Math.min(1, Math.max(0, intensity)).toFixed(3)));
}

function clearTargetTransform(elNode, hostEl, axis) {
  if (elNode instanceof HTMLElement) {
    elNode.classList.remove('is-rb-pulling', 'is-rb-rebounding', 'dt-rubber-band-target');
    if (!axis || elNode.dataset.dtRbActive === axis) {
      elNode.style.transform = '';
      delete elNode.dataset.dtRbActive;
    }
  }
  setEdgeCue(hostEl, '', 0);
}

function applyStretch(elNode, hostEl, axis, offset, maxStretch) {
  if (!(elNode instanceof HTMLElement)) return;
  elNode.dataset.dtRbActive = axis;
  elNode.classList.remove('is-rb-rebounding');
  elNode.classList.add('dt-rubber-band-target', 'is-rb-pulling');
  elNode.style.transform =
    axis === 'x'
      ? `translate3d(${offset}px, 0, 0)`
      : `translate3d(0, ${offset}px, 0)`;

  const ratio = Math.min(1, Math.abs(offset) / Math.max(1, maxStretch));
  const edge =
    axis === 'x'
      ? offset > 0
        ? 'left'
        : 'right'
      : offset > 0
        ? 'top'
        : 'bottom';
  setEdgeCue(hostEl, edge, ratio);
}

function reboundTarget(elNode, hostEl, axis, onDone) {
  if (!(elNode instanceof HTMLElement)) {
    setEdgeCue(hostEl, '', 0);
    onDone?.();
    return 0;
  }
  if (isReducedMotionPreferred()) {
    clearTargetTransform(elNode, hostEl, axis);
    onDone?.();
    return 0;
  }

  elNode.classList.remove('is-rb-pulling');
  elNode.classList.add('dt-rubber-band-target', 'is-rb-rebounding');
  elNode.style.transform = 'translate3d(0, 0, 0)';
  setEdgeCue(hostEl, '', 0);

  return setTimeout(() => {
    if (elNode.isConnected) {
      elNode.classList.remove('is-rb-rebounding', 'dt-rubber-band-target');
      if (elNode.dataset.dtRbActive === axis) {
        elNode.style.transform = '';
        delete elNode.dataset.dtRbActive;
      }
    }
    onDone?.();
  }, 290);
}

function getScrollMetrics(container, axis) {
  if (container === window || container === document.documentElement || container === document.body) {
    const se = document.scrollingElement || document.documentElement;
    const pos = Math.max(0, window.scrollY || se.scrollTop || 0);
    const maxScroll = Math.max(0, se.scrollHeight - window.innerHeight);
    return { pos, maxScroll };
  }
  if (axis === 'x') {
    return {
      pos: container.scrollLeft,
      maxScroll: Math.max(0, container.scrollWidth - container.clientWidth)
    };
  }
  return {
    pos: container.scrollTop,
    maxScroll: Math.max(0, container.scrollHeight - container.clientHeight)
  };
}

function isScrollableOnAxis(node, axis) {
  if (!(node instanceof HTMLElement)) return false;
  const cs = window.getComputedStyle(node);
  const ov = axis === 'x' ? cs.overflowX : cs.overflowY;
  if (ov !== 'auto' && ov !== 'scroll' && ov !== 'overlay') return false;
  const { maxScroll } = getScrollMetrics(node, axis);
  if (axis === 'x') {
    return maxScroll > 1 || node.matches(HORIZONTAL_SELECTORS);
  }
  return maxScroll > 1 || node.matches(VERTICAL_SELECTORS);
}

function isBlockedTarget(evtTarget) {
  if (!(evtTarget instanceof Element)) return false;
  return Boolean(
    evtTarget.closest(
      'input[type="range"], [data-lg-slider-id], .notes-reorder-list.is-reordering, .swipe-card-surface.is-swiping, textarea, select, [contenteditable="true"]'
    )
  );
}

/* ---------- TOUCH RUBBER-BAND ---------- */

function attachAxisTouchRubberBand(container, axis) {
  const isWin = container === window;
  const key = axis === 'x' ? '_dtRbXBound' : '_dtRbYBound';
  if (container[key]) return;
  container[key] = true;

  const isHorizontal = axis === 'x';
  const maxStretch = isHorizontal ? 38 : 36;
  const damping = isHorizontal ? 86 : 90;

  let active = false;
  let pulling = false;
  let axisLocked = false;
  let startX = 0;
  let startY = 0;
  let lastCoord = 0;
  let virtualOverscroll = 0;
  let settleTimer = 0;
  let targetEl = null;
  let hostEl = null;

  const clearSettleTimer = () => {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  };

  const resetImmediate = () => {
    clearSettleTimer();
    clearTargetTransform(targetEl || getRubberBandTransformTarget(container, axis), hostEl || getEdgeHostElement(container), axis);
    active = false;
    pulling = false;
    axisLocked = false;
    virtualOverscroll = 0;
    targetEl = null;
    hostEl = null;
  };

  const releaseSpring = () => {
    const elNode = targetEl;
    const edgeHost = hostEl;
    const hadPull = pulling && Math.abs(virtualOverscroll) > 0.4;
    active = false;
    pulling = false;
    axisLocked = false;
    virtualOverscroll = 0;

    if (!hadPull || !(elNode instanceof HTMLElement)) {
      clearTargetTransform(elNode, edgeHost, axis);
      targetEl = null;
      hostEl = null;
      return;
    }

    clearSettleTimer();
    settleTimer = reboundTarget(elNode, edgeHost, axis, () => {
      settleTimer = 0;
      if (targetEl === elNode) targetEl = null;
      if (hostEl === edgeHost) hostEl = null;
    });
  };

  container.addEventListener(
    'touchstart',
    (e) => {
      if (isReducedMotionPreferred() || e.touches.length !== 1) return;
      if (isBlockedTarget(e.target)) return;
      if (isWin && e.target instanceof Element && e.target.closest('.workspace-main, .modal-backdrop, .privacy-modal-backdrop, .note-detail-overlay')) {
        return;
      }
      clearSettleTimer();
      active = true;
      pulling = false;
      axisLocked = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastCoord = isHorizontal ? startX : startY;
      virtualOverscroll = 0;
      targetEl = null;
      hostEl = null;
    },
    { passive: true }
  );

  container.addEventListener(
    'touchmove',
    (e) => {
      if (!active || e.touches.length !== 1 || isReducedMotionPreferred()) return;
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
        if (primary < 6 && cross < 6) return;
        if (cross > primary * 1.15) {
          active = false;
          return;
        }
        axisLocked = true;
      }

      const coord = isHorizontal ? touch.clientX : touch.clientY;
      const step = coord - lastCoord;
      lastCoord = coord;
      if (!step) return;

      const { pos, maxScroll } = getScrollMetrics(container, axis);
      const atStart = pos <= 1;
      const atEnd = maxScroll <= 1 ? pos <= 1 : pos >= maxScroll - 1;

      const pullingPastStart = atStart && step > 0;
      const pullingPastEnd = atEnd && step < 0;

      if (pulling) {
        virtualOverscroll += step;
        if (
          (virtualOverscroll <= 0 && step < 0 && pos <= 1 && !atEnd) ||
          (virtualOverscroll >= 0 && step > 0 && pos >= maxScroll - 1 && !atStart) ||
          Math.abs(virtualOverscroll) < 0.5
        ) {
          clearTargetTransform(targetEl, hostEl, axis);
          pulling = false;
          virtualOverscroll = 0;
          return;
        }
      } else if (pullingPastStart || pullingPastEnd) {
        const candidate = getRubberBandTransformTarget(container, axis);
        if (isAnimationConflict(candidate)) return;
        targetEl = candidate;
        hostEl = getEdgeHostElement(container);
        pulling = true;
        virtualOverscroll = step;
      } else {
        return;
      }

      if (pulling && targetEl instanceof HTMLElement) {
        const offset = dampedStretch(virtualOverscroll, maxStretch, damping);
        applyStretch(targetEl, hostEl, axis, offset, maxStretch);
      }
    },
    { passive: true }
  );

  container.addEventListener('touchend', releaseSpring, { passive: true });
  container.addEventListener('touchcancel', releaseSpring, { passive: true });
}

/* ---------- DESKTOP WHEEL / TRACKPAD EDGE RUBBER-BAND ---------- */

function triggerWheelOverscroll(container, axis, rawDeltaPx) {
  if (isReducedMotionPreferred()) return;
  const targetEl = getRubberBandTransformTarget(container, axis);
  if (isAnimationConflict(targetEl)) return;
  const hostEl = getEdgeHostElement(container);

  const isHorizontal = axis === 'x';
  const maxStretch = isHorizontal ? 34 : 32;
  const damping = isHorizontal ? 96 : 102;

  let st = WHEEL_STATES.get(targetEl);
  if (!st) {
    st = { axis, virtualOverscroll: 0, reboundTimer: 0, settleTimer: 0, hostEl };
    WHEEL_STATES.set(targetEl, st);
  }
  if (st.axis !== axis) {
    if (st.reboundTimer) clearTimeout(st.reboundTimer);
    if (st.settleTimer) clearTimeout(st.settleTimer);
    st.axis = axis;
    st.virtualOverscroll = 0;
  }
  st.hostEl = hostEl;

  if (st.reboundTimer) {
    clearTimeout(st.reboundTimer);
    st.reboundTimer = 0;
  }
  if (st.settleTimer) {
    clearTimeout(st.settleTimer);
    st.settleTimer = 0;
  }

  // Convert wheel delta into pull displacement:
  // delta < 0 (scrolling up / left at start edge) -> positive translate (+Y / +X)
  // delta > 0 (scrolling down / right at end edge) -> negative translate (-Y / -X)
  const clampedStep = Math.max(-72, Math.min(72, -rawDeltaPx * 0.55));
  st.virtualOverscroll = Math.max(-280, Math.min(280, st.virtualOverscroll + clampedStep));

  const offset = dampedStretch(st.virtualOverscroll, maxStretch, damping);
  if (Math.abs(offset) < 0.6) return;

  applyStretch(targetEl, hostEl, axis, offset, maxStretch);

  st.reboundTimer = setTimeout(() => {
    st.reboundTimer = 0;
    st.virtualOverscroll = 0;
    st.settleTimer = reboundTarget(targetEl, st.hostEl, axis, () => {
      st.settleTimer = 0;
    });
  }, 115);
}

function normalizeWheelPx(delta, deltaMode) {
  const mode = Number(deltaMode) || 0;
  const scale = mode === 1 ? 24 : mode === 2 ? 120 : 1;
  return (Number(delta) || 0) * scale;
}

function findWheelOverscrollTarget(startTarget, dx, dy) {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  const horizontalIntent = absX > absY * 1.15 && absX >= 2;

  // 1. Check horizontal strip at left/right boundary (horizontal trackpad OR hover-wheel at boundary when vertical can't scroll)
  let node = startTarget instanceof Element ? startTarget : null;
  let hoveredHorizontalStripAtEdge = null;
  let verticalScrollableAncestor = null;

  while (node && node !== document.body && node !== document.documentElement) {
    if (!hoveredHorizontalStripAtEdge && isScrollableOnAxis(node, 'x')) {
      const { pos, maxScroll } = getScrollMetrics(node, 'x');
      if (maxScroll > 1) {
        const effectiveDeltaX = horizontalIntent ? dx : dy;
        const atStart = pos <= 1.2 && effectiveDeltaX < 0;
        const atEnd = pos >= maxScroll - 1.2 && effectiveDeltaX > 0;
        if (atStart || atEnd) {
          hoveredHorizontalStripAtEdge = { container: node, delta: effectiveDeltaX };
        }
      }
    }

    if (!verticalScrollableAncestor && !horizontalIntent && absY >= 2 && isScrollableOnAxis(node, 'y')) {
      const { pos, maxScroll } = getScrollMetrics(node, 'y');
      const canScrollInDir =
        (dy < 0 && pos > 1) || (dy > 0 && maxScroll > 1 && pos < maxScroll - 1);
      if (canScrollInDir) {
        // Container is actively scrolling normally — no overscroll needed!
        return null;
      }
      const atStart = pos <= 1.2 && dy < 0;
      const atEnd = (maxScroll <= 1 || pos >= maxScroll - 1.2) && dy > 0;
      if (atStart || atEnd) {
        verticalScrollableAncestor = { container: node, delta: dy };
      }
    }
    node = node.parentElement;
  }

  // Horizontal trackpad/wheel swipe at strip boundary always gives subtle horizontal rubber-band
  if (horizontalIntent && hoveredHorizontalStripAtEdge) {
    return { axis: 'x', container: hoveredHorizontalStripAtEdge.container, delta: hoveredHorizontalStripAtEdge.delta };
  }

  // If vertical wheel inside an inner scrollable container at its edge, check whether window/outer container can still scroll
  if (!horizontalIntent && absY >= 2) {
    if (verticalScrollableAncestor) {
      // If hovered over a horizontal strip at its boundary AND parent vertical container is also at edge, bounce the strip subtly
      if (hoveredHorizontalStripAtEdge) {
        return { axis: 'x', container: hoveredHorizontalStripAtEdge.container, delta: hoveredHorizontalStripAtEdge.delta };
      }
      return { axis: 'y', container: verticalScrollableAncestor.container, delta: verticalScrollableAncestor.delta };
    }

    // Check landing page / window scroll at top or bottom edge
    if (document.querySelector('.landing-shell') && !document.querySelector('.modal-backdrop, .privacy-modal-backdrop')) {
      const { pos, maxScroll } = getScrollMetrics(window, 'y');
      const atTop = pos <= 1.2 && dy < 0;
      const atBottom = maxScroll > 1 && pos >= maxScroll - 1.2 && dy > 0;
      if (atTop || atBottom) {
        return { axis: 'y', container: window, delta: dy };
      }
    }
  }

  return null;
}

function bindGlobalWheelRubberBand() {
  if (wheelListenerBound || typeof window === 'undefined') return;
  wheelListenerBound = true;

  // Passive listener runs AFTER wheel-scroll.js; never prevents default or traps scroll.
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || isReducedMotionPreferred()) return;
      if (isBlockedTarget(e.target)) return;

      const dx = normalizeWheelPx(e.deltaX, e.deltaMode);
      const dy = normalizeWheelPx(e.deltaY, e.deltaMode);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      const hit = findWheelOverscrollTarget(e.target, dx, dy);
      if (!hit) return;

      triggerWheelOverscroll(hit.container, hit.axis, hit.delta);
    },
    { passive: true }
  );
}

export function applyRubberBandContainers(root = document) {
  if (typeof document === 'undefined' || !root || typeof root.querySelectorAll !== 'function') return;

  root.querySelectorAll(VERTICAL_SELECTORS).forEach((elNode) => {
    attachAxisTouchRubberBand(elNode, 'y');
  });

  root.querySelectorAll(HORIZONTAL_SELECTORS).forEach((elNode) => {
    attachAxisTouchRubberBand(elNode, 'x');
  });
}

export function initRubberBandScrolling() {
  if (typeof document === 'undefined') return;
  applyRubberBandContainers(document);
  bindGlobalWheelRubberBand();

  if (!windowTouchBound && typeof window !== 'undefined') {
    windowTouchBound = true;
    attachAxisTouchRubberBand(window, 'y');
  }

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
