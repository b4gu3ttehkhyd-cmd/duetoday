import { el, icon, isSafeExternalUrl } from './dom.js?v=86';
import {
  normalizeCanvasHost,
  normalizeProxyUrl,
  parseCanvasIcsText
} from './canvas.js?v=55';
import { readValidatedIcsFileText } from './ai.js?v=93';

const DEFAULT_CANVAS_HOST = 'hkaa.instructure.com';

function buildCanvasSettingsUrl(rawHost) {
  const host = normalizeCanvasHost(rawHost || DEFAULT_CANVAS_HOST) || DEFAULT_CANVAS_HOST;
  const candidate = `https://${host}/profile/settings`;
  return isSafeExternalUrl(candidate) ? candidate : `https://${DEFAULT_CANVAS_HOST}/profile/settings`;
}

export function renderCanvasConnectModal({
  connection,
  defaultProxyUrl,
  initialMode = '',
  onClose,
  onConnectAndSync,
  onImportIcsSnapshot,
  onDisconnect
}) {
  const officialProxyUrl = normalizeProxyUrl(defaultProxyUrl || '');
  const hasSavedToken = Boolean(connection?.accessToken);
  let busy = false;
  let activeMode =
    initialMode === 'ics' || initialMode === 'token'
      ? initialMode
      : connection?.icsFeedUrl && !hasSavedToken
        ? 'ics'
        : 'token';
  let sessionOnly = Boolean(connection?.sessionOnly);

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const showError = (msg) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
  };
  const clearError = () => {
    errorBox.style.display = 'none';
  };

  const initialHost = (connection?.schoolHost || '').trim() || DEFAULT_CANVAS_HOST;

  const hostInput = el('input', {
    className: 'input',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: DEFAULT_CANVAS_HOST,
    value: initialHost
  });

  // Never pre-fill a stored Canvas token back into DOM input.value so unlocked screens can't leak it.
  const tokenInput = el('input', {
    className: 'input',
    type: 'password',
    autocomplete: 'off',
    spellcheck: 'false',
    'data-lpignore': 'true',
    placeholder: hasSavedToken
      ? 'Token saved on this device — paste a new token to replace'
      : 'Paste your Canvas Access Token',
    value: ''
  });

  const sessionOnlyCheckbox = el('input', {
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
    openCanvasSettingsLink.href = buildCanvasSettingsUrl(hostInput.value);
  });

  const icsUrlInput = el('input', {
    className: 'input',
    type: 'url',
    autocomplete: 'off',
    placeholder: `https://${DEFAULT_CANVAS_HOST}/feeds/calendars/user_....ics`,
    value: connection?.icsFeedUrl || ''
  });

  const icsFileInput = el('input', {
    type: 'file',
    accept: '.ics,text/calendar',
    style: { display: 'none' },
    onChange: async (e) => {
      clearError();
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || busy) return;
      busy = true;
      saveBtn.disabled = true;
      try {
        const text = await readValidatedIcsFileText(file);
        const snapshot = parseCanvasIcsText(text, hostInput.value);
        if (!snapshot.items.length) {
          showError('No calendar events or assignments were found inside that .ics file.');
          busy = false;
          saveBtn.disabled = false;
          return;
        }
        await onImportIcsSnapshot(snapshot);
        onClose();
      } catch (err) {
        showError(err?.message || 'Could not import the .ics file.');
        busy = false;
        saveBtn.disabled = false;
      }
    }
  });

  const modeBodyHost = el('div', { className: 'stack-md' });
  const modeTabsHost = el('div', {
    className: 'row-wrap',
    role: 'tablist',
    'aria-label': 'Canvas connection method'
  });

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        clearError();
        if (!officialProxyUrl) {
          showError('Automatic Canvas sync proxy is not configured on this deployment yet. You can still use "Import .ics File" below right now.');
          return;
        }

        if (activeMode === 'token') {
          const host = normalizeCanvasHost(hostInput.value.trim() || DEFAULT_CANVAS_HOST);
          const typedToken = tokenInput.value.trim();
          const token = typedToken || (hasSavedToken ? connection.accessToken : '');
          if (!host) {
            showError('Enter your school Canvas URL (for example: hkaa.instructure.com).');
            return;
          }
          if (!token) {
            showError('Paste your Canvas Access Token first.');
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
            saveBtn.textContent = 'Connect & Auto-Sync';
          }
        } else {
          const feedUrl = icsUrlInput.value.trim();
          if (!feedUrl || !feedUrl.startsWith('https://') || !feedUrl.includes('.ics')) {
            showError('Paste a valid Canvas Calendar Feed URL ending in .ics.');
            return;
          }
          busy = true;
          saveBtn.disabled = true;
          saveBtn.textContent = 'Syncing Feed…';
          try {
            await onConnectAndSync({
              mode: 'ics',
              icsFeedUrl: feedUrl,
              proxyUrl: officialProxyUrl,
              sessionOnly
            });
            onClose();
          } catch (err) {
            showError(err?.message || 'Calendar feed sync failed.');
            busy = false;
            saveBtn.disabled = false;
            saveBtn.textContent = 'Connect & Auto-Sync';
          }
        }
      }
    },
    icon('refresh', 16),
    'Connect & Auto-Sync'
  );

  function renderMode() {
    modeTabsHost.replaceChildren(
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': activeMode === 'token' ? 'true' : 'false',
          className: `chip${activeMode === 'token' ? ' selected' : ''}`,
          onClick: () => {
            activeMode = 'token';
            clearError();
            renderMode();
          }
        },
        'Canvas Access Token (Full + Grades)'
      ),
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': activeMode === 'ics' ? 'true' : 'false',
          className: `chip${activeMode === 'ics' ? ' selected' : ''}`,
          onClick: () => {
            activeMode = 'ics';
            clearError();
            renderMode();
          }
        },
        'Calendar Feed (.ics · No Token)'
      )
    );

    modeBodyHost.replaceChildren();

    if (activeMode === 'token') {
      modeBodyHost.appendChild(
        el(
          'div',
          { className: 'field' },
          el('label', { className: 'field-label' }, 'School Canvas URL'),
          hostInput
        )
      );
      modeBodyHost.appendChild(
        el(
          'div',
          { className: 'field' },
          el('label', { className: 'field-label' }, 'Canvas Access Token'),
          tokenInput,
          openCanvasSettingsLink,
          el(
            'span',
            { className: 'muted', style: { fontSize: '12px' } },
            'In Canvas → Account → Settings → Approved Integrations → "+ New Access Token". Tip: set an expiration date — you can revoke the token anytime in Canvas Settings.'
          )
        )
      );
      modeBodyHost.appendChild(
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
              'Your token stays on this device only, is never stored in our cloud database, and is automatically wiped when you sign out.'
            )
          )
        )
      );
    } else {
      modeBodyHost.appendChild(
        el(
          'div',
          { className: 'field' },
          el('label', { className: 'field-label' }, 'Canvas Calendar Feed URL (.ics)'),
          icsUrlInput,
          el(
            'span',
            { className: 'muted', style: { fontSize: '12px' } },
            'Read-only calendar feed (no Canvas API token needed). In Canvas: open Calendar → Calendar Feed (bottom right) and copy the .ics link.'
          )
        )
      );
    }

    modeBodyHost.appendChild(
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

    modeBodyHost.appendChild(
      el(
        'div',
        { className: 'card-subtle row-between', style: { flexWrap: 'wrap', gap: '10px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px', flex: '1', minWidth: '180px' } },
          el('strong', { style: { fontSize: '13.5px' } }, 'Instant Import (No Server Needed)'),
          el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Download your Canvas Calendar .ics file in Safari/Chrome and import it right away.')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            onClick: () => icsFileInput.click()
          },
          icon('download', 15),
          'Import .ics File'
        )
      )
    );
  }

  renderMode();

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
        el('h2', { className: 'heading-md' }, 'Canvas Auto-Sync'),
        el(
          'button',
          { type: 'button', className: 'icon-btn', 'aria-label': 'Close modal', onClick: onClose },
          icon('close', 20)
        )
      ),
      el(
        'div',
        { className: 'stack-md' },
        errorBox,
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
          'Once connected, DueToday automatically refreshes your Canvas courses, grades, and deadlines — keeping your Canvas token strictly on your device while syncing your planner across iPhone, Android, and Web.'
        ),
        modeTabsHost,
        icsFileInput,
        modeBodyHost
      ),
      el(
        'div',
        { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
        connection && (connection.accessToken || connection.icsFeedUrl)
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
