/**
 * Continuous Scroll-Progress Morph Engine for the DueToday Landing Page
 *
 * Wraps the 5 existing landing sections (Overview, Features, Setup, Get App, FAQ)
 * inside a tall continuous scroll track with a sticky viewport stage. Normal
 * native scrolling (trackpad, mouse wheel, touch, keyboard, scrollbar drag)
 * drives normalized progress [0..1] smoothed via requestAnimationFrame lerp,
 * continuously morphing visuals (transform, opacity, clip-path) and staggered
 * copy between adjacent sections with full reversibility.
 *
 * - Never calls preventDefault on wheel or touch scrolling.
 * - No chapter-flip thresholds, no cooldowns, no snapping, no click-to-next-page.
 * - Falls back to a clean non-animated stacked layout under prefers-reduced-motion.
 * - Automatically disables on dedicated subpages and self-tears down if detached.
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

export const DEFAULT_LERP_FACTOR = 0.12;
export const DEFAULT_SETTLE_EPSILON = 0.0002;
export const DEFAULT_MORPH_MIN_SPAN_PX = 440;
export const DEFAULT_MORPH_MAX_SPAN_PX = 720;

const VISUAL_LAYER_SELECTOR = [
  '.hero-preview-window',
  '.feature-grid',
  '.motion-showcase-stage',
  '.workflow-grid',
  '.canvas-walkthrough-grid',
  '.platform-grid',
  '.changelog-grid',
  '.faq-list',
  '.closing-cta-card'
].join(', ');

const COPY_LAYER_SELECTOR = [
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

export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function smoothstepRange(t, edge0, edge1) {
  if (edge1 <= edge0) return t >= edge1 ? 1 : 0;
  return smoothstep((t - edge0) / (edge1 - edge0));
}

/**
 * Step a smoothed scroll-progress value toward its target via exponential lerp.
 * Frame-rate independent when `dtMs` is supplied (matches `factor = 0.12` at 60fps).
 */
export function stepLerpProgress(
  current,
  target,
  {
    factor = DEFAULT_LERP_FACTOR,
    dtMs = 16.6667,
    epsilon = DEFAULT_SETTLE_EPSILON
  } = {}
) {
  const cur = clamp(current, 0, 1);
  const tgt = clamp(target, 0, 1);
  const diff = tgt - cur;
  if (Math.abs(diff) <= epsilon) {
    return { value: tgt, settled: true };
  }
  const safeFactor = clamp(factor, 0.01, 1);
  const frames = clamp((Number(dtMs) || 16.6667) / 16.6667, 0.25, 4);
  const alpha = 1 - Math.pow(1 - safeFactor, frames);
  const next = cur + diff * alpha;
  if (Math.abs(tgt - next) <= epsilon) {
    return { value: tgt, settled: true };
  }
  return { value: clamp(next, 0, 1), settled: false };
}

