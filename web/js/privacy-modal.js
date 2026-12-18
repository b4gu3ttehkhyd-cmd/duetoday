import { el, icon } from './dom.js?v=86';
import { PRIVACY_POLICY_CONTENT, buildPrivacyContentNodes } from './privacy-content.js?v=3';
import {
  animateSheetBackToTrigger,
  animateSheetFromTrigger,
  syncStageFocus
} from './motion-effects.js?v=10';
import { applyRubberBandContainers } from './rubber-band.js?v=5';

/**
 * Instant in-page Privacy & Security dialog mounted on a dedicated top-layer root
 * (#privacy-modal-root) so opening Privacy from ANY screen — including inside the
 * Sign-In / Email Sign-In dialog or a scrolled signed-in Account view — never
 * reloads the page, never fetches over the network, and never destroys or resets
 * the underlying dialog, tab, form inputs, or scroll position.
 */

const PRIVACY_HISTORY_KEY = 'dueTodayPrivacyOverlay';
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

let overlayBackdrop = null;
let overlaySheet = null;
let previousActiveElement = null;
let historyPushed = false;
let closingTimer = null;
let prevBodyOverflow = '';
let bodyOverflowLockedByUs = false;
let popstateBound = false;
let keydownBound = false;

function getOrCreatePrivacyRoot() {
  let root = document.getElementById('privacy-modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'privacy-modal-root';
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);
  }
  return root;
}

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (node) => !node.hasAttribute('hidden') && node.getAttribute('aria-hidden') !== 'true'
  );
}

function lockBackgroundScroll() {
  if (bodyOverflowLockedByUs) return;
  prevBodyOverflow = document.body.style.overflow || '';
  if (document.body.style.overflow !== 'hidden') {
    document.body.style.overflow = 'hidden';
    bodyOverflowLockedByUs = true;
  }
}

function unlockBackgroundScroll() {
  if (!bodyOverflowLockedByUs) return;
  document.body.style.overflow = prevBodyOverflow;
  bodyOverflowLockedByUs = false;
  prevBodyOverflow = '';
}

function handleDocumentKeydown(e) {
  if (!isPrivacyModalOpen()) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    closePrivacyModal();
    return;
  }

  if (e.key === 'Tab' && overlaySheet) {
    const focusables = getFocusableElements(overlaySheet);
    if (!focusables.length) {
      e.preventDefault();
      overlaySheet.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !overlaySheet.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !overlaySheet.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }
}

function handleWindowPopstate() {
  if (isPrivacyModalOpen() && historyPushed) {
    historyPushed = false;
    closePrivacyModal({ fromPopState: true });
  }
}

function ensureGlobalListeners() {
  if (!keydownBound) {
    // Capture phase so Escape closes Privacy first without closing an underlying Sign-In modal
    window.addEventListener('keydown', handleDocumentKeydown, true);
    keydownBound = true;
  }
  if (!popstateBound) {
    window.addEventListener('popstate', handleWindowPopstate);
    popstateBound = true;
  }
}

export function isPrivacyModalOpen() {
  return Boolean(overlayBackdrop && overlayBackdrop.isConnected && !overlayBackdrop.classList.contains('closing'));
}

