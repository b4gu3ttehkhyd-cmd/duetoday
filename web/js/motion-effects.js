/**
 * DueToday Premium Motion, High-Craft Transitions & Logo Reveal Engine (Web/PWA)
 *
 * Rules enforced:
 * 1. Never linear — ease-out / cubic-bezier(0.16, 1, 0.3, 1) everywhere.
 * 2. Entrances 200-300ms; exits 120-170ms.
 * 3. Open from tapped button/trigger and reverse back to the same origin on close.
 * 4. High-craft transitions: circular theme wipe, rolling number odometer,
 *    toast stack compression/expansion, self-drawing checkmark circle+tick,
 *    delete row collapse, swipe action reveal stretch, and notes drag-lift.
 * 5. Fast DueToday 3x3 grid + checkmark logo reveal (~720ms total, <1s),
 *    session-shortened on repeat visits, subtle loading pulse, and <=150ms
 *    static fade under prefers-reduced-motion.
 */

import {
  computeToggleSquashMetrics,
  computeLeadingEdgePillGeometry,
  resolveSkeletonHandoffState,
  transitionAsyncButtonState,
  computeSearchExpandState,
  computeMagneticOffset,
  stepMagneticSpring
} from './motion-part3-math.js?v=2';

export { resolveSkeletonHandoffState, transitionAsyncButtonState };

const LOGO_REVEAL_SESSION_KEY = 'duetoday_logo_reveal_seen_v1';
const ODOMETER_CACHE_MAX = 256;
const odometerPrevValues = new Map();
const recentlyCompletedIds = new Map();

let lastPointerOrigin = { x: 0, y: 0, atMs: 0 };
let lastTriggerRecord = { el: null, rect: null, atMs: 0 };
let pointerTrackerInstalled = false;

export const MOTION_EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const MOTION_EASE_OUT_SOFT = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const MOTION_EASE_SPRING_LINEAR =
  'linear(0, .006, .025 2.8%, .101 6.1%, .539 18.9%, .721 25.3%, .849 31.5%, .937 38.1%, .968 41.8%, .991 45.7%, 1.006 50.1%, 1.015 55%, 1.017 63.9%, 1.001)';
export const MOTION_EASE_SPRING_FALLBACK = 'cubic-bezier(0.34, 1.35, 0.64, 1)';
export const MOTION_EASE_SPRING =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timing-function', 'linear(0, 1)')
    ? MOTION_EASE_SPRING_LINEAR
    : MOTION_EASE_SPRING_FALLBACK;
export const MOTION_EASE_EXIT = 'cubic-bezier(0.4, 0, 0.2, 1)';
export const CARD_ENTER_MS = 250;
export const CARD_EXIT_MS = 160;
export const SHEET_ENTER_MS = 240;
export const SHEET_EXIT_MS = 145;

export function isReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function snapshotRect(rect) {
  if (!rect) return null;
  const width = Number(rect.width) || 0;
  const height = Number(rect.height) || 0;
  if (width <= 0 || height <= 0) return null;
  return {
    left: Number(rect.left) || 0,
    top: Number(rect.top) || 0,
    width,
    height
  };
}

function readElementRect(el) {
  if (!(el instanceof Element) || !el.isConnected) return null;
  try {
    return snapshotRect(el.getBoundingClientRect());
  } catch {
    return null;
  }
}

export function installTriggerOriginTracker() {
  if (pointerTrackerInstalled || typeof document === 'undefined') return;
  pointerTrackerInstalled = true;
  const record = (e) => {
    if (!e) return;
    let x = typeof e.clientX === 'number' && e.clientX > 0 ? e.clientX : 0;
    let y = typeof e.clientY === 'number' && e.clientY > 0 ? e.clientY : 0;
    let matchedEl = null;
    if (e.target instanceof Element) {
      matchedEl = e.target.closest(
        '[data-card-key], .item-card, .announcement-card, button, a, [role="button"], [role="tab"], .course-row'
      );
      if (matchedEl) {
        const r = readElementRect(matchedEl);
        if (r) {
          lastTriggerRecord = { el: matchedEl, rect: r, atMs: Date.now() };
          if (!x && !y) {
            x = r.left + r.width / 2;
            y = r.top + r.height / 2;
          }
        }
      }
    }
    if (x > 0 || y > 0) {
      lastPointerOrigin = { x, y, atMs: Date.now() };
    }
  };
  document.addEventListener('pointerdown', record, { capture: true, passive: true });
  document.addEventListener('click', record, { capture: true, passive: true });
}

export function getRecentTriggerElement(maxAgeMs = 850) {
  if (Date.now() - lastTriggerRecord.atMs > maxAgeMs) return null;
  if (lastTriggerRecord.el instanceof Element && lastTriggerRecord.el.isConnected) {
    return lastTriggerRecord.el;
  }
  return null;
}

export function getRecentTriggerRect(triggerEl = null, maxAgeMs = 850) {
  const direct = readElementRect(triggerEl);
  if (direct) return direct;
  if (Date.now() - lastTriggerRecord.atMs <= maxAgeMs) {
    const live = readElementRect(lastTriggerRecord.el);
    if (live) return live;
    if (lastTriggerRecord.rect) return { ...lastTriggerRecord.rect };
  }
  if (Date.now() - lastPointerOrigin.atMs <= maxAgeMs && (lastPointerOrigin.x > 0 || lastPointerOrigin.y > 0)) {
    return {
      left: lastPointerOrigin.x - 24,
      top: lastPointerOrigin.y - 18,
      width: 48,
      height: 36
    };
  }
  return null;
}

export function getRecentTriggerOrigin(triggerEl = null) {
  const rect = getRecentTriggerRect(triggerEl);
  if (rect) {
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return null;
}

/**
 * Pure FLIP geometry helper: computes the transform that maps a target surface
 * (`toRect`) back onto a source card/button (`fromRect`) using center translation
 * and clamped non-degenerate scaling.
 */
export function computeFlipTransform(fromRect, toRect, { minScale = 0.2, maxScale = 1.0 } = {}) {
  if (!fromRect || !toRect || toRect.width <= 0 || toRect.height <= 0 || fromRect.width <= 0 || fromRect.height <= 0) {
    return null;
  }
  const fromCx = fromRect.left + fromRect.width / 2;
  const fromCy = fromRect.top + fromRect.height / 2;
  const toCx = toRect.left + toRect.width / 2;
  const toCy = toRect.top + toRect.height / 2;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sx = clamp(fromRect.width / toRect.width, minScale, maxScale);
  const sy = clamp(fromRect.height / toRect.height, minScale, maxScale);
  const dx = fromCx - toCx;
  const dy = fromCy - toCy;

  // Origin percent inside target element closest to the trigger button/card
  const originXPct = clamp(((fromCx - toRect.left) / toRect.width) * 100, 6, 94);
  const originYPct = clamp(((fromCy - toRect.top) / toRect.height) * 100, 6, 94);

  return { dx, dy, sx, sy, originXPct, originYPct };
}

/**
 * Captures the exact viewport slot and corner radius of a tapped card before
 * opening its full-screen detail view so the detail surface morphs seamlessly
 * out of that exact card and collapses back into it on Back/close.
 */
export function captureCardTransitionOrigin(elOrEvent = null, cardKey = '') {
  let cardEl = null;
  if (elOrEvent instanceof Element) {
    cardEl = elOrEvent.closest('[data-card-key]') || elOrEvent;
  } else if (elOrEvent && elOrEvent.currentTarget instanceof Element) {
    cardEl = elOrEvent.currentTarget.closest('[data-card-key]') || elOrEvent.currentTarget;
  } else if (elOrEvent && elOrEvent.target instanceof Element) {
    cardEl = elOrEvent.target.closest('[data-card-key], .item-card, .announcement-card');
  }
  if (!cardEl && cardKey && typeof document !== 'undefined') {
    try {
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(String(cardKey))
        : String(cardKey).replace(/"/g, '\\"');
      cardEl = document.querySelector(`[data-card-key="${escaped}"]`);
    } catch {
      cardEl = null;
    }
  }
  if (!cardEl) {
    cardEl = getRecentTriggerElement();
  }
  const rect = readElementRect(cardEl) || getRecentTriggerRect();
  if (!rect) return null;
  let borderRadius = '22px';
  if (cardEl && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const computed = window.getComputedStyle(cardEl).borderRadius;
      if (computed && computed !== '0px') borderRadius = computed;
    } catch {
      // Keep default 22px
    }
  }
  return {
    cardKey: String(cardKey || cardEl?.getAttribute?.('data-card-key') || ''),
    rect,
    borderRadius,
    atMs: Date.now()
  };
}

function cancelElementAnimations(el) {
  if (!el || typeof el.getAnimations !== 'function') return;
  try {
    el.getAnimations().forEach((anim) => anim.cancel());
  } catch {
    // Ignore unsupported animation APIs
  }
}

function findLiveCardRect(cardKey, rootContainer = typeof document !== 'undefined' ? document : null) {
  if (!cardKey || !rootContainer || typeof rootContainer.querySelector !== 'function') return null;
  try {
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(String(cardKey))
      : String(cardKey).replace(/"/g, '\\"');
    const cardEl = rootContainer.querySelector(`[data-card-key="${escaped}"]`);
    return readElementRect(cardEl);
  } catch {
    return null;
  }
}

/**
 * Expands a full-screen detail overlay continuously from the tapped card's
 * exact list/grid position (FLIP morph via WAAPI). Fast non-linear ease-out,
 * zero flicker, and clean reduced-motion fallback.
 */
export function animateCardToDetail(
  overlayEl,
  origin = null,
  { durationMs = CARD_ENTER_MS, onFrameWake = null } = {}
) {
  if (!(overlayEl instanceof HTMLElement)) return false;
  // Capture live mid-flight visual state before cancelling so rapid open/close/open retargets smoothly
  const hadRunningAnim =
    typeof overlayEl.getAnimations === 'function' &&
    overlayEl.getAnimations().some((a) => a.playState === 'running');
  let liveComputedTransform = '';
  let liveComputedOpacity = '';
  if (hadRunningAnim && typeof window !== 'undefined') {
    try {
      const cs = window.getComputedStyle(overlayEl);
      if (cs.transform && cs.transform !== 'none') liveComputedTransform = cs.transform;
      if (cs.opacity) liveComputedOpacity = cs.opacity;
    } catch {
      // Fall back to fresh origin rect
    }
  }
  cancelElementAnimations(overlayEl);
  if (isReducedMotion() || typeof overlayEl.animate !== 'function') {
    delete overlayEl.dataset.flipManaged;
    overlayEl.classList.remove('is-entering');
    return false;
  }
  const toRect = readElementRect(overlayEl);
  const fromRect = origin?.rect || getRecentTriggerRect();
  const flip = computeFlipTransform(fromRect, toRect, { minScale: 0.16, maxScale: 1 });
  if (!flip && !liveComputedTransform) return false;

  overlayEl.dataset.flipManaged = 'true';
  overlayEl.classList.remove('is-entering');
  overlayEl.style.transformOrigin = '50% 50%';
  const startRadius = origin?.borderRadius || '22px';
  const startTransform =
    liveComputedTransform ||
    `translate3d(${flip.dx.toFixed(1)}px, ${flip.dy.toFixed(1)}px, 0) scale(${flip.sx.toFixed(4)}, ${flip.sy.toFixed(4)})`;
  const startOpacity = liveComputedOpacity ? Number(liveComputedOpacity) : 0.72;

  try {
    const anim = overlayEl.animate(
      [
        {
          transform: startTransform,
          borderRadius: startRadius,
          opacity: Number.isFinite(startOpacity) ? startOpacity : 0.72,
          boxShadow: '0 22px 48px rgba(15, 23, 42, 0.24)'
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1, 1)',
          borderRadius: '0px',
          opacity: 1,
          boxShadow: '0 0 0 rgba(15, 23, 42, 0)'
        }
      ],
      {
        duration: durationMs,
        easing: MOTION_EASE_OUT,
        fill: 'none'
      }
    );
    const inner = overlayEl.firstElementChild;
    if (inner instanceof HTMLElement && typeof inner.animate === 'function') {
      cancelElementAnimations(inner);
      inner.animate(
        [
          { opacity: 0.45 },
          { opacity: 1 }
        ],
        {
          duration: Math.round(durationMs * 0.68),
          easing: MOTION_EASE_OUT,
          fill: 'none'
        }
      );
    }
    if (typeof onFrameWake === 'function') onFrameWake(durationMs + 60);
    anim.onfinish = () => {
      overlayEl.style.transformOrigin = '';
    };
    return true;
  } catch {
    delete overlayEl.dataset.flipManaged;
    return false;
  }
}

/**
 * Reverses the card-to-detail transition: shrinks the detail overlay directly
 * back into the original card's exact live slot in the list/grid. Strictly
 * faster than entrance (160ms vs 250ms) and respects reduced motion.
 */
export function animateDetailBackToCard(
  overlayEl,
  {
    cardKey = '',
    fallbackRect = null,
    borderRadius = '22px',
    rootContainer = typeof document !== 'undefined' ? document : null,
    durationMs = CARD_EXIT_MS,
    onFrameWake = null,
    onDone = null
  } = {}
) {
  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (typeof onDone === 'function') onDone();
  };

  if (!(overlayEl instanceof HTMLElement) || isReducedMotion() || typeof overlayEl.animate !== 'function') {
    finishOnce();
    return null;
  }

  // Read live mid-flight visual transform so closing mid-open reverses smoothly from current frame
  let startTransform = 'translate3d(0, 0, 0) scale(1, 1)';
  let startOpacity = 1;
  if (typeof overlayEl.getAnimations === 'function' && overlayEl.getAnimations().some((a) => a.playState === 'running')) {
    try {
      const cs = window.getComputedStyle(overlayEl);
      if (cs.transform && cs.transform !== 'none') startTransform = cs.transform;
      if (cs.opacity) startOpacity = Number(cs.opacity) || 1;
    } catch {
      // Keep default identity start
    }
  }
  cancelElementAnimations(overlayEl);
  const fromRect = readElementRect(overlayEl);
  const targetRect = findLiveCardRect(cardKey, rootContainer) || fallbackRect;
  const flip = computeFlipTransform(targetRect, fromRect, { minScale: 0.16, maxScale: 1 });

  overlayEl.dataset.flipManaged = 'true';
  overlayEl.classList.remove('is-entering', 'closing');
  overlayEl.style.pointerEvents = 'none';
  overlayEl.style.transformOrigin = '50% 50%';

  const endTransform = flip
    ? `translate3d(${flip.dx.toFixed(1)}px, ${flip.dy.toFixed(1)}px, 0) scale(${flip.sx.toFixed(4)}, ${flip.sy.toFixed(4)})`
    : 'translate3d(0, 14px, 0) scale(0.96)';

  const safetyTimer = setTimeout(finishOnce, durationMs + 50);
  try {
    const anim = overlayEl.animate(
      [
        {
          transform: startTransform,
          borderRadius: '0px',
          opacity: startOpacity
        },
        {
          transform: endTransform,
          borderRadius: flip ? borderRadius : '16px',
          opacity: 0.12
        }
      ],
      {
        duration: durationMs,
        easing: MOTION_EASE_EXIT,
        fill: 'forwards'
      }
    );
    if (typeof onFrameWake === 'function') onFrameWake(durationMs + 50);
    anim.onfinish = () => {
      clearTimeout(safetyTimer);
      finishOnce();
    };
    anim.oncancel = () => {
      clearTimeout(safetyTimer);
    };
    return () => {
      clearTimeout(safetyTimer);
      anim.cancel();
    };
  } catch {
    clearTimeout(safetyTimer);
    finishOnce();
    return null;
  }
}

/**
 * Sets CSS custom properties on a modal/sheet/overlay so it opens from the tapped
 * trigger button and reverses cleanly back to the exact same origin on close.
 */
export function applyTriggerOriginToElement(targetEl, triggerEl = null) {
  if (!targetEl || isReducedMotion() || typeof window === 'undefined') return;
  const origin = getRecentTriggerOrigin(triggerEl);
  if (!origin) return;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const oxPct = clamp(Math.round((origin.x / vw) * 100), 8, 92);
  const oyPct = clamp(Math.round((origin.y / vh) * 100), 8, 92);
  const dx = clamp(Math.round((origin.x - vw / 2) * 0.28), -96, 96);
  const dy = clamp(Math.round((origin.y - vh / 2) * 0.26), -84, 84);
  targetEl.style.setProperty('--origin-x', `${oxPct}%`);
  targetEl.style.setProperty('--origin-y', `${oyPct}%`);
  targetEl.style.setProperty('--origin-dx', `${dx}px`);
  targetEl.style.setProperty('--origin-dy', `${dy}px`);
  targetEl.classList.add('has-trigger-origin');
}

