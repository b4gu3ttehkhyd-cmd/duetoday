import { el, icon } from './dom.js?v=36';
import { formatFileSize } from './formatters.js?v=27';
import {
  buildStudyDigest,
  buildSuggestedPrompts,
  prepareChatFileAttachment,
  renderFormattedAiText
} from './ai.js?v=36';

const MAX_CHAT_ATTACHMENTS = 5;
const ACCEPTED_FILE_TYPES =
  'image/*,.pdf,.mhtml,.mht,.txt,.md,.csv,.tsv,.json,.js,.ts,.jsx,.tsx,.py,.java,.kt,.c,.cpp,.h,.cs,.html,.css,.xml,.yaml,.yml,.sql,.tex,.rtf,.log,audio/*';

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

function hasDraggedFiles(event) {
  const dt = event?.dataTransfer;
  if (!dt) return false;
  if (dt.types && Array.from(dt.types).includes('Files')) return true;
  if (dt.items && Array.from(dt.items).some((item) => item.kind === 'file')) return true;
  return false;
}

export function updateScreenAssistDom(screenState) {
  const statusEl = document.querySelector('[data-screen-assist-status]');
  const bodyEl = document.querySelector('[data-screen-assist-body]');
  const autoBtn = document.querySelector('[data-screen-assist-auto]');
  const scanBtn = document.querySelector('[data-screen-assist-scan]');
  const sendBtn = document.querySelector('[data-screen-assist-send]');
  const thumbEl = document.querySelector('[data-screen-assist-thumb]');
  if (!bodyEl) return false;

  if (statusEl) {
    statusEl.textContent = screenState.status || 'Watching screen…';
  }
  if (autoBtn) {
    autoBtn.textContent = screenState.autoSolve ? 'Auto: ON' : 'Auto: OFF';
    autoBtn.classList.toggle('selected', Boolean(screenState.autoSolve));
  }
  if (scanBtn) {
    scanBtn.disabled = Boolean(screenState.analyzing);
    scanBtn.replaceChildren(
      icon('refresh', 14),
      screenState.analyzing ? 'Solving…' : 'Scan Now'
    );
  }
  if (sendBtn) {
    sendBtn.style.display = screenState.answer ? 'inline-flex' : 'none';
  }
  if (thumbEl) {
    if (screenState.previewDataUrl) {
      thumbEl.src = screenState.previewDataUrl;
      thumbEl.style.display = 'block';
    } else {
      thumbEl.style.display = 'none';
    }
  }
  fillScreenAssistAnswerBody(bodyEl, screenState);
  return true;
}

function fillScreenAssistAnswerBody(bodyEl, screenState) {
  bodyEl.replaceChildren();
  if (screenState.error) {
    bodyEl.appendChild(
      el('div', { className: 'info-callout error', style: { margin: '0' } }, el('span', {}, screenState.error))
    );
  } else if (screenState.answer) {
    bodyEl.appendChild(renderFormattedAiText(screenState.answer));
  } else if (screenState.analyzing) {
    bodyEl.appendChild(
      el(
        'div',
        { className: 'ai-typing-row' },
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'ai-dot' }),
        el('span', { className: 'muted', style: { fontSize: '13px', marginLeft: '4px' } }, 'Reading your screen and solving…')
      )
    );
  } else {
    bodyEl.appendChild(
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13px' } },
        'Share a tab, window, or screen with questions on it. Gemini automatically detects changes and displays all answers here (or in the floating Pop Out window).'
      )
    );
  }
}

