import { el, icon } from './dom.js?v=27';
import {
  buildStudyDigest,
  buildSuggestedPrompts,
  renderFormattedAiText,
  resizeImageFileToAttachment
} from './ai.js?v=29';

const seenMessageIds = new Set();

/**
 * Updates an active streaming assistant message in-place so typing & scrolling stay smooth.
 */
export function updateStreamingMessageDom(messageId, text) {
  const bodyEl = document.querySelector(`[data-ai-msg-body="${CSS.escape(messageId)}"]`);
  if (!bodyEl) return false;
  bodyEl.replaceChildren(renderFormattedAiText(text));
  const feed = document.querySelector('.ai-chat-feed');
  if (feed) {
    feed.scrollTop = feed.scrollHeight;
  }
  return true;
}

export function renderGeminiTab(container, {
  state,
  aiAvailable,
  onBack,
  onSendPrompt,
  onRetry,
  onClearChat,
  onSaveAsNote,
  onDraftChange,
  onAddAttachments,
  onRemoveAttachment,
  onToast
}) {
  const digest = buildStudyDigest(state);
  const suggestions = buildSuggestedPrompts(state);
  const messages = state.geminiMessages || [];
  const attachments = state.geminiAttachments || [];
  const isStreaming = Boolean(state.geminiStreaming);

  const header = el(
    'div',
    { className: 'row-between' },
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', minWidth: '0' } },
      onBack
        ? el(
            'button',
            {
              type: 'button',
              className: 'icon-btn',
              'aria-label': 'Close Gemini helper',
              onClick: onBack
            },
            icon('back', 22)
          )
        : null,
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
        el('span', { className: 'eyebrow' }, 'GEMINI STUDY HELPER'),
        el('h1', { className: 'heading-lg', style: { fontSize: onBack ? '22px' : '26px' } }, 'Study AI')
      )
    ),
    messages.length
      ? el(
          'button',
          {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            disabled: isStreaming,
            onClick: onClearChat
          },
          icon('refresh', 15),
          'New Chat'
        )
      : el(
          'span',
          { className: 'badge badge-primary' },
          icon('sparkle', 14),
          'Gemini'
        )
  );

  // Live synced context strip
  const digestPills = [];
  digestPills.push(`${digest.courseCount} ${digest.courseCount === 1 ? 'course' : 'courses'}`);
  if (digest.overdueCount > 0) digestPills.push(`${digest.overdueCount} overdue`);
  digestPills.push(`${digest.dueTodayCount} due today`);
  digestPills.push(`${digest.classesTodayCount} ${digest.classesTodayCount === 1 ? 'class' : 'classes'} today`);
  if (digest.activeNotesCount > 0) digestPills.push(`${digest.activeNotesCount} notes`);

  const contextStrip = el(
    'div',
    { className: 'ai-context-strip' },
    el('span', { className: 'badge badge-tertiary' }, icon('cloud', 13), 'Live Workspace'),
    ...digestPills.map((label) => el('span', { className: 'badge badge-neutral' }, label))
  );

  const feed = el('div', { className: 'ai-chat-feed' });

  if (!aiAvailable) {
    feed.appendChild(
      el(
        'div',
        { className: 'info-callout warn' },
        el('strong', {}, 'Firebase AI is initializing'),
        el('span', {}, 'Reload the page once online so the Gemini module finishes loading.')
      )
    );
  }

  if (!messages.length) {
    seenMessageIds.clear();
    feed.appendChild(
      el(
        'div',
        { className: 'ai-welcome-card' },
        el(
          'div',
          { className: 'ai-welcome-icon' },
          icon('sparkle', 24)
        ),
        el('h2', { className: 'heading-md' }, 'Your Canvas & schedule-aware tutor'),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '14px', maxWidth: '520px' } },
          'Ask Gemini to plan your study blocks around today’s classes, break down tough assignments, review drafts, or attach a photo of a homework problem.'
        ),
        el(
          'div',
          { className: 'ai-suggestion-grid' },
          ...suggestions.map((promptText) =>
            el(
              'button',
              {
                type: 'button',
                className: 'ai-suggestion-chip',
                disabled: isStreaming || !aiAvailable,
                onClick: () => onSendPrompt(promptText)
              },
              icon('sparkle', 15),
              el('span', {}, promptText)
            )
          )
        )
      )
    );
  } else {
    for (const msg of messages) {
      feed.appendChild(renderChatMessageBubble(msg, { isStreaming, onSaveAsNote, onRetry }));
    }
  }

  // Hidden photo file picker
  const fileInput = el('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    style: { display: 'none' },
    onChange: async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      const slotsLeft = Math.max(0, 3 - attachments.length);
      if (slotsLeft === 0) {
        onToast?.('You can attach up to 3 photos per message.');
        return;
      }
      const added = [];
      for (const file of files.slice(0, slotsLeft)) {
        try {
          added.push(await resizeImageFileToAttachment(file, 1920));
        } catch (err) {
          onToast?.(err?.message || 'Could not load image');
        }
      }
      if (added.length) onAddAttachments(added);
    }
  });

  const attachmentStrip = attachments.length
    ? el(
        'div',
        { className: 'ai-attach-strip' },
        ...attachments.map((att) =>
          el(
            'div',
            { className: 'ai-attach-thumb' },
            el('img', { src: att.previewUrl, alt: att.name }),
            el(
              'button',
              {
                type: 'button',
                className: 'ai-attach-remove',
                'aria-label': `Remove ${att.name}`,
                onClick: () => onRemoveAttachment(att.id)
              },
              icon('close', 13)
            )
          )
        )
      )
    : null;

  const textarea = el('textarea', {
    className: 'ai-composer-input',
    rows: '2',
    placeholder: 'Ask about assignments, grades, study plans, or attach a homework photo…',
    'aria-label': 'Message Gemini Study Helper',
    value: state.geminiDraft || '',
    disabled: isStreaming || !aiAvailable,
    onInput: (e) => {
      onDraftChange(e.target.value);
    },
    onKeydown: (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const trimmed = (textarea.value || '').trim();
        if ((trimmed || attachments.length) && !isStreaming && aiAvailable) {
          onSendPrompt(trimmed);
        }
      }
    }
  });

  const composer = el(
    'div',
    { className: 'ai-composer-card' },
    attachmentStrip,
    el(
      'div',
      { className: 'ai-composer-row' },
      fileInput,
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          'aria-label': 'Attach homework photo',
          title: 'Attach photo (up to 3)',
          disabled: isStreaming || !aiAvailable || attachments.length >= 3,
          onClick: () => fileInput.click()
        },
        icon('image', 20)
      ),
      textarea,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary btn-sm ai-send-btn',
          'aria-label': 'Send message to Gemini',
          disabled: isStreaming || !aiAvailable,
          onClick: () => {
            const trimmed = (textarea.value || '').trim();
            if (!trimmed && !attachments.length) return;
            onSendPrompt(trimmed);
          }
        },
        icon('send', 17),
        isStreaming ? 'Thinking…' : 'Send'
      )
    )
  );

  const shell = el('div', { className: 'ai-tab-shell' }, header, contextStrip, feed, composer);
  container.appendChild(shell);

  requestAnimationFrame(() => {
    feed.scrollTop = feed.scrollHeight;
  });
}

