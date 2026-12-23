/**
 * Unified Scroll-Driven Landing Chapter Deck Controller
 *
 * Powers the 5-chapter DueToday landing experience on both phone (<= 719px)
 * and desktop (>= 720px) when viewing Home, disabling automatically on
 * dedicated subpages. Primary navigation is 100% scroll-driven (vertical
 * edge-scroll via mouse wheel / trackpad and vertical edge-swipe on touch)
 * with subtle inline scroll cues, minimal floating progress pills, keyboard
 * navigation, and automatic detached-DOM self-teardown.
 */

export const MOBILE_DECK_BREAKPOINT_PX = 719;

export const MOBILE_LANDING_CHAPTERS = Object.freeze([
  Object.freeze({
    id: 'overview',
    label: 'Overview',
    targets: Object.freeze(['top', 'overview', 'hero'])
  }),
  Object.freeze({
    id: 'features',
    label: 'Features',
    targets: Object.freeze(['features', 'showcase'])
  }),
  Object.freeze({
    id: 'setup',
    label: 'Setup',
    targets: Object.freeze(['setup', 'how-it-works', 'canvas-setup'])
  }),
  Object.freeze({
    id: 'get-app',
    label: 'Get App',
    targets: Object.freeze(['get-app', 'platforms', 'updates'])
  }),
  Object.freeze({
    id: 'faq',
    label: 'FAQ',
    targets: Object.freeze(['faq', 'footer', 'support'])
  })
]);

export const DEFAULT_SWIPE_MIN_DX = 52;
export const DEFAULT_SWIPE_DIRECTION_RATIO = 1.5;

export const DEFAULT_CHAPTER_COOLDOWN_MS = 650;
export const DEFAULT_WHEEL_EDGE_THRESHOLD_PX = 90;
export const DEFAULT_WHEEL_EDGE_TOLERANCE_PX = 8;
export const DEFAULT_TOUCH_MIN_DY = 32;
export const DEFAULT_TOUCH_DIRECTION_RATIO = 1.25;
export const DEFAULT_TOUCH_EDGE_TOLERANCE_PX = 6;

const DEFAULT_TOUCH_COOLDOWN_MS = 600;
const DEFAULT_WHEEL_TAIL_PAUSE_MS = 130;
const DEFAULT_WHEEL_MAX_TAIL_MS = 2800;
const LINE_DELTA_PX = 32;
const PAGE_DELTA_PX = 320;
const CHAPTER_ANIM_CLEANUP_MS = 640;

export function clampChapterIndex(index, count = MOBILE_LANDING_CHAPTERS.length) {
  const max = Math.max(0, Number(count) - 1);
  const parsed = Math.floor(Number(index));
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(max, parsed));
}

