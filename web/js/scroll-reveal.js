/**
 * Themed Scroll Reveal Engine for DueToday Web/PWA
 *
 * Matches the existing app entrance language in styles.css:
 * - Easing: var(--ease-elegant) = cubic-bezier(0.16, 1, 0.3, 1)
 * - Duration: 0.42s
 * - Motion: opacity 0 -> natural opacity, translate3d(0, 18px, 0) scale(0.97) -> none
 * - Stagger: 34ms per simultaneous card in a row/group (capped for snappy usability)
 *
 * Guarantees:
 * - Progressive enhancement: elements are visible by default in CSS; `.sr-pending` is
 *   only added when IntersectionObserver is supported and prefers-reduced-motion is off.
 * - Animate once per key per scope: never replays on scroll up/down or in-place re-renders.
 * - Compositor-only (transform + opacity), zero layout thrash, auto-releases will-change.
 * - Fail-open safety: any observer error or missed edge intersection reveals cleanly.
 */

const revealedKeysByScope = new Map();
const activeControllers = new Map();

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
 * never replay animations for already-seen cards.
 */
export function markScrollReveal(node, key, { group = '' } = {}) {
  if (!node || !node.classList) return node;
  node.classList.add('scroll-reveal');
  if (key !== undefined && key !== null && key !== '') {
    node.dataset.srKey = String(key);
  }
  if (group) {
    node.dataset.srGroup = String(group);
  }
  return node;
}

/**
 * Reset remembered reveal keys for a given scope (e.g., when switching workspace tabs).
 */
export function resetScrollRevealScope(scope) {
  if (!scope) return;
  revealedKeysByScope.delete(scope);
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
  // Bucket vertical position to ~22px rows so cards in the same row stagger left-to-right
  const ROW_TOLERANCE = 22;
  return entries.sort((a, b) => {
    const dy = a.top - b.top;
    if (Math.abs(dy) > ROW_TOLERANCE) return dy;
    return a.left - b.left;
  });
}

function clearRevealClasses(el) {
  if (!el || !el.classList) return;
  el.classList.remove('sr-pending', 'sr-animating');
  el.style?.removeProperty('--stagger-i');
}

/**
 * Observe all `.scroll-reveal` elements inside `rootContainer` and reveal them once
 * as they enter the viewport.
 */