function renderChatMessageBubble(msg, { isStreaming, onSaveAsNote, onRetry }) {
  const isUser = msg.role === 'user';
  const isNew = Boolean(msg.id && !seenMessageIds.has(msg.id));
  if (msg.id) seenMessageIds.add(msg.id);
  const bodyNode = el('div', {
    className: 'ai-msg-body',
    dataset: { aiMsgBody: msg.id }
  });

  if (isUser) {
    if (msg.text) {
      bodyNode.appendChild(el('p', { className: 'ai-md-p', style: { whiteSpace: 'pre-wrap' } }, msg.text));
    }
  } else if (msg.isStreaming && !msg.text) {
    bodyNode.appendChild(
      el(
        'div',
        { className: 'ai-typing-row' },
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'muted', style: { fontSize: '13px', marginLeft: '4px' } }, 'Reviewing your workspace…')
      )
    );
  } else {
    bodyNode.appendChild(renderFormattedAiText(msg.text));
  }

  const imageRow = msg.attachments?.length
    ? el(
        'div',
        { className: 'ai-msg-images' },
        ...msg.attachments.map((att) =>
          el('img', { src: att.previewUrl, alt: att.name || 'Attached image', className: 'ai-msg-img' })
        )
      )
    : null;

  const actions = [];
  if (!isUser && !msg.isStreaming && !msg.isError && msg.text) {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: `btn btn-ghost btn-sm ai-msg-action${msg.savedAsNote ? ' saved' : ''}`,
          disabled: Boolean(msg.savedAsNote),
          onClick: () => onSaveAsNote(msg)
        },
        icon(msg.savedAsNote ? 'check' : 'bookmark', 14),
        msg.savedAsNote ? 'Saved to Notes' : 'Save as Note'
      )
    );
  }
  if (!isUser && msg.isError && !isStreaming) {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: onRetry
        },
        icon('refresh', 14),
        'Try Again'
      )
    );
  }

  return el(
    'div',
    { className: `ai-msg-row ${isUser ? 'user' : 'assistant'}${isNew ? ' is-new' : ''}` },
    el(
      'div',
      { className: `ai-bubble ${isUser ? 'user' : msg.isError ? 'error' : 'assistant'}` },
      !isUser
        ? el(
            'div',
            { className: 'ai-bubble-label' },
            icon('sparkle', 13),
            el('span', {}, msg.isError ? 'Gemini Error' : 'Gemini Study Helper')
          )
        : null,
      imageRow,
      bodyNode,
      actions.length ? el('div', { className: 'ai-msg-actions' }, ...actions) : null
    )
  );
}