/**
 * Grows a modal, sheet, or menu panel directly out of the button/card that opened
 * it and stores that anchor so closing collapses it back into the same control.
 */
export function animateSheetFromTrigger(
  backdropEl,
  sheetEl,
  triggerEl = null,
  { durationMs = SHEET_ENTER_MS, onFrameWake = null } = {}
) {
  if (!(sheetEl instanceof HTMLElement)) return false;
  applyTriggerOriginToElement(sheetEl, triggerEl);
  const resolvedTrigger =
    triggerEl instanceof Element && triggerEl.isConnected
      ? triggerEl
      : getRecentTriggerElement();
  const triggerRect = getRecentTriggerRect(resolvedTrigger);
  sheetEl._dtTriggerMeta = {
    el: resolvedTrigger || null,
    rect: triggerRect || null
  };

  if (isReducedMotion() || typeof sheetEl.animate !== 'function') {
    if (backdropEl instanceof HTMLElement) delete backdropEl.dataset.flipManaged;
    delete sheetEl.dataset.flipManaged;
    return false;
  }

  const sheetRect = readElementRect(sheetEl);
  const flip = computeFlipTransform(triggerRect, sheetRect, { minScale: 0.34, maxScale: 0.94 });
  if (!flip) return false;

  if (backdropEl instanceof HTMLElement) {
    cancelElementAnimations(backdropEl);
    backdropEl.dataset.flipManaged = 'true';
    backdropEl.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: Math.min(180, durationMs), easing: MOTION_EASE_OUT_SOFT, fill: 'none' }
    );
  }

  cancelElementAnimations(sheetEl);
  sheetEl.dataset.flipManaged = 'true';
  sheetEl.style.transformOrigin = '50% 50%';
  // Pull starting displacement smoothly toward the trigger control so the sheet visibly
  // emerges from that exact button/card without extreme aspect-ratio distortion.
  const startScale = Math.max(0.46, Math.min(0.86, Math.sqrt(flip.sx * flip.sy) * 1.15));
  const pull = 0.62;
  const startDx = flip.dx * pull;
  const startDy = flip.dy * pull;

  try {
    const anim = sheetEl.animate(
      [
        {
          transform: `translate3d(${startDx.toFixed(1)}px, ${startDy.toFixed(1)}px, 0) scale(${startScale.toFixed(3)})`,
          opacity: 0.25
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1)',
          opacity: 1
        }
      ],
      {
        duration: durationMs,
        easing: MOTION_EASE_SPRING,
        fill: 'none'
      }
    );
    if (typeof onFrameWake === 'function') onFrameWake(durationMs + 50);
    anim.onfinish = () => {
      sheetEl.style.transformOrigin = '';
    };
    return true;
  } catch {
    if (backdropEl instanceof HTMLElement) delete backdropEl.dataset.flipManaged;
    delete sheetEl.dataset.flipManaged;
    return false;
  }
}

/**
 * Collapses a modal, sheet, or menu panel smoothly back into the button/card that
 * opened it (faster exit than entrance: 145ms vs 230ms).
 */
export function animateSheetBackToTrigger(
  backdropEl,
  sheetEl,
  triggerEl = null,
  { durationMs = SHEET_EXIT_MS, onDone = null } = {}
) {
  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (typeof onDone === 'function') onDone();
  };

  if (!(sheetEl instanceof HTMLElement) || isReducedMotion() || typeof sheetEl.animate !== 'function') {
    finishOnce();
    return null;
  }

  const savedMeta = sheetEl._dtTriggerMeta || null;
  const liveRect =
    readElementRect(triggerEl) ||
    readElementRect(savedMeta?.el) ||
    savedMeta?.rect ||
    null;
  const sheetRect = readElementRect(sheetEl);
  const flip = computeFlipTransform(liveRect, sheetRect, { minScale: 0.34, maxScale: 0.94 });

  if (backdropEl instanceof HTMLElement) {
    cancelElementAnimations(backdropEl);
    backdropEl.dataset.flipManaged = 'true';
    backdropEl.style.pointerEvents = 'none';
    backdropEl.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration: durationMs, easing: MOTION_EASE_EXIT, fill: 'forwards' }
    );
  }

  let startTransform = 'translate3d(0, 0, 0) scale(1)';
  let startOpacity = 1;
  if (typeof sheetEl.getAnimations === 'function' && sheetEl.getAnimations().some((a) => a.playState === 'running')) {
    try {
      const cs = window.getComputedStyle(sheetEl);
      if (cs.transform && cs.transform !== 'none') startTransform = cs.transform;
      if (cs.opacity) startOpacity = Number(cs.opacity) || 1;
    } catch {
      // Keep default identity start
    }
  }
  cancelElementAnimations(sheetEl);
  sheetEl.dataset.flipManaged = 'true';
  sheetEl.style.transformOrigin = '50% 50%';

  let endTransform = 'translate3d(0, 12px, 0) scale(0.93)';
  if (flip) {
    const endScale = Math.max(0.46, Math.min(0.86, Math.sqrt(flip.sx * flip.sy) * 1.15));
    const pull = 0.62;
    endTransform = `translate3d(${(flip.dx * pull).toFixed(1)}px, ${(flip.dy * pull).toFixed(1)}px, 0) scale(${endScale.toFixed(3)})`;
  }

  const safetyTimer = setTimeout(finishOnce, durationMs + 50);
  try {
    const anim = sheetEl.animate(
      [
        { transform: startTransform, opacity: startOpacity },
        { transform: endTransform, opacity: 0.05 }
      ],
      {
        duration: durationMs,
        easing: MOTION_EASE_EXIT,
        fill: 'forwards'
      }
    );
    anim.onfinish = () => {
      clearTimeout(safetyTimer);
      finishOnce();
    };
    anim.oncancel = () => {
      clearTimeout(safetyTimer);
    };
    return () => {
      clearTimeout(safetyTimer);
      anim.cancel();
    };
  } catch {
    clearTimeout(safetyTimer);
    finishOnce();
    return null;
  }
}

/**
 * Quietly dims the underlying workspace shell while a modal/confirmation dialog is active
 * so user attention stays focused on a single decision.
 */
export function syncStageFocus(isStaged, { critical = false } = {}) {
  if (typeof document === 'undefined') return;
  const appRoot = document.getElementById('app-root');
  if (!appRoot) return;
  appRoot.classList.toggle('is-modal-staged', Boolean(isStaged));
  appRoot.classList.toggle('is-modal-staged-critical', Boolean(isStaged && critical));
}

/**
 * Crossfades an icon node inside a slot with subtle scale & blur instead of hard swapping.
 * Falls back to an immediate replace under prefers-reduced-motion.
 */
export function crossfadeSwapIcon(slotEl, nextIconNode, { animate = true } = {}) {
  if (!(slotEl instanceof Element) || !nextIconNode) return;
  if (!animate || isReducedMotion()) {
    slotEl.replaceChildren(nextIconNode);
    return;
  }
  const wrapper = document.createElement('span');
  wrapper.className = 'dt-icon-swap';
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.appendChild(nextIconNode);
  slotEl.replaceChildren(wrapper);
}

/**
 * Dark/Light circular wipe spreading from the tapped theme toggle button.
 * Uses View Transitions API when available, with a smooth radial veil fallback.
 */
