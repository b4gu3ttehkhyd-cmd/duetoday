/**
 * Themed Scroll Reveal Engine for DueToday Web/PWA
 *
 * Matches the existing app entrance language in styles.css:
 * - Easing: var(--ease-spring) / var(--ease-out-soft) / var(--ease-elegant)
 * - Outer cards animate smoothly on viewport entry (transform + opacity only)
 * - Inner card content (title, rows, chips/badges) choreographs in behind the card
 * - Numeric metrics smoothly count up on reveal (tabular-nums, zero layout shift)
 *
 * Guarantees:
 * - Progressive enhancement: elements are visible by default in CSS; `.sr-pending` is
 *   only added when IntersectionObserver is supported and prefers-reduced-motion is off.
 * - Animate once per key per scope: never replays on tiny scroll reversal or in-place re-renders.
 * - Compositor-only (transform + opacity), zero layout thrash, auto-releases will-change.
 * - Fail-open safety: any observer error, missed edge intersection, or watchdog timeout reveals cleanly.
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

/**
 * Parses a clean metric readout suitable for a brief viewport count-up animation
 * (e.g. "94%", "94.5%", "A • 94.2%", "6", "12m", "3/5") while skipping clocks,
 * times ("10:30 AM"), dates, or long prose.
 */
export function parseAnimatableNumber(rawText) {
  const text = String(rawText ?? '').trim();
  if (!text || text.length > 24) return null;
  if (/\d:\d/.test(text)) return null; // Skip wall-clock / countdown timestamps like 25:00 or 10:30 AM
  if (/(am|pm|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text)) return null;

  const match = text.match(/^(.*?)(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return null;

  const prefix = match[1];
  const numStr = match[2];
  const suffix = match[3];
  const target = Number(numStr);
  if (!Number.isFinite(target) || target <= 0 || target > 100000) return null;
  // Skip years like 2025/2026 or course code numbers like CS 201
  if (target >= 1900 && target <= 2100 && !suffix.includes('%')) return null;
  if (/^[A-Za-z]{2,5}\s*$/.test(prefix) && !suffix.includes('%')) return null;

  const dotIdx = numStr.indexOf('.');
  const decimals = dotIdx >= 0 ? numStr.length - dotIdx - 1 : 0;
  return {
    original: text,
    prefix,
    suffix,
    target,
    decimals
  };
}

const INNER_TARGET_SELECTOR = [
  'h1',
  'h2',
  'h3',
  '.item-title',
  '.hero-title',
  '.eyebrow',
  '.pulse-metric',
  '.hero-metric',
  '.grade-value',
  '.focus-stat-card',
  '.item-meta',
  '.badge',
  '.chip',
  '.ann-row-snippet',
  '[data-sr-inner-item]'
].join(',');

const COUNT_TARGET_SELECTOR = [
  '[data-sr-count]',
  '.pulse-metric-value',
  '.grade-value',
  '.focus-stat-value'
].join(',');

function collectInnerRevealTargets(cardEl) {
  if (!cardEl || typeof cardEl.querySelectorAll !== 'function') return [];
  // Skip small headers or single-line rows that don't benefit from nested choreography
  if (cardEl.classList.contains('section-header')) return [];

  const candidates = cardEl.querySelectorAll(INNER_TARGET_SELECTOR);
  if (!candidates || !candidates.length) return [];

  const picked = [];
  const MAX_INNER = 6;
  for (let i = 0; i < candidates.length && picked.length < MAX_INNER; i++) {
    const child = candidates[i];
    if (!child || child === cardEl || !child.classList) continue;
    // Never nest-animate inside another `.scroll-reveal` card
    const closestCard = typeof child.closest === 'function' ? child.closest('.scroll-reveal') : null;
    if (closestCard && closestCard !== cardEl) continue;
    // Skip if an already-picked ancestor covers this node
    let covered = false;
    for (let j = 0; j < picked.length; j++) {
      if (typeof picked[j].contains === 'function' && picked[j].contains(child)) {
        covered = true;
        break;
      }
    }
    if (covered) continue;
    picked.push(child);
  }
  return picked;
}

function collectCountUpTargets(cardEl) {
  if (!cardEl || typeof cardEl.querySelectorAll !== 'function') return [];
  const raw = cardEl.querySelectorAll(COUNT_TARGET_SELECTOR);
  if (!raw || !raw.length) return [];

  const results = [];
  for (let i = 0; i < raw.length && results.length < 4; i++) {
    const node = raw[i];
    if (!node || node.classList?.contains('focus-clock') || node.classList?.contains('odometer')) continue;
    const closestCard = typeof node.closest === 'function' ? node.closest('.scroll-reveal') : null;
    if (closestCard && closestCard !== cardEl) continue;
    if (node.childElementCount && node.childElementCount > 0) continue;
    const parsed = parseAnimatableNumber(node.textContent);
    if (!parsed) continue;
    results.push({ node, parsed });
  }
  return results;
}

function primeInnerTargets(cardEl, innerMap) {
  const targets = collectInnerRevealTargets(cardEl);
  if (!targets.length) return;
  for (let i = 0; i < targets.length; i++) {
    const node = targets[i];
    node.setAttribute('data-sr-inner', '1');
    node.style.setProperty('--sr-inner-i', String(i));
    node.classList.remove('sr-inner-animating');
    node.classList.add('sr-inner-pending');
  }
  innerMap.set(cardEl, targets);
}

function clearInnerTargets(cardEl, innerMap) {
  const tracked = innerMap ? innerMap.get(cardEl) : null;
  const targets =
    tracked ||
    (cardEl && typeof cardEl.querySelectorAll === 'function'
      ? Array.from(cardEl.querySelectorAll('[data-sr-inner="1"]'))
      : []);
  for (let i = 0; i < targets.length; i++) {
    const node = targets[i];
    if (!node || !node.classList) continue;
    node.classList.remove('sr-inner-pending', 'sr-inner-animating');
    node.style?.removeProperty('--sr-inner-i');
    node.removeAttribute?.('data-sr-inner');
  }
  if (innerMap) innerMap.delete(cardEl);
}

function animateCountUpTargets(cardEl, activeCountRafs, { baseDelayMs = 40 } = {}) {
  if (typeof requestAnimationFrame !== 'function') return;
  const targets = collectCountUpTargets(cardEl);
  if (!targets.length) return;

  const durationMs = 420;
  for (let i = 0; i < targets.length; i++) {
    const { node, parsed } = targets[i];
    if (!node || node.dataset?.srCounted === '1') continue;
    node.dataset.srCounted = '1';
    node.classList?.add('dt-sr-num');

    const startVal = parsed.target >= 10 ? parsed.target * 0.18 : 0;
    const startedAt = performance.now() + baseDelayMs + i * 35;

    const formatVal = (v) => {
      const rounded = parsed.decimals > 0 ? v.toFixed(parsed.decimals) : String(Math.round(v));
      return `${parsed.prefix}${rounded}${parsed.suffix}`;
    };

    // Keep exact width stable with tabular-nums; show starting value until ramp finishes
    node.textContent = formatVal(startVal);

    let rafId = 0;
    const step = (now) => {
      activeCountRafs.delete(rafId);
      if (node.isConnected === false) {
        node.textContent = parsed.original;
        return;
      }
      if (now < startedAt) {
        rafId = requestAnimationFrame(step);
        activeCountRafs.add(rafId);
        return;
      }
      const t = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (parsed.target - startVal) * eased;
      if (t < 1) {
        node.textContent = formatVal(current);
        rafId = requestAnimationFrame(step);
        activeCountRafs.add(rafId);
      } else {
        node.textContent = parsed.original;
      }
    };

    rafId = requestAnimationFrame(step);
    activeCountRafs.add(rafId);
  }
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

function clearRevealClasses(el, innerMap = null) {
  if (!el || !el.classList) return;
  el.classList.remove('sr-pending', 'sr-animating');
  el.style?.removeProperty('--stagger-i');
  clearInnerTargets(el, innerMap);
}

/**
 * Observe all `.scroll-reveal` elements inside `rootContainer` and reveal them once
 * as they enter the viewport (cards + choreographed inner content + metric count-ups).
 */
export function observeScrollReveals(
  rootContainer,
  {
    scope = 'default',
    controllerId = scope,
    scrollRoot = null,
    onReveal = null,
    rootMargin = '0px 0px -18px 0px',
    threshold = 0.01,
    maxStaggerIndex = 5,
    staggerStepMs = 30,
    animDurationMs = 300,
    initialFallbackMs = 140,
    maxWaitMs = 1800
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

  const forceRevealAllNodes = () => {
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      clearRevealClasses(el);
      const key = el.dataset?.srKey;
      if (key) scopeSet.add(key);
    }
  };

  // Fail open when reduced motion is enabled or IntersectionObserver is unsupported
  if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') {
    forceRevealAllNodes();
    return () => {};
  }

  let obsRoot = null;
  let bounds = null;
  const alreadyRevealed = [];
  const aboveViewport = [];
  const initialVisible = [];
  const belowFold = [];

  try {
    obsRoot = resolveObserverRoot(scrollRoot);
    bounds = getViewportBounds(obsRoot);

    // Pass 1 (READ ONLY): measure all unrevealed elements in a single batch (zero layout thrash)
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const key = el.dataset?.srKey || `idx:${i}`;
      if (scopeSet.has(key)) {
        alreadyRevealed.push(el);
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
      } else if (rect.top < bounds.bottom + 16 && rect.bottom > bounds.top) {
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
  } catch {
    forceRevealAllNodes();
    return () => {};
  }

  if (!initialVisible.length && !belowFold.length) {
    return () => {};
  }

  const pendingMap = new Map(); // Element -> key
  const innerMap = new Map(); // Element -> inner target Elements[]
  const cleanupTimers = new Set();
  const fallbackTimers = new Set();
  const activeCountRafs = new Set();
  let disposed = false;
  let observer = null;
  let initRaf1 = 0;
  let initRaf2 = 0;
  let sweepRaf = 0;
  let motionQuery = null;
  let motionListener = null;
  let visibilityListener = null;

  const scheduleFallbackTimer = (fn, ms) => {
    const id = setTimeout(() => {
      fallbackTimers.delete(id);
      fn();
    }, ms);
    if (id && typeof id.unref === 'function') id.unref();
    fallbackTimers.add(id);
    return id;
  };

  try {
    const prime = (entry) => {
      entry.el.classList.remove('sr-animating');
      entry.el.classList.add('sr-pending');
      primeInnerTargets(entry.el, innerMap);
      pendingMap.set(entry.el, entry.key);
    };

    for (let i = 0; i < initialVisible.length; i++) prime(initialVisible[i]);
    for (let i = 0; i < belowFold.length; i++) prime(belowFold[i]);
  } catch {
    forceRevealAllNodes();
    return () => {};
  }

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
      clearInnerTargets(el, innerMap);
    };
    const onEnd = (e) => {
      if (e.target !== el) return;
      if (e.propertyName === 'opacity' || e.propertyName === 'transform') {
        // Keep inner cleanup until full inner stagger finishes via timerId
        el.classList.remove('sr-animating');
        el.style.removeProperty('--stagger-i');
      }
    };
    el.addEventListener('transitionend', onEnd);
    timerId = setTimeout(finish, delayMs);
    if (timerId && typeof timerId.unref === 'function') timerId.unref();
    cleanupTimers.add(timerId);
  };

  const scrollTarget = obsRoot || (typeof window !== 'undefined' ? window : null);

  let teardownListeners = () => {};

  const revealBatch = (items, { immediate = false } = {}) => {
    if (disposed || !items.length) return;
    const forceImmediate = immediate || prefersReducedMotion();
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

      if (forceImmediate) {
        clearRevealClasses(el, innerMap);
        continue;
      }

      const staggerIdx = Math.min(i, maxStaggerIndex);
      if (staggerIdx > maxIdxUsed) maxIdxUsed = staggerIdx;
      el.style.setProperty('--stagger-i', String(staggerIdx));
      el.classList.add('sr-animating');
      el.classList.remove('sr-pending');

      const innerTargets = innerMap.get(el);
      if (innerTargets && innerTargets.length) {
        for (let k = 0; k < innerTargets.length; k++) {
          const inner = innerTargets[k];
          inner.classList.add('sr-inner-animating');
          inner.classList.remove('sr-inner-pending');
        }
      }

      animateCountUpTargets(el, activeCountRafs, {
        baseDelayMs: 36 + staggerIdx * staggerStepMs
      });

      const innerTailMs = innerTargets ? Math.min(6, innerTargets.length) * 34 + 260 : 160;
      scheduleCleanup(el, animDurationMs + staggerIdx * staggerStepMs + innerTailMs);
    }

    if (!forceImmediate && typeof onReveal === 'function') {
      const wakeMs = animDurationMs + maxIdxUsed * staggerStepMs + 220;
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
    if (disposed) return;
    if (pendingMap.size) {
      const all = [];
      pendingMap.forEach((key, el) => {
        all.push({ el, key, top: 0, left: 0 });
      });
      revealBatch(all, { immediate: true });
    }
    // Belt-and-suspenders sweep in case any node retained a pending class
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.classList?.contains('sr-pending') || el.querySelector?.('.sr-inner-pending')) {
        clearRevealClasses(el, innerMap);
      }
    }
    teardownListeners();
  };

  let cachedScrollHeight = 0;
  let cachedBounds = bounds;
  let boundsDirty = false;

  const refreshScrollMetricsCache = () => {
    boundsDirty = false;
    cachedBounds = getViewportBounds(obsRoot);
    if (obsRoot) {
      cachedScrollHeight = obsRoot.scrollHeight || 0;
    } else if (typeof document !== 'undefined') {
      const docEl = document.documentElement;
      cachedScrollHeight = Math.max(docEl?.scrollHeight || 0, document.body?.scrollHeight || 0);
    }
  };
  refreshScrollMetricsCache();

  const markBoundsDirty = () => {
    boundsDirty = true;
    scheduleFallbackSweep();
  };

  const isNearDocumentBottom = () => {
    if (obsRoot) {
      const scrollH = cachedScrollHeight || obsRoot.scrollHeight || 0;
      return scrollH > 0 && obsRoot.scrollTop + obsRoot.clientHeight >= scrollH - 48;
    }
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    const scrollH = cachedScrollHeight || 0;
    const viewBottom = (window.scrollY || window.pageYOffset || 0) + (window.innerHeight || 0);
    return scrollH > 0 && viewBottom >= scrollH - 48;
  };

  const runFallbackSweep = () => {
    sweepRaf = 0;
    if (disposed || !pendingMap.size) return;
    if (boundsDirty || !cachedBounds) {
      refreshScrollMetricsCache();
    }
    const curBounds = cachedBounds;
    const nearBottom = isNearDocumentBottom();
    const toReveal = [];
    const passedAbove = [];
    pendingMap.forEach((key, el) => {
      if (el.isConnected === false) {
        pendingMap.delete(el);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        passedAbove.push({ el, key, top: r.top, left: r.left });
        return;
      }
      if (r.bottom <= curBounds.top) {
        passedAbove.push({ el, key, top: r.top, left: r.left });
      } else if (nearBottom || (r.top <= curBounds.bottom + 12 && r.bottom >= curBounds.top - 12)) {
        toReveal.push({ el, key, top: r.top, left: r.left });
      }
    });
    if (passedAbove.length) revealBatch(passedAbove, { immediate: true });
    if (toReveal.length) revealBatch(toReveal);
  };

  const scheduleFallbackSweep = () => {
    if (disposed || sweepRaf || !pendingMap.size) return;
    if (typeof requestAnimationFrame === 'function') {
      sweepRaf = requestAnimationFrame(runFallbackSweep);
    } else {
      runFallbackSweep();
    }
  };

  teardownListeners = () => {
    fallbackTimers.forEach((id) => clearTimeout(id));
    fallbackTimers.clear();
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
      window.removeEventListener('resize', markBoundsDirty);
    }
    if (visibilityListener && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', visibilityListener);
      visibilityListener = null;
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
    if (sweepRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(sweepRaf);
      sweepRaf = 0;
    }
  };

  const cleanup = () => {
    disposed = true;
    if (initRaf1 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(initRaf1);
      initRaf1 = 0;
    }
    if (initRaf2 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(initRaf2);
      initRaf2 = 0;
    }
    if (typeof cancelAnimationFrame === 'function') {
      activeCountRafs.forEach((id) => cancelAnimationFrame(id));
    }
    activeCountRafs.clear();
    teardownListeners();
    cleanupTimers.forEach((id) => clearTimeout(id));
    cleanupTimers.clear();
    // Ensure detached or remaining nodes are never left stuck hidden if reused
    pendingMap.forEach((_key, el) => clearRevealClasses(el, innerMap));
    pendingMap.clear();
    innerMap.forEach((_targets, el) => clearInnerTargets(el, innerMap));
    innerMap.clear();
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

    // Fallback if rAF is paused (e.g. background tab or View Transition frame skip)
    scheduleFallbackTimer(() => {
      if (disposed) return;
      revealBatch(initialVisible);
    }, Math.max(40, initialFallbackMs));

    // Hard guarantee: initial-viewport elements can NEVER stay pending past 650ms
    scheduleFallbackTimer(() => {
      if (disposed) return;
      const stillPending = initialVisible.filter((entry) => pendingMap.has(entry.el));
      if (stillPending.length) {
        revealBatch(stillPending, { immediate: true });
      }
    }, 650);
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
        window.addEventListener('resize', markBoundsDirty, { passive: true });
      }
    } catch {
      // Fail open: never leave cards invisible if observer initialization throws
      revealAllPendingImmediate();
      activeControllers.set(controllerId, cleanup);
      return cleanup;
    }
  }

  // Shared listeners & fail-safe timers whenever any reveal is pending
  if (pendingMap.size > 0) {
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      visibilityListener = () => {
        if (disposed || document.visibilityState !== 'visible') return;
        if (initialVisible.length) revealBatch(initialVisible);
        runFallbackSweep();
      };
      document.addEventListener('visibilitychange', visibilityListener, { passive: true });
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
    // Fail-safe sweeps after layout settles (fonts/images/View Transitions)
    scheduleFallbackTimer(() => {
      if (!disposed && pendingMap.size) runFallbackSweep();
    }, 380);
    scheduleFallbackTimer(() => {
      if (!disposed && pendingMap.size) runFallbackSweep();
    }, 950);
    // Hard guaranteed fallback: if any element has not revealed within maxWaitMs, force-show everything
    if (Number.isFinite(maxWaitMs) && maxWaitMs > 0) {
      scheduleFallbackTimer(() => {
        if (!disposed) revealAllPendingImmediate();
      }, maxWaitMs);
    }
  }

  activeControllers.set(controllerId, cleanup);
  return cleanup;
}
