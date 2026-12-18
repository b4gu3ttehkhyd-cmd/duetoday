import { el, icon } from './dom.js?v=86';
import {
  ACCESSIBILITY_STATEMENT_CONTENT,
  buildAccessibilityContentNodes
} from './accessibility-content.js?v=3';
import {
  animateSheetBackToTrigger,
  animateSheetFromTrigger,
  syncStageFocus
} from './motion-effects.js?v=10';
import { applyRubberBandContainers } from './rubber-band.js?v=5';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

const CLOSE_ANIMATION_MS = 155;

let activeController = null;

function isReducedMotionPreferred() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (!(node instanceof HTMLElement)) return false;
    if (node.hidden) return false;
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return node.offsetParent !== null || style.position === 'fixed';
  });
}

function getAccessibilityModalRoot() {
  let root = document.getElementById('accessibility-modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'accessibility-modal-root';
    document.body.appendChild(root);
  }
  return root;
}

function isPlainLeftClick(event) {
  if (!event) return true;
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * Intercepts normal clicks on `./accessibility.html` links inside the app so they open the
 * instant in-page Accessibility modal while preserving middle-click / Cmd-click / Ctrl-click
 * opening the standalone `/accessibility.html` page in a new tab.
 */
export function handleAccessibilityLinkClick(event, openFn) {
  if (!isPlainLeftClick(event)) return;
  event.preventDefault();
  if (typeof openFn === 'function') {
    openFn({ triggerEl: event.currentTarget || event.target });
  } else {
    openAccessibilityModal({ triggerEl: event.currentTarget || event.target });
  }
}

export function isAccessibilityModalOpen() {
  return Boolean(activeController && !activeController.closed);
}

export function closeAccessibilityModal({ immediate = false, restoreFocus = true } = {}) {
  if (!activeController) return;
  activeController.close({ immediate, restoreFocus });
}

export function openAccessibilityModal({
  triggerEl = null,
  onClose = null,
  onOpenPrivacy = null,
  onOpenTerms = null,
  onOpenFeedback = null
} = {}) {
  const root = getAccessibilityModalRoot();
  const returnFocusEl =
    triggerEl instanceof HTMLElement
      ? triggerEl
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

  if (activeController && !activeController.closed) {
    activeController.focusDialog();
    return activeController;
  }

  if (activeController) {
    activeController.destroyImmediately();
  }

  const prevOverflow = document.body.style.overflow;
  const headingId = 'accessibility-modal-title';
  const subtitleId = 'accessibility-modal-subtitle';

  const closeBtn = el(
    'button',
    {
      type: 'button',
      className: 'icon-btn privacy-modal-close-btn',
      'aria-label': 'Close Accessibility Statement',
      onClick: () => closeAccessibilityModal()
    },
    icon('close', 20)
  );

  const bodyScroll = el(
    'div',
    {
      className: 'privacy-modal-body',
      tabIndex: '0',
      role: 'document',
      'aria-label': 'Accessibility Statement details'
    },
    ...buildAccessibilityContentNodes({
      el,
      icon,
      mode: 'modal',
      headingId,
      subtitleId,
      onOpenPrivacy:
        typeof onOpenPrivacy === 'function'
          ? () => {
              closeAccessibilityModal({ immediate: true, restoreFocus: false });
              onOpenPrivacy();
            }
          : null,
      onOpenTerms:
        typeof onOpenTerms === 'function'
          ? () => {
              closeAccessibilityModal({ immediate: true, restoreFocus: false });
              onOpenTerms();
            }
          : null,
      onOpenFeedback:
        typeof onOpenFeedback === 'function'
          ? (opts) => {
              closeAccessibilityModal({ immediate: true, restoreFocus: false });
              onOpenFeedback(opts);
            }
          : null
    })
  );

  const footerCloseBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: () => closeAccessibilityModal()
    },
    'Done'
  );

  const sheet = el(
    'div',
    {
      className: 'modal-sheet modal-sheet-privacy privacy-modal-sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': headingId,
      'aria-describedby': subtitleId,
      tabIndex: '-1'
    },
    el(
      'div',
      { className: 'privacy-modal-header' },
      el(
        'div',
        { className: 'row-gap', style: { gap: '10px', minWidth: '0' } },
        el('span', { className: 'privacy-modal-badge-icon', 'aria-hidden': 'true' }, icon('check', 18)),
        el(
          'div',
          { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
          el('span', { className: 'eyebrow', style: { fontSize: '10.5px' } }, ACCESSIBILITY_STATEMENT_CONTENT.kicker),
          el('h2', { id: headingId, className: 'heading-md', style: { margin: '0' } }, ACCESSIBILITY_STATEMENT_CONTENT.title)
        )
      ),
      closeBtn
    ),
    bodyScroll,
    el(
      'div',
      { className: 'privacy-modal-footer' },
      el(
        'a',
        {
          href: './accessibility.html',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'site-footer-link privacy-modal-standalone-link'
        },
        icon('external', 14),
        'Open standalone page'
      ),
      footerCloseBtn
    )
  );

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop privacy-modal-backdrop',
      onClick: (e) => {
        if (e.target === backdrop) {
          closeAccessibilityModal();
        }
      }
    },
    sheet
  );

  let closeTimer = null;
  let cancelCloseAnim = null;
  let closed = false;

  const onKeyDown = (e) => {
    if (closed) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAccessibilityModal();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = getFocusableElements(sheet);
      if (!focusables.length) {
        e.preventDefault();
        sheet.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !sheet.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !sheet.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const cleanupDom = (restoreFocus) => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (cancelCloseAnim) {
      cancelCloseAnim();
      cancelCloseAnim = null;
    }
    document.removeEventListener('keydown', onKeyDown, true);
    document.body.style.overflow = prevOverflow;
    syncStageFocus(false);
    if (backdrop.parentNode === root) {
      root.removeChild(backdrop);
    }
    if (activeController === controller) {
      activeController = null;
    }
    if (restoreFocus && returnFocusEl && returnFocusEl.isConnected) {
      try {
        returnFocusEl.focus({ preventScroll: true });
      } catch {
        returnFocusEl.focus();
      }
    }
    if (typeof onClose === 'function') {
      onClose();
    }
  };

  const controller = {
    get closed() {
      return closed;
    },
    focusDialog() {
      try {
        closeBtn.focus({ preventScroll: true });
      } catch {
        closeBtn.focus();
      }
    },
    destroyImmediately() {
      if (closed) return;
      closed = true;
      cleanupDom(false);
    },
    close({ immediate = false, restoreFocus = true } = {}) {
      if (closed) return;
      closed = true;
      if (immediate || isReducedMotionPreferred()) {
        cleanupDom(restoreFocus);
        return;
      }
      const restoreTarget = restoreFocus ? returnFocusEl : null;
      if (sheet instanceof HTMLElement) {
        cancelCloseAnim = animateSheetBackToTrigger(backdrop, sheet, restoreTarget, {
          onDone: () => {
            cancelCloseAnim = null;
            cleanupDom(restoreFocus);
          }
        });
      } else {
        backdrop.classList.add('closing');
        closeTimer = window.setTimeout(() => {
          cleanupDom(restoreFocus);
        }, CLOSE_ANIMATION_MS);
      }
    }
  };

  activeController = controller;
  root.replaceChildren(backdrop);
  animateSheetFromTrigger(backdrop, sheet, returnFocusEl);
  syncStageFocus(true);
  applyRubberBandContainers(root);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKeyDown, true);

  if (isReducedMotionPreferred()) {
    controller.focusDialog();
  } else {
    requestAnimationFrame(() => {
      if (!closed) {
        controller.focusDialog();
      }
    });
  }

  return controller;
}
