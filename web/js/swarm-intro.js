/**
 * DueToday — Minimal Monochrome "Swarm Rebuild" Pixel-Accurate Full-Page Landing Intro
 *
 * Replays on every page reload:
 * 1. Clones the real rendered landing page DOM 1:1 into a compositor-accelerated camera world
 *    so every gradient, card rim, icon, badge, typography scale, and layout spacing matches the
 *    real page down to the pixel.
 * 2. Hides cloned structural boxes, media, and headings/copy, then spawns 6–10 theme-adaptive
 *    monochrome cursors (light/dark) that drag monochrome wireframes + live W × H badges,
 *    sweep real media top-to-bottom, and type real headings character-by-character before
 *    revealing the exact live element.
 * 3. Smoothly scrolls down the entire landing page while rebuilding every section from topbar
 *    to footer, then glides smoothly back up to the top hero and cross-fades seamlessly into
 *    the live interactive page with zero visual jump.
 */

import {
  SWARM_HAD_SW_KEY,
  SWARM_HARD_RELOAD_INTENT_KEY,
  SWARM_SESSION_KEY,
  buildSwarmPlan,
  clamp01,
  detectColorScheme,
  easeOutCubic,
  estimateCameraArrivalMs,
  evaluateCursorPose,
  evaluateScrollCamera,
  getMonochromePalette,
  resolveSwarmIntroMode,
  selectSwarmTargets,
  stepSpring2D
} from './swarm-intro-core.js?v=3';
import {
  createDueTodayLogoSvg,
  createWordmarkLettersNode
} from './motion-effects.js?v=2';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HARD_RELOAD_INTENT_TTL_MS = 10000;

let activeCleanup = null;
let hasPlayedThisPageLoad = false;
let reloadTrackerInstalled = false;

function safeSessionGet(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

function safeSessionRemove(key) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function installHardReloadIntentTracker() {
  if (reloadTrackerInstalled || typeof window === 'undefined') return;
  reloadTrackerInstalled = true;

  // Signal 1: capture explicit hard-reload shortcuts (Cmd/Ctrl+Shift+R, Ctrl/Shift+F5)
  window.addEventListener(
    'keydown',
    (e) => {
      const key = String(e.key || '');
      const isHardReloadKey =
        ((e.metaKey || e.ctrlKey) && e.shiftKey && key.toLowerCase() === 'r') ||
        ((e.ctrlKey || e.shiftKey) && key === 'F5');
      if (isHardReloadKey) {
        safeSessionSet(SWARM_HARD_RELOAD_INTENT_KEY, String(Date.now()));
      }
    },
    { capture: true, passive: true }
  );

  // Signal 2: remember if a Service Worker controlled this tab (W3C Shift+Reload clears controller)
  const recordSwController = () => {
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        safeSessionSet(SWARM_HAD_SW_KEY, '1');
      }
    } catch {
      // Ignore SW access errors
    }
  };
  recordSwController();
  try {
    navigator.serviceWorker?.addEventListener?.('controllerchange', recordSwController);
  } catch {
    // Ignore SW listener errors
  }
}

installHardReloadIntentTracker();

function collectBrowserReloadSignals() {
  let navType = 'navigate';
  let docTransferSize = null;
  let docEncodedBodySize = null;
  let docResponseStatus = null;

  try {
    const navEntries = performance.getEntriesByType?.('navigation');
    const nav = navEntries && navEntries[0];
    if (nav) {
      if (typeof nav.type === 'string') navType = nav.type;
      if (typeof nav.transferSize === 'number') docTransferSize = nav.transferSize;
      if (typeof nav.encodedBodySize === 'number') docEncodedBodySize = nav.encodedBodySize;
      if (typeof nav.responseStatus === 'number') docResponseStatus = nav.responseStatus;
    } else if (performance.navigation && performance.navigation.type === 1) {
      navType = 'reload';
    }
  } catch {
    // Ignore Performance API errors
  }

  let hadHardReloadShortcut = false;
  const rawIntentTs = safeSessionGet(SWARM_HARD_RELOAD_INTENT_KEY);
  if (rawIntentTs) {
    safeSessionRemove(SWARM_HARD_RELOAD_INTENT_KEY);
    const ts = Number(rawIntentTs);
    if (Number.isFinite(ts) && Date.now() - ts <= HARD_RELOAD_INTENT_TTL_MS) {
      hadHardReloadShortcut = true;
    }
  }

  const hadSwControllerPreviously = safeSessionGet(SWARM_HAD_SW_KEY) === '1';
  let hasSwControllerNow = false;
  try {
    hasSwControllerNow = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);
  } catch {
    hasSwControllerNow = false;
  }

  const staticResources = [];
  try {
    const origin = window.location?.origin || '';
    const resources = performance.getEntriesByType?.('resource') || [];
    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (!r || typeof r.name !== 'string') continue;
      if (origin && !r.name.startsWith(origin)) continue;
      if (!/\.(css|js|mjs|svg)(\?|$)/i.test(r.name)) continue;
      staticResources.push({
        transferSize: r.transferSize,
        encodedBodySize: r.encodedBodySize,
        decodedBodySize: r.decodedBodySize,
        responseStatus: r.responseStatus
      });
    }
  } catch {
    // Ignore Resource Timing API errors
  }

  const seenSessionIntro = safeSessionGet(SWARM_SESSION_KEY) === '1';

  return {
    navType,
    hadHardReloadShortcut,
    hadSwControllerPreviously,
    hasSwControllerNow,
    docTransferSize,
    docEncodedBodySize,
    docResponseStatus,
    staticResources,
    seenSessionIntro
  };
}

/**
 * Mark the landing swarm intro as suppressed for the rest of this page load
 * (e.g., when returning from the workspace/demo or navigating between internal pages)
 * so initial-load auto-intro does not double-fire on top of a page switch swarm.
 */
export function suppressSwarmIntroForCurrentLoad() {
  hasPlayedThisPageLoad = true;
}

/**
 * Play the short, in-place Swarm Rebuild animation for any internal page switch
 * or Rebuild action (zero auto-scrolling, respects prefers-reduced-motion, and
 * interrupts cleanly on rapid clicks).
 */
export function isDesktopSwarmAllowed() {
  if (typeof window === 'undefined') return false;
  try {
    const isStandalone =
      window.navigator?.standalone === true ||
      (typeof window.matchMedia === 'function' &&
        (window.matchMedia('(display-mode: standalone)').matches ||
          window.matchMedia('(display-mode: fullscreen)').matches));
    if (isStandalone) return false;
    const ua = String(window.navigator?.userAgent || '');
    if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return false;
    const vw = Number(window.innerWidth || 0);
    if (vw > 0 && vw < 860) return false;
    return true;
  } catch {
    return false;
  }
}

