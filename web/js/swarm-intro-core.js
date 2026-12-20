/**
 * Swarm Rebuild Intro — Pure Scheduling, Theme Detection, Scroll Choreography & Motion Math Engine
 *
 * Strictly monochrome, theme-adaptive, framework-agnostic core logic used by
 * the live landing page overlay and verified by deterministic unit tests.
 * Replays on every page reload, rebuilds the entire landing page while smoothly
 * scrolling down through every section, then glides back to the top hero.
 */

export const SWARM_SESSION_KEY = 'duetoday_swarm_intro_seen_v1';
export const SWARM_HARD_RELOAD_INTENT_KEY = 'duetoday_hard_reload_intent_v1';
export const SWARM_HAD_SW_KEY = 'duetoday_had_sw_v1';
export const DEFAULT_QUICK_RELOAD_DURATION_MS = 1350;
export const DEFAULT_SHORT_DURATION_MS = 3200;
export const DEFAULT_FULLPAGE_DURATION_MS = 5600;
export const DEFAULT_FADE_OUT_MS = 400;
export const MIN_CURSORS = 6;
export const MAX_CURSORS = 10;

export const BUILDER_NAMES = [
  'Sora',
  'Lin',
  'Mika',
  'Theo',
  'Nadia',
  'Jules',
  'Kai',
  'Hana',
  'Remi',
  'Sato'
];

/**
 * Resolve active color scheme ('light' | 'dark') from DOM classes, attributes,
 * and OS media query.
 * Supports:
 * - `.dark` / `.light` class on `<html>` or `<body>`
 * - `data-theme="dark"` / `data-theme="light"` on `<html>` or `<body>`
 * - `prefers-color-scheme: dark`
 */
export function detectColorScheme({
  htmlClassList = null,
  bodyClassList = null,
  htmlDataTheme = '',
  bodyDataTheme = '',
  prefersDark = false
} = {}) {
  const hasClass = (list, name) => {
    if (!list) return false;
    if (typeof list.contains === 'function') return list.contains(name);
    if (Array.isArray(list)) return list.includes(name);
    if (typeof list === 'string') return list.split(/\s+/).includes(name);
    return false;
  };

  if (hasClass(htmlClassList, 'dark') || hasClass(bodyClassList, 'dark')) {
    return 'dark';
  }
  if (hasClass(htmlClassList, 'light') || hasClass(bodyClassList, 'light')) {
    return 'light';
  }

  const attrTheme = String(htmlDataTheme || bodyDataTheme || '').trim().toLowerCase();
  if (attrTheme === 'dark') return 'dark';
  if (attrTheme === 'light') return 'light';

  return prefersDark ? 'dark' : 'light';
}

/**
 * Strictly monochrome palette tokens for light and dark modes (zero bright colors).
 */
export function getMonochromePalette(scheme) {
  const isDark = scheme === 'dark';
  if (isDark) {
    return {
      scheme: 'dark',
      fallbackBg: '#030305',
      cursorFill: '#FFFFFF',
      cursorOutline: '#000000',
      pillBg: '#FFFFFF',
      pillText: '#000000',
      pillShadow: '0 2px 8px rgba(0, 0, 0, 0.55)',
      boxStroke: 'rgba(255, 255, 255, 0.46)',
      boxFill: 'rgba(255, 255, 255, 0.045)',
      handleFill: '#050507',
      handleStroke: '#FFFFFF',
      sizeBadgeBg: '#FFFFFF',
      sizeBadgeText: '#000000',
      guideLine: 'rgba(255, 255, 255, 0.16)',
      guideAccent: 'rgba(255, 255, 255, 0.30)',
      mediaFrameBg: 'rgba(255, 255, 255, 0.05)',
      mediaScanLine: 'rgba(255, 255, 255, 0.65)',
      caretColor: '#FFFFFF',
      textFallback: '#F4F4F6',
      skipBg: 'rgba(255, 255, 255, 0.08)',
      skipBorder: 'rgba(255, 255, 255, 0.24)',
      skipText: '#FFFFFF',
      scrollTrack: 'rgba(255, 255, 255, 0.10)',
      scrollThumb: 'rgba(255, 255, 255, 0.55)'
    };
  }

  return {
    scheme: 'light',
    fallbackBg: '#F2F2F6',
    cursorFill: '#000000',
    cursorOutline: '#FFFFFF',
    pillBg: '#000000',
    pillText: '#FFFFFF',
    pillShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
    boxStroke: 'rgba(14, 14, 18, 0.42)',
    boxFill: 'rgba(14, 14, 18, 0.038)',
    handleFill: '#FFFFFF',
    handleStroke: '#0E0E12',
    sizeBadgeBg: '#0E0E12',
    sizeBadgeText: '#FFFFFF',
    guideLine: 'rgba(14, 14, 18, 0.14)',
    guideAccent: 'rgba(14, 14, 18, 0.28)',
    mediaFrameBg: 'rgba(14, 14, 18, 0.045)',
    mediaScanLine: 'rgba(14, 14, 18, 0.55)',
    caretColor: '#0E0E12',
    textFallback: '#0E0E12',
    skipBg: 'rgba(255, 255, 255, 0.86)',
    skipBorder: 'rgba(14, 14, 18, 0.20)',
    skipText: '#0E0E12',
    scrollTrack: 'rgba(14, 14, 18, 0.08)',
    scrollThumb: 'rgba(14, 14, 18, 0.45)'
  };
}