/**
 * Compute cached scroll-track timeline segments from measured viewport and
 * section content heights. Zero DOM access; safe to call in unit tests and on resize.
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
      ? Math.max(120, Number(morphSpanPx))
      : clamp(safeViewportH * 0.8, DEFAULT_MORPH_MIN_SPAN_PX, DEFAULT_MORPH_MAX_SPAN_PX)
  );
  const shortHoldSpan = Math.round(clamp(safeViewportH * 0.1, 48, 96));

  const segments = [];
  let cursorY = 0;

  for (let i = 0; i < count; i += 1) {
    const rawH = Math.max(0, Number(sectionHeights[i]) || usableHeight);
    const panSpan = Math.max(0, Math.ceil(rawH - usableHeight));
    const scrollSpan = panSpan > 0 ? panSpan : shortHoldSpan;
    const panStartY = cursorY;
    const panEndY = panStartY + scrollSpan;
    const hasNext = i < count - 1;
    const morphStartY = panEndY;
    const morphEndY = hasNext ? morphStartY + morphSpan : panEndY;

    segments.push({
      index: i,
      id: MOBILE_LANDING_CHAPTERS[i]?.id || `section-${i}`,
      contentHeight: rawH,
      panSpan,
      scrollSpan,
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
 * Pure evaluator mapping a normalized scroll progress `progress ∈ [0, 1]`
 * (and cached layout) to exact GPU-composited visual & text morph states
 * for all 5 sections. Every intermediate state is continuous and reversible.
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
    interactive: false,
    zIndex: 0,
    opacity: 0,
    sceneY: 0,
    sceneScale: 1,
    sceneClipTop: 0,
    sceneClipBottom: 0,
    sceneClipRadius: 0,
    panY: 0,
    visualOpacity: 0,
    visualY: 0,
    visualScale: 1,
    visualClipTop: 0,
    visualClipSide: 0,
    visualClipBottom: 0,
    visualClipRadius: 0,
    copyOpacity: 0,
    copyY: 0
  }));

  let activeIndex = 0;
  let morphPair = null;

  for (let i = 0; i < count; i += 1) {
    const seg = segments[i];
    const isLast = i === count - 1;

    // Case 1: Inside chapter i's pan / reading range
    if (
      (i === 0 && virtualScrollY <= seg.panEndY) ||
      (virtualScrollY >= seg.panStartY && (virtualScrollY <= seg.panEndY || isLast))
    ) {
      const span = Math.max(1, seg.panEndY - seg.panStartY);
      const localP = clamp((virtualScrollY - seg.panStartY) / span, 0, 1);
      const panY = seg.panSpan > 0 ? localP * seg.panSpan : 0;

      const s = scenes[i];
      s.visible = true;
      s.interactive = true;
      s.zIndex = 2;
      s.opacity = 1;
      s.sceneY = 0;
      s.sceneScale = 1;
      s.panY = panY;
      s.visualOpacity = 1;
      s.visualY = 0;
      s.visualScale = 1;
      s.copyOpacity = 1;
      s.copyY = 0;

      activeIndex = i;
      break;
    }

    // Case 2: Inside continuous morph transition band between chapter i and chapter i + 1
    if (!isLast && virtualScrollY > seg.morphStartY && virtualScrollY < seg.morphEndY) {
      const rawT = clamp((virtualScrollY - seg.morphStartY) / Math.max(1, seg.morphSpan), 0, 1);
      const eased = smoothstep(rawT);

      // Outgoing chapter i: visual scales/lifts/clips/fades away; text leads slightly
      const outSceneOpacity = 1 - smoothstepRange(rawT, 0.14, 0.94);
      const outVisualMorph = smoothstepRange(rawT, 0.04, 0.94);
      const outCopyMorph = smoothstepRange(rawT, 0.0, 0.62);

      const outS = scenes[i];
      outS.visible = outSceneOpacity > 0.002;
      outS.interactive = rawT < 0.5;
      outS.zIndex = rawT < 0.5 ? 2 : 1;
      outS.opacity = outSceneOpacity;
      outS.sceneY = -eased * 40;
      outS.sceneScale = 1 - eased * 0.055;
      outS.sceneClipTop = 0;
      outS.sceneClipBottom = eased * 14;
      outS.sceneClipRadius = eased * 20;
      outS.panY = seg.panSpan;
      outS.visualOpacity = 1 - smoothstepRange(rawT, 0.18, 0.96);
      outS.visualY = -outVisualMorph * 56;
      outS.visualScale = 1 - outVisualMorph * 0.12;
      outS.visualClipTop = 0;
      outS.visualClipSide = outVisualMorph * 4.5;
      outS.visualClipBottom = outVisualMorph * 100;
      outS.visualClipRadius = outVisualMorph * 26;
      outS.copyOpacity = 1 - outCopyMorph;
      outS.copyY = -outCopyMorph * 44;

      // Incoming chapter i + 1: visual scales/glides/unclips/fades in; text follows slightly staggered
      const inSceneOpacity = smoothstepRange(rawT, 0.06, 0.86);
      const inVisualMorph = smoothstepRange(rawT, 0.06, 0.96);
      const inCopyMorph = smoothstepRange(rawT, 0.26, 1.0);

      const inS = scenes[i + 1];
      inS.visible = inSceneOpacity > 0.002;
      inS.interactive = rawT >= 0.5;
      inS.zIndex = rawT >= 0.5 ? 2 : 1;
      inS.opacity = inSceneOpacity;
      inS.sceneY = (1 - eased) * 44;
      inS.sceneScale = 0.945 + eased * 0.055;
      inS.sceneClipTop = (1 - eased) * 16;
      inS.sceneClipBottom = 0;
      inS.sceneClipRadius = (1 - eased) * 20;
      inS.panY = 0;
      inS.visualOpacity = smoothstepRange(rawT, 0.04, 0.84);
      inS.visualY = (1 - inVisualMorph) * 60;
      inS.visualScale = 0.88 + inVisualMorph * 0.12;
      inS.visualClipTop = (1 - inVisualMorph) * 100;
      inS.visualClipSide = (1 - inVisualMorph) * 4.5;
      inS.visualClipBottom = 0;
      inS.visualClipRadius = (1 - inVisualMorph) * 26;
      inS.copyOpacity = inCopyMorph;
      inS.copyY = (1 - inCopyMorph) * 38;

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

function formatInsetClip(top, side, bottom, radius) {
  if (top <= 0.05 && side <= 0.05 && bottom <= 0.05 && radius <= 0.05) {
    return 'none';
  }
  const t = top.toFixed(2);
  const s = side.toFixed(2);
  const b = bottom.toFixed(2);
  const r = radius.toFixed(1);
  return `inset(${t}% ${s}% ${b}% ${s}% round ${r}px)`;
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
  el.style.clipPath = '';
  el.style.visibility = '';
  el.style.display = '';
  el.style.pointerEvents = '';
  el.style.zIndex = '';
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
  let lastFrameAt = 0;
  let measureRafId = 0;
  let resizeObserver = null;
  let lastRenderedActiveIndex = -1;

  // Minimal floating progress indicator (no Prev/Next buttons, no click-to-next cue)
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
    lastFrameAt = 0;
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

  function disconnectResizeObserver() {
    if (resizeObserver) {
      try {
        resizeObserver.disconnect();
      } catch {
        // Ignore observer disconnect errors
      }
      resizeObserver = null;
    }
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
    disconnectResizeObserver();

    if (trackEl && mainEl) {
      const trackInMain =
        trackEl.parentNode === mainEl ||
        (Array.isArray(mainEl.children) && mainEl.children.includes(trackEl));
      if (trackInMain) {
        // Restore original section nodes directly into mainEl in order
        for (let i = 0; i < sceneEntries.length; i += 1) {
          const entry = sceneEntries[i];
          for (let j = 0; j < entry.visualNodes.length; j += 1) {
            clearMorphInlineStyles(entry.visualNodes[j]);
            entry.visualNodes[j].classList?.remove('sr-pending', 'sr-animating', 'stagger-item');
          }
          for (let j = 0; j < entry.copyNodes.length; j += 1) {
            clearMorphInlineStyles(entry.copyNodes[j]);
            entry.copyNodes[j].classList?.remove('sr-pending', 'sr-animating', 'stagger-item');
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

  function applyMorphFrame(progressValue) {
    if (!cachedLayout || sceneEntries.length === 0) return;

    const state = evaluateScrollMorphState(progressValue, cachedLayout);
    updateIndicator(state.activeIndex, state.progress);

    for (let i = 0; i < sceneEntries.length; i += 1) {
      const entry = sceneEntries[i];
      const s = state.scenes[i];
      if (!s) continue;

      if (!s.visible) {
        if (entry.wasVisible !== false) {
          entry.wasVisible = false;
          entry.wasInteractive = false;
          entry.wasMorphing = false;
          setStyleIfChanged(entry.sceneEl, 'display', 'none');
          setStyleIfChanged(entry.sceneEl, 'opacity', '0');
          setStyleIfChanged(entry.sceneEl, 'visibility', 'hidden');
          setStyleIfChanged(entry.sceneEl, 'pointerEvents', 'none');
          setStyleIfChanged(entry.sceneEl, 'zIndex', '0');
          entry.sceneEl.classList?.add('sr-pending');
          entry.sceneEl.classList?.remove('sr-animating');
          entry.sceneEl.setAttribute('aria-hidden', 'true');
          entry.sceneEl.setAttribute('data-morph-visible', 'false');
        }
        continue;
      }

      if (entry.wasVisible !== true) {
        entry.wasVisible = true;
        setStyleIfChanged(entry.sceneEl, 'display', '');
        setStyleIfChanged(entry.sceneEl, 'visibility', 'visible');
        entry.sceneEl.classList?.remove('sr-pending');
        entry.sceneEl.setAttribute('data-morph-visible', 'true');
      }

      const isMorphing = s.opacity < 0.999 || s.visualOpacity < 0.999 || s.copyOpacity < 0.999;
      if (entry.wasMorphing !== isMorphing) {
        entry.wasMorphing = isMorphing;
        entry.sceneEl.classList?.toggle('sr-animating', isMorphing);
      }

      if (entry.wasInteractive !== s.interactive) {
        entry.wasInteractive = s.interactive;
        setStyleIfChanged(entry.sceneEl, 'pointerEvents', s.interactive ? 'auto' : 'none');
        entry.sceneEl.setAttribute('aria-hidden', s.interactive ? 'false' : 'true');
      }

      setStyleIfChanged(entry.sceneEl, 'zIndex', String(s.zIndex));
      setStyleIfChanged(entry.sceneEl, 'opacity', s.opacity.toFixed(4));
      setStyleIfChanged(
        entry.sceneEl,
        'transform',
        `translate3d(0, ${s.sceneY.toFixed(2)}px, 0) scale(${s.sceneScale.toFixed(4)})`
      );
      setStyleIfChanged(
        entry.sceneEl,
        'clipPath',
        formatInsetClip(s.sceneClipTop, 0, s.sceneClipBottom, s.sceneClipRadius)
      );

      setStyleIfChanged(
        entry.sheetEl,
        'transform',
        `translate3d(0, ${(-s.panY).toFixed(2)}px, 0)`
      );

      const visTransform = `translate3d(0, ${s.visualY.toFixed(2)}px, 0) scale(${s.visualScale.toFixed(4)})`;
      const visOpacity = s.visualOpacity.toFixed(4);
      const visClip = formatInsetClip(
        s.visualClipTop,
        s.visualClipSide,
        s.visualClipBottom,
        s.visualClipRadius
      );
      for (let j = 0; j < entry.visualNodes.length; j += 1) {
        const vn = entry.visualNodes[j];
        setStyleIfChanged(vn, 'transform', visTransform);
        setStyleIfChanged(vn, 'opacity', visOpacity);
        setStyleIfChanged(vn, 'clipPath', visClip);
      }

      const copyTransform = `translate3d(0, ${s.copyY.toFixed(2)}px, 0)`;
      const copyOpacity = s.copyOpacity.toFixed(4);
      for (let j = 0; j < entry.copyNodes.length; j += 1) {
        const cn = entry.copyNodes[j];
        setStyleIfChanged(cn, 'transform', copyTransform);
        setStyleIfChanged(cn, 'opacity', copyOpacity);
      }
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

    // Batch-show any hidden scenes solely to measure natural sheet heights on mount/resize
    const temporarilyShown = [];
    for (let i = 0; i < sceneEntries.length; i += 1) {
      const entry = sceneEntries[i];
      if (entry.sceneEl?.style?.display === 'none') {
        entry.sceneEl.style.display = '';
        entry.wasVisible = null;
        temporarilyShown.push(entry);
      }
    }

    const heights = sceneEntries.map((entry) => {
      const h = Math.max(
        Number(entry.sheetEl?.scrollHeight || 0),
        Number(entry.sheetEl?.offsetHeight || 0)
      );
      return h > 0 ? h : viewportH - topPad - bottomReserve;
    });

    for (let i = 0; i < temporarilyShown.length; i += 1) {
      temporarilyShown[i].sceneEl.style.display = 'none';
    }

    cachedLayout = buildScrollMorphLayout({
      viewportHeight: viewportH,
      topOffset: topPad,
      bottomReserve,
      sectionHeights: heights
    });

    setStyleIfChanged(trackEl, 'height', `${cachedLayout.trackHeight}px`);

    const scrollY = getWindowScrollY();
    targetProgress = clamp(scrollY / cachedLayout.maxScroll, 0, 1);
    if (snapProgress) {
      currentProgress = targetProgress;
      stopRaf();
      applyMorphFrame(currentProgress);
    } else {
      applyMorphFrame(currentProgress);
      startRafLoop();
    }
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
    // If already mounted and still attached in mainEl, just re-measure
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

    // Group existing DOM nodes into the 5 chapters, preserving order and including
    // any leading non-chapter callouts inside Chapter 0 (Overview)
    const buckets = MOBILE_LANDING_CHAPTERS.map(() => []);
    for (let i = 0; i < directChildren.length; i += 1) {
      const child = directChildren[i];
      const chId = child?.dataset?.mobileChapter;
      const idx = chId ? resolveMobileChapterIndex(chId) : 0;
      const targetBucket = idx >= 0 ? idx : 0;
      buckets[targetBucket].push(child);
    }

    stageEl = elFn('div', { className: 'landing-morph-stage' });
    trackEl = elFn('div', { className: 'landing-morph-track' }, stageEl);

    sceneEntries = MOBILE_LANDING_CHAPTERS.map((chapter, idx) => {
      const nodes = buckets[idx];
      const sheetEl = elFn('div', { className: 'landing-morph-sheet' });
      for (let j = 0; j < nodes.length; j += 1) {
        clearPendingScrollRevealIn(nodes[j]);
        nodes[j].removeAttribute?.('data-mobile-chapter-active');
        sheetEl.appendChild(nodes[j]);
      }

      // Include scroll-reveal + stagger-item so WebGL liquid-glass fades surfaces
      // in 1:1 lockstep with scene opacity during morphs (with zero CSS transition)
      const sceneEl = elFn(
        'div',
        {
          className: 'landing-morph-scene scroll-reveal stagger-item',
          dataset: { morphChapter: chapter.id }
        },
        sheetEl
      );
      stageEl.appendChild(sceneEl);

      const visualNodes = collectTopLevelMatches(sheetEl, VISUAL_LAYER_SELECTOR);
      const copyNodes = collectTopLevelMatches(sheetEl, COPY_LAYER_SELECTOR);
      for (let j = 0; j < visualNodes.length; j += 1) {
        visualNodes[j].classList?.add('scroll-reveal', 'stagger-item');
      }
      for (let j = 0; j < copyNodes.length; j += 1) {
        copyNodes[j].classList?.add('scroll-reveal', 'stagger-item');
      }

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
        wasMorphing: null
      };
    });

    mainEl.appendChild(trackEl);

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        scheduleMeasure();
      });
      for (let i = 0; i < sceneEntries.length; i += 1) {
        try {
          resizeObserver.observe(sceneEntries[i].sheetEl);
        } catch {
          // Ignore non-Element mocks
        }
      }
    }

    measureAndSyncLayout({ snapProgress: true });
    if (!hasBeenConnected && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        if (!checkLifecycle() || !isMorphEnabled()) return;
        measureAndSyncLayout({ snapProgress: true });
      });
    }
  }

  function tickRaf(now) {
    rafId = 0;
    if (!checkLifecycle() || !isMorphEnabled() || !cachedLayout) return;

    const dtMs = lastFrameAt ? now - lastFrameAt : 16.6667;
    lastFrameAt = now;

    const { value, settled } = stepLerpProgress(currentProgress, targetProgress, {
      factor: DEFAULT_LERP_FACTOR,
      dtMs,
      epsilon: DEFAULT_SETTLE_EPSILON
    });
    currentProgress = value;
    applyMorphFrame(currentProgress);

    if (!settled && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tickRaf);
    } else {
      lastFrameAt = 0;
    }
  }

  function startRafLoop() {
    if (rafId || !isMorphEnabled() || !cachedLayout) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      lastFrameAt = 0;
      rafId = window.requestAnimationFrame(tickRaf);
    } else {
      currentProgress = targetProgress;
      applyMorphFrame(currentProgress);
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
      // In reduced-motion stacked mode or subpages, ensure scroll-reveal never hides content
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
      startRafLoop();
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

    // Stacked / reduced-motion fallback: update active index and scroll to top if 0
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

  // Passive scroll listener: never preventDefault, drives continuous progress
  const onScroll = () => {
    if (!checkLifecycle() || !isMorphEnabled() || !cachedLayout) return;
    const scrollY = getWindowScrollY();
    targetProgress = clamp(scrollY / cachedLayout.maxScroll, 0, 1);
    startRafLoop();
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