function playIconIntroOverlay({
  durationMs = 860,
  targetRoot = null,
  handoffToSwarm = null,
  onComplete = null
} = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) {
    if (typeof handoffToSwarm === 'function') {
      return handoffToSwarm();
    }
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: 'none' });
    return null;
  }

  if (prefersReducedMotionNow()) {
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: 'none' });
    return null;
  }

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const prevScrollOverflowHtml = document.documentElement.style.overflow;
  const prevScrollOverflowBody = document.body.style.overflow;
  document.documentElement.classList.add('swarm-scroll-locked');
  document.body.classList.add('swarm-scroll-locked');
  if (targetRoot) {
    targetRoot.classList.add('swarm-underlay-hidden', 'swarm-underlay-locked');
  }

  const overlay = document.createElement('div');
  overlay.className = 'icon-intro-overlay';
  overlay.setAttribute('data-testid', 'icon-intro-overlay');
  overlay.setAttribute('aria-hidden', 'true');

  const brand = document.createElement('div');
  brand.className = 'boot-brand';
  const stage = document.createElement('div');
  stage.className = 'boot-logo-stage';
  const logoSvg = createDueTodayLogoSvg({ mode: 'boot', size: 74 });
  // Always play the full crisp icon reveal when opening the web app (never repeat-skipped)
  logoSvg.classList.remove('dt-logo-repeat');
  stage.appendChild(logoSvg);
  brand.appendChild(stage);
  overlay.appendChild(brand);
  overlay.appendChild(createWordmarkLettersNode('DueToday'));
  document.body.appendChild(overlay);

  let done = false;
  let handedOff = false;
  let iconHoldTimer = null;
  let iconFadeTimer = null;
  let iconRafId = 0;
  let swarmCleanup = null;

  const unlockAndRemoveStandalone = () => {
    document.documentElement.classList.remove('swarm-scroll-locked');
    document.body.classList.remove('swarm-scroll-locked');
    document.documentElement.style.overflow = prevScrollOverflowHtml;
    document.body.style.overflow = prevScrollOverflowBody;
    if (targetRoot) {
      targetRoot.classList.remove('swarm-underlay-hidden', 'swarm-underlay-locked');
    }
    overlay.remove();
  };

  const finishIconOnly = ({ cancelled = false } = {}) => {
    if (done) return;
    done = true;
    if (iconHoldTimer) {
      window.clearTimeout(iconHoldTimer);
      iconHoldTimer = null;
    }
    if (iconFadeTimer) {
      window.clearTimeout(iconFadeTimer);
      iconFadeTimer = null;
    }
    if (iconRafId) {
      cancelAnimationFrame(iconRafId);
      iconRafId = 0;
    }
    if (cancelled && swarmCleanup) {
      const sc = swarmCleanup;
      swarmCleanup = null;
      sc();
    }
    if (activeCleanup === cleanup) {
      activeCleanup = !cancelled && handedOff ? swarmCleanup : null;
    }
    if (handedOff) {
      // Swarm overlay now owns scroll/pointer lock and targetRoot reveal
      overlay.remove();
    } else {
      unlockAndRemoveStandalone();
    }
    if (!cancelled && !handedOff && typeof onComplete === 'function') {
      onComplete({ skipped: false, mode: 'icon' });
    }
  };

  iconHoldTimer = window.setTimeout(() => {
    if (done) return;
    if (typeof handoffToSwarm === 'function') {
      // Mount the short non-scrolling swarm underneath while the icon overlay is STILL opaque
      // so the live cards underneath NEVER flash before the swarm builds them.
      handedOff = true;
      if (activeCleanup === cleanup) activeCleanup = null;
      swarmCleanup = handoffToSwarm();
      activeCleanup = cleanup;

      // Wait one animation frame for the swarm overlay's first blank wireframe frame to paint,
      // then smoothly crossfade the icon overlay away into the live swarm.
      iconRafId = requestAnimationFrame(() => {
        if (done) return;
        overlay.classList.add('is-fading-out');
        iconFadeTimer = window.setTimeout(() => {
          finishIconOnly({ cancelled: false });
        }, 230);
      });
      return;
    }
    overlay.classList.add('is-fading-out');
    iconFadeTimer = window.setTimeout(() => {
      finishIconOnly({ cancelled: false });
    }, 260);
  }, Math.max(400, durationMs));

  const cleanup = () => finishIconOnly({ cancelled: true });
  activeCleanup = cleanup;
  return cleanup;
}

export function playPageSwarmTransition(
  targetRoot,
  applyChangeFn,
  { mode = 'short', durationMs = 1400, onComplete = null } = {}
) {
  if (typeof applyChangeFn !== 'function') return null;

  // Cancel any in-flight swarm overlay cleanly before mutating the live DOM
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  hasPlayedThisPageLoad = true;

  if (prefersReducedMotionNow() || typeof window === 'undefined' || typeof document === 'undefined') {
    applyChangeFn();
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: 'none' });
    return null;
  }

  const rootEl =
    targetRoot ||
    document.getElementById('app-root') ||
    document.body;

  applyChangeFn();

  if (!rootEl) {
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: 'none' });
    return null;
  }

  // Web apps / mobile / standalone must never play scrolling ('full') swarm animations
  const safeMode = isDesktopSwarmAllowed() && mode === 'full' ? 'full' : 'short';

  return startLandingSwarmIntro(rootEl, {
    durationMs,
    forceReplay: true,
    forceMode: safeMode,
    ignoreAutostart: true,
    skipIconIntro: true,
    onComplete
  });
}

let rebuildTriggerInstalled = false;

function installRebuildClickTrigger() {
  if (rebuildTriggerInstalled || typeof document === 'undefined') return;
  rebuildTriggerInstalled = true;

  document.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || activeCleanup) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const ctrl = target.closest('button, a, [role="button"], [data-swarm-rebuild]');
      if (!ctrl || ctrl.closest('.swarm-intro-overlay')) return;

      const explicitAttr = ctrl.hasAttribute('data-swarm-rebuild');
      const label = String(ctrl.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!explicitAttr && label !== 'rebuild') return;

      const rootEl = document.getElementById('app-root') || document.body;
      if (!rootEl) return;
      window.setTimeout(() => {
        playPageSwarmTransition(rootEl, () => {}, { mode: 'short', durationMs: 1400 });
      }, 0);
    },
    { passive: true }
  );
}

installRebuildClickTrigger();

function isDarkModeActive() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return true;
  const html = document.documentElement;
  const body = document.body;
  let prefersDark = false;
  try {
    prefersDark = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false;
  } catch {
    prefersDark = false;
  }
  return (
    detectColorScheme({
      htmlClassList: html?.classList,
      bodyClassList: body?.classList,
      htmlDataTheme: html?.getAttribute?.('data-theme') || '',
      bodyDataTheme: body?.getAttribute?.('data-theme') || '',
      prefersDark
    }) === 'dark'
  );
}

function prefersReducedMotionNow() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function resolvePageBackground(palette) {
  try {
    const bodyBg = window.getComputedStyle(document.body).backgroundColor;
    if (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent') {
      return bodyBg;
    }
    const htmlBg = window.getComputedStyle(document.documentElement).backgroundColor;
    if (htmlBg && htmlBg !== 'rgba(0, 0, 0, 0)' && htmlBg !== 'transparent') {
      return htmlBg;
    }
  } catch {
    // Fall back to palette background
  }
  return palette.fallbackBg;
}

function isElementVisible(node, cs) {
  if (!node || !cs) return false;
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  const opacity = parseFloat(cs.opacity);
  if (Number.isFinite(opacity) && opacity < 0.05) return false;
  return true;
}