/**
 * Distinguish a hard reload (cache-bypassing reload such as Cmd/Ctrl+Shift+R,
 * Ctrl/Shift+F5, Shift+Reload button, or Empty Cache & Hard Reload) from a normal
 * reload as reliably as modern browsers allow:
 *   1. Captured hard-reload keyboard shortcut right before unload
 *   2. Service Worker controller bypass (W3C spec: Shift+Reload sets controller = null)
 *   3. Navigation + same-origin static asset transfer sizes showing full cache bypass
 *      (no memory/disk cache hits and no 304 revalidations)
 */
export function detectHardReloadFromSignals({
  navType = 'navigate',
  hadHardReloadShortcut = false,
  hadSwControllerPreviously = false,
  hasSwControllerNow = false,
  docTransferSize = null,
  docEncodedBodySize = null,
  docResponseStatus = null,
  staticResources = []
} = {}) {
  if (navType !== 'reload') return false;

  // Signal 1: Explicit hard-reload keyboard shortcut captured prior to reload
  if (hadHardReloadShortcut) return true;

  // Signal 2: W3C Service Worker bypass — controller existed before reload, bypassed now
  if (hadSwControllerPreviously && !hasSwControllerNow) return true;

  // If a Service Worker actively controls this reload (and no hard-reload shortcut was captured),
  // W3C Service Worker semantics guarantee it was a normal reload — never a hard reload.
  if (hasSwControllerNow) return false;

  // Signal 3: Document + static subresource cache-bypass check
  const docWasCachedOr304 =
    docResponseStatus === 304 ||
    (typeof docTransferSize === 'number' && docTransferSize === 0) ||
    (typeof docTransferSize === 'number' &&
      typeof docEncodedBodySize === 'number' &&
      docEncodedBodySize > 0 &&
      docTransferSize < docEncodedBodySize * 0.75);

  if (docWasCachedOr304) return false;

  const sampled = Array.isArray(staticResources)
    ? staticResources.filter(
        (r) =>
          r &&
          (typeof r.transferSize === 'number' || typeof r.decodedBodySize === 'number')
      )
    : [];

  if (sampled.length < 2) {
    return false;
  }

  let fullNetworkCount = 0;
  for (const res of sampled) {
    const transfer = Number(res.transferSize ?? -1);
    const encoded = Number(res.encodedBodySize ?? 0);
    const decoded = Number(res.decodedBodySize ?? 0);
    const status = Number(res.responseStatus ?? 0);

    // Any memory/disk cache hit or 304 revalidation means this was a normal reload
    if (status === 304) return false;
    if (transfer === 0 && (decoded > 0 || encoded > 0)) return false;
    if (transfer > 0 && encoded > 0 && transfer < encoded * 0.75) return false;

    if (transfer > 0 && (encoded === 0 || transfer >= encoded * 0.85)) {
      fullNetworkCount += 1;
    }
  }

  return fullNetworkCount === sampled.length;
}

/**
 * Resolve which intro animation mode should run on page load:
 * - 'full'  -> long whole-screen Swarm Rebuild animation (hard reload or fresh first visit)
 * - 'short' -> brief, buttery first-screen-only Swarm Rebuild in place with zero scrolling (normal reload)
 * - 'none'  -> skip straight to live page (prefers-reduced-motion, ?autostart=1, ?skipIntro=1, back_forward, already played)
 */
