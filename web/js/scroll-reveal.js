/**
 * Staggered List Fade-In & Scroll Reveal Engine for DueToday Web/PWA
 *
 * Exact Staggered List Fade-In Spec (matching SCSS reference):
 * - Keyframes (`stagger-fade-in`):
 *     from { opacity: 0; transform: translateY(-15%); }
 *     to   { opacity: 1; transform: translateY(0); }
 * - Duration: 500ms, Easing: ease-out, Fill: both (cleaned up on animationend/timeout)
 * - Delay for 1-based item i: i * sin(45deg) * 100ms ~= i * 70.71ms
 *   -> items 1..5: ~71, 141, 212, 283, 354ms; items 6+ capped at index 5 (~354ms).
 * - Compositor-only (transform + opacity), zero layout shift, zero residual transform.
 *
 * Robustness guarantees:
 * 1. Reduced motion (`prefers-reduced-motion: reduce`): instant opacity 1, transform none.
 * 2. Never invisible: base/no-JS/no-observer state is opacity 1, transform none;
 *    hiding only occurs once observer/animation setup succeeds; animationend +
 *    animationcancel + safety timeout + visibilitychange guarantee cleanup.
 * 3. No reruns: stable keys tracked per scope across re-renders, data refreshes,
 *    scroll up/down, tiny scroll reversals, and tab switches back to already-seen lists;
 *    genuinely new items added later animate in once.
 * 4. Rubber-band safe: overscroll pull/bounce never retriggers stagger or sweeps.
 */

export const STAGGER_STEP_MS = Math.sin(Math.PI / 4) * 100; // 70.71067811865476 ms
export const STAGGER_STEP_CSS_MS = 70.71;
export const STAGGER_DURATION_MS = 500;
export const STAGGER_MAX_INDEX = 5;
export const STAGGER_MAX_DELAY_MS = STAGGER_MAX_INDEX * STAGGER_STEP_MS; // ~353.55 ms

const revealedKeysByScope = new Map();
const activeControllers = new Map();

export function clampStaggerIndex(oneBasedIndex) {
  const n = Math.floor(Number(oneBasedIndex) || 1);
  return Math.max(1, Math.min(STAGGER_MAX_INDEX, n));
}

export function computeStaggerDelayMs(oneBasedIndex) {
  return clampStaggerIndex(oneBasedIndex) * STAGGER_STEP_MS;
}

function getScopeSet(scope) {
  let set = revealedKeysByScope.get(scope);
  if (!set) {
    set = new Set();
    revealedKeysByScope.set(scope, set);
  }
  return set;
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Mark an element for scroll reveal using a stable key so in-place re-renders
 * never replay animations for already-seen elements.
 */
export function markScrollReveal(node, key, { group = '', stagger = false } = {}) {
  if (!node || !node.classList) return node;
  node.classList.add('scroll-reveal');
  if (key !== undefined && key !== null && key !== '') {
    node.dataset.srKey = String(key);
  }
  if (group) {
    node.dataset.srGroup = String(group);
  }
  if (stagger) {
    node.dataset.srStagger = '1';
  }
  return node;
}

/**
 * Mark a list item/card for the exact 500ms ease-out staggered fade-in entrance
 * (translateY(-15%) -> 0, opacity 0 -> 1, delay = min(i, 5) * 70.71ms).
 */
export function markStaggerItem(node, key, { group = '' } = {}) {
  return markScrollReveal(node, key, { group, stagger: true });
}

/**
 * Reset remembered reveal keys for a given scope (e.g., on sign-out or explicit demo reset).
 * Do NOT call on normal tab switches so returning to an already-seen tab stays instant/static.
 */
export function resetScrollRevealScope(scope) {
  if (!scope) return;
  revealedKeysByScope.delete(scope);
}

/**
 * Reset all remembered reveal scopes (used on sign-out / account switch).
 */
export function resetAllScrollRevealScopes() {
  revealedKeysByScope.clear();
}

/**
 * Inspect whether a key has already been revealed in the given scope.
 */
export function isScrollRevealKeySeen(scope, key) {
  const set = revealedKeysByScope.get(scope);
  return Boolean(set && set.has(String(key)));
}

function resolveObserverRoot(candidate) {
  if (!candidate || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return null;
  }
  try {
    const oy = window.getComputedStyle(candidate).overflowY;
    if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
      return candidate;
    }
  } catch {
    // Fall back to viewport root
  }
  return null;
}

