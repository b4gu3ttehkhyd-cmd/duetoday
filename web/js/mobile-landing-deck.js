/**
 * Continuous Scroll-Progress Morph Engine for the DueToday Landing Page
 *
 * Wraps the 5 existing landing sections (Overview, Features, Setup, Get App, FAQ)
 * inside a tall continuous scroll track with a sticky viewport stage.
 *
 * Zero-stuck / zero-hitch architecture:
 * - Direct 1:1 native scroll mapping (coalesced to one rAF per scroll frame) so
 *   trackpad, mouse wheel, touch, keyboard, and scrollbar drag stay physically
 *   locked to the morph with zero lag, pause, or catch-up jump.
 * - Zero dead zones: `shortHoldSpan = 0` and linear/continuous motion curves so
 *   every single pixel from morph start to morph end produces visible movement.
 * - Transform-only movement on full-screen scene containers (no giant-scene
 *   opacity compositing groups); crossfades only the smaller visual/copy layers
 *   with zero overlapping ghost text and whole-section scale >= 0.965.
 * - Pre-promotes only the active and adjacent scene before a transition boundary
 *   so frame 1 never hitches; all other scenes stay visibility:hidden,
 *   pointer-events:none, and unpromoted.
 * - Bypasses WebGL liquid-glass tracking & expensive backdrop-filter blur on
 *   landing scenes while scrolling/morphing via a single stage class (avoiding
 *   per-boundary MutationObserver rescans), restoring full glass cleanly on settle.
 * - Zero layout reads/writes in the scroll loop; measurements cached on setup/resize.
 * - Falls back to a clean non-animated stacked layout under prefers-reduced-motion.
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

export const DEFAULT_MORPH_VIEWPORT_RATIO = 0.95;
export const DEFAULT_MORPH_MIN_SPAN_PX = 560;
export const DEFAULT_MORPH_MAX_SPAN_PX = 860;
export const PRE_PROMOTE_MARGIN_PX = 280;
export const MIN_SECTION_SCALE = 0.965;
const BUSY_SETTLE_DELAY_MS = 140;

const VISUAL_LAYER_SELECTOR = [
  '.hero-preview-window',
  '.feature-grid',
  '.showcase-band',
  '.workflow-grid',
  '.canvas-steps-grid',
  '.platform-grid',
  '.proof-grid',
  '.faq-list',
  '.closing-cta-card',
  '.site-footer'
].join(', ');

const COPY_LAYER_SELECTOR = [
  '.info-callout',
  '.hero-copy',
  '.hero-trust-strip',
  '.section-intro'
].join(', ');

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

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

export function linearRange(t, edge0, edge1) {
  if (edge1 <= edge0) return t >= edge1 ? 1 : 0;
  return clamp((t - edge0) / (edge1 - edge0), 0, 1);
}

/**
 * Direct scroll-locked progress step (no laggy trailing damping that can
 * create a visible pause or catch-up jump behind native OS scroll).
 */
export function stepLerpProgress(current, target) {
  const tgt = clamp(target, 0, 1);
  return { value: tgt, settled: true };
}

/**
 * Compute cached scroll-track timeline segments from measured viewport and
 * section content heights. Zero dead-zone hold spans so scrolling begins
 * moving content immediately from the first pixel.
 */
export function buildScrollMorphLayout({
  viewportHeight = 800,
  topOffset = 76,
  bottomReserve = 96,
  sectionHeights = [],
  morphSpanPx = null
} = {}) {
  const safeViewportH = Math.max(360, Number(viewportHeight) || 800);
  const safeTop = Math.max(0, Number(topOffset) || 0);
  const safeBottom = Math.max(0, Number(bottomReserve) || 0);
  const usableHeight = Math.max(240, safeViewportH - safeTop - safeBottom);
  const count = Math.max(1, sectionHeights.length || MOBILE_LANDING_CHAPTERS.length);
  const morphSpan = Math.round(
    morphSpanPx !== null && Number.isFinite(Number(morphSpanPx))
      ? Math.max(240, Number(morphSpanPx))
      : clamp(
          safeViewportH * DEFAULT_MORPH_VIEWPORT_RATIO,
          DEFAULT_MORPH_MIN_SPAN_PX,
          DEFAULT_MORPH_MAX_SPAN_PX
        )
  );

  const segments = [];
  let cursorY = 0;

  for (let i = 0; i < count; i += 1) {
    const rawH = Math.max(0, Number(sectionHeights[i]) || usableHeight);
    const panSpan = Math.max(0, Math.ceil(rawH - usableHeight));
    const panStartY = cursorY;
    const panEndY = panStartY + panSpan;
    const hasNext = i < count - 1;
    const morphStartY = panEndY;
    const morphEndY = hasNext ? morphStartY + morphSpan : panEndY;

    segments.push({
      index: i,
      id: MOBILE_LANDING_CHAPTERS[i]?.id || `section-${i}`,
      contentHeight: rawH,
      panSpan,
      scrollSpan: panSpan,
      panStartY,
      panEndY,
      morphStartY,
      morphEndY,
      morphSpan: hasNext ? morphSpan : 0
    });

    cursorY = morphEndY;
  }

  const maxScroll = Math.max(1, segments[segments.length - 1].panEndY);
  const trackHeight = Math.ceil(maxScroll + safeViewportH);

  return {
    viewportHeight: safeViewportH,
    topOffset: safeTop,
    bottomReserve: safeBottom,
    usableHeight,
    morphSpan,
    maxScroll,
    trackHeight,
    segments
  };
}