export function observeScrollReveals(
  rootContainer,
  {
    scope = 'default',
    controllerId = scope,
    scrollRoot = null,
    onReveal = null,
    rootMargin = '0px 0px -20px 0px',
    threshold = 0.01,
    maxStaggerIndex = 5,
    staggerStepMs = 28,
    animDurationMs = 260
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

  // Fail open when reduced motion is enabled or IntersectionObserver is unsupported
  if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') {
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      clearRevealClasses(el);
      const key = el.dataset?.srKey;
      if (key) scopeSet.add(key);
    }
    return () => {};
  }

  const useNativeLandingViewTimeline =
    scope === 'landing' &&
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timeline', 'view()');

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
    const isHero = el.classList.contains('hero-card') || key === 'landing:hero';
    if (useNativeLandingViewTimeline && !isHero) {
      // Handled progressively by CSS `@supports (animation-timeline: view())` — keep visible by default
      alreadyRevealed.push(el);
      scopeSet.add(key);
      continue;
    }
    const rect = el.getBoundingClientRect();
    // Skip hidden (display: none) elements so we never trap them invisible
    if (rect.width === 0 && rect.height === 0) {
      alreadyRevealed.push(el);
      continue;
    }
    if (rect.bottom <= bounds.top) {
      aboveViewport.push({ el, key });
    } else if (rect.top < bounds.bottom + 12 && rect.bottom > bounds.top) {
      initialVisible.push({ el, key, top: rect.top, left: rect.left });
    } else {
      belowFold.push({ el, key, top: rect.top, left: rect.left });
    }
  }

  // Pass 2 (WRITE ONLY): apply classes without reading layout again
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

  const pendingMap = new Map(); // Element -> key
  const cleanupTimers = new Set();
  let disposed = false;
  let observer = null;
  let initRaf1 = 0;
  let initRaf2 = 0;
  let sweepRaf = 0;
  let motionQuery = null;
  let motionListener = null;

  const prime = (entry) => {
    entry.el.classList.remove('sr-animating');
    entry.el.classList.add('sr-pending');
    pendingMap.set(entry.el, entry.key);
  };

  for (let i = 0; i < initialVisible.length; i++) prime(initialVisible[i]);
  for (let i = 0; i < belowFold.length; i++) prime(belowFold[i]);

  const scheduleCleanup = (el, delayMs) => {
    let finished = false;
    let timerId = 0;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (timerId) {
        clearTimeout(timerId);
        cleanupTimers.delete(timerId);
      }
      el.removeEventListener('transitionend', onEnd);
      el.classList.remove('sr-animating');
      el.style.removeProperty('--stagger-i');
    };
    const onEnd = (e) => {
      if (e.target !== el) return;
      if (e.propertyName === 'opacity' || e.propertyName === 'transform') {
        finish();
      }
    };
    el.addEventListener('transitionend', onEnd);
    timerId = setTimeout(finish, delayMs);
    cleanupTimers.add(timerId);
  };

  const revealBatch = (items, { immediate = false } = {}) => {
    if (disposed || !items.length) return;
    const valid = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!pendingMap.has(item.el)) continue;
      valid.push(item);
    }
    if (!valid.length) return;

    sortVisualReadingOrder(valid);

    let maxIdxUsed = 0;
    for (let i = 0; i < valid.length; i++) {
      const { el, key } = valid[i];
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

      const staggerIdx = Math.min(i, maxStaggerIndex);
      if (staggerIdx > maxIdxUsed) maxIdxUsed = staggerIdx;
      el.style.setProperty('--stagger-i', String(staggerIdx));
      el.classList.add('sr-animating');
      el.classList.remove('sr-pending');
      scheduleCleanup(el, animDurationMs + staggerIdx * staggerStepMs + 160);
    }

    if (!immediate && typeof onReveal === 'function') {
      const wakeMs = animDurationMs + maxIdxUsed * staggerStepMs + 140;
      try {
        onReveal(wakeMs);
      } catch {
        // Ignore observer callback errors
      }
    }

    if (pendingMap.size === 0) {
      teardownListeners();
    }
  };

  const revealAllPendingImmediate = () => {
    if (!pendingMap.size) return;
    const all = [];
    pendingMap.forEach((key, el) => {
      all.push({ el, key, top: 0, left: 0 });
    });
    revealBatch(all, { immediate: true });
  };

  const isNearDocumentBottom = () => {
    if (obsRoot) {
      return obsRoot.scrollTop + obsRoot.clientHeight >= obsRoot.scrollHeight - 48;
    }
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    const docEl = document.documentElement;
    const scrollH = Math.max(docEl?.scrollHeight || 0, document.body?.scrollHeight || 0);
    const viewBottom = (window.scrollY || window.pageYOffset || 0) + (window.innerHeight || 0);
    return scrollH > 0 && viewBottom >= scrollH - 48;
  };

  const runFallbackSweep = () => {
    sweepRaf = 0;
    if (disposed || !pendingMap.size) return;
    const curBounds = getViewportBounds(obsRoot);
    const nearBottom = isNearDocumentBottom();
    const toReveal = [];
    const passedAbove = [];
    pendingMap.forEach((key, el) => {
      if (!el.isConnected) {
        pendingMap.delete(el);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.bottom <= curBounds.top) {
        passedAbove.push({ el, key, top: r.top, left: r.left });
      } else if (nearBottom || (r.top <= curBounds.bottom - 18 && r.bottom >= curBounds.top)) {
        toReveal.push({ el, key, top: r.top, left: r.left });
      }
    });
    if (passedAbove.length) revealBatch(passedAbove, { immediate: true });
    if (toReveal.length) revealBatch(toReveal);
  };

  const scheduleFallbackSweep = () => {
    if (disposed || sweepRaf || !pendingMap.size) return;
    sweepRaf = requestAnimationFrame(runFallbackSweep);
  };

  const scrollTarget = obsRoot || (typeof window !== 'undefined' ? window : null);

  const teardownListeners = () => {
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
    if (motionQuery && motionListener) {
      try {
        motionQuery.removeEventListener('change', motionListener);
      } catch {
        // Ignore older browsers
      }
      motionQuery = null;
      motionListener = null;
    }
    if (sweepRaf) {
      cancelAnimationFrame(sweepRaf);
      sweepRaf = 0;
    }
  };

  const cleanup = () => {
    disposed = true;
    if (initRaf1) {
      cancelAnimationFrame(initRaf1);
      initRaf1 = 0;
    }
    if (initRaf2) {
      cancelAnimationFrame(initRaf2);
      initRaf2 = 0;
    }
    teardownListeners();
    cleanupTimers.forEach((id) => clearTimeout(id));
    cleanupTimers.clear();
    // Ensure detached or remaining nodes are never left stuck hidden if reused
    pendingMap.forEach((_key, el) => clearRevealClasses(el));
    pendingMap.clear();
  };

  // Trigger initial visible cards smoothly on the next paint frame (double-rAF commits .sr-pending without reflow)
  if (initialVisible.length) {
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
    initRaf1 = raf(() => {
      initRaf1 = 0;
      if (disposed) return;
      initRaf2 = raf(() => {
        initRaf2 = 0;
        if (disposed) return;
        revealBatch(initialVisible);
      });
    });
  }

  // Observe below-the-fold cards with IntersectionObserver + lightweight scroll fallback
  if (belowFold.length) {
    try {
      observer = new IntersectionObserver(
        (entries) => {
          if (disposed) return;
          const entering = [];
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            const key = pendingMap.get(el);
            if (!key) continue;
            const r = entry.boundingClientRect;
            entering.push({ el, key, top: r.top, left: r.left });
          }
          if (entering.length) {
            revealBatch(entering);
          }
        },
        {
          root: obsRoot,
          rootMargin,
          threshold
        }
      );

      for (let i = 0; i < belowFold.length; i++) {
        observer.observe(belowFold[i].el);
      }

      if (scrollTarget && typeof scrollTarget.addEventListener === 'function') {
        scrollTarget.addEventListener('scroll', scheduleFallbackSweep, { passive: true });
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('resize', scheduleFallbackSweep, { passive: true });
      }
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        try {
          motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
          motionListener = (evt) => {
            if (evt.matches) revealAllPendingImmediate();
          };
          if (typeof motionQuery.addEventListener === 'function') {
            motionQuery.addEventListener('change', motionListener);
          }
        } catch {
          // Optional enhancement
        }
      }
      // Fail-safe sweep after layout settles (fonts/images) so mid-page refreshes or short viewports never trap cards
      const settleTimer = setTimeout(() => {
        cleanupTimers.delete(settleTimer);
        if (!disposed && pendingMap.size) runFallbackSweep();
      }, 420);
      cleanupTimers.add(settleTimer);
    } catch {
      // Fail open: never leave cards invisible if observer initialization throws
      revealAllPendingImmediate();
    }
  }

  activeControllers.set(controllerId, cleanup);
  return cleanup;
}
