/**
 * Mobile Landing Chapter Deck Controller
 *
 * Turns the DueToday landing page on phone viewports (<= 719px) into an
 * app-like, direction-aware 5-chapter story deck with touch swipes, pill dots,
 * and Prev/Next navigation—while keeping desktop (>= 720px) untouched.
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
 * Returns 'next' (swiped left), 'prev' (swiped right), or null.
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

function clearPendingScrollRevealIn(node) {
  if (!node) return;
  if (node.classList?.contains('sr-pending')) {
    node.classList.remove('sr-pending');
  }
  if (typeof node.querySelectorAll === 'function') {
    const pending = node.querySelectorAll('.sr-pending');
    for (let i = 0; i < pending.length; i += 1) {
      pending[i].classList.remove('sr-pending');
    }
  }
}

function shouldIgnoreSwipeTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], .segmented, .chip-scroll, .lg-dock, [data-no-chapter-swipe]'
    )
  );
}

/**
 * Attach the mobile chapter deck controller to the landing page DOM.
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

  const prevBtn = elFn(
    'button',
    {
      type: 'button',
      className: 'mobile-chapter-arrow mobile-chapter-prev',
      'aria-label': 'Previous section',
      onClick: () => goPrev()
    },
    iconFn('back', 15)
  );

  const labelEl = elFn('span', { className: 'mobile-chapter-title' }, MOBILE_LANDING_CHAPTERS[activeIndex].label);
  const counterEl = elFn('span', { className: 'mobile-chapter-counter' }, `${activeIndex + 1} / ${MOBILE_LANDING_CHAPTERS.length}`);

  const dotButtons = MOBILE_LANDING_CHAPTERS.map((chapter, idx) =>
    elFn(
      'button',
      {
        type: 'button',
        className: `mobile-chapter-dot${idx === activeIndex ? ' is-active' : ''}`,
        'aria-label': `Go to ${chapter.label} (${idx + 1} of ${MOBILE_LANDING_CHAPTERS.length})`,
        'aria-current': idx === activeIndex ? 'step' : 'false',
        onClick: () => goToChapter(idx)
      },
      elFn('span', { className: 'mobile-chapter-dot-pill', 'aria-hidden': 'true' })
    )
  );

  const nextLabelEl = elFn('span', { className: 'mobile-chapter-next-label' }, 'Next');
  const nextBtn = elFn(
    'button',
    {
      type: 'button',
      className: 'mobile-chapter-arrow mobile-chapter-next',
      'aria-label': 'Next section',
      onClick: () => goNext()
    },
    nextLabelEl,
    iconFn('arrowRight', 15)
  );

  const barEl = elFn(
    'nav',
    {
      className: 'mobile-chapter-bar',
      'aria-label': 'Landing page sections'
    },
    prevBtn,
    elFn(
      'div',
      { className: 'mobile-chapter-center' },
      elFn('div', { className: 'mobile-chapter-meta' }, labelEl, counterEl),
      elFn('div', { className: 'mobile-chapter-dots', role: 'tablist', 'aria-label': 'Section progress' }, ...dotButtons)
    ),
    nextBtn
  );

  barEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  });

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

  function updateControls() {
    const ch = MOBILE_LANDING_CHAPTERS[activeIndex] || MOBILE_LANDING_CHAPTERS[0];
    labelEl.textContent = ch.label;
    counterEl.textContent = `${activeIndex + 1} / ${MOBILE_LANDING_CHAPTERS.length}`;
    prevBtn.disabled = activeIndex <= 0;
    const isLast = activeIndex >= MOBILE_LANDING_CHAPTERS.length - 1;
    nextBtn.disabled = isLast;
    nextLabelEl.textContent = isLast ? 'Done' : 'Next';

    for (let i = 0; i < dotButtons.length; i += 1) {
      const active = i === activeIndex;
      dotButtons[i].classList.toggle('is-active', active);
      dotButtons[i].setAttribute('aria-current', active ? 'step' : 'false');
    }
  }

  function applyVisibility({ animateDirection = null } = {}) {
    if (destroyed || !shellEl || !mainEl) return;
    const enabled = mobileActive && !subpageActive;
    shellEl.classList.toggle('is-mobile-deck', enabled);
    barEl.hidden = !enabled;

    clearAnimationClasses();

    const chapterNodes = mainEl.querySelectorAll('[data-mobile-chapter]');
    const activeId = MOBILE_LANDING_CHAPTERS[activeIndex].id;
    const shouldAnimate = enabled && animateDirection && !isReducedMotionPreferred();
    const animClass = animateDirection === 'prev' ? 'mobile-chapter-enter-prev' : 'mobile-chapter-enter-next';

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
      }, 480);
    }

    updateControls();
  }

  function goToChapter(targetIndex, { forceDirection = null, scrollReset = true } = {}) {
    const nextIdx = clampChapterIndex(targetIndex);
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

  function goNext() {
    if (activeIndex >= MOBILE_LANDING_CHAPTERS.length - 1) return false;
    return goToChapter(activeIndex + 1, { forceDirection: 'next' });
  }

  function goPrev() {
    if (activeIndex <= 0) return false;
    return goToChapter(activeIndex - 1, { forceDirection: 'prev' });
  }

  function goToChapterByTarget(target) {
    const idx = resolveMobileChapterIndex(target);
    if (idx < 0) return false;
    return goToChapter(idx);
  }

  // Touch swipe detection with horizontal-intent guard
  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;

  const onTouchStart = (e) => {
    if (!mobileActive || subpageActive) return;
    if (!e.touches || e.touches.length !== 1) {
      touchTracking = false;
      return;
    }
    if (shouldIgnoreSwipeTarget(e.target)) {
      touchTracking = false;
      return;
    }
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchTracking = true;
  };

  const onTouchEnd = (e) => {
    if (!touchTracking || !mobileActive || subpageActive) {
      touchTracking = false;
      return;
    }
    touchTracking = false;
    const touch = e.changedTouches && e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    const swipeDir = evaluateSwipeGesture(dx, dy);
    if (swipeDir === 'next') {
      goNext();
    } else if (swipeDir === 'prev') {
      goPrev();
    }
  };

  const onTouchCancel = () => {
    touchTracking = false;
  };

  if (mainEl) {
    mainEl.addEventListener('touchstart', onTouchStart, { passive: true });
    mainEl.addEventListener('touchend', onTouchEnd, { passive: true });
    mainEl.addEventListener('touchcancel', onTouchCancel, { passive: true });
  }

  // Responsive breakpoint listener so desktop <-> phone switching stays seamless
  let mql = null;
  const onViewportChange = () => {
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
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', onViewportChange, { passive: true });
  }

  applyVisibility({ animateDirection: null });

  return {
    barEl,
    isActive: () => mobileActive && !subpageActive,
    getActiveIndex: () => activeIndex,
    goToChapter,
    goToChapterByTarget,
    goNext,
    goPrev,
    sync({ isSubpage: nextSubpage = subpageActive, resetToOverview = false } = {}) {
      subpageActive = Boolean(nextSubpage);
      if (resetToOverview) {
        activeIndex = 0;
      }
      mobileActive = isPhoneViewport();
      applyVisibility({ animateDirection: null });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearAnimationClasses();
      if (mainEl) {
        mainEl.removeEventListener('touchstart', onTouchStart);
        mainEl.removeEventListener('touchend', onTouchEnd);
        mainEl.removeEventListener('touchcancel', onTouchCancel);
      }
      if (mql) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', onViewportChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(onViewportChange);
        }
      } else if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onViewportChange);
      }
    }
  };
}