export function resolveSwarmIntroMode({
  reducedMotion = false,
  alreadyPlayedThisLoad = false,
  search = '',
  forceReplay = false,
  forceMode = null,
  ignoreAutostart = false,
  navType = 'navigate',
  hadHardReloadShortcut = false,
  hadSwControllerPreviously = false,
  hasSwControllerNow = false,
  docTransferSize = null,
  docEncodedBodySize = null,
  docResponseStatus = null,
  staticResources = [],
  seenSessionIntro = false
} = {}) {
  if (reducedMotion) return 'none';

  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (!forceReplay && !ignoreAutostart && (params.get('autostart') === '1' || params.get('skipIntro') === '1')) {
    return 'none';
  }

  if (forceMode === 'short' || forceMode === 'full') {
    return forceMode;
  }

  const introParam = (params.get('intro') || '').trim().toLowerCase();
  const forceByQuery = params.get('swarm') === '1';

  if (alreadyPlayedThisLoad && !forceReplay && !forceByQuery) {
    return 'none';
  }

  if (introParam === 'full' || params.get('hardReload') === '1' || forceByQuery) {
    return 'full';
  }
  if (introParam === 'short') {
    return 'short';
  }

  if (navType === 'back_forward' && !forceReplay) {
    return 'none';
  }

  if (navType === 'reload') {
    const isHard = detectHardReloadFromSignals({
      navType,
      hadHardReloadShortcut,
      hadSwControllerPreviously,
      hasSwControllerNow,
      docTransferSize,
      docEncodedBodySize,
      docResponseStatus,
      staticResources
    });
    return isHard ? 'full' : 'short';
  }

  if (forceReplay) {
    return 'full';
  }

  return seenSessionIntro ? 'short' : 'full';
}

/**
 * Determine whether the intro should play.
 * Replays on every fresh page load / reload (full on hard reload, short on normal reload),
 * while respecting `prefers-reduced-motion: reduce`, `?autostart=1`, and in-memory
 * SPA guard (`alreadyPlayedThisLoad`).
 */
export function shouldPlaySwarmIntro(options = {}) {
  return resolveSwarmIntroMode(options) !== 'none';
}

/**
 * Easing helpers (compositor-friendly, crisp architectural motion).
 */
export function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function easeOutCubic(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

export function easeOutExpo(t) {
  const u = clamp01(t);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
}

export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeInOutSine(t) {
  const u = clamp01(t);
  return -(Math.cos(Math.PI * u) - 1) / 2;
}

/**
 * Critically/slightly under-damped spring step for smooth cursor locomotion.
 */
export function stepSpring2D(state, targetX, targetY, dtSec, { stiffness = 240, damping = 25 } = {}) {
  const clampedDt = Math.min(Math.max(dtSec, 0.001), 0.05);
  const ax = (targetX - state.x) * stiffness - state.vx * damping;
  const ay = (targetY - state.y) * stiffness - state.vy * damping;
  const vx = state.vx + ax * clampedDt;
  const vy = state.vy + ay * clampedDt;
  return {
    x: state.x + vx * clampedDt,
    y: state.y + vy * clampedDt,
    vx,
    vy
  };
}

/**
 * Deduplicate and distribute captured elements across the ENTIRE landing page
 * height using vertical viewport bands so every section from hero to footer
 * gets balanced boxes, media frames, and typed headings/copy without starving
 * lower sections or overloading the cursor pool.
 */
export function selectSwarmTargets(
  candidates,
  { viewportWidth = 1440, viewportHeight = 900, documentHeight = viewportHeight, mode = 'full', viewportTop = 0 } = {}
) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const isCompact = viewportWidth < 768;
  const isShortMode = mode === 'short';
  const originY = isShortMode ? Math.max(0, Math.round(viewportTop || 0)) : 0;
  const safeDocHeight = isShortMode
    ? originY + viewportHeight
    : Math.max(viewportHeight, documentHeight || viewportHeight);
  const bandHeight = Math.max(520, Math.round(viewportHeight * 0.85));
  const maxPerBandBoxes = isShortMode ? (isCompact ? 4 : 6) : isCompact ? 5 : 7;
  const maxPerBandMedia = isCompact ? 2 : 2;
  const maxPerBandText = isShortMode ? (isCompact ? 4 : 6) : isCompact ? 5 : 6;
  const totalCap = isShortMode ? (isCompact ? 12 : 18) : isCompact ? 58 : 96;

  const valid = candidates.filter((item) => {
    if (!item || !item.rect) return false;
    const { left, top, width, height } = item.rect;
    if (width < 14 || height < 10) return false;
    if (left + width < 0 || left > viewportWidth) return false;
    if (isShortMode) {
      if (top + height < originY + 4 || top >= originY + viewportHeight - 12) return false;
    } else if (top + height < -4 || top > safeDocHeight + 32) {
      return false;
    }
    if (width >= viewportWidth * 0.98 && height >= viewportHeight * 0.94 && item.kind === 'box') {
      return false;
    }
    if (item.kind === 'text' && String(item.text || '').trim().length === 0) {
      return false;
    }
    return true;
  });

  const dedupeByRect = (list, tolerance = 8) => {
    const out = [];
    for (const item of list) {
      const r = item.rect;
      const dup = out.some((existing) => {
        const er = existing.rect;
        return (
          Math.abs(er.left - r.left) <= tolerance &&
          Math.abs(er.top - r.top) <= tolerance &&
          Math.abs(er.width - r.width) <= tolerance &&
          Math.abs(er.height - r.height) <= tolerance
        );
      });
      if (!dup) out.push(item);
    }
    return out;
  };

  const sortPriorityOrder = (a, b) => {
    const prioDiff = (b.priority || 0) - (a.priority || 0);
    if (prioDiff !== 0) return prioDiff;
    if (Math.abs(a.rect.top - b.rect.top) > 18) return a.rect.top - b.rect.top;
    return a.rect.left - b.rect.left;
  };

  // Partition into vertical bands so below-the-fold sections never get starved by hero density
  const bands = new Map();
  for (const item of valid) {
    const bandIdx = Math.max(0, Math.floor((item.rect.top - originY) / bandHeight));
    if (!bands.has(bandIdx)) {
      bands.set(bandIdx, { box: [], media: [], text: [] });
    }
    bands.get(bandIdx)[item.kind]?.push(item);
  }

  const selected = [];
  const bandKeys = Array.from(bands.keys()).sort((a, b) => a - b);
  for (const bandKey of bandKeys) {
    const bucket = bands.get(bandKey);
    // Give the hero (band 0) slightly more richness while staying fast enough to finish before scroll starts
    const heroBonus = bandKey === 0 ? 1.45 : 1;
    const boxes = dedupeByRect(bucket.box.sort(sortPriorityOrder), 8).slice(
      0,
      Math.round(maxPerBandBoxes * heroBonus)
    );
    const media = dedupeByRect(bucket.media.sort(sortPriorityOrder), 6).slice(
      0,
      Math.round(maxPerBandMedia * heroBonus)
    );
    const text = dedupeByRect(bucket.text.sort(sortPriorityOrder), 5).slice(
      0,
      Math.round(maxPerBandText * heroBonus)
    );
    selected.push(...boxes, ...media, ...text);
    if (selected.length >= totalCap) break;
  }

  return selected.slice(0, totalCap);
}