export function runThemeCircularWipe(triggerElOrEvent, applyThemeFn) {
  if (typeof applyThemeFn !== 'function') return;
  if (isReducedMotion() || typeof document === 'undefined' || typeof window === 'undefined') {
    applyThemeFn();
    return;
  }

  let x = window.innerWidth - 44;
  let y = 36;
  if (triggerElOrEvent && typeof triggerElOrEvent === 'object') {
    if (typeof triggerElOrEvent.clientX === 'number' && triggerElOrEvent.clientX > 0) {
      x = triggerElOrEvent.clientX;
      y = triggerElOrEvent.clientY;
    } else if (triggerElOrEvent.currentTarget instanceof Element) {
      const r = triggerElOrEvent.currentTarget.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    } else if (triggerElOrEvent instanceof Element) {
      const r = triggerElOrEvent.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    } else {
      const recent = getRecentTriggerOrigin();
      if (recent) {
        x = recent.x;
        y = recent.y;
      }
    }
  } else {
    const recent = getRecentTriggerOrigin();
    if (recent) {
      x = recent.x;
      y = recent.y;
    }
  }

  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  if (typeof document.startViewTransition === 'function') {
    try {
      document.documentElement.classList.add('theme-wiping');
      const vt = document.startViewTransition(() => {
        applyThemeFn();
      });
      vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${Math.ceil(maxRadius)}px at ${x}px ${y}px)`
              ]
            },
            {
              duration: 280,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              pseudoElement: '::view-transition-new(root)'
            }
          );
        })
        .catch(() => {})
        .finally(() => {
          vt.finished.finally(() => {
            document.documentElement.classList.remove('theme-wiping');
          });
        });
      return;
    } catch {
      document.documentElement.classList.remove('theme-wiping');
    }
  }

  // Fallback radial wipe veil for browsers without View Transitions API
  const veil = document.createElement('div');
  veil.className = 'theme-wipe-veil';
  veil.style.setProperty('--wipe-x', `${Math.round(x)}px`);
  veil.style.setProperty('--wipe-y', `${Math.round(y)}px`);
  veil.style.setProperty('--wipe-r', `${Math.ceil(maxRadius)}px`);
  document.body.appendChild(veil);
  applyThemeFn();
  requestAnimationFrame(() => veil.classList.add('is-expanding'));
  setTimeout(() => veil.remove(), 300);
}

/**
 * Rolling digit odometer for counts, totals, percentages, and numeric grades.
 * Preserves previous values across full DOM re-renders keyed by `key`.
 */
export function createOdometerNode(key, value, { className = '' } = {}) {
  const nextText = String(value ?? '');
  const prevText = odometerPrevValues.has(key) ? odometerPrevValues.get(key) : nextText;
  if (odometerPrevValues.size > ODOMETER_CACHE_MAX && !odometerPrevValues.has(key)) {
    const firstKey = odometerPrevValues.keys().next().value;
    if (firstKey !== undefined) odometerPrevValues.delete(firstKey);
  }
  odometerPrevValues.set(key, nextText);

  const root = document.createElement('span');
  root.className = `odometer${className ? ` ${className}` : ''}`;
  root.setAttribute('aria-label', nextText);

  if (isReducedMotion() || prevText === nextText || !/\d/.test(nextText)) {
    root.textContent = nextText;
    return root;
  }

  // Right-align digits for natural place-value rolling when length changes
  const paddedPrev = prevText.padStart(nextText.length, ' ');
  const tracksToAnimate = [];

  for (let i = 0; i < nextText.length; i += 1) {
    const ch = nextText[i];
    if (ch >= '0' && ch <= '9') {
      const targetDigit = Number(ch);
      const prevChar = paddedPrev[i];
      const startDigit = prevChar >= '0' && prevChar <= '9' ? Number(prevChar) : targetDigit;

      const col = document.createElement('span');
      col.className = 'odometer-col';
      col.setAttribute('aria-hidden', 'true');

      const track = document.createElement('span');
      track.className = 'odometer-track';
      for (let d = 0; d <= 9; d += 1) {
        const cell = document.createElement('span');
        cell.className = 'odometer-digit';
        cell.textContent = String(d);
        track.appendChild(cell);
      }
      track.style.transform = `translate3d(0, ${-startDigit}em, 0)`;
      col.appendChild(track);
      root.appendChild(col);

      if (startDigit !== targetDigit) {
        tracksToAnimate.push({ track, targetDigit });
      }
    } else {
      const sep = document.createElement('span');
      sep.className = 'odometer-static';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = ch;
      root.appendChild(sep);
    }
  }

  if (tracksToAnimate.length) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const { track, targetDigit } of tracksToAnimate) {
          track.classList.add('is-rolling');
          track.style.transform = `translate3d(0, ${-targetDigit}em, 0)`;
        }
      });
    });
  }

  return root;
}

/**
 * Mark an item/note id as just completed so its checkmark SVG animates circle-close + tick-draw.
 */
export function markCheckCompletedNow(id) {
  if (!id) return;
  recentlyCompletedIds.set(String(id), Date.now());
  if (recentlyCompletedIds.size > 64) {
    const cutoff = Date.now() - 1500;
    for (const [k, ts] of recentlyCompletedIds.entries()) {
      if (ts < cutoff) recentlyCompletedIds.delete(k);
    }
  }
}

export function consumeJustCompleted(id) {
  if (!id) return false;
  const key = String(id);
  const ts = recentlyCompletedIds.get(key);
  if (!ts) return false;
  if (Date.now() - ts <= 900) {
    recentlyCompletedIds.delete(key);
    return true;
  }
  recentlyCompletedIds.delete(key);
  return false;
}

/**
 * Builds the self-drawing checkmark SVG (closing ring + drawing tick).
 */
export function createCheckmarkSvg(checked, animateDraw = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute(
    'class',
    `check-draw-svg${checked ? ' is-checked' : ''}${animateDraw && !isReducedMotion() ? ' is-drawing' : ''}`
  );

  const ring = document.createElementNS(ns, 'circle');
  ring.setAttribute('class', 'check-draw-ring');
  ring.setAttribute('cx', '12');
  ring.setAttribute('cy', '12');
  ring.setAttribute('r', '10');
  ring.setAttribute('pathLength', '100');
  ring.setAttribute('fill', 'none');
  svg.appendChild(ring);

  const tick = document.createElementNS(ns, 'path');
  tick.setAttribute('class', 'check-draw-tick');
  tick.setAttribute('d', 'M6.5 12.6L10.3 16.2L17.6 8.6');
  tick.setAttribute('pathLength', '100');
  tick.setAttribute('fill', 'none');
  tick.setAttribute('stroke', 'currentColor');
  tick.setAttribute('stroke-width', '2.4');
  tick.setAttribute('stroke-linecap', 'round');
  tick.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(tick);

  return svg;
}

/**
 * Toast Stack controller: renders up to 3 active notifications in a clean, evenly spaced
 * vertical stack with independent enter/exit transitions (zero negative-margin overlap or
 * animation-fill-mode cascade flashing). Action buttons (Refresh, Undo) stay immediately
 * visible and clickable at all times with independent pause/resume countdown timers.
 */
export function createToastStackController(toastRoot, elFn) {
  const MAX_STACK = 3;
  const entries = [];
  let paused = false;

  const pauseAllTimers = () => {
    if (paused) return;
    paused = true;
    const now = performance.now();
    entries.forEach((entry) => {
      if (entry.dismissed || !entry.timer || !entry.totalMs) return;
      clearTimeout(entry.timer);
      entry.timer = null;
      const elapsed = Math.max(0, now - entry.startedAt);
      entry.remainingMs = Math.max(120, entry.remainingMs - elapsed);
      if (entry.timerFillEl) {
        const pct = Math.max(0, Math.min(1, entry.remainingMs / entry.totalMs));
        entry.timerFillEl.style.transition = 'none';
        entry.timerFillEl.style.transform = `scaleX(${pct.toFixed(4)})`;
      }
    });
  };

  const resumeAllTimers = () => {
    if (!paused) return;
    paused = false;
    const now = performance.now();
    entries.forEach((entry) => {
      if (entry.dismissed || !entry.totalMs || entry.remainingMs <= 0) return;
      entry.startedAt = now;
      entry.timer = setTimeout(() => dismissEntry(entry, { reason: 'timeout' }), entry.remainingMs);
      if (entry.timerFillEl && !isReducedMotion()) {
        void entry.timerFillEl.offsetWidth;
        entry.timerFillEl.style.transition = `transform ${Math.round(entry.remainingMs)}ms linear`;
        entry.timerFillEl.style.transform = 'scaleX(0)';
      }
    });
  };

  if (toastRoot) {
    toastRoot.classList.add('toast-stack');
    toastRoot.classList.remove('is-expanded');
    toastRoot.addEventListener('pointerenter', () => {
      pauseAllTimers();
    });
    toastRoot.addEventListener('pointerleave', () => {
      if (typeof document === 'undefined' || !toastRoot.contains(document.activeElement)) {
        resumeAllTimers();
      }
    });
    toastRoot.addEventListener('focusin', () => {
      pauseAllTimers();
    });
    toastRoot.addEventListener('focusout', (e) => {
      if (!toastRoot.contains(e.relatedTarget)) {
        resumeAllTimers();
      }
    });
    toastRoot.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && entries.length > 0) {
        e.preventDefault();
        dismissEntry(entries[entries.length - 1], { reason: 'dismiss' });
      }
    });
  }

  function syncPositions() {
    if (!toastRoot) return;
    const total = entries.length;
    toastRoot.dataset.stackCount = String(total);
    entries.forEach((entry, idx) => {
      const depthFromFront = total - 1 - idx; // 0 = newest (bottom/front)
      entry.node.style.setProperty('--toast-depth', String(depthFromFront));
      entry.node.dataset.depth = String(depthFromFront);
    });
  }

  function fireExpireOnce(entry) {
    if (!entry || entry.actionHandled || entry.expireHandled) return;
    entry.expireHandled = true;
    if (typeof entry.onExpire === 'function') {
      try {
        Promise.resolve(entry.onExpire()).catch(() => {});
      } catch {
        // Ignore commit errors handled by caller
      }
    }
  }

  function dismissEntry(entry, { reason = 'timeout' } = {}) {
    if (!entry || entry.dismissed) return;
    entry.dismissed = true;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    const idx = entries.indexOf(entry);
    if (idx !== -1) entries.splice(idx, 1);
    syncPositions();

    if (reason !== 'action') {
      fireExpireOnce(entry);
    }

    const node = entry.node;
    if (!node) return;

    if (isReducedMotion()) {
      node.remove();
      return;
    }

    // Lock current height before folding so sibling toasts glide smoothly with zero layout jump
    const rectHeight = typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect().height : 0;
    if (rectHeight > 0) {
      node.style.maxHeight = `${Math.ceil(rectHeight)}px`;
    }
    node.classList.remove('is-entering');
    if (typeof node.offsetHeight === 'number') {
      void node.offsetHeight;
    }
    node.classList.add('closing');
    node.style.maxHeight = '0px';

    setTimeout(() => {
      if (node.parentNode) node.remove();
    }, 210);
  }

  function flushPending() {
    const snapshot = [...entries];
    snapshot.forEach((entry) => {
      if (!entry.actionHandled) {
        fireExpireOnce(entry);
      }
    });
  }

  function pickEvictionCandidate() {
    // Prefer evicting the oldest auto-dismissing toast so persistent action toasts
    // (like "Web update ready — Refresh", durationMs: 0) stay visible and clickable.
    const timed = entries.find((e) => e.totalMs > 0 && !e.actionLabel);
    if (timed) return timed;
    const timedAction = entries.find((e) => e.totalMs > 0);
    if (timedAction) return timedAction;
    return entries[0];
  }

  function push(message, { actionLabel = null, onAction = null, onExpire = null, durationMs, actionAriaLabel = null } = {}) {
    if (!toastRoot || !message) return null;

    // Dedupe identical active plain or persistent action toasts (e.g. duplicate web-update banners)
    const duplicate = entries.find(
      (item) =>
        !item.dismissed &&
        item.message === message &&
        (item.actionLabel || null) === (actionLabel || null) &&
        !onExpire &&
        !item.onExpire
    );
    if (duplicate) {
      if (duplicate.timer) {
        clearTimeout(duplicate.timer);
        duplicate.timer = null;
      }
      const timeout = durationMs !== undefined ? durationMs : actionLabel ? 6000 : 3200;
      duplicate.totalMs = timeout > 0 ? timeout : 0;
      duplicate.remainingMs = timeout > 0 ? timeout : 0;
      duplicate.startedAt = performance.now();
      if (timeout > 0 && !paused) {
        duplicate.timer = setTimeout(() => dismissEntry(duplicate, { reason: 'timeout' }), timeout);
      }
      return duplicate;
    }

    while (entries.length >= MAX_STACK) {
      const victim = pickEvictionCandidate();
      if (!victim) break;
      dismissEntry(victim, { reason: 'evict' });
    }

    const timeout = durationMs !== undefined ? durationMs : actionLabel ? 6000 : 3200;
    const entry = {
      message,
      actionLabel,
      onExpire,
      node: null,
      timer: null,
      timerFillEl: null,
      totalMs: timeout > 0 ? timeout : 0,
      remainingMs: timeout > 0 ? timeout : 0,
      startedAt: performance.now(),
      actionHandled: false,
      expireHandled: false,
      dismissed: false
    };

    const timerFill =
      actionLabel && timeout > 0
        ? elFn('span', { className: 'toast-timer-fill', 'aria-hidden': 'true' })
        : null;
    const timerBar = timerFill
      ? elFn('span', { className: 'toast-timer-bar', 'aria-hidden': 'true' }, timerFill)
      : null;

    const reduced = isReducedMotion();
    const node = elFn(
      'div',
      {
        className: `toast${actionLabel ? ' toast-with-action' : ''}${reduced ? '' : ' is-entering'}`,
        role: 'status',
        onClick: (e) => {
          if (e.target && typeof e.target.closest === 'function' && e.target.closest('.toast-action-btn')) return;
          dismissEntry(entry, { reason: 'dismiss' });
        }
      },
      elFn('span', { className: 'toast-message' }, message),
      actionLabel && typeof onAction === 'function'
        ? elFn(
            'button',
            {
              type: 'button',
              className: 'toast-action-btn',
              'aria-label': actionAriaLabel || `${actionLabel}: ${message}`,
              onClick: async (e) => {
                e.stopPropagation();
                if (entry.actionHandled || entry.expireHandled) return;
                entry.actionHandled = true;
                dismissEntry(entry, { reason: 'action' });
                await onAction();
              }
            },
            actionLabel
          )
        : null,
      timerBar
    );

    entry.node = node;
    entry.timerFillEl = timerFill;
    entries.push(entry);
    toastRoot.appendChild(node);
    syncPositions();

    if (!reduced) {
      const revealEnter = () => {
        if (!entry.dismissed && node.isConnected !== false) {
          node.classList.remove('is-entering');
        }
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(revealEnter));
      } else {
        revealEnter();
      }
    }

    if (timerFill) {
      timerFill.style.transform = 'scaleX(1)';
      if (!reduced && !paused) {
        const startBar = () => {
          if (!entry.dismissed && !paused && timerFill.isConnected !== false) {
            timerFill.style.transition = `transform ${Math.round(entry.remainingMs)}ms linear`;
            timerFill.style.transform = 'scaleX(0)';
          }
        };
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => requestAnimationFrame(startBar));
        } else {
          startBar();
        }
      }
    }

    if (timeout > 0 && !paused) {
      entry.startedAt = performance.now();
      entry.timer = setTimeout(() => dismissEntry(entry, { reason: 'timeout' }), timeout);
    }

    return entry;
  }

  function dismissAll() {
    const snapshot = [...entries];
    snapshot.forEach((entry) => dismissEntry(entry, { reason: 'dismiss' }));
  }

  return {
    push,
    flushPending,
    dismissAll,
    getActiveEntries: () => [...entries]
  };
}

/**
 * Folds a list row away cleanly (160ms ease-out) before executing the delete callback.
 */
export async function collapseRowAndRun(selectorOrElement, actionFn) {
  const target =
    typeof selectorOrElement === 'string' && typeof document !== 'undefined'
      ? document.querySelector(selectorOrElement)
      : selectorOrElement;

  if (!target || isReducedMotion()) {
    return actionFn();
  }

  const height = target.getBoundingClientRect().height;
  target.style.maxHeight = `${Math.ceil(height)}px`;
  target.style.overflow = 'hidden';
  target.classList.add('is-collapsing');
  await new Promise((resolve) => setTimeout(resolve, 160));
  return actionFn();
}

/**
 * Wraps a task or note card with horizontal swipe actions (slide row, actions stretch in behind it).
 * Stops propagation only when an active horizontal card swipe locks so main tab swipes stay smooth.
 */
export function wrapCardWithSwipeActions(
  cardEl,
  { done = false, onToggleComplete = null, onDelete = null, itemId = '' } = {}
) {
  if (!cardEl || (!onToggleComplete && !onDelete)) return cardEl;

  const wrapper = document.createElement('div');
  wrapper.className = 'swipe-row-wrap';
  if (itemId) wrapper.dataset.rowId = String(itemId);

  const leftAction = document.createElement('div');
  leftAction.className = `swipe-action-pane swipe-action-complete${done ? ' is-undo' : ''}`;
  leftAction.setAttribute('aria-hidden', 'true');
  leftAction.innerHTML = `<span class="swipe-action-pill">${done ? 'Mark Due' : 'Done'}</span>`;

  const rightAction = onDelete ? document.createElement('div') : null;
  if (rightAction) {
    rightAction.className = 'swipe-action-pane swipe-action-delete';
    rightAction.setAttribute('aria-hidden', 'true');
    rightAction.innerHTML = '<span class="swipe-action-pill">Delete</span>';
  }

  const track = document.createElement('div');
  track.className = 'swipe-action-backdrop';
  track.appendChild(leftAction);
  if (rightAction) track.appendChild(rightAction);

  cardEl.classList.add('swipe-card-surface');
  wrapper.appendChild(track);
  wrapper.appendChild(cardEl);

  let startX = 0;
  let startY = 0;
  let currentDx = 0;
  let locked = false;
  let cancelled = false;
  let pointerId = null;

  const THRESHOLD = 74;
  const MAX_DRAG = 112;

  const resetVisuals = () => {
    cardEl.classList.remove('is-swiping');
    cardEl.style.transform = '';
    wrapper.classList.remove('is-swiping-right', 'is-swiping-left');
    leftAction.style.setProperty('--swipe-progress', '0');
    if (rightAction) rightAction.style.setProperty('--swipe-progress', '0');
  };

  cardEl.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1 || e.target.closest('button, input, a, .drag-handle-btn')) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentDx = 0;
      locked = false;
      cancelled = false;
      pointerId = e.touches[0].identifier;
    },
    { passive: true }
  );

  cardEl.addEventListener(
    'touchmove',
    (e) => {
      if (cancelled || pointerId === null) return;
      const touch = Array.from(e.touches).find((t) => t.identifier === pointerId);
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!locked) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          cancelled = true;
          return;
        }
        if (Math.abs(dx) < 16) return;
        if (dx < 0 && !onDelete) {
          cancelled = true;
          return;
        }
        if (dx > 0 && !onToggleComplete) {
          cancelled = true;
          return;
        }
        locked = true;
        cardEl.classList.add('is-swiping');
      }

      if (locked) {
        e.stopPropagation();
        const clamped = dx > 0
          ? Math.min(MAX_DRAG, dx * 0.85)
          : onDelete
            ? Math.max(-MAX_DRAG, dx * 0.85)
            : 0;
        currentDx = clamped;
        const progress = Math.min(1.15, Math.abs(clamped) / THRESHOLD);
        cardEl.style.transform = `translate3d(${clamped}px, 0, 0)`;
        if (clamped > 0) {
          wrapper.classList.add('is-swiping-right');
          wrapper.classList.remove('is-swiping-left');
          leftAction.style.setProperty('--swipe-progress', progress.toFixed(3));
        } else if (clamped < 0 && rightAction) {
          wrapper.classList.add('is-swiping-left');
          wrapper.classList.remove('is-swiping-right');
          rightAction.style.setProperty('--swipe-progress', progress.toFixed(3));
        }
      }
    },
    { passive: true }
  );

  const finishTouch = () => {
    if (pointerId === null) return;
    pointerId = null;
    if (!locked) return;
    const finalDx = currentDx;
    locked = false;
    resetVisuals();
    if (finalDx >= THRESHOLD && onToggleComplete) {
      onToggleComplete();
    } else if (finalDx <= -THRESHOLD && onDelete) {
      onDelete();
    }
  };

  cardEl.addEventListener('touchend', finishTouch, { passive: true });
  cardEl.addEventListener('touchcancel', finishTouch, { passive: true });

  return wrapper;
}

/**
 * Notes Drag Lift reorder: pointer-drag on a subtle grip lifts the card with an elevated
 * shadow while sibling rows smoothly part around the drop slot. Order persists locally.
 */
export function sortBySavedNoteOrder(notes, storageKey) {
  if (!Array.isArray(notes) || notes.length < 2 || !storageKey || typeof localStorage === 'undefined') {
    return notes;
  }
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return notes;
    const order = JSON.parse(raw);
    if (!Array.isArray(order) || !order.length) return notes;
    const idxMap = new Map(order.map((id, i) => [String(id), i]));
    return [...notes].sort((a, b) => {
      const ia = idxMap.has(String(a.docId)) ? idxMap.get(String(a.docId)) : Number.MAX_SAFE_INTEGER;
      const ib = idxMap.has(String(b.docId)) ? idxMap.get(String(b.docId)) : Number.MAX_SAFE_INTEGER;
      if (ia !== ib) return ia - ib;
      return 0;
    });
  } catch {
    return notes;
  }
}

export function attachNoteDragLift(listEl, { storageKey, onOrderSaved = null, onAnnounce = null } = {}) {
  if (!listEl || typeof window === 'undefined') return;
  const rows = () => Array.from(listEl.children).filter((c) => c.dataset?.noteId);

  const persistOrder = (orderedNodes) => {
    const ids = orderedNodes.map((node) => node.dataset.noteId).filter(Boolean);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(ids));
      } catch {
        // Ignore storage quota errors
      }
    }
    if (typeof onOrderSaved === 'function') onOrderSaved(ids);
  };

  // Keyboard alternative to drag-and-drop: ArrowUp / ArrowDown on a focused reorder handle
  listEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const handle = e.target instanceof Element ? e.target.closest('.note-drag-handle') : null;
    if (!handle) return;
    const item = handle.closest('[data-note-id]');
    if (!item || item.parentElement !== listEl) return;

    const items = rows();
    const idx = items.indexOf(item);
    if (idx === -1 || items.length < 2) return;

    const targetIdx = e.key === 'ArrowUp' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;

    e.preventDefault();
    e.stopPropagation();

    const reordered = [...items];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    reordered.forEach((node) => listEl.appendChild(node));
    persistOrder(reordered);

    try {
      handle.focus({ preventScroll: false });
    } catch {
      handle.focus();
    }
    if (typeof onAnnounce === 'function') {
      const titleText = item.querySelector('.item-title')?.textContent?.trim() || 'Note';
      onAnnounce(`Moved ${titleText} to position ${targetIdx + 1} of ${reordered.length}.`);
    }
  });

  listEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const handle = e.target.closest('.note-drag-handle');
    if (!handle) return;
    const item = handle.closest('[data-note-id]');
    if (!item || item.parentElement !== listEl) return;

    const items = rows();
    if (items.length < 2) return;

    e.preventDefault();
    e.stopPropagation();

    const pointerId = e.pointerId;
    const startIndex = items.indexOf(item);
    const rects = items.map((elNode) => elNode.getBoundingClientRect());
    const gap =
      rects.length > 1
        ? Math.max(6, Math.round(rects[1].top - (rects[0].top + rects[0].height)))
        : 10;
    const itemHeight = rects[startIndex].height + gap;
    const startX = e.clientX;
    const startY = e.clientY;
    let currentIndex = startIndex;
    let dragStarted = false;
    let placeholderEl = null;

    try {
      handle.setPointerCapture?.(pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }

    const startDrag = () => {
      if (dragStarted) return;
      dragStarted = true;
      item.classList.add('is-drag-lifted');
      listEl.classList.add('is-reordering');

      // Insert a visible placeholder gap positioned at the active drop slot
      placeholderEl = document.createElement('div');
      placeholderEl.className = 'dt-drag-placeholder';
      placeholderEl.setAttribute('aria-hidden', 'true');
      placeholderEl.style.height = `${Math.round(rects[startIndex].height)}px`;
      placeholderEl.style.top = `${item.offsetTop}px`;
      placeholderEl.style.width = `${item.offsetWidth}px`;
      listEl.appendChild(placeholderEl);
    };

    const updatePlaceholderSlot = (targetIdx) => {
      if (!placeholderEl) return;
      const listRect = listEl.getBoundingClientRect();
      const targetTop =
        targetIdx > startIndex
          ? rects[targetIdx].bottom - listRect.top - rects[startIndex].height
          : rects[targetIdx].top - listRect.top;
      placeholderEl.style.transform = `translate3d(0, ${Math.round(targetTop - item.offsetTop)}px, 0)`;
    };

    const onMove = (moveEvt) => {
      if (moveEvt.pointerId !== undefined && moveEvt.pointerId !== pointerId) return;
      const dx = moveEvt.clientX - startX;
      const dy = moveEvt.clientY - startY;

      if (!dragStarted) {
        if (Math.hypot(dx, dy) < 6) return;
        startDrag();
      }

      item.style.transform = `translate3d(0, ${dy}px, 0) scale(1.02)`;

      const draggedCenter = rects[startIndex].top + rects[startIndex].height / 2 + dy;
      let targetIdx = startIndex;
      for (let i = 0; i < rects.length; i += 1) {
        const mid = rects[i].top + rects[i].height / 2;
        if (draggedCenter > mid) targetIdx = i;
      }
      if (targetIdx !== currentIndex) {
        currentIndex = targetIdx;
        updatePlaceholderSlot(currentIndex);
        items.forEach((sib, idx) => {
          if (sib === item) return;
          let shift = 0;
          if (startIndex < currentIndex && idx > startIndex && idx <= currentIndex) {
            shift = -itemHeight;
          } else if (startIndex > currentIndex && idx >= currentIndex && idx < startIndex) {
            shift = itemHeight;
          }
          sib.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
        });
      }
    };

    const finishDrag = (cancelled = false) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown);
      try {
        handle.releasePointerCapture?.(pointerId);
      } catch {
        // Ignore
      }

      if (placeholderEl && placeholderEl.parentNode) {
        placeholderEl.remove();
        placeholderEl = null;
      }

      if (!dragStarted) return;

      item.classList.remove('is-drag-lifted');
      listEl.classList.remove('is-reordering');

      if (cancelled || currentIndex === startIndex) {
        // Smoothly return card & siblings to original positions on cancel
        items.forEach((n) => {
          n.style.transform = '';
        });
        if (cancelled && typeof onAnnounce === 'function') {
          onAnnounce('Reorder cancelled.');
        }
        return;
      }

      items.forEach((n) => {
        n.style.transform = '';
      });

      const reordered = [...items];
      const [moved] = reordered.splice(startIndex, 1);
      reordered.splice(currentIndex, 0, moved);
      reordered.forEach((node) => listEl.appendChild(node));
      persistOrder(reordered);

      if (typeof onAnnounce === 'function') {
        const titleText = item.querySelector('.item-title')?.textContent?.trim() || 'Note';
        onAnnounce(`Moved ${titleText} to position ${currentIndex + 1} of ${reordered.length}.`);
      }
    };

    const onUp = (upEvt) => {
      if (upEvt.pointerId !== undefined && upEvt.pointerId !== pointerId) return;
      finishDrag(false);
    };

    const onCancel = () => finishDrag(true);

    const onKeyDown = (keyEvt) => {
      if (keyEvt.key === 'Escape') {
        keyEvt.preventDefault();
        finishDrag(true);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown);
  });
}

/**
 * Fast DueToday 3x3 Grid + Checkmark Logo Reveal (~720ms total, <1s).
 * - mode: 'boot' | 'loading' | 'hero'
 * - Session-shortened on repeat visits in the same tab.
 * - Loading mode uses a subtle check redraw / grid pulse without replaying full splash.
 * - Hero mode draws once while headline/CTA remain immediately readable.
 * - Reduced motion renders static finished logo with at most 150ms opacity fade.
 */
export function hasSeenLogoRevealInSession() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(LOGO_REVEAL_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLogoRevealSeenInSession() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(LOGO_REVEAL_SESSION_KEY, '1');
    }
  } catch {
    // Ignore restricted sessionStorage
  }
}

export function createDueTodayLogoSvg({ mode = 'boot', size = 64 } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  };

  const repeatVisit = mode === 'boot' && hasSeenLogoRevealInSession();
  const classes = [
    'dt-logo-svg',
    `dt-logo-mode-${mode}`,
    repeatVisit ? 'dt-logo-repeat' : ''
  ].filter(Boolean);

  const svg = svgEl('svg', {
    class: classes.join(' '),
    viewBox: '0 0 96 96',
    width: String(size),
    height: String(size),
    role: 'img',
    'aria-label': 'DueToday'
  });

  // 3x3 DueToday planner grid tiles with 30ms ease-out stagger
  const tileCoords = [
    [14, 14], [38, 14], [62, 14],
    [14, 38], [38, 38], [62, 38],
    [14, 62], [38, 62], [62, 62]
  ];
  const gridGroup = svgEl('g', { class: 'dt-logo-grid' });
  tileCoords.forEach(([x, y], idx) => {
    const tile = svgEl('rect', {
      class: 'dt-logo-tile',
      x: String(x),
      y: String(y),
      width: '20',
      height: '20',
      rx: '5.5',
      style: `--tile-i: ${idx}`
    });
    gridGroup.appendChild(tile);
  });
  svg.appendChild(gridGroup);

  // Crisp checkmark drawn over the grid (~250ms ease-out, tiny settle, zero bounce)
  const checkBg = svgEl('path', {
    class: 'dt-logo-check-halo',
    d: 'M24 51 L41 68 L74 30',
    pathLength: '100',
    fill: 'none',
    'stroke-width': '13',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  });
  const checkMain = svgEl('path', {
    class: 'dt-logo-check-stroke',
    d: 'M24 51 L41 68 L74 30',
    pathLength: '100',
    fill: 'none',
    'stroke-width': '8.5',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  });
  svg.appendChild(checkBg);
  svg.appendChild(checkMain);

  if (mode === 'boot' && !repeatVisit) {
    markLogoRevealSeenInSession();
  }

  return svg;
}

export function createWordmarkLettersNode(text = 'DueToday', { compact = false } = {}) {
  const wrap = document.createElement('span');
  wrap.className = `dt-wordmark${compact ? ' is-compact' : ''}`;
  wrap.setAttribute('aria-label', text);
  Array.from(text).forEach((ch, idx) => {
    const span = document.createElement('span');
    span.className = 'dt-wordmark-char';
    span.setAttribute('aria-hidden', 'true');
    span.style.setProperty('--char-i', String(idx));
    span.textContent = ch;
    wrap.appendChild(span);
  });
  return wrap;
}

/* ---------- BUTTON FEEDBACK PRIMITIVES ---------- */

const asyncSuccessUntil = new Map();
const asyncSuccessTimers = new Map();
const copiedButtonState = new WeakMap();
const holdConfirmControllers = new WeakMap();

/**
 * Creates a crisp inline SVG spinner icon for async buttons.
 */
export function createButtonSpinnerNode(size = 15) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'dt-btn-spinner');

  const track = document.createElementNS(ns, 'circle');
  track.setAttribute('cx', '12');
  track.setAttribute('cy', '12');
  track.setAttribute('r', '9');
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', 'currentColor');
  track.setAttribute('stroke-width', '2.5');
  track.setAttribute('opacity', '0.25');
  svg.appendChild(track);

  const arc = document.createElementNS(ns, 'path');
  arc.setAttribute('d', 'M12 3a9 9 0 0 1 9 9');
  arc.setAttribute('fill', 'none');
  arc.setAttribute('stroke', 'currentColor');
  arc.setAttribute('stroke-width', '2.5');
  arc.setAttribute('stroke-linecap', 'round');
  svg.appendChild(arc);

  return svg;
}

/**
 * Creates a crisp inline SVG checkmark icon for button success & copied feedback.
 */
export function createButtonCheckNode(size = 15) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'dt-btn-check-icon');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M5.5 12.6L10.1 17L18.5 7.6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.6');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);

  return svg;
}

/**
 * Tracks a brief spinner-to-check success window across full DOM re-renders (e.g. app.js render()).
 */
export function markAsyncActionSuccess(key, { durationMs = 1150, onExpire = null } = {}) {
  if (!key) return;
  const k = String(key);
  const existingTimer = asyncSuccessTimers.get(k);
  if (existingTimer) clearTimeout(existingTimer);
  asyncSuccessUntil.set(k, Date.now() + durationMs);
  const timer = setTimeout(() => {
    asyncSuccessUntil.delete(k);
    asyncSuccessTimers.delete(k);
    if (typeof onExpire === 'function') onExpire();
  }, durationMs);
  asyncSuccessTimers.set(k, timer);
}

export function clearAsyncActionSuccess(key) {
  if (!key) return;
  const k = String(key);
  const existingTimer = asyncSuccessTimers.get(k);
  if (existingTimer) clearTimeout(existingTimer);
  asyncSuccessTimers.delete(k);
  asyncSuccessUntil.delete(k);
}

export function isAsyncActionSuccess(key) {
  if (!key) return false;
  const until = asyncSuccessUntil.get(String(key));
  if (!until) return false;
  if (Date.now() <= until) return true;
  asyncSuccessUntil.delete(String(key));
  return false;
}

const asyncButtonIdleSnapshots = new WeakMap();

/**
 * Imperative button-to-progress-to-success helper for async buttons that stay mounted.
 * phase: 'busy' | 'success' | 'error' | 'idle'
 * - Prevents double-submit during both 'busy' and 'success'.
 * - Stabilizes width during morph so nearby controls never jump.
 * - On 'error', restores usability immediately with an error shake and original label.
 */
export function setButtonAsyncFeedback(
  btn,
  phase,
  {
    busyLabel = 'Working…',
    successLabel = 'Done',
    idleNodes = null,
    spinnerSize = 15,
    successDurationMs = 950,
    onReturnIdle = null
  } = {}
) {
  if (!(btn instanceof HTMLElement)) return;
  if (btn._dtAsyncTimer) {
    clearTimeout(btn._dtAsyncTimer);
    btn._dtAsyncTimer = null;
  }

  // Snapshot original idle DOM before first transition so 'error' or 'idle' can always recover cleanly
  if (!asyncButtonIdleSnapshots.has(btn) && !btn.classList.contains('dt-btn-busy') && !btn.classList.contains('dt-btn-success')) {
    asyncButtonIdleSnapshots.set(
      btn,
      Array.from(btn.childNodes).map((n) => n.cloneNode(true))
    );
  }

  const restoreNodes = () => {
    if (Array.isArray(idleNodes)) {
      btn.replaceChildren(...idleNodes);
    } else if (asyncButtonIdleSnapshots.has(btn)) {
      btn.replaceChildren(...asyncButtonIdleSnapshots.get(btn).map((n) => n.cloneNode(true)));
    }
  };

  const wrapMorph = (...nodes) => {
    const span = document.createElement('span');
    span.className = 'dt-btn-phase-content';
    nodes.forEach((n) => span.appendChild(n));
    return span;
  };

  btn.classList.remove('dt-btn-busy', 'dt-btn-success', 'dt-btn-error');

  if (phase === 'busy') {
    const rect = btn.getBoundingClientRect();
    if (rect.width > 0 && !btn.dataset.dtLockedMinWidth) {
      btn.dataset.dtLockedMinWidth = btn.style.minWidth || '';
      btn.style.minWidth = `${Math.ceil(rect.width)}px`;
    }
    btn.dataset.dtAsyncPhase = 'busy';
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.classList.add('dt-btn-busy');
    btn.replaceChildren(wrapMorph(createButtonSpinnerNode(spinnerSize), document.createTextNode(busyLabel)));
    return;
  }

  if (phase === 'success') {
    btn.dataset.dtAsyncPhase = 'success';
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'false');
    btn.classList.add('dt-btn-success');
    btn.replaceChildren(wrapMorph(createButtonCheckNode(spinnerSize), document.createTextNode(successLabel)));
    if (successDurationMs > 0) {
      btn._dtAsyncTimer = setTimeout(() => {
        btn._dtAsyncTimer = null;
        if (!btn.isConnected) return;
        setButtonAsyncFeedback(btn, 'idle', { idleNodes });
        if (typeof onReturnIdle === 'function') onReturnIdle();
      }, successDurationMs);
    }
    return;
  }

  if (phase === 'error') {
    btn.dataset.dtAsyncPhase = 'error';
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    if (btn.dataset.dtLockedMinWidth !== undefined) {
      btn.style.minWidth = btn.dataset.dtLockedMinWidth;
      delete btn.dataset.dtLockedMinWidth;
    }
    btn.classList.add('dt-btn-error');
    restoreNodes();
    triggerErrorShake(btn);
    btn._dtAsyncTimer = setTimeout(() => {
      btn._dtAsyncTimer = null;
      if (btn.isConnected) {
        btn.classList.remove('dt-btn-error');
        btn.dataset.dtAsyncPhase = 'idle';
      }
    }, 450);
    return;
  }

  btn.dataset.dtAsyncPhase = 'idle';
  btn.disabled = false;
  btn.removeAttribute('aria-busy');
  if (btn.dataset.dtLockedMinWidth !== undefined) {
    btn.style.minWidth = btn.dataset.dtLockedMinWidth;
    delete btn.dataset.dtLockedMinWidth;
  }
  restoreNodes();
}

/**
 * Triggers a small, damped themed horizontal error shake (~300ms ease-out).
 * Under prefers-reduced-motion, skips motion and applies a brief themed error highlight.
 */
export function triggerErrorShake(targetEl) {
  if (!(targetEl instanceof HTMLElement)) return;
  if (isReducedMotion()) {
    targetEl.classList.remove('dt-error-highlight');
    void targetEl.offsetWidth;
    targetEl.classList.add('dt-error-highlight');
    setTimeout(() => targetEl.classList.remove('dt-error-highlight'), 450);
    return;
  }
  targetEl.classList.remove('dt-error-shake');
  void targetEl.offsetWidth;
  targetEl.classList.add('dt-error-shake');
  const cleanup = () => targetEl.classList.remove('dt-error-shake');
  targetEl.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 380);
}

/**
 * Briefly switches a copy button to "Copied" with a themed success color + check icon,
 * then restores its original label and icon cleanly.
 */
export function flashButtonCopied(
  btn,
  { copiedLabel = 'Copied', durationMs = 1500, iconSize = 15 } = {}
) {
  if (!(btn instanceof HTMLElement)) return;
  let state = copiedButtonState.get(btn);
  if (!state) {
    state = {
      originalNodes: Array.from(btn.childNodes).map((n) => n.cloneNode(true)),
      originalAriaLabel: btn.getAttribute('aria-label'),
      timer: null
    };
    copiedButtonState.set(btn, state);
  }
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }

  btn.classList.add('dt-btn-copied');
  btn.replaceChildren(createButtonCheckNode(iconSize), document.createTextNode(copiedLabel));
  if (state.originalAriaLabel) {
    btn.setAttribute('aria-label', `${copiedLabel} (${state.originalAriaLabel})`);
  }

  state.timer = setTimeout(() => {
    state.timer = null;
    if (!btn.isConnected) {
      copiedButtonState.delete(btn);
      return;
    }
    btn.classList.remove('dt-btn-copied');
    btn.replaceChildren(...state.originalNodes.map((n) => n.cloneNode(true)));
    if (state.originalAriaLabel) {
      btn.setAttribute('aria-label', state.originalAriaLabel);
    } else {
      btn.removeAttribute('aria-label');
    }
    copiedButtonState.delete(btn);
  }, durationMs);
}

/**
 * Upgrades a destructive button to press-and-hold confirmation with a visible danger progress fill,
 * keyboard Space/Enter hold support, screen-reader status announcements, and safe cancel on early release.
 */
export function attachHoldToConfirm(
  btn,
  {
    holdMs = 1200,
    idleLabel = 'Hold to Confirm',
    holdingLabel = 'Keep holding…',
    busyLabel = 'Working…',
    successLabel = 'Done',
    iconEl = null,
    isDisabled = () => false,
    onConfirm,
    onCancel = null,
    onAnnounce = null
  } = {}
) {
  if (!(btn instanceof HTMLElement)) return null;

  btn.classList.add('dt-hold-btn');
  btn.style.setProperty('--hold-progress', '0');

  const fillEl = document.createElement('span');
  fillEl.className = 'dt-hold-fill';
  fillEl.setAttribute('aria-hidden', 'true');

  const labelSpan = document.createElement('span');
  labelSpan.className = 'dt-hold-label';
  labelSpan.textContent = idleLabel;

  const contentEl = document.createElement('span');
  contentEl.className = 'dt-hold-content';
  if (iconEl) contentEl.appendChild(iconEl);
  contentEl.appendChild(labelSpan);

  btn.replaceChildren(fillEl, contentEl);

  let rafId = null;
  let startTime = 0;
  let holding = false;
  let busy = false;
  let completedThisHold = false;
  let activePointerId = null;

  const setProgress = (p) => {
    const clamped = Math.max(0, Math.min(1, p));
    btn.style.setProperty('--hold-progress', clamped.toFixed(4));
    if (holding) {
      const pct = Math.round(clamped * 100);
      labelSpan.textContent = `${holdingLabel} (${pct}%)`;
    }
  };

  const resetVisuals = () => {
    holding = false;
    activePointerId = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    btn.classList.remove('is-holding');
    btn.style.setProperty('--hold-progress', '0');
    if (!busy) {
      labelSpan.textContent = idleLabel;
    }
  };

  const cancelHold = (announce = true) => {
    if (!holding) return;
    const wasPartial = !completedThisHold;
    resetVisuals();
    if (wasPartial && announce) {
      if (typeof onCancel === 'function') onCancel();
      if (typeof onAnnounce === 'function') {
        onAnnounce('Hold cancelled — nothing was changed.');
      }
    }
  };

  const triggerConfirm = async () => {
    if (busy || btn.disabled || isDisabled()) return;
    completedThisHold = true;
    holding = false;
    activePointerId = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    busy = true;
    btn.classList.remove('is-holding');
    btn.classList.add('dt-btn-busy');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    contentEl.replaceChildren(createButtonSpinnerNode(15), document.createTextNode(busyLabel));
    try {
      await onConfirm?.();
      if (btn.isConnected) {
        btn.classList.remove('dt-btn-busy');
        btn.classList.add('dt-btn-success');
        btn.setAttribute('aria-busy', 'false');
        contentEl.replaceChildren(createButtonCheckNode(15), document.createTextNode(successLabel));
      }
    } catch (err) {
      busy = false;
      btn.classList.remove('dt-btn-busy', 'dt-btn-success');
      btn.removeAttribute('aria-busy');
      btn.style.setProperty('--hold-progress', '0');
      contentEl.replaceChildren(...(iconEl ? [iconEl, labelSpan] : [labelSpan]));
      labelSpan.textContent = idleLabel;
      btn.disabled = Boolean(isDisabled());
      triggerErrorShake(btn);
      throw err;
    }
  };

  const stepFrame = (now) => {
    if (!holding) return;
    const elapsed = now - startTime;
    const progress = elapsed / holdMs;
    if (progress >= 1) {
      setProgress(1);
      triggerConfirm().catch(() => {});
      return;
    }
    setProgress(progress);
    rafId = requestAnimationFrame(stepFrame);
  };

  const startHold = (pointerId = null) => {
    if (busy || holding || btn.disabled || isDisabled()) return;
    completedThisHold = false;
    holding = true;
    activePointerId = pointerId;
    startTime = performance.now();
    btn.classList.add('is-holding');
    if (typeof onAnnounce === 'function') {
      onAnnounce(`Holding to confirm. Release early to cancel.`);
    }
    setProgress(0);
    rafId = requestAnimationFrame(stepFrame);
  };

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (busy || btn.disabled || isDisabled()) return;
    try {
      btn.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    startHold(e.pointerId);
  });

  const endPointer = (e) => {
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
    if (holding) cancelHold(true);
  };
  btn.addEventListener('pointerup', endPointer);
  btn.addEventListener('pointercancel', endPointer);
  btn.addEventListener('lostpointercapture', endPointer);

  btn.addEventListener('keydown', (e) => {
    if (busy || btn.disabled || isDisabled()) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat && !holding) {
        startHold(null);
      }
    } else if (e.key === 'Escape' && holding) {
      e.preventDefault();
      e.stopPropagation();
      cancelHold(true);
    }
  });

  btn.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (holding) cancelHold(true);
    }
  });

  btn.addEventListener('blur', () => {
    if (holding) cancelHold(true);
  });

  // Prevent accidental single click firing without hold (while guiding keyboard/pointer users)
  btn.addEventListener('click', (e) => {
    e.preventDefault();
  });

  const controller = {
    cancel: () => cancelHold(false),
    isBusy: () => busy,
    setBusy: (nextBusy) => {
      busy = Boolean(nextBusy);
      if (!busy) {
        btn.classList.remove('dt-btn-busy', 'dt-btn-success', 'is-holding');
        btn.removeAttribute('aria-busy');
        btn.style.setProperty('--hold-progress', '0');
        contentEl.replaceChildren(...(iconEl ? [iconEl, labelSpan] : [labelSpan]));
        labelSpan.textContent = idleLabel;
      }
    },
    setIdleLabel: (nextLabel) => {
      idleLabel = nextLabel;
      if (!holding && !busy) labelSpan.textContent = idleLabel;
    }
  };
  holdConfirmControllers.set(btn, controller);
  return controller;
}

/* ============================================================================
 * PART 3 HIGH-CRAFT MOTION PRIMITIVES
 * 1. Toggle squash (travel stretch + settle on real .switch / [role="switch"])
 * 2. Tab pill glide (front-edge-leading sliding pill on non-LG tab bars)
 * 3. Skeleton handoff (geometry-matched placeholders morphing in place)
 * 4. Expandable search keeping focus continuously in the field
 * 5. Primary-only magnetic buttons (fine mouse pointer only, zero layout shift)
 * ============================================================================ */

/* ---------- 1. TOGGLE SQUASH ---------- */

let toggleSquashInstalled = false;
const pendingSwitchSquashByKey = new Map();

function resolveSwitchKey(sw) {
  if (!(sw instanceof Element)) return '';
  return (
    sw.id ||
    sw.getAttribute('data-switch-key') ||
    sw.getAttribute('aria-label') ||
    sw.getAttribute('aria-labelledby') ||
    ''
  ).trim();
}

function readSwitchChecked(sw) {
  if (!(sw instanceof Element)) return false;
  const aria = sw.getAttribute('aria-checked');
  if (aria === 'true') return true;
  if (aria === 'false') return false;
  return sw.classList.contains('on');
}

function applyToggleSquashClass(sw, checked, prevChecked) {
  if (!(sw instanceof HTMLElement)) return;
  const metrics = computeToggleSquashMetrics({
    checked,
    prevChecked,
    reducedMotion: isReducedMotion()
  });
  if (!metrics.shouldAnimate) return;
  const cls = metrics.direction > 0 ? 'dt-switch-squash-on' : 'dt-switch-squash-off';
  sw.classList.remove('dt-switch-squash-on', 'dt-switch-squash-off');
  void sw.offsetWidth;
  sw.classList.add(cls);
  if (sw._dtSquashTimer) clearTimeout(sw._dtSquashTimer);
  sw._dtSquashTimer = setTimeout(() => {
    sw._dtSquashTimer = null;
    sw.classList.remove('dt-switch-squash-on', 'dt-switch-squash-off');
  }, metrics.durationMs + 40);
}

/**
 * Installs delegated toggle-squash travel stretch on all real DueToday switches.
 * Handles both in-place toggles (modals/onboarding) and re-rendered toggles (app.js render).
 */
export function installToggleSquashEnhancer() {
  if (toggleSquashInstalled || typeof document === 'undefined') return;
  toggleSquashInstalled = true;

  const captureBeforeToggle = (e) => {
    const sw = e.target instanceof Element ? e.target.closest('.switch, [role="switch"]') : null;
    if (!(sw instanceof HTMLElement) || sw.disabled) return;
    if (isReducedMotion()) return;
    const prevChecked = readSwitchChecked(sw);
    const key = resolveSwitchKey(sw);
    const stampedAt = Date.now();
    if (key) {
      pendingSwitchSquashByKey.set(key, { prevChecked, atMs: stampedAt });
    }
    // Check on next microtask/frame for switches mutated in place without re-rendering
    requestAnimationFrame(() => {
      if (sw.isConnected) {
        const nextChecked = readSwitchChecked(sw);
        if (nextChecked !== prevChecked) {
          if (key) pendingSwitchSquashByKey.delete(key);
          applyToggleSquashClass(sw, nextChecked, prevChecked);
        }
      }
    });
  };

  document.addEventListener('click', captureBeforeToggle, { capture: true });
}

/**
 * Plays travel-squash on any freshly re-rendered switch whose checked state just flipped.
 */
export function syncToggleSquashStates(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function' || pendingSwitchSquashByKey.size === 0) return;
  if (isReducedMotion()) {
    pendingSwitchSquashByKey.clear();
    return;
  }
  const now = Date.now();
  const switches = root.querySelectorAll('.switch, [role="switch"]');
  for (let i = 0; i < switches.length; i++) {
    const sw = switches[i];
    const key = resolveSwitchKey(sw);
    if (!key || !pendingSwitchSquashByKey.has(key)) continue;
    const record = pendingSwitchSquashByKey.get(key);
    if (now - record.atMs > 320) {
      pendingSwitchSquashByKey.delete(key);
      continue;
    }
    const nextChecked = readSwitchChecked(sw);
    if (nextChecked !== record.prevChecked) {
      pendingSwitchSquashByKey.delete(key);
      applyToggleSquashClass(sw, nextChecked, record.prevChecked);
    }
  }
}

/* ---------- 2. TAB PILL GLIDE (FRONT EDGE LEADING) ---------- */

const tabGlideMemory = new Map();

function deriveTabGlideId(container, buttons) {
  if (container.dataset.tabGlideId) return container.dataset.tabGlideId;
  const aria = container.getAttribute('aria-label') || '';
  const labels = buttons.slice(0, 4).map((b) => (b.textContent || '').trim().slice(0, 14)).join('|');
  return `${container.className.split(' ')[0] || 'tabs'}:${aria}:${buttons.length}:${labels}`;
}

function measureLocalRect(container, btn) {
  if (btn.offsetParent === container && btn.offsetWidth >= 4 && btn.offsetHeight >= 4) {
    return {
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight
    };
  }
  const cRect = container.getBoundingClientRect();
  const bRect = btn.getBoundingClientRect();
  if (bRect.width < 4 || bRect.height < 4) return null;
  const scaleX = container.offsetWidth > 0 ? cRect.width / container.offsetWidth : 1;
  const scaleY = container.offsetHeight > 0 ? cRect.height / container.offsetHeight : 1;
  return {
    left: (bRect.left - cRect.left) / (scaleX || 1) - container.clientLeft + container.scrollLeft,
    top: (bRect.top - cRect.top) / (scaleY || 1) - container.clientTop + container.scrollTop,
    width: bRect.width / (scaleX || 1),
    height: bRect.height / (scaleY || 1)
  };
}

function findActiveTabButton(buttons) {
  return (
    buttons.find(
      (b) =>
        b.classList.contains('is-active') ||
        b.classList.contains('active') ||
        b.classList.contains('selected') ||
        b.getAttribute('aria-selected') === 'true'
    ) || null
  );
}

/**
 * Enhances a segmented control or tablist with a front-edge-leading gliding active pill.
 * Respects prefers-reduced-motion and handles narrow multi-row wrapping gracefully.
 */
export function installTabPillGlide(container, { id = null, durationMs = 235 } = {}) {
  if (!(container instanceof HTMLElement)) return;
  if (container.dataset.lgSliderId) return; // Managed by Liquid Glass WebGL slider

  const getButtons = () =>
    Array.from(container.querySelectorAll(':scope > button:not([hidden])'));

  const buttons = getButtons();
  if (buttons.length < 2) return;

  if (container.dataset.tabGlideBound === '1') {
    if (typeof container._dtTabGlideSync === 'function') {
      container._dtTabGlideSync(true);
    }
    return;
  }

  const glideId = id || deriveTabGlideId(container, buttons);
  container.dataset.tabGlideBound = '1';
  container.dataset.tabGlideId = glideId;
  container.classList.add('has-tab-glide');

  let pill = container.querySelector(':scope > .dt-tab-glide-pill');
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'dt-tab-glide-pill';
    pill.setAttribute('aria-hidden', 'true');
    container.prepend(pill);
  }

  let currentRect = null;
  let activeTargetRect = null;
  let rafId = 0;

  const rectsMatch = (a, b) =>
    Boolean(
      a &&
        b &&
        Math.abs(a.left - b.left) < 0.8 &&
        Math.abs(a.top - b.top) < 0.8 &&
        Math.abs(a.width - b.width) < 0.8 &&
        Math.abs(a.height - b.height) < 0.8
    );

  const BASE_W = 100;
  const BASE_H = 40;
  pill.style.width = `${BASE_W}px`;
  pill.style.height = `${BASE_H}px`;

  const paintPill = (rect) => {
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const sx = rect.width / BASE_W;
    const sy = rect.height / BASE_H;
    pill.style.transform = `translate3d(${rect.left.toFixed(2)}px, ${rect.top.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;
    pill.style.opacity = '1';
  };

  const stopAnim = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    pill.classList.remove('is-animating');
    activeTargetRect = null;
  };

  const sync = (animate = true) => {
    if (!container.isConnected) {
      stopAnim();
      return;
    }
    const btns = getButtons();
    const activeBtn = findActiveTabButton(btns);
    if (!activeBtn) {
      pill.style.opacity = '0';
      return;
    }
    const toRect = measureLocalRect(container, activeBtn);
    if (!toRect) return;

    // Avoid restarting an already in-flight glide to the exact same destination
    if (animate && rafId && rectsMatch(activeTargetRect, toRect)) {
      return;
    }

    const memRect = tabGlideMemory.get(glideId);
    const fromRect = currentRect || memRect || null;
    const sameSpot = rectsMatch(fromRect, toRect);

    stopAnim();

    if (!animate || !fromRect || sameSpot || isReducedMotion()) {
      currentRect = toRect;
      tabGlideMemory.set(glideId, toRect);
      paintPill(toRect);
      return;
    }

    const startTime = performance.now();
    const startSnap = { ...fromRect };
    activeTargetRect = toRect;
    pill.classList.add('is-animating');

    const step = (now) => {
      rafId = 0;
      if (!container.isConnected) {
        pill.classList.remove('is-animating');
        return;
      }
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const geom = computeLeadingEdgePillGeometry({
        fromRect: startSnap,
        toRect,
        progress,
        reducedMotion: false
      });
      if (geom) {
        currentRect = geom;
        paintPill(geom);
      }
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        activeTargetRect = null;
        currentRect = toRect;
        tabGlideMemory.set(glideId, toRect);
        paintPill(toRect);
        pill.classList.remove('is-animating');
      }
    };

    rafId = requestAnimationFrame(step);
  };

  container._dtTabGlideSync = sync;

  if (typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(() => {
      if (!container.isConnected) {
        mo.disconnect();
        return;
      }
      sync(true);
    });
    buttons.forEach((btn) => {
      mo.observe(btn, { attributes: true, attributeFilter: ['class', 'aria-selected'] });
    });
  }

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!container.isConnected) {
        ro.disconnect();
        return;
      }
      sync(false);
    });
    ro.observe(container);
  }

  // Initial layout measurement (use memory to glide across full DOM re-renders)
  requestAnimationFrame(() => sync(Boolean(tabGlideMemory.has(glideId))));
}

