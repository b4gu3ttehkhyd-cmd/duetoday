import { el, icon, isSafeExternalUrl } from './dom.js?v=86';
import {
  normalizeCanvasHost,
  normalizeProxyUrl
} from './canvas.js?v=56';
import {
  convertIcsEventsToWorkspaceSnapshot,
  parseIcsFeed
} from './ics-parser.js?v=1';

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
  onImportIcsSnapshot,
  onSkipToClasses,
  onDisconnect
}) {
  const officialProxyUrl = normalizeProxyUrl(defaultProxyUrl || '');
  const hasSavedToken = Boolean(connection?.accessToken);
  let busy = false;
  let activeMode = 'token'; // 'token' | 'calendar'
  let sessionOnly = Boolean(connection?.sessionOnly);
  let helpExpanded = false;
  let icsText = '';
  let icsFileName = '';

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
    icsTextarea.removeAttribute('aria-invalid');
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
      : 'Paste your Canvas Access Token',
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
    'Open Canvas Settings to Create Token'
  );

  hostInput.addEventListener('input', () => {
    hostInput.removeAttribute('aria-invalid');
    openCanvasSettingsLink.href = buildCanvasSettingsUrl(hostInput.value);
  });
  tokenInput.addEventListener('input', () => tokenInput.removeAttribute('aria-invalid'));

  // Calendar feed (.ics) controls matching Android ConnectScreen.kt
  const icsStatusLabel = el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Upload an exported Canvas calendar file or paste its BEGIN:VCALENDAR contents.');
  const icsTextarea = el('textarea', {
    id: 'canvas-ics-input',
    className: 'textarea mono',
    rows: '5',
    placeholder: 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Problem Set 4 [MATH-201]\nDTSTART:20261221T235900Z\nEND:VEVENT\nEND:VCALENDAR',
    onInput: (e) => {
      icsText = e.target.value;
      icsTextarea.removeAttribute('aria-invalid');
      const preview = parseIcsFeed(icsText);
      icsStatusLabel.textContent = preview.length
        ? `Detected ${preview.length} calendar ${preview.length === 1 ? 'event' : 'events'} ready to import.`
        : 'Paste valid iCalendar text (BEGIN:VCALENDAR) or choose a downloaded calendar file.';
    }
  });

  const icsFileInput = el('input', {
    type: 'file',
    accept: '.ics,text/calendar',
    style: { display: 'none' },
    onChange: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      clearError();
      try {
        const raw = await file.text();
        icsText = raw;
        icsFileName = file.name;
        icsTextarea.value = raw;
        const preview = parseIcsFeed(raw);
        icsStatusLabel.textContent = preview.length
          ? `Loaded ${icsFileName} — ${preview.length} ${preview.length === 1 ? 'event' : 'events'} ready to import.`
          : `Loaded ${icsFileName}, but no VEVENT items were found.`;
      } catch (err) {
        showError(err?.message || 'Could not read calendar file.');
      }
    }
  });

  const tokenPane = el(
    'div',
    { className: 'stack-md' },
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
      'Once connected with your read-only Canvas access token, DueToday automatically refreshes your Canvas courses, grades, announcements, and deadlines — keeping your token strictly on this device.'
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
      el('label', { className: 'field-label', for: 'canvas-token-input' }, 'Canvas Access Token (required)'),
      tokenInput,
      openCanvasSettingsLink,
      el(
        'span',
        { id: 'canvas-token-hint', className: 'muted', style: { fontSize: '12px' } },
        'In Canvas → Account → Settings → Approved Integrations → "+ New Access Token". Read-only sync; stays on this device only and can be revoked anytime in Canvas Settings.'
      )
    ),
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
        el('strong', { style: { fontSize: '13px' } }, 'Shared / school computer (optional — forget token when tab closes)'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12px' } },
          'Your token stays on this device only, is never stored in our cloud database, and is automatically wiped when you sign out.'
        )
      )
    ),
    el(
      'div',
      { className: 'card-subtle', style: { display: 'flex', alignItems: 'flex-start', gap: '10px' } },
      icon('shield', 18),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '13px' } }, 'Protected Read-Only Sync'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12px' } },
          'Requests route strictly through DueToday’s verified read-only proxy (GET only, no caching, no token logging, and never stored in Firestore).'
        )
      )
    )
  );

  const calendarPane = el(
    'div',
    { className: 'stack-md', style: { display: 'none' } },
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
      'Import deadlines directly from a Canvas Calendar Feed file — zero tokens or server proxy required. Great for offline use or schools that restrict Canvas API tokens.'
    ),
    el(
      'div',
      { className: 'row-wrap', style: { gap: '8px' } },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: () => icsFileInput.click()
        },
        icon('calendar', 15),
        'Choose Calendar File'
      ),
      icsFileInput
    ),
    el(
      'div',
      { className: 'field' },
      el('label', { className: 'field-label', for: 'canvas-ics-input' }, 'Or paste calendar feed text'),
      icsTextarea,
      icsStatusLabel
    )
  );

  const helpContent = el(
    'div',
    { className: 'card-subtle stack-sm', style: { display: 'none', fontSize: '12.5px', lineHeight: '1.5' } },
    el('strong', {}, 'How to get your Canvas link or token'),
    el('span', { className: 'muted' }, '1. Sign in to Canvas on your school portal (e.g. hkaa.instructure.com).'),
    el('span', { className: 'muted' }, '2. For full grades & announcements: open Account → Settings → Approved Integrations → + New Access Token.'),
    el('span', { className: 'muted' }, '3. For Calendar Feed import: open Canvas Calendar → Calendar Feed → download or open the link and paste its contents here.')
  );
  const helpToggleBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { justifyContent: 'space-between', width: '100%' },
      onClick: () => {
        helpExpanded = !helpExpanded;
        helpContent.style.display = helpExpanded ? 'flex' : 'none';
        helpToggleBtn.setAttribute('aria-expanded', String(helpExpanded));
      }
    },
    el('span', { className: 'row-gap', style: { gap: '6px' } }, icon('info', 15), 'How to get your Canvas link or token'),
    icon('arrowRight', 14)
  );
  helpToggleBtn.setAttribute('aria-expanded', 'false');

  const tokenModeBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      'aria-selected': 'true',
      className: 'segment-btn selected',
      onClick: () => switchMode('token')
    },
    'Access Token'
  );
  const calendarModeBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      'aria-selected': 'false',
      className: 'segment-btn',
      onClick: () => switchMode('calendar')
    },
    'Calendar Feed'
  );

  function switchMode(nextMode) {
    activeMode = nextMode;
    clearError();
    tokenModeBtn.classList.toggle('selected', activeMode === 'token');
    tokenModeBtn.setAttribute('aria-selected', String(activeMode === 'token'));
    calendarModeBtn.classList.toggle('selected', activeMode === 'calendar');
    calendarModeBtn.setAttribute('aria-selected', String(activeMode === 'calendar'));
    tokenPane.style.display = activeMode === 'token' ? 'flex' : 'none';
    calendarPane.style.display = activeMode === 'calendar' ? 'flex' : 'none';
    saveBtn.replaceChildren(
      icon(activeMode === 'token' ? 'refresh' : 'calendar', 16),
      activeMode === 'token' ? 'Connect & Auto-Sync' : 'Import Calendar Deadlines'
    );
  }

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        clearError();
        if (activeMode === 'calendar') {
          const raw = (icsText || icsTextarea.value || '').trim();
          if (!raw) {
            showError('Choose a Canvas calendar file or paste its text first.', icsTextarea);
            return;
          }
          const events = parseIcsFeed(raw);
          if (!events.length) {
            showError('No valid calendar events were found in that feed. Check that it starts with BEGIN:VCALENDAR.', icsTextarea);
            return;
          }
          const snapshot = convertIcsEventsToWorkspaceSnapshot(events);
          busy = true;
          saveBtn.disabled = true;
          saveBtn.textContent = 'Importing…';
          try {
            if (typeof onImportIcsSnapshot === 'function') {
              await onImportIcsSnapshot(snapshot);
            }
            onClose();
          } catch (err) {
            showError(err?.message || 'Could not import calendar feed.');
            busy = false;
            saveBtn.disabled = false;
            switchMode('calendar');
          }
          return;
        }

        if (!officialProxyUrl) {
          showError('Automatic Canvas sync proxy is not configured on this deployment yet. Switch to Calendar Feed mode to import deadlines offline.');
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
          switchMode('token');
        }
      }
    },
    icon('refresh', 16),
    'Connect & Auto-Sync'
  );

  const modeBar = typeof onImportIcsSnapshot === 'function'
    ? el(
        'div',
        {
          className: 'segmented-control',
          role: 'tablist',
          'aria-label': 'Canvas connection method',
          dataset: { lgSliderId: 'canvas-connect-mode' }
        },
        tokenModeBtn,
        calendarModeBtn
      )
    : null;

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
      { className: 'modal-sheet' },
      el(
        'div',
        { className: 'row-between' },
        el('h2', { className: 'heading-md' }, 'Connect Canvas'),
        el(
          'button',
          { type: 'button', className: 'icon-btn', 'aria-label': 'Close modal', onClick: onClose },
          icon('close', 20)
        )
      ),
      el(
        'div',
        { className: 'stack-md' },
        modeBar,
        errorBox,
        tokenPane,
        calendarPane,
        helpToggleBtn,
        helpContent,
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
      ),
      el(
        'div',
        { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
        connection && connection.accessToken
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger-outline btn-sm',
                style: { marginRight: 'auto' },
                onClick: () => {
                  onDisconnect();
                  onClose();
                }
              },
              'Disconnect'
            )
          : null,
        el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
        saveBtn
      )
    )
  );

  return backdrop;
}