export function resolveMobileChapterIndex(target) {
  if (typeof target === 'number' && Number.isFinite(target)) {
    return clampChapterIndex(target);
  }
  const normalized = String(target || '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase();
  if (!normalized) return -1;

  for (let i = 0; i < MOBILE_LANDING_CHAPTERS.length; i += 1) {
    const ch = MOBILE_LANDING_CHAPTERS[i];
    if (ch.id === normalized || ch.targets.includes(normalized)) {
      return i;
    }
  }
  return -1;
}

/**
 * Determine whether a touch drag (dx, dy) is an intentional horizontal chapter swipe.
 * Kept exported for backward compatibility. Returns 'next', 'prev', or null.
 */
export function evaluateSwipeGesture(
  dx,
  dy,
  {
    minDx = DEFAULT_SWIPE_MIN_DX,
    directionRatio = DEFAULT_SWIPE_DIRECTION_RATIO
  } = {}
) {
  const absX = Math.abs(Number(dx) || 0);
  const absY = Math.abs(Number(dy) || 0);
  if (absX < minDx) return null;
  if (absX < absY * directionRatio) return null;
  return dx < 0 ? 'next' : 'prev';
}

function scaleWheelAxisDelta(raw, deltaMode) {
  const val = Number(raw) || 0;
  if (!Number.isFinite(val) || val === 0) return 0;
  if (deltaMode === 1) return val * LINE_DELTA_PX;
  if (deltaMode === 2) return val * PAGE_DELTA_PX;
  return val;
}

/**
 * Pure evaluator for wheel / trackpad chapter edge-scroll transitions.
 *
 * - Allows free vertical scrolling inside tall chapters until the boundary is reached.
 * - Accumulates deliberate edge scroll (`|edgeAccum| >= thresholdPx`) to step to the
 *   next/previous chapter with a 650ms cooldown.
 * - Tracks an optional `tailLatch` so macOS/Windows Precision trackpad inertia tails
 *   lasting 1.5–2.5s after a flick are absorbed cleanly without double-skipping or
 *   scrolling the newly entered chapter before the user intends to scroll.
 */
export function evaluateWheelChapterStep({
  deltaY = 0,
  deltaX = 0,
  deltaMode = 0,
  scrollY = 0,
  maxScrollY = 0,
  now = 0,
  lastFlipAt = -Infinity,
  edgeAccum = 0,
  lastWheelAt = null,
  tailLatch = null,
  edgeTolerancePx = DEFAULT_WHEEL_EDGE_TOLERANCE_PX,
  thresholdPx = DEFAULT_WHEEL_EDGE_THRESHOLD_PX,
  cooldownMs = DEFAULT_CHAPTER_COOLDOWN_MS,
  idleResetMs = 320,
  tailPauseMs = DEFAULT_WHEEL_TAIL_PAUSE_MS,
  canGoNext = true,
  canGoPrev = true
} = {}) {
  const dy = scaleWheelAxisDelta(deltaY, deltaMode);
  const dx = scaleWheelAxisDelta(deltaX, deltaMode);
  const absY = Math.abs(dy);
  const absX = Math.abs(dx);

  const elapsedSinceFlip = now - lastFlipAt;
  const inCooldown =
    Number.isFinite(elapsedSinceFlip) &&
    elapsedSinceFlip >= 0 &&
    elapsedSinceFlip < cooldownMs;

  if (absY === 0) {
    return {
      action: null,
      edgeAccum: Number(edgeAccum) || 0,
      inCooldown,
      absorbedTail: false,
      tailLatch: tailLatch || null
    };
  }

  if (absX > absY * 1.15) {
    return {
      action: null,
      edgeAccum: 0,
      inCooldown,
      absorbedTail: false,
      tailLatch: tailLatch || null
    };
  }

  const dir = dy > 0 ? 1 : -1;
  let activeTailLatch = tailLatch && typeof tailLatch === 'object' ? tailLatch : null;

  if (activeTailLatch) {
    const sameDir = dir === activeTailLatch.dir;
    const gap = now - (Number(activeTailLatch.lastAt) || 0);
    const pauseBroken = !Number.isFinite(gap) || gap < 0 || gap >= tailPauseMs;
    const maxTailExceeded =
      !inCooldown &&
      Number.isFinite(elapsedSinceFlip) &&
      elapsedSinceFlip >= DEFAULT_WHEEL_MAX_TAIL_MS;
    const refAbs = Math.max(0.5, Number(activeTailLatch.refAbs) || 1);
    const accelBroken =
      !inCooldown && (absY > refAbs * 1.85 + 10 || absY >= thresholdPx);

    if (sameDir && !pauseBroken && !maxTailExceeded && !accelBroken) {
      const nextRefAbs =
        inCooldown && elapsedSinceFlip < 120
          ? Math.max(refAbs, absY)
          : absY < refAbs
            ? Math.max(absY, refAbs * 0.85)
            : refAbs;
      return {
        action: null,
        edgeAccum: 0,
        inCooldown,
        absorbedTail: true,
        tailLatch: {
          dir: activeTailLatch.dir,
          lastAt: now,
          refAbs: nextRefAbs
        }
      };
    }

    activeTailLatch = null;
  }

  const safeMax = Math.max(0, Number(maxScrollY) || 0);
  const safeScroll = Math.max(0, Number(scrollY) || 0);
  const atBottom = safeMax <= edgeTolerancePx || safeScroll >= safeMax - edgeTolerancePx;
  const atTop = safeMax <= edgeTolerancePx || safeScroll <= edgeTolerancePx;
  const atEdge = dir > 0 ? atBottom : atTop;

  if (inCooldown) {
    return {
      action: null,
      edgeAccum: 0,
      inCooldown: true,
      absorbedTail: true,
      tailLatch: activeTailLatch
    };
  }

  if (!atEdge) {
    return {
      action: null,
      edgeAccum: 0,
      inCooldown: false,
      absorbedTail: false,
      tailLatch: null
    };
  }

  if ((dir > 0 && !canGoNext) || (dir < 0 && !canGoPrev)) {
    return {
      action: null,
      edgeAccum: 0,
      inCooldown: false,
      absorbedTail: false,
      tailLatch: null
    };
  }

  const prevAccum = Number(edgeAccum) || 0;
  const idleGap =
    lastWheelAt !== null && Number.isFinite(now - lastWheelAt)
      ? now - lastWheelAt
      : 0;
  const reversed = (prevAccum > 0 && dir < 0) || (prevAccum < 0 && dir > 0);
  const baseAccum = idleGap > idleResetMs || idleGap < 0 || reversed ? 0 : prevAccum;
  const nextAccum = baseAccum + dy;

  if (Math.abs(nextAccum) >= thresholdPx) {
    return {
      action: dir > 0 ? 'next' : 'prev',
      edgeAccum: 0,
      inCooldown: true,
      absorbedTail: false,
      tailLatch: {
        dir,
        lastAt: now,
        refAbs: Math.max(absY, 1)
      }
    };
  }

  return {
    action: null,
    edgeAccum: nextAccum,
    inCooldown: false,
    absorbedTail: false,
    tailLatch: null
  };
}

/**
 * Pure evaluator for touch vertical edge-scroll chapter transitions.
 *
 * Inside tall chapters, normal vertical scrolling runs untouched until both
 * touch start and touch end rest at the chapter boundary (within 6px), or on
 * single-screen chapters (`maxScrollY <= edgeTolerancePx`). Enforces a 600ms
 * cooldown so a single swipe/inertia never double-skips.
 */
export function evaluateTouchChapterStep({
  dx = 0,
  dy = 0,
  startScrollY = 0,
  endScrollY = startScrollY,
  maxScrollY = 0,
  now = 0,
  lastFlipAt = -Infinity,
  minDy = DEFAULT_TOUCH_MIN_DY,
  directionRatio = DEFAULT_TOUCH_DIRECTION_RATIO,
  edgeTolerancePx = DEFAULT_TOUCH_EDGE_TOLERANCE_PX,
  cooldownMs = DEFAULT_TOUCH_COOLDOWN_MS,
  canGoNext = true,
  canGoPrev = true
} = {}) {
  const elapsed = now - lastFlipAt;
  if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < cooldownMs) {
    return null;
  }

  const numDx = Number(dx) || 0;
  const numDy = Number(dy) || 0;
  const absX = Math.abs(numDx);
  const absY = Math.abs(numDy);

  if (absY < minDy) return null;
  if (absY < absX * directionRatio) return null;

  const safeMax = Math.max(0, Number(maxScrollY) || 0);
  const safeStart = Math.max(0, Number(startScrollY) || 0);
  const safeEnd = Math.max(0, Number(endScrollY) || 0);
  const isShortChapter = safeMax <= edgeTolerancePx;

  // Swiping up (dy < 0) pulls downward past the bottom edge -> next chapter
  if (numDy <= -minDy) {
    if (!canGoNext) return null;
    if (
      isShortChapter ||
      (safeStart >= safeMax - edgeTolerancePx && safeEnd >= safeMax - edgeTolerancePx)
    ) {
      return 'next';
    }
    return null;
  }

  // Swiping down (dy > 0) pulls upward past the top edge -> previous chapter
  if (numDy >= minDy) {
    if (!canGoPrev) return null;
    if (
      isShortChapter ||
      (safeStart <= edgeTolerancePx && safeEnd <= edgeTolerancePx)
    ) {
      return 'prev';
    }
    return null;
  }

  return null;
}

