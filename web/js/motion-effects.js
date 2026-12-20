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

const LOGO_REVEAL_SESSION_KEY = 'duetoday_logo_reveal_seen_v1';
const ODOMETER_CACHE_MAX = 256;
const odometerPrevValues = new Map();
const recentlyCompletedIds = new Map();

let lastPointerOrigin = { x: 0, y: 0, atMs: 0 };
let pointerTrackerInstalled = false;

export function isReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function installTriggerOriginTracker() {
  if (pointerTrackerInstalled || typeof document === 'undefined') return;
  pointerTrackerInstalled = true;
  const record = (e) => {
    if (!e) return;
    let x = typeof e.clientX === 'number' && e.clientX > 0 ? e.clientX : 0;
    let y = typeof e.clientY === 'number' && e.clientY > 0 ? e.clientY : 0;
    if ((!x && !y) && e.target instanceof Element) {
      const btn = e.target.closest('button, a, [role="button"], [role="tab"], .item-card, .course-row');
      if (btn) {
        const r = btn.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) {
          x = r.left + r.width / 2;
          y = r.top + r.height / 2;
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

export function getRecentTriggerOrigin(triggerEl = null) {
  if (triggerEl instanceof Element) {
    const r = triggerEl.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  if (Date.now() - lastPointerOrigin.atMs <= 750 && (lastPointerOrigin.x > 0 || lastPointerOrigin.y > 0)) {
    return { x: lastPointerOrigin.x, y: lastPointerOrigin.y };
  }
  return null;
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
  const oxPct = clamp(Math.round((origin.x / vw) * 100), 12, 88);
  const oyPct = clamp(Math.round((origin.y / vh) * 100), 12, 88);
  const dx = clamp(Math.round((origin.x - vw / 2) * 0.24), -84, 84);
  const dy = clamp(Math.round((origin.y - vh / 2) * 0.22), -72, 72);
  targetEl.style.setProperty('--origin-x', `${oxPct}%`);
  targetEl.style.setProperty('--origin-y', `${oyPct}%`);
  targetEl.style.setProperty('--origin-dx', `${dx}px`);
  targetEl.style.setProperty('--origin-dy', `${dy}px`);
  targetEl.classList.add('has-trigger-origin');
}

let activePageViewTransition = null;
let activeVeilCleanup = null;

function resolveCircularOrigin(triggerElOrEvent, { preferBrandIcon = false, fallbackX = null, fallbackY = null } = {}) {
  let x = fallbackX ?? window.innerWidth - 44;
  let y = fallbackY ?? 36;
  let triggerEl = null;

  if (triggerElOrEvent && typeof triggerElOrEvent === 'object') {
    if (triggerElOrEvent.currentTarget instanceof Element) {
      triggerEl = triggerElOrEvent.currentTarget;
    } else if (triggerElOrEvent instanceof Element) {
      triggerEl = triggerElOrEvent;
    }

    const iconEl = preferBrandIcon && triggerEl ? triggerEl.querySelector('.brand-icon') : null;
    if (iconEl instanceof Element) {
      const r = iconEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, triggerEl };
      }
    }

    if (typeof triggerElOrEvent.clientX === 'number' && triggerElOrEvent.clientX > 0) {
      x = triggerElOrEvent.clientX;
      y = triggerElOrEvent.clientY;
    } else if (triggerEl) {
      const r = triggerEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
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

  return { x, y, triggerEl };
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

  const { x, y } = resolveCircularOrigin(triggerElOrEvent);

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
 * Smooth circular morph/reveal for internal DueToday page transitions
 * (landing nav dropdown pages, subpage links, Back to home, DueToday icon press,
 * Back to Main Website, and workspace/demo entry).
 *
 * Glides/morphs smoothly in place from the tapped control with zero auto-scrolling
 * and respects prefers-reduced-motion by switching immediately.
 */
export function runPageMorphTransition(
  triggerElOrEvent,
  applyChangeFn,
  { preferBrandIcon = false, fallbackX = null, fallbackY = null, duration = 320 } = {}
) {
  if (typeof applyChangeFn !== 'function') return;
  if (isReducedMotion() || typeof document === 'undefined' || typeof window === 'undefined') {
    applyChangeFn();
    return;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const { x, y, triggerEl } = resolveCircularOrigin(triggerElOrEvent, {
    preferBrandIcon,
    fallbackX: fallbackX ?? Math.round(vw / 2),
    fallbackY: fallbackY ?? 48
  });

  if (triggerEl instanceof Element && preferBrandIcon) {
    triggerEl.classList.add('is-return-pressing');
  }

  const maxRadius = Math.hypot(
    Math.max(x, vw - x),
    Math.max(y, vh - y)
  );
  const easing = 'cubic-bezier(0.16, 1, 0.3, 1)';

  const clearPressState = () => {
    if (triggerEl instanceof Element && preferBrandIcon) {
      triggerEl.classList.remove('is-return-pressing');
    }
  };

  // If a previous page morph is still running, finish it cleanly instead of dropping the new navigation
  if (activePageViewTransition && typeof activePageViewTransition.skipTransition === 'function') {
    try {
      activePageViewTransition.skipTransition();
    } catch {
      // Ignore already-finished view transition
    }
    activePageViewTransition = null;
  }
  if (typeof activeVeilCleanup === 'function') {
    activeVeilCleanup();
    activeVeilCleanup = null;
  }

  if (typeof document.startViewTransition === 'function') {
    try {
      document.documentElement.classList.add('route-wiping');
      const vt = document.startViewTransition(() => {
        clearPressState();
        applyChangeFn();
      });
      activePageViewTransition = vt;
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
              duration,
              easing,
              pseudoElement: '::view-transition-new(root)'
            }
          );
          document.documentElement.animate(
            {
              opacity: [1, 0.9],
              transform: ['scale(1)', 'scale(0.985)']
            },
            {
              duration,
              easing,
              pseudoElement: '::view-transition-old(root)'
            }
          );
        })
        .catch(() => {})
        .finally(() => {
          vt.finished.finally(() => {
            if (activePageViewTransition === vt) {
              activePageViewTransition = null;
              document.documentElement.classList.remove('route-wiping');
            }
            clearPressState();
          });
        });
      return;
    } catch {
      activePageViewTransition = null;
      document.documentElement.classList.remove('route-wiping');
    }
  }

  // Fallback radial wipe veil for browsers without View Transitions API
  const veil = document.createElement('div');
  veil.className = 'theme-wipe-veil is-route-wipe';
  veil.style.setProperty('--wipe-x', `${Math.round(x)}px`);
  veil.style.setProperty('--wipe-y', `${Math.round(y)}px`);
  veil.style.setProperty('--wipe-r', `${Math.ceil(maxRadius)}px`);
  document.body.appendChild(veil);
  clearPressState();
  applyChangeFn();
  requestAnimationFrame(() => veil.classList.add('is-expanding'));
  const timerId = setTimeout(() => {
    veil.remove();
    if (activeVeilCleanup === cleanupVeil) activeVeilCleanup = null;
  }, duration + 30);
  const cleanupVeil = () => {
    clearTimeout(timerId);
    veil.remove();
  };
  activeVeilCleanup = cleanupVeil;
}

/**
 * Smooth circular morph/reveal when pressing the DueToday icon or "Back to Main Website"
 * to glide from the workspace back to the main landing page (matching the theme circular wipe).
 * Respects prefers-reduced-motion by switching immediately without animation.
 */
export function runReturnToMainTransition(triggerElOrEvent, applyReturnFn) {
  return runPageMorphTransition(triggerElOrEvent, applyReturnFn, {
    preferBrandIcon: true,
    fallbackX: 64,
    fallbackY: 42
  });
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
 * Toast controller: keeps notifications crisp and non-overlapping.
 * Shows at most 1 ephemeral toast (smoothly replacing any previous ephemeral toast)
 * alongside at most 1 persistent action toast (durationMs === 0) with clean spacing.
 */
export function createToastStackController(toastRoot, elFn) {
  const entries = [];

  if (toastRoot) {
    toastRoot.classList.remove('is-expanded');
    toastRoot.classList.add('toast-stack');
  }

  function syncPositions() {
    if (!toastRoot) return;
    const total = entries.length;
    toastRoot.dataset.stackCount = String(total);
    entries.forEach((entry, idx) => {
      const depthFromFront = total - 1 - idx; // 0 = newest (front)
      entry.node.style.setProperty('--toast-depth', String(depthFromFront));
      entry.node.dataset.depth = String(depthFromFront);
    });
  }

  function removeImmediately(entry) {
    if (!entry || entry.dismissed) return;
    entry.dismissed = true;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    const idx = entries.indexOf(entry);
    if (idx !== -1) entries.splice(idx, 1);
    if (entry.node?.parentNode) entry.node.remove();
    syncPositions();
  }

  function dismissEntry(entry) {
    if (!entry || entry.dismissed) return;
    entry.dismissed = true;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    const idx = entries.indexOf(entry);
    if (idx !== -1) entries.splice(idx, 1);
    syncPositions();

    if (isReducedMotion()) {
      if (entry.node?.parentNode) entry.node.remove();
      return;
    }
    entry.node.classList.add('closing');
    setTimeout(() => {
      if (entry.node?.parentNode) entry.node.remove();
    }, 150);
  }

  function push(message, { actionLabel = null, onAction = null, durationMs } = {}) {
    if (!toastRoot || !message) return;

    const timeout = durationMs !== undefined ? durationMs : actionLabel ? 5800 : 3200;
    const isPersistent = timeout === 0;

    // Dedupe identical active message anywhere in the list
    const existingSame = entries.find(
      (item) => item.message === message && item.actionLabel === actionLabel && !item.dismissed
    );
    if (existingSame) {
      if (existingSame.timer) {
        clearTimeout(existingSame.timer);
        existingSame.timer = null;
      }
      if (timeout > 0) {
        existingSame.timer = setTimeout(() => dismissEntry(existingSame), timeout);
      }
      return;
    }

    // Never pile up multiple ephemeral toasts — cleanly supersede prior ephemeral ones
    // (and any fading closing nodes) so notifications never flash or clip together.
    toastRoot.querySelectorAll('.toast.closing').forEach((closingNode) => closingNode.remove());
    if (!isPersistent) {
      const priorEphemeral = entries.filter((item) => !item.isPersistent);
      priorEphemeral.forEach((item) => removeImmediately(item));
    } else {
      const priorPersistent = entries.filter((item) => item.isPersistent);
      priorPersistent.forEach((item) => removeImmediately(item));
    }

    let actionHandled = false;
    const entry = { message, actionLabel, isPersistent, node: null, timer: null, dismissed: false };

    const node = elFn(
      'div',
      {
        className: `toast${actionLabel ? ' toast-with-action' : ''}`,
        onClick: (e) => {
          if (e.target.closest('.toast-action-btn')) return;
          dismissEntry(entry);
        }
      },
      elFn('span', { className: 'toast-message' }, message),
      actionLabel && typeof onAction === 'function'
        ? elFn(
            'button',
            {
              type: 'button',
              className: 'toast-action-btn',
              onClick: async (e) => {
                e.stopPropagation();
                if (actionHandled) return;
                actionHandled = true;
                dismissEntry(entry);
                await onAction();
              }
            },
            actionLabel
          )
        : null
    );

    entry.node = node;
    entries.push(entry);
    toastRoot.appendChild(node);
    syncPositions();

    if (timeout > 0) {
      entry.timer = setTimeout(() => dismissEntry(entry), timeout);
    }
  }

  return { push };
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
    const handle = e.target.closest('.note-drag-handle');
    if (!handle) return;
    const item = handle.closest('[data-note-id]');
    if (!item || item.parentElement !== listEl) return;

    e.preventDefault();
    e.stopPropagation();

    const items = rows();
    if (items.length < 2) return;

    const startIndex = items.indexOf(item);
    const rects = items.map((elNode) => elNode.getBoundingClientRect());
    const itemHeight = rects[startIndex].height + 10;
    const startY = e.clientY;
    let currentIndex = startIndex;

    item.classList.add('is-drag-lifted');
    listEl.classList.add('is-reordering');

    const onMove = (moveEvt) => {
      const dy = moveEvt.clientY - startY;
      item.style.transform = `translate3d(0, ${dy}px, 0) scale(1.02)`;

      const draggedCenter = rects[startIndex].top + rects[startIndex].height / 2 + dy;
      let targetIdx = startIndex;
      for (let i = 0; i < rects.length; i += 1) {
        const mid = rects[i].top + rects[i].height / 2;
        if (draggedCenter > mid) targetIdx = i;
      }
      if (targetIdx !== currentIndex) {
        currentIndex = targetIdx;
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

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);

      item.classList.remove('is-drag-lifted');
      listEl.classList.remove('is-reordering');
      items.forEach((n) => {
        n.style.transform = '';
      });

      if (currentIndex !== startIndex) {
        const reordered = [...items];
        const [moved] = reordered.splice(startIndex, 1);
        reordered.splice(currentIndex, 0, moved);
        reordered.forEach((node) => listEl.appendChild(node));
        persistOrder(reordered);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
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
