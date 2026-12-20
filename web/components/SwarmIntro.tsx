import React, { useEffect, useRef, useState } from 'react';

export interface SwarmIntroProps {
  /** CSS selector for the root content container to clone, measure & temporarily hide */
  targetSelector?: string;
  /** Optional explicit total duration in ms (auto-scales to page height when omitted) */
  durationMs?: number;
  /** Number of concurrent cursors (clamped to 6–10) */
  cursorCount?: number;
  /** Replay automatically on every browser reload (defaults to true) */
  replayOnReload?: boolean;
  /** sessionStorage key used only when replayOnReload is set to false */
  storageKey?: string;
  /** Force playback even if already played */
  forceReplay?: boolean;
  /** Playback mode: 'auto' uses hard-reload=full / normal-reload=short; 'short' or 'full' forces that mode */
  mode?: 'auto' | 'short' | 'full';
  /** Optional callback invoked once the real page is revealed and interactive */
  onComplete?: (info: { skipped: boolean }) => void;
}

type ColorScheme = 'light' | 'dark';
type TargetKind = 'box' | 'media' | 'text';
type CursorMode = 'pointer' | 'crosshair' | 'ibeam';
type IntroMode = 'full' | 'short';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface CapturedTarget {
  id: string;
  kind: TargetKind;
  priority: number;
  depth: number;
  domNode: HTMLElement;
  rect: RectBox;
  borderRadius: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  fontStyle: string;
  lineHeight: string;
  letterSpacing: string;
  textAlign: string;
  textTransform: string;
  color: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  text?: string;
}

interface ScheduledTask {
  id: string;
  cursorId: number;
  kind: TargetKind;
  target: CapturedTarget;
  moveStartMs: number;
  actionStartMs: number;
  actionEndMs: number;
  fadeInMs: number;
}

interface CursorPlan {
  id: number;
  name: string;
  startX: number;
  startY: number;
  tasks: ScheduledTask[];
}

interface GuidePlan {
  id: string;
  axis: 'x' | 'y';
  pos: number;
  startMs: number;
  endMs: number;
}

interface ScrollTimeline {
  maxScrollY: number;
  scrollDownStartMs: number;
  scrollDownEndMs: number;
  returnStartMs: number;
  returnEndMs: number;
}

interface FallbackReveal {
  domNode: HTMLElement;
  revealAtMs: number;
  done: boolean;
}

interface MonochromePalette {
  scheme: ColorScheme;
  fallbackBg: string;
  cursorFill: string;
  cursorOutline: string;
  pillBg: string;
  pillText: string;
  pillShadow: string;
  boxStroke: string;
  boxFill: string;
  handleFill: string;
  handleStroke: string;
  sizeBadgeBg: string;
  sizeBadgeText: string;
  guideLine: string;
  mediaFrameBg: string;
  mediaScanLine: string;
  caretColor: string;
  textColor: string;
  skipBg: string;
  skipBorder: string;
  skipText: string;
  scrollTrack: string;
  scrollThumb: string;
}

const BUILDER_NAMES = ['Sora', 'Lin', 'Mika', 'Theo', 'Nadia', 'Jules', 'Kai', 'Hana', 'Remi', 'Sato'];
const FADE_OUT_MS = 400;
const SHORT_FADE_OUT_MS = 340;
const QUICK_RELOAD_DURATION_MS = 1650;
const HARD_RELOAD_INTENT_KEY = 'duetoday_hard_reload_intent_v1';
const HAD_SW_KEY = 'duetoday_had_sw_v1';

let playedThisPageLoad = false;
let reloadTrackerInstalled = false;

function installHardReloadTracker() {
  if (reloadTrackerInstalled || typeof window === 'undefined') return;
  reloadTrackerInstalled = true;
  window.addEventListener(
    'keydown',
    (e) => {
      const key = String(e.key || '');
      const isHardReloadKey =
        ((e.metaKey || e.ctrlKey) && e.shiftKey && key.toLowerCase() === 'r') ||
        ((e.ctrlKey || e.shiftKey) && key === 'F5');
      if (isHardReloadKey) {
        try {
          sessionStorage.setItem(HARD_RELOAD_INTENT_KEY, String(Date.now()));
        } catch {
          // Ignore storage errors
        }
      }
    },
    { capture: true, passive: true }
  );
  const recordSw = () => {
    try {
      if (navigator.serviceWorker?.controller) {
        sessionStorage.setItem(HAD_SW_KEY, '1');
      }
    } catch {
      // Ignore SW access errors
    }
  };
  recordSw();
  try {
    navigator.serviceWorker?.addEventListener?.('controllerchange', recordSw);
  } catch {
    // Ignore
  }
}

function detectReloadIntroMode(storageKey: string, forceReplay: boolean): IntroMode | 'none' {
  const params = new URLSearchParams(window.location.search);
  const introParam = (params.get('intro') || '').trim().toLowerCase();
  if (introParam === 'full' || params.get('hardReload') === '1' || params.get('swarm') === '1') {
    return 'full';
  }
  if (introParam === 'short') return 'short';

  const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
  const navType = nav?.type || (performance.navigation?.type === 1 ? 'reload' : 'navigate');

  if (navType === 'back_forward' && !forceReplay) return 'none';

  let hadHardShortcut = false;
  try {
    const rawTs = sessionStorage.getItem(HARD_RELOAD_INTENT_KEY);
    if (rawTs) {
      sessionStorage.removeItem(HARD_RELOAD_INTENT_KEY);
      hadHardShortcut = Date.now() - Number(rawTs) <= 10000;
    }
  } catch {
    // Ignore
  }

  let hadSwPrev = false;
  let seenSession = false;
  try {
    hadSwPrev = sessionStorage.getItem(HAD_SW_KEY) === '1';
    seenSession = sessionStorage.getItem(storageKey) === '1';
  } catch {
    // Ignore
  }
  const hasSwNow = Boolean(navigator.serviceWorker?.controller);

  if (navType === 'reload') {
    if (hadHardShortcut) return 'full';
    if (hadSwPrev && !hasSwNow) return 'full';

    const docStatus = (nav as (PerformanceNavigationTiming & { responseStatus?: number }) | undefined)?.responseStatus;
    const docCachedOr304 =
      docStatus === 304 ||
      (typeof nav?.transferSize === 'number' && nav.transferSize === 0) ||
      (typeof nav?.transferSize === 'number' &&
        typeof nav?.encodedBodySize === 'number' &&
        nav.encodedBodySize > 0 &&
        nav.transferSize < nav.encodedBodySize * 0.75);
    if (docCachedOr304) return 'short';

    const origin = window.location.origin;
    const staticEntries = (performance.getEntriesByType?.('resource') as PerformanceResourceTiming[] | undefined || []).filter(
      (r) => r.name.startsWith(origin) && /\.(css|js|mjs|svg)(\?|$)/i.test(r.name)
    );
    if (staticEntries.length >= 2) {
      const allBypassedCache = staticEntries.every((r) => {
        const status = (r as PerformanceResourceTiming & { responseStatus?: number }).responseStatus || 0;
        if (status === 304) return false;
        if (r.transferSize === 0 && (r.decodedBodySize > 0 || r.encodedBodySize > 0)) return false;
        if (r.transferSize > 0 && r.encodedBodySize > 0 && r.transferSize < r.encodedBodySize * 0.75) return false;
        return r.transferSize > 0 && (r.encodedBodySize === 0 || r.transferSize >= r.encodedBodySize * 0.85);
      });
      if (allBypassedCache) return 'full';
    }
    return 'short';
  }

  if (forceReplay) return 'full';
  return seenSession ? 'short' : 'full';
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number): number => {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};
const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
const easeOutExpo = (t: number): number => {
  const u = clamp01(t);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
};