function isReducedMotionPreferred() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function isPhoneViewport() {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia(`(max-width: ${MOBILE_DECK_BREAKPOINT_PX}px)`).matches;
    } catch {
      // Fall through to innerWidth check
    }
  }
  return Number(window.innerWidth || 1024) <= MOBILE_DECK_BREAKPOINT_PX;
}

function getScrollMetrics() {
  if (typeof window === 'undefined') {
    return { scrollY: 0, maxScrollY: 0 };
  }
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const body = typeof document !== 'undefined' ? document.body : null;
  const rawY =
    typeof window.scrollY === 'number'
      ? window.scrollY
      : typeof window.pageYOffset === 'number'
        ? window.pageYOffset
        : Number(docEl?.scrollTop || body?.scrollTop || 0);
  const scrollY = Math.max(0, Number.isFinite(rawY) ? rawY : 0);
  const viewportH = Number(window.innerHeight || docEl?.clientHeight || 0);
  const scrollH = Math.max(
    Number(docEl?.scrollHeight || 0),
    Number(body?.scrollHeight || 0)
  );
  const maxScrollY = Math.max(0, scrollH - viewportH);
  return { scrollY, maxScrollY };
}

function clearPendingScrollRevealIn(node) {
  if (!node) return;
  node.classList?.remove('sr-pending', 'sr-animating', 'stagger-item');
  if (typeof node.querySelectorAll === 'function') {
    const pending = node.querySelectorAll('.sr-pending, .sr-animating, .stagger-item');
    for (let i = 0; i < pending.length; i += 1) {
      pending[i].classList?.remove('sr-pending', 'sr-animating', 'stagger-item');
    }
  }
}