function getViewportBounds(obsRoot) {
  if (obsRoot && typeof obsRoot.getBoundingClientRect === 'function') {
    const r = obsRoot.getBoundingClientRect();
    if (r.height > 0) {
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    }
  }
  const h = (typeof window !== 'undefined' && window.innerHeight) || 800;
  const w = (typeof window !== 'undefined' && window.innerWidth) || 1280;
  return { top: 0, bottom: h, left: 0, right: w };
}

function sortVisualReadingOrder(entries) {
  const ROW_TOLERANCE = 22;
  return entries.sort((a, b) => {
    const dy = a.top - b.top;
    if (Math.abs(dy) > ROW_TOLERANCE) return dy;
    return a.left - b.left;
  });
}

function clearRevealClasses(el) {
  if (!el || !el.classList) return;
  el.classList.remove('sr-pending', 'sr-animating', 'stagger-item');
  if (el.style && typeof el.style.removeProperty === 'function') {
    el.style.removeProperty('--stagger-i');
    el.style.removeProperty('--stagger-index');
  }
}

function isRubberBandActiveIn(container, scrollRoot) {
  try {
    if (scrollRoot && typeof scrollRoot.querySelector === 'function') {
      if (scrollRoot.querySelector('.rubber-band-list[data-dragging]')) return true;
    }
    if (container && typeof container.closest === 'function') {
      if (container.closest('.rubber-band-list[data-dragging]')) return true;
    }
    if (container && typeof container.querySelector === 'function') {
      if (container.querySelector('.rubber-band-list[data-dragging]')) return true;
    }
  } catch {
    // Ignore DOM query errors
  }
  return false;
}

/**
 * Observe all `.scroll-reveal` elements inside `rootContainer` and reveal them once
 * as they genuinely first appear. List cards marked with `markStaggerItem` play the
 * exact 500ms ease-out translateY(-15%)->0 staggered fade-in (1-based index capped at 5,
 * delay = index * 70.71ms).
 */