export function renderGeminiTab(container, {
  state,
  aiAvailable,
  screenAssist,
  screenAssistSupported,
  screenPipSupported,
  onBack,
  onSendPrompt,
  onRetry,
  onClearChat,
  onSaveAsNote,
  onDraftChange,
  onAddAttachments,
  onRemoveAttachment,
  onToggleScreenAssist,
  onScanScreenNow,
  onToggleScreenAuto,
  onOpenScreenPip,
  onSendScreenAnswerToChat,
  onToast
}) {
  const digest = buildStudyDigest(state);
  const suggestions = buildSuggestedPrompts(state);
  const messages = state.geminiMessages || [];
  const attachments = state.geminiAttachments || [];
  const isStreaming = Boolean(state.geminiStreaming);
  const screenActive = Boolean(screenAssist?.active);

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
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
      onToggleScreenAssist
        ? el(
            'button',
            {
              type: 'button',
              className: `btn btn-sm ${screenActive ? 'btn-primary' : 'btn-tonal'}`,
              disabled: !aiAvailable,
              title: screenAssistSupported
                ? 'Share a screen or tab so Gemini reads questions and shows answers automatically'
                : 'Live screen sharing requires a desktop browser or the Android app',
              onClick: onToggleScreenAssist
            },
            screenActive ? el('span', { className: 'ai-screen-dot' }) : icon('screen', 15),
            screenActive ? 'Stop Screen' : 'Live Screen'
          )
        : null,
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
          'Ask Gemini to plan study blocks around today’s classes, break down tough assignments, review drafts, or drag and drop photos, PDFs, or notes right into the message bar.'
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

  const handleIncomingFiles = async (rawFiles) => {
    const files = Array.from(rawFiles || []).filter(Boolean);
    if (!files.length) return;
    if (isStreaming || !aiAvailable) {
      onToast?.('Wait for Gemini to finish replying before attaching files.');
      return;
    }
    const currentCount = (state.geminiAttachments || []).length;
    const slotsLeft = Math.max(0, MAX_CHAT_ATTACHMENTS - currentCount);
    if (slotsLeft === 0) {
      onToast?.(`You can attach up to ${MAX_CHAT_ATTACHMENTS} files per message.`);
      return;
    }
    if (files.length > slotsLeft) {
      onToast?.(`Only adding the first ${slotsLeft} ${slotsLeft === 1 ? 'file' : 'files'} (max ${MAX_CHAT_ATTACHMENTS} per message).`);
    }
    const added = [];
    for (const file of files.slice(0, slotsLeft)) {
      try {
        added.push(await prepareChatFileAttachment(file));
      } catch (err) {
        onToast?.(err?.message || `Could not attach ${file.name || 'file'}`);
      }
    }
    if (added.length) {
      onAddAttachments(added);
    }
  };

  // Hidden file picker (images, PDFs, text/code/CSV/Markdown, audio)
  const fileInput = el('input', {
    type: 'file',
    accept: ACCEPTED_FILE_TYPES,
    multiple: true,
    style: { display: 'none' },
    onChange: async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      await handleIncomingFiles(files);
    }
  });

  const attachmentStrip = attachments.length
    ? el(
        'div',
        { className: 'ai-attach-strip' },
        ...attachments.map((att) => renderComposerAttachment(att, onRemoveAttachment))
      )
    : null;

  const dropHint = el(
    'div',
    { className: 'ai-drop-hint', 'aria-hidden': 'true' },
    icon('upload', 16),
    el('span', {}, 'Drop files here to attach (images, PDFs, MHTML pages, notes, code, audio)')
  );

  const textarea = el('textarea', {
    className: 'ai-composer-input',
    rows: '2',
    placeholder: 'Ask about assignments, grades, study plans, or drop files here…',
    'aria-label': 'Message Gemini Study Helper',
    value: state.geminiDraft || '',
    disabled: isStreaming || !aiAvailable,
    onInput: (e) => {
      onDraftChange(e.target.value);
    },
    onPaste: async (e) => {
      const clipFiles = Array.from(e.clipboardData?.files || []);
      if (clipFiles.length) {
        e.preventDefault();
        await handleIncomingFiles(clipFiles);
      }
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
    dropHint,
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
          'aria-label': 'Attach files or photos',
          title: `Attach files or photos (up to ${MAX_CHAT_ATTACHMENTS})`,
          disabled: isStreaming || !aiAvailable || attachments.length >= MAX_CHAT_ATTACHMENTS,
          onClick: () => fileInput.click()
        },
        icon('paperclip', 20)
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

  let screenPanel = null;
  if (screenActive && screenAssist) {
    const answerBody = el('div', {
      className: 'ai-screen-body',
      dataset: { screenAssistBody: '1' }
    });
    fillScreenAssistAnswerBody(answerBody, screenAssist);

    const previewImg = el('img', {
      className: 'ai-screen-thumb',
      alt: 'Last scanned screen frame',
      src: screenAssist.previewDataUrl || '',
      style: { display: screenAssist.previewDataUrl ? 'block' : 'none' },
      dataset: { screenAssistThumb: '1' }
    });

    screenPanel = el(
      'div',
      { className: 'ai-screen-panel' },
      el(
        'div',
        { className: 'ai-screen-header' },
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px', minWidth: '0' } },
          el('span', { className: 'ai-screen-dot' }),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
            el('strong', { style: { fontSize: '13.5px' } }, 'Live Screen Solver'),
            el(
              'span',
              {
                className: 'muted',
                style: { fontSize: '12px' },
                dataset: { screenAssistStatus: '1' }
              },
              screenAssist.status || 'Watching screen…'
            )
          )
        ),
        previewImg
      ),
      el(
        'div',
        { className: 'ai-screen-controls' },
        el(
          'button',
          {
            type: 'button',
            className: `chip${screenAssist.autoSolve ? ' selected' : ''}`,
            dataset: { screenAssistAuto: '1' },
            onClick: onToggleScreenAuto
          },
          screenAssist.autoSolve ? 'Auto: ON' : 'Auto: OFF'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            disabled: Boolean(screenAssist.analyzing),
            dataset: { screenAssistScan: '1' },
            onClick: onScanScreenNow
          },
          icon('refresh', 14),
          screenAssist.analyzing ? 'Solving…' : 'Scan Now'
        ),
        screenPipSupported
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: onOpenScreenPip
              },
              icon('popout', 14),
              screenAssist.pipOpen ? 'Focus Floating Window' : 'Pop Out Answers'
            )
          : null,
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            style: { display: screenAssist.answer ? 'inline-flex' : 'none' },
            dataset: { screenAssistSend: '1' },
            onClick: onSendScreenAnswerToChat
          },
          icon('bookmark', 14),
          'Save to Chat'
        )
      ),
      answerBody
    );
  }

  const shell = el('div', { className: 'ai-tab-shell' }, header, contextStrip, screenPanel, feed, composer);

  // Drag-and-drop file support across the entire Gemini view & talking bar
  let shellDragDepth = 0;
  const setDropActive = (active) => {
    shell.classList.toggle('is-drop-active', active);
    composer.classList.toggle('is-drop-active', active);
  };

  shell.addEventListener('dragenter', (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    shellDragDepth += 1;
    setDropActive(true);
  });

  shell.addEventListener('dragover', (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    setDropActive(true);
  });

  shell.addEventListener('dragleave', (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    shellDragDepth = Math.max(0, shellDragDepth - 1);
    if (shellDragDepth === 0) {
      setDropActive(false);
    }
  });

  shell.addEventListener('drop', async (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    shellDragDepth = 0;
    setDropActive(false);
    const droppedFiles = e.dataTransfer?.files;
    if (droppedFiles && droppedFiles.length) {
      await handleIncomingFiles(droppedFiles);
      textarea.focus();
    }
  });

  container.appendChild(shell);

  requestAnimationFrame(() => {
    feed.scrollTop = feed.scrollHeight;
  });
}

