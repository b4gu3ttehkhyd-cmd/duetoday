/**
 * Smooth, continuous, compositor-only rubber-band overscroll for DueToday Web/PWA.
 * - Driven by a true continuous rAF damped spring (zero hold timers, zero 2-3s hang,
 *   zero abrupt pop/stomp on release).
 * - Progressive exponential resistance while pulling past either top or bottom edge
 *   (and horizontal strips), even when tab content is too short to scroll.
 * - Immediately begins gliding back on release (0ms delay), including after pull-hold-release.
 * - Seamlessly interruptible: catching mid-return continues smoothly from live offset.
 * - Wheel/trackpad uses continuous spring-impulse physics (spring pulls toward 0 every frame
 *   and attenuates trailing inertial ticks), eliminating macOS/Windows trackpad inertia hangs.
 * - Never calls preventDefault() on wheel, so wheel-scroll.js gentle hover-wheel scrolling is
 *   100% preserved.
 * - Respects prefers-reduced-motion: reduce (instant settle, no overscroll animation).
 */

const VERTICAL_SELECTORS =
  '.workspace-main, .modal-body, .modal-sheet, .privacy-modal-body, .note-detail-scroll, .admin-presence-scroll';
const HORIZONTAL_SELECTORS =
  '.chip-scroll, .grade-strip, .day-strip, .theme-preset-strip';

export const RUBBER_BAND_CONFIG = Object.freeze({
  maxStretchY: 54,
  dampingY: 138,
  maxStretchX: 38,
  dampingX: 112,
  wheelMaxStretchY: 40,
  wheelMaxStretchX: 32,
  // Soft, gentle spring (zeta ~= 0.86) — glides back smoothly with a tiny soft settle, never stomps
  stiffness: 108,
  dampingCoeff: 17.8,
  restDisplacement: 0.12,
  restVelocity: 0.45
});

let observerStarted = false;
let wheelListenerBound = false;
let windowTouchBound = false;
let rescanRaf = 0;
let overflowCacheEpoch = 1;
let cachedHasLandingShell = false;
let cachedHasOpenModal = false;
const pendingAddedRoots = new Set();

const TARGET_SPRINGS = new WeakMap();
const OVERFLOW_CACHE = new WeakMap();
const ANIM_CONFLICT_CACHE = new WeakMap();

function refreshRootModalFlags() {
  if (typeof document === 'undefined') return;
  cachedHasLandingShell = Boolean(document.querySelector('.landing-shell'));
  cachedHasOpenModal = Boolean(document.querySelector('.modal-backdrop, .privacy-modal-backdrop'));
}

function getCachedOverflow(node) {
  const hit = OVERFLOW_CACHE.get(node);
  if (hit && hit.epoch === overflowCacheEpoch) {
    return hit;
  }
  const cs = window.getComputedStyle(node);
  const entry = { epoch: overflowCacheEpoch, ox: cs.overflowX, oy: cs.overflowY };
  OVERFLOW_CACHE.set(node, entry);
  return entry;
}

