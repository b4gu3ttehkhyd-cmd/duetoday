import { el, icon, isSafeExternalUrl } from './dom.js?v=87';
import {
  normalizeCanvasHost,
  normalizeProxyUrl
} from './canvas.js?v=58';

const DEFAULT_CANVAS_HOST = 'hkaa.instructure.com';

function buildCanvasSettingsUrl(rawHost) {
  const host = normalizeCanvasHost(rawHost || DEFAULT_CANVAS_HOST) || DEFAULT_CANVAS_HOST;
  const candidate = `https://${host}/profile/settings`;
  return isSafeExternalUrl(candidate) ? candidate : `https://${DEFAULT_CANVAS_HOST}/profile/settings`;
}

export function renderCanvasConnectModal({
  connection,
  defaultProxyUrl,
  onClose,
  onConnectAndSync,
  onSkipToClasses,
  onDisconnect
}) {
  const officialProxyUrl = normalizeProxyUrl(defaultProxyUrl || '');
  const hasSavedToken = Boolean(connection?.accessToken);
  let busy = false;
  let sessionOnly = Boolean(connection?.sessionOnly);
  let guidedMode = !hasSavedToken;
  let stepIndex = 0; // 0: Open Canvas, 1: Approved Integrations, 2: Generate Token, 3: Paste & Connect
  let lastDirection = 'next';
  let showHostEditor = false;
  const TOTAL_STEPS = 4;

  const errorBox = el('div', {
    id: 'canvas-connect-error',
    className: 'info-callout error',
    role: 'alert',
    'aria-live': 'assertive',
    style: { display: 'none' }
  });
  const showError = (msg, invalidEl = null) => {
    errorBox.replaceChildren(
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', alignItems: 'flex-start' } },
        el('span', { 'aria-hidden': 'true', style: { flexShrink: '0', marginTop: '1px' } }, icon('error', 16)),
        el('span', {}, msg)
      )
    );
    errorBox.style.display = 'flex';
    if (invalidEl && invalidEl instanceof HTMLElement) {
      invalidEl.setAttribute('aria-invalid', 'true');
      invalidEl.focus();
    }
  };
  const clearError = () => {
    errorBox.style.display = 'none';
    hostInput.removeAttribute('aria-invalid');
    tokenInput.removeAttribute('aria-invalid');
  };

  const initialHost = (connection?.schoolHost || '').trim() || DEFAULT_CANVAS_HOST;

  const hostInput = el('input', {
    id: 'canvas-host-input',
    className: 'input',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    required: true,
    placeholder: DEFAULT_CANVAS_HOST,
    value: initialHost
  });

  // Never pre-fill a stored Canvas token back into DOM input.value so unlocked screens can't leak it.
  const tokenInput = el('input', {
    id: 'canvas-token-input',
    className: 'input',
    type: 'password',
    autocomplete: 'off',
    spellcheck: 'false',
    'data-lpignore': 'true',
    'aria-describedby': 'canvas-token-hint',
    placeholder: hasSavedToken
      ? 'Token saved on this device — paste a new token to replace'
      : 'Paste your Canvas Access Token here',
    value: ''
  });

  const sessionOnlyCheckbox = el('input', {
    id: 'canvas-session-only-checkbox',
    type: 'checkbox',
    checked: sessionOnly,
    style: { width: '16px', height: '16px', accentColor: 'var(--primary)', marginTop: '2px', flexShrink: '0' },
    onChange: (e) => {
      sessionOnly = Boolean(e.target.checked);
    }
  });

  const openCanvasSettingsLink = el(
    'a',
    {
      className: 'btn btn-tonal btn-sm',
      href: buildCanvasSettingsUrl(initialHost),
      target: '_blank',
      rel: 'noopener noreferrer',
      style: { width: '100%', justifyContent: 'center' }
    },
    icon('external', 15),
    'Open Canvas Settings'
  );

  hostInput.addEventListener('input', () => {
    hostInput.removeAttribute('aria-invalid');
    openCanvasSettingsLink.href = buildCanvasSettingsUrl(hostInput.value);
  });
  tokenInput.addEventListener('input', () => tokenInput.removeAttribute('aria-invalid'));

  const privacyNoteCard = () =>
    el(
      'div',
      { className: 'card-subtle', style: { display: 'flex', alignItems: 'flex-start', gap: '10px' } },
      el('span', { style: { flexShrink: '0', marginTop: '1px', color: 'var(--tertiary)' } }, icon('shield', 18)),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '13px' } }, 'Stays on this device only'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12.5px', lineHeight: '1.45' } },
          'Your Canvas access token stays on your device and is never uploaded to our servers or stored in Firestore.'
        )
      )
    );

  const sharedComputerRow = () =>
    el(
      'label',
      {
        className: 'card-subtle',
        style: { display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }
      },
      sessionOnlyCheckbox,
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '13px' } }, 'Shared / school computer (forget token when tab closes)'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12px' } },
          'Automatically wipes your token when you close this tab or sign out.'
        )
      )
    );

  const resetSaveBtn = () => {
    saveBtn.replaceChildren(icon('refresh', 16), 'Connect & Sync');
  };

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        clearError();

        if (!officialProxyUrl) {
          showError('Automatic Canvas sync proxy is not configured on this deployment yet.');
          return;
        }

        const host = normalizeCanvasHost(hostInput.value.trim() || DEFAULT_CANVAS_HOST);
        const typedToken = tokenInput.value.trim();
        const token = typedToken || (hasSavedToken ? connection.accessToken : '');
        if (!host) {
          showError('Enter your school Canvas URL (for example: hkaa.instructure.com).', hostInput);
          return;
        }
        if (!token) {
          showError('Paste your Canvas Access Token first.', tokenInput);
          return;
        }
        busy = true;
        saveBtn.disabled = true;
        saveBtn.textContent = 'Syncing Canvas…';
        try {
          await onConnectAndSync({
            mode: 'token',
            schoolHost: host,
            accessToken: token,
            proxyUrl: officialProxyUrl,
            sessionOnly
          });
          onClose();
        } catch (err) {
          showError(err?.message || 'Canvas sync failed.');
          busy = false;
          saveBtn.disabled = false;
          resetSaveBtn();
        }
      }
    },
    icon('refresh', 16),
    'Connect & Sync'
  );

  const headerTitle = el('h2', { className: 'heading-md' }, 'Connect Canvas');
  const progressHost = el('div', { className: 'canvas-guide-progress' });
  const bodyHost = el('div', { className: 'stack-md' });
  const footerHost = el('div', { className: 'row-between', style: { width: '100%', flexWrap: 'wrap', gap: '8px', marginTop: '4px' } });

  function goToStep(nextStep) {
    const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, nextStep));
    if (clamped === stepIndex && guidedMode) return;
    lastDirection = clamped >= stepIndex ? 'next' : 'prev';
    stepIndex = clamped;
    guidedMode = true;
    clearError();
    renderView();
  }

  function renderGuidedStepBody() {
    const animClass = lastDirection === 'prev' ? ' is-step-prev' : ' is-step-next';
    const currentHost = normalizeCanvasHost(hostInput.value.trim() || DEFAULT_CANVAS_HOST) || DEFAULT_CANVAS_HOST;

    if (stepIndex === 0) {
      return el(
        'div',
        { className: `stack-md canvas-guide-step-panel${animClass}` },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('span', { className: 'eyebrow' }, 'STEP 1 OF 4'),
          el('h3', { className: 'heading-md' }, 'Open your Canvas Settings'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            'Tap the button below to open Canvas in a new tab, or go to Account → Settings in Canvas.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm canvas-guide-callout', style: { gap: '10px' } },
          el('div', { className: 'canvas-path-chip mono' }, `${currentHost} → Account → Settings`),
          openCanvasSettingsLink,
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              style: { alignSelf: 'flex-start' },
              onClick: () => {
                showHostEditor = !showHostEditor;
                renderView();
              }
            },
            showHostEditor ? 'Hide school Canvas URL' : 'Use a different Canvas URL'
          ),
          showHostEditor
            ? el(
                'div',
                { className: 'field' },
                el('label', { className: 'field-label', for: 'canvas-host-input' }, 'School Canvas URL'),
                hostInput
              )
            : null
        ),
        privacyNoteCard()
      );
    }

    if (stepIndex === 1) {
      return el(
        'div',
        { className: `stack-md canvas-guide-step-panel${animClass}` },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('span', { className: 'eyebrow' }, 'STEP 2 OF 4'),
          el('h3', { className: 'heading-md' }, 'Tap "+ New Access Token"'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            'On the Canvas Settings page, scroll down to the Approved Integrations section and tap the "+ New Access Token" button.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm canvas-guide-callout', style: { gap: '8px' } },
          el('strong', { style: { fontSize: '13.5px' } }, 'Where to look in Canvas'),
          el('div', { className: 'canvas-path-chip mono' }, 'Account → Settings → Approved Integrations → + New Access Token'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '12.5px', lineHeight: '1.45' } },
            'On a phone, tap the menu button at the top left of Canvas, then tap Account → Settings.'
          )
        ),
        privacyNoteCard()
      );
    }

    if (stepIndex === 2) {
      return el(
        'div',
        { className: `stack-md canvas-guide-step-panel${animClass}` },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el('span', { className: 'eyebrow' }, 'STEP 3 OF 4'),
          el('h3', { className: 'heading-md' }, 'Create & copy your token'),
          el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
            'In the popup inside Canvas, type "DueToday" for Purpose, leave the expiration date blank (or pick the end of the term), tap Generate Token, and copy the long code shown.'
          )
        ),
        el(
          'div',
          { className: 'card-subtle stack-sm canvas-guide-callout', style: { gap: '8px' } },
          el('div', { className: 'row-gap', style: { gap: '8px' } }, el('span', { className: 'badge badge-primary mono' }, '1'), el('span', { style: { fontSize: '13px' } }, 'Purpose: DueToday')),
          el('div', { className: 'row-gap', style: { gap: '8px' } }, el('span', { className: 'badge badge-primary mono' }, '2'), el('span', { style: { fontSize: '13px' } }, 'Tap Generate Token')),
          el('div', { className: 'row-gap', style: { gap: '8px' } }, el('span', { className: 'badge badge-primary mono' }, '3'), el('span', { style: { fontSize: '13px' } }, 'Copy the token before closing Canvas'))
        ),
        privacyNoteCard()
      );
    }

    return el(
      'div',
      { className: `stack-md canvas-guide-step-panel${animClass}` },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '4px' } },
        el('span', { className: 'eyebrow' }, 'STEP 4 OF 4'),
        el('h3', { className: 'heading-md' }, 'Paste your token to connect'),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
          'Paste the token you copied from Canvas below. DueToday only reads your classes, deadlines, grades, and files—it never changes anything in Canvas.'
        )
      ),
      el(
        'div',
        { className: 'field' },
        el('label', { className: 'field-label', for: 'canvas-token-input' }, 'Canvas Access Token'),
        tokenInput,
        el(
          'span',
          { id: 'canvas-token-hint', className: 'muted', style: { fontSize: '12px' } },
          'Your token stays on this device and is never uploaded.'
        )
      ),
      sharedComputerRow(),
      privacyNoteCard()
    );
  }

  function renderQuickManageBody() {
    return el(
      'div',
      { className: 'stack-md canvas-guide-step-panel is-step-next' },
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
        'Your Canvas read-only connection is active on this device. Replace your token below anytime or open the step-by-step guide.'
      ),
      el(
        'div',
        { className: 'field' },
        el('label', { className: 'field-label', for: 'canvas-host-input' }, 'School Canvas URL (required)'),
        hostInput
      ),
      el(
        'div',
        { className: 'field' },
        el('label', { className: 'field-label', for: 'canvas-token-input' }, 'Canvas Access Token'),
        tokenInput,
        openCanvasSettingsLink,
        el(
          'span',
          { id: 'canvas-token-hint', className: 'muted', style: { fontSize: '12px' } },
          'Your token stays on this device and is never uploaded.'
        )
      ),
      sharedComputerRow(),
      privacyNoteCard(),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          style: { alignSelf: 'flex-start' },
          onClick: () => {
            stepIndex = 0;
            lastDirection = 'next';
            guidedMode = true;
            renderView();
          }
        },
        icon('info', 15),
        'Show step-by-step token guide'
      )
    );
  }

  function renderView() {
    headerTitle.textContent = guidedMode ? 'Connect Canvas' : 'Canvas Connection';

    if (guidedMode) {
      progressHost.style.display = 'flex';
      progressHost.replaceChildren(
        ...Array.from({ length: TOTAL_STEPS }, (_, idx) =>
          el('button', {
            type: 'button',
            className: `canvas-guide-dot${idx === stepIndex ? ' active' : idx < stepIndex ? ' done' : ''}`,
            'aria-label': `Go to step ${idx + 1} of ${TOTAL_STEPS}`,
            'aria-current': idx === stepIndex ? 'step' : null,
            onClick: () => goToStep(idx)
          })
        )
      );

      bodyHost.replaceChildren(errorBox, renderGuidedStepBody());

      const leftGroup = el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        stepIndex > 0
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => goToStep(stepIndex - 1)
              },
              icon('arrowLeft', 15),
              'Back'
            )
          : null,
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              onClose();
            }
          },
          'Skip'
        )
      );

      const rightGroup =
        stepIndex < TOTAL_STEPS - 1
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => goToStep(stepIndex + 1)
              },
              stepIndex === 2 ? 'I copied my token' : 'Next',
              icon('arrowRight', 15)
            )
          : saveBtn;

      footerHost.replaceChildren(leftGroup, rightGroup);

      if (stepIndex === TOTAL_STEPS - 1) {
        requestAnimationFrame(() => tokenInput.focus());
      }
    } else {
      progressHost.style.display = 'none';
      progressHost.replaceChildren();
      bodyHost.replaceChildren(
        errorBox,
        renderQuickManageBody(),
        typeof onSkipToClasses === 'function'
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                style: { alignSelf: 'flex-start' },
                onClick: () => {
                  onClose();
                  onSkipToClasses();
                }
              },
              icon('classes', 15),
              'Set up class schedule first'
            )
          : null
      );

      footerHost.replaceChildren(
        connection && connection.accessToken
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger-outline btn-sm',
                onClick: () => {
                  onDisconnect();
                  onClose();
                }
              },
              'Disconnect'
            )
          : el('span', {}),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
          saveBtn
        )
      );
    }
  }

  renderView();

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Connect Canvas Auto-Sync',
      onClick: (e) => {
        if (e.target === backdrop) onClose();
      }
    },
    el(
      'div',
      { className: 'modal-sheet modal-sheet-structured' },
      el(
        'div',
        { className: 'row-between modal-header' },
        headerTitle,
        el(
          'button',
          { type: 'button', className: 'icon-btn', 'aria-label': 'Close modal', onClick: onClose },
          icon('close', 20)
        )
      ),
      el('div', { className: 'modal-body' }, progressHost, bodyHost),
      el('div', { className: 'modal-footer' }, footerHost)
    )
  );

  return backdrop;
}