function isEditableTarget(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function') {
    if (
      target.closest(
        'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="slider"]'
      )
    ) {
      return true;
    }
  }
  const tag = String(target.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function shouldIgnoreSwipeTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="slider"], .segmented, .admin-seg-tabs, .chip-scroll, .theme-preset-strip, .lg-dock, [data-no-chapter-swipe]'
    )
  );
}

function shouldIgnoreWheelTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="slider"], .segmented, .admin-seg-tabs, .chip-scroll, .theme-preset-strip, .lg-dock, [data-no-chapter-wheel]'
    )
  );
}

function canInnerContainerScroll(target, deltaY, stopEl) {
  if (
    !target ||
    !deltaY ||
    typeof window === 'undefined' ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return false;
  }
  const docBody = typeof document !== 'undefined' ? document.body : null;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  let cur = target;
  while (cur && cur !== stopEl && cur !== docBody && cur !== docEl) {
    if (cur.nodeType === 1) {
      const style = window.getComputedStyle(cur);
      const overflowY = style?.overflowY || '';
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 2
      ) {
        if (deltaY > 0 && cur.scrollTop + cur.clientHeight < cur.scrollHeight - 2) {
          return true;
        }
        if (deltaY < 0 && cur.scrollTop > 2) {
          return true;
        }
      }
    }
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Attach the unified scroll-driven chapter deck controller to the landing page DOM.
 */
export function attachMobileLandingDeck({
  shellEl,
  mainEl,
  topbarEl = null,
  elFn,
  iconFn,
  initialChapter = 0,
  isSubpage = false,
  onScrollTop = null
} = {}) {
  let activeIndex = clampChapterIndex(initialChapter);
  let subpageActive = Boolean(isSubpage);
  let mobileActive = isPhoneViewport();
  let animCleanupTimer = null;
  let destroyed = false;

  // Scroll & touch transition state
  let wheelEdgeAccum = 0;
  let wheelLastAt = null;
  let wheelTailLatch = null;
  let lastWheelFlipAt = -Infinity;
  let lastTouchFlipAt = -Infinity;

  const labelEl = elFn(
    'span',
    { className: 'mobile-chapter-title' },
    MOBILE_LANDING_CHAPTERS[activeIndex].label
  );
  const counterEl = elFn(
    'span',
    { className: 'mobile-chapter-counter' },
    `${activeIndex + 1} / ${MOBILE_LANDING_CHAPTERS.length}`
  );

  const dotButtons = MOBILE_LANDING_CHAPTERS.map((chapter, idx) =>
    elFn(
      'button',
      {
        type: 'button',
        role: 'tab',
        className: `mobile-chapter-dot${idx === activeIndex ? ' is-active' : ''}`,
        dataset: { chapterId: chapter.id },
        'aria-label': `Go to ${chapter.label} (${idx + 1} of ${MOBILE_LANDING_CHAPTERS.length})`,
        'aria-selected': idx === activeIndex ? 'true' : 'false',
        'aria-current': idx === activeIndex ? 'step' : 'false',
        onClick: () => goToChapter(idx)
      },
      elFn('span', { className: 'mobile-chapter-dot-pill', 'aria-hidden': 'true' }),
      elFn('span', { className: 'chapter-pill-label' }, chapter.label)
    )
  );

  const dockHintEl = elFn(
    'span',
    { className: 'chapter-dock-hint', 'aria-hidden': 'true' },
    'Scroll · ↑↓'
  );

  const barEl = elFn(
    'nav',
    {
      className: 'mobile-chapter-bar',
      'aria-label': 'Landing page sections'
    },
    elFn('div', { className: 'mobile-chapter-meta' }, labelEl, counterEl),
    elFn(
      'div',
      {
        className: 'mobile-chapter-dots',
        role: 'tablist',
        'aria-label': 'Section progress'
      },
      ...dotButtons
    ),
    dockHintEl
  );

  const initialNextChapter = MOBILE_LANDING_CHAPTERS[activeIndex + 1] || null;
  const scrollCueLabelEl = elFn(
    'span',
    { className: 'chapter-scroll-cue-label' },
    initialNextChapter ? `Scroll for ${initialNextChapter.label}` : ''
  );
  const scrollCueIconEl = elFn(
    'span',
    { className: 'chapter-scroll-cue-icon', 'aria-hidden': 'true' },
    typeof iconFn === 'function' ? iconFn('chevronDown', 15) : null
  );
  const scrollCueEl = elFn(
    'button',
    {
      type: 'button',
      className: 'chapter-scroll-cue',
      'aria-label': initialNextChapter
        ? `Scroll or press to continue to ${initialNextChapter.label}`
        : 'Continue to next section',
      onClick: () => goNext()
    },
    scrollCueLabelEl,
    scrollCueIconEl
  );

  function isActive() {
    return !subpageActive && !destroyed && !(shellEl && shellEl.isConnected === false);
  }

  function checkLifecycle() {
    if (destroyed || (shellEl && shellEl.isConnected === false)) {
      destroy();
      return false;
    }
    return true;
  }

  function isNavigationBlocked() {
    if (typeof document !== 'undefined') {
      if (document.documentElement?.classList?.contains('swarm-scroll-locked')) {
        return true;
      }
      if (
        typeof document.querySelector === 'function' &&
        document.querySelector(
          '.modal-backdrop:not(.closing), [aria-modal="true"]:not([hidden]), [role="dialog"]:not([hidden]), .swarm-intro-overlay'
        )
      ) {
        return true;
      }
    }
    if (
      shellEl &&
      typeof shellEl.querySelector === 'function' &&
      shellEl.querySelector('.landing-nav-item.is-dropdown-open, .landing-nav-links.is-open')
    ) {
      return true;
    }
    return false;
  }

  function clearAnimationClasses() {
    if (animCleanupTimer !== null) {
      clearTimeout(animCleanupTimer);
      animCleanupTimer = null;
    }
    if (!mainEl || typeof mainEl.querySelectorAll !== 'function') return;
    const nodes = mainEl.querySelectorAll('.mobile-chapter-enter-next, .mobile-chapter-enter-prev');
    for (let i = 0; i < nodes.length; i += 1) {
      nodes[i].classList.remove('mobile-chapter-enter-next', 'mobile-chapter-enter-prev');
    }
  }

  function ensureScrollCueAttached() {
    if (!mainEl || !scrollCueEl) return;
    const alreadyAttached =
      scrollCueEl.parentNode === mainEl ||
      (Array.isArray(mainEl.children) && mainEl.children.includes(scrollCueEl));
    if (!alreadyAttached && typeof mainEl.appendChild === 'function') {
      mainEl.appendChild(scrollCueEl);
    }
  }

  function updateControls() {
    const enabled = !subpageActive && !destroyed;
    const ch = MOBILE_LANDING_CHAPTERS[activeIndex] || MOBILE_LANDING_CHAPTERS[0];
    labelEl.textContent = ch.label;
    counterEl.textContent = `${activeIndex + 1} / ${MOBILE_LANDING_CHAPTERS.length}`;

    for (let i = 0; i < dotButtons.length; i += 1) {
      const active = i === activeIndex;
      dotButtons[i].classList.toggle('is-active', active);
      dotButtons[i].setAttribute('aria-selected', active ? 'true' : 'false');
      dotButtons[i].setAttribute('aria-current', active ? 'step' : 'false');
    }

    const nextChapter = MOBILE_LANDING_CHAPTERS[activeIndex + 1] || null;
    if (nextChapter) {
      scrollCueLabelEl.textContent = `Scroll for ${nextChapter.label}`;
      scrollCueEl.setAttribute(
        'aria-label',
        `Scroll or press to continue to ${nextChapter.label}`
      );
    }
    scrollCueEl.hidden = !enabled || !nextChapter;
  }

  function applyVisibility({ animateDirection = null } = {}) {
    if (destroyed || !shellEl || !mainEl) return;
    const enabled = !subpageActive;
    const activeId = MOBILE_LANDING_CHAPTERS[activeIndex].id;

    shellEl.classList.toggle('is-landing-deck', enabled);
    shellEl.classList.toggle('is-mobile-deck', enabled && mobileActive);
    if (shellEl.dataset) {
      if (enabled) {
        shellEl.dataset.activeChapter = activeId;
      } else {
        delete shellEl.dataset.activeChapter;
      }
    }
    barEl.hidden = !enabled;

    if (enabled) {
      ensureScrollCueAttached();
    }

    clearAnimationClasses();

    const chapterNodes = mainEl.querySelectorAll('[data-mobile-chapter]');
    const shouldAnimate = enabled && animateDirection && !isReducedMotionPreferred();
    const animClass =
      animateDirection === 'prev' ? 'mobile-chapter-enter-prev' : 'mobile-chapter-enter-next';

    for (let i = 0; i < chapterNodes.length; i += 1) {
      const node = chapterNodes[i];
      const matches = node.dataset.mobileChapter === activeId;
      if (!enabled) {
        node.removeAttribute('data-mobile-chapter-active');
        continue;
      }
      node.setAttribute('data-mobile-chapter-active', matches ? 'true' : 'false');
      if (matches) {
        clearPendingScrollRevealIn(node);
        if (shouldAnimate) {
          void node.offsetWidth;
          node.classList.add(animClass);
        }
      }
    }

    if (shouldAnimate) {
      animCleanupTimer = setTimeout(() => {
        clearAnimationClasses();
      }, CHAPTER_ANIM_CLEANUP_MS);
    }

    updateControls();
  }

  function goToChapter(
    targetIndex,
    { forceDirection = null, scrollReset = true, fromWheel = false } = {}
  ) {
    if (!checkLifecycle()) return false;
    const nextIdx = clampChapterIndex(targetIndex);
    wheelEdgeAccum = 0;
    wheelLastAt = null;
    if (!fromWheel) {
      wheelTailLatch = null;
    }

    if (nextIdx === activeIndex && !forceDirection) {
      if (scrollReset && typeof onScrollTop === 'function') {
        onScrollTop();
      }
      return false;
    }
    const direction = forceDirection || (nextIdx > activeIndex ? 'next' : 'prev');
    activeIndex = nextIdx;
    applyVisibility({ animateDirection: direction });
    if (topbarEl) {
      topbarEl.classList.remove('is-scroll-hidden');
    }
    if (scrollReset && typeof onScrollTop === 'function') {
      onScrollTop();
    }
    return true;
  }

  function goNext(opts = {}) {
    if (activeIndex >= MOBILE_LANDING_CHAPTERS.length - 1) return false;
    return goToChapter(activeIndex + 1, { ...opts, forceDirection: 'next' });
  }

  function goPrev(opts = {}) {
    if (activeIndex <= 0) return false;
    return goToChapter(activeIndex - 1, { ...opts, forceDirection: 'prev' });
  }

  function goToChapterByTarget(target) {
    const idx = resolveMobileChapterIndex(target);
    if (idx < 0) return false;
    return goToChapter(idx);
  }

  // Vertical edge-scroll touch detection (works on phones & touch tablets)
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartScrollY = 0;
  let touchTracking = false;

  const onTouchStart = (e) => {
    if (!checkLifecycle()) return;
    if (!isActive() || isNavigationBlocked()) {
      touchTracking = false;
      return;
    }
    if (!e.touches || e.touches.length !== 1) {
      touchTracking = false;
      return;
    }
    if (shouldIgnoreSwipeTarget(e.target)) {
      touchTracking = false;
      return;
    }
    const now = Date.now();
    if (now - lastTouchFlipAt < DEFAULT_TOUCH_COOLDOWN_MS) {
      touchTracking = false;
      return;
    }
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchStartScrollY = getScrollMetrics().scrollY;
    touchTracking = true;
  };

  const onTouchEnd = (e) => {
    if (!checkLifecycle()) return;
    if (!touchTracking || !isActive() || isNavigationBlocked()) {
      touchTracking = false;
      return;
    }
    touchTracking = false;
    const touch = e.changedTouches && e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    const { scrollY: endScrollY, maxScrollY } = getScrollMetrics();
    const now = Date.now();
    const step = evaluateTouchChapterStep({
      dx,
      dy,
      startScrollY: touchStartScrollY,
      endScrollY,
      maxScrollY,
      now,
      lastFlipAt: lastTouchFlipAt,
      canGoNext: activeIndex < MOBILE_LANDING_CHAPTERS.length - 1,
      canGoPrev: activeIndex > 0
    });
    if (step === 'next') {
      lastTouchFlipAt = now;
      lastWheelFlipAt = now;
      goNext();
    } else if (step === 'prev') {
      lastTouchFlipAt = now;
      lastWheelFlipAt = now;
      goPrev();
    }
  };

  const onTouchCancel = () => {
    touchTracking = false;
  };

  // Global smart edge-scroll wheel listener (desktop trackpad & mouse wheel)
  const onWheel = (e) => {
    if (!checkLifecycle()) return;
    if (!isActive()) return;
    if (!e || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isNavigationBlocked()) return;
    if (isEditableTarget(e.target) || shouldIgnoreWheelTarget(e.target)) return;
    if (canInnerContainerScroll(e.target, Number(e.deltaY) || 0, shellEl)) {
      wheelEdgeAccum = 0;
      wheelLastAt = null;
      return;
    }

    const now = Date.now();
    const { scrollY, maxScrollY } = getScrollMetrics();
    const step = evaluateWheelChapterStep({
      deltaY: e.deltaY,
      deltaX: e.deltaX,
      deltaMode: e.deltaMode,
      scrollY,
      maxScrollY,
      now,
      lastFlipAt: lastWheelFlipAt,
      edgeAccum: wheelEdgeAccum,
      lastWheelAt: wheelLastAt,
      tailLatch: wheelTailLatch,
      canGoNext: activeIndex < MOBILE_LANDING_CHAPTERS.length - 1,
      canGoPrev: activeIndex > 0
    });

    wheelEdgeAccum = step.edgeAccum;
    wheelTailLatch = step.tailLatch;
    wheelLastAt = now;

    if (step.action === 'next') {
      e.preventDefault?.();
      lastWheelFlipAt = now;
      lastTouchFlipAt = now;
      goNext({ fromWheel: true });
      return;
    }
    if (step.action === 'prev') {
      e.preventDefault?.();
      lastWheelFlipAt = now;
      lastTouchFlipAt = now;
      goPrev({ fromWheel: true });
      return;
    }
    if (step.absorbedTail) {
      e.preventDefault?.();
    }
  };

  // Single unified global keyboard handler (no duplicate barEl handler)
  const onKeyDown = (e) => {
    if (!checkLifecycle()) return;
    if (!isActive()) return;
    if (!e || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isNavigationBlocked()) return;

    const target =
      e.target || (typeof document !== 'undefined' ? document.activeElement : null);
    if (isEditableTarget(target)) return;

    const inBar = Boolean(
      barEl &&
        (target === barEl ||
          (typeof barEl.contains === 'function' && target && barEl.contains(target)))
    );
    const inSegmented =
      !inBar &&
      Boolean(
        target &&
          typeof target.closest === 'function' &&
          target.closest('.segmented, .admin-seg-tabs')
      );

    if (e.key === 'ArrowRight') {
      if (inSegmented) return;
      if (inBar || activeIndex < MOBILE_LANDING_CHAPTERS.length - 1) {
        e.preventDefault?.();
        goNext();
      }
      return;
    }

    if (e.key === 'ArrowLeft') {
      if (inSegmented) return;
      if (inBar || activeIndex > 0) {
        e.preventDefault?.();
        goPrev();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      if (inBar) {
        e.preventDefault?.();
        goNext();
        return;
      }
      const { scrollY, maxScrollY } = getScrollMetrics();
      const atBottom =
        maxScrollY <= DEFAULT_WHEEL_EDGE_TOLERANCE_PX ||
        scrollY >= maxScrollY - DEFAULT_WHEEL_EDGE_TOLERANCE_PX;
      if (atBottom && activeIndex < MOBILE_LANDING_CHAPTERS.length - 1) {
        e.preventDefault?.();
        goNext();
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      if (inBar) {
        e.preventDefault?.();
        goPrev();
        return;
      }
      const { scrollY, maxScrollY } = getScrollMetrics();
      const atTop =
        maxScrollY <= DEFAULT_WHEEL_EDGE_TOLERANCE_PX ||
        scrollY <= DEFAULT_WHEEL_EDGE_TOLERANCE_PX;
      if (atTop && activeIndex > 0) {
        e.preventDefault?.();
        goPrev();
      }
    }
  };

  if (mainEl && typeof mainEl.addEventListener === 'function') {
    mainEl.addEventListener('touchstart', onTouchStart, { passive: true });
    mainEl.addEventListener('touchend', onTouchEnd, { passive: true });
    mainEl.addEventListener('touchcancel', onTouchCancel, { passive: true });
  }

  const hasWindowListeners =
    typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindowListeners) {
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
  }

  // Responsive breakpoint listener keeps .is-mobile-deck synced across resizes
  let mql = null;
  let boundResizeListener = false;
  const onViewportChange = () => {
    if (!checkLifecycle()) return;
    const nextMobile = isPhoneViewport();
    if (nextMobile === mobileActive) return;
    mobileActive = nextMobile;
    applyVisibility({ animateDirection: null });
  };

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mql = window.matchMedia(`(max-width: ${MOBILE_DECK_BREAKPOINT_PX}px)`);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onViewportChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onViewportChange);
    }
  } else if (hasWindowListeners) {
    window.addEventListener('resize', onViewportChange, { passive: true });
    boundResizeListener = true;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearAnimationClasses();
    wheelEdgeAccum = 0;
    wheelLastAt = null;
    wheelTailLatch = null;

    if (mainEl && typeof mainEl.removeEventListener === 'function') {
      mainEl.removeEventListener('touchstart', onTouchStart);
      mainEl.removeEventListener('touchend', onTouchEnd);
      mainEl.removeEventListener('touchcancel', onTouchCancel);
    }

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      if (boundResizeListener) {
        window.removeEventListener('resize', onViewportChange);
      }
    }

    if (mql) {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', onViewportChange);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(onViewportChange);
      }
    }

    if (scrollCueEl) {
      if (typeof scrollCueEl.remove === 'function') {
        scrollCueEl.remove();
      } else if (mainEl && Array.isArray(mainEl.children)) {
        const idx = mainEl.children.indexOf(scrollCueEl);
        if (idx >= 0) mainEl.children.splice(idx, 1);
      }
    }
  }

  applyVisibility({ animateDirection: null });

  return {
    barEl,
    scrollCueEl,
    isActive,
    getActiveIndex: () => activeIndex,
    goToChapter,
    goToChapterByTarget,
    goNext,
    goPrev,
    sync({ isSubpage: nextSubpage = subpageActive, resetToOverview = false } = {}) {
      if (!checkLifecycle()) return;
      subpageActive = Boolean(nextSubpage);
      if (resetToOverview) {
        activeIndex = 0;
      }
      wheelEdgeAccum = 0;
      wheelLastAt = null;
      wheelTailLatch = null;
      mobileActive = isPhoneViewport();
      applyVisibility({ animateDirection: null });
    },
    destroy
  };
}