/**
 * Extract faint hairline gray alignment guides from structural edges.
 * Vertical guides span the viewport; horizontal guides are placed in document Y space.
 */
export function buildAlignmentGuides(
  targets,
  { viewportWidth = 1440, viewportHeight = 900, documentHeight = viewportHeight, scrollDownEndMs = 4000, viewportTop = 0, mode = 'full' } = {}
) {
  const xCandidates = [];
  const yCandidates = [];

  for (const t of targets) {
    if (!t || !t.rect) continue;
    if (t.kind === 'box' || (t.kind === 'text' && t.priority >= 80)) {
      xCandidates.push(Math.round(t.rect.left));
      if (t.rect.width >= 160) {
        xCandidates.push(Math.round(t.rect.left + t.rect.width));
      }
      yCandidates.push(Math.round(t.rect.top));
    }
  }

  const clusterValues = (values, maxCount, minGap, minBound, maxBound) => {
    const filtered = values
      .filter((v) => v >= minBound && v <= maxBound)
      .sort((a, b) => a - b);
    const groups = [];
    for (const val of filtered) {
      const last = groups[groups.length - 1];
      if (last && Math.abs(val - last.anchor) <= minGap) {
        last.count += 1;
      } else {
        groups.push({ anchor: val, count: 1 });
      }
    }
    return groups
      .sort((a, b) => b.count - a.count || a.anchor - b.anchor)
      .slice(0, maxCount)
      .map((g) => g.anchor)
      .sort((a, b) => a - b);
  };

  const isShortMode = mode === 'short';
  const originY = isShortMode ? Math.max(0, Math.round(viewportTop || 0)) : 0;
  const spanHeight = isShortMode ? viewportHeight : Math.max(viewportHeight, documentHeight || viewportHeight);
  const xs = clusterValues(xCandidates, 4, 28, 16, viewportWidth - 16);
  const ys = clusterValues(
    yCandidates,
    isShortMode ? 4 : Math.min(14, Math.max(4, Math.ceil(spanHeight / 420))),
    isShortMode ? 120 : 160,
    originY + 24,
    originY + spanHeight - 24
  );

  const guides = [];
  xs.forEach((pos, idx) => {
    guides.push({
      id: `gx-${idx}`,
      axis: 'x',
      pos,
      startMs: 40 + idx * 55,
      endMs: scrollDownEndMs + 220
    });
  });
  ys.forEach((pos, idx) => {
    const frac = clamp01((pos - originY) / Math.max(1, spanHeight));
    const startMs = Math.round(60 + frac * (scrollDownEndMs * 0.72));
    guides.push({
      id: `gy-${idx}`,
      axis: 'y',
      pos,
      startMs,
      endMs: Math.min(scrollDownEndMs + 320, startMs + (isShortMode ? 820 : 1450))
    });
  });

  return guides;
}