/**
 * Enhances all eligible non-LG segmented controls and tab bars inside `root`.
 */
export function enhanceTabPillGlides(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const targets = root.querySelectorAll('.segmented, .admin-seg-tabs, [data-tab-glide-id]');
  for (let i = 0; i < targets.length; i++) {
    installTabPillGlide(targets[i]);
  }
}

/* ---------- 3. SKELETON HANDOFF ---------- */

/**
 * Builds geometry-matched loading skeleton cards/rows that morph smoothly into real content.
 * variant: 'assignment' | 'grade' | 'presence' | 'comment'
 */
export function createSkeletonList({ count = 3, variant = 'assignment', label = 'Loading content…' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `dt-skeleton-list dt-skeleton-variant-${variant}`;
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');
  wrap.setAttribute('aria-label', label);

  const safeCount = Math.max(1, Math.min(8, Number(count) || 3));
  for (let i = 0; i < safeCount; i++) {
    const card = document.createElement('div');
    card.className = `dt-skeleton-card dt-skeleton-${variant}`;
    card.style.setProperty('--skel-i', String(i));

    if (variant === 'grade') {
      card.innerHTML =
        '<div class="dt-skeleton-line dt-skel-w-55 dt-skel-h-sm"></div>' +
        '<div class="dt-skeleton-line dt-skel-w-35 dt-skel-h-lg"></div>' +
        '<div class="dt-skeleton-line dt-skel-w-70 dt-skel-h-xs"></div>';
    } else if (variant === 'presence') {
      card.innerHTML =
        '<div class="dt-skeleton-row">' +
          '<span class="dt-skeleton-avatar"></span>' +
          '<div class="dt-skeleton-col">' +
            '<div class="dt-skeleton-line dt-skel-w-45"></div>' +
            '<div class="dt-skeleton-line dt-skel-w-75 dt-skel-h-xs"></div>' +
          '</div>' +
          '<span class="dt-skeleton-pill"></span>' +
        '</div>';
    } else if (variant === 'comment') {
      card.innerHTML =
        '<div class="dt-skeleton-row">' +
          '<div class="dt-skeleton-col">' +
            '<div class="dt-skeleton-line dt-skel-w-35 dt-skel-h-xs"></div>' +
            '<div class="dt-skeleton-line dt-skel-w-90"></div>' +
            '<div class="dt-skeleton-line dt-skel-w-65"></div>' +
          '</div>' +
        '</div>';
    } else {
      // assignment card matching .item-card height & rhythm
      card.innerHTML =
        '<div class="dt-skeleton-row">' +
          '<span class="dt-skeleton-bar"></span>' +
          '<div class="dt-skeleton-col">' +
            '<div class="dt-skeleton-line dt-skel-w-70"></div>' +
            '<div class="dt-skeleton-line dt-skel-w-45 dt-skel-h-xs"></div>' +
          '</div>' +
          '<span class="dt-skeleton-circle"></span>' +
        '</div>';
    }
    wrap.appendChild(card);
  }
  return wrap;
}

/**
 * Triggers a smooth in-place handoff reveal on a container transitioning out of skeleton loading.
 */
export function markSkeletonHandoffArrival(container, shouldAnimate = true) {
  if (!(container instanceof HTMLElement) || !shouldAnimate || isReducedMotion()) return;
  container.classList.remove('dt-skeleton-handoff-in');
  void container.offsetWidth;
  container.classList.add('dt-skeleton-handoff-in');
  const cleanup = () => container.classList.remove('dt-skeleton-handoff-in');
  container.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 320);
}

