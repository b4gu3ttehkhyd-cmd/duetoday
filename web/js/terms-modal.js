import { el, icon } from './dom.js?v=86';
import { TERMS_OF_USE_CONTENT, buildTermsContentNodes } from './terms-content.js?v=1';
import {
  animateSheetBackToTrigger,
  animateSheetFromTrigger,
  syncStageFocus
} from './motion-effects.js?v=10';
import { applyRubberBandContainers } from './rubber-band.js?v=5';

/**
 * Instant in-page Terms of Use dialog mounted on a dedicated top-layer root
 * (#terms-modal-root) so opening Terms from ANY screen — landing, sign-in dialog,
 * signed-in Account, or Privacy/Accessibility cross-links — never reloads the page,
 * never fetches over the network, and never loses scroll position or form state.
 */

const TERMS_HISTORY_KEY = 'dueTodayTermsOverlay';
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

function getOrCreateTermsRoot() {
  let root = document.getElementById('terms-modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'terms-modal-root';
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
  if (!isTermsModalOpen()) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    closeTermsModal();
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
  if (isTermsModalOpen() && historyPushed) {
    historyPushed = false;
    closeTermsModal({ fromPopState: true });
  }
}

function ensureGlobalListeners() {
  if (!keydownBound) {
    // Capture phase so Escape closes Terms first without closing an underlying Sign-In modal
    window.addEventListener('keydown', handleDocumentKeydown, true);
    keydownBound = true;
  }
  if (!popstateBound) {
    window.addEventListener('popstate', handleWindowPopstate);
    popstateBound = true;
  }
}

export function isTermsModalOpen() {
  return Boolean(overlayBackdrop && overlayBackdrop.isConnected && !overlayBackdrop.classList.contains('closing'));
}

export function openTermsModal({ triggerEl = null, onOpenPrivacy = null } = {}) {
  ensureGlobalListeners();

  if (closingTimer) {
    clearTimeout(closingTimer);
    closingTimer = null;
  }

  const root = getOrCreateTermsRoot();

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
      'aria-label': 'Close Terms of Use',
      onClick: () => closeTermsModal()
    },
    icon('close', 20)
  );

  const titleEl = el('h2', { id: 'terms-modal-title', className: 'heading-lg privacy-modal-title' }, TERMS_OF_USE_CONTENT.title);
  const subtitleEl = el(
    'p',
    { id: 'terms-modal-subtitle', className: 'muted privacy-modal-subtitle' },
    TERMS_OF_USE_CONTENT.subtitle
  );

  const header = el(
    'div',
    { className: 'privacy-modal-header' },
    el(
      'div',
      { className: 'privacy-modal-header-copy' },
      el('span', { className: 'privacy-modal-kicker' }, icon('notes', 14), TERMS_OF_USE_CONTENT.eyebrow),
      titleEl,
      subtitleEl
    ),
    closeBtn
  );

  const handleSwitchToPrivacy =
    typeof onOpenPrivacy === 'function'
      ? () => {
          const restoreEl = previousActiveElement;
          closeTermsModal({ immediate: true, restoreFocus: false });
          onOpenPrivacy({ triggerEl: restoreEl });
        }
      : null;

  const bodyNodes = buildTermsContentNodes({
    el,
    mode: 'modal',
    headingId: 'terms-modal-title',
    subtitleId: 'terms-modal-subtitle',
    onOpenPrivacy: handleSwitchToPrivacy
  });

  const bodyScroll = el(
    'div',
    { className: 'privacy-modal-body stack-md', tabIndex: '0', 'aria-label': 'Terms of Use content' },
    ...bodyNodes
  );

  const footer = el(
    'div',
    { className: 'privacy-modal-footer' },
    el(
      'div',
      { className: 'row-wrap', style: { gap: '10px', alignItems: 'center' } },
      el(
        'a',
        {
          href: './terms.html',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'privacy-standalone-link'
        },
        icon('external', 14),
        'Open standalone page'
      ),
      handleSwitchToPrivacy
        ? el(
            'a',
            {
              href: './privacy.html',
              className: 'privacy-standalone-link',
              onClick: (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0)) {
                  return;
                }
                e.preventDefault();
                handleSwitchToPrivacy();
              }
            },
            icon('shield', 14),
            'Privacy Policy'
          )
        : null,
      el(
        'a',
        {
          href: `mailto:${TERMS_OF_USE_CONTENT.contactEmail}`,
          className: 'privacy-standalone-link'
        },
        icon('mail', 14),
        TERMS_OF_USE_CONTENT.contactEmail
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        onClick: () => closeTermsModal()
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
      'aria-labelledby': 'terms-modal-title',
      'aria-describedby': 'terms-modal-subtitle',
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
          closeTermsModal();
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
      if (!currentState[TERMS_HISTORY_KEY]) {
        window.history.pushState(
          { ...currentState, [TERMS_HISTORY_KEY]: true },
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

export function closeTermsModal({ fromPopState = false, immediate = false, restoreFocus = true } = {}) {
  const backdrop = overlayBackdrop;
  if (!backdrop) return;

  const restoreTarget = restoreFocus ? previousActiveElement : null;
  previousActiveElement = null;

  const shouldPopHistory = !fromPopState && historyPushed;
  historyPushed = false;

  if (shouldPopHistory) {
    try {
      if (window.history?.state && window.history.state[TERMS_HISTORY_KEY]) {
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
    const root = document.getElementById('terms-modal-root');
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
 * Click handler for every Terms <a href="./terms.html"> link inside the web app.
 * Normal unmodified left clicks open Terms instantly in-page; Cmd/Ctrl/Shift/middle
 * clicks keep native browser behavior so users can still open terms.html in a new tab.
 */
export function handleTermsLinkClick(e, onOpen = openTermsModal) {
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
    openTermsModal({ triggerEl });
  }
}
