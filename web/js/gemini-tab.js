import { el, icon } from './dom.js?v=86';
import {
  buildStudyDigest,
  buildSuggestedPrompts,
  buildWorkspaceSnapshot
} from './ai.js?v=94';
import { flashButtonCopied, triggerErrorShake } from './motion-effects.js?v=10';

export const GEMINI_WEB_URL = 'https://gemini.google.com/app';

async function copyTextToClipboard(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function renderGeminiTab(
  container,
  {
    state,
    onBack,
    onDraftChange,
    onToast
  }
) {
  const digest = buildStudyDigest(state);
  const suggestedPrompts = buildSuggestedPrompts(state);
  let includeContext = false;

  const textarea = el('textarea', {
    className: 'input ai-composer-input',
    rows: '6',
    placeholder:
      'Pick a suggestion below, tap "Ask Gemini" on any assignment or note, or type your question here — then copy & paste into gemini.google.com.',
    'aria-label': 'Prompt to copy into Gemini',
    value: state.geminiDraft || '',
    onInput: (e) => {
      onDraftChange?.(e.currentTarget.value);
      syncActionState();
    }
  });

  const includeContextCheckbox = el('input', {
    type: 'checkbox',
    checked: false,
    onChange: (e) => {
      includeContext = Boolean(e.currentTarget.checked);
      syncActionState();
    }
  });

  const buildFinalPrompt = () => {
    const base = textarea.value.trim();
    if (!includeContext) return base;
    const snapshot = buildWorkspaceSnapshot(state);
    if (!base) {
      return `Here is my current DueToday study schedule and coursework:\n\n${snapshot}\n\nPlease help me prioritize what to work on next.`;
    }
    return `${base}\n\n--- My DueToday Coursework Context ---\n${snapshot}`;
  };

  const copyDisabledHint = el(
    'span',
    {
      id: 'gemini-copy-disabled-reason',
      className: 'dt-disabled-reason',
      role: 'status',
      'aria-live': 'polite'
    },
    'Type a prompt, pick a quick prompt, or attach coursework context to enable Copy.'
  );

  const copyOnlyBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-tonal btn-sm',
      'aria-describedby': 'gemini-copy-disabled-reason',
      onClick: async () => {
        const text = buildFinalPrompt();
        if (!text) {
          triggerErrorShake(textarea);
          onToast?.('Type a prompt or pick a suggestion first.');
          return;
        }
        const ok = await copyTextToClipboard(text);
        if (ok) {
          flashButtonCopied(copyOnlyBtn, { copiedLabel: 'Copied', iconSize: 15 });
          onToast?.('Prompt copied! Paste it in Gemini.');
        } else {
          triggerErrorShake(copyOnlyBtn);
          onToast?.('Could not access clipboard — please copy manually.');
        }
      }
    },
    icon('copy', 15),
    'Copy Prompt'
  );

  const copyAndOpenLink = el(
    'a',
    {
      href: GEMINI_WEB_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' },
      onClick: () => {
        const text = buildFinalPrompt();
        if (text) {
          copyTextToClipboard(text).then((ok) => {
            if (ok) {
              flashButtonCopied(copyAndOpenLink, { copiedLabel: 'Copied', iconSize: 15 });
              onToast?.('Prompt copied! Paste it into gemini.google.com.');
            }
          });
        }
      }
    },
    icon('external', 15),
    'Copy & Open Gemini'
  );

  const clearBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      onClick: () => {
        textarea.value = '';
        includeContext = false;
        includeContextCheckbox.checked = false;
        onDraftChange?.('');
        syncActionState();
      }
    },
    'Clear'
  );

  const syncActionState = () => {
    const hasPrompt = Boolean(textarea.value.trim() || includeContext);
    copyOnlyBtn.disabled = !hasPrompt;
    copyOnlyBtn.title = hasPrompt
      ? 'Copy prompt to clipboard'
      : 'Type a prompt, pick a quick prompt, or attach coursework context first';
    copyDisabledHint.style.display = hasPrompt ? 'none' : 'inline-flex';
    clearBtn.style.visibility = hasPrompt ? 'visible' : 'hidden';
    copyAndOpenLink.replaceChildren(
      icon('external', 15),
      hasPrompt ? 'Copy & Open Gemini' : 'Open gemini.google.com'
    );
  };

  syncActionState();

  const digestItems = [
    digest.courseCount > 0 ? `${digest.courseCount} courses` : null,
    digest.dueTodayCount > 0 ? `${digest.dueTodayCount} due today` : null,
    digest.overdueCount > 0 ? `${digest.overdueCount} overdue` : null,
    digest.upcomingCount > 0 ? `${digest.upcomingCount} upcoming` : null,
    digest.todayClassCount > 0 ? `${digest.todayClassCount} classes today` : null,
    digest.notesCount > 0 ? `${digest.notesCount} notes` : null
  ].filter(Boolean);

  const headerRow = el(
    'div',
    { className: 'ai-header-row' },
    el(
      'div',
      { className: 'ai-header-left' },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          'aria-label': 'Back to workspace',
          title: 'Back',
          onClick: () => onBack?.()
        },
        icon('back', 20)
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
        el('h1', { className: 'heading-md ai-header-title', style: { margin: '0' } }, 'Gemini'),
        el(
          'span',
          { className: 'muted ai-header-subtitle' },
          'Opens official gemini.google.com with your own Google account'
        )
      )
    ),
    el(
      'a',
      {
        href: GEMINI_WEB_URL,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn-primary btn-sm',
        dataset: { magnetic: 'primary' }
      },
      icon('external', 15),
      'Open Gemini'
    )
  );

  const heroCard = el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { gap: '10px', flexWrap: 'wrap' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '10px' } },
        icon('sparkle', 20),
        el('h2', { className: 'heading-md', style: { margin: '0' } }, 'Use Official Gemini Directly')
      ),
      el('span', { className: 'badge badge-tertiary' }, 'Free · Your Account')
    ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
      'Sign in directly at gemini.google.com with your personal or school Google account—no subscriptions, limits, or extra charges. Google blocks embedding Gemini inside a webpage frame, so DueToday opens it cleanly in a secure browser tab.'
    ),
    digestItems.length > 0
      ? el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...digestItems.map((label) => el('span', { className: 'badge badge-neutral' }, label))
        )
      : null,
    el(
      'div',
      { className: 'row-wrap', style: { gap: '8px' } },
      el(
        'a',
        {
          href: GEMINI_WEB_URL,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-primary',
          dataset: { magnetic: 'primary' }
        },
        icon('external', 16),
        'Open gemini.google.com'
      )
    )
  );

  const promptCard = el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('h2', { className: 'heading-md', style: { margin: '0' } }, 'Study Prompt Prep'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12.5px' } },
          'Tap "Ask Gemini" on any assignment, note, or announcement to auto-fill it here, then copy & paste into Gemini.'
        )
      ),
      clearBtn
    ),
    textarea,
    el(
      'label',
      {
        className: 'row-gap',
        style: { gap: '8px', fontSize: '13px', cursor: 'pointer', alignItems: 'center' }
      },
      includeContextCheckbox,
      el('span', {}, 'Attach my live Canvas deadlines, classes & notes summary when copying')
    ),
    suggestedPrompts.length > 0
      ? el(
          'div',
          { className: 'stack-sm', style: { gap: '6px' } },
          el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600' } }, 'Quick Prompts'),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '6px' } },
            ...suggestedPrompts.map((item) =>
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  onClick: () => {
                    textarea.value = item.prompt || item.label || '';
                    onDraftChange?.(textarea.value);
                    syncActionState();
                    textarea.focus();
                  }
                },
                item.label || item.prompt
              )
            )
          )
        )
      : null,
    el(
      'div',
      { className: 'row-wrap', style: { gap: '8px', justifyContent: 'flex-end' } },
      copyOnlyBtn,
      copyAndOpenLink
    ),
    copyDisabledHint
  );

  const body = el(
    'div',
    {
      className: 'stack-md',
      style: {
        width: '100%',
        maxWidth: '780px',
        margin: '0 auto',
        padding: '12px 16px 32px',
        overflowY: 'auto',
        flex: '1'
      }
    },
    heroCard,
    promptCard
  );

  container.replaceChildren(headerRow, body);
}