function readDirectOrCompactText(node) {
  const raw = String(node.textContent || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  return raw.length > 220 ? `${raw.slice(0, 217)}…` : raw;
}

/**
 * Create a sanitized, 1:1 visual clone of `targetRoot`'s children so the overlay
 * renders the exact real landing page styling (Liquid Glass rims, shadows, SVG icons,
 * colored course dots, badges, typography, spacing) without duplicating IDs or interactive focus.
 */
function buildSanitizedPageClone(targetRoot) {
  const cloneHost = document.createElement('div');
  cloneHost.className = 'swarm-page-clone';
  cloneHost.setAttribute('aria-hidden', 'true');

  const clonedTree = targetRoot.cloneNode(true);
  while (clonedTree.firstChild) {
    cloneHost.appendChild(clonedTree.firstChild);
  }

  cloneHost.querySelectorAll('.landing-nav-panel, .mobile-sticky-cta, .skip-link, .note-detail-overlay, script, noscript').forEach((n) => {
    n.remove();
  });

  const allNodes = cloneHost.querySelectorAll('*');
  for (let i = 0; i < allNodes.length; i += 1) {
    const n = allNodes[i];
    if (n.hasAttribute('id')) n.removeAttribute('id');
    if (n.hasAttribute('tabindex')) n.setAttribute('tabindex', '-1');
    if (n.classList) {
      n.classList.remove(
        'sr-pending',
        'sr-animating',
        'is-morph-busy',
        'detail-anim-stagger',
        'anim-tab-fade',
        'anim-tab-next',
        'anim-tab-prev',
        'anim-stagger',
        'stagger-item'
      );
    }
    const isMorphContainer =
      n.classList?.contains('landing-morph-track') ||
      n.classList?.contains('landing-morph-stage') ||
      n.classList?.contains('landing-morph-scene') ||
      n.classList?.contains('landing-morph-sheet');
    if (isMorphContainer) {
      n.style.height = '';
      n.style.position = '';
      n.style.visibility = '';
      n.style.opacity = '';
      n.style.transform = '';
      n.style.zIndex = '';
      n.style.pointerEvents = '';
      n.style.willChange = '';
      if (n.classList.contains('landing-morph-scene')) {
        n.dataset.morphVisible = 'true';
        n.removeAttribute('aria-hidden');
      }
      continue;
    }
    if (
      n.classList?.contains('scroll-reveal') ||
      n.style?.opacity !== '' ||
      n.style?.visibility === 'hidden' ||
      n.style?.willChange !== ''
    ) {
      n.style.opacity = '';
      n.style.transform = '';
      n.style.visibility = '';
      n.style.willChange = '';
      n.style.clipPath = '';
    }
  }

  return cloneHost;
}

function computeBoxDepth(node, boxNodeSet) {
  let depth = 0;
  let cur = node.parentElement;
  while (cur) {
    if (boxNodeSet.has(cur)) depth += 1;
    cur = cur.parentElement;
  }
  return depth;
}

function walkClonedPageTargets(cloneHost, worldEl, { mode = 'full', viewportTop = 0 } = {}) {
  if (!cloneHost || !worldEl || typeof window === 'undefined') {
    return { targets: [], documentHeight: 800, fallbackNodes: [] };
  }
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const worldRect = worldEl.getBoundingClientRect();
  const cloneRect = cloneHost.getBoundingClientRect();
  const documentHeight = Math.max(
    vh,
    Math.ceil(cloneRect.height),
    Math.ceil(cloneHost.scrollHeight)
  );

  const candidates = [];
  let seq = 0;

  const pushCandidate = (node, kind, priority, extra = {}) => {
    const r = node.getBoundingClientRect();
    if (r.width < 14 || r.height < 10) return null;
    const docLeft = r.left - worldRect.left;
    const docTop = r.top - worldRect.top;
    if (docLeft + r.width <= 0 || docLeft >= vw) return null;
    if (docTop + r.height <= 0 || docTop >= documentHeight + 24) return null;

    const cs = window.getComputedStyle(node);
    if (!isElementVisible(node, cs)) return null;

    const item = {
      id: `sw-${kind}-${seq++}`,
      kind,
      priority,
      depth: 0,
      domNode: node,
      rect: {
        left: docLeft,
        top: docTop,
        width: r.width,
        height: r.height
      },
      borderRadius: cs.borderRadius || '0px',
      backgroundColor: cs.backgroundColor || 'transparent',
      borderColor: cs.borderColor || 'transparent',
      borderWidth: cs.borderTopWidth || '0px',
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
    candidates.push(item);
    return item;
  };

  const boxSelectors = [
    { sel: '.landing-topbar', prio: 100 },
    { sel: '.landing-subpage-bar', prio: 98 },
    { sel: '.landing-subpage-back-btn', prio: 93 },
    { sel: '.info-callout', prio: 96 },
    { sel: '.hero-card', prio: 100 },
    { sel: '.hero-preview-window', prio: 95 },
    { sel: '.hero-mini-pulse', prio: 88 },
    { sel: '.hero-mini-item', prio: 84 },
    { sel: '.hero-mini-ai', prio: 84 },
    { sel: '.hero-btn-primary', prio: 93 },
    { sel: '.hero-btn-secondary', prio: 90 },
    { sel: '.landing-nav-actions .btn', prio: 89 },
    { sel: '.hero-trust-strip', prio: 92 },
    { sel: '.feature-card', prio: 96 },
    { sel: '.feature-lead-preview', prio: 90 },
    { sel: '.showcase-card', prio: 97 },
    { sel: '.showcase-node', prio: 89 },
    { sel: '.workflow-step', prio: 94 },
    { sel: '.canvas-step-row', prio: 94 },
    { sel: '.trust-banner', prio: 95 },
    { sel: '.platform-card', prio: 96 },
    { sel: '.subpage-guide-card', prio: 96 },
    { sel: '.subpage-guide-detail-block', prio: 95 },
    { sel: '.subpage-guide-actions .btn', prio: 89 },
    { sel: '.landing-legal-page', prio: 98 },
    { sel: '.proof-col', prio: 95 },
    { sel: '.feedback-placeholder-box', prio: 88 },
    { sel: '.faq-item', prio: 93 },
    { sel: '.closing-cta-card', prio: 98 },
    { sel: '.site-footer', prio: 96 },
    // Workspace & Interactive Demo views
    { sel: '.desktop-rail', prio: 99 },
    { sel: '.rail-nav-list', prio: 93 },
    { sel: '.rail-user-card', prio: 90 },
    { sel: '.demo-context-ribbon', prio: 98 },
    { sel: '.sync-status-pill', prio: 91 },
    { sel: '.pulse-card', prio: 99 },
    { sel: '.pulse-metric', prio: 90 },
    { sel: '.today-weekly-strip', prio: 95 },
    { sel: '.grade-card', prio: 91 },
    { sel: '.day-strip', prio: 95 },
    { sel: '.stale-sync-banner', prio: 94 },
    { sel: '.due-hidden-banner', prio: 91 },
    { sel: '.item-card', prio: 93 },
    { sel: '.announcement-card-open', prio: 90 },
    { sel: '.empty-state', prio: 90 },
    { sel: '.card', prio: 96 },
    { sel: '.card-subtle', prio: 92 },
    { sel: '.seg-control', prio: 90 },
    { sel: '.mobile-bottom-nav', prio: 94 },
    { sel: '.btn-primary', prio: 88 }
  ];

  const seenNodes = new Set();
  const boxNodeSet = new Set();
  const boxCandidates = [];

  for (const { sel, prio } of boxSelectors) {
    const nodes = cloneHost.querySelectorAll(sel);
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (seenNodes.has(node)) continue;
      seenNodes.add(node);
      const item = pushCandidate(node, 'box', prio);
      if (item) {
        boxNodeSet.add(node);
        boxCandidates.push(item);
      }
    }
  }

  for (const item of boxCandidates) {
    item.depth = computeBoxDepth(item.domNode, boxNodeSet);
  }

  const mediaNodes = cloneHost.querySelectorAll(
    'img, picture, .brand-icon, .platform-icon-box, .hero-mini-bar, .subpage-guide-icon, .rail-user-avatar, .pulse-progress-track, .focus-ring-wrap'
  );
  for (let i = 0; i < mediaNodes.length; i += 1) {
    const node = mediaNodes[i];
    if (seenNodes.has(node)) continue;
    seenNodes.add(node);
    const isImg = node.tagName === 'IMG';
    const item = pushCandidate(node, 'media', isImg ? 96 : 88, {
      src: isImg ? node.currentSrc || node.getAttribute('src') || '' : ''
    });
    if (item) {
      item.depth = computeBoxDepth(node, boxNodeSet);
    }
  }

  const textSelectors = [
    { sel: 'h1, .hero-headline', prio: 100 },
    { sel: '.hero-subtitle', prio: 96 },
    { sel: 'h2, .heading-lg, .subpage-guide-heading', prio: 97 },
    { sel: '.section-intro-desc', prio: 92 },
    { sel: '.brand-name', prio: 93 },
    { sel: 'h3, .heading-md', prio: 93 },
    { sel: '.closing-cta-heading', prio: 96 },
    { sel: '.closing-cta-desc', prio: 90 },
    { sel: '.hero-mini-item-copy strong', prio: 89 },
    { sel: '.hero-mini-stat strong', prio: 87 },
    { sel: '.landing-nav-link-label', prio: 85 },
    { sel: '.faq-summary > span:first-child', prio: 89 },
    { sel: '.canvas-path-chip', prio: 86 },
    { sel: '.hero-eligibility-note', prio: 80 },
    { sel: '.pulse-greeting, .pulse-subtitle, .pulse-metric-value, .pulse-metric-label', prio: 94 },
    { sel: '.eyebrow, .section-header h2, .section-title, .item-title, .rail-user-name', prio: 91 },
    { sel: '.rail-btn-label', prio: 84 },
    { sel: '.subpage-guide-card p, .subpage-guide-list li, .landing-legal-page p', prio: 82 },
    { sel: '.feature-card p, .workflow-step p, .canvas-step-body p, .faq-answer, .card > p, .card-subtle p', prio: 78 }
  ];

  for (const { sel, prio } of textSelectors) {
    const nodes = cloneHost.querySelectorAll(sel);
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (seenNodes.has(node)) continue;
      if (node.closest('.sr-only')) continue;
      if (node.querySelector('button, svg, img')) continue;
      const text = readDirectOrCompactText(node);
      if (!text || text.length < 2) continue;
      seenNodes.add(node);
      const item = pushCandidate(node, 'text', prio, { text });
      if (item) {
        item.depth = computeBoxDepth(node, boxNodeSet);
      }
    }
  }

  const targets = selectSwarmTargets(candidates, {
    viewportWidth: vw,
    viewportHeight: vh,
    documentHeight,
    mode,
    viewportTop
  });

  const selectedDomSet = new Set(targets.map((t) => t.domNode));
  const isCoveredBySelectedBox = (node) => {
    let cur = node;
    while (cur && cur !== cloneHost) {
      if (selectedDomSet.has(cur)) return true;
      cur = cur.parentElement;
    }
    return false;
  };
  const containsSelectedNode = (node) => {
    for (const selNode of selectedDomSet) {
      if (node.contains(selNode)) return true;
    }
    return false;
  };

  const fallbackNodes = [];
  const blockCandidates = cloneHost.querySelectorAll(
    '.landing-topbar, .landing-subpage-bar, .info-callout, .hero-card, .hero-install-row, .hero-eligibility-note, .hero-trust-strip, .section-intro, .section-intro-desc, .section-eyebrow, .feature-card, .showcase-card, .workflow-step, .canvas-step-row, .trust-banner, .platform-card, .subpage-guide-card, .subpage-guide-detail-block, .subpage-guide-actions, .landing-legal-page, .proof-col, .faq-item, .closing-cta-card, .site-footer, .desktop-rail, .demo-context-ribbon, .pulse-card, .today-weekly-strip, .section-header, .grade-strip, .day-strip, .item-card, .card, .card-subtle, .mobile-bottom-nav'
  );
  const shortOriginY = Math.max(0, Math.round(viewportTop || 0));
  for (let i = 0; i < blockCandidates.length; i += 1) {
    const node = blockCandidates[i];
    if (isCoveredBySelectedBox(node) || containsSelectedNode(node)) continue;
    const r = node.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) continue;
    const docTop = r.top - worldRect.top;
    if (mode === 'short' && (docTop + r.height < shortOriginY || docTop >= shortOriginY + vh)) {
      continue;
    }
    fallbackNodes.push({
      domNode: node,
      docTop
    });
  }

  return { targets, documentHeight, fallbackNodes };
}

function createSvgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function buildCursorSvg(mode, palette) {
  const svg = createSvgNode('svg', {
    viewBox: '0 0 24 24',
    width: '20',
    height: '20',
    class: `swarm-cursor-svg swarm-cursor-svg-${mode}`,
    'aria-hidden': 'true'
  });

  if (mode === 'crosshair') {
    const outlineAttrs = {
      stroke: palette.cursorOutline,
      'stroke-width': '3.4',
      'stroke-linecap': 'round'
    };
    const fillAttrs = {
      stroke: palette.cursorFill,
      'stroke-width': '1.6',
      'stroke-linecap': 'round'
    };
    svg.appendChild(createSvgNode('line', { x1: '12', y1: '3', x2: '12', y2: '21', ...outlineAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '3', y1: '12', x2: '21', y2: '12', ...outlineAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '12', y1: '3', x2: '12', y2: '21', ...fillAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '3', y1: '12', x2: '21', y2: '12', ...fillAttrs }));
    return svg;
  }

  if (mode === 'ibeam') {
    const pathD = 'M8 4 H16 M12 4 V20 M8 20 H16';
    svg.appendChild(
      createSvgNode('path', {
        d: pathD,
        fill: 'none',
        stroke: palette.cursorOutline,
        'stroke-width': '3.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    );
    svg.appendChild(
      createSvgNode('path', {
        d: pathD,
        fill: 'none',
        stroke: palette.cursorFill,
        'stroke-width': '1.55',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    );
    return svg;
  }

  svg.appendChild(
    createSvgNode('path', {
      d: 'M4.5 3.2 L4.5 18.8 L8.9 14.7 L12.2 21.1 L14.6 19.9 L11.4 13.6 L17.4 13.6 Z',
      fill: palette.cursorFill,
      stroke: palette.cursorOutline,
      'stroke-width': '1.25',
      'stroke-linejoin': 'round',
      'paint-order': 'stroke'
    })
  );
  return svg;
}

export function startLandingSwarmIntro(
  targetRoot,
  {
    durationMs = null,
    forceReplay = false,
    forceMode = null,
    ignoreAutostart = false,
    skipIconIntro = false,
    onComplete = null
  } = {}
) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !targetRoot) {
    return null;
  }

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const reducedMotion = prefersReducedMotionNow();
  const search = window.location?.search || '';
  const desktopAllowed = isDesktopSwarmAllowed();
  const effectiveForceMode = !desktopAllowed
    ? (forceMode === 'none' ? 'none' : 'short')
    : forceMode;
  const reloadSignals = effectiveForceMode ? {} : collectBrowserReloadSignals();
  const introMode = resolveSwarmIntroMode({
    reducedMotion,
    alreadyPlayedThisLoad: hasPlayedThisPageLoad,
    search,
    forceReplay,
    forceMode: effectiveForceMode,
    ignoreAutostart,
    ...reloadSignals
  });

  if (introMode === 'none') {
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: 'none' });
    return null;
  }

  // For mobile / installed web apps: play the crisp icon animation first,
  // then mount the SHORT non-scrolling swarm underneath before fading the icon out
  // so real web app cards never flash before the swarm builds them.
  if (!desktopAllowed && !skipIconIntro && !forceReplay && !ignoreAutostart) {
    hasPlayedThisPageLoad = true;
    return playIconIntroOverlay({
      targetRoot,
      handoffToSwarm: () =>
        startLandingSwarmIntro(targetRoot, {
          durationMs: durationMs || 1400,
          forceReplay: true,
          forceMode: 'short',
          ignoreAutostart: true,
          skipIconIntro: true,
          onComplete
        })
    });
  }

  safeSessionSet(SWARM_SESSION_KEY, '1');

  // Keep short mode strictly in place (zero scrolling); never auto-scroll after either mode
  const startScrollY =
    introMode === 'short' ? Math.max(0, Math.round(window.scrollY || 0)) : 0;
  if (introMode === 'full' && !forceMode && (window.scrollY || 0) !== 0) {
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      window.scrollTo(0, 0);
    }
  }

  const scheme = isDarkModeActive() ? 'dark' : 'light';
  const palette = getMonochromePalette(scheme);
  const bgColor = resolvePageBackground(palette);
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;

  const overlay = document.createElement('div');
  overlay.className = `swarm-intro-overlay is-${scheme} is-mode-${introMode}`;
  overlay.setAttribute('data-testid', 'swarm-intro-overlay');
  overlay.setAttribute('data-swarm-theme', scheme);
  overlay.setAttribute('data-swarm-mode', introMode);
  overlay.setAttribute('data-swarm-state', 'playing');
  overlay.setAttribute('data-swarm-phase', introMode === 'short' ? 'static' : 'hero');
  overlay.setAttribute('data-swarm-scroll-y', String(startScrollY));
  overlay.setAttribute('role', 'presentation');
  const hasLiveOpticsBg =
    !document.body.classList.contains('no-webgl') &&
    Boolean(document.getElementById('lg-bg'));
  overlay.style.backgroundColor = hasLiveOpticsBg ? 'transparent' : bgColor;
  overlay.style.setProperty('--swarm-bg', hasLiveOpticsBg ? 'transparent' : bgColor);
  overlay.style.setProperty('--swarm-box-stroke', palette.boxStroke);
  overlay.style.setProperty('--swarm-box-fill', palette.boxFill);
  overlay.style.setProperty('--swarm-handle-fill', palette.handleFill);
  overlay.style.setProperty('--swarm-handle-stroke', palette.handleStroke);
  overlay.style.setProperty('--swarm-badge-bg', palette.sizeBadgeBg);
  overlay.style.setProperty('--swarm-badge-text', palette.sizeBadgeText);
  overlay.style.setProperty('--swarm-guide-line', palette.guideLine);
  overlay.style.setProperty('--swarm-media-bg', palette.mediaFrameBg);
  overlay.style.setProperty('--swarm-media-scan', palette.mediaScanLine);
  overlay.style.setProperty('--swarm-caret', palette.caretColor);
  overlay.style.setProperty('--swarm-skip-bg', palette.skipBg);
  overlay.style.setProperty('--swarm-skip-border', palette.skipBorder);
  overlay.style.setProperty('--swarm-skip-text', palette.skipText);
  overlay.style.setProperty('--swarm-scroll-track', palette.scrollTrack);
  overlay.style.setProperty('--swarm-scroll-thumb', palette.scrollThumb);

  const stage = document.createElement('div');
  stage.className = 'swarm-intro-stage';
  stage.setAttribute('aria-hidden', 'true');
  overlay.appendChild(stage);

  const world = document.createElement('div');
  world.className = 'swarm-camera-world';
  stage.appendChild(world);

  const liveWorkspaceMain = targetRoot.querySelector?.('.workspace-main');
  const liveRail = targetRoot.querySelector?.('.desktop-rail');
  const liveWorkspaceMainScrollTop = liveWorkspaceMain ? liveWorkspaceMain.scrollTop : 0;
  const liveRailScrollTop = liveRail ? liveRail.scrollTop : 0;

  const cloneHost = buildSanitizedPageClone(targetRoot);
  world.appendChild(cloneHost);

  const overlayLayer = document.createElement('div');
  overlayLayer.className = 'swarm-overlay-layer';
  world.appendChild(overlayLayer);

  const prevHtmlOverflow = document.documentElement.style.overflow;
  const prevBodyOverflow = document.body.style.overflow;
  const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
  const prevBodyOverscroll = document.body.style.overscrollBehavior;
  const prevTargetInert = targetRoot.inert;
  const prevHadInertAttr = targetRoot.hasAttribute('inert');
  const prevTargetAriaHidden = targetRoot.getAttribute('aria-hidden');

  const lockedWindowScrollX = introMode === 'short' ? Math.max(0, Math.round(window.scrollX || 0)) : 0;
  const lockedWindowScrollY = startScrollY;
  const lockedMainScrollTop = introMode === 'short' ? liveWorkspaceMainScrollTop : 0;
  const lockedRailScrollTop = introMode === 'short' ? liveRailScrollTop : 0;

  if (introMode === 'full' && liveWorkspaceMain && liveWorkspaceMain.scrollTop !== 0) {
    liveWorkspaceMain.scrollTop = 0;
  }
  if (introMode === 'full' && liveRail && liveRail.scrollTop !== 0) {
    liveRail.scrollTop = 0;
  }

  // Blur any previously focused control so Enter/Space cannot press it while swarm runs
  try {
    const activeEl = document.activeElement;
    if (activeEl && activeEl !== document.body && activeEl !== document.documentElement && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
  } catch {
    // Ignore blur errors
  }

  document.documentElement.classList.add('swarm-scroll-locked');
  document.body.classList.add('swarm-scroll-locked');
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  document.documentElement.style.overscrollBehavior = 'none';
  document.body.style.overscrollBehavior = 'none';
  targetRoot.classList.add('swarm-underlay-hidden', 'swarm-underlay-locked');
  targetRoot.inert = true;
  targetRoot.setAttribute('inert', '');
  targetRoot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(overlay);

  const isSkipControlTarget = (target) =>
    Boolean(target instanceof Element && target.closest('.swarm-skip-btn'));

  const isAllowedBrowserShortcut = (e) => {
    const key = String(e.key || '');
    const lower = key.toLowerCase();
    return (
      key === 'F5' ||
      key === 'F12' ||
      ((e.metaKey || e.ctrlKey) && (lower === 'r' || lower === 'l' || lower === 'w' || lower === 't'))
    );
  };

  let lockReleased = false;
  const enforceLockedScrollPositions = () => {
    if (lockReleased) return;
    if (
      Math.round(window.scrollX || 0) !== lockedWindowScrollX ||
      Math.round(window.scrollY || 0) !== lockedWindowScrollY
    ) {
      try {
        window.scrollTo({ left: lockedWindowScrollX, top: lockedWindowScrollY, behavior: 'instant' });
      } catch {
        window.scrollTo(lockedWindowScrollX, lockedWindowScrollY);
      }
    }
    const curMain = targetRoot.querySelector?.('.workspace-main');
    if (curMain && Math.abs(curMain.scrollTop - lockedMainScrollTop) > 1) {
      curMain.scrollTop = lockedMainScrollTop;
    }
    const curRail = targetRoot.querySelector?.('.desktop-rail');
    if (curRail && Math.abs(curRail.scrollTop - lockedRailScrollTop) > 1) {
      curRail.scrollTop = lockedRailScrollTop;
    }
  };

  const blockScrollInput = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    enforceLockedScrollPositions();
  };

  const blockPointerInput = (e) => {
    if (isSkipControlTarget(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  };

  const blockKeyInput = (e) => {
    if (e.key === 'Escape') {
      // Allow Escape to trigger the swarm skip handler cleanly without affecting underlying modals
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (e.type === 'keydown') {
        e.preventDefault();
        revealRealPageAndTeardown({ immediate: true });
      }
      return;
    }
    if (isAllowedBrowserShortcut(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  };

  const blockFocusInput = (e) => {
    if (isSkipControlTarget(e.target)) return;
    const focused = e.target;
    if (focused && typeof focused.blur === 'function') {
      try {
        focused.blur();
      } catch {
        // Ignore blur errors
      }
    }
  };

  const blockScrollDrift = () => {
    enforceLockedScrollPositions();
  };

  const blockedPointerEvents = [
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'click',
    'dblclick',
    'auxclick',
    'contextmenu',
    'touchstart',
    'touchend',
    'dragstart',
    'selectstart'
  ];

  const installInteractionLock = () => {
    window.addEventListener('wheel', blockScrollInput, { capture: true, passive: false });
    window.addEventListener('touchmove', blockScrollInput, { capture: true, passive: false });
    window.addEventListener('scroll', blockScrollDrift, { capture: true, passive: true });
    window.addEventListener('keydown', blockKeyInput, { capture: true, passive: false });
    window.addEventListener('keyup', blockKeyInput, { capture: true, passive: false });
    window.addEventListener('keypress', blockKeyInput, { capture: true, passive: false });
    window.addEventListener('focusin', blockFocusInput, { capture: true, passive: true });
    for (const evtName of blockedPointerEvents) {
      window.addEventListener(evtName, blockPointerInput, { capture: true, passive: false });
    }
  };

  const releaseInteractionLock = () => {
    if (lockReleased) return;
    lockReleased = true;
    window.removeEventListener('wheel', blockScrollInput, { capture: true });
    window.removeEventListener('touchmove', blockScrollInput, { capture: true });
    window.removeEventListener('scroll', blockScrollDrift, { capture: true });
    window.removeEventListener('keydown', blockKeyInput, { capture: true });
    window.removeEventListener('keyup', blockKeyInput, { capture: true });
    window.removeEventListener('keypress', blockKeyInput, { capture: true });
    window.removeEventListener('focusin', blockFocusInput, { capture: true });
    for (const evtName of blockedPointerEvents) {
      window.removeEventListener(evtName, blockPointerInput, { capture: true });
    }
    document.documentElement.classList.remove('swarm-scroll-locked');
    document.body.classList.remove('swarm-scroll-locked', 'swarm-revealing-underlay');
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
    document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
    document.body.style.overscrollBehavior = prevBodyOverscroll;
    targetRoot.classList.remove('swarm-underlay-hidden', 'swarm-underlay-locked');
    targetRoot.inert = Boolean(prevTargetInert);
    if (!prevHadInertAttr) {
      targetRoot.removeAttribute('inert');
    }
    if (prevTargetAriaHidden === null) {
      targetRoot.removeAttribute('aria-hidden');
    } else {
      targetRoot.setAttribute('aria-hidden', prevTargetAriaHidden);
    }
  };

  installInteractionLock();

  if (introMode === 'short') {
    const clonedWorkspaceMain = cloneHost.querySelector('.workspace-main');
    if (clonedWorkspaceMain && liveWorkspaceMainScrollTop > 0) {
      clonedWorkspaceMain.scrollTop = liveWorkspaceMainScrollTop;
    }
    const clonedRail = cloneHost.querySelector('.desktop-rail');
    if (clonedRail && liveRailScrollTop > 0) {
      clonedRail.scrollTop = liveRailScrollTop;
    }
  }

  const rawCloneHeight = Math.max(vh, Math.round(cloneHost.scrollHeight || vh));
  const effectiveScrollY =
    introMode === 'short' ? Math.min(startScrollY, Math.max(0, rawCloneHeight - vh)) : 0;
  if (effectiveScrollY > 0) {
    world.style.transform = `translate3d(0, ${(-effectiveScrollY).toFixed(1)}px, 0)`;
  }
  overlay.setAttribute('data-swarm-scroll-y', String(effectiveScrollY));

  const { targets, documentHeight, fallbackNodes } = walkClonedPageTargets(cloneHost, world, {
    mode: introMode,
    viewportTop: effectiveScrollY
  });
  if (!targets.length) {
    releaseInteractionLock();
    overlay.remove();
    hasPlayedThisPageLoad = true;
    if (typeof onComplete === 'function') onComplete({ skipped: true, mode: introMode });
    return null;
  }

  hasPlayedThisPageLoad = true;

  const plan = buildSwarmPlan(targets, {
    viewportWidth: vw,
    viewportHeight: vh,
    documentHeight,
    totalDurationMs: durationMs,
    mode: introMode,
    viewportTop: effectiveScrollY
  });

  world.style.height = `${plan.documentHeight}px`;
  overlay.setAttribute('data-swarm-max-scroll-y', String(Math.round(plan.scrollTimeline.maxScrollY)));

  const fallbackViews = fallbackNodes.map((fb) => {
    fb.domNode.style.opacity = '0';
    return {
      domNode: fb.domNode,
      revealAtMs:
        introMode === 'short'
          ? 240
          : estimateCameraArrivalMs(fb.docTop, vh, plan.scrollTimeline) + 25,
      done: false
    };
  });

  let scrollThumbEl = null;
  if (plan.scrollTimeline.maxScrollY > 40) {
    const scrollRail = document.createElement('div');
    scrollRail.className = 'swarm-scroll-rail';
    scrollThumbEl = document.createElement('div');
    scrollThumbEl.className = 'swarm-scroll-thumb';
    const thumbFrac = Math.max(0.08, Math.min(0.45, vh / plan.documentHeight));
    scrollThumbEl.style.height = `${Math.round(thumbFrac * 100)}%`;
    scrollRail.appendChild(scrollThumbEl);
    stage.appendChild(scrollRail);
  }

  const guideNodes = plan.guides.map((g) => {
    const el = document.createElement('div');
    el.className = `swarm-guide swarm-guide-${g.axis}`;
    if (g.axis === 'x') {
      el.style.left = `${g.pos}px`;
      stage.appendChild(el);
    } else {
      el.style.top = `${g.pos}px`;
      overlayLayer.appendChild(el);
    }
    return { guide: g, el };
  });

  const taskViews = plan.tasks.map((task) => {
    const r = task.target.rect;
    const domNode = task.target.domNode;

    if (task.kind === 'box') {
      if (domNode) {
        domNode.style.opacity = '0';
      }

      const boxEl = document.createElement('div');
      boxEl.className = 'swarm-box';
      boxEl.style.left = `${r.left.toFixed(1)}px`;
      boxEl.style.top = `${r.top.toFixed(1)}px`;
      boxEl.style.width = '0px';
      boxEl.style.height = '0px';
      boxEl.style.borderRadius = task.target.borderRadius || '0px';

      const tintEl = document.createElement('div');
      tintEl.className = 'swarm-box-fill';
      tintEl.style.borderRadius = task.target.borderRadius || '0px';
      tintEl.style.backgroundColor = palette.boxFill;
      tintEl.style.opacity = '1';
      boxEl.appendChild(tintEl);

      for (const corner of ['tl', 'tr', 'bl', 'br']) {
        const h = document.createElement('span');
        h.className = `swarm-handle swarm-handle-${corner}`;
        boxEl.appendChild(h);
      }

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'swarm-size-badge';
      sizeBadge.textContent = '0 × 0';
      boxEl.appendChild(sizeBadge);

      overlayLayer.appendChild(boxEl);
      return { task, domNode, el: boxEl, tintEl, sizeBadge, settled: false };
    }

    if (task.kind === 'media') {
      if (domNode) {
        domNode.style.opacity = '0';
        domNode.style.clipPath = 'inset(0 0 100% 0)';
      }

      const frameEl = document.createElement('div');
      frameEl.className = 'swarm-media';
      frameEl.style.left = `${r.left.toFixed(1)}px`;
      frameEl.style.top = `${r.top.toFixed(1)}px`;
      frameEl.style.width = '0px';
      frameEl.style.height = '0px';
      frameEl.style.borderRadius = task.target.borderRadius || '6px';

      const scanLine = document.createElement('div');
      scanLine.className = 'swarm-media-scan';
      frameEl.appendChild(scanLine);

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'swarm-size-badge';
      sizeBadge.textContent = '0 × 0';
      frameEl.appendChild(sizeBadge);

      overlayLayer.appendChild(frameEl);
      return { task, domNode, el: frameEl, scanLine, sizeBadge, settled: false };
    }

    if (domNode) {
      domNode.style.visibility = 'hidden';
    }

    const textWrap = document.createElement('div');
    textWrap.className = 'swarm-text-block';
    textWrap.style.left = `${r.left.toFixed(1)}px`;
    textWrap.style.top = `${r.top.toFixed(1)}px`;
    textWrap.style.width = `${Math.ceil(r.width) + 4}px`;
    textWrap.style.minHeight = `${Math.ceil(r.height)}px`;
    textWrap.style.boxSizing = 'border-box';
    textWrap.style.paddingTop = task.target.paddingTop;
    textWrap.style.paddingRight = task.target.paddingRight;
    textWrap.style.paddingBottom = task.target.paddingBottom;
    textWrap.style.paddingLeft = task.target.paddingLeft;
    textWrap.style.fontFamily = task.target.fontFamily;
    textWrap.style.fontSize = `${task.target.fontSize}px`;
    textWrap.style.fontWeight = task.target.fontWeight;
    textWrap.style.fontStyle = task.target.fontStyle;
    textWrap.style.lineHeight = task.target.lineHeight;
    textWrap.style.letterSpacing = task.target.letterSpacing;
    textWrap.style.textAlign = task.target.textAlign;
    textWrap.style.textTransform = task.target.textTransform;
    const hasRealColor =
      task.target.color &&
      task.target.color !== 'rgba(0, 0, 0, 0)' &&
      task.target.color !== 'transparent';
    textWrap.style.color = hasRealColor ? task.target.color : palette.textFallback;

    const spanEl = document.createElement('span');
    spanEl.className = 'swarm-text-content';
    const caretEl = document.createElement('span');
    caretEl.className = 'swarm-text-caret';
    textWrap.appendChild(spanEl);
    textWrap.appendChild(caretEl);

    overlayLayer.appendChild(textWrap);
    return { task, domNode, el: textWrap, spanEl, caretEl, lastLen: -1, settled: false };
  });

  const cursorViews = plan.cursors.map((cursor) => {
    const wrap = document.createElement('div');
    wrap.className = 'swarm-cursor';
    wrap.setAttribute('data-swarm-cursor', cursor.name);
    wrap.style.transform = `translate3d(${cursor.startX}px, ${cursor.startY}px, 0)`;

    const glyphHost = document.createElement('span');
    glyphHost.className = 'swarm-cursor-glyph';
    const pointerSvg = buildCursorSvg('pointer', palette);
    const crosshairSvg = buildCursorSvg('crosshair', palette);
    const ibeamSvg = buildCursorSvg('ibeam', palette);
    crosshairSvg.style.display = 'none';
    ibeamSvg.style.display = 'none';
    glyphHost.appendChild(pointerSvg);
    glyphHost.appendChild(crosshairSvg);
    glyphHost.appendChild(ibeamSvg);

    const pill = document.createElement('span');
    pill.className = 'swarm-cursor-pill';
    pill.textContent = cursor.name;
    pill.style.backgroundColor = palette.pillBg;
    pill.style.color = palette.pillText;
    pill.style.boxShadow = palette.pillShadow;

    wrap.appendChild(glyphHost);
    wrap.appendChild(pill);
    overlayLayer.appendChild(wrap);

    return {
      cursor,
      el: wrap,
      svgs: { pointer: pointerSvg, crosshair: crosshairSvg, ibeam: ibeamSvg },
      mode: 'pointer',
      spring: { x: cursor.startX, y: cursor.startY, vx: 0, vy: 0 }
    };
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'swarm-skip-btn';
  skipBtn.setAttribute('aria-label', 'Skip intro animation');
  skipBtn.innerHTML = '<span>Skip</span><kbd class="swarm-skip-kbd">Esc</kbd>';
  overlay.appendChild(skipBtn);

  let rafId = 0;
  let safetyTimer = 0;
  let fadeTimer = 0;
  let finished = false;
  let fading = false;
  let elapsedMs = 0;
  let lastTs = 0;

  const revealUnderlayVisually = () => {
    targetRoot.classList.remove('swarm-underlay-hidden');
    document.body.classList.add('swarm-revealing-underlay');
  };

  const revealRealPageAndTeardown = ({ immediate = false } = {}) => {
    if (finished) return;
    if (fading && !immediate) return;

    if (immediate) {
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (safetyTimer) clearTimeout(safetyTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
      releaseInteractionLock();
      overlay.setAttribute('data-swarm-state', 'done');
      overlay.style.pointerEvents = 'none';
      overlay.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
      if (typeof onComplete === 'function') onComplete({ skipped: true });
      return;
    }

    fading = true;
    // Show live page visually beneath the cross-fade, while keeping scroll/pointer/key lock
    // active until the overlay has completely finished fading out and detaching.
    revealUnderlayVisually();
    overlay.setAttribute('data-swarm-state', 'fading');
    overlay.classList.add('is-fading-out');

    fadeTimer = window.setTimeout(() => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (safetyTimer) clearTimeout(safetyTimer);
      enforceLockedScrollPositions();
      releaseInteractionLock();
      overlay.setAttribute('data-swarm-state', 'done');
      overlay.style.pointerEvents = 'none';
      overlay.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
      if (typeof onComplete === 'function') onComplete({ skipped: false });
    }, plan.fadeOutMs + 40);
  };

  skipBtn.addEventListener('click', () => {
    revealRealPageAndTeardown({ immediate: true });
  });

  const renderFrame = (ts) => {
    if (finished) return;
    let deltaMs = 0;
    if (lastTs) {
      // Clamp per-frame delta so initial WebGL/font stalls never skip the hero build phase
      deltaMs = Math.min(48, Math.max(0, ts - lastTs));
      elapsedMs += deltaMs;
    }
    lastTs = ts;
    const dtSec = Math.max(0.001, (deltaMs || 16) / 1000);

    const camera = evaluateScrollCamera(plan.scrollTimeline, elapsedMs);
    const renderCameraY = plan.mode === 'short' ? effectiveScrollY : camera.y;
    world.style.transform = `translate3d(0, ${(-renderCameraY).toFixed(1)}px, 0)`;
    overlay.setAttribute('data-swarm-phase', camera.phase);
    overlay.setAttribute('data-swarm-scroll-y', String(Math.round(renderCameraY)));
    if (scrollThumbEl && plan.scrollTimeline.maxScrollY > 0) {
      const travelPct = camera.progress * (100 - parseFloat(scrollThumbEl.style.height || '16'));
      scrollThumbEl.style.top = `${travelPct.toFixed(2)}%`;
    }

    for (let i = 0; i < fallbackViews.length; i += 1) {
      const fb = fallbackViews[i];
      if (fb.done) continue;
      if (elapsedMs >= fb.revealAtMs) {
        const p = easeOutCubic(clamp01((elapsedMs - fb.revealAtMs) / 220));
        fb.domNode.style.opacity = String(p.toFixed(3));
        if (p >= 1) fb.done = true;
      }
    }

    for (let i = 0; i < guideNodes.length; i += 1) {
      const { guide, el } = guideNodes[i];
      if (elapsedMs < guide.startMs || elapsedMs > guide.endMs) {
        el.style.opacity = '0';
      } else {
        const enterP = easeOutCubic((elapsedMs - guide.startMs) / 240);
        const exitP = elapsedMs > guide.endMs - 240 ? 1 - clamp01((elapsedMs - (guide.endMs - 240)) / 240) : 1;
        el.style.opacity = String((enterP * exitP).toFixed(3));
        el.style.transform = guide.axis === 'x' ? `scaleY(${enterP.toFixed(3)})` : `scaleX(${enterP.toFixed(3)})`;
      }
    }

    for (let i = 0; i < taskViews.length; i += 1) {
      const view = taskViews[i];
      if (view.settled) continue;
      const { task, domNode } = view;
      const r = task.target.rect;

      if (elapsedMs < task.actionStartMs) {
        view.el.style.opacity = '0';
        continue;
      }

      const rawP = clamp01(
        (elapsedMs - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs)
      );

      if (task.kind === 'box') {
        const dragP = easeOutCubic(rawP);
        const curW = Math.max(2, Math.round(r.width * dragP));
        const curH = Math.max(2, Math.round(r.height * dragP));
        view.el.style.width = `${curW}px`;
        view.el.style.height = `${curH}px`;
        view.sizeBadge.textContent = `${curW} × ${curH}`;

        const doneElapsed = elapsedMs - task.actionEndMs;
        if (doneElapsed >= 0) {
          const fillP = easeOutCubic(clamp01(doneElapsed / task.fadeInMs));
          if (domNode) {
            domNode.style.opacity = String(fillP.toFixed(3));
          }
          const draftFade = Math.max(0, 1 - fillP * 1.25);
          view.el.style.opacity = String(draftFade.toFixed(3));
          view.sizeBadge.style.opacity = String(Math.max(0, 1 - fillP * 1.6).toFixed(3));
          if (fillP >= 1) {
            if (domNode) domNode.style.opacity = '1';
            view.el.style.opacity = '0';
            view.settled = true;
          }
        } else {
          view.el.style.opacity = '1';
          view.sizeBadge.style.opacity = '1';
        }
      } else if (task.kind === 'media') {
        if (rawP < 0.52) {
          const dragP = easeOutCubic(rawP / 0.52);
          const curW = Math.max(2, Math.round(r.width * dragP));
          const curH = Math.max(2, Math.round(r.height * dragP));
          view.el.style.opacity = '1';
          view.el.style.width = `${curW}px`;
          view.el.style.height = `${curH}px`;
          view.sizeBadge.textContent = `${curW} × ${curH}`;
          view.sizeBadge.style.opacity = '1';
          view.scanLine.style.opacity = '0';
          if (domNode) {
            domNode.style.opacity = '0';
            domNode.style.clipPath = 'inset(0 0 100% 0)';
          }
        } else {
          const sweepP = easeOutCubic((rawP - 0.52) / 0.48);
          view.el.style.width = `${Math.round(r.width)}px`;
          view.el.style.height = `${Math.round(r.height)}px`;
          view.sizeBadge.style.opacity = String(Math.max(0, 1 - sweepP * 2.2).toFixed(3));
          const remainPct = Math.max(0, Math.round((1 - sweepP) * 100));
          if (domNode) {
            domNode.style.opacity = '1';
            domNode.style.clipPath = remainPct > 0 ? `inset(0 0 ${remainPct}% 0)` : '';
          }
          view.scanLine.style.opacity = sweepP < 0.98 ? '1' : '0';
          view.scanLine.style.transform = `translate3d(0, ${Math.round(r.height * sweepP)}px, 0)`;
          view.el.style.opacity = String(Math.max(0, 1 - Math.max(0, (sweepP - 0.72) / 0.28)).toFixed(3));
          if (sweepP >= 0.99) {
            if (domNode) {
              domNode.style.opacity = '1';
              domNode.style.clipPath = '';
            }
            view.el.style.opacity = '0';
            view.settled = true;
          }
        }
      } else {
        const fullText = task.target.text || '';
        const typeP = easeOutCubic(rawP);
        const charCount = Math.min(fullText.length, Math.max(1, Math.ceil(fullText.length * typeP)));
        if (elapsedMs <= task.actionEndMs + 45) {
          view.el.style.opacity = '1';
          if (charCount !== view.lastLen) {
            view.lastLen = charCount;
            view.spanEl.textContent = fullText.slice(0, charCount);
          }
          view.caretEl.style.opacity = '1';
        } else {
          if (domNode) {
            domNode.style.visibility = 'visible';
          }
          view.el.style.opacity = '0';
          view.caretEl.style.opacity = '0';
          view.settled = true;
        }
      }
    }

    for (let i = 0; i < cursorViews.length; i += 1) {
      const cv = cursorViews[i];
      const pose = evaluateCursorPose(
        cv.cursor,
        elapsedMs,
        plan.fadeStartMs,
        plan.scrollTimeline.returnStartMs
      );
      cv.spring = stepSpring2D(cv.spring, pose.x, pose.y, dtSec, {
        stiffness: 260,
        damping: 26
      });
      cv.el.style.transform = `translate3d(${cv.spring.x.toFixed(1)}px, ${cv.spring.y.toFixed(1)}px, 0)`;
      cv.el.style.opacity = String(pose.opacity.toFixed(3));
      cv.el.classList.toggle('is-flipped-x', cv.spring.x > vw - 86);

      if (cv.mode !== pose.mode) {
        cv.svgs[cv.mode].style.display = 'none';
        cv.svgs[pose.mode].style.display = 'block';
        cv.mode = pose.mode;
        cv.el.setAttribute('data-cursor-mode', pose.mode);
      }
    }

    if (elapsedMs >= plan.fadeStartMs && !fading) {
      revealRealPageAndTeardown({ immediate: false });
    }

    if (!finished) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  safetyTimer = window.setTimeout(() => {
    revealRealPageAndTeardown({ immediate: false });
  }, plan.totalDurationMs + 4500);

  const cleanup = () => {
    revealRealPageAndTeardown({ immediate: true });
  };
  activeCleanup = cleanup;
  return cleanup;
}