export function openPrivacyModal({ triggerEl = null, onOpenTerms = null } = {}) {
  ensureGlobalListeners();

  if (closingTimer) {
    clearTimeout(closingTimer);
    closingTimer = null;
  }

  const root = getOrCreatePrivacyRoot();

  // If already open, bring focus cleanly to the sheet header
  if (overlayBackdrop && overlayBackdrop.isConnected) {
    overlayBackdrop.classList.remove('closing');
    const closeBtn = overlayBackdrop.querySelector('.privacy-modal-close-btn');
    if (closeBtn) closeBtn.focus();
    return;
  }

  previousActiveElement =
    triggerEl && triggerEl instanceof HTMLElement
      ? triggerEl
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

  lockBackgroundScroll();

  const closeBtn = el(
    'button',
    {
      type: 'button',
      className: 'icon-btn privacy-modal-close-btn',
      'aria-label': 'Close Privacy & Security Policy',
      onClick: () => closePrivacyModal()
    },
    icon('close', 20)
  );

  const titleEl = el('h2', { id: 'privacy-modal-title', className: 'heading-lg privacy-modal-title' }, PRIVACY_POLICY_CONTENT.title);
  const subtitleEl = el(
    'p',
    { id: 'privacy-modal-subtitle', className: 'muted privacy-modal-subtitle' },
    PRIVACY_POLICY_CONTENT.subtitle
  );

  const header = el(
    'div',
    { className: 'privacy-modal-header' },
    el(
      'div',
      { className: 'privacy-modal-header-copy' },
      el('span', { className: 'privacy-modal-kicker' }, icon('shield', 14), PRIVACY_POLICY_CONTENT.eyebrow),
      titleEl,
      subtitleEl
    ),
    closeBtn
  );

  const bodyNodes = buildPrivacyContentNodes({
    el,
    icon,
    mode: 'modal',
    headingId: 'privacy-modal-title',
    subtitleId: 'privacy-modal-subtitle'
  });

  const bodyScroll = el(
    'div',
    { className: 'privacy-modal-body stack-md', tabIndex: '0', 'aria-label': 'Privacy & Security Policy content' },
    ...bodyNodes
  );

  const handleSwitchToTerms =
    typeof onOpenTerms === 'function'
      ? () => {
          const restoreEl = previousActiveElement;
          closePrivacyModal({ immediate: true, restoreFocus: false });
          onOpenTerms({ triggerEl: restoreEl });
        }
      : null;

  const footer = el(
    'div',
    { className: 'privacy-modal-footer' },
    el(
      'div',
      { className: 'row-wrap', style: { gap: '10px', alignItems: 'center' } },
      el(
        'a',
        {
          href: './privacy.html',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'privacy-standalone-link'
        },
        icon('external', 14),
        'Open standalone page'
      ),
      handleSwitchToTerms
        ? el(
            'a',
            {
              href: './terms.html',
              className: 'privacy-standalone-link',
              onClick: (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0)) {
                  return;
                }
                e.preventDefault();
                handleSwitchToTerms();
              }
            },
            icon('notes', 14),
            'Terms of Use'
          )
        : null,
      el(
        'a',
        {
          href: `mailto:${PRIVACY_POLICY_CONTENT.contactEmail}`,
          className: 'privacy-standalone-link'
        },
        icon('mail', 14),
        PRIVACY_POLICY_CONTENT.contactEmail
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        onClick: () => closePrivacyModal()
      },
      'Done'
    )
  );

  overlaySheet = el(
    'div',
    {
      className: 'modal-sheet modal-sheet-privacy',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'privacy-modal-title',
      'aria-describedby': 'privacy-modal-subtitle',
      tabIndex: '-1',
      onClick: (e) => e.stopPropagation()
    },
    header,
    bodyScroll,
    footer
  );

  overlayBackdrop = el(
    'div',
    {
      className: 'modal-backdrop privacy-modal-backdrop',
      onClick: (e) => {
        if (e.target === overlayBackdrop) {
          closePrivacyModal();
        }
      }
    },
    overlaySheet
  );

  root.replaceChildren(overlayBackdrop);
  animateSheetFromTrigger(overlayBackdrop, overlaySheet, previousActiveElement);
  syncStageFocus(true);
  applyRubberBandContainers(root);

  // Support sensible Browser Back behavior without changing URL or reloading the page
  try {
    if (window.history && typeof window.history.pushState === 'function') {
      const currentState =
        window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
      if (!currentState[PRIVACY_HISTORY_KEY]) {
        window.history.pushState(
          { ...currentState, [PRIVACY_HISTORY_KEY]: true },
          '',
          window.location.href
        );
        historyPushed = true;
      }
    }
  } catch {
    historyPushed = false;
  }

  // Move keyboard focus smoothly into the dialog
  requestAnimationFrame(() => {
    if (closeBtn && closeBtn.isConnected) {
      closeBtn.focus();
    } else if (overlaySheet && overlaySheet.isConnected) {
      overlaySheet.focus();
    }
  });
}

export function closePrivacyModal({ fromPopState = false, immediate = false, restoreFocus = true } = {}) {
  const backdrop = overlayBackdrop;
  if (!backdrop) return;

  const restoreTarget = restoreFocus ? previousActiveElement : null;
  previousActiveElement = null;

  const shouldPopHistory = !fromPopState && historyPushed;
  historyPushed = false;

  if (shouldPopHistory) {
    try {
      if (window.history?.state && window.history.state[PRIVACY_HISTORY_KEY]) {
        window.history.back();
      }
    } catch {
      // Ignore restricted history environments
    }
  }

  const finishClose = () => {
    if (closingTimer) {
      clearTimeout(closingTimer);
      closingTimer = null;
    }
    if (overlayBackdrop === backdrop) {
      overlayBackdrop = null;
      overlaySheet = null;
    }
    const root = document.getElementById('privacy-modal-root');
    if (root && root.contains(backdrop)) {
      root.replaceChildren();
    } else if (backdrop.parentNode) {
      backdrop.parentNode.removeChild(backdrop);
    }
    unlockBackgroundScroll();
    syncStageFocus(false);
    if (restoreTarget && restoreTarget.isConnected && typeof restoreTarget.focus === 'function') {
      try {
        restoreTarget.focus();
      } catch {
        // Ignore focus errors if element is no longer focusable
      }
    }
  };

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (immediate || prefersReducedMotion) {
    finishClose();
    return;
  }

  const sheet = overlaySheet || backdrop.querySelector('.modal-sheet');
  if (sheet instanceof HTMLElement) {
    animateSheetBackToTrigger(backdrop, sheet, restoreTarget, { onDone: finishClose });
  } else {
    backdrop.classList.add('closing');
    closingTimer = setTimeout(finishClose, 145);
  }
}

/**
 * Click handler for every Privacy <a href="./privacy.html"> link inside the web app.
 * Normal unmodified left clicks open Privacy instantly in-page; Cmd/Ctrl/Shift/middle
 * clicks keep native browser behavior so users can still open privacy.html in a new tab.
 */
export function handlePrivacyLinkClick(e, onOpen = openPrivacyModal) {
  if (!e) return;
  if (e.defaultPrevented) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0)) {
    return;
  }
  e.preventDefault();
  const triggerEl = e.currentTarget instanceof HTMLElement ? e.currentTarget : null;
  if (typeof onOpen === 'function') {
    onOpen({ triggerEl });
  } else {
    openPrivacyModal({ triggerEl });
  }
}