/**
 * Pure evaluator mapping normalized scroll progress `progress ∈ [0, 1]`
 * to transform-only scene motion and smaller visual/copy layer crossfades.
 *
 * Zero-dead-zone choreography across `rawT ∈ [0, 1]`:
 * - From `rawT = 0.00` onward: outgoing scene glides upward continuously,
 *   outgoing visual lifts/scales/fades immediately over [0.00, 0.56], and
 *   outgoing copy clears cleanly over [0.00, 0.36].
 * - Over [0.28, 1.00]: incoming visual glides/scales/fades smoothly in from
 *   the matching anchor position and settles continuously through `rawT = 1.00`.
 * - Over [0.46, 1.00]: incoming copy enters cleanly after outgoing copy is
 *   completely gone (zero overlapping ghost text).
 * - Whole-section scale stays >= 0.965; only active and at most one adjacent
 *   scene are ever visible or promoted.
 */
export function evaluateScrollMorphState(progress, layout) {
  const safeProgress = clamp(progress, 0, 1);
  const segments = layout?.segments || [];
  const count = segments.length;
  if (count === 0) {
    return {
      progress: safeProgress,
      virtualScrollY: 0,
      activeIndex: 0,
      morphPair: null,
      scenes: []
    };
  }

  const maxScroll = Math.max(1, Number(layout.maxScroll) || 1);
  const virtualScrollY = safeProgress * maxScroll;

  const scenes = segments.map((seg) => ({
    index: seg.index,
    id: seg.id,
    visible: false,
    promoted: false,
    transitioning: false,
    interactive: false,
    zIndex: 0,
    sceneY: 0,
    sceneScale: 1,
    panY: 0,
    visualOpacity: 0,
    visualY: 0,
    visualScale: 1,
    copyOpacity: 0,
    copyY: 0
  }));

  let activeIndex = 0;
  let morphPair = null;

  for (let i = 0; i < count; i += 1) {
    const seg = segments[i];
    const isLast = i === count - 1;

    // Case 1: Inside chapter i's pan / resting range
    const inPanRange =
      (i === 0 && virtualScrollY <= seg.panEndY) ||
      (virtualScrollY >= seg.panStartY && (virtualScrollY <= seg.panEndY || isLast));

    if (inPanRange && !(virtualScrollY === seg.panEndY && !isLast && seg.panSpan === 0 && virtualScrollY > 0)) {
      const panY =
        seg.panSpan > 0
          ? clamp((virtualScrollY - seg.panStartY) / seg.panSpan, 0, 1) * seg.panSpan
          : 0;

      const s = scenes[i];
      s.visible = true;
      s.promoted = true;
      s.transitioning = false;
      s.interactive = true;
      s.zIndex = 2;
      s.sceneY = 0;
      s.sceneScale = 1;
      s.panY = panY;
      s.visualOpacity = 1;
      s.visualY = 0;
      s.visualScale = 1;
      s.copyOpacity = 1;
      s.copyY = 0;

      // Pre-promote ONLY the single closest adjacent scene within PRE_PROMOTE_MARGIN_PX
      const distToNext = !isLast ? seg.panEndY - virtualScrollY : Infinity;
      const distToPrev = i > 0 ? virtualScrollY - seg.panStartY : Infinity;
      if (distToNext <= PRE_PROMOTE_MARGIN_PX && distToNext <= distToPrev && i + 1 < count) {
        scenes[i + 1].promoted = true;
      } else if (distToPrev <= PRE_PROMOTE_MARGIN_PX && i - 1 >= 0) {
        scenes[i - 1].promoted = true;
      }

      activeIndex = i;
      break;
    }

    // Case 2: Continuous morph band between adjacent chapters i and i + 1
    if (!isLast && virtualScrollY > seg.morphStartY && virtualScrollY < seg.morphEndY) {
      const rawT = clamp((virtualScrollY - seg.morphStartY) / Math.max(1, seg.morphSpan), 0, 1);

      // Outgoing chapter i — immediate continuous motion from rawT = 0.00
      const outVisMove = linearRange(rawT, 0.0, 0.58);
      const outVisOpacity = 1 - linearRange(rawT, 0.0, 0.56);
      const outCopyExit = linearRange(rawT, 0.0, 0.36);

      const outS = scenes[i];
      outS.visible = rawT < 0.58;
      outS.promoted = true;
      outS.transitioning = outS.visible;
      outS.interactive = rawT < 0.5;
      outS.zIndex = rawT < 0.5 ? 2 : 1;
      outS.sceneY = -rawT * 64;
      outS.sceneScale = 1 - rawT * (1 - MIN_SECTION_SCALE);
      outS.panY = seg.panSpan;
      outS.visualOpacity = outVisOpacity;
      outS.visualY = -outVisMove * 48;
      outS.visualScale = 1 - outVisMove * 0.13;
      outS.copyOpacity = 1 - outCopyExit;
      outS.copyY = -outCopyExit * 32;

      // Incoming chapter i + 1 — smooth visual handoff and continuous settle through rawT = 1.00
      const inSceneMove = linearRange(rawT, 0.24, 1.0);
      const inVisMove = linearRange(rawT, 0.28, 1.0);
      const inVisOpacity = linearRange(rawT, 0.28, 0.72);
      const inCopyEnter = linearRange(rawT, 0.46, 1.0);

      const inS = scenes[i + 1];
      inS.visible = rawT > 0.28;
      inS.promoted = true;
      inS.transitioning = inS.visible;
      inS.interactive = rawT >= 0.5;
      inS.zIndex = rawT >= 0.5 ? 2 : 1;
      inS.sceneY = (1 - inSceneMove) * 64;
      inS.sceneScale = MIN_SECTION_SCALE + inSceneMove * (1 - MIN_SECTION_SCALE);
      inS.panY = 0;
      inS.visualOpacity = inVisOpacity;
      inS.visualY = (1 - inVisMove) * 48;
      inS.visualScale = 0.87 + inVisMove * 0.13;
      inS.copyOpacity = inCopyEnter;
      inS.copyY = (1 - inCopyEnter) * 32;

      activeIndex = rawT >= 0.5 ? i + 1 : i;
      morphPair = { from: i, to: i + 1, progress: rawT };
      break;
    }
  }

  return {
    progress: safeProgress,
    virtualScrollY,
    activeIndex,
    morphPair,
    scenes
  };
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

function getWindowScrollY() {
  if (typeof window === 'undefined') return 0;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const body = typeof document !== 'undefined' ? document.body : null;
  const raw =
    typeof window.scrollY === 'number'
      ? window.scrollY
      : typeof window.pageYOffset === 'number'
        ? window.pageYOffset
        : Number(docEl?.scrollTop || body?.scrollTop || 0);
  return Math.max(0, Number.isFinite(raw) ? raw : 0);
}

function getViewportHeight() {
  if (typeof window === 'undefined') return 800;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  return Math.max(360, Number(window.innerHeight || docEl?.clientHeight || 800));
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

function collectTopLevelMatches(root, selector) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const all = Array.from(root.querySelectorAll(selector));
  if (all.length <= 1) return all;
  return all.filter((el) => {
    for (let i = 0; i < all.length; i += 1) {
      const other = all[i];
      if (other !== el && typeof other.contains === 'function' && other.contains(el)) {
        return false;
      }
    }
    return true;
  });
}

function setStyleIfChanged(el, prop, value) {
  if (!el || !el.style) return;
  if (el.style[prop] !== value) {
    el.style[prop] = value;
  }
}

function clearMorphInlineStyles(el) {
  if (!el || !el.style) return;
  el.style.transform = '';
  el.style.opacity = '';
  el.style.visibility = '';
  el.style.pointerEvents = '';
  el.style.zIndex = '';
  el.style.willChange = '';
}

/**
 * Attach the continuous scroll-progress morph controller to the landing page DOM.
 */
export function attachMobileLandingDeck({
  shellEl,
  mainEl,
  topbarEl = null,
  elFn,
  initialChapter = 0,
  isSubpage = false,
  onScrollTop = null
} = {}) {
  let activeIndex = clampChapterIndex(initialChapter);
  let subpageActive = Boolean(isSubpage);
  let mobileActive = isPhoneViewport();
  let reducedMotion = isReducedMotionPreferred();
  let hasBeenConnected = Boolean(shellEl && shellEl.isConnected === true);
  let destroyed = false;

  // Scroll-morph DOM & cached layout state
  let trackEl = null;
  let stageEl = null;
  let sceneEntries = [];
  let cachedLayout = null;
  let targetProgress = 0;
  let currentProgress = 0;
  let rafId = 0;
  let measureRafId = 0;
  let busySettleTimer = null;
  let stageBusy = false;
  let inMorphPair = false;
  let lastRenderedActiveIndex = -1;

  // Minimal floating progress indicator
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
        'aria-label': `Scroll to ${chapter.label} (${idx + 1} of ${MOBILE_LANDING_CHAPTERS.length})`,
        'aria-selected': idx === activeIndex ? 'true' : 'false',
        'aria-current': idx === activeIndex ? 'step' : 'false',
        onClick: () => goToChapter(idx)
      },
      elFn('span', { className: 'mobile-chapter-dot-pill', 'aria-hidden': 'true' }),
      elFn('span', { className: 'chapter-pill-label' }, chapter.label)
    )
  );

  const progressFillEl = elFn('span', {
    className: 'morph-progress-fill',
    'aria-hidden': 'true'
  });
  const progressRailEl = elFn(
    'span',
    { className: 'morph-progress-rail', 'aria-hidden': 'true' },
    progressFillEl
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
    progressRailEl
  );

  function isDetached() {
    if (shellEl && shellEl.isConnected === true) {
      hasBeenConnected = true;
    }
    return hasBeenConnected && Boolean(shellEl && shellEl.isConnected === false);
  }

  function isMorphEnabled() {
    return !subpageActive && !reducedMotion && !destroyed && !isDetached();
  }

  function isActive() {
    return isMorphEnabled();
  }

  function checkLifecycle() {
    if (destroyed || isDetached()) {
      destroy();
      return false;
    }
    return true;
  }

  function stopRaf() {
    if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function stopMeasureRaf() {
    if (
      measureRafId &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(measureRafId);
    }
    measureRafId = 0;
  }

  function clearBusyTimer() {
    if (busySettleTimer !== null) {
      clearTimeout(busySettleTimer);
      busySettleTimer = null;
    }
  }

  // Sync inactive-scene sr-pending classes ONLY when settled (never per chapter boundary mid-scroll)
  function syncSettledSceneWebglClasses() {
    for (let i = 0; i < sceneEntries.length; i += 1) {
      const entry = sceneEntries[i];
      const shouldSkipWebgl = entry.wasVisible !== true;
      if (entry.webglPending !== shouldSkipWebgl) {
        entry.webglPending = shouldSkipWebgl;
        entry.sceneEl.classList?.toggle('sr-pending', shouldSkipWebgl);
      }
    }
  }

  // Pause WebGL glass tracking & backdrop-filter once at scroll/morph start; restore cleanly when settled
  function setStageBusy(busy) {
    if (!stageEl || stageBusy === busy) return;
    stageBusy = busy;
    stageEl.classList?.toggle('is-morph-busy', busy);
    stageEl.classList?.toggle('sr-pending', busy);
    if (!busy) {
      syncSettledSceneWebglClasses();
    }
  }

  function scheduleBusyRelease() {
    clearBusyTimer();
    if (inMorphPair) return;
    busySettleTimer = setTimeout(() => {
      busySettleTimer = null;
      if (!destroyed && !inMorphPair) {
        setStageBusy(false);
      }
    }, BUSY_SETTLE_DELAY_MS);
  }

  function updateIndicator(nextIndex, progressValue) {
    const clampedIdx = clampChapterIndex(nextIndex);
    activeIndex = clampedIdx;

    if (clampedIdx !== lastRenderedActiveIndex) {
      lastRenderedActiveIndex = clampedIdx;
      const ch = MOBILE_LANDING_CHAPTERS[clampedIdx] || MOBILE_LANDING_CHAPTERS[0];
      labelEl.textContent = ch.label;
      counterEl.textContent = `${clampedIdx + 1} / ${MOBILE_LANDING_CHAPTERS.length}`;
      if (shellEl && shellEl.dataset && isMorphEnabled()) {
        shellEl.dataset.activeChapter = ch.id;
      }
      for (let i = 0; i < dotButtons.length; i += 1) {
        const active = i === clampedIdx;
        dotButtons[i].classList.toggle('is-active', active);
        dotButtons[i].setAttribute('aria-selected', active ? 'true' : 'false');
        dotButtons[i].setAttribute('aria-current', active ? 'step' : 'false');
      }
    }

    const p = clamp(progressValue, 0, 1);
    setStyleIfChanged(progressFillEl, 'transform', `scaleX(${p.toFixed(4)})`);
  }

  function unwrapMorphTrack() {
    stopRaf();
    stopMeasureRaf();
    clearBusyTimer();
    stageBusy = false;
    inMorphPair = false;

    if (trackEl && mainEl) {
      const trackInMain =
        trackEl.parentNode === mainEl ||
        (Array.isArray(mainEl.children) && mainEl.children.includes(trackEl));
      if (trackInMain) {
        for (let i = 0; i < sceneEntries.length; i += 1) {
          const entry = sceneEntries[i];
          for (let j = 0; j < entry.visualNodes.length; j += 1) {
            clearMorphInlineStyles(entry.visualNodes[j]);
          }
          for (let j = 0; j < entry.copyNodes.length; j += 1) {
            clearMorphInlineStyles(entry.copyNodes[j]);
          }
          for (let j = 0; j < entry.originalNodes.length; j += 1) {
            const orig = entry.originalNodes[j];
            orig.removeAttribute?.('data-mobile-chapter-active');
            clearMorphInlineStyles(orig);
            if (typeof mainEl.insertBefore === 'function') {
              mainEl.insertBefore(orig, trackEl);
            } else if (typeof mainEl.appendChild === 'function') {
              mainEl.appendChild(orig);
            }
          }
        }
        if (typeof trackEl.remove === 'function') {
          trackEl.remove();
        } else if (Array.isArray(mainEl.children)) {
          const idx = mainEl.children.indexOf(trackEl);
          if (idx >= 0) mainEl.children.splice(idx, 1);
        }
      }
    }

    trackEl = null;
    stageEl = null;
    sceneEntries = [];
    cachedLayout = null;
    lastRenderedActiveIndex = -1;
  }

  function applyPromotion(entry, promoted) {
    if (entry.wasPromoted === promoted) return;
    entry.wasPromoted = promoted;
    const sceneWc = promoted ? 'transform' : '';
    const layerWc = promoted ? 'transform, opacity' : '';
    setStyleIfChanged(entry.sceneEl, 'willChange', sceneWc);
    setStyleIfChanged(entry.sheetEl, 'willChange', sceneWc);
    for (let j = 0; j < entry.visualNodes.length; j += 1) {
      setStyleIfChanged(entry.visualNodes[j], 'willChange', layerWc);
    }
    for (let j = 0; j < entry.copyNodes.length; j += 1) {
      setStyleIfChanged(entry.copyNodes[j], 'willChange', layerWc);
    }
  }

  function applyMorphFrame(progressValue, { fromScroll = false } = {}) {
    if (!cachedLayout || sceneEntries.length === 0) return;

    const state = evaluateScrollMorphState(progressValue, cachedLayout);
    inMorphPair = Boolean(state.morphPair);
    updateIndicator(state.activeIndex, state.progress);

    if (fromScroll || inMorphPair) {
      setStageBusy(true);
      scheduleBusyRelease();
    } else if (!stageBusy) {
      // At initial/snap rest, keep inactive scenes skipped by WebGL
    }

    for (let i = 0; i < sceneEntries.length; i += 1) {
      const entry = sceneEntries[i];
      const s = state.scenes[i];
      if (!s) continue;

      // Pre-promote only the active and at most one adjacent scene before transition boundary
      applyPromotion(entry, s.promoted);

      if (!s.visible) {
        if (entry.wasVisible !== false) {
          entry.wasVisible = false;
          entry.wasInteractive = false;
          setStyleIfChanged(entry.sceneEl, 'visibility', 'hidden');
          setStyleIfChanged(entry.sceneEl, 'pointerEvents', 'none');
          setStyleIfChanged(entry.sceneEl, 'zIndex', '0');
          entry.sceneEl.setAttribute('aria-hidden', 'true');
          entry.sceneEl.setAttribute('data-morph-visible', 'false');
        }
        continue;
      }

      if (entry.wasVisible !== true) {
        entry.wasVisible = true;
        setStyleIfChanged(entry.sceneEl, 'visibility', 'visible');
        entry.sceneEl.setAttribute('data-morph-visible', 'true');
      }

      if (entry.wasInteractive !== s.interactive) {
        entry.wasInteractive = s.interactive;
        setStyleIfChanged(entry.sceneEl, 'pointerEvents', s.interactive ? 'auto' : 'none');
        entry.sceneEl.setAttribute('aria-hidden', s.interactive ? 'false' : 'true');
      }

      // Transform-only movement on full-screen scene container (no giant opacity compositing)
      setStyleIfChanged(entry.sceneEl, 'zIndex', String(s.zIndex));
      setStyleIfChanged(
        entry.sceneEl,
        'transform',
        `translate3d(0, ${s.sceneY.toFixed(2)}px, 0) scale(${s.sceneScale.toFixed(4)})`
      );

      setStyleIfChanged(
        entry.sheetEl,
        'transform',
        `translate3d(0, ${(-s.panY).toFixed(2)}px, 0)`
      );

      const visTransform = `translate3d(0, ${s.visualY.toFixed(2)}px, 0) scale(${s.visualScale.toFixed(4)})`;
      const visOpacity = s.visualOpacity.toFixed(4);
      for (let j = 0; j < entry.visualNodes.length; j += 1) {
        const vn = entry.visualNodes[j];
        setStyleIfChanged(vn, 'transform', visTransform);
        setStyleIfChanged(vn, 'opacity', visOpacity);
      }

      const copyTransform = `translate3d(0, ${s.copyY.toFixed(2)}px, 0)`;
      const copyOpacity = s.copyOpacity.toFixed(4);
      for (let j = 0; j < entry.copyNodes.length; j += 1) {
        const cn = entry.copyNodes[j];
        setStyleIfChanged(cn, 'transform', copyTransform);
        setStyleIfChanged(cn, 'opacity', copyOpacity);
      }
    }

    if (!stageBusy && !inMorphPair) {
      syncSettledSceneWebglClasses();
    }
  }

  function measureAndSyncLayout({ snapProgress = false } = {}) {
    if (!isMorphEnabled() || !trackEl || sceneEntries.length === 0) return;

    const viewportH = getViewportHeight();
    const measuredTopbarH =
      topbarEl && typeof topbarEl.offsetHeight === 'number' && topbarEl.offsetHeight > 0
        ? topbarEl.offsetHeight
        : mobileActive
          ? 56
          : 66;
    const topPad = measuredTopbarH + (mobileActive ? 12 : 18);
    const bottomReserve = mobileActive ? 144 : 92;

    if (shellEl && shellEl.style && typeof shellEl.style.setProperty === 'function') {
      shellEl.style.setProperty('--morph-topbar-h', `${measuredTopbarH}px`);
      shellEl.style.setProperty('--morph-stage-top', `${topPad}px`);
      shellEl.style.setProperty('--morph-stage-bottom', `${bottomReserve}px`);
    }

    const heights = sceneEntries.map((entry) => {
      const h = Math.max(
        Number(entry.sheetEl?.scrollHeight || 0),
        Number(entry.sheetEl?.offsetHeight || 0)
      );
      return h > 0 ? h : viewportH - topPad - bottomReserve;
    });

    cachedLayout = buildScrollMorphLayout({
      viewportHeight: viewportH,
      topOffset: topPad,
      bottomReserve,
      sectionHeights: heights
    });

    setStyleIfChanged(trackEl, 'height', `${cachedLayout.trackHeight}px`);

    const scrollY = getWindowScrollY();
    targetProgress = clamp(scrollY / cachedLayout.maxScroll, 0, 1);
    currentProgress = targetProgress;
    if (snapProgress) {
      stopRaf();
    }
    applyMorphFrame(currentProgress, { fromScroll: false });
  }

  function scheduleMeasure() {
    if (measureRafId || !isMorphEnabled()) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      measureRafId = window.requestAnimationFrame(() => {
        measureRafId = 0;
        measureAndSyncLayout({ snapProgress: false });
      });
    } else {
      measureAndSyncLayout({ snapProgress: true });
    }
  }

  function mountMorphTrack() {
    if (!mainEl || !isMorphEnabled()) return;
    if (
      trackEl &&
      (trackEl.parentNode === mainEl ||
        (Array.isArray(mainEl.children) && mainEl.children.includes(trackEl)))
    ) {
      measureAndSyncLayout({ snapProgress: true });
      return;
    }

    unwrapMorphTrack();

    const directChildren = Array.from(mainEl.children || []);
    if (directChildren.length === 0) return;

    const buckets = MOBILE_LANDING_CHAPTERS.map(() => []);
    for (let i = 0; i < directChildren.length; i += 1) {
      const child = directChildren[i];
      const chId = child?.dataset?.mobileChapter;
      const idx = chId ? resolveMobileChapterIndex(chId) : 0;
      const targetBucket = idx >= 0 ? idx : 0;
      buckets[targetBucket].push(child);
    }

    // detail-anim-stagger on stage lets one class toggle pause WebGL glass for all scenes while morphing
    stageEl = elFn('div', { className: 'landing-morph-stage detail-anim-stagger' });
    trackEl = elFn('div', { className: 'landing-morph-track' }, stageEl);

    sceneEntries = MOBILE_LANDING_CHAPTERS.map((chapter, idx) => {
      const nodes = buckets[idx];
      const sheetEl = elFn('div', { className: 'landing-morph-sheet' });
      for (let j = 0; j < nodes.length; j += 1) {
        clearPendingScrollRevealIn(nodes[j]);
        nodes[j].removeAttribute?.('data-mobile-chapter-active');
        sheetEl.appendChild(nodes[j]);
      }

      const sceneEl = elFn(
        'div',
        {
          className: 'landing-morph-scene detail-anim-stagger',
          dataset: { morphChapter: chapter.id }
        },
        sheetEl
      );
      stageEl.appendChild(sceneEl);

      const visualNodes = collectTopLevelMatches(sheetEl, VISUAL_LAYER_SELECTOR);
      const copyNodes = collectTopLevelMatches(sheetEl, COPY_LAYER_SELECTOR);

      return {
        index: idx,
        id: chapter.id,
        sceneEl,
        sheetEl,
        originalNodes: nodes,
        visualNodes,
        copyNodes,
        wasVisible: null,
        wasInteractive: null,
        wasPromoted: false,
        webglPending: null
      };
    });

    mainEl.appendChild(trackEl);

    measureAndSyncLayout({ snapProgress: true });
    if (!hasBeenConnected && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        if (!checkLifecycle() || !isMorphEnabled()) return;
        measureAndSyncLayout({ snapProgress: true });
      });
    }
  }

  function flushScrollFrame() {
    rafId = 0;
    if (!checkLifecycle() || !isMorphEnabled() || !cachedLayout) return;
    currentProgress = targetProgress;
    applyMorphFrame(currentProgress, { fromScroll: true });
  }

  function scheduleScrollFrame() {
    if (rafId || !isMorphEnabled() || !cachedLayout) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(flushScrollFrame);
    } else {
      flushScrollFrame();
    }
  }

  function syncShellClasses() {
    if (destroyed || !shellEl) return;
    const enabled = isMorphEnabled();
    shellEl.classList.toggle('is-landing-deck', enabled);
    shellEl.classList.toggle('is-landing-morph', enabled);
    shellEl.classList.toggle('is-mobile-deck', enabled && mobileActive);

    if (shellEl.dataset) {
      if (enabled) {
        const ch = MOBILE_LANDING_CHAPTERS[activeIndex] || MOBILE_LANDING_CHAPTERS[0];
        shellEl.dataset.activeChapter = ch.id;
      } else {
        delete shellEl.dataset.activeChapter;
      }
    }

    barEl.hidden = !enabled;
  }

  function refreshMode() {
    if (destroyed || !shellEl || !mainEl) return;
    syncShellClasses();
    if (isMorphEnabled()) {
      mountMorphTrack();
    } else {
      unwrapMorphTrack();
      clearPendingScrollRevealIn(mainEl);
    }
  }

  function scrollToChapterY(y) {
    const targetY = Math.max(0, Math.round(Number(y) || 0));
    if (targetY === 0 && typeof onScrollTop === 'function') {
      onScrollTop();
    } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ left: 0, top: targetY, behavior: reducedMotion ? 'instant' : 'smooth' });
      } catch {
        window.scrollTo(0, targetY);
      }
    }
    if (cachedLayout) {
      targetProgress = clamp(targetY / cachedLayout.maxScroll, 0, 1);
      scheduleScrollFrame();
    }
  }

  function goToChapter(targetIndex) {
    if (!checkLifecycle()) return false;
    const nextIdx = clampChapterIndex(targetIndex);
    if (isMorphEnabled() && cachedLayout && cachedLayout.segments[nextIdx]) {
      const targetY = cachedLayout.segments[nextIdx].panStartY;
      scrollToChapterY(targetY);
      if (topbarEl) {
        topbarEl.classList.remove('is-scroll-hidden');
      }
      return true;
    }

    activeIndex = nextIdx;
    if (nextIdx === 0 && typeof onScrollTop === 'function') {
      onScrollTop();
    }
    return true;
  }

  function goNext() {
    if (activeIndex >= MOBILE_LANDING_CHAPTERS.length - 1) return false;
    return goToChapter(activeIndex + 1);
  }

  function goPrev() {
    if (activeIndex <= 0) return false;
    return goToChapter(activeIndex - 1);
  }

  function goToChapterByTarget(target) {
    const idx = resolveMobileChapterIndex(target);
    if (idx < 0) return false;
    return goToChapter(idx);
  }

  // Passive scroll listener: direct 1:1 progress locked to native window.scrollY
  const onScroll = () => {
    if (!checkLifecycle() || !isMorphEnabled() || !cachedLayout) return;
    const scrollY = getWindowScrollY();
    targetProgress = clamp(scrollY / cachedLayout.maxScroll, 0, 1);
    scheduleScrollFrame();
  };

  const onResize = () => {
    if (!checkLifecycle()) return;
    mobileActive = isPhoneViewport();
    syncShellClasses();
    scheduleMeasure();
  };

  const onReducedMotionChange = () => {
    if (!checkLifecycle()) return;
    const nextReduced = isReducedMotionPreferred();
    if (nextReduced === reducedMotion) return;
    reducedMotion = nextReduced;
    refreshMode();
  };

  const hasWindowListeners =
    typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindowListeners) {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
  }

  let mobileMql = null;
  let reducedMql = null;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mobileMql = window.matchMedia(`(max-width: ${MOBILE_DECK_BREAKPOINT_PX}px)`);
    if (typeof mobileMql.addEventListener === 'function') {
      mobileMql.addEventListener('change', onResize);
    } else if (typeof mobileMql.addListener === 'function') {
      mobileMql.addListener(onResize);
    }

    reducedMql = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof reducedMql.addEventListener === 'function') {
      reducedMql.addEventListener('change', onReducedMotionChange);
    } else if (typeof reducedMql.addListener === 'function') {
      reducedMql.addListener(onReducedMotionChange);
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    unwrapMorphTrack();

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    }

    if (mobileMql) {
      if (typeof mobileMql.removeEventListener === 'function') {
        mobileMql.removeEventListener('change', onResize);
      } else if (typeof mobileMql.removeListener === 'function') {
        mobileMql.removeListener(onResize);
      }
    }

    if (reducedMql) {
      if (typeof reducedMql.removeEventListener === 'function') {
        reducedMql.removeEventListener('change', onReducedMotionChange);
      } else if (typeof reducedMql.removeListener === 'function') {
        reducedMql.removeListener(onReducedMotionChange);
      }
    }

    if (shellEl) {
      shellEl.classList.remove('is-landing-deck', 'is-landing-morph', 'is-mobile-deck');
      if (shellEl.dataset) delete shellEl.dataset.activeChapter;
    }
  }

  refreshMode();

  return {
    barEl,
    isActive,
    getActiveIndex: () => activeIndex,
    getProgress: () => currentProgress,
    getLayout: () => cachedLayout,
    goToChapter,
    goToChapterByTarget,
    goNext,
    goPrev,
    sync({ isSubpage: nextSubpage = subpageActive, resetToOverview = false } = {}) {
      if (!checkLifecycle()) return;
      subpageActive = Boolean(nextSubpage);
      mobileActive = isPhoneViewport();
      reducedMotion = isReducedMotionPreferred();
      if (resetToOverview) {
        activeIndex = 0;
        targetProgress = 0;
        currentProgress = 0;
      }
      refreshMode();
    },
    destroy
  };
}