function detectActiveTheme(): ColorScheme {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 'light';
  const html = document.documentElement;
  const body = document.body;

  if (html.classList.contains('dark') || body.classList.contains('dark')) return 'dark';
  if (html.classList.contains('light') || body.classList.contains('light')) return 'light';

  const dataTheme = (html.getAttribute('data-theme') || body.getAttribute('data-theme') || '').toLowerCase();
  if (dataTheme === 'dark') return 'dark';
  if (dataTheme === 'light') return 'light';

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getPalette(scheme: ColorScheme): MonochromePalette {
  if (scheme === 'dark') {
    return {
      scheme: 'dark',
      fallbackBg: '#030305',
      cursorFill: '#FFFFFF',
      cursorOutline: '#000000',
      pillBg: '#FFFFFF',
      pillText: '#000000',
      pillShadow: '0 2px 8px rgba(0, 0, 0, 0.55)',
      boxStroke: 'rgba(255, 255, 255, 0.48)',
      boxFill: 'rgba(255, 255, 255, 0.045)',
      handleFill: '#050507',
      handleStroke: '#FFFFFF',
      sizeBadgeBg: '#FFFFFF',
      sizeBadgeText: '#000000',
      guideLine: 'rgba(255, 255, 255, 0.16)',
      mediaFrameBg: 'rgba(255, 255, 255, 0.05)',
      mediaScanLine: 'rgba(255, 255, 255, 0.68)',
      caretColor: '#FFFFFF',
      textColor: '#F4F4F6',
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
    mediaFrameBg: 'rgba(14, 14, 18, 0.045)',
    mediaScanLine: 'rgba(14, 14, 18, 0.55)',
    caretColor: '#0E0E12',
    textColor: '#0E0E12',
    skipBg: 'rgba(255, 255, 255, 0.86)',
    skipBorder: 'rgba(14, 14, 18, 0.20)',
    skipText: '#0E0E12',
    scrollTrack: 'rgba(14, 14, 18, 0.08)',
    scrollThumb: 'rgba(14, 14, 18, 0.45)'
  };
}

const CRUISE_RAMP = 0.14;
const CRUISE_RAMP_POS = CRUISE_RAMP / (2 * (1 - CRUISE_RAMP));

function easeCruiseScroll(t: number): number {
  const u = clamp01(t);
  if (u <= CRUISE_RAMP) return (u * u) / (2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  if (u >= 1 - CRUISE_RAMP) {
    const v = 1 - u;
    return 1 - (v * v) / (2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  }
  return (u - CRUISE_RAMP / 2) / (1 - CRUISE_RAMP);
}

function invertCruiseScroll(ratio: number): number {
  const p = clamp01(ratio);
  if (p <= CRUISE_RAMP_POS) return Math.sqrt(p * 2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  if (p >= 1 - CRUISE_RAMP_POS) return 1 - Math.sqrt((1 - p) * 2 * CRUISE_RAMP * (1 - CRUISE_RAMP));
  return p * (1 - CRUISE_RAMP) + CRUISE_RAMP / 2;
}

function evaluateScrollCamera(timeline: ScrollTimeline, elapsedMs: number) {
  const { maxScrollY, scrollDownStartMs, scrollDownEndMs, returnStartMs, returnEndMs } = timeline;
  if (maxScrollY <= 2) return { y: 0, phase: 'static', progress: 0 };
  if (elapsedMs <= scrollDownStartMs) return { y: 0, phase: 'hero', progress: 0 };
  if (elapsedMs < scrollDownEndMs) {
    const t = clamp01((elapsedMs - scrollDownStartMs) / Math.max(1, scrollDownEndMs - scrollDownStartMs));
    const eased = easeCruiseScroll(t);
    return { y: maxScrollY * eased, phase: 'scrolling-down', progress: eased };
  }
  if (elapsedMs < returnStartMs) return { y: maxScrollY, phase: 'bottom-settle', progress: 1 };
  if (elapsedMs < returnEndMs) {
    const t = clamp01((elapsedMs - returnStartMs) / Math.max(1, returnEndMs - returnStartMs));
    const eased = 1 - easeInOutCubic(t);
    return { y: maxScrollY * eased, phase: 'returning-top', progress: eased };
  }
  return { y: 0, phase: 'returned-top', progress: 0 };
}

function estimateCameraArrivalMs(docY: number, vh: number, timeline: ScrollTimeline): number {
  if (timeline.maxScrollY <= 2 || docY <= vh * 0.86) return 55;
  const desiredY = Math.max(0, Math.min(timeline.maxScrollY, docY - vh * 0.94));
  const ratio = clamp01(desiredY / Math.max(1, timeline.maxScrollY));
  const invT = invertCruiseScroll(ratio);
  return Math.round(timeline.scrollDownStartMs + invT * (timeline.scrollDownEndMs - timeline.scrollDownStartMs));
}

function sanitizeClonedPage(sourceRoot: HTMLElement): HTMLDivElement {
  const host = document.createElement('div');
  host.className = 'swarm-page-clone';
  host.setAttribute('aria-hidden', 'true');
  const cloned = sourceRoot.cloneNode(true) as HTMLElement;
  while (cloned.firstChild) {
    host.appendChild(cloned.firstChild);
  }
  host.querySelectorAll('.landing-nav-panel, .mobile-sticky-cta, .skip-link, script, noscript').forEach((n) => n.remove());
  host.querySelectorAll('*').forEach((n) => {
    const el = n as HTMLElement;
    if (el.hasAttribute('id')) el.removeAttribute('id');
    if (el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.classList?.remove('sr-pending');
    if (el.classList?.contains('scroll-reveal')) {
      el.style.opacity = '';
      el.style.transform = '';
    }
  });
  return host;
}

function captureClonedElements(
  cloneHost: HTMLElement,
  worldEl: HTMLElement,
  mode: IntroMode = 'full',
  viewportTop = 0
) {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const isCompact = vw < 768;
  const isShortMode = mode === 'short';
  const originY = isShortMode ? Math.max(0, Math.round(viewportTop || 0)) : 0;
  const worldRect = worldEl.getBoundingClientRect();
  const cloneRect = cloneHost.getBoundingClientRect();
  const docHeight = Math.max(vh, Math.ceil(cloneRect.height), Math.ceil(cloneHost.scrollHeight));

  const seen = new Set<Element>();
  const boxNodes = new Set<Element>();
  const raw: CapturedTarget[] = [];
  let idx = 0;

  const push = (el: Element, kind: TargetKind, priority: number, extra: Partial<CapturedTarget> = {}) => {
    if (seen.has(el)) return null;
    const htmlEl = el as HTMLElement;
    const r = htmlEl.getBoundingClientRect();
    if (r.width < 14 || r.height < 10) return null;
    const docLeft = r.left - worldRect.left;
    const docTop = r.top - worldRect.top;
    if (docLeft + r.width <= 0 || docLeft >= vw) return null;
    if (isShortMode) {
      if (docTop + r.height < originY + 4 || docTop >= originY + vh - 12) return null;
    } else if (docTop + r.height <= 0 || docTop >= docHeight + 24) {
      return null;
    }
    if (kind === 'box' && r.width >= vw * 0.98 && r.height >= vh * 0.94) return null;

    const cs = window.getComputedStyle(htmlEl);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;

    seen.add(htmlEl);
    const item: CapturedTarget = {
      id: `swarm-${kind}-${idx++}`,
      kind,
      priority,
      depth: 0,
      domNode: htmlEl,
      rect: { left: docLeft, top: docTop, width: r.width, height: r.height },
      borderRadius: cs.borderRadius || '0px',
      fontFamily: cs.fontFamily || 'inherit',
      fontSize: parseFloat(cs.fontSize) || 15,
      fontWeight: cs.fontWeight || '500',
      fontStyle: cs.fontStyle || 'normal',
      lineHeight: cs.lineHeight || '1.35',
      letterSpacing: cs.letterSpacing || 'normal',
      textAlign: cs.textAlign || 'left',
      textTransform: cs.textTransform || 'none',
      color: cs.color || '',
      paddingTop: cs.paddingTop || '0px',
      paddingRight: cs.paddingRight || '0px',
      paddingBottom: cs.paddingBottom || '0px',
      paddingLeft: cs.paddingLeft || '0px',
      ...extra
    };
    raw.push(item);
    return item;
  };

  cloneHost
    .querySelectorAll(
      'header, footer, article, details, [class*="card"], [class*="hero-preview"], [class*="mini-"], [class*="trust-strip"], [class*="trust-banner"], [class*="showcase-node"], [class*="workflow-step"], [class*="canvas-step-row"], [class*="proof-col"], [class*="btn-primary"], [class*="btn-secondary"], [class*="hero-btn"]'
    )
    .forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const prio = tag === 'header' || tag === 'footer' ? 98 : tag === 'article' ? 94 : 88;
      const item = push(el, 'box', prio);
      if (item) boxNodes.add(el);
    });

  for (const item of raw) {
    let depth = 0;
    let cur = item.domNode.parentElement;
    while (cur) {
      if (boxNodes.has(cur)) depth += 1;
      cur = cur.parentElement;
    }
    item.depth = depth;
  }

  cloneHost.querySelectorAll('img, picture, figure, [class*="icon-box"], [class*="brand-icon"], [class*="mini-bar"]').forEach((el) => {
    const item = push(el, 'media', el.tagName === 'IMG' ? 96 : 88);
    if (item) {
      let depth = 0;
      let cur = item.domNode.parentElement;
      while (cur) {
        if (boxNodes.has(cur)) depth += 1;
        cur = cur.parentElement;
      }
      item.depth = depth;
    }
  });

  cloneHost.querySelectorAll('h1, h2, h3, summary > span:first-child, p, nav a, .brand-name, .landing-nav-link-label').forEach((el) => {
    if (el.querySelector('button, svg, img')) return;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) return;
    const tag = el.tagName.toLowerCase();
    const prio = tag === 'h1' ? 100 : tag === 'h2' ? 96 : tag === 'h3' ? 92 : tag === 'p' ? 80 : 86;
    push(el, 'text', prio, { text: text.length > 220 ? `${text.slice(0, 217)}…` : text });
  });

  const bandHeight = Math.max(520, Math.round(vh * 0.85));
  const totalCap = isShortMode ? (isCompact ? 12 : 18) : isCompact ? 58 : 96;
  const maxBox = isShortMode ? (isCompact ? 4 : 6) : isCompact ? 5 : 7;
  const maxMedia = isCompact ? 2 : 2;
  const maxText = isShortMode ? (isCompact ? 4 : 6) : isCompact ? 5 : 6;

  const dedupe = (list: CapturedTarget[], tol: number) => {
    const out: CapturedTarget[] = [];
    for (const item of list) {
      const dup = out.some(
        (e) =>
          Math.abs(e.rect.left - item.rect.left) <= tol &&
          Math.abs(e.rect.top - item.rect.top) <= tol &&
          Math.abs(e.rect.width - item.rect.width) <= tol &&
          Math.abs(e.rect.height - item.rect.height) <= tol
      );
      if (!dup) out.push(item);
    }
    return out;
  };

  const order = (a: CapturedTarget, b: CapturedTarget) =>
    b.priority - a.priority || a.rect.top - b.rect.top || a.rect.left - b.rect.left;

  const bands = new Map<number, { box: CapturedTarget[]; media: CapturedTarget[]; text: CapturedTarget[] }>();
  for (const item of raw) {
    const bIdx = Math.max(0, Math.floor((item.rect.top - originY) / bandHeight));
    if (!bands.has(bIdx)) bands.set(bIdx, { box: [], media: [], text: [] });
    bands.get(bIdx)![item.kind].push(item);
  }

  const targets: CapturedTarget[] = [];
  for (const bIdx of Array.from(bands.keys()).sort((a, b) => a - b)) {
    const b = bands.get(bIdx)!;
    const bonus = bIdx === 0 ? 1.45 : 1;
    targets.push(
      ...dedupe(b.box.sort(order), 8).slice(0, Math.round(maxBox * bonus)),
      ...dedupe(b.media.sort(order), 6).slice(0, Math.round(maxMedia * bonus)),
      ...dedupe(b.text.sort(order), 5).slice(0, Math.round(maxText * bonus))
    );
    if (targets.length >= totalCap) break;
  }

  const finalTargets = targets.slice(0, totalCap);
  const selectedNodes = new Set(finalTargets.map((t) => t.domNode));
  const fallbackBlocks: Array<{ domNode: HTMLElement; docTop: number }> = [];
  cloneHost.querySelectorAll('header, footer, section > div, article, details').forEach((el) => {
    const htmlEl = el as HTMLElement;
    let cur: HTMLElement | null = htmlEl;
    while (cur && cur !== cloneHost) {
      if (selectedNodes.has(cur)) return;
      cur = cur.parentElement;
    }
    for (const selNode of selectedNodes) {
      if (htmlEl.contains(selNode)) return;
    }
    const r = htmlEl.getBoundingClientRect();
    const docTop = r.top - worldRect.top;
    if (isShortMode && (docTop + r.height < originY || docTop >= originY + vh)) return;
    if (r.width >= 16 && r.height >= 16) {
      fallbackBlocks.push({ domNode: htmlEl, docTop });
    }
  });

  return { targets: finalTargets, docHeight, fallbackBlocks };
}

function buildFullPagePlan(
  targets: CapturedTarget[],
  vw: number,
  vh: number,
  docHeight: number,
  requestedDuration?: number,
  requestedCursors?: number,
  mode: IntroMode = 'full',
  viewportTop = 0
) {
  const isShortMode = mode === 'short';
  const originY = isShortMode ? Math.max(0, Math.round(viewportTop || 0)) : 0;
  const maxScrollY = isShortMode ? 0 : Math.max(0, docHeight - vh);
  const isScrollable = !isShortMode && maxScrollY > 80;
  const autoDuration = isShortMode
    ? QUICK_RELOAD_DURATION_MS
    : isScrollable
      ? Math.max(5200, Math.min(6600, Math.round(4500 + (maxScrollY / Math.max(1, vh)) * 360)))
      : 3200;
  const minDur = isShortMode ? 1200 : 2500;
  const safeDuration = Math.max(minDur, Math.min(7200, requestedDuration ?? autoDuration));
  const fadeOutMs = isShortMode ? SHORT_FADE_OUT_MS : FADE_OUT_MS;
  const fadeStartMs = safeDuration - fadeOutMs;

  const scrollTimeline: ScrollTimeline = isScrollable
    ? {
        maxScrollY,
        scrollDownStartMs: Math.round(safeDuration * 0.19),
        scrollDownEndMs: Math.round(safeDuration * 0.76),
        returnStartMs: Math.round(safeDuration * 0.80),
        returnEndMs: Math.round(fadeStartMs - 60)
      }
    : {
        maxScrollY: 0,
        scrollDownStartMs: 0,
        scrollDownEndMs: fadeStartMs - 110,
        returnStartMs: fadeStartMs - 90,
        returnEndMs: fadeStartMs - 30
      };

  const autoCursors = vw < 640 ? 6 : targets.length >= 55 ? 9 : targets.length >= 32 ? 8 : 7;
  const count = Math.max(6, Math.min(10, requestedCursors ?? autoCursors));
  const buildCeilingMs = isScrollable ? scrollTimeline.returnStartMs - 40 : fadeStartMs - 65;

  const cursors = Array.from({ length: count }, (_, idx) => {
    const edge = idx % 4;
    const t = (idx + 0.5) / count;
    const startX = edge === 0 || edge === 2 ? Math.round(vw * (0.12 + 0.76 * t)) : edge === 1 ? vw + 28 : -28;
    const startY =
      edge === 1 || edge === 3
        ? Math.round(originY + vh * (0.14 + 0.72 * t))
        : edge === 0
          ? originY - 28
          : originY + vh + 28;
    return {
      id: idx,
      name: BUILDER_NAMES[idx % BUILDER_NAMES.length],
      startX,
      startY,
      lastX: startX,
      lastY: startY,
      availableAtMs: isShortMode ? 16 + idx * 14 : 30 + idx * 24,
      tasks: [] as ScheduledTask[]
    };
  });

  const kindRank: Record<TargetKind, number> = { box: 0, media: 1, text: 2 };
  const ordered = [...targets].sort((a, b) => {
    const bandA = Math.floor(a.rect.top / 260);
    const bandB = Math.floor(b.rect.top / 260);
    if (bandA !== bandB) return bandA - bandB;
    if (kindRank[a.kind] !== kindRank[b.kind]) return kindRank[a.kind] - kindRank[b.kind];
    if (a.depth !== b.depth) return a.depth - b.depth;
    if (Math.abs(a.rect.top - b.rect.top) > 16) return a.rect.top - b.rect.top;
    return a.rect.left - b.rect.left;
  });

  const tasks: ScheduledTask[] = [];
  ordered.forEach((target, idx) => {
    const r = target.rect;
    const isHero = r.top <= vh * 0.86;
    const arrivalMs = estimateCameraArrivalMs(r.top, vh, scrollTimeline);
    const depthOffset = Math.min(2, target.depth) * (isHero ? 55 : 36);
    const kindOffset =
      target.kind === 'box'
        ? depthOffset
        : target.kind === 'media'
          ? (isHero ? 75 : 46)
          : isHero
            ? 115
            : 68;
    const preferredStart = Math.max(40, arrivalMs + kindOffset + (idx % 3) * (isHero ? 22 : 14));
    const dur =
      target.kind === 'box'
        ? Math.round(150 + Math.min(1, (r.width * r.height) / 160000) * 75)
        : target.kind === 'media'
          ? 220
          : Math.round(Math.max(135, Math.min(280, 95 + (target.text?.length || 0) * 2.0)));

    let best = cursors[0];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const c of cursors) {
      const dist = Math.hypot(c.lastX - r.left, c.lastY - r.top);
      const score = Math.max(c.availableAtMs, preferredStart) * 2.2 + dist * 0.08;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    const travel = Math.max(60, Math.min(120, Math.round(Math.hypot(best.lastX - r.left, best.lastY - r.top) * 0.11)));
    let actionStartMs = Math.max(best.availableAtMs + travel, preferredStart);
    let moveStartMs = Math.max(best.availableAtMs, actionStartMs - travel);
    let actionEndMs = actionStartMs + dur;

    if (actionEndMs > buildCeilingMs) {
      actionEndMs = buildCeilingMs;
      actionStartMs = Math.max(55, actionEndMs - Math.min(dur, 165));
      moveStartMs = Math.max(20, actionStartMs - Math.min(travel, 90));
    }

    const task: ScheduledTask = {
      id: target.id,
      cursorId: best.id,
      kind: target.kind,
      target,
      moveStartMs: Math.round(moveStartMs),
      actionStartMs: Math.round(actionStartMs),
      actionEndMs: Math.round(Math.max(actionStartMs + 95, actionEndMs)),
      fadeInMs: target.kind === 'box' ? 150 : target.kind === 'media' ? 120 : 80
    };
    best.tasks.push(task);
    best.availableAtMs = task.actionEndMs + 14;
    best.lastX = target.kind === 'text' ? r.left + Math.min(r.width, 160) : r.left + r.width;
    best.lastY = target.kind === 'text' ? r.top + r.height * 0.55 : r.top + r.height;
    tasks.push(task);
  });

  const guides: GuidePlan[] = [];
  const xs = Array.from(new Set(targets.filter((t) => t.kind === 'box').map((t) => Math.round(t.rect.left)))).slice(0, 4);
  const ys = Array.from(new Set(targets.filter((t) => t.kind === 'box').map((t) => Math.round(t.rect.top)))).slice(0, 12);
  xs.forEach((pos, i) => guides.push({ id: `gx-${i}`, axis: 'x', pos, startMs: 40 + i * 55, endMs: scrollTimeline.scrollDownEndMs + 220 }));
  ys.forEach((pos, i) => {
    const startMs = Math.round(60 + clamp01(pos / Math.max(1, docHeight)) * (scrollTimeline.scrollDownEndMs * 0.72));
    guides.push({ id: `gy-${i}`, axis: 'y', pos, startMs, endMs: Math.min(scrollTimeline.scrollDownEndMs + 320, startMs + 1450) });
  });

  return {
    mode,
    viewportTop: originY,
    totalDurationMs: safeDuration,
    fadeStartMs,
    fadeOutMs,
    docHeight,
    scrollTimeline,
    cursors: cursors.map(({ id, name, startX, startY, tasks: cTasks }): CursorPlan => ({
      id,
      name,
      startX,
      startY,
      tasks: cTasks
    })),
    tasks,
    guides
  };
}

function CursorGlyph({ mode, palette }: { mode: CursorMode; palette: MonochromePalette }) {
  if (mode === 'crosshair') {
    return (
      <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-10px, -10px)' }}>
        <line x1="12" y1="3" x2="12" y2="21" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <line x1="3" y1="12" x2="21" y2="12" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <line x1="12" y1="3" x2="12" y2="21" stroke={palette.cursorFill} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="3" y1="12" x2="21" y2="12" stroke={palette.cursorFill} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (mode === 'ibeam') {
    return (
      <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-10px, -10px)' }}>
        <path d="M8 4 H16 M12 4 V20 M8 20 H16" fill="none" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <path d="M8 4 H16 M12 4 V20 M8 20 H16" fill="none" stroke={palette.cursorFill} strokeWidth="1.55" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-4px, -3px)' }}>
      <path
        d="M4.5 3.2 L4.5 18.8 L8.9 14.7 L12.2 21.1 L14.6 19.9 L11.4 13.6 L17.4 13.6 Z"
        fill={palette.cursorFill}
        stroke={palette.cursorOutline}
        strokeWidth="1.25"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

export const SwarmIntro: React.FC<SwarmIntroProps> = ({
  targetSelector = '#app-root, main, #root',
  durationMs,
  cursorCount,
  replayOnReload = true,
  storageKey = 'duetoday_swarm_intro_seen_v1',
  forceReplay = false,
  mode = 'auto',
  onComplete
}) => {
  const [phase, setPhase] = useState<'idle' | 'mounting' | 'playing' | 'fading' | 'done'>('idle');
  const [introMode, setIntroMode] = useState<IntroMode>('full');
  const [palette, setPalette] = useState<MonochromePalette>(() => getPalette('dark'));
  const [bgColor, setBgColor] = useState<string>('#030305');
  const [plan, setPlan] = useState<ReturnType<typeof buildFullPagePlan> | null>(null);

  const worldRef = useRef<HTMLDivElement | null>(null);
  const cloneMountRef = useRef<HTMLDivElement | null>(null);
  const scrollThumbRef = useRef<HTMLDivElement | null>(null);
  const guideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const taskRefs = useRef<(HTMLDivElement | null)[]>([]);
  const badgeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const scanRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textSpanRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const caretRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cursorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cursorGlyphWrapRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const targetRootRef = useRef<HTMLElement | null>(null);
  const fallbacksRef = useRef<FallbackReveal[]>([]);
  const prevOverflowRef = useRef<string>('');
  const startScrollYRef = useRef<number>(0);
  const completedRef = useRef(false);

  const restorePage = () => {
    document.body.style.overflow = prevOverflowRef.current;
    if (targetRootRef.current) {
      targetRootRef.current.style.visibility = '';
    }
  };

  const revealLivePage = (skipped: boolean) => {
    if (completedRef.current) return;
    restorePage();
    if (skipped) {
      completedRef.current = true;
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }
    const fadeMs = introMode === 'short' ? SHORT_FADE_OUT_MS : FADE_OUT_MS;
    setPhase('fading');
    window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      setPhase('done');
      onComplete?.({ skipped: false });
    }, fadeMs + 40);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    installHardReloadTracker();

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const params = new URLSearchParams(window.location.search);
    const seenSession =
      !replayOnReload &&
      !forceReplay &&
      params.get('swarm') !== '1' &&
      (() => {
        try {
          return sessionStorage.getItem(storageKey) === '1';
        } catch {
          return false;
        }
      })();

    const skipForSpaMemory = !forceReplay && params.get('swarm') !== '1' && playedThisPageLoad;

    if (reducedMotion || seenSession || skipForSpaMemory || params.get('autostart') === '1' || params.get('skipIntro') === '1') {
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }

    const resolvedMode =
      mode === 'short' || mode === 'full' ? mode : detectReloadIntroMode(storageKey, forceReplay);
    if (resolvedMode === 'none') {
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }

    const root = (document.querySelector(targetSelector) as HTMLElement | null) || document.body;
    targetRootRef.current = root;

    const scheme = detectActiveTheme();
    const activePalette = getPalette(scheme);
    const computedBg = window.getComputedStyle(document.body).backgroundColor;
    const resolvedBg =
      computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
        ? computedBg
        : activePalette.fallbackBg;

    const initialScrollY = resolvedMode === 'short' ? Math.max(0, Math.round(window.scrollY || 0)) : 0;
    startScrollYRef.current = initialScrollY;
    if (resolvedMode === 'full' && mode === 'auto' && (window.scrollY || 0) !== 0) {
      window.scrollTo(0, 0);
    }
    prevOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage errors
    }

    playedThisPageLoad = true;
    setIntroMode(resolvedMode);
    setPalette(activePalette);
    setBgColor(resolvedBg);
    setPhase('mounting');

    return () => {
      restorePage();
    };
  }, [targetSelector, replayOnReload, storageKey, forceReplay, mode]);

  useEffect(() => {
    if (phase !== 'mounting' || !worldRef.current || !cloneMountRef.current || !targetRootRef.current) return;

    const cloneHost = sanitizeClonedPage(targetRootRef.current);
    cloneMountRef.current.replaceChildren(cloneHost);

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const startScrollY = startScrollYRef.current;
    if (startScrollY > 0) {
      worldRef.current.style.transform = `translate3d(0, ${(-startScrollY).toFixed(1)}px, 0)`;
    }
    const { targets, docHeight, fallbackBlocks } = captureClonedElements(
      cloneHost,
      worldRef.current,
      introMode,
      startScrollY
    );

    if (!targets.length) {
      revealLivePage(true);
      return;
    }

    const builtPlan = buildFullPagePlan(
      targets,
      vw,
      vh,
      docHeight,
      durationMs,
      cursorCount,
      introMode,
      startScrollY
    );

    builtPlan.tasks.forEach((task) => {
      const node = task.target.domNode;
      if (task.kind === 'box') {
        node.style.opacity = '0';
      } else if (task.kind === 'media') {
        node.style.opacity = '0';
        node.style.clipPath = 'inset(0 0 100% 0)';
      } else {
        node.style.visibility = 'hidden';
      }
    });

    fallbacksRef.current = fallbackBlocks.map((fb) => {
      fb.domNode.style.opacity = '0';
      return {
        domNode: fb.domNode,
        revealAtMs:
          introMode === 'short'
            ? 80
            : estimateCameraArrivalMs(fb.docTop, vh, builtPlan.scrollTimeline) + 80,
        done: false
      };
    });

    targetRootRef.current.style.visibility = 'hidden';
    setPlan(builtPlan);
    setPhase('playing');
  }, [phase, durationMs, cursorCount, introMode]);

  useEffect(() => {
    if (phase !== 'playing' || !plan) return;

    const springs = plan.cursors.map((c) => ({ x: c.startX, y: c.startY, vx: 0, vy: 0 }));
    const activeModes: CursorMode[] = plan.cursors.map(() => 'pointer');
    const settledTasks = new Array<boolean>(plan.tasks.length).fill(false);
    const vh = window.innerHeight || 800;
    const thumbHeightPct = Math.max(8, Math.min(45, Math.round((vh / Math.max(1, plan.docHeight)) * 100)));

    let rafId = 0;
    let elapsed = 0;
    let lastTs = 0;
    let triggeredFade = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        revealLivePage(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const frame = (ts: number) => {
      if (completedRef.current) return;
      let deltaMs = 0;
      if (lastTs) {
        deltaMs = Math.min(48, Math.max(0, ts - lastTs));
        elapsed += deltaMs;
      }
      lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (deltaMs || 16) / 1000));

      const camera = evaluateScrollCamera(plan.scrollTimeline, elapsed);
      const renderCameraY = plan.mode === 'short' ? plan.viewportTop : camera.y;
      if (worldRef.current) {
        worldRef.current.style.transform = `translate3d(0, ${(-renderCameraY).toFixed(1)}px, 0)`;
      }
      if (scrollThumbRef.current && plan.scrollTimeline.maxScrollY > 0) {
        scrollThumbRef.current.style.top = `${(camera.progress * (100 - thumbHeightPct)).toFixed(2)}%`;
      }

      for (const fb of fallbacksRef.current) {
        if (fb.done) continue;
        if (elapsed >= fb.revealAtMs) {
          const p = easeOutCubic(clamp01((elapsed - fb.revealAtMs) / 220));
          fb.domNode.style.opacity = p.toFixed(3);
          if (p >= 1) fb.done = true;
        }
      }

      plan.guides.forEach((g, idx) => {
        const node = guideRefs.current[idx];
        if (!node) return;
        if (elapsed < g.startMs || elapsed > g.endMs) {
          node.style.opacity = '0';
          return;
        }
        const enter = easeOutCubic((elapsed - g.startMs) / 240);
        const exit = elapsed > g.endMs - 240 ? 1 - clamp01((elapsed - (g.endMs - 240)) / 240) : 1;
        node.style.opacity = (enter * exit).toFixed(3);
        node.style.transform = g.axis === 'x' ? `scaleY(${enter.toFixed(3)})` : `scaleX(${enter.toFixed(3)})`;
      });

      plan.tasks.forEach((task, idx) => {
        if (settledTasks[idx]) return;
        const node = taskRefs.current[idx];
        if (!node) return;
        if (elapsed < task.actionStartMs) {
          node.style.opacity = '0';
          return;
        }
        const p = clamp01((elapsed - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs));
        const r = task.target.rect;
        const domNode = task.target.domNode;

        if (task.kind === 'box') {
          const drag = easeOutCubic(p);
          const w = Math.max(2, Math.round(r.width * drag));
          const h = Math.max(2, Math.round(r.height * drag));
          node.style.width = `${w}px`;
          node.style.height = `${h}px`;
          const badge = badgeRefs.current[idx];
          if (badge) badge.textContent = `${w} × ${h}`;
          const doneMs = elapsed - task.actionEndMs;
          if (doneMs >= 0) {
            const fp = easeOutCubic(clamp01(doneMs / task.fadeInMs));
            domNode.style.opacity = fp.toFixed(3);
            node.style.opacity = Math.max(0, 1 - fp * 1.25).toFixed(3);
            if (badge) badge.style.opacity = Math.max(0, 1 - fp * 1.6).toFixed(3);
            if (fp >= 1) {
              domNode.style.opacity = '1';
              node.style.opacity = '0';
              settledTasks[idx] = true;
            }
          } else {
            node.style.opacity = '1';
            if (badge) badge.style.opacity = '1';
          }
        } else if (task.kind === 'media') {
          const badge = badgeRefs.current[idx];
          const scan = scanRefs.current[idx];
          if (p < 0.52) {
            const drag = easeOutCubic(p / 0.52);
            const w = Math.max(2, Math.round(r.width * drag));
            const h = Math.max(2, Math.round(r.height * drag));
            node.style.opacity = '1';
            node.style.width = `${w}px`;
            node.style.height = `${h}px`;
            if (badge) {
              badge.textContent = `${w} × ${h}`;
              badge.style.opacity = '1';
            }
            domNode.style.opacity = '0';
            domNode.style.clipPath = 'inset(0 0 100% 0)';
            if (scan) scan.style.opacity = '0';
          } else {
            const sweep = easeOutCubic((p - 0.52) / 0.48);
            node.style.width = `${Math.round(r.width)}px`;
            node.style.height = `${Math.round(r.height)}px`;
            if (badge) badge.style.opacity = Math.max(0, 1 - sweep * 2.2).toFixed(3);
            const remainPct = Math.max(0, Math.round((1 - sweep) * 100));
            domNode.style.opacity = '1';
            domNode.style.clipPath = remainPct > 0 ? `inset(0 0 ${remainPct}% 0)` : '';
            if (scan) {
              scan.style.opacity = sweep < 0.98 ? '1' : '0';
              scan.style.transform = `translate3d(0, ${Math.round(r.height * sweep)}px, 0)`;
            }
            node.style.opacity = Math.max(0, 1 - Math.max(0, (sweep - 0.72) / 0.28)).toFixed(3);
            if (sweep >= 0.99) {
              domNode.style.opacity = '1';
              domNode.style.clipPath = '';
              node.style.opacity = '0';
              settledTasks[idx] = true;
            }
          }
        } else {
          const text = task.target.text || '';
          const chars = Math.min(text.length, Math.max(1, Math.ceil(text.length * easeOutCubic(p))));
          const span = textSpanRefs.current[idx];
          const caret = caretRefs.current[idx];
          if (elapsed <= task.actionEndMs + 45) {
            node.style.opacity = '1';
            if (span && span.textContent?.length !== chars) {
              span.textContent = text.slice(0, chars);
            }
            if (caret) caret.style.opacity = '1';
          } else {
            domNode.style.visibility = 'visible';
            node.style.opacity = '0';
            if (caret) caret.style.opacity = '0';
            settledTasks[idx] = true;
          }
        }
      });

      const cursorExitStart = plan.scrollTimeline.returnStartMs + 120;
      plan.cursors.forEach((cursor, idx) => {
        const node = cursorRefs.current[idx];
        if (!node) return;
        let tx = cursor.startX;
        let ty = cursor.startY;
        let mode: CursorMode = 'pointer';

        for (let i = 0; i < cursor.tasks.length; i += 1) {
          const task = cursor.tasks[i];
          const r = task.target.rect;
          const prevX = i === 0 ? cursor.startX : cursor.tasks[i - 1].target.rect.left + cursor.tasks[i - 1].target.rect.width;
          const prevY = i === 0 ? cursor.startY : cursor.tasks[i - 1].target.rect.top + cursor.tasks[i - 1].target.rect.height;
          if (elapsed < task.moveStartMs) {
            tx = prevX;
            ty = prevY;
            break;
          }
          if (elapsed < task.actionStartMs) {
            const mp = easeOutExpo((elapsed - task.moveStartMs) / Math.max(1, task.actionStartMs - task.moveStartMs));
            tx = prevX + (r.left - prevX) * mp;
            ty = prevY + (r.top - prevY) * mp;
            mode = mp > 0.72 ? (task.kind === 'text' ? 'ibeam' : 'crosshair') : 'pointer';
            break;
          }
          if (elapsed <= task.actionEndMs) {
            const ap = clamp01((elapsed - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs));
            if (task.kind === 'text') {
              tx = r.left + r.width * easeOutCubic(ap);
              ty = r.top + r.height * 0.5;
              mode = 'ibeam';
            } else {
              tx = r.left + r.width * easeOutCubic(ap);
              ty = r.top + r.height * easeOutCubic(ap);
              mode = 'crosshair';
            }
            break;
          }
          tx = r.left + r.width;
          ty = r.top + r.height;
        }

        const s = springs[idx];
        const ax = (tx - s.x) * 260 - s.vx * 26;
        const ay = (ty - s.y) * 260 - s.vy * 26;
        s.vx += ax * dt;
        s.vy += ay * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const opacity = elapsed < 90 ? clamp01(elapsed / 90) : elapsed > cursorExitStart ? 1 - clamp01((elapsed - cursorExitStart) / 280) : 1;
        node.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
        node.style.opacity = opacity.toFixed(3);

        if (activeModes[idx] !== mode) {
          activeModes[idx] = mode;
          const wrap = cursorGlyphWrapRefs.current[idx];
          if (wrap) {
            wrap.setAttribute('data-mode', mode);
            Array.from(wrap.children).forEach((child) => {
              (child as HTMLElement).style.display = child.getAttribute('data-glyph') === mode ? 'block' : 'none';
            });
          }
        }
      });

      if (elapsed >= plan.fadeStartMs && !triggeredFade) {
        triggeredFade = true;
        revealLivePage(false);
      }

      if (!completedRef.current) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    const safety = window.setTimeout(() => revealLivePage(false), plan.totalDurationMs + 350);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safety);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, plan]);

  if (phase === 'idle' || phase === 'done') {
    return null;
  }

  const thumbHeightPct = plan
    ? Math.max(8, Math.min(45, Math.round(((typeof window !== 'undefined' ? window.innerHeight : 900) / Math.max(1, plan.docHeight)) * 100)))
    : 16;

  return (
    <div
      data-testid="swarm-intro-overlay"
      data-swarm-theme={palette.scheme}
      data-swarm-mode={introMode}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: bgColor,
        overflow: 'hidden',
        opacity: phase === 'fading' ? 0 : 1,
        pointerEvents: phase === 'fading' ? 'none' : 'auto',
        transition: `opacity ${introMode === 'short' ? SHORT_FADE_OUT_MS : FADE_OUT_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`
      }}
    >
      <style>{`
        @keyframes swarmCaretBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
        .swarm-page-clone *, .swarm-page-clone *::before, .swarm-page-clone *::after {
          animation-play-state: paused !important;
          transition: none !important;
        }
      `}</style>

      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {plan?.guides
          .filter((g) => g.axis === 'x')
          .map((g) => {
            const idx = plan.guides.indexOf(g);
            return (
              <div
                key={g.id}
                ref={(el) => {
                  guideRefs.current[idx] = el;
                }}
                style={{
                  position: 'absolute',
                  opacity: 0,
                  backgroundColor: palette.guideLine,
                  left: g.pos,
                  top: 0,
                  width: 1,
                  height: '100%',
                  transformOrigin: 'top center',
                  zIndex: 20
                }}
              />
            );
          })}

        {plan && plan.scrollTimeline.maxScrollY > 40 ? (
          <div
            style={{
              position: 'fixed',
              top: 18,
              bottom: 18,
              right: 6,
              width: 2,
              borderRadius: 999,
              backgroundColor: palette.scrollTrack,
              zIndex: 30
            }}
          >
            <div
              ref={scrollThumbRef}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                height: `${thumbHeightPct}%`,
                borderRadius: 999,
                backgroundColor: palette.scrollThumb
              }}
            />
          </div>
        ) : null}

        <div
          ref={worldRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: plan ? plan.docHeight : 'auto',
            willChange: 'transform',
            pointerEvents: 'none'
          }}
        >
          <div ref={cloneMountRef} style={{ position: 'relative', width: '100%', pointerEvents: 'none' }} />

          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
            {plan?.guides
              .filter((g) => g.axis === 'y')
              .map((g) => {
                const idx = plan.guides.indexOf(g);
                return (
                  <div
                    key={g.id}
                    ref={(el) => {
                      guideRefs.current[idx] = el;
                    }}
                    style={{
                      position: 'absolute',
                      opacity: 0,
                      backgroundColor: palette.guideLine,
                      top: g.pos,
                      left: 0,
                      height: 1,
                      width: '100%',
                      transformOrigin: 'left center'
                    }}
                  />
                );
              })}

            {plan?.tasks.map((task, idx) => {
              const r = task.target.rect;
              if (task.kind === 'box') {
                return (
                  <div
                    key={task.id}
                    ref={(el) => {
                      taskRefs.current[idx] = el;
                    }}
                    style={{
                      position: 'absolute',
                      left: r.left,
                      top: r.top,
                      width: 0,
                      height: 0,
                      opacity: 0,
                      borderRadius: task.target.borderRadius,
                      border: `1px solid ${palette.boxStroke}`,
                      backgroundColor: palette.boxFill,
                      boxSizing: 'border-box'
                    }}
                  >
                    <span
                      ref={(el) => {
                        badgeRefs.current[idx] = el;
                      }}
                      style={{
                        position: 'absolute',
                        right: 0,
                        bottom: -22,
                        padding: '2px 6px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                        backgroundColor: palette.sizeBadgeBg,
                        color: palette.sizeBadgeText
                      }}
                    >
                      0 × 0
                    </span>
                  </div>
                );
              }

              if (task.kind === 'media') {
                return (
                  <div
                    key={task.id}
                    ref={(el) => {
                      taskRefs.current[idx] = el;
                    }}
                    style={{
                      position: 'absolute',
                      left: r.left,
                      top: r.top,
                      width: 0,
                      height: 0,
                      opacity: 0,
                      borderRadius: task.target.borderRadius || '6px',
                      border: `1px solid ${palette.boxStroke}`,
                      backgroundColor: palette.mediaFrameBg,
                      overflow: 'hidden',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div
                      ref={(el) => {
                        scanRefs.current[idx] = el;
                      }}
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: 0,
                        height: 1.5,
                        opacity: 0,
                        backgroundColor: palette.mediaScanLine
                      }}
                    />
                    <span
                      ref={(el) => {
                        badgeRefs.current[idx] = el;
                      }}
                      style={{
                        position: 'absolute',
                        right: 4,
                        bottom: 4,
                        padding: '2px 6px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontVariantNumeric: 'tabular-nums',
                        backgroundColor: palette.sizeBadgeBg,
                        color: palette.sizeBadgeText
                      }}
                    >
                      0 × 0
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={task.id}
                  ref={(el) => {
                    taskRefs.current[idx] = el;
                  }}
                  style={{
                    position: 'absolute',
                    left: r.left,
                    top: r.top,
                    width: Math.ceil(r.width) + 4,
                    minHeight: Math.ceil(r.height),
                    boxSizing: 'border-box',
                    paddingTop: task.target.paddingTop,
                    paddingRight: task.target.paddingRight,
                    paddingBottom: task.target.paddingBottom,
                    paddingLeft: task.target.paddingLeft,
                    opacity: 0,
                    fontFamily: task.target.fontFamily,
                    fontSize: task.target.fontSize,
                    fontWeight: task.target.fontWeight,
                    fontStyle: task.target.fontStyle,
                    lineHeight: task.target.lineHeight,
                    letterSpacing: task.target.letterSpacing,
                    textAlign: task.target.textAlign as React.CSSProperties['textAlign'],
                    textTransform: task.target.textTransform as React.CSSProperties['textTransform'],
                    color: task.target.color && task.target.color !== 'transparent' ? task.target.color : palette.textColor
                  }}
                >
                  <span
                    ref={(el) => {
                      textSpanRefs.current[idx] = el;
                    }}
                  />
                  <span
                    ref={(el) => {
                      caretRefs.current[idx] = el;
                    }}
                    style={{
                      display: 'inline-block',
                      width: 1.5,
                      height: '0.92em',
                      marginLeft: 2,
                      verticalAlign: '-0.12em',
                      backgroundColor: palette.caretColor,
                      animation: 'swarmCaretBlink 0.56s steps(1, end) infinite'
                    }}
                  />
                </div>
              );
            })}

            {plan?.cursors.map((cursor, idx) => (
              <div
                key={cursor.id}
                ref={(el) => {
                  cursorRefs.current[idx] = el;
                }}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  zIndex: 25,
                  willChange: 'transform, opacity',
                  transform: `translate3d(${cursor.startX}px, ${cursor.startY}px, 0)`
                }}
              >
                <span
                  ref={(el) => {
                    cursorGlyphWrapRefs.current[idx] = el;
                  }}
                  data-mode="pointer"
                  style={{ display: 'block' }}
                >
                  <span data-glyph="pointer" style={{ display: 'block' }}>
                    <CursorGlyph mode="pointer" palette={palette} />
                  </span>
                  <span data-glyph="crosshair" style={{ display: 'none' }}>
                    <CursorGlyph mode="crosshair" palette={palette} />
                  </span>
                  <span data-glyph="ibeam" style={{ display: 'none' }}>
                    <CursorGlyph mode="ibeam" palette={palette} />
                  </span>
                </span>
                <span
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: 14,
                    padding: '2px 7px',
                    borderRadius: 999,
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: '0.01em',
                    whiteSpace: 'nowrap',
                    backgroundColor: palette.pillBg,
                    color: palette.pillText,
                    boxShadow: palette.pillShadow
                  }}
                >
                  {cursor.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label="Skip intro animation"
        onClick={() => revealLivePage(true)}
        style={{
          position: 'fixed',
          right: 20,
          bottom: 20,
          zIndex: 10000,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 14px',
          borderRadius: 999,
          border: `1px solid ${palette.skipBorder}`,
          backgroundColor: palette.skipBg,
          color: palette.skipText,
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          backdropFilter: 'blur(10px)'
        }}
      >
        <span>Skip</span>
        <kbd
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 10,
            opacity: 0.72
          }}
        >
          Esc
        </kbd>
      </button>
    </div>
  );
};

export default SwarmIntro;