function renderComposerAttachment(att, onRemoveAttachment) {
  if (att.previewUrl) {
    return el(
      'div',
      { className: 'ai-attach-thumb', title: att.name || 'Image' },
      el('img', { src: att.previewUrl, alt: att.name || 'Attached image' }),
      el(
        'button',
        {
          type: 'button',
          className: 'ai-attach-remove',
          'aria-label': `Remove ${att.name || 'image'}`,
          onClick: () => onRemoveAttachment(att.id)
        },
        icon('close', 13)
      )
    );
  }

  const sizeLabel = att.sizeBytes ? formatFileSize(att.sizeBytes) : '';
  return el(
    'div',
    { className: 'ai-attach-file', title: att.name || 'Attached file' },
    el(
      'div',
      { className: 'ai-attach-file-badge' },
      icon('file', 16),
      el('span', {}, att.badge || 'FILE')
    ),
    el(
      'div',
      { className: 'ai-attach-file-meta' },
      el('span', { className: 'ai-attach-file-name' }, att.name || 'Attached file'),
      sizeLabel ? el('span', { className: 'ai-attach-file-size' }, sizeLabel) : null
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'ai-attach-file-remove',
        'aria-label': `Remove ${att.name || 'file'}`,
        onClick: () => onRemoveAttachment(att.id)
      },
      icon('close', 13)
    )
  );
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

  const attachmentsRow = msg.attachments?.length
    ? el(
        'div',
        { className: 'ai-msg-images' },
        ...msg.attachments.map((att) =>
          att.previewUrl
            ? el('img', { src: att.previewUrl, alt: att.name || 'Attached image', className: 'ai-msg-img' })
            : el(
                'div',
                { className: 'ai-msg-file-chip', title: att.name || 'Attached file' },
                icon('file', 15),
                el('span', { className: 'ai-msg-file-badge' }, att.badge || 'FILE'),
                el('span', { className: 'ai-msg-file-name' }, att.name || 'Attached file')
              )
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
      attachmentsRow,
      bodyNode,
      actions.length ? el('div', { className: 'ai-msg-actions' }, ...actions) : null
    )
  );
}