/* ---------- 4. EXPANDABLE SEARCH KEEPING FOCUS ---------- */

/**
 * Creates an expandable search control that keeps its <input type="search"> continuously
 * mounted so expanding, typing, clearing, or collapsing NEVER drops keyboard focus or caret.
 */
export function createExpandableSearchControl({
  value = '',
  placeholder = 'Search assignments, quizzes, courses…',
  ariaLabel = 'Search assignments',
  collapsedLabel = 'Search',
  initialExpanded = false,
  onInput = null,
  onExpandedChange = null,
  searchIconNode = null,
  clearIconNode = null
} = {}) {
  let expanded = Boolean(initialExpanded || String(value || '').trim().length > 0);
  let lastNotifiedExpanded = expanded;

  const root = document.createElement('div');
  root.className = `dt-search-expand${expanded ? ' is-expanded' : ''}`;
  root.dataset.searchExpanded = expanded ? 'true' : 'false';

  const triggerBtn = document.createElement('button');
  triggerBtn.type = 'button';
  triggerBtn.className = 'dt-search-trigger';
  triggerBtn.setAttribute('aria-label', ariaLabel);
  triggerBtn.setAttribute('aria-expanded', String(expanded));
  if (searchIconNode) {
    triggerBtn.appendChild(searchIconNode);
  } else {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '17');
    svg.setAttribute('height', '17');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.1"/>' +
      '<path d="M20 20l-3.8-3.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>';
    triggerBtn.appendChild(svg);
  }
  const triggerText = document.createElement('span');
  triggerText.className = 'dt-search-trigger-label';
  triggerText.textContent = collapsedLabel;
  triggerBtn.appendChild(triggerText);

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'input dt-search-input';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', ariaLabel);
  input.value = String(value || '');

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'dt-search-clear-btn';
  clearBtn.setAttribute('aria-label', 'Clear search');
  clearBtn.hidden = !input.value.trim();
  if (clearIconNode) {
    clearBtn.appendChild(clearIconNode);
  } else {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<path d="M18 6L6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
    clearBtn.appendChild(svg);
  }

  const syncFullWidthVar = () => {
    const parent = root.parentElement;
    if (!parent) return;
    const cs = getComputedStyle(parent);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const avail = Math.max(132, Math.floor(parent.clientWidth - padX));
    if (avail > 132) {
      root.style.setProperty('--dt-search-full-w', `${avail}px`);
    }
  };

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!root.isConnected) {
        ro.disconnect();
        return;
      }
      syncFullWidthVar();
    });
    requestAnimationFrame(() => {
      if (root.parentElement) {
        syncFullWidthVar();
        ro.observe(root.parentElement);
      }
    });
  }

  const syncDom = (nextExpanded) => {
    syncFullWidthVar();
    expanded = Boolean(nextExpanded);
    root.classList.toggle('is-expanded', expanded);
    root.dataset.searchExpanded = expanded ? 'true' : 'false';
    triggerBtn.setAttribute('aria-expanded', String(expanded));
    clearBtn.hidden = !expanded || !input.value.length;
    if (expanded !== lastNotifiedExpanded) {
      lastNotifiedExpanded = expanded;
      if (typeof onExpandedChange === 'function') onExpandedChange(expanded);
    }
  };

  const applyEvent = (eventName) => {
    const next = computeSearchExpandState({
      expanded,
      query: input.value,
      event: eventName
    });
    if (next.shouldClear) {
      input.value = '';
      if (typeof onInput === 'function') onInput('');
    }
    syncDom(next.expanded);
    if (next.keepFocus && document.activeElement !== input) {
      try {
        input.focus({ preventScroll: true });
      } catch {
        input.focus();
      }
    } else if (!next.expanded && document.activeElement === input) {
      input.blur();
    }
  };

  // Prevent trigger mousedown from stealing focus away from input if already focused
  triggerBtn.addEventListener('pointerdown', (e) => {
    if (expanded) e.preventDefault();
  });

  triggerBtn.addEventListener('click', () => {
    applyEvent('trigger');
  });

  input.addEventListener('focus', () => {
    applyEvent('focus');
  });

  input.addEventListener('input', () => {
    syncDom(true);
    if (typeof onInput === 'function') onInput(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      applyEvent('escape');
    }
  });

  input.addEventListener('blur', (e) => {
    // Keep focus if user clicked our internal clear or trigger button
    if (e.relatedTarget && root.contains(e.relatedTarget)) return;
    applyEvent('blur');
  });

  clearBtn.addEventListener('pointerdown', (e) => {
    // Keep keyboard focus continuously inside the search input
    e.preventDefault();
  });

  clearBtn.addEventListener('click', () => {
    applyEvent('clear');
  });

  root.appendChild(triggerBtn);
  root.appendChild(input);
  root.appendChild(clearBtn);

  return {
    root,
    input,
    setExpanded: (next) => syncDom(next),
    isExpanded: () => expanded
  };
}