export function isReducedMotionPreferred() {
  return Boolean(
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Progressive exponential resistance curve: moves near 1:1 at the edge and
 * softens asymptotically toward maxStretch as the user pulls further.
 */
export function dampedStretch(
  rawPull,
  maxStretch = RUBBER_BAND_CONFIG.maxStretchY,
  damping = RUBBER_BAND_CONFIG.dampingY
) {
  if (!rawPull || !Number.isFinite(rawPull)) return 0;
  const abs = Math.abs(rawPull);
  const offset = maxStretch * (1 - Math.exp(-abs / Math.max(1, damping)));
  return Math.sign(rawPull) * offset;
}

/**
 * Exact inverse of dampedStretch() so catching the surface mid-return seamlessly
 * continues pulling from the live spring offset without any visual jump.
 */
export function inverseDampedStretch(
  offset,
  maxStretch = RUBBER_BAND_CONFIG.maxStretchY,
  damping = RUBBER_BAND_CONFIG.dampingY
) {
  if (!offset || !Number.isFinite(offset) || maxStretch <= 0) return 0;
  const ratio = Math.min(0.992, Math.abs(offset) / maxStretch);
  return Math.sign(offset) * -Math.max(1, damping) * Math.log(1 - ratio);
}

/**
 * Steps a damped harmonic oscillator toward 0 using sub-stepped semi-implicit Euler
 * for unconditional stability across 60Hz/120Hz/throttled frame rates.
 */
export function stepRubberBandSpring(
  offset,
  velocity,
  dtSeconds,
  stiffness = RUBBER_BAND_CONFIG.stiffness,
  dampingCoeff = RUBBER_BAND_CONFIG.dampingCoeff
) {
  let x = Number.isFinite(offset) ? offset : 0;
  let v = Number.isFinite(velocity) ? velocity : 0;
  const clampedDt = Math.min(0.05, Math.max(0.001, Number.isFinite(dtSeconds) ? dtSeconds : 1 / 60));

  const subSteps = Math.max(1, Math.ceil(clampedDt / 0.008));
  const h = clampedDt / subSteps;

  for (let i = 0; i < subSteps; i++) {
    const accel = -stiffness * x - dampingCoeff * v;
    v += accel * h;
    x += v * h;
  }

  const settled =
    Math.abs(x) <= RUBBER_BAND_CONFIG.restDisplacement &&
    Math.abs(v) <= RUBBER_BAND_CONFIG.restVelocity;

  if (settled) {
    return { offset: 0, velocity: 0, settled: true };
  }
  return { offset: x, velocity: v, settled: false };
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
  if (elNode.classList.contains('is-reordering')) return true;
  // Only defer while an external entrance animation is actively running — never block on stale classes
  if (typeof elNode.getAnimations === 'function') {
    const now = performance.now();
    const cached = ANIM_CONFLICT_CACHE.get(elNode);
    if (cached && now - cached.ts < 120) {
      return cached.conflict;
    }
    let conflict = false;
    const anims = elNode.getAnimations();
    for (let i = 0; i < anims.length; i++) {
      if (anims[i].playState === 'running') {
        conflict = true;
        break;
      }
    }
    ANIM_CONFLICT_CACHE.set(elNode, { ts: now, conflict });
    return conflict;
  }
  return false;
}

function setEdgeCue(hostEl, edge, intensity) {
  if (!(hostEl instanceof HTMLElement)) return;
  if (!edge || intensity <= 0.08) {
    if (hostEl.dataset.rbEdge) {
      delete hostEl.dataset.rbEdge;
    }
    return;
  }
  if (hostEl.dataset.rbEdge !== edge) {
    hostEl.dataset.rbEdge = edge;
  }
}

function getOrCreateSpringState(elNode, axis, hostEl, maxStretch) {
  let st = TARGET_SPRINGS.get(elNode);
  if (!st) {
    st = {
      axis,
      hostEl,
      maxStretch,
      offset: 0,
      velocity: 0,
      raf: 0,
      lastTs: 0,
      touchHeld: false,
      lastWheelTs: 0,
      wheelPeakDelta: 0,
      wheelSign: 0
    };
    TARGET_SPRINGS.set(elNode, st);
  } else {
    if (st.axis !== axis && Math.abs(st.offset) < 0.5) {
      st.axis = axis;
      st.offset = 0;
      st.velocity = 0;
    }
    st.hostEl = hostEl || st.hostEl;
    st.maxStretch = maxStretch || st.maxStretch;
  }
  return st;
}

function renderSpringTransform(elNode, st) {
  if (!(elNode instanceof HTMLElement)) return;
  const rounded = Math.round(st.offset * 20) / 20;
  if (Math.abs(rounded) < 0.05 && !st.touchHeld) {
    clearTargetTransform(elNode, st.hostEl, st.axis);
    return;
  }
  elNode.dataset.dtRbActive = st.axis;
  elNode.classList.remove('is-rb-rebounding');
  elNode.classList.add('dt-rubber-band-target', 'is-rb-pulling');
  elNode.style.transform =
    st.axis === 'x'
      ? `translate3d(${rounded}px, 0, 0)`
      : `translate3d(0, ${rounded}px, 0)`;

  const ratio = Math.min(1, Math.abs(rounded) / Math.max(1, st.maxStretch));
  const edge =
    st.axis === 'x'
      ? rounded > 0
        ? 'left'
        : 'right'
      : rounded > 0
        ? 'top'
        : 'bottom';
  setEdgeCue(st.hostEl, edge, ratio);
}

function clearTargetTransform(elNode, hostEl, axis) {
  if (elNode instanceof HTMLElement) {
    const st = TARGET_SPRINGS.get(elNode);
    if (st) {
      if (st.raf) {
        cancelAnimationFrame(st.raf);
        st.raf = 0;
      }
      st.offset = 0;
      st.velocity = 0;
      st.touchHeld = false;
    }
    elNode.classList.remove('is-rb-pulling', 'is-rb-rebounding', 'dt-rubber-band-target');
    if (!axis || elNode.dataset.dtRbActive === axis) {
      elNode.style.transform = '';
      delete elNode.dataset.dtRbActive;
    }
  }
  setEdgeCue(hostEl, '', 0);
}

/**
 * Starts (or continues) the continuous rAF spring pulling elNode smoothly back to 0.
 * Zero delay timer, zero CSS transition pop.
 */
function ensureSpringRunning(elNode, st) {
  if (!(elNode instanceof HTMLElement)) return;
  if (isReducedMotionPreferred()) {
    clearTargetTransform(elNode, st.hostEl, st.axis);
    return;
  }
  if (st.raf) return;

  st.lastTs = performance.now();
  const tick = (now) => {
    st.raf = 0;
    if (!elNode.isConnected || isReducedMotionPreferred()) {
      clearTargetTransform(elNode, st.hostEl, st.axis);
      return;
    }
    if (st.touchHeld) {
      return;
    }
    const dt = (now - st.lastTs) / 1000;
    st.lastTs = now;

    const next = stepRubberBandSpring(
      st.offset,
      st.velocity,
      dt,
      RUBBER_BAND_CONFIG.stiffness,
      RUBBER_BAND_CONFIG.dampingCoeff
    );
    st.offset = next.offset;
    st.velocity = next.velocity;

    if (next.settled) {
      clearTargetTransform(elNode, st.hostEl, st.axis);
      return;
    }

    renderSpringTransform(elNode, st);
    st.raf = requestAnimationFrame(tick);
  };

  st.raf = requestAnimationFrame(tick);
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
  if (axis === 'y' && node.matches(VERTICAL_SELECTORS)) return true;
  if (axis === 'x' && node.matches(HORIZONTAL_SELECTORS)) return true;
  const cached = getCachedOverflow(node);
  const ov = axis === 'x' ? cached.ox : cached.oy;
  if (ov !== 'auto' && ov !== 'scroll' && ov !== 'overlay') return false;
  const { maxScroll } = getScrollMetrics(node, axis);
  return maxScroll > 1;
}

function isBlockedTarget(evtTarget) {
  if (!(evtTarget instanceof Element)) return false;
  return Boolean(
    evtTarget.closest(
      'input[type="range"], [data-lg-slider-id], .notes-reorder-list.is-reordering, .note-drag-handle, .swipe-card-surface.is-swiping, textarea, select, [contenteditable="true"]'
    )
  );
}

function hasActiveTextSelection() {
  if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return false;
  const sel = window.getSelection();
  return Boolean(sel && sel.type === 'Range' && sel.toString().length > 0);
}

/* ---------- TOUCH RUBBER-BAND ---------- */

function attachAxisTouchRubberBand(container, axis) {
  const isWin = container === window;
  const key = axis === 'x' ? '_dtRbXBound' : '_dtRbYBound';
  if (container[key]) return;
  container[key] = true;

  const isHorizontal = axis === 'x';
  const maxStretch = isHorizontal ? RUBBER_BAND_CONFIG.maxStretchX : RUBBER_BAND_CONFIG.maxStretchY;
  const damping = isHorizontal ? RUBBER_BAND_CONFIG.dampingX : RUBBER_BAND_CONFIG.dampingY;

  let active = false;
  let pulling = false;
  let axisLocked = false;
  let startX = 0;
  let startY = 0;
  let lastCoord = 0;
  let virtualOverscroll = 0;
  let targetEl = null;
  let hostEl = null;

  const resetImmediate = () => {
    clearTargetTransform(
      targetEl || getRubberBandTransformTarget(container, axis),
      hostEl || getEdgeHostElement(container),
      axis
    );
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
    active = false;
    axisLocked = false;

    if (!elNode || !(elNode instanceof HTMLElement)) {
      pulling = false;
      virtualOverscroll = 0;
      targetEl = null;
      hostEl = null;
      return;
    }

    const st = TARGET_SPRINGS.get(elNode);
    if (st) {
      st.touchHeld = false;
    }

    const liveOffset = st ? st.offset : 0;
    pulling = false;
    virtualOverscroll = 0;
    targetEl = null;
    hostEl = null;

    if (Math.abs(liveOffset) < 0.25 || isReducedMotionPreferred()) {
      clearTargetTransform(elNode, edgeHost, axis);
      return;
    }

    // Immediate 0ms gentle return spring from exact live offset (velocity = 0 for soft settle)
    if (st) {
      st.velocity = 0;
      ensureSpringRunning(elNode, st);
    }
  };

  container.addEventListener(
    'touchstart',
    (e) => {
      if (isReducedMotionPreferred() || e.touches.length !== 1) return;
      if (isBlockedTarget(e.target) || hasActiveTextSelection()) return;
      if (
        isWin &&
        e.target instanceof Element &&
        e.target.closest('.workspace-main, .modal-backdrop, .privacy-modal-backdrop, .note-detail-overlay')
      ) {
        return;
      }

      active = true;
      pulling = false;
      axisLocked = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastCoord = isHorizontal ? startX : startY;
      virtualOverscroll = 0;
      targetEl = null;
      hostEl = null;

      // Seamless mid-flight catch if surface is currently returning
      const candidate = getRubberBandTransformTarget(container, axis);
      if (candidate instanceof HTMLElement) {
        const st = TARGET_SPRINGS.get(candidate);
        if (st && st.axis === axis && Math.abs(st.offset) > 0.35) {
          if (st.raf) {
            cancelAnimationFrame(st.raf);
            st.raf = 0;
          }
          st.touchHeld = true;
          st.velocity = 0;
          targetEl = candidate;
          hostEl = getEdgeHostElement(container);
          pulling = true;
          axisLocked = true;
          virtualOverscroll = inverseDampedStretch(st.offset, maxStretch, damping);
        }
      }
    },
    { passive: true }
  );

  container.addEventListener(
    'touchmove',
    (e) => {
      if (!active || e.touches.length !== 1 || isReducedMotionPreferred()) return;
      if (
        hasActiveTextSelection() ||
        (e.target instanceof Element &&
          e.target.closest('.swipe-card-surface.is-swiping, .notes-reorder-list.is-reordering'))
      ) {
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
      const isShort = maxScroll <= 1;
      const atStart = pos <= 1;
      const atEnd = isShort ? true : pos >= maxScroll - 1;

      const pullingPastStart = atStart && step > 0;
      const pullingPastEnd = atEnd && step < 0;

      if (pulling) {
        const nextVirtual = virtualOverscroll + step;
        // If content can scroll and user pushed back past 0 into scrollable range, hand back cleanly
        if (!isShort) {
          const crossedBackFromStart = virtualOverscroll > 0 && nextVirtual <= 0 && !atEnd;
          const crossedBackFromEnd = virtualOverscroll < 0 && nextVirtual >= 0 && !atStart;
          if (crossedBackFromStart || crossedBackFromEnd) {
            clearTargetTransform(targetEl, hostEl, axis);
            pulling = false;
            virtualOverscroll = 0;
            return;
          }
        }
        virtualOverscroll = nextVirtual;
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
        // Contain horizontal touch drag past edge so it does not chain into parent/page scroll
        if (isHorizontal && e.cancelable) {
          e.preventDefault();
        }
        const st = getOrCreateSpringState(targetEl, axis, hostEl, maxStretch);
        if (st.raf) {
          cancelAnimationFrame(st.raf);
          st.raf = 0;
        }
        st.touchHeld = true;
        st.velocity = 0;
        st.offset = dampedStretch(virtualOverscroll, maxStretch, damping);
        renderSpringTransform(targetEl, st);
      }
    },
    { passive: !isHorizontal }
  );

  container.addEventListener('touchend', releaseSpring, { passive: true });
  container.addEventListener('touchcancel', releaseSpring, { passive: true });
}

/* ---------- DESKTOP WHEEL / TRACKPAD EDGE RUBBER-BAND ---------- */

/**
 * Continuous spring-impulse wheel overscroll:
 * Instead of freezing the offset behind a 115ms setTimeout (which gets repeatedly reset
 * for 2-3 seconds by macOS/Windows trackpad momentum ticks!), the rAF spring pulls
 * continuously toward 0 on EVERY frame while wheel events inject damped impulses.
 * Trailing low-magnitude inertial ticks are naturally damped out so the surface glides
 * straight back smoothly with zero hang.
 */
function triggerWheelOverscroll(container, axis, rawDeltaPx) {
  if (isReducedMotionPreferred()) return;
  const targetEl = getRubberBandTransformTarget(container, axis);
  if (isAnimationConflict(targetEl)) return;
  const hostEl = getEdgeHostElement(container);

  const isHorizontal = axis === 'x';
  const maxStretch = isHorizontal
    ? RUBBER_BAND_CONFIG.wheelMaxStretchX
    : RUBBER_BAND_CONFIG.wheelMaxStretchY;

  const st = getOrCreateSpringState(targetEl, axis, hostEl, maxStretch);
  if (st.touchHeld) return;

  const now = performance.now();
  const absDelta = Math.abs(rawDeltaPx);
  // delta < 0 (scrolling up/left at start edge) -> positive translate (+Y/+X)
  // delta > 0 (scrolling down/right at end edge) -> negative translate (-Y/-X)
  const dirSign = rawDeltaPx < 0 ? 1 : -1;

  const gapMs = now - st.lastWheelTs;
  const isNewGesture = gapMs > 160 || dirSign !== st.wheelSign;
  st.lastWheelTs = now;

  if (isNewGesture) {
    st.wheelPeakDelta = absDelta;
    st.wheelSign = dirSign;
  } else if (absDelta > st.wheelPeakDelta) {
    st.wheelPeakDelta = absDelta;
  }

  // Attenuate trailing trackpad momentum tail (small decaying ticks well below gesture peak)
  // so inertia NEVER holds the page pinned at the edge for 2-3 seconds!
  const isTrailingInertia =
    !isNewGesture &&
    st.wheelPeakDelta >= 16 &&
    absDelta < st.wheelPeakDelta * 0.32 &&
    absDelta < 12;

  if (isTrailingInertia) {
    // Still let the spring run smoothly back to 0 without re-pinning
    if (Math.abs(st.offset) > 0.15) {
      ensureSpringRunning(targetEl, st);
    }
    return;
  }

  // Progressive resistance as we approach maxStretch
  const normalizedPos = Math.min(0.95, Math.abs(st.offset) / Math.max(1, maxStretch));
  const resistance = Math.pow(1 - normalizedPos, 1.45);
  const clampedRaw = Math.min(72, absDelta);
  const pushStep = dirSign * clampedRaw * 0.24 * resistance;

  const nextOffset = Math.max(-maxStretch, Math.min(maxStretch, st.offset + pushStep));
  st.offset = nextOffset;
  // Add gentle velocity impulse in pull direction; spring immediately decelerates and glides back
  st.velocity = Math.max(-240, Math.min(240, st.velocity * 0.45 + pushStep * 5.2));

  if (Math.abs(st.offset) < 0.25 && Math.abs(st.velocity) < 1) {
    return;
  }

  renderSpringTransform(targetEl, st);
  ensureSpringRunning(targetEl, st);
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

  let node = startTarget instanceof Element ? startTarget : null;
  let hoveredHorizontalStripAtEdge = null;
  let verticalScrollableAncestor = null;

  while (node && node !== document.body && node !== document.documentElement) {
    if (!hoveredHorizontalStripAtEdge && isScrollableOnAxis(node, 'x')) {
      const { pos, maxScroll } = getScrollMetrics(node, 'x');
      if (maxScroll > 1) {
        const containedAt = Number(node.dataset?.dtHorizContainedAt || 0);
        if (containedAt && performance.now() - containedAt < 180) {
          return null;
        }
        const effectiveDeltaX = horizontalIntent ? dx : dy;
        const atStart = pos <= 1.2 && effectiveDeltaX < 0;
        const atEnd = pos >= maxScroll - 1.2 && effectiveDeltaX > 0;
        if (atStart || atEnd) {
          hoveredHorizontalStripAtEdge = { container: node, delta: effectiveDeltaX };
        }
      }
    }

    if (!verticalScrollableAncestor && !horizontalIntent && absY >= 1.5 && isScrollableOnAxis(node, 'y')) {
      const { pos, maxScroll } = getScrollMetrics(node, 'y');
      const canScrollInDir =
        (dy < 0 && pos > 1) || (dy > 0 && maxScroll > 1 && pos < maxScroll - 1);
      if (canScrollInDir) {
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

  if (horizontalIntent && hoveredHorizontalStripAtEdge) {
    return { axis: 'x', container: hoveredHorizontalStripAtEdge.container, delta: hoveredHorizontalStripAtEdge.delta };
  }

  if (!horizontalIntent && absY >= 1.5) {
    if (verticalScrollableAncestor) {
      if (hoveredHorizontalStripAtEdge) {
        return { axis: 'x', container: hoveredHorizontalStripAtEdge.container, delta: hoveredHorizontalStripAtEdge.delta };
      }
      return { axis: 'y', container: verticalScrollableAncestor.container, delta: verticalScrollableAncestor.delta };
    }

    // Check landing page / window scroll at top or bottom edge (including short viewports)
    if (cachedHasLandingShell && !cachedHasOpenModal) {
      const { pos, maxScroll } = getScrollMetrics(window, 'y');
      const atTop = pos <= 1.2 && dy < 0;
      const atBottom = (maxScroll <= 1 || pos >= maxScroll - 1.2) && dy > 0;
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
  refreshRootModalFlags();
  bindGlobalWheelRubberBand();

  if (!windowTouchBound && typeof window !== 'undefined') {
    windowTouchBound = true;
    attachAxisTouchRubberBand(window, 'y');
    window.addEventListener(
      'resize',
      () => {
        overflowCacheEpoch += 1;
      },
      { passive: true }
    );
  }

  if (observerStarted || typeof MutationObserver !== 'function') return;
  observerStarted = true;

  const observer = new MutationObserver((mutations) => {
    let found = false;
    let structuralChange = false;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.removedNodes && m.removedNodes.length) {
        structuralChange = true;
      }
      const added = m.addedNodes;
      for (let j = 0; j < added.length; j++) {
        const node = added[j];
        if (node && node.nodeType === 1) {
          pendingAddedRoots.add(node);
          found = true;
          structuralChange = true;
        }
      }
    }
    if ((!found && !structuralChange) || rescanRaf) return;
    rescanRaf = requestAnimationFrame(() => {
      rescanRaf = 0;
      refreshRootModalFlags();
      const batch = Array.from(pendingAddedRoots);
      pendingAddedRoots.clear();
      for (let i = 0; i < batch.length; i++) {
        const el = batch[i];
        if (!el.isConnected) continue;
        if (el.matches && el.matches(VERTICAL_SELECTORS)) {
          attachAxisTouchRubberBand(el, 'y');
        }
        if (el.matches && el.matches(HORIZONTAL_SELECTORS)) {
          attachAxisTouchRubberBand(el, 'x');
        }
        if (el.childElementCount > 0) {
          applyRubberBandContainers(el);
        }
      }
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}