/**
 * Determine optimal cursor count (always within 6..10).
 */
export function resolveCursorCount(targetCount, viewportWidth = 1440) {
  if (viewportWidth < 640) return MIN_CURSORS;
  if (targetCount >= 55) return 9;
  if (targetCount >= 32) return 8;
  if (targetCount >= 16) return 7;
  return MIN_CURSORS;
}

const CRUISE_RAMP = 0.14;
const CRUISE_RAMP_POS = CRUISE_RAMP / (2 * (1 - CRUISE_RAMP));

/**
 * C1 smooth ease-in, steady cruise, smooth ease-out curve.
 * Peak velocity is only ~1.16x average (vs 1.57x for easeInOutSine),
 * keeping mid-page sections centered while cursors rebuild them.
 */
function easeCruiseScroll(t) {
  const u = clamp01(t);
  if (u <= CRUISE_RAMP) {
    return (u * u) / (2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  }
  if (u >= 1 - CRUISE_RAMP) {
    const v = 1 - u;
    return 1 - (v * v) / (2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  }
  return (u - CRUISE_RAMP / 2) / (1 - CRUISE_RAMP);
}

function invertCruiseScroll(ratio) {
  const p = clamp01(ratio);
  if (p <= CRUISE_RAMP_POS) {
    return Math.sqrt(p * 2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  }
  if (p >= 1 - CRUISE_RAMP_POS) {
    return 1 - Math.sqrt((1 - p) * 2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  }
  return p * (1 - CRUISE_RAMP) + CRUISE_RAMP / 2;
}

/**
 * Compute smooth guided camera scroll position (in document pixels) at `elapsedMs`:
 * - Phase 1 (0 -> scrollDownStartMs): stays at y = 0 while hero frames in
 * - Phase 2 (scrollDownStartMs -> scrollDownEndMs): glides smoothly down from 0 -> maxScrollY
 * - Phase 3 (scrollDownEndMs -> returnStartMs): brief settle at bottom/footer
 * - Phase 4 (returnStartMs -> returnEndMs): glides smoothly back up from maxScrollY -> 0
 * - Phase 5 (returnEndMs -> totalDurationMs): holds at y = 0 while cross-fading to live page
 */
export function evaluateScrollCamera(scrollTimeline, elapsedMs) {
  const {
    maxScrollY = 0,
    scrollDownStartMs = 1150,
    scrollDownEndMs = 4700,
    returnStartMs = 4920,
    returnEndMs = 5620
  } = scrollTimeline || {};

  if (maxScrollY <= 2) {
    return { y: 0, phase: 'static', progress: 0 };
  }

  if (elapsedMs <= scrollDownStartMs) {
    return { y: 0, phase: 'hero', progress: 0 };
  }

  if (elapsedMs < scrollDownEndMs) {
    const t = clamp01((elapsedMs - scrollDownStartMs) / Math.max(1, scrollDownEndMs - scrollDownStartMs));
    const eased = easeCruiseScroll(t);
    return { y: maxScrollY * eased, phase: 'scrolling-down', progress: eased };
  }

  if (elapsedMs < returnStartMs) {
    return { y: maxScrollY, phase: 'bottom-settle', progress: 1 };
  }

  if (elapsedMs < returnEndMs) {
    const t = clamp01((elapsedMs - returnStartMs) / Math.max(1, returnEndMs - returnStartMs));
    const eased = 1 - easeInOutCubic(t);
    return { y: maxScrollY * eased, phase: 'returning-top', progress: eased };
  }

  return { y: 0, phase: 'returned-top', progress: 0 };
}

/**
 * Estimate the exact time when the guided scroll camera brings document coordinate `docY`
 * into the lower edge of the viewport (~94% down from top), so cursors start building
 * each section the instant it enters the screen and finish right in the visual center!
 */
export function estimateCameraArrivalMs(docY, viewportHeight, scrollTimeline) {
  const { maxScrollY, scrollDownStartMs, scrollDownEndMs } = scrollTimeline;
  if (maxScrollY <= 2 || docY <= viewportHeight * 0.86) {
    return 55;
  }
  const desiredCameraY = Math.max(0, Math.min(maxScrollY, docY - viewportHeight * 0.94));
  const ratio = clamp01(desiredCameraY / Math.max(1, maxScrollY));
  const invT = invertCruiseScroll(ratio);
  return Math.round(scrollDownStartMs + invT * (scrollDownEndMs - scrollDownStartMs));
}

/**
 * Assign captured full-page DOM targets across 6-10 cursors synced with the
 * guided scroll-down timeline, then smoothly return the camera to the top.
 */
export function buildSwarmPlan(
  targets,
  {
    viewportWidth = 1440,
    viewportHeight = 900,
    documentHeight = viewportHeight,
    cursorCount = null,
    totalDurationMs = null,
    mode = 'full',
    viewportTop = 0
  } = {}
) {
  const isShortMode = mode === 'short';
  const originY = isShortMode ? Math.max(0, Math.round(viewportTop || 0)) : 0;
  const safeDocHeight = Math.max(
    originY + viewportHeight,
    Math.round(documentHeight || originY + viewportHeight)
  );
  const maxScrollY = isShortMode ? 0 : Math.max(0, safeDocHeight - viewportHeight);
  const isScrollable = !isShortMode && maxScrollY > 80;

  const autoDuration = isShortMode
    ? DEFAULT_QUICK_RELOAD_DURATION_MS
    : isScrollable
      ? Math.max(5400, Math.min(6800, Math.round(4700 + (maxScrollY / Math.max(1, viewportHeight)) * 360)))
      : DEFAULT_SHORT_DURATION_MS;
  const minAllowedDuration = isShortMode ? 1200 : 2500;
  const safeDuration = Math.max(
    minAllowedDuration,
    Math.min(7200, Number(totalDurationMs) || autoDuration)
  );

  const fadeOutMs = isShortMode ? 340 : DEFAULT_FADE_OUT_MS;
  const fadeStartMs = safeDuration - fadeOutMs;

  const scrollTimeline = isScrollable
    ? {
        maxScrollY,
        // Hold hero ~1.15s so the full hero builds cleanly at y=0 before scrolling down
        scrollDownStartMs: Math.round(safeDuration * 0.19),
        scrollDownEndMs: Math.round(safeDuration * 0.78),
        returnStartMs: Math.round(safeDuration * 0.815),
        returnEndMs: Math.round(fadeStartMs - 55)
      }
    : {
        maxScrollY: 0,
        scrollDownStartMs: 0,
        scrollDownEndMs: fadeStartMs - 110,
        returnStartMs: fadeStartMs - 90,
        returnEndMs: fadeStartMs - 30
      };

  const count = Math.max(
    MIN_CURSORS,
    Math.min(MAX_CURSORS, cursorCount ?? resolveCursorCount(targets.length, viewportWidth))
  );

  const cursors = Array.from({ length: count }, (_, idx) => {
    const edge = idx % 4;
    const t = (idx + 0.5) / count;
    let startX = 0;
    let startY = 0;
    if (edge === 0) {
      startX = Math.round(viewportWidth * (0.12 + 0.76 * t));
      startY = originY - 28;
    } else if (edge === 1) {
      startX = viewportWidth + 28;
      startY = Math.round(originY + viewportHeight * (0.14 + 0.72 * t));
    } else if (edge === 2) {
      startX = Math.round(viewportWidth * (0.14 + 0.72 * t));
      startY = originY + viewportHeight + 28;
    } else {
      startX = -28;
      startY = Math.round(originY + viewportHeight * (0.14 + 0.72 * t));
    }
    return {
      id: idx,
      name: BUILDER_NAMES[idx % BUILDER_NAMES.length],
      startX,
      startY,
      lastX: startX,
      lastY: startY,
      availableAtMs: isShortMode ? 16 + idx * 14 : 28 + idx * 22,
      tasks: []
    };
  });

  const buildCeilingMs = isScrollable ? scrollTimeline.returnStartMs - 30 : fadeStartMs - 65;
  const scheduledTasks = [];

  // Order targets top-to-bottom across the document; outer boxes (depth 0) always precede nested boxes/media/text
  const kindRank = { box: 0, media: 1, text: 2 };
  const orderedTargets = [...targets].sort((a, b) => {
    const bandA = Math.floor(a.rect.top / 260);
    const bandB = Math.floor(b.rect.top / 260);
    if (bandA !== bandB) return bandA - bandB;
    if (kindRank[a.kind] !== kindRank[b.kind]) return kindRank[a.kind] - kindRank[b.kind];
    const depthDiff = (a.depth || 0) - (b.depth || 0);
    if (depthDiff !== 0) return depthDiff;
    if (Math.abs(a.rect.top - b.rect.top) > 16) return a.rect.top - b.rect.top;
    return a.rect.left - b.rect.left;
  });

  const assignTask = (target, localOrderIdx) => {
    const r = target.rect;
    const isHero = r.top <= viewportHeight * 0.86;
    const arrivalMs = isShortMode ? 30 : estimateCameraArrivalMs(r.top, viewportHeight, scrollTimeline);
    const depthOffset = Math.min(2, target.depth || 0) * (isShortMode ? 32 : isHero ? 55 : 36);
    const kindOffset =
      target.kind === 'box'
        ? depthOffset
        : target.kind === 'media'
          ? (isShortMode ? 45 : isHero ? 75 : 46) + Math.min(1, target.depth || 0) * 20
          : isShortMode
            ? 75
            : isHero
              ? 115
              : 68;
    const preferredMinStartMs = Math.max(
      isShortMode ? 24 : 40,
      arrivalMs + kindOffset + (localOrderIdx % 3) * (isShortMode ? 14 : isHero ? 22 : 14)
    );

    const dur = isShortMode
      ? target.kind === 'box'
        ? Math.round(115 + Math.min(1, (r.width * r.height) / 160000) * 55)
        : target.kind === 'media'
          ? 165
          : Math.round(Math.max(105, Math.min(200, 75 + String(target.text || '').length * 1.4)))
      : target.kind === 'box'
        ? Math.round(150 + Math.min(1, (r.width * r.height) / 160000) * 75)
        : target.kind === 'media'
          ? 220
          : Math.round(Math.max(135, Math.min(280, 95 + String(target.text || '').length * 2.0)));

    // Pick cursor that finishes soonest & is nearest
    let bestCursor = cursors[0];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const c of cursors) {
      const dist = Math.hypot(c.lastX - r.left, c.lastY - r.top);
      const ready = Math.max(c.availableAtMs, preferredMinStartMs);
      const score = ready * 2.2 + dist * 0.08;
      if (score < bestScore) {
        bestScore = score;
        bestCursor = c;
      }
    }

    const travelMs = isShortMode
      ? Math.max(42, Math.min(88, Math.round(Math.hypot(bestCursor.lastX - r.left, bestCursor.lastY - r.top) * 0.08)))
      : Math.max(60, Math.min(120, Math.round(Math.hypot(bestCursor.lastX - r.left, bestCursor.lastY - r.top) * 0.11)));
    let actionStartMs = Math.max(bestCursor.availableAtMs + travelMs, preferredMinStartMs);
    let moveStartMs = Math.max(bestCursor.availableAtMs, actionStartMs - travelMs);
    let actionEndMs = actionStartMs + dur;

    if (actionEndMs > buildCeilingMs) {
      actionEndMs = buildCeilingMs;
      actionStartMs = Math.max(36, actionEndMs - Math.min(dur, isShortMode ? 120 : 165));
      moveStartMs = Math.max(16, actionStartMs - Math.min(travelMs, isShortMode ? 65 : 90));
    }

    const task = {
      id: target.id || `task-${scheduledTasks.length}`,
      cursorId: bestCursor.id,
      kind: target.kind,
      target,
      moveStartMs: Math.round(moveStartMs),
      actionStartMs: Math.round(actionStartMs),
      actionEndMs: Math.round(Math.max(actionStartMs + (isShortMode ? 75 : 95), actionEndMs)),
      fadeInMs: target.kind === 'box' ? (isShortMode ? 120 : 150) : target.kind === 'media' ? 105 : 70
    };

    bestCursor.tasks.push(task);
    bestCursor.availableAtMs = task.actionEndMs + 14;
    bestCursor.lastX =
      target.kind === 'text'
        ? r.left + Math.min(r.width, 160)
        : r.left + r.width;
    bestCursor.lastY =
      target.kind === 'text'
        ? r.top + r.height * 0.55
        : r.top + r.height;

    scheduledTasks.push(task);
  };

  orderedTargets.forEach((target, idx) => assignTask(target, idx));

  const guides = buildAlignmentGuides(targets, {
    viewportWidth,
    viewportHeight,
    documentHeight: safeDocHeight,
    scrollDownEndMs: scrollTimeline.scrollDownEndMs,
    viewportTop: originY,
    mode
  });

  return {
    mode: isShortMode ? 'short' : 'full',
    viewportTop: originY,
    totalDurationMs: safeDuration,
    fadeStartMs,
    fadeOutMs,
    documentHeight: safeDocHeight,
    scrollTimeline,
    cursors: cursors.map(({ id, name, startX, startY, tasks }) => ({
      id,
      name,
      startX,
      startY,
      tasks
    })),
    tasks: scheduledTasks,
    guides
  };
}

/**
 * Compute live cursor pose in document coordinates (x, y, mode, opacity) at `elapsedMs`.
 */
export function evaluateCursorPose(cursor, elapsedMs, fadeStartMs, returnStartMs = null) {
  const tasks = cursor.tasks;
  const cursorExitStart = returnStartMs !== null ? returnStartMs + 120 : fadeStartMs - 240;
  const cursorExitDuration = 280;

  if (!tasks || tasks.length === 0) {
    const drift = easeOutCubic(clamp01(elapsedMs / 1800));
    const fade = elapsedMs > cursorExitStart ? 1 - clamp01((elapsedMs - cursorExitStart) / cursorExitDuration) : 1;
    return {
      x: cursor.startX + (cursor.startX < 0 ? 110 : cursor.startX > 1000 ? -110 : 30) * drift,
      y: cursor.startY + (cursor.startY < 0 ? 90 : cursor.startY > 700 ? -90 : 24) * drift,
      mode: 'pointer',
      opacity: fade * 0.85,
      activeTask: null
    };
  }

  let x = cursor.startX;
  let y = cursor.startY;
  let mode = 'pointer';
  let activeTask = null;

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i];
    const r = task.target.rect;
    const prevX = i === 0
      ? cursor.startX
      : tasks[i - 1].kind === 'text'
        ? tasks[i - 1].target.rect.left + Math.min(tasks[i - 1].target.rect.width, 160)
        : tasks[i - 1].target.rect.left + tasks[i - 1].target.rect.width;
    const prevY = i === 0
      ? cursor.startY
      : tasks[i - 1].kind === 'text'
        ? tasks[i - 1].target.rect.top + tasks[i - 1].target.rect.height * 0.55
        : tasks[i - 1].target.rect.top + tasks[i - 1].target.rect.height;

    const entryX = task.kind === 'text' ? r.left + 4 : r.left;
    const entryY = task.kind === 'text' ? r.top + Math.min(r.height * 0.5, 16) : r.top;

    if (elapsedMs < task.moveStartMs) {
      x = prevX;
      y = prevY;
      mode = 'pointer';
      break;
    }

    if (elapsedMs < task.actionStartMs) {
      const p = easeOutExpo(
        (elapsedMs - task.moveStartMs) / Math.max(1, task.actionStartMs - task.moveStartMs)
      );
      x = prevX + (entryX - prevX) * p;
      y = prevY + (entryY - prevY) * p;
      mode = p > 0.72
        ? task.kind === 'text'
          ? 'ibeam'
          : 'crosshair'
        : 'pointer';
      activeTask = task;
      break;
    }

    if (elapsedMs <= task.actionEndMs) {
      const p = clamp01(
        (elapsedMs - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs)
      );
      if (task.kind === 'box') {
        const dragP = easeOutCubic(p);
        x = r.left + r.width * dragP;
        y = r.top + r.height * dragP;
        mode = 'crosshair';
      } else if (task.kind === 'media') {
        if (p < 0.52) {
          const dragP = easeOutCubic(p / 0.52);
          x = r.left + r.width * dragP;
          y = r.top + r.height * dragP;
          mode = 'crosshair';
        } else {
          const sweepP = easeOutCubic((p - 0.52) / 0.48);
          x = r.left + r.width + 6;
          y = r.top + r.height * sweepP;
          mode = 'pointer';
        }
      } else {
        const typeP = easeOutCubic(p);
        const lines = Math.max(1, Math.round(r.height / Math.max(14, (task.target.fontSize || 15) * 1.35)));
        const lineFloat = typeP * lines;
        const lineIdx = Math.min(lines - 1, Math.floor(lineFloat));
        const lineFrac = lineIdx === lines - 1 ? clamp01(lineFloat - lineIdx) * 0.78 : clamp01(lineFloat - lineIdx);
        const lineH = r.height / lines;
        x = r.left + Math.min(r.width, Math.max(12, r.width * lineFrac));
        y = r.top + lineH * (lineIdx + 0.52);
        mode = 'ibeam';
      }
      activeTask = task;
      break;
    }

    x = task.kind === 'text'
      ? r.left + Math.min(r.width, 160)
      : r.left + r.width;
    y = task.kind === 'text'
      ? r.top + r.height * 0.55
      : r.top + r.height;
    mode = 'pointer';
  }

  let opacity = 1;
  if (elapsedMs < 90) {
    opacity = clamp01(elapsedMs / 90);
  } else if (elapsedMs > cursorExitStart) {
    opacity = 1 - clamp01((elapsedMs - cursorExitStart) / cursorExitDuration);
  }

  return { x, y, mode, opacity, activeTask };
}