/* ---------- 5. MAGNETIC BUTTONS (PRIMARY CTAs ONLY) ---------- */

let magneticInstalled = false;

function isFineMousePointer(win = typeof window !== 'undefined' ? window : null) {
  if (!win || typeof win.matchMedia !== 'function') return false;
  try {
    return win.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
}

function isMagneticElementDisabled(btn) {
  if (!btn) return true;
  return Boolean(
    btn.disabled ||
      (typeof btn.getAttribute === 'function' && btn.getAttribute('aria-disabled') === 'true') ||
      btn.classList?.contains('dt-btn-busy') ||
      btn.classList?.contains('dt-btn-success')
  );
}

function applyMagneticCssVars(btn, x, y, active) {
  if (!btn || !btn.style) return;
  const sx = x === 0 ? '0px' : `${Number(x).toFixed(2)}px`;
  const sy = y === 0 ? '0px' : `${Number(y).toFixed(2)}px`;
  btn.style.setProperty('--mag-x', sx);
  btn.style.setProperty('--mag-y', sy);
  if (btn.classList) {
    if (active) {
      btn.classList.add('is-magnetic-active');
    } else {
      btn.classList.remove('is-magnetic-active');
    }
  }
}

/**
 * Creates a delegated, performance-safe magnetic cursor controller for primary CTAs
 * explicitly marked with `data-magnetic="primary"`.
 * - Fine desktop pointer + hover capable only (zero activation on touch/coarse)
 * - Strictly off under prefers-reduced-motion
 * - Never shifts on keyboard focus
 * - Subtracts current translation from getBoundingClientRect() to avoid feedback jitter
 * - Critically damped rAF spring follow & exact (0, 0) return on leave
 * - Preserves leaned position through pointerdown/click so clicks never miss
 */
export function createPrimaryMagneticController({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  reducedMotionFn = isReducedMotion,
  onFrameWake = null
} = {}) {
  if (!doc || !win) {
    return { destroy: () => {}, getStateFor: () => null, stepFrame: () => {} };
  }

  const states = new WeakMap();
  const activeEls = new Set();
  let hoveredEl = null;
  let pressedEl = null;
  let rafId = 0;
  let lastFrameMs = 0;

  const nowMs = () =>
    typeof win.performance?.now === 'function' ? win.performance.now() : Date.now();
  const requestFrame =
    typeof win.requestAnimationFrame === 'function'
      ? (cb) => win.requestAnimationFrame(cb)
      : (cb) => win.setTimeout(() => cb(nowMs()), 16);
  const cancelFrame =
    typeof win.cancelAnimationFrame === 'function'
      ? (id) => win.cancelAnimationFrame(id)
      : (id) => win.clearTimeout(id);

  const getOrCreateState = (btn) => {
    let st = states.get(btn);
    if (!st) {
      st = { x: 0, y: 0, vx: 0, vy: 0, targetX: 0, targetY: 0, settled: true };
      states.set(btn, st);
    }
    return st;
  };

  const findPrimaryMagnetic = (target) => {
    if (!target || typeof target.closest !== 'function') return null;
    const btn = target.closest('[data-magnetic="primary"]');
    if (!btn || !btn.style) return null;
    return btn;
  };

  const stopLoopIfIdle = () => {
    if (activeEls.size === 0 && rafId) {
      cancelFrame(rafId);
      rafId = 0;
      lastFrameMs = 0;
    }
  };

  const snapZeroElement = (btn) => {
    const st = states.get(btn);
    if (st) {
      st.x = 0;
      st.y = 0;
      st.vx = 0;
      st.vy = 0;
      st.targetX = 0;
      st.targetY = 0;
      st.settled = true;
    }
    applyMagneticCssVars(btn, 0, 0, false);
    activeEls.delete(btn);
    if (hoveredEl === btn) hoveredEl = null;
    if (pressedEl === btn) pressedEl = null;
  };

  const snapZeroAll = () => {
    for (const btn of Array.from(activeEls)) {
      snapZeroElement(btn);
    }
    if (hoveredEl) snapZeroElement(hoveredEl);
    if (pressedEl) snapZeroElement(pressedEl);
    stopLoopIfIdle();
  };

  const stepFrame = (timestampMs = nowMs()) => {
    rafId = 0;
    const reduced = Boolean(reducedMotionFn());
    const fine = isFineMousePointer(win);
    if (reduced || !fine) {
      snapZeroAll();
      return;
    }

    const dtSec = lastFrameMs > 0 ? Math.min(0.05, Math.max(0.001, (timestampMs - lastFrameMs) / 1000)) : 1 / 60;
    lastFrameMs = timestampMs;

    for (const btn of Array.from(activeEls)) {
      if (btn.isConnected === false) {
        activeEls.delete(btn);
        if (hoveredEl === btn) hoveredEl = null;
        if (pressedEl === btn) pressedEl = null;
        continue;
      }

      const st = getOrCreateState(btn);
      if (isMagneticElementDisabled(btn)) {
        st.targetX = 0;
        st.targetY = 0;
        if (hoveredEl === btn) hoveredEl = null;
        if (pressedEl === btn) pressedEl = null;
      }
      const next = stepMagneticSpring(st, { dtSec });
      st.x = next.x;
      st.y = next.y;
      st.vx = next.vx;
      st.vy = next.vy;
      st.settled = next.settled;

      const atRest = st.settled && st.targetX === 0 && st.targetY === 0;
      applyMagneticCssVars(btn, atRest ? 0 : st.x, atRest ? 0 : st.y, !atRest);

      if (atRest) {
        activeEls.delete(btn);
      }
    }

    if (activeEls.size > 0) {
      rafId = requestFrame(stepFrame);
    } else {
      lastFrameMs = 0;
    }
  };

  const ensureLoop = () => {
    if (rafId || activeEls.size === 0) return;
    lastFrameMs = nowMs();
    rafId = requestFrame(stepFrame);
  };

  const releaseElement = (btn, { immediate = false } = {}) => {
    if (!btn) return;
    if (immediate) {
      snapZeroElement(btn);
      stopLoopIfIdle();
      return;
    }
    const st = getOrCreateState(btn);
    st.targetX = 0;
    st.targetY = 0;
    if (st.x === 0 && st.y === 0 && st.vx === 0 && st.vy === 0) {
      st.settled = true;
      applyMagneticCssVars(btn, 0, 0, false);
      activeEls.delete(btn);
      stopLoopIfIdle();
      return;
    }
    st.settled = false;
    activeEls.add(btn);
    ensureLoop();
    if (typeof onFrameWake === 'function') onFrameWake(260);
  };

  const releaseAll = ({ immediate = false } = {}) => {
    pressedEl = null;
    if (immediate) {
      snapZeroAll();
      return;
    }
    if (hoveredEl) {
      const prev = hoveredEl;
      hoveredEl = null;
      releaseElement(prev, { immediate: false });
    }
    for (const btn of Array.from(activeEls)) {
      releaseElement(btn, { immediate: false });
    }
  };

  const onPointerMove = (e) => {
    const pointerType = e.pointerType || 'mouse';
    if (pointerType !== 'mouse') {
      snapZeroAll();
      return;
    }
    if (reducedMotionFn() || !isFineMousePointer(win)) {
      snapZeroAll();
      return;
    }

    const btn = findPrimaryMagnetic(e.target);

    // While mouse button is held on a magnetic button, keep its leaned target stable
    // so clicks never miss if the cursor drifts slightly during press.
    if (pressedEl) {
      if (btn !== pressedEl) {
        return;
      }
      return;
    }

    if (hoveredEl && hoveredEl !== btn) {
      releaseElement(hoveredEl, { immediate: false });
      hoveredEl = null;
    }

    if (!btn) return;

    if (isMagneticElementDisabled(btn)) {
      releaseElement(btn, { immediate: false });
      return;
    }

    const st = getOrCreateState(btn);
    const liveRect = typeof btn.getBoundingClientRect === 'function' ? btn.getBoundingClientRect() : null;
    if (!liveRect) return;

    // Compensate for the button's active magnetic translation so we always measure
    // against its true untransformed rest position (prevents feedback attenuation/jitter).
    const restRect = {
      left: liveRect.left - st.x,
      top: liveRect.top - st.y,
      width: liveRect.width,
      height: liveRect.height
    };

    const offset = computeMagneticOffset({
      clientX: e.clientX,
      clientY: e.clientY,
      rect: restRect,
      pointerType,
      isFinePointer: true,
      reducedMotion: false,
      disabled: false
    });

    if (!offset.active) {
      releaseElement(btn, { immediate: false });
      return;
    }

    hoveredEl = btn;
    st.targetX = offset.x;
    st.targetY = offset.y;
    st.settled = false;
    activeEls.add(btn);
    btn.classList?.add('is-magnetic-active');
    ensureLoop();
    if (typeof onFrameWake === 'function') onFrameWake(140);
  };

  const onPointerDown = (e) => {
    const pointerType = e.pointerType || 'mouse';
    if (pointerType !== 'mouse') {
      snapZeroAll();
      return;
    }
    const btn = findPrimaryMagnetic(e.target);
    if (!btn || isMagneticElementDisabled(btn)) {
      pressedEl = null;
      return;
    }
    // Hold the current leaned position steady during the click press so pointerup/click
    // lands reliably inside the button instead of jumping away on pointerdown.
    pressedEl = btn;
    const st = getOrCreateState(btn);
    st.targetX = st.x;
    st.targetY = st.y;
    st.vx = 0;
    st.vy = 0;
  };

  const onPointerUp = (e) => {
    const prevPressed = pressedEl;
    pressedEl = null;
    if (!prevPressed) return;
    const btnUnderPointer = findPrimaryMagnetic(e.target);
    if (btnUnderPointer !== prevPressed) {
      if (hoveredEl === prevPressed) hoveredEl = null;
      releaseElement(prevPressed, { immediate: false });
    }
  };

  const onPointerOut = (e) => {
    if (!hoveredEl) return;
    if (pressedEl === hoveredEl) return;
    const related = e.relatedTarget;
    if (!related || typeof hoveredEl.contains !== 'function' || !hoveredEl.contains(related)) {
      const prev = hoveredEl;
      hoveredEl = null;
      releaseElement(prev, { immediate: false });
    }
  };

  const onPointerCancel = () => {
    releaseAll({ immediate: false });
  };

  const onKeyDown = (e) => {
    // Keyboard navigation/focus must never trigger or retain a magnetic shift.
    if (
      e.key === 'Tab' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight'
    ) {
      if (!hoveredEl && !pressedEl) return;
      releaseAll({ immediate: false });
    }
  };

  const onFocusIn = (e) => {
    const btn = findPrimaryMagnetic(e.target);
    if (btn && btn !== hoveredEl && btn !== pressedEl) {
      snapZeroElement(btn);
    }
  };

  const onWindowBlur = () => {
    releaseAll({ immediate: false });
  };

  const onVisibilityChange = () => {
    if (doc.visibilityState === 'hidden') {
      snapZeroAll();
    }
  };

  doc.addEventListener('pointermove', onPointerMove, { passive: true });
  doc.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  doc.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
  doc.addEventListener('pointerout', onPointerOut, { passive: true });
  doc.addEventListener('pointercancel', onPointerCancel, { passive: true });
  doc.addEventListener('keydown', onKeyDown, { passive: true });
  doc.addEventListener('focusin', onFocusIn, { passive: true });
  doc.addEventListener('visibilitychange', onVisibilityChange);
  win.addEventListener('blur', onWindowBlur);

  return {
    destroy() {
      snapZeroAll();
      doc.removeEventListener('pointermove', onPointerMove);
      doc.removeEventListener('pointerdown', onPointerDown, { capture: true });
      doc.removeEventListener('pointerup', onPointerUp, { capture: true });
      doc.removeEventListener('pointerout', onPointerOut);
      doc.removeEventListener('pointercancel', onPointerCancel);
      doc.removeEventListener('keydown', onKeyDown);
      doc.removeEventListener('focusin', onFocusIn);
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      win.removeEventListener('blur', onWindowBlur);
    },
    getStateFor(btn) {
      return states.get(btn) || null;
    },
    stepFrame
  };
}

/**
 * Installs subtle mouse-only magnetic cursor pull strictly on primary CTA buttons
 * explicitly marked with `data-magnetic="primary"`. Never activates on touch or
 * coarse pointers, never shifts layout, and respects prefers-reduced-motion.
 */
export function installPrimaryMagneticButtons({ onFrameWake = null } = {}) {
  if (magneticInstalled || typeof document === 'undefined') return;
  magneticInstalled = true;
  createPrimaryMagneticController({ onFrameWake });
}

/* ============================================================================
 * PART 4 MICROINTERACTIONS (Web)
 * - Interruptible tab panel transition (WAAPI, zero stuck fill-mode classes)
 * - Smooth tabular-nums number counters (grades, streaks, counts, percentages)
 * - Interruptible FLIP row sorting (Due / Notes / Classes)
 * - ~300ms morphing icons (menu-to-X, play-to-pause, sun-to-moon, chevron, pin)
 * - Desktop hover-only card mouse spotlight (zero touch / reduced-motion impact)
 * ============================================================================ */

/**
 * Interruptible tab panel entrance using WAAPI (`fill: 'none'`).
 * Rapid tab switching cancels any in-flight entrance cleanly without queueing
 * AND never leaves stale CSS animation classes that block rubber-band scrolling.
 */
export function animateTabPanelInterruptible(stackEl, navAnim = null) {
  if (!(stackEl instanceof HTMLElement) || !navAnim || isReducedMotion()) return;
  if (typeof stackEl.animate !== 'function') return;

  cancelElementAnimations(stackEl);
  let fromTransform = 'translate3d(0, 6px, 0)';
  let duration = 220;
  if (navAnim === 'tab-next') {
    fromTransform = 'translate3d(18px, 0, 0)';
    duration = 235;
  } else if (navAnim === 'tab-prev') {
    fromTransform = 'translate3d(-18px, 0, 0)';
    duration = 235;
  } else if (navAnim !== 'tab-fade') {
    return;
  }

  try {
    stackEl.animate(
      [
        { opacity: 0.25, transform: fromTransform },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ],
      {
        duration,
        easing: MOTION_EASE_OUT,
        fill: 'none'
      }
    );
  } catch {
    // Graceful no-op on unsupported browsers
  }
}

/* ---------- SMOOTH TABULAR-NUMS NUMBER COUNTERS ---------- */

const counterPrevNums = new Map();
const COUNTER_CACHE_MAX = 256;

/**
 * Smoothly counts a numeric value up/down from its previous cached value with
 * `tabular-nums` so layout width never jitters. Always settles on exact `format(targetNum)`.
 * Under prefers-reduced-motion, renders the exact final value immediately.
 */
export function createSmoothCounterNode(
  key,
  targetNum,
  {
    format = (v) => String(Math.round(v)),
    className = '',
    durationMs = 360
  } = {}
) {
  const numericTarget = Number(targetNum);
  const safeTarget = Number.isFinite(numericTarget) ? numericTarget : 0;
  const finalText = String(format(safeTarget));

  const hasPrev = counterPrevNums.has(key);
  const prevNum = hasPrev ? counterPrevNums.get(key) : safeTarget;
  if (counterPrevNums.size > COUNTER_CACHE_MAX && !hasPrev) {
    const oldestKey = counterPrevNums.keys().next().value;
    if (oldestKey !== undefined) counterPrevNums.delete(oldestKey);
  }
  counterPrevNums.set(key, safeTarget);

  const span = document.createElement('span');
  span.className = `dt-num-counter${className ? ` ${className}` : ''}`;
  span.setAttribute('aria-label', finalText);

  if (isReducedMotion() || !hasPrev || Math.abs(safeTarget - prevNum) < 0.001) {
    span.textContent = finalText;
    return span;
  }

  span.textContent = String(format(prevNum));
  const startTime = performance.now();
  const delta = safeTarget - prevNum;

  const tick = (now) => {
    if (!span.isConnected) return;
    const t = Math.min(1, (now - startTime) / durationMs);
    // Smooth ease-out cubic
    const eased = 1 - Math.pow(1 - t, 3);
    if (t < 1) {
      span.textContent = String(format(prevNum + delta * eased));
      requestAnimationFrame(tick);
    } else {
      span.textContent = finalText;
    }
  };
  requestAnimationFrame(tick);
  return span;
}

/* ---------- INTERRUPTIBLE FLIP SORTING ---------- */

/**
 * Captures live viewport rects of all `[data-flip-id]` elements inside `root`
 * BEFORE a sort/filter re-render. Works mid-flight because `getBoundingClientRect()`
 * reflects active WAAPI transforms, making rapid re-sorting smoothly interruptible.
 */
export function captureFlipPositions(root = document, scopeKey = '') {
  const map = new Map();
  if (!root || typeof root.querySelectorAll !== 'function' || isReducedMotion()) return map;
  const selector = scopeKey
    ? `[data-flip-scope="${scopeKey}"][data-flip-id]`
    : '[data-flip-id]';
  const nodes = root.querySelectorAll(selector);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const id = node.getAttribute('data-flip-id');
    if (!id) continue;
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      map.set(id, { left: r.left, top: r.top });
    }
  }
  return map;
}