export function observeScrollReveals(
  rootContainer,
  {
    scope = 'default',
    controllerId = scope,
    scrollRoot = null,
    onReveal = null,
    rootMargin = '0px 0px -16px 0px',
    threshold = 0.01,
    maxStaggerIndex = STAGGER_MAX_INDEX,
    staggerStepMs = STAGGER_STEP_MS,
    animDurationMs = STAGGER_DURATION_MS,
    IntersectionObserverCtor = typeof IntersectionObserver === 'function' ? IntersectionObserver : null,
    getReducedMotion = prefersReducedMotion
  } = {}
) {
  const prevCleanup = activeControllers.get(controllerId);
  if (prevCleanup) {
    try {
      prevCleanup();
    } catch {
      // Ignore stale cleanup errors
    }
    activeControllers.delete(controllerId);
  }

  if (!rootContainer || typeof rootContainer.querySelectorAll !== 'function') {
    return () => {};
  }

  const nodes = Array.from(rootContainer.querySelectorAll('.scroll-reveal'));
  if (!nodes.length) {
    return () => {};
  }

  const scopeSet = getScopeSet(scope);

  // Fail open immediately when reduced motion is enabled or IntersectionObserver is unavailable.
  // Base CSS is opacity: 1, transform: none, so nothing is ever hidden on fallback paths.
  let reduced = false;
  try {
    reduced = Boolean(getReducedMotion());
  } catch {
    reduced = false;
  }

  if (reduced || typeof IntersectionObserverCtor !== 'function') {
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      clearRevealClasses(el);
      const key = el.dataset?.srKey;
      if (key) scopeSet.add(key);
    }
    return () => {};
  }

  const obsRoot = resolveObserverRoot(scrollRoot);
  const bounds = getViewportBounds(obsRoot);

  // Pass 1 (READ ONLY): measure all unrevealed elements in a single batch (zero layout thrash)
  const alreadyRevealed = [];
  const aboveViewport = [];
  const initialVisible = [];
  const belowFold = [];

  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const key = el.dataset?.srKey || `idx:${i}`;
    if (scopeSet.has(key)) {
      alreadyRevealed.push(el);
      continue;
    }
    const rect = typeof el.getBoundingClientRect === 'function'
      ? el.getBoundingClientRect()
      : { top: 0, bottom: 100, left: 0, right: 100, width: 100, height: 100 };
    // Never hide zero-size / display:none elements
    if (rect.width === 0 && rect.height === 0) {
      alreadyRevealed.push(el);
      continue;
    }
    const isStagger = el.dataset?.srStagger === '1';
    const group = el.dataset?.srGroup || '';
    if (rect.bottom <= bounds.top) {
      aboveViewport.push({ el, key });
    } else if (rect.top < bounds.bottom + 12 && rect.bottom > bounds.top) {
      initialVisible.push({ el, key, top: rect.top, left: rect.left, isStagger, group });
    } else {
      belowFold.push({ el, key, top: rect.top, left: rect.left, isStagger, group });
    }
  }

  // Pass 2 (WRITE ONLY): ensure already-seen and above-fold items are clean & visible
  for (let i = 0; i < alreadyRevealed.length; i++) {
    clearRevealClasses(alreadyRevealed[i]);
  }
  for (let i = 0; i < aboveViewport.length; i++) {
    clearRevealClasses(aboveViewport[i].el);
    scopeSet.add(aboveViewport[i].key);
  }

  if (!initialVisible.length && !belowFold.length) {
    return () => {};
  }

  const pendingMap = new Map(); // Element -> { key, isStagger, group }
  const activeAnimations = new Map(); // Element -> { finish, expectedEndAtMs }
  const cleanupTimers = new Set();
  let disposed = false;
  let observer = null;
  let initRaf1 = 0;
  let initRaf2 = 0;
  let sweepRaf = 0;
  let motionQuery = null;
  let motionListener = null;
  let visibilityListenerBound = false;

  const doc = typeof document !== 'undefined' ? document : null;
  const rafFn =
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
  const cancelRafFn =
    typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;

  const scheduleStaggerCleanup = (el, expectedDurationMs) => {
    let finished = false;
    let timerId = 0;
    const expectedEndAtMs = Date.now() + expectedDurationMs;

    const finish = () => {
      if (finished) return;
      finished = true;
      activeAnimations.delete(el);
      if (timerId) {
        clearTimeout(timerId);
        cleanupTimers.delete(timerId);
        timerId = 0;
      }
      if (typeof el.removeEventListener === 'function') {
        el.removeEventListener('animationend', onAnimEnd);
        el.removeEventListener('animationcancel', onAnimCancel);
      }
      clearRevealClasses(el);
    };

    const onAnimEnd = (e) => {
      if (e && e.target !== el) return;
      if (!e || !e.animationName || e.animationName === 'stagger-fade-in') {
        finish();
      }
    };

    const onAnimCancel = (e) => {
      if (e && e.target !== el) return;
      finish();
    };

    if (typeof el.addEventListener === 'function') {
      el.addEventListener('animationend', onAnimEnd);
      el.addEventListener('animationcancel', onAnimCancel);
    }

    // Safety fallback: never leave residual transform/animation or hidden state
    timerId = setTimeout(finish, Math.ceil(expectedDurationMs) + 220);
    cleanupTimers.add(timerId);
    activeAnimations.set(el, { finish, expectedEndAtMs });
  };

  const scheduleTransitionCleanup = (el, delayMs) => {
    let finished = false;
    let timerId = 0;
    const expectedEndAtMs = Date.now() + delayMs;

    const finish = () => {
      if (finished) return;
      finished = true;
      activeAnimations.delete(el);
      if (timerId) {
        clearTimeout(timerId);
        cleanupTimers.delete(timerId);
        timerId = 0;
      }
      if (typeof el.removeEventListener === 'function') {
        el.removeEventListener('transitionend', onEnd);
      }
      clearRevealClasses(el);
    };

    const onEnd = (e) => {
      if (e && e.target !== el) return;
      if (!e || e.propertyName === 'opacity' || e.propertyName === 'transform') {
        finish();
      }
    };

    if (typeof el.addEventListener === 'function') {
      el.addEventListener('transitionend', onEnd);
    }
    timerId = setTimeout(finish, Math.ceil(delayMs) + 180);
    cleanupTimers.add(timerId);
    activeAnimations.set(el, { finish, expectedEndAtMs });
  };

  const onVisibilityChange = () => {
    if (!doc || doc.hidden) return;
    const now = Date.now();
    activeAnimations.forEach((info) => {
      if (now >= info.expectedEndAtMs) {
        info.finish();
      }
    });
  };

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisibilityChange, { passive: true });
    visibilityListenerBound = true;
  }

  const revealBatch = (items, { immediate = false, fromPending = true } = {}) => {
    if (disposed || !items.length) return;
    const valid = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (fromPending && !pendingMap.has(item.el)) continue;
      if (!fromPending && scopeSet.has(item.key)) continue;
      valid.push(item);
    }
    if (!valid.length) return;

    sortVisualReadingOrder(valid);

    let maxWakeMs = 0;
    const groupCounts = new Map();
    let genericIdx = 0;

    for (let i = 0; i < valid.length; i++) {
      const { el, key, isStagger, group } = valid[i];
      pendingMap.delete(el);
      scopeSet.add(key);

      if (observer) {
        try {
          observer.unobserve(el);
        } catch {
          // Ignore unobserve errors
        }
      }

      if (immediate) {
        clearRevealClasses(el);
        continue;
      }

      if (isStagger) {
        const groupKey = group || '__default__';
        const nextCount = (groupCounts.get(groupKey) || 0) + 1;
        groupCounts.set(groupKey, nextCount);
        const clampedIndex = Math.max(1, Math.min(nextCount, maxStaggerIndex));
        const delayMs = clampedIndex * staggerStepMs;
        const totalMs = delayMs + animDurationMs;
        if (totalMs > maxWakeMs) maxWakeMs = totalMs;

        el.classList.remove('sr-pending');
        el.style.setProperty('--stagger-index', String(clampedIndex));
        el.classList.add('stagger-item', 'sr-animating');
        scheduleStaggerCleanup(el, totalMs);
      } else {
        const idx = Math.min(genericIdx, 5);
        genericIdx += 1;
        const totalMs = 260 + idx * 28;
        if (totalMs > maxWakeMs) maxWakeMs = totalMs;

        el.style.setProperty('--stagger-i', String(idx));
        el.classList.add('sr-animating');
        el.classList.remove('sr-pending');
        scheduleTransitionCleanup(el, totalMs);
      }
    }

    if (!immediate && maxWakeMs > 0 && typeof onReveal === 'function') {
      try {
        onReveal(Math.ceil(maxWakeMs) + 140);
      } catch {
        // Ignore observer callback errors
      }
    }

    if (pendingMap.size === 0) {
      teardownObserverListeners();
    }
  };

  const revealAllPendingImmediate = () => {
    if (pendingMap.size) {
      const all = [];
      pendingMap.forEach((meta, el) => {
        all.push({ el, key: meta.key, isStagger: meta.isStagger, group: meta.group, top: 0, left: 0 });
      });
      revealBatch(all, { immediate: true, fromPending: true });
    }
    // Also flush any currently animating nodes cleanly to final visible state
    Array.from(activeAnimations.values()).forEach((info) => info.finish());
  };

  const runFallbackSweep = () => {
    sweepRaf = 0;
    if (disposed || !pendingMap.size) return;
    // Never sweep or retrigger during active rubber-band overscroll pull
    if (isRubberBandActiveIn(rootContainer, obsRoot || scrollRoot)) return;

    const curBounds = getViewportBounds(obsRoot);
    const toReveal = [];
    const passedAbove = [];
    pendingMap.forEach((meta, el) => {
      if (el.isConnected === false) {
        pendingMap.delete(el);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.bottom <= curBounds.top) {
        passedAbove.push({ el, key: meta.key, isStagger: meta.isStagger, group: meta.group, top: r.top, left: r.left });
      } else if (r.top <= curBounds.bottom + 24 && r.bottom >= curBounds.top) {
        toReveal.push({ el, key: meta.key, isStagger: meta.isStagger, group: meta.group, top: r.top, left: r.left });
      }
    });
    if (passedAbove.length) revealBatch(passedAbove, { immediate: true, fromPending: true });
    if (toReveal.length) revealBatch(toReveal, { fromPending: true });
  };

  const scheduleFallbackSweep = () => {
    if (disposed || sweepRaf || !pendingMap.size) return;
    sweepRaf = rafFn(runFallbackSweep);
  };

  const scrollTarget = obsRoot || (typeof window !== 'undefined' ? window : null);

  const teardownObserverListeners = () => {
    if (observer) {
      try {
        observer.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      observer = null;
    }
    if (scrollTarget && typeof scrollTarget.removeEventListener === 'function') {
      scrollTarget.removeEventListener('scroll', scheduleFallbackSweep);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', scheduleFallbackSweep);
    }
    if (sweepRaf) {
      cancelRafFn(sweepRaf);
      sweepRaf = 0;
    }
  };

  const cleanup = () => {
    disposed = true;
    if (initRaf1) {
      cancelRafFn(initRaf1);
      initRaf1 = 0;
    }
    if (initRaf2) {
      cancelRafFn(initRaf2);
      initRaf2 = 0;
    }
    teardownObserverListeners();
    if (motionQuery && motionListener) {
      try {
        motionQuery.removeEventListener('change', motionListener);
      } catch {
        // Ignore older browsers
      }
      motionQuery = null;
      motionListener = null;
    }
    if (visibilityListenerBound && doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      visibilityListenerBound = false;
    }
    cleanupTimers.forEach((id) => clearTimeout(id));
    cleanupTimers.clear();
    Array.from(activeAnimations.values()).forEach((info) => info.finish());
    activeAnimations.clear();
    // Never leave any node stuck hidden if reused or detached
    pendingMap.forEach((_meta, el) => clearRevealClasses(el));
    pendingMap.clear();
  };

  // Watch dynamic OS reduced-motion toggle
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      motionListener = (evt) => {
        if (evt && evt.matches) revealAllPendingImmediate();
      };
      if (motionQuery && typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', motionListener);
      }
    } catch {
      // Optional enhancement
    }
  }

  // Initial visible stagger items: run CSS keyframe animation directly (`animation-fill-mode: both`
  // handles the pre-delay state cleanly without needing an intermediate hidden `.sr-pending` phase).
  const initialStaggerItems = initialVisible.filter((item) => item.isStagger);
  const initialGenericItems = initialVisible.filter((item) => !item.isStagger);

  if (initialStaggerItems.length) {
    revealBatch(initialStaggerItems, { fromPending: false });
  }

  if (initialGenericItems.length) {
    for (let i = 0; i < initialGenericItems.length; i++) {
      const entry = initialGenericItems[i];
      entry.el.classList.remove('sr-animating');
      entry.el.classList.add('sr-pending');
      pendingMap.set(entry.el, { key: entry.key, isStagger: false, group: entry.group });
    }
    initRaf1 = rafFn(() => {
      initRaf1 = 0;
      if (disposed) return;
      initRaf2 = rafFn(() => {
        initRaf2 = 0;
        if (disposed) return;
        revealBatch(initialGenericItems, { fromPending: true });
      });
    });
  }

  // Below-the-fold items: ONLY hide with `.sr-pending` once IntersectionObserver succeeds
  if (belowFold.length) {
    try {
      observer = new IntersectionObserverCtor(
        (entries) => {
          if (disposed) return;
          if (isRubberBandActiveIn(rootContainer, obsRoot || scrollRoot)) return;
          const entering = [];
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            const meta = pendingMap.get(el);
            if (!meta) continue;
            const r = entry.boundingClientRect || { top: 0, left: 0 };
            entering.push({
              el,
              key: meta.key,
              isStagger: meta.isStagger,
              group: meta.group,
              top: r.top,
              left: r.left
            });
          }
          if (entering.length) {
            revealBatch(entering, { fromPending: true });
          }
        },
        {
          root: obsRoot,
          rootMargin,
          threshold
        }
      );

      for (let i = 0; i < belowFold.length; i++) {
        const entry = belowFold[i];
        observer.observe(entry.el);
        entry.el.classList.remove('sr-animating');
        entry.el.classList.add('sr-pending');
        pendingMap.set(entry.el, { key: entry.key, isStagger: entry.isStagger, group: entry.group });
      }

      if (scrollTarget && typeof scrollTarget.addEventListener === 'function') {
        scrollTarget.addEventListener('scroll', scheduleFallbackSweep, { passive: true });
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('resize', scheduleFallbackSweep, { passive: true });
      }
    } catch {
      // Fail open: never leave cards invisible if observer initialization or observe() throws
      for (let i = 0; i < belowFold.length; i++) {
        clearRevealClasses(belowFold[i].el);
        scopeSet.add(belowFold[i].key);
      }
      revealAllPendingImmediate();
    }
  }

  activeControllers.set(controllerId, cleanup);
  return cleanup;
}