/**
 * Glides `[data-flip-id]` elements from their previously captured rects to their
 * newly sorted positions via interruptible WAAPI (zero layout jump, off in reduced motion).
 */
export function playFlipTransitions(prevRects, root = document, { scopeKey = '', durationMs = 320 } = {}) {
  if (!prevRects || prevRects.size === 0 || isReducedMotion()) return;
  if (!root || typeof root.querySelectorAll !== 'function') return;

  const selector = scopeKey
    ? `[data-flip-scope="${scopeKey}"][data-flip-id]`
    : '[data-flip-id]';
  const nodes = root.querySelectorAll(selector);

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const id = node.getAttribute('data-flip-id');
    if (!id || !prevRects.has(id) || typeof node.animate !== 'function') continue;

    cancelElementAnimations(node);
    const oldPos = prevRects.get(id);
    const newRect = node.getBoundingClientRect();
    const dx = oldPos.left - newRect.left;
    const dy = oldPos.top - newRect.top;

    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    // Clamp extreme jumps (e.g. offscreen virtualization) so rows glide cleanly
    const clampedDx = Math.max(-240, Math.min(240, dx));
    const clampedDy = Math.max(-420, Math.min(420, dy));

    try {
      node.animate(
        [
          { transform: `translate3d(${clampedDx.toFixed(1)}px, ${clampedDy.toFixed(1)}px, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: durationMs,
          easing: MOTION_EASE_OUT_SOFT,
          fill: 'none'
        }
      );
    } catch {
      // Ignore unsupported animate calls
    }
  }
}

/**
 * Convenience wrapper that snapshots current FLIP rects, runs `mutateFn`, and glides
 * surviving rows into their new positions on the next frame (interruptible on rapid updates).
 */
export function runFlipReorder(container, mutateFn, { scopeKey = '', durationMs = 320 } = {}) {
  const root = container || (typeof document !== 'undefined' ? document : null);
  const prevRects = root ? captureFlipPositions(root, scopeKey) : new Map();
  if (typeof mutateFn === 'function') {
    mutateFn();
  }
  if (!root || prevRects.size === 0 || isReducedMotion()) return;
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => playFlipTransitions(prevRects, root, { scopeKey, durationMs }));
  } else {
    playFlipTransitions(prevRects, root, { scopeKey, durationMs });
  }
}

/* ---------- ~300ms MORPHING ICONS ---------- */

/**
 * Creates an SVG icon that smoothly morphs/rotates (~300ms) between two states:
 * - 'menu-close': 3 bars <-> X
 * - 'play-pause': Play triangle <-> Pause bars
 * - 'theme': Sun <-> Moon
 * - 'chevron': Down chevron <-> Up chevron
 * - 'pin': Unpinned <-> Pinned tilted
 */
export function createMorphIconSvg(kind, active = false, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `dt-morph-icon dt-morph-${kind}${active ? ' is-active' : ''}`);

  const mk = (tag, attrs) => {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };

  if (kind === 'menu-close') {
    svg.appendChild(mk('line', { class: 'morph-bar morph-bar-1', x1: '4', y1: '7', x2: '20', y2: '7', stroke: 'currentColor', 'stroke-width': '2.1', 'stroke-linecap': 'round' }));
    svg.appendChild(mk('line', { class: 'morph-bar morph-bar-2', x1: '4', y1: '12', x2: '20', y2: '12', stroke: 'currentColor', 'stroke-width': '2.1', 'stroke-linecap': 'round' }));
    svg.appendChild(mk('line', { class: 'morph-bar morph-bar-3', x1: '4', y1: '17', x2: '20', y2: '17', stroke: 'currentColor', 'stroke-width': '2.1', 'stroke-linecap': 'round' }));
  } else if (kind === 'play-pause') {
    const playGroup = mk('g', { class: 'morph-layer-off' });
    playGroup.appendChild(mk('polygon', { points: '7,4.8 19.2,12 7,19.2', fill: 'currentColor' }));
    const pauseGroup = mk('g', { class: 'morph-layer-on' });
    pauseGroup.appendChild(mk('rect', { x: '6', y: '4.5', width: '4.2', height: '15', rx: '1.4', fill: 'currentColor' }));
    pauseGroup.appendChild(mk('rect', { x: '13.8', y: '4.5', width: '4.2', height: '15', rx: '1.4', fill: 'currentColor' }));
    svg.appendChild(playGroup);
    svg.appendChild(pauseGroup);
  } else if (kind === 'theme') {
    const moonGroup = mk('g', { class: 'morph-layer-off' });
    moonGroup.appendChild(mk('path', { d: 'M21 12.8A8.5 8.5 0 1 1 11.2 3a6.7 6.7 0 0 0 9.8 9.8Z', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    const sunGroup = mk('g', { class: 'morph-layer-on' });
    sunGroup.appendChild(mk('circle', { cx: '12', cy: '12', r: '4.2', fill: 'none', stroke: 'currentColor', 'stroke-width': '2' }));
    sunGroup.appendChild(mk('path', { d: 'M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' }));
    svg.appendChild(moonGroup);
    svg.appendChild(sunGroup);
  } else if (kind === 'chevron') {
    svg.appendChild(mk('path', { class: 'morph-chevron-path', d: 'M6 9l6 6 6-6', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  } else if (kind === 'pin') {
    svg.appendChild(mk('path', { class: 'morph-pin-path', d: 'M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1h.5V3h-9v2H8a1 1 0 0 1 1 1z', fill: active ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }
  return svg;
}

/* ---------- DESKTOP-ONLY CARD MOUSE SPOTLIGHT ---------- */

let spotlightInstalled = false;
let activeSpotlightCard = null;
let activeSpotRect = null;
let spotlightRaf = 0;
let pendingSpotEvent = null;

const SPOTLIGHT_SELECTOR =
  '.card, .item-card, .grade-card, .feature-card, .platform-card, .focus-hero-card, .card-subtle';

/**
 * Subtle radial spotlight following the mouse cursor across cards on desktop hover.
 * Strictly gated to fine mouse pointers, off for touch & prefers-reduced-motion,
 * single passive delegated listener with rAF coalescing for zero frame drops.
 */
let globalScrollFlagInstalled = false;
let isGlobalScrolling = false;
let globalScrollClearTimer = 0;

function ensureGlobalScrollActivityFlag() {
  if (globalScrollFlagInstalled || typeof document === 'undefined') return;
  globalScrollFlagInstalled = true;
  const onAnyScroll = () => {
    if (!isGlobalScrolling) {
      isGlobalScrolling = true;
      document.documentElement.classList.add('dt-is-scrolling');
    }
    if (globalScrollClearTimer) clearTimeout(globalScrollClearTimer);
    globalScrollClearTimer = setTimeout(() => {
      globalScrollClearTimer = 0;
      isGlobalScrolling = false;
      document.documentElement.classList.remove('dt-is-scrolling');
    }, 150);
  };
  document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
}

export function installCardMouseSpotlight() {
  if (spotlightInstalled || typeof document === 'undefined') return;
  spotlightInstalled = true;
  ensureGlobalScrollActivityFlag();

  const clearSpotlight = () => {
    if (activeSpotlightCard instanceof HTMLElement) {
      activeSpotlightCard.classList.remove('is-spotlight-active');
      activeSpotlightCard = null;
    }
    activeSpotRect = null;
  };

  window.addEventListener('resize', () => {
    activeSpotRect = null;
  }, { passive: true });
  document.addEventListener('scroll', () => {
    activeSpotRect = null;
  }, { capture: true, passive: true });

  const flushSpotlight = () => {
    spotlightRaf = 0;
    const evt = pendingSpotEvent;
    pendingSpotEvent = null;
    if (!evt || isGlobalScrolling || isReducedMotion() || !isFineMousePointer()) {
      clearSpotlight();
      return;
    }
    const card = evt.target instanceof Element ? evt.target.closest(SPOTLIGHT_SELECTOR) : null;
    if (activeSpotlightCard && activeSpotlightCard !== card) {
      activeSpotlightCard.classList.remove('is-spotlight-active');
      activeSpotlightCard = null;
      activeSpotRect = null;
    }
    if (!(card instanceof HTMLElement)) return;
    if (!activeSpotRect || activeSpotlightCard !== card) {
      activeSpotRect = card.getBoundingClientRect();
    }
    const rect = activeSpotRect;
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    card.style.setProperty('--spot-x', `${x.toFixed(1)}px`);
    card.style.setProperty('--spot-y', `${y.toFixed(1)}px`);
    card.classList.add('is-spotlight-active');
    activeSpotlightCard = card;
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (isGlobalScrolling) {
        return;
      }
      if (e.pointerType && e.pointerType !== 'mouse') {
        clearSpotlight();
        return;
      }
      if (isReducedMotion() || !isFineMousePointer()) return;
      pendingSpotEvent = e;
      if (!spotlightRaf) {
        spotlightRaf = requestAnimationFrame(flushSpotlight);
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerout',
    (e) => {
      if (!activeSpotlightCard) return;
      const related = e.relatedTarget;
      if (!(related instanceof Node) || !activeSpotlightCard.contains(related)) {
        clearSpotlight();
      }
    },
    { passive: true }
  );

  window.addEventListener('blur', clearSpotlight);
}

/* ---------- VIEW TRANSITIONS FOR PLAIN TAB / PAGE CHANGES ---------- */

let activeViewTransition = null;

/**
 * Wraps a DOM update in `document.startViewTransition` when supported, motion is allowed,
 * and no theme wipe is running. Rapid repeated calls skip the previous transition cleanly
 * or execute synchronously so tab switching never stalls or leaves invisible content.
 */
export function runViewTransitionUpdate(updateFn, { kind = 'fade', enabled = true } = {}) {
  if (typeof updateFn !== 'function') return;
  if (
    !enabled ||
    isReducedMotion() ||
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function'
  ) {
    updateFn();
    return;
  }

  const root = document.documentElement;
  if (root.classList.contains('theme-wiping')) {
    updateFn();
    return;
  }

  if (activeViewTransition) {
    try {
      if (typeof activeViewTransition.skipTransition === 'function') {
        activeViewTransition.skipTransition();
      }
    } catch {
      // Ignore skip errors on settled transitions
    }
    activeViewTransition = null;
    root.classList.remove('dt-view-transition');
    delete root.dataset.vtKind;
    updateFn();
    return;
  }

  try {
    root.classList.add('dt-view-transition');
    root.dataset.vtKind = kind === 'slide' ? 'slide' : 'fade';
    const vt = document.startViewTransition(() => {
      updateFn();
    });
    activeViewTransition = vt;
    const cleanup = () => {
      if (activeViewTransition === vt) {
        activeViewTransition = null;
        root.classList.remove('dt-view-transition');
        delete root.dataset.vtKind;
      }
    };
    if (vt && vt.finished && typeof vt.finished.finally === 'function') {
      vt.finished.catch(() => {}).finally(cleanup);
    } else {
      cleanup();
    }
  } catch {
    activeViewTransition = null;
    root.classList.remove('dt-view-transition');
    delete root.dataset.vtKind;
    updateFn();
  }
}

/* ---------- COMPLETION CONFETTI BURST (< 1s, NON-BLOCKING) ---------- */

let activeConfettiCleanup = null;

/**
 * Pure gating rule: confetti fires ONLY when
 * (a) completing an assignment brings today's pending due-today count from >0 to 0, OR
 * (b) a Canvas submission refresh confirms an assignment due today transitioned to submitted.
 * Never fires on partial taps, deletes, undo/mark-due, or empty lists.
 */
export function shouldTriggerCompletionConfetti({
  prevPendingDueToday = 0,
  nextPendingDueToday = 0,
  nextTotalDueToday = 0,
  newlySubmittedDueToday = false,
  isDeleteAction = false,
  isUndoOrMarkDue = false
} = {}) {
  if (isDeleteAction || isUndoOrMarkDue) return false;
  if (newlySubmittedDueToday) return true;
  return prevPendingDueToday > 0 && nextPendingDueToday === 0 && nextTotalDueToday > 0;
}

/**
 * Renders a short, tasteful canvas particle burst (<1s) that auto-cleans and never blocks input.
 * Under prefers-reduced-motion it does not render particles (returning false so callers keep checkmark only).
 */
export function triggerCompletionConfetti({ originEl = null } = {}) {
  if (
    isReducedMotion() ||
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    !document.body
  ) {
    return false;
  }

  if (typeof activeConfettiCleanup === 'function') {
    activeConfettiCleanup();
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'dt-confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  canvas.width = Math.max(1, Math.round(vw * dpr));
  canvas.height = Math.max(1, Math.round(vh * dpr));

  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return false;
  ctx.scale(dpr, dpr);

  let originX = vw * 0.5;
  let originY = Math.min(vh * 0.34, 280);
  const rect = readElementRect(originEl);
  if (rect) {
    originX = Math.max(36, Math.min(vw - 36, rect.left + rect.width * 0.5));
    originY = Math.max(48, Math.min(vh - 80, rect.top + rect.height * 0.5));
  }

  const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(document.documentElement) : null;
  const palette = [
    cs?.getPropertyValue('--primary')?.trim() || '#2E8B73',
    cs?.getPropertyValue('--tertiary')?.trim() || '#3B9E8A',
    cs?.getPropertyValue('--secondary')?.trim() || '#4A7BD0',
    '#E8A838',
    '#E06C75'
  ].filter(Boolean);

  const count = 28;
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (-Math.PI * 0.88) + (Math.PI * 0.76) * (i / Math.max(1, count - 1)) + (Math.random() - 0.5) * 0.24;
    const speed = 150 + Math.random() * 210;
    particles.push({
      x: originX + (Math.random() - 0.5) * 14,
      y: originY + (Math.random() - 0.5) * 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      w: 5 + Math.random() * 3.5,
      h: 3 + Math.random() * 2.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 9,
      color: palette[i % palette.length],
      circle: i % 5 === 0
    });
  }

  document.body.appendChild(canvas);

  const DURATION_MS = 820;
  const GRAVITY = 560;
  let rafId = 0;
  let cleaned = false;
  let startMs = 0;
  let lastMs = 0;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    document.removeEventListener('visibilitychange', onVisChange);
    canvas.remove();
    if (activeConfettiCleanup === cleanup) activeConfettiCleanup = null;
  };

  const onVisChange = () => {
    if (document.hidden) cleanup();
  };
  document.addEventListener('visibilitychange', onVisChange, { passive: true });
  activeConfettiCleanup = cleanup;

  const tick = (now) => {
    if (cleaned) return;
    if (!startMs) {
      startMs = now;
      lastMs = now;
    }
    const elapsed = now - startMs;
    const dt = Math.min(0.04, Math.max(0.001, (now - lastMs) / 1000));
    lastMs = now;

    if (elapsed >= DURATION_MS) {
      cleanup();
      return;
    }

    const progress = elapsed / DURATION_MS;
    const alpha = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);

    ctx.clearRect(0, 0, vw, vh);
    ctx.globalAlpha = alpha;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.vy += GRAVITY * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.circle) {
        ctx.beginPath();
        ctx.arc(0, 0, p.h * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      }
      ctx.restore();
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return true;
}

/* ---------- BORDER BEAM LIFECYCLE CONTROLLER (FOCUS CARD & LANDING CTA ONLY) ---------- */

let borderBeamControllerInstalled = false;
let borderBeamObserver = null;

/**
 * Creates the decorative border-beam ring element placed inside `.dt-border-beam` hosts.
 */
export function createBorderBeamNode() {
  const ring = document.createElement('span');
  ring.className = 'dt-beam-ring';
  ring.setAttribute('aria-hidden', 'true');
  return ring;
}

/**
 * Pauses border-beam animations when the browser tab is hidden or the host element scrolls
 * off-screen so idle/background tabs consume zero GPU frames.
 */
export function installBorderBeamLifecycleController() {
  if (borderBeamControllerInstalled || typeof document === 'undefined') return;
  borderBeamControllerInstalled = true;
  ensureGlobalScrollActivityFlag();

  const syncPageVisibility = () => {
    document.documentElement.classList.toggle('dt-page-hidden', Boolean(document.hidden));
  };
  syncPageVisibility();
  document.addEventListener('visibilitychange', syncPageVisibility, { passive: true });

  if (typeof IntersectionObserver !== 'function') return;

  const observed = new WeakSet();
  borderBeamObserver = new IntersectionObserver(
    (entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        entry.target.classList.toggle('is-beam-offscreen', !entry.isIntersecting);
      }
    },
    { threshold: 0.01 }
  );

  const scan = () => {
    const nodes = document.querySelectorAll('.dt-border-beam');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!observed.has(node)) {
        observed.add(node);
        borderBeamObserver.observe(node);
      }
    }
  };

  scan();

  let scanRaf = 0;
  const nodeHasBeam = (node) => {
    if (!node || node.nodeType !== 1) return false;
    if (node.classList && node.classList.contains('dt-border-beam')) return true;
    return node.childElementCount > 0 && typeof node.querySelector === 'function'
      ? Boolean(node.querySelector('.dt-border-beam'))
      : false;
  };
  if (typeof MutationObserver === 'function' && document.body) {
    const mo = new MutationObserver((mutations) => {
      let hasBeamCandidate = false;
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          if (nodeHasBeam(added[j])) {
            hasBeamCandidate = true;
            break;
          }
        }
        if (hasBeamCandidate) break;
      }
      if (!hasBeamCandidate || scanRaf) return;
      scanRaf = requestAnimationFrame(() => {
        scanRaf = 0;
        scan();
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }
}

/* ---------- PROGRESS RING SPRING DRAW ---------- */

const progressRingPrevOffsets = new Map();

/**
 * Updates an SVG progress ring's stroke-dashoffset so value changes draw smoothly with
 * CSS spring easing (`.focus-ring-fg`) without jumping on full re-renders or jittering counters.
 */
export function animateProgressRingStroke(circleEl, { key = 'focus-ring', circumference, progress }) {
  if (!circleEl || !Number.isFinite(circumference) || circumference <= 0) return;
  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  const targetOffset = circumference * (1 - clamped);
  const prevOffset = progressRingPrevOffsets.has(key) ? progressRingPrevOffsets.get(key) : null;
  progressRingPrevOffsets.set(key, targetOffset);

  if (isReducedMotion() || prevOffset === null || Math.abs(prevOffset - targetOffset) < 0.25) {
    circleEl.style.strokeDashoffset = targetOffset.toFixed(2);
    circleEl.setAttribute('stroke-dashoffset', targetOffset.toFixed(2));
    return;
  }

  // Start at the last known offset without transition, then glide smoothly to target on next frame
  const prevTransition = circleEl.style.transition;
  circleEl.style.transition = 'none';
  circleEl.style.strokeDashoffset = prevOffset.toFixed(2);
  circleEl.setAttribute('stroke-dashoffset', prevOffset.toFixed(2));

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (!circleEl.isConnected) return;
      circleEl.style.transition = prevTransition || '';
      circleEl.style.strokeDashoffset = targetOffset.toFixed(2);
      circleEl.setAttribute('stroke-dashoffset', targetOffset.toFixed(2));
    });
  } else {
    circleEl.style.transition = prevTransition || '';
    circleEl.style.strokeDashoffset = targetOffset.toFixed(2);
    circleEl.setAttribute('stroke-dashoffset', targetOffset.toFixed(2));
  }
}

/* ---------- ANIMATED CLICK-TO-JUMP SCROLL + LANDING HIGHLIGHT ---------- */

let activeJumpCancel = null;
const jumpHighlightTimers = new WeakMap();

/**
 * Scales smooth jump duration cleanly to travel distance so short jumps feel snappy (~260ms)
 * and long cross-page jumps glide smoothly without dragging (capped at 680ms).
 */
export function computeJumpDurationMs(distancePx) {
  const abs = Math.abs(Number(distancePx) || 0);
  if (abs < 2) return 0;
  return Math.round(Math.max(240, Math.min(680, 210 + Math.sqrt(abs) * 13.5)));
}

function focusJumpDestination(el) {
  if (!el || typeof el.focus !== 'function') return;
  const hadTabIndex = typeof el.hasAttribute === 'function' ? el.hasAttribute('tabindex') : false;
  const tag = String(el.tagName || '').toUpperCase();
  const nativelyFocusable =
    tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  if (!hadTabIndex && !nativelyFocusable && typeof el.setAttribute === 'function') {
    el.setAttribute('tabindex', '-1');
    el.dataset.dtTempTabindex = '1';
    if (typeof el.addEventListener === 'function') {
      el.addEventListener(
        'blur',
        () => {
          if (el.dataset && el.dataset.dtTempTabindex === '1') {
            el.removeAttribute('tabindex');
            delete el.dataset.dtTempTabindex;
          }
        },
        { once: true }
      );
    }
  }
  try {
    el.focus({ preventScroll: true });
  } catch {
    try {
      el.focus();
    } catch {
      // Ignore focus failures in detached/synthetic DOM
    }
  }
}

export function triggerJumpHighlight(el, { reducedMotion = isReducedMotion() } = {}) {
  if (!el || !el.classList) return;
  const prevTimer = jumpHighlightTimers.get(el);
  if (prevTimer) {
    clearTimeout(prevTimer);
    jumpHighlightTimers.delete(el);
  }
  el.classList.remove('dt-jump-highlight', 'dt-jump-highlight-static');
  if (typeof el.offsetWidth === 'number') {
    void el.offsetWidth;
  }
  const cls = reducedMotion ? 'dt-jump-highlight-static' : 'dt-jump-highlight';
  el.classList.add(cls);
  const timer = setTimeout(() => {
    el.classList.remove('dt-jump-highlight', 'dt-jump-highlight-static');
    jumpHighlightTimers.delete(el);
  }, reducedMotion ? 1100 : 1380);
  jumpHighlightTimers.set(el, timer);
}

function resolveJumpScrollContainer(targetEl, explicitContainer) {
  if (explicitContainer) return explicitContainer;
  if (targetEl && typeof targetEl.closest === 'function') {
    const ws = targetEl.closest('.workspace-main');
    if (ws) return ws;
  }
  return typeof window !== 'undefined' ? window : null;
}

function getContainerScrollTop(container) {
  if (!container) return 0;
  if (container === window) {
    return window.scrollY ?? window.pageYOffset ?? document.documentElement?.scrollTop ?? 0;
  }
  return container.scrollTop || 0;
}

function setContainerScrollTop(container, y) {
  if (!container) return;
  if (container === window) {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: y, left: window.scrollX || 0, behavior: 'auto' });
    } else if (document.documentElement) {
      document.documentElement.scrollTop = y;
    }
  } else {
    container.scrollTop = y;
  }
}

function computeTargetScrollTop(targetEl, container, offsetPx) {
  if (!targetEl || !container || typeof targetEl.getBoundingClientRect !== 'function') return 0;
  const targetRect = targetEl.getBoundingClientRect();
  if (container === window) {
    const currentY = getContainerScrollTop(window);
    const maxScroll = Math.max(
      0,
      (document.documentElement?.scrollHeight || 0) - (window.innerHeight || 0)
    );
    return Math.max(0, Math.min(maxScroll, currentY + targetRect.top - offsetPx));
  }
  const containerRect = container.getBoundingClientRect();
  const currentY = container.scrollTop || 0;
  const maxScroll = Math.max(0, (container.scrollHeight || 0) - (container.clientHeight || 0));
  return Math.max(0, Math.min(maxScroll, currentY + (targetRect.top - containerRect.top) - offsetPx));
}

/**
 * Animates scrolling to a jump target with distance-scaled duration, immediate user
 * interruption (wheel / touch / pointerdown / scroll keys), accessible focus transfer,
 * and a brief liquid-glass landing highlight pulse.
 */
export function animatedScrollToTarget(
  targetEl,
  {
    scrollContainer = null,
    offsetPx = 24,
    highlight = true,
    focus = true,
    onComplete = null,
    onInterrupt = null
  } = {}
) {
  if (activeJumpCancel) {
    activeJumpCancel({ silent: true });
    activeJumpCancel = null;
  }
  if (!targetEl) return () => {};

  const container = resolveJumpScrollContainer(targetEl, scrollContainer);
  const reduced = isReducedMotion();
  const startY = getContainerScrollTop(container);
  const endY = computeTargetScrollTop(targetEl, container, offsetPx);
  const distance = endY - startY;
  const duration = reduced ? 0 : computeJumpDurationMs(distance);

  const finishLanding = () => {
    if (focus) focusJumpDestination(targetEl);
    if (highlight) triggerJumpHighlight(targetEl, { reducedMotion: reduced });
    if (typeof onComplete === 'function') onComplete();
  };

  if (reduced || duration === 0 || typeof requestAnimationFrame !== 'function') {
    setContainerScrollTop(container, endY);
    finishLanding();
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  const startedAt = performance.now();
  const interruptKeys = new Set([
    'ArrowUp',
    'ArrowDown',
    'PageUp',
    'PageDown',
    'Home',
    'End',
    ' ',
    'Spacebar'
  ]);

  const cleanupListeners = () => {
    if (typeof window === 'undefined') return;
    window.removeEventListener('wheel', handleInterrupt, true);
    window.removeEventListener('touchstart', handleInterrupt, true);
    window.removeEventListener('pointerdown', handleInterrupt, true);
    window.removeEventListener('keydown', handleKeyInterrupt, true);
  };

  const cancel = ({ silent = false } = {}) => {
    if (cancelled) return;
    cancelled = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    cleanupListeners();
    if (activeJumpCancel === cancel) activeJumpCancel = null;
    if (!silent && typeof onInterrupt === 'function') onInterrupt();
  };

  const handleInterrupt = () => cancel({ silent: false });
  const handleKeyInterrupt = (e) => {
    if (e && interruptKeys.has(e.key)) {
      cancel({ silent: false });
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('wheel', handleInterrupt, { capture: true, passive: true });
    window.addEventListener('touchstart', handleInterrupt, { capture: true, passive: true });
    window.addEventListener('pointerdown', handleInterrupt, { capture: true, passive: true });
    window.addEventListener('keydown', handleKeyInterrupt, { capture: true, passive: true });
  }
  activeJumpCancel = cancel;

  // Smooth ease-out-quart curve (mirrors --ease-out-soft deceleration with crisp arrival)
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

  const step = (now) => {
    if (cancelled) return;
    const elapsed = Math.max(0, now - startedAt);
    const t = Math.min(1, elapsed / duration);
    const eased = easeOutQuart(t);
    setContainerScrollTop(container, startY + distance * eased);

    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      rafId = 0;
      setContainerScrollTop(container, endY);
      cleanupListeners();
      if (activeJumpCancel === cancel) activeJumpCancel = null;
      finishLanding();
    }
  };

  rafId = requestAnimationFrame(step);
  return () => cancel({ silent: true });
}


