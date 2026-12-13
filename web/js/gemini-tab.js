import { el, icon, isSafeExternalUrl } from './dom.js?v=84';
import { formatFileSize } from './formatters.js?v=30';
import {
  AI_MODEL_OPTIONS,
  AI_SOURCE_OPTIONS,
  buildStudyDigest,
  buildSuggestedPrompts,
  cleanPlainAiCopy,
  effectiveAiModelChoice,
  isModelChoiceAllowed,
  normalizeAiModelChoice,
  normalizeAiSourceMode,
  prepareAlipayReceiptFile,
  prepareChatFileAttachment,
  recommendCircleToSearchModel,
  renderFormattedAiText,
  verifyAlipayReceiptScreenshot
} from './ai.js?v=87';
import { clearAppCheckThrottleStorage } from './firebase.js?v=87';

function isAppCheckRecoveryErrorText(text) {
  const lower = String(text || '').toLowerCase();
  return (
    lower.includes('app check') ||
    lower.includes('appcheck') ||
    lower.includes('throttled') ||
    lower.includes('reset verification') ||
    lower.includes('verification was temporarily locked') ||
    lower.includes('verification was rejected')
  );
}

function buildResetVerificationReloadButton(disabled = false) {
  let resetting = false;
  const btn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      disabled,
      onClick: async () => {
        if (resetting) return;
        resetting = true;
        btn.disabled = true;
        btn.textContent = 'Resetting…';
        try {
          await clearAppCheckThrottleStorage();
        } catch {
          // Proceed with reload even if IndexedDB cleanup timed out
        }
        window.location.reload();
      }
    },
    icon('refresh', 14),
    'Reset Verification & Reload'
  );
  return btn;
}

const MAX_CHAT_ATTACHMENTS = 5;
const ACCEPTED_FILE_TYPES =
  'image/*,.pdf,.mhtml,.mht,.txt,.md,.csv,.tsv,.json,.js,.ts,.jsx,.tsx,.py,.java,.kt,.c,.cpp,.h,.cs,.html,.css,.xml,.yaml,.yml,.sql,.tex,.rtf,.log,audio/*';
const IMAGE_FILE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i;

function isImageFile(file) {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.toLowerCase().startsWith('image/')) return true;
  return IMAGE_FILE_EXT_RE.test(String(file.name || ''));
}

const seenMessageIds = new Set();
const seenAttachmentIds = new Set();
let emptyStateAnimated = false;
let paywallAnimated = false;
let screenPanelAnimated = false;

function formatChatRelativeTime(ms) {
  const ts = Number(ms) || 0;
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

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
  const scanBtn = document.querySelector('[data-screen-assist-scan]');
  const sendBtn = document.querySelector('[data-screen-assist-send]');
  const thumbEl = document.querySelector('[data-screen-assist-thumb]');
  const circleImg = document.querySelector('[data-screen-circle-img]');
  if (!bodyEl) return false;

  if (statusEl) {
    statusEl.textContent = screenState.status || 'Circle an area or tap Solve Screen';
  }
  if (scanBtn) {
    scanBtn.disabled = false;
    scanBtn.className = screenState.analyzing ? 'btn btn-danger btn-sm' : 'btn btn-tonal btn-sm';
    scanBtn.replaceChildren(
      icon(screenState.analyzing ? 'close' : 'sparkle', 14),
      screenState.analyzing ? 'Stop Solving' : 'Solve Screen'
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
  if (circleImg && screenState.fullFrameDataUrl) {
    circleImg.src = screenState.fullFrameDataUrl;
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
        el('span', { className: 'muted', style: { fontSize: '13px', marginLeft: '4px' } }, 'Solving your selection…')
      )
    );
  } else {
    bodyEl.appendChild(
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13px' } },
        'Circle any question, diagram, or paragraph using Circle to Search, or tap Solve Screen to answer everything visible.'
      )
    );
  }
}

function renderHistoryChatItem(chat, { isActive, isStreaming, onSelectChat, onRenameChat, onDeleteChat }) {
  const chatId = chat.chatId || chat.docId;
  const titleText = (chat.title || '').trim() || 'New Chat';
  const previewText = (chat.preview || '').trim() || `${chat.messageCount || 0} messages`;
  const timeText = formatChatRelativeTime(chat.updatedAtMillis || chat.createdAtMillis);

  const itemEl = el('div', {
    className: `ai-history-item${isActive ? ' is-active' : ''}`,
    dataset: { chatId }
  });

  const renderNormalRow = () => {
    const mainBtn = el(
      'button',
      {
        type: 'button',
        className: 'ai-history-item-main',
        disabled: isStreaming,
        title: titleText,
        onClick: () => onSelectChat?.(chatId)
      },
      el(
        'div',
        { className: 'ai-history-item-top' },
        el('span', { className: 'ai-history-item-title' }, titleText),
        timeText ? el('span', { className: 'ai-history-item-time' }, timeText) : null
      ),
      el('span', { className: 'ai-history-item-preview' }, previewText)
    );

    const actions = el(
      'div',
      { className: 'ai-history-item-actions' },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn ai-history-action-btn',
          'aria-label': `Rename ${titleText}`,
          title: 'Rename chat',
          disabled: isStreaming,
          onClick: (e) => {
            e.stopPropagation();
            renderRenameRow();
          }
        },
        icon('edit', 15)
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn ai-history-action-btn danger',
          'aria-label': `Delete ${titleText}`,
          title: 'Delete chat',
          disabled: isStreaming,
          onClick: (e) => {
            e.stopPropagation();
            onDeleteChat?.(chatId);
          }
        },
        icon('trash', 15)
      )
    );

    itemEl.replaceChildren(mainBtn, actions);
  };

  const renderRenameRow = () => {
    const input = el('input', {
      type: 'text',
      className: 'ai-history-rename-input',
      value: titleText,
      maxlength: '160',
      'aria-label': 'Rename chat title',
      onKeydown: (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          renderNormalRow();
        }
      }
    });

    const commitRename = (e) => {
      e.preventDefault();
      const cleaned = input.value.trim();
      if (!cleaned || cleaned === titleText) {
        renderNormalRow();
        return;
      }
      onRenameChat?.(chatId, cleaned);
    };

    const form = el(
      'form',
      { className: 'ai-history-rename-form', onSubmit: commitRename },
      input,
      el(
        'button',
        {
          type: 'submit',
          className: 'icon-btn ai-history-action-btn',
          'aria-label': 'Save chat title',
          title: 'Save'
        },
        icon('check', 16)
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn ai-history-action-btn',
          'aria-label': 'Cancel rename',
          title: 'Cancel',
          onClick: () => renderNormalRow()
        },
        icon('close', 16)
      )
    );

    itemEl.replaceChildren(form);
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  };

  renderNormalRow();
  return itemEl;
}

function formatShortExpiryDate(ms) {
  const ts = Number(ms) || 0;
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function renderAutoRoutingGuideModal({ aiAccess, onClose }) {
  const hydrogenUnlocked = isModelChoiceAllowed('HYDROGEN', aiAccess);
  const neonUnlocked = isModelChoiceAllowed('NEON', aiAccess);
  const flashUnlocked = isModelChoiceAllowed('FLASH_38', aiAccess);

  const rules = [
    {
      model: '4 Hydrogen',
      title: 'Math, Worksheets & Photos',
      desc: 'Algebra, equations, geometry, science homework, essays & screenshots.',
      tierClass: 'is-hydrogen',
      unlocked: hydrogenUnlocked
    },
    {
      model: '4 Neon',
      title: 'Hard Proofs, Calculus & Coding',
      desc: 'AP/IB/DSE exams, derivations, physics, programming, multi-file & deep analysis.',
      tierClass: 'is-neon',
      unlocked: neonUnlocked
    },
    {
      model: '3.8 Flash',
      title: 'Quick Q&A & Study Plans',
      desc: 'Canvas deadlines, summaries, vocab, grammar & everyday study chats.',
      tierClass: 'is-flash',
      unlocked: flashUnlocked
    }
  ];

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'How Auto Smart Routing Works',
      onClick: (e) => {
        if (e.target === backdrop) onClose?.();
      }
    },
    el(
      'div',
      { className: 'modal-sheet ai-auto-guide-modal' },
      el(
        'div',
        { className: 'row-between', style: { gap: '10px' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '10px' } },
          el('span', { className: 'ai-auto-guide-icon' }, icon('sparkle', 16)),
          el('h2', { className: 'heading-md', style: { margin: '0' } }, 'How Auto Smart Routing Works')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'aria-label': 'Close dialog',
            onClick: () => onClose?.()
          },
          icon('close', 20)
        )
      ),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13px', lineHeight: '1.5' } },
        'Auto switches models per question from your unlocked packs so you get top accuracy without wasting higher-tier requests.'
      ),
      el(
        'div',
        { className: 'ai-auto-rule-list is-modal' },
        ...rules.map((r, idx) =>
          el(
            'div',
            {
              className: `ai-auto-rule-row ${r.tierClass}${r.unlocked ? '' : ' is-locked'}`,
              style: { '--stagger-i': String(idx) }
            },
            el(
              'div',
              { className: 'ai-auto-rule-head' },
              el('strong', {}, r.title),
              el(
                'span',
                { className: `ai-auto-rule-badge ${r.tierClass}${r.unlocked ? '' : ' is-locked'}` },
                r.unlocked ? r.model : `${r.model} · Locked`
              )
            ),
            el('span', { className: 'ai-auto-rule-desc' }, r.desc)
          )
        )
      ),
      el(
        'span',
        { className: 'muted', style: { fontSize: '12px', lineHeight: '1.45' } },
        'Only uses packs you own — automatically falls back if a model is locked or out of requests.'
      ),
      el(
        'div',
        { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '2px' } },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            onClick: () => onClose?.()
          },
          'Got it'
        )
      )
    )
  );
  return backdrop;
}

function renderAiPaywallView({
  aiAccess,
  aiPaymentRequest,
  initialOption = null,
  isEntering = false,
  onBackToChat = null,
  onAutoUnlockWithReceipt,
  onSubmitPaymentRequest,
  onToast
}) {
  const canTopUp = Boolean(aiAccess?.canRequestTopUp);
  const validPlans = ['BUNDLE_ALL', 'NEON', 'HYDROGEN', 'FLASH_38', ...(canTopUp ? ['TOPUP_100'] : [])];
  const pendingPlan = String(aiPaymentRequest?.requestedPlan || '').toUpperCase();
  const pickDefaultPlan = () => {
    if (initialOption && validPlans.includes(initialOption)) return initialOption;
    if (pendingPlan && validPlans.includes(pendingPlan)) return pendingPlan;
    if (canTopUp && aiAccess?.reason === 'quota_reached') return 'TOPUP_100';
    if (aiAccess?.allowed && !aiAccess?.neonQuota?.isOwned) return 'NEON';
    return 'BUNDLE_ALL';
  };
  let selectedPlan = pickDefaultPlan();
  let busy = false;
  let scanning = false;
  let preparedReceipt = null;
  let receiptFileName = '';
  let receiptScanError = '';
  let lastFailedVerification = null;

  const isExpired = aiAccess?.reason === 'expired';
  const isQuotaReached = aiAccess?.reason === 'quota_reached';
  const isAddMode = Boolean(aiAccess?.allowed);
  const isFreeExhausted = !isAddMode && !isQuotaReached && !isExpired && Number(aiAccess?.freeLiteRemaining ?? 1) <= 0;
  const reqStatus = String(aiPaymentRequest?.status || '').toUpperCase();
  const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];
  const hasOwnedPlan = !aiAccess?.isAdmin && (activeBuckets.length > 0 || (isAddMode && Number(aiAccess?.monthlyLimit || 0) > 0));

  const headerTitle = isAddMode
    ? 'Your Plan & Gemini Shop'
    : isQuotaReached
      ? 'Request Limit Reached'
      : isExpired
        ? 'Your Gemini Pack Expired'
        : isFreeExhausted
          ? '100 Free Requests Used'
          : 'Gemini Study Shop';

  const headerDesc = isAddMode
    ? 'See your active plan and requests left below, add another model pack, upgrade to the HK$50 Bundle, or top up Flash 3.8 / Hydrogen (+100 for HK$5).'
    : isQuotaReached
      ? `You used all ${aiAccess.monthlyLimit} active requests. Add another model pack, grab the All-in-One Bundle, or top up Flash/Hydrogen (+100 for HK$5) below.`
      : isExpired
        ? 'Your 30-day access has ended. Pick any model pack or the HK$50 All-in-One Bundle via AlipayHK below. Your planner, Canvas sync, notes, and schedule remain free.'
        : isFreeExhausted
          ? `You finished all ${aiAccess?.freeLiteLimit || 100} free Gemini 3.5 Lite requests. Upgrade to Flash 3.8, Hydrogen 4, or Neon 4 below to unlock stronger reasoning, Circle to Search, and PDF/file uploads.`
          : 'A normal Gemini 4 Neon subscription costs HK$158/month. Upgrade from basic Gemini 3.5 Lite to student 30-day passes from HK$8 via AlipayHK — upload your receipt for instant verification.';

  const pendingReqLabelMap = {
    BUNDLE_ALL: 'All-in-One Bundle (HK$50 · 80N + 100H + 100F)',
    NEON: 'Neon 4 (HK$20 · 50 req / 30d)',
    HYDROGEN: 'Hydrogen 4 (HK$15 · 100 req / 30d)',
    FLASH_38: 'Flash 3.8 (HK$8 · 100 req / 30d)',
    TOPUP_100: '+100 Requests Top-Up (HK$5 · Flash / Hydrogen)'
  };
  const pendingReqLabel = pendingReqLabelMap[pendingPlan] || 'All-in-One Bundle (HK$50)';

  const activePlanExp = formatShortExpiryDate(aiAccess?.expiresAtMillis);
  const activePacksBanner = hasOwnedPlan
    ? el(
        'div',
        { className: 'ai-active-plan-summary' },
        el(
          'div',
          { className: 'ai-active-plan-summary-top' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'ai-active-plan-eyebrow' }, 'YOUR ACTIVE PLAN'),
            el('strong', { className: 'ai-active-plan-name' }, aiAccess?.planLabel || 'Active Gemini Pack')
          ),
          el(
            'span',
            { className: `badge ${Number(aiAccess?.remaining || 0) > 0 ? 'badge-primary' : 'badge-error'}` },
            `${Number(aiAccess?.remaining || 0)} / ${Number(aiAccess?.monthlyLimit || 0)} requests left`
          )
        ),
        activeBuckets.length > 0
          ? el(
              'div',
              { className: 'row-wrap', style: { gap: '6px' } },
              ...activeBuckets.map((b) =>
                el(
                  'span',
                  { className: `badge ${b.remaining > 0 ? 'badge-tertiary' : 'badge-error'}` },
                  `${b.shortLabel}: ${b.remaining}/${b.limit} left${b.expiresAtMillis ? ` · Exp ${formatShortExpiryDate(b.expiresAtMillis)}` : ''}`
                )
              )
            )
          : activePlanExp
            ? el('span', { className: 'muted', style: { fontSize: '12.5px' } }, `Valid until ${activePlanExp}`)
            : null
      )
    : null;

  const statusBanner =
    reqStatus === 'PENDING'
      ? el(
          'div',
          { className: 'info-callout', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '4px' } },
          el('strong', {}, `Request pending for ${pendingReqLabel}`),
          el(
            'span',
            { className: 'muted' },
            'Your AlipayHK request was sent. Your model packs update automatically the moment the admin approves it.'
          ),
          aiPaymentRequest?.alipayNote || aiPaymentRequest?.alipayPhone
            ? el(
                'span',
                { className: 'muted', style: { fontSize: '12px' } },
                [
                  aiPaymentRequest?.alipayNote ? `AlipayHK Name: ${aiPaymentRequest.alipayNote}` : '',
                  aiPaymentRequest?.alipayPhone ? `Phone: ${aiPaymentRequest.alipayPhone}` : ''
                ]
                  .filter(Boolean)
                  .join(' · ')
              )
            : null
        )
      : reqStatus === 'REJECTED'
        ? el(
            'div',
            { className: 'info-callout error' },
            el('strong', {}, 'Previous payment request was not approved'),
            el(
              'span',
              {},
              aiPaymentRequest.adminNote || 'Please double-check your AlipayHK transfer and resubmit with your sender name and phone number.'
            )
          )
        : null;

  let activeShopTab = 'shop';
  let qrZoomModal = null;

  const shopTabButtons = new Map();
  const shopTabPanels = new Map();
  const setActiveShopTab = (tabId) => {
    activeShopTab = tabId;
    for (const [id, btn] of shopTabButtons.entries()) {
      const isSelected = id === tabId;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    }
    for (const [id, panel] of shopTabPanels.entries()) {
      panel.hidden = id !== tabId;
    }
  };

  const priceCompareBanner = el(
    'div',
    { className: 'ai-shop-compare-hero' },
    el('span', { className: 'ai-shop-compare-eyebrow' }, 'WHY PAY HK$158 / MONTH?'),
    el('strong', { className: 'ai-shop-compare-title' }, 'A normal Gemini 4 Neon subscription is HK$158/month'),
    el(
      'p',
      { className: 'ai-shop-compare-desc' },
      'Get flagship Neon 4 here for HK$20 (save 87%) — or unlock Neon 4 + Hydrogen 4 + Flash 3.8 together for HK$50 (save HK$108+).'
    ),
    el(
      'div',
      { className: 'ai-shop-compare-grid' },
      el(
        'div',
        { className: 'ai-shop-compare-pill is-normal' },
        el('span', { className: 'ai-shop-compare-label' }, 'Normal Neon'),
        el('span', { className: 'ai-shop-compare-strike' }, 'HK$158/mo')
      ),
      el(
        'div',
        { className: 'ai-shop-compare-pill is-highlight' },
        el('span', { className: 'ai-shop-compare-label' }, 'Here · Neon 4'),
        el('span', { className: 'ai-shop-compare-deal' }, 'HK$20 · -87%')
      ),
      el(
        'div',
        { className: 'ai-shop-compare-pill is-bundle' },
        el('span', { className: 'ai-shop-compare-label' }, 'All 3 Models'),
        el('span', { className: 'ai-shop-compare-deal' }, 'HK$50 · -68%')
      )
    )
  );

  const selfFundedBanner = el(
    'div',
    { className: 'ai-self-funded-card' },
    el(
      'div',
      { className: 'ai-self-funded-head' },
      icon('heart', 16),
      el('span', { className: 'ai-self-funded-eyebrow' }, 'SELF-FUNDED STUDENT PROJECT')
    ),
    el('strong', { className: 'ai-self-funded-title' }, 'This project is self-funded — why Gemini cannot be free'),
    el(
      'p',
      { className: 'ai-self-funded-body' },
      'I built DueToday on my own as a student with zero sponsors, zero ads, and no big company funding it. Unlike your Canvas planner, schedule, and notes (which stay 100% free), every Gemini reply, photo scan, PDF read, and Circle to Search call runs on a paid Gemini API key that charges me per request out of my own pocket.'
    ),
    el(
      'p',
      { className: 'ai-self-funded-body' },
      'I honestly wish I could make Gemini free and unlimited for everyone, because I know how expensive study tools get — but because the API key bills every single message, it has to be paid and literally cannot be free without shutting the server down. Even HK$8–HK$20 barely covers the API costs and keeps the lights on. Thank you so much for supporting a solo student project.'
    )
  );

  const vsFreeBanner = el(
    'div',
    { className: 'ai-vs-free-card' },
    el(
      'div',
      { className: 'ai-vs-free-header' },
      el('span', { className: 'ai-vs-free-eyebrow' }, 'FREE 3.5 LITE VS PAID GEMINI'),
      el('strong', { className: 'ai-vs-free-title' }, 'Why students upgrade past free Gemini 3.5 Lite')
    ),
    el(
      'div',
      { className: 'ai-vs-free-grid' },
      el(
        'div',
        { className: 'ai-vs-free-col is-free' },
        el('strong', { className: 'ai-vs-free-col-title' }, 'Free · Gemini 3.5 Lite'),
        el(
          'ul',
          { className: 'ai-vs-free-list is-cons' },
          el('li', {}, 'Basic lightweight model — struggles with hard algebra, calculus, proofs & multi-step STEM'),
          el('li', {}, 'Cannot use Circle to Search or Live Screen solving'),
          el('li', {}, 'No PDF, slide, doc, MHTML, code, or audio uploads (photos only)'),
          el('li', {}, 'Minimal thinking depth & hard-capped at 100 total requests')
        )
      ),
      el(
        'div',
        { className: 'ai-vs-free-col is-paid' },
        el('strong', { className: 'ai-vs-free-col-title' }, 'Paid · 3.8 Flash · 4 Hydrogen · 4 Neon'),
        el(
          'ul',
          { className: 'ai-vs-free-list is-pros' },
          el('li', {}, 'Next-gen deep reasoning — 4 Neon & 4 Hydrogen crush AP/IB/DSE exams, calculus, proofs & coding'),
          el('li', {}, 'Full Circle to Search & Live Screen — circle any question on screen for instant steps'),
          el('li', {}, 'Upload full PDFs, worksheets, notes, code, MHTML pages & audio — not just photos'),
          el('li', {}, 'Smart Auto Routing picks the strongest model per question automatically')
        )
      )
    )
  );

  const planIconSvg = (name, size = 16) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const pathsByIcon = {
      checkCircle: ['M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z'],
      sparkle: ['M12 2l2.12 6.88L21 11l-6.88 2.12L12 20l-2.12-6.88L3 11l6.88-2.12L12 2zm7 14l.94 3.06L23 20l-3.06.94L19 24l-.94-3.06L15 20l3.06-.94L19 16z'],
      psychology: ['M13 8.57c-.79 0-1.43.64-1.43 1.43s.64 1.43 1.43 1.43 1.43-.64 1.43-1.43-.64-1.43-1.43-1.43z', 'M13 3C9.25 3 6.2 5.94 6.02 9.64L4.1 12.2c-.25.33-.01.8.4.8H6v3c0 1.1.9 2 2 2h1v3h7v-4.68c2.36-1.12 4-3.53 4-6.32 0-3.87-3.13-7-7-7zm1 13.73V19h-3v-3H8v-4H6.74l1.28-1.71C8.01 9.86 8 9.44 8 9c0-2.76 2.24-5 5-5s5 2.24 5 5c0 2.09-1.29 3.95-3.22 4.67L14 14.96v1.77z'],
      functions: ['M18 4H6v2l6.5 6L6 18v2h12v-3h-7l5-5-5-5h7z'],
      bolt: ['M11 21h-1l1-7H7.5c-.88 0-.33-.75-.31-.78C8.48 10.94 10.42 7.54 13.01 3h1l-1 7h3.51c.4 0 .62.19.4.66C12.97 17.55 11 21 11 21z'],
      plus: ['M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z']
    };
    const paths = pathsByIcon[name] || pathsByIcon.sparkle;
    for (const d of paths) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  };

  const plans = [
    {
      id: 'BUNDLE_ALL',
      icon: 'sparkle',
      name: 'All-in-One Bundle',
      shortName: 'Bundle (All 3)',
      quotaTag: '280 req · 3 models',
      price: 'HK$50',
      originalPrice: 'HK$158/mo',
      period: '/ 30 days',
      badge: 'Best Value',
      savingsTag: 'Save HK$108+ (68%)',
      tagline: 'Leave limited 3.5 Lite behind — unlock all 3 next-gen models, Circle to Search & PDF uploads for a fraction of HK$158/mo.',
      featured: true,
      features: [
        '80 Neon 4 + 100 Hydrogen 4 + 100 Flash 3.8 (280 total)',
        '3 separate request counters + full 3-tier Auto Smart Routing',
        'Unlocks Circle to Search + PDF, doc, code & audio uploads'
      ]
    },
    {
      id: 'NEON',
      icon: 'psychology',
      name: 'Neon 4',
      shortName: 'Neon 4',
      quotaTag: '50 req · Flagship',
      price: 'HK$20',
      originalPrice: 'HK$158/mo',
      period: '/ 30 days',
      badge: 'Flagship',
      savingsTag: 'Save 87%',
      tagline: 'Normally HK$158/mo — where 3.5 Lite gives up on hard proofs, calculus & coding, flagship Neon 4 solves them cleanly.',
      featured: false,
      features: [
        '50 Gemini 4 Neon requests (Medium thinking · HK$0.40/req)',
        'Built for AP/IB/DSE exams, tough proofs, calculus & debugging',
        'Includes Circle to Search + PDF/file uploads (not in 3.5 Lite)'
      ]
    },
    {
      id: 'HYDROGEN',
      icon: 'functions',
      name: 'Hydrogen 4',
      shortName: 'Hydrogen 4',
      quotaTag: '100 req · STEM',
      price: 'HK$15',
      originalPrice: '',
      period: '/ 30 days',
      badge: 'Most Popular',
      savingsTag: 'HK$0.15 / req',
      tagline: 'Massive step up from 3.5 Lite — razor-sharp on math homework, science diagrams, essays & Circle to Search.',
      featured: false,
      features: [
        '100 Gemini 4 Hydrogen requests for 30 days',
        'Far more accurate than 3.5 Lite on algebra, geometry, STEM & essays',
        'Unlocks Circle to Search, PDF/file uploads + HK$5 top-up eligible'
      ]
    },
    {
      id: 'FLASH_38',
      icon: 'bolt',
      name: 'Flash 3.8',
      shortName: 'Flash 3.8',
      quotaTag: '100 req · Everyday',
      price: 'HK$8',
      originalPrice: '',
      period: '/ 30 days',
      badge: 'Starter',
      savingsTag: 'HK$0.08 / req',
      tagline: 'Smarter, sharper everyday upgrade over 3.5 Lite — unlocks Circle to Search and full PDF/file uploads for HK$8.',
      featured: false,
      features: [
        '100 Gemini 3.8 Flash requests for 30 days',
        'Noticeably smarter than 3.5 Lite on homework steps & summaries',
        'Unlocks Circle to Search, PDF/file uploads + HK$5 top-ups'
      ]
    }
  ];
  const topUpPlan = canTopUp
    ? {
        id: 'TOPUP_100',
        icon: 'plus',
        name: '+100 Requests Top-Up',
        shortName: '+100 Top-Up',
        quotaTag: '+100 req · Flash / Hydrogen',
        price: 'HK$5',
        originalPrice: '',
        period: '· 30 days',
        badge: 'Flash / Hydrogen',
        savingsTag: 'HK$0.05 / req',
        tagline: 'Running low? Instantly add +100 extra requests to your active Flash 3.8 or Hydrogen 4 pack.',
        featured: false,
        features: [
          'Adds +100 extra requests to active Flash 3.8 or Hydrogen 4',
          'Just HK$0.05 per request (does not add to Neon 4)',
          'Resets in 30 days right after AlipayHK approval'
        ]
      }
    : null;
  const allPlans = topUpPlan ? [...plans, topUpPlan] : plans;

  const isBundleOwned =
    !aiAccess?.isAdmin &&
    Boolean(aiAccess?.neonQuota?.isOwned && aiAccess?.hydrogenQuota?.isOwned && aiAccess?.flashQuota?.isOwned);
  const ownedStatusForPlan = (planId) => {
    if (aiAccess?.isAdmin) return null;
    if (planId === 'BUNDLE_ALL' && isBundleOwned) {
      const exp = formatShortExpiryDate(aiAccess?.expiresAtMillis);
      const totalRem = Number(aiAccess?.remaining || 0);
      const totalLim = Number(aiAccess?.monthlyLimit || 0);
      return {
        label: `Active · ${totalRem}/${totalLim} left${exp ? ` · Exp ${exp}` : ''}`,
        depleted: totalRem <= 0
      };
    }
    if (planId === 'NEON' && aiAccess?.neonQuota?.isOwned) {
      const q = aiAccess.neonQuota;
      const exp = formatShortExpiryDate(q.expiresAtMillis);
      return {
        label: `Active · ${q.remaining}/${q.limit} left${exp ? ` · Exp ${exp}` : ''}`,
        depleted: q.remaining <= 0
      };
    }
    if (planId === 'HYDROGEN' && aiAccess?.hydrogenQuota?.isOwned) {
      const q = aiAccess.hydrogenQuota;
      const exp = formatShortExpiryDate(q.expiresAtMillis);
      return {
        label: `Active · ${q.remaining}/${q.limit} left${exp ? ` · Exp ${exp}` : ''}`,
        depleted: q.remaining <= 0
      };
    }
    if (planId === 'FLASH_38' && aiAccess?.flashQuota?.isOwned) {
      const q = aiAccess.flashQuota;
      const exp = formatShortExpiryDate(q.expiresAtMillis);
      return {
        label: `Active · ${q.remaining}/${q.limit} left${exp ? ` · Exp ${exp}` : ''}`,
        depleted: q.remaining <= 0
      };
    }
    return null;
  };

  const planCards = new Map();
  const selectedPackDetailHost = el('div', { className: 'ai-selected-pack-detail' });
  let hasEditedName = false;
  let hasEditedPhone = false;

  const noteInput = el('input', {
    type: 'text',
    className: 'input',
    maxlength: '160',
    required: true,
    value: aiPaymentRequest?.alipayNote || '',
    placeholder: 'e.g. Chan Tai Man',
    'aria-label': 'Your AlipayHK name (required)',
    onInput: () => {
      hasEditedName = true;
      syncSelectionUi();
    }
  });

  const nameHintEl = el(
    'span',
    { className: 'muted', style: { fontSize: '11.5px' } },
    'Matches your AlipayHK transfer.'
  );

  const phoneInput = el('input', {
    type: 'tel',
    className: 'input',
    maxlength: '40',
    required: true,
    autocomplete: 'tel',
    value: aiPaymentRequest?.alipayPhone || '',
    placeholder: 'e.g. 9123 4567',
    'aria-label': 'AlipayHK phone number you paid from (required)',
    onInput: () => {
      hasEditedPhone = true;
      syncSelectionUi();
    }
  });

  const phoneHintEl = el(
    'span',
    { className: 'muted', style: { fontSize: '11.5px' } },
    'Phone linked to your AlipayHK.'
  );

  const receiptFileInput = el('input', {
    type: 'file',
    accept: 'image/*',
    hidden: true,
    'aria-label': 'Upload AlipayHK payment receipt screenshot',
    onChange: async (e) => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = '';
      if (!file) return;
      try {
        preparedReceipt = await prepareAlipayReceiptFile(file);
        receiptFileName = file.name || 'AlipayHK receipt';
        receiptScanError = '';
        lastFailedVerification = null;
        renderReceiptUploadBox();
        syncSelectionUi();
      } catch (err) {
        onToast?.(err?.message || 'Could not read that screenshot. Please pick a PNG or JPEG image.');
      }
    }
  });

  const receiptUploadBox = el('div', { className: 'ai-receipt-upload-card' });
  const receiptErrorHost = el('div', { style: { width: '100%' } });

  const submitManualFallback = async () => {
    if (busy || scanning || !onSubmitPaymentRequest) return;
    const cleanNameNote = noteInput.value.trim();
    const cleanPhone = phoneInput.value.trim();
    if (!cleanNameNote) {
      hasEditedName = true;
      syncSelectionUi();
      onToast?.('Please enter your AlipayHK name first.');
      noteInput.focus();
      return;
    }
    if (countDigits(cleanPhone) < 6) {
      hasEditedPhone = true;
      syncSelectionUi();
      onToast?.('Please enter the phone number you paid from on AlipayHK.');
      phoneInput.focus();
      return;
    }
    busy = true;
    syncSelectionUi();
    renderReceiptErrorBox();
    try {
      await onSubmitPaymentRequest({
        requestedPlan: selectedPlan,
        alipayNote: cleanNameNote,
        alipayPhone: cleanPhone,
        receiptImageBase64: preparedReceipt?.previewBase64DataUrl || preparedReceipt?.previewDataUrl || '',
        receiptHash: preparedReceipt?.receiptHash || '',
        aiVerified: false,
        aiSummary: lastFailedVerification?.summary || receiptScanError || '',
        aiExtractedAmountHkd: Number(lastFailedVerification?.extractedAmountHkd || 0)
      });
    } catch (err) {
      onToast?.(err?.message || 'Could not send manual payment request. Please try again.');
    } finally {
      busy = false;
      syncSelectionUi();
      renderReceiptErrorBox();
    }
  };

  const renderReceiptErrorBox = () => {
    receiptErrorHost.replaceChildren();
    if (!receiptScanError) return;
    const errorButtons = [
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          disabled: busy || scanning,
          onClick: () => receiptFileInput.click()
        },
        'Pick Another Screenshot'
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          disabled: busy || scanning,
          onClick: submitManualFallback
        },
        'Submit for Manual Admin Review Instead'
      )
    ];
    if (isAppCheckRecoveryErrorText(receiptScanError)) {
      errorButtons.push(buildResetVerificationReloadButton(busy || scanning));
    }
    receiptErrorHost.appendChild(
      el(
        'div',
        { className: 'ai-receipt-scan-error' },
        el('strong', {}, 'Auto-verification could not confirm this receipt'),
        el('span', {}, receiptScanError),
        el('div', { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } }, ...errorButtons)
      )
    );
  };

  const renderReceiptUploadBox = () => {
    receiptUploadBox.replaceChildren();
    if (preparedReceipt) {
      receiptUploadBox.appendChild(
        el(
          'div',
          { className: 'ai-receipt-preview-row' },
          el('img', {
            src: preparedReceipt.previewBase64DataUrl || preparedReceipt.previewDataUrl || '',
            alt: 'Uploaded AlipayHK receipt preview',
            className: 'ai-receipt-thumb'
          }),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '4px', flex: '1', minWidth: '0' } },
            el('strong', { style: { fontSize: '13.5px', wordBreak: 'break-word' } }, receiptFileName || 'AlipayHK receipt attached'),
            el(
              'span',
              { className: 'muted', style: { fontSize: '12px' } },
              'Gemini will verify your full AlipayHK receipt & HKD amount to unlock your plan immediately.'
            ),
            el(
              'div',
              { className: 'row-wrap', style: { gap: '6px', marginTop: '2px' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  disabled: busy || scanning,
                  onClick: () => receiptFileInput.click()
                },
                'Change'
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm',
                  disabled: busy || scanning,
                  onClick: () => {
                    preparedReceipt = null;
                    receiptFileName = '';
                    receiptScanError = '';
                    lastFailedVerification = null;
                    renderReceiptUploadBox();
                    renderReceiptErrorBox();
                    syncSelectionUi();
                  }
                },
                'Remove'
              )
            )
          )
        )
      );
    } else {
      receiptUploadBox.appendChild(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '6px', width: '100%' } },
          el(
            'div',
            { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px' } },
              el('strong', { style: { fontSize: '13px' } }, 'AlipayHK Receipt (Instant Unlock)'),
              el(
                'span',
                { className: 'muted', style: { fontSize: '11.5px' } },
                'Upload the full AlipayHK receipt showing the completed payment & exact amount.'
              )
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-sm',
                disabled: busy || scanning,
                onClick: () => receiptFileInput.click()
              },
              icon('image', 15),
              'Choose Screenshot'
            )
          )
        )
      );
    }
  };

  const checkoutPlanTitleEl = el('strong', { style: { fontSize: '14px' } });
  const checkoutPricePillEl = el('span', { className: 'ai-checkout-price-pill' });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-primary ai-paywall-submit'
  });

  const manualLinkBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { alignSelf: 'center' },
      onClick: submitManualFallback
    },
    'No screenshot? Send manual approval request'
  );

  const planMeta = {
    BUNDLE_ALL: { priceLabel: 'HK$50', planLabel: 'All-in-One Bundle (80N + 100H + 100F)' },
    NEON: { priceLabel: 'HK$20', planLabel: 'Neon 4 (50 req · 30d)' },
    HYDROGEN: { priceLabel: 'HK$15', planLabel: 'Hydrogen 4 (100 req · 30d)' },
    FLASH_38: { priceLabel: 'HK$8', planLabel: 'Flash 3.8 (100 req · 30d)' },
    TOPUP_100: { priceLabel: 'HK$5', planLabel: '+100 Requests Top-Up (Flash / Hydrogen)' }
  };

  const countDigits = (s) => String(s || '').replace(/\D/g, '').length;

  const renderSelectedPackDetail = () => {
    const planObj = allPlans.find((item) => item.id === selectedPlan) || allPlans[0];
    const ownedInfo = ownedStatusForPlan(planObj.id);
    selectedPackDetailHost.replaceChildren(
      el(
        'div',
        { className: 'ai-selected-pack-head' },
        el('strong', { className: 'ai-selected-pack-title' }, `Included in ${planObj.name}`),
        ownedInfo
          ? el(
              'span',
              { className: `badge ${ownedInfo.depleted ? 'badge-error' : 'badge-tertiary'}` },
              ownedInfo.label
            )
          : null
      ),
      planObj.tagline ? el('p', { className: 'ai-plan-tagline' }, planObj.tagline) : null,
      el(
        'ul',
        { className: 'ai-plan-features' },
        ...planObj.features.map((feat) => el('li', {}, feat))
      )
    );
  };

  const planIconHosts = new Map();

  const syncSelectionUi = () => {
    for (const [planId, cardEl] of planCards.entries()) {
      const isSelected = planId === selectedPlan;
      cardEl.classList.toggle('is-selected', isSelected);
      cardEl.setAttribute('aria-pressed', String(isSelected));
      const iconEntry = planIconHosts.get(planId);
      if (iconEntry) {
        iconEntry.host.replaceChildren(planIconSvg(isSelected ? 'checkCircle' : iconEntry.iconName, iconEntry.size));
      }
    }
    renderSelectedPackDetail();
    const hasName = noteInput.value.trim().length > 0;
    const hasPhone = countDigits(phoneInput.value) >= 6;
    const showNameError = hasEditedName && !hasName;
    const showPhoneError = hasEditedPhone && !hasPhone;

    nameHintEl.textContent = showNameError
      ? 'Enter your AlipayHK name.'
      : 'Matches your AlipayHK transfer.';
    nameHintEl.style.color = showNameError ? 'var(--danger, #e5534b)' : '';
    noteInput.setAttribute('aria-invalid', String(showNameError));

    phoneHintEl.textContent = showPhoneError
      ? 'Enter at least 6 digits.'
      : 'Phone linked to your AlipayHK.';
    phoneHintEl.style.color = showPhoneError ? 'var(--danger, #e5534b)' : '';
    phoneInput.setAttribute('aria-invalid', String(showPhoneError));

    const { priceLabel, planLabel } = planMeta[selectedPlan] || planMeta.BUNDLE_ALL;
    checkoutPlanTitleEl.textContent = planLabel;
    checkoutPricePillEl.textContent = `Pay ${priceLabel}`;

    const isWorking = busy || scanning;
    submitBtn.disabled = isWorking || (preparedReceipt ? !hasName || !hasPhone : false);
    submitBtn.replaceChildren(
      icon(preparedReceipt ? 'sparkle' : 'image', 16),
      scanning
        ? 'Scanning Receipt with Gemini…'
        : busy
          ? 'Unlocking Your Plan…'
          : preparedReceipt
            ? `Verify Receipt & Unlock Instantly (${priceLabel})`
            : `Upload AlipayHK Receipt (${priceLabel})`
    );
    manualLinkBtn.style.display = preparedReceipt || isWorking ? 'none' : 'inline-flex';
  };

  const buildPlanTile = (p, isStrip = false) => {
    const ownedInfo = ownedStatusForPlan(p.id);
    const isSelected = p.id === selectedPlan;
    const iconSize = isStrip ? 18 : 16;
    const iconHost = el(
      'span',
      { className: 'ai-plan-tile-icon', 'aria-hidden': 'true' },
      planIconSvg(isSelected ? 'checkCircle' : p.icon, iconSize)
    );
    planIconHosts.set(p.id, { host: iconHost, iconName: p.icon, size: iconSize });

    const onSelectCard = () => {
      selectedPlan = p.id;
      receiptScanError = '';
      lastFailedVerification = null;
      renderReceiptErrorBox();
      syncSelectionUi();
    };

    if (isStrip) {
      const stripCard = el(
        'button',
        {
          type: 'button',
          className: `ai-plan-card is-topup-strip${ownedInfo ? ' is-owned' : ''}${isSelected ? ' is-selected' : ''}`,
          'aria-pressed': String(isSelected),
          onClick: onSelectCard
        },
        iconHost,
        el(
          'div',
          { className: 'ai-plan-topup-copy' },
          el('strong', { className: 'ai-plan-tile-name' }, p.name),
          el('span', { className: 'ai-plan-quota-tag' }, `${p.quotaTag}${p.savingsTag ? ` · ${p.savingsTag}` : ''}`)
        ),
        el('span', { className: 'ai-plan-topup-price' }, p.price)
      );
      planCards.set(p.id, stripCard);
      return stripCard;
    }

    const badgeClass = ownedInfo
      ? ownedInfo.depleted
        ? 'badge badge-error ai-plan-tile-badge'
        : 'badge badge-tertiary ai-plan-tile-badge'
      : p.featured
        ? 'badge ai-plan-tile-badge is-featured-pill'
        : p.id === 'NEON'
          ? 'badge badge-primary ai-plan-tile-badge'
          : 'badge badge-neutral ai-plan-tile-badge';

    const card = el(
      'button',
      {
        type: 'button',
        className: `ai-plan-card${p.featured ? ' is-featured' : ''}${ownedInfo ? ' is-owned' : ''}${isSelected ? ' is-selected' : ''}`,
        'aria-pressed': String(isSelected),
        onClick: onSelectCard
      },
      el(
        'div',
        { className: 'ai-plan-tile-top' },
        iconHost,
        el('span', { className: badgeClass }, ownedInfo ? (ownedInfo.depleted ? '0 Left' : 'Owned') : p.badge)
      ),
      el(
        'div',
        { className: 'ai-plan-tile-heading' },
        el('strong', { className: 'ai-plan-tile-name' }, p.shortName),
        el('span', { className: 'ai-plan-quota-tag' }, p.quotaTag)
      ),
      el(
        'div',
        { className: 'ai-plan-tile-footer' },
        el(
          'div',
          { className: 'ai-plan-price-row' },
          el('span', { className: 'ai-plan-price' }, p.price),
          p.originalPrice ? el('span', { className: 'ai-plan-strike' }, p.originalPrice) : null
        ),
        p.savingsTag ? el('span', { className: 'ai-plan-savings-tag' }, p.savingsTag) : null,
        ownedInfo
          ? el(
              'div',
              { className: `ai-plan-owned-strip${ownedInfo.depleted ? ' is-depleted' : ''}` },
              icon('check', 12),
              el('span', {}, ownedInfo.label)
            )
          : null
      )
    );
    planCards.set(p.id, card);
    return card;
  };

  const planGrid = el(
    'div',
    { className: 'ai-plan-grid' },
    ...plans.map((p) => buildPlanTile(p, false))
  );
  const topUpStripEl = topUpPlan ? buildPlanTile(topUpPlan, true) : null;

  const form = el(
    'form',
    {
      className: 'ai-paywall-form',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy || scanning) return;
        if (!preparedReceipt) {
          receiptFileInput.click();
          return;
        }
        const cleanNameNote = noteInput.value.trim();
        const cleanPhone = phoneInput.value.trim();
        if (!cleanNameNote) {
          hasEditedName = true;
          syncSelectionUi();
          onToast?.('Please enter your AlipayHK name first.');
          noteInput.focus();
          return;
        }
        if (countDigits(cleanPhone) < 6) {
          hasEditedPhone = true;
          syncSelectionUi();
          onToast?.('Please enter the phone number you paid from on AlipayHK.');
          phoneInput.focus();
          return;
        }

        scanning = true;
        receiptScanError = '';
        lastFailedVerification = null;
        renderReceiptErrorBox();
        syncSelectionUi();
        try {
          const verification = await verifyAlipayReceiptScreenshot(preparedReceipt, selectedPlan);
          scanning = false;
          if (!verification?.verified) {
            lastFailedVerification = verification;
            receiptScanError =
              verification?.reason ||
              'Could not verify this screenshot as a full AlipayHK receipt for the selected amount.';
            renderReceiptErrorBox();
            syncSelectionUi();
            return;
          }
          if (!onAutoUnlockWithReceipt) {
            throw new Error('Instant unlock handler is unavailable.');
          }
          busy = true;
          syncSelectionUi();
          await onAutoUnlockWithReceipt({
            requestedPlan: selectedPlan,
            alipayNote: cleanNameNote,
            alipayPhone: cleanPhone,
            verification
          });
        } catch (err) {
          receiptScanError = err?.message || 'Could not scan your receipt right now. You can retry or submit for manual review.';
          renderReceiptErrorBox();
          onToast?.(receiptScanError);
        } finally {
          scanning = false;
          busy = false;
          syncSelectionUi();
          renderReceiptUploadBox();
        }
      }
    },
    receiptFileInput,
    el(
      'div',
      { className: 'ai-paywall-fields-row' },
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'AlipayHK Name *'),
        noteInput,
        nameHintEl
      ),
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'AlipayHK Phone *'),
        phoneInput,
        phoneHintEl
      )
    ),
    receiptUploadBox,
    receiptErrorHost,
    submitBtn,
    manualLinkBtn
  );

  const openQrZoomModal = (srcUrl) => {
    if (qrZoomModal) qrZoomModal.remove();
    const priceLabel = (planMeta[selectedPlan] || planMeta.BUNDLE_ALL).priceLabel;
    qrZoomModal = el(
      'div',
      {
        className: 'ai-receipt-lightbox',
        onClick: (ev) => {
          if (ev.target === qrZoomModal) {
            qrZoomModal.remove();
            qrZoomModal = null;
          }
        }
      },
      el(
        'div',
        { className: 'ai-receipt-lightbox-inner', style: { maxWidth: '380px', alignItems: 'center' } },
        el(
          'div',
          { className: 'row-between', style: { width: '100%' } },
          el('strong', {}, `Scan with AlipayHK (${priceLabel})`),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                qrZoomModal?.remove();
                qrZoomModal = null;
              }
            },
            'Close'
          )
        ),
        el('img', {
          src: srcUrl,
          alt: 'AlipayHK payment QR code',
          className: 'ai-receipt-lightbox-img',
          style: { background: '#ffffff', padding: '10px', maxHeight: '320px', objectFit: 'contain' }
        }),
        el(
          'span',
          { className: 'muted', style: { fontSize: '12px', textAlign: 'center' } },
          'Save the full AlipayHK receipt showing the completed payment & exact amount.'
        )
      )
    );
    document.body.appendChild(qrZoomModal);
  };

  renderReceiptUploadBox();
  renderReceiptErrorBox();
  syncSelectionUi();

  const qrImgEl = el('img', {
    src: './icons/alipayhk-qr.png',
    alt: 'AlipayHK payment QR code',
    className: 'ai-qr-image',
    onerror: (e) => {
      const imgEl = e.currentTarget;
      if (!imgEl || imgEl.dataset.fallbackApplied) return;
      imgEl.dataset.fallbackApplied = '1';
      import('./alipayhk-qr-data.js?v=51')
        .then((mod) => {
          if (mod?.ALIPAY_QR_DATA_URL) imgEl.src = mod.ALIPAY_QR_DATA_URL;
        })
        .catch(() => {});
    }
  });

  const shopTabsBar = el(
    'div',
    {
      className: 'ai-shop-tabs',
      role: 'tablist',
      'aria-label': 'Gemini Study Shop views',
      dataset: { lgSliderId: 'ai-shop-tabs' }
    },
    ...[
      { id: 'shop', label: 'Choose & Pay' },
      { id: 'compare', label: 'Free vs Paid' },
      { id: 'story', label: 'Why Paid?' }
    ].map((tabItem) => {
      const btn = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          className: `ai-shop-tab-btn${tabItem.id === 'shop' ? ' is-active' : ''}`,
          'aria-selected': String(tabItem.id === 'shop'),
          onClick: () => setActiveShopTab(tabItem.id)
        },
        tabItem.label
      );
      shopTabButtons.set(tabItem.id, btn);
      return btn;
    })
  );

  const teaserStrip = el(
    'div',
    { className: 'ai-shop-teaser-row' },
    el(
      'button',
      {
        type: 'button',
        className: 'ai-shop-teaser-pill is-story',
        onClick: () => setActiveShopTab('story')
      },
      icon('heart', 14),
      el('span', {}, 'This project is self-funded · Paid API key (cannot be free)'),
      el('span', { className: 'ai-shop-teaser-action' }, 'Read why →')
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'ai-shop-teaser-pill is-compare',
        onClick: () => setActiveShopTab('compare')
      },
      el('span', {}, 'Normal HK$158/mo → from HK$8 (-87%)'),
      el('span', { className: 'ai-shop-teaser-action' }, 'Compare →')
    )
  );

  const shopPanel = el(
    'div',
    { className: 'ai-shop-tabpanel' },
    teaserStrip,
    el(
      'div',
      { className: 'ai-shop-workspace' },
      el(
        'div',
        { className: 'ai-shop-left-pane' },
        planGrid,
        topUpStripEl,
        selectedPackDetailHost
      ),
      el(
        'div',
        { className: 'ai-shop-right-pane' },
        el(
          'div',
          { className: 'ai-qr-panel' },
          el(
            'div',
            { className: 'ai-checkout-summary' },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px' } },
              el('span', { className: 'ai-checkout-eyebrow' }, 'SELECTED PACK'),
              checkoutPlanTitleEl
            ),
            checkoutPricePillEl
          ),
          el(
            'div',
            { className: 'ai-qr-compact-top' },
            el(
              'button',
              {
                type: 'button',
                className: 'ai-qr-frame-btn',
                title: 'Click to enlarge AlipayHK QR code',
                onClick: () => openQrZoomModal(qrImgEl.src)
              },
              el('div', { className: 'ai-qr-frame' }, qrImgEl),
              el('span', { className: 'ai-qr-zoom-hint' }, 'Tap QR to zoom')
            ),
            el(
              'div',
              { className: 'ai-qr-instructions' },
              el('strong', { style: { fontSize: '13.5px' } }, 'Unlock in 30 seconds'),
              el(
                'ol',
                { className: 'ai-qr-steps' },
                el('li', {}, 'Scan QR in AlipayHK & pay the exact amount.'),
                el('li', {}, 'Screenshot the full receipt showing payment + amount.'),
                el('li', {}, 'Enter Name + Phone, upload receipt & unlock!')
              )
            )
          ),
          form
        )
      )
    )
  );

  const comparePanel = el(
    'div',
    { className: 'ai-shop-tabpanel', hidden: true },
    priceCompareBanner,
    vsFreeBanner,
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary ai-paywall-submit',
        onClick: () => setActiveShopTab('shop')
      },
      'Choose a Pack & Unlock →'
    )
  );

  const storyPanel = el(
    'div',
    { className: 'ai-shop-tabpanel', hidden: true },
    selfFundedBanner,
    el(
      'div',
      { className: 'ai-api-rate-card' },
      el('span', { className: 'ai-vs-free-eyebrow' }, 'TRANSPARENT PER-REQUEST API PRICING'),
      el(
        'div',
        { className: 'ai-api-rate-grid' },
        ...[
          ['Planner & Canvas', 'HK$0 Forever Free'],
          ['Flash 3.8', 'HK$0.08 / req'],
          ['Hydrogen 4', 'HK$0.15 / req'],
          ['Neon 4', 'HK$0.40 / req'],
          ['Top-Up', 'HK$0.05 / req']
        ].map(([label, rate]) =>
          el(
            'div',
            { className: 'ai-api-rate-pill' },
            el('span', { className: 'muted', style: { fontSize: '11px' } }, label),
            el('strong', { style: { fontSize: '13px', color: 'var(--primary)' } }, rate)
          )
        )
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary ai-paywall-submit',
        onClick: () => setActiveShopTab('shop')
      },
      'Support & Choose a Pack →'
    )
  );

  shopTabPanels.set('shop', shopPanel);
  shopTabPanels.set('compare', comparePanel);
  shopTabPanels.set('story', storyPanel);

  return el(
    'div',
    { className: `ai-paywall-shell${isEntering ? ' is-entering' : ''}` },
    el(
      'div',
      { className: 'ai-paywall-card' },
      el(
        'div',
        { className: 'ai-paywall-topbar' },
        onBackToChat
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: onBackToChat
              },
              icon('back', 16),
              'Back to Chat'
            )
          : el('span'),
        el('span', { className: 'badge badge-primary' }, 'STUDENT ALIPAYHK SHOP · SAVE UP TO 87%')
      ),
      el('h2', { className: 'heading-md', style: { margin: '0', textAlign: 'center' } }, headerTitle),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13px', textAlign: 'center', maxWidth: '580px' } },
        headerDesc
      ),
      activePacksBanner,
      statusBanner,
      shopTabsBar,
      shopPanel,
      comparePanel,
      storyPanel
    )
  );
}

export function renderGeminiTab(container, {
  state,
  aiAvailable,
  aiAccess,
  aiPaymentRequest,
  adminPendingCount = 0,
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
  onCancelScreenSolve,
  onSelectScreenRegion,
  onSolveScreenRegion,
  onRefreshScreenSnapshot,
  onSwitchScreen,
  onOpenScreenPip,
  onSendScreenAnswerToChat,
  onToggleHistory,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  onAutoUnlockWithReceipt,
  onSubmitPaymentRequest,
  onOpenAdminAiModal,
  showTopUpPaywall = false,
  paywallPreselectOption = null,
  onOpenTopUp,
  onCloseTopUp,
  selectedModel = 'AUTO',
  onSelectModel,
  onOpenAutoGuide,
  selectedSourceMode = 'STANDARD',
  onSelectSourceMode,
  isEntering = false,
  onToast
}) {
  if (isEntering) {
    emptyStateAnimated = false;
    paywallAnimated = false;
    screenPanelAnimated = false;
    seenAttachmentIds.clear();
  }
  const activeSourceMode = normalizeAiSourceMode(selectedSourceMode);
  const digest = buildStudyDigest(state);
  const suggestions = buildSuggestedPrompts(state);
  const messages = state.geminiMessages || [];
  const attachments = state.geminiAttachments || [];
  const savedChats = state.geminiChats || [];
  const activeChatId = state.activeGeminiChatId || null;
  const activeChatTitle = (state.activeGeminiChatTitle || '').trim();
  const historyOpen = Boolean(state.geminiHistoryOpen);
  const isStreaming = Boolean(state.geminiStreaming);
  const screenActive = Boolean(screenAssist?.active);
  const hasPaidAccess = Boolean(aiAccess?.hasPaidOrAdminAccess ?? (aiAccess?.isAdmin || aiAccess?.allowed));
  const canChat = Boolean(aiAccess?.canChat ?? hasPaidAccess);
  const isAdmin = Boolean(aiAccess?.isAdmin);
  const showingPaywall = !canChat || Boolean(showTopUpPaywall);
  const freeLeft = Number(aiAccess?.freeLiteRemaining ?? 0);
  const freeLimit = Number(aiAccess?.freeLiteLimit ?? 100);

  const digestSummaryParts = [];
  if (digest.overdueCount > 0) digestSummaryParts.push(`${digest.overdueCount} overdue`);
  if (digest.dueTodayCount > 0) digestSummaryParts.push(`${digest.dueTodayCount} due today`);
  if (digest.classesTodayCount > 0) {
    digestSummaryParts.push(`${digest.classesTodayCount} ${digest.classesTodayCount === 1 ? 'class' : 'classes'} today`);
  }
  if (!digestSummaryParts.length && digest.courseCount > 0) {
    digestSummaryParts.push(`${digest.courseCount} ${digest.courseCount === 1 ? 'course' : 'courses'} synced`);
  }
  const headerSubtitleText = canChat
    ? digestSummaryParts.length
      ? digestSummaryParts.join(' · ')
      : isAdmin
        ? 'Admin · Unlimited'
        : hasPaidAccess
          ? 'Live workspace synced'
          : 'Gemini 3.5 Lite · Free'
    : 'AlipayHK Pass';

  const header = el(
    'div',
    { className: 'row-between ai-header-row' },
    el(
      'div',
      { className: 'row-gap ai-header-left', style: { gap: '8px', minWidth: '0' } },
      onBack
        ? el(
            'button',
            {
              type: 'button',
              className: 'icon-btn',
              'aria-label': 'Close Gemini helper',
              title: 'Back to planner',
              onClick: onBack
            },
            icon('back', 22)
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: `icon-btn ai-history-toggle-btn${historyOpen ? ' is-open' : ''}`,
          'aria-label': historyOpen ? 'Hide saved chats' : 'Show saved chats',
          'aria-expanded': String(historyOpen),
          title: historyOpen ? 'Hide saved chats' : `Saved chats (${savedChats.length})`,
          onClick: () => onToggleHistory?.(!historyOpen)
        },
        icon('menu', 21),
        !historyOpen && savedChats.length > 0
          ? el('span', { className: 'ai-history-count-dot' }, savedChats.length > 99 ? '99+' : String(savedChats.length))
          : null
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
        el(
          'h1',
          {
            className: 'heading-lg ai-header-title',
            style: { fontSize: onBack ? '19px' : '22px' },
            title: activeChatTitle || 'Study AI'
          },
          activeChatTitle || 'Study AI'
        ),
        el('span', { className: 'ai-header-subtitle' }, headerSubtitleText)
      )
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: '0' } },
      isAdmin && onOpenAdminAiModal
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              title: 'Review & approve student AlipayHK requests',
              onClick: onOpenAdminAiModal
            },
            icon('lock', 14),
            adminPendingCount > 0 ? `Admin (${adminPendingCount})` : 'Admin'
          )
        : null,
      hasPaidAccess && onToggleScreenAssist
        ? el(
            'button',
            {
              type: 'button',
              className: `btn btn-sm ${screenActive || screenAssist?.pipOpen ? 'btn-primary' : 'btn-tonal'}`,
              disabled: !aiAvailable,
              title: screenAssistSupported
                ? 'Open an always-on-top floating Gemini Live window that watches any screen or tab'
                : 'Live screen sharing requires a desktop browser or the Android app',
              onClick: onToggleScreenAssist
            },
            screenActive || screenAssist?.pipOpen ? el('span', { className: 'ai-screen-dot' }) : icon('screen', 15),
            screenActive ? 'Stop Screen' : screenAssist?.pipOpen ? 'Pick Screen' : 'Live Screen'
          )
        : null,
      canChat && messages.length
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              disabled: isStreaming,
              onClick: onClearChat
            },
            icon('plus', 15),
            'New Chat'
          )
        : null
    )
  );

  // Active-plan strip for paid users OR clean minimal free-tier strip for Gemini 3.5 Lite users
  const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];
  let legacyQuotaStrip = null;
  if (hasPaidAccess && !isAdmin && !showingPaywall) {
    const exp = formatShortExpiryDate(aiAccess.expiresAtMillis);
    const totalLeft = Number(aiAccess?.remaining || 0);
    const totalLimit = Number(aiAccess?.monthlyLimit || 0);
    legacyQuotaStrip = el(
      'div',
      { className: 'ai-active-plan-bar' },
      el(
        'div',
        { className: 'ai-active-plan-bar-info' },
        icon('check', 14),
        el('strong', {}, `Plan: ${aiAccess?.planLabel || 'Active Pack'}`),
        el(
          'span',
          { className: `badge ${totalLeft > 0 ? 'badge-primary' : 'badge-error'}` },
          `${totalLeft}/${totalLimit} requests left${exp ? ` · Exp ${exp}` : ''}`
        )
      ),
      onOpenTopUp
        ? el(
            'button',
            {
              type: 'button',
              className: 'ai-upgrade-cta-btn is-tonal ai-active-plan-manage-btn',
              disabled: isStreaming,
              onClick: onOpenTopUp
            },
            el('span', { className: 'ai-upgrade-cta-sparkle' }, icon('sparkle', 13)),
            el('span', {}, aiAccess?.canAddModels ? 'Plans & Top Up' : 'My Plan')
          )
        : null
    );
  } else if (!hasPaidAccess && canChat && !showingPaywall) {
    legacyQuotaStrip = el(
      'div',
      { className: 'ai-free-lite-bar' },
      el(
        'div',
        { className: 'ai-free-lite-bar-info' },
        icon('sparkle', 14),
        el('strong', {}, `Gemini 3.5 Lite · ${freeLeft}/${freeLimit} free`),
        el('span', { className: 'ai-free-lite-note' }, 'Photos only')
      ),
      onOpenTopUp
        ? el(
            'button',
            {
              type: 'button',
              className: 'ai-upgrade-cta-btn',
              disabled: isStreaming,
              title: 'Unlock Gemini 4 Neon, 4 Hydrogen, PDFs & Live Screen from HK$8',
              onClick: onOpenTopUp
            },
            el('span', { className: 'ai-upgrade-cta-sparkle' }, icon('sparkle', 14)),
            el('span', {}, 'Upgrade'),
            el('span', { className: 'ai-upgrade-cta-tag' }, 'HK$8+')
          )
        : null
    );
  }

  const activeModelChoice = effectiveAiModelChoice(selectedModel, aiAccess);
  const bucketByModel = new Map(activeBuckets.map((b) => [b.model, b]));
  const modelSelectorBar = hasPaidAccess
    ? el(
        'div',
        { className: 'ai-model-bar', role: 'group', 'aria-label': 'Gemini model selection' },
        el(
          'div',
          {
            className: `segmented-control ai-model-slider${isStreaming ? ' is-disabled' : ''}`,
            role: 'tablist',
            'aria-label': 'Gemini model selection',
            dataset: {
              lgSliderId: 'gemini-model-slider',
              lgDisabled: isStreaming ? '1' : '0'
            }
          },
          ...AI_MODEL_OPTIONS.map((opt) => {
            const allowed = isModelChoiceAllowed(opt.id, aiAccess);
            const isSelected = activeModelChoice === opt.id;
            const ownedBucket = !isAdmin ? bucketByModel.get(opt.id) : null;
            const isDepleted = Boolean(ownedBucket && ownedBucket.remaining <= 0);
            const exp = ownedBucket ? formatShortExpiryDate(ownedBucket.expiresAtMillis) : '';
            return el(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: `segment-btn ai-model-seg-btn${isSelected ? ' selected' : ''}${!allowed ? ' is-locked' : ''}${isDepleted ? ' is-depleted' : ''}`,
                disabled: isStreaming,
                'aria-selected': String(isSelected),
                dataset: { locked: allowed ? '0' : '1' },
                title: allowed
                  ? `${opt.fullLabel}${ownedBucket ? ` (${ownedBucket.remaining}/${ownedBucket.limit} left${exp ? `, exp ${exp}` : ''})` : ''} — ${opt.description}`
                  : `Add ${opt.fullLabel} (HK$${opt.priceHkd} / 30d)`,
                onClick: () => onSelectModel?.(opt.id)
              },
              el(
                'span',
                { className: 'ai-model-seg-inner' },
                el(
                  'span',
                  { className: 'ai-model-seg-main' },
                  !allowed ? icon('lock', 11) : opt.id === 'AUTO' && isSelected ? icon('sparkle', 11) : null,
                  el('span', {}, opt.label)
                ),
                ownedBucket
                  ? el(
                      'span',
                      { className: `ai-model-seg-quota${isDepleted ? ' is-depleted' : ''}` },
                      `${ownedBucket.remaining}/${ownedBucket.limit}`
                    )
                  : null
              )
            );
          })
        ),
        onOpenAutoGuide || (hasPaidAccess && !isAdmin && onOpenTopUp && !showTopUpPaywall)
          ? el(
              'div',
              { className: 'ai-model-bar-actions' },
              onOpenAutoGuide
                ? el(
                    'button',
                    {
                      type: 'button',
                      className: 'ai-model-pill is-how-it-works',
                      disabled: isStreaming,
                      title: 'See how Auto Smart Routing chooses between 4 Hydrogen, 4 Neon, and 3.8 Flash',
                      onClick: onOpenAutoGuide
                    },
                    icon('sparkle', 12),
                    el('span', {}, 'How it works')
                  )
                : null,
              hasPaidAccess && !isAdmin && onOpenTopUp && !showTopUpPaywall
                ? el(
                    'button',
                    {
                      type: 'button',
                      className: 'ai-model-pill is-add-action',
                      disabled: isStreaming,
                      title: 'View your active plan, add another model pack, or top up',
                      onClick: onOpenTopUp
                    },
                    icon('plus', 12),
                    el('span', {}, aiAccess?.canAddModels ? 'Add Model' : 'Top Up')
                  )
                : null
            )
          : null
      )
    : null;

  const feed = el('div', { className: 'ai-chat-feed' });

  if (showingPaywall) {
    const animatePaywall = !paywallAnimated;
    paywallAnimated = true;
    feed.appendChild(
      renderAiPaywallView({
        aiAccess,
        aiPaymentRequest,
        initialOption: paywallPreselectOption || null,
        isEntering: animatePaywall,
        onBackToChat: canChat && showTopUpPaywall ? onCloseTopUp : null,
        onAutoUnlockWithReceipt,
        onSubmitPaymentRequest,
        onToast
      })
    );
  } else {
    paywallAnimated = false;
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
    const animateEmpty = !emptyStateAnimated;
    emptyStateAnimated = true;
    feed.appendChild(
      el(
        'div',
        { className: `ai-empty-chat${animateEmpty ? ' is-entering' : ''}` },
        el('h2', { className: 'ai-empty-title' }, 'What can I help you with?'),
        el(
          'p',
          { className: 'ai-empty-subtitle' },
          'I can help with your classes, assignments, study plans, and notes.'
        ),
        suggestions.length
          ? el(
              'div',
              { className: 'ai-prompt-pills' },
              ...suggestions.slice(0, 4).map((promptText, idx) =>
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'ai-prompt-pill',
                    style: { '--stagger-i': String(idx) },
                    disabled: isStreaming || !aiAvailable,
                    onClick: () => onSendPrompt(promptText)
                  },
                  promptText
                )
              )
            )
          : null
      )
    );
  } else {
    emptyStateAnimated = false;
    for (const msg of messages) {
      feed.appendChild(renderChatMessageBubble(msg, { isStreaming, onSaveAsNote, onRetry, onToast }));
    }
  }
  }

  const handleIncomingFiles = async (rawFiles) => {
    const incoming = Array.from(rawFiles || []).filter(Boolean);
    if (!incoming.length) return;
    if (isStreaming || !aiAvailable) {
      onToast?.('Wait for Gemini to finish replying before attaching files.');
      return;
    }
    let files = incoming;
    if (!hasPaidAccess) {
      const imageOnly = incoming.filter(isImageFile);
      if (imageOnly.length < incoming.length) {
        onToast?.('Free Gemini 3.5 Lite supports photos only. Upgrade to upload PDFs, docs, and other files.');
      }
      if (!imageOnly.length) return;
      files = imageOnly;
    }
    const currentCount = (state.geminiAttachments || []).length;
    const slotsLeft = Math.max(0, MAX_CHAT_ATTACHMENTS - currentCount);
    if (slotsLeft === 0) {
      onToast?.(`You can attach up to ${MAX_CHAT_ATTACHMENTS} ${hasPaidAccess ? 'files' : 'photos'} per message.`);
      return;
    }
    if (files.length > slotsLeft) {
      onToast?.(
        `Only adding the first ${slotsLeft} ${slotsLeft === 1 ? (hasPaidAccess ? 'file' : 'photo') : (hasPaidAccess ? 'files' : 'photos')} (max ${MAX_CHAT_ATTACHMENTS} per message).`
      );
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

  // Hidden file picker (photos only on free Gemini 3.5 Lite; full files on paid packs)
  const fileInput = el('input', {
    type: 'file',
    accept: hasPaidAccess ? ACCEPTED_FILE_TYPES : 'image/*',
    multiple: true,
    style: { display: 'none' },
    onChange: async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      await handleIncomingFiles(files);
    }
  });

  if (!attachments.length) {
    seenAttachmentIds.clear();
  }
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
    el(
      'span',
      {},
      hasPaidAccess
        ? 'Drop files here to attach (images, PDFs, MHTML pages, notes, code, audio)'
        : 'Drop photos here to attach (upgrade for PDFs, docs & other files)'
    )
  );

  const composerPlaceholder =
    activeSourceMode === 'USER_ONLY'
      ? 'Ask using only your uploads & synced workspace…'
      : activeSourceMode === 'WEB_SEARCH'
        ? 'Ask Gemini to search the live web…'
        : hasPaidAccess
          ? 'Ask about assignments, grades, study plans, or drop files here…'
          : 'Ask Gemini or attach a photo…';

  const sourceBar = el(
    'div',
    { className: 'ai-source-bar', role: 'group', 'aria-label': 'Knowledge source' },
    el('span', { className: 'ai-source-label' }, 'Use:'),
    ...AI_SOURCE_OPTIONS.map((opt) => {
      const isSelected = activeSourceMode === opt.id;
      return el(
        'button',
        {
          type: 'button',
          className: `ai-source-pill${isSelected ? ' is-active' : ''}`,
          'aria-pressed': String(isSelected),
          title: opt.description,
          disabled: isStreaming,
          onClick: () => onSelectSourceMode?.(opt.id)
        },
        icon(opt.icon, 13),
        el('span', {}, opt.label)
      );
    })
  );

  const textarea = el('textarea', {
    className: 'ai-composer-input',
    rows: '2',
    placeholder: composerPlaceholder,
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
    sourceBar,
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
          'aria-label': hasPaidAccess ? 'Attach files or photos' : 'Attach photos',
          title: hasPaidAccess
            ? `Attach files or photos (up to ${MAX_CHAT_ATTACHMENTS})`
            : `Attach photos (up to ${MAX_CHAT_ATTACHMENTS} · upgrade for PDFs & other files)`,
          disabled: isStreaming || !aiAvailable || attachments.length >= MAX_CHAT_ATTACHMENTS,
          onClick: () => fileInput.click()
        },
        icon(hasPaidAccess ? 'paperclip' : 'image', 20)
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
    answerBody.addEventListener('copy', (e) => {
      const sel = window.getSelection?.();
      const raw = sel ? sel.toString() : '';
      if (!raw || !e.clipboardData) return;
      e.preventDefault();
      const clean = raw
        .replace(/^\s*✅\s*/gm, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
      e.clipboardData.setData('text/plain', clean);
    });
    fillScreenAssistAnswerBody(answerBody, screenAssist);

    const previewImg = el('img', {
      className: 'ai-screen-thumb',
      alt: 'Last scanned screen frame',
      src: screenAssist.previewDataUrl || '',
      style: { display: screenAssist.previewDataUrl ? 'block' : 'none' },
      dataset: { screenAssistThumb: '1' }
    });

    // Interactive in-tab Circle-to-Search picker (for Safari/Firefox or when PiP is closed)
    let pickerOpen = false;
    let stagedRegion = null;
    const circleImg = el('img', {
      className: 'ai-circle-img',
      alt: 'Shared screen snapshot for Circle to Search',
      src: screenAssist.fullFrameDataUrl || screenAssist.previewDataUrl || '',
      dataset: { screenCircleImg: '1' }
    });
    const circleCanvas = el('canvas', { className: 'ai-circle-canvas' });
    const circleHint = el(
      'div',
      { className: 'ai-circle-hint' },
      '✦ Circle or drag over any part of the screen, then press Ask'
    );
    const circleStage = el(
      'div',
      { className: 'ai-circle-stage' },
      circleImg,
      circleCanvas,
      circleHint
    );

    const circleRecBar = el('div', { className: 'ai-circle-rec-bar' });
    const renderCircleRecBar = (questionText = '') => {
      const rec = recommendCircleToSearchModel(activeModelChoice, aiAccess, questionText);
      circleRecBar.className = `ai-circle-rec-bar${rec.isUpgradeTip ? ' is-upgrade' : ''}`;
      circleRecBar.replaceChildren(
        icon('sparkle', 14),
        el('span', { className: 'ai-circle-rec-text' }, rec.message),
        rec.actionLabel && rec.targetChoice
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm ai-circle-rec-btn',
                onClick: () => onSelectModel?.(rec.targetChoice)
              },
              rec.actionLabel
            )
          : null
      );
    };

    const circleAskInput = el('input', {
      type: 'text',
      className: 'input',
      style: { flex: '1', minWidth: '0', padding: '8px 12px', fontSize: '13px' },
      placeholder: 'Add a question for this circled area (optional), or press Ask…',
      'aria-label': 'Optional question for circled screen area',
      onInput: (e) => renderCircleRecBar(e.target.value)
    });
    renderCircleRecBar('');
    const circleAskForm = el(
      'form',
      {
        className: 'row-gap',
        style: { display: 'none', gap: '8px', alignItems: 'center' },
        onSubmit: (e) => {
          e.preventDefault();
          if (!stagedRegion) return;
          const regionToSolve = stagedRegion;
          const question = (circleAskInput.value || '').trim();
          stagedRegion = null;
          circleAskInput.value = '';
          circleAskForm.style.display = 'none';
          circleHint.textContent = '✦ Circle or drag over any part of the screen, then press Ask';
          drawInTabTrail([]);
          pickerOpen = false;
          circlePickerWrap.style.display = 'none';
          onSolveScreenRegion?.(regionToSolve, question);
        }
      },
      circleAskInput,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          onClick: () => {
            stagedRegion = null;
            circleAskInput.value = '';
            circleAskForm.style.display = 'none';
            circleHint.textContent = '✦ Circle or drag over any part of the screen, then press Ask';
            drawInTabTrail([]);
          }
        },
        'Clear'
      ),
      el(
        'button',
        {
          type: 'submit',
          className: 'btn btn-primary btn-sm'
        },
        icon('sparkle', 14),
        'Ask'
      )
    );

    const circlePickerWrap = el(
      'div',
      { className: 'ai-circle-picker', style: { display: 'none' } },
      circleStage,
      circleAskForm,
      el(
        'div',
        { className: 'row-between', style: { gap: '8px' } },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              const fresh = onRefreshScreenSnapshot?.();
              if (fresh) circleImg.src = fresh;
              stagedRegion = null;
              circleAskForm.style.display = 'none';
              circleHint.textContent = '✦ Circle or drag over any part of the screen, then press Ask';
              drawInTabTrail([]);
            }
          },
          icon('refresh', 14),
          'Refresh Frame'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              pickerOpen = false;
              stagedRegion = null;
              circleAskForm.style.display = 'none';
              drawInTabTrail([]);
              circlePickerWrap.style.display = 'none';
            }
          },
          'Close'
        )
      )
    );

    let inTabDrawing = false;
    let inTabPts = [];
    const syncInTabCanvasSize = () => {
      const r = circleStage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      circleCanvas.width = Math.round(r.width * dpr);
      circleCanvas.height = Math.round(r.height * dpr);
      const ctx = circleCanvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const drawInTabTrail = (pts, finalBox = null) => {
      const r = circleStage.getBoundingClientRect();
      const ctx = circleCanvas.getContext('2d');
      if (!ctx || !r.width || !r.height) return;
      const rootStyle = getComputedStyle(document.documentElement);
      const isLight = document.documentElement.dataset.theme === 'light';
      const primaryColor = rootStyle.getPropertyValue('--primary').trim() || (isLight ? '#111116' : '#FFFFFF');
      const secondaryColor = rootStyle.getPropertyValue('--secondary').trim() || (isLight ? '#3A3A46' : '#D4D4DF');
      const scrimFill = isLight ? 'rgba(14, 14, 18, 0.34)' : 'rgba(3, 3, 5, 0.56)';
      ctx.clearRect(0, 0, r.width, r.height);
      if (finalBox) {
        ctx.fillStyle = scrimFill;
        ctx.fillRect(0, 0, r.width, r.height);
        ctx.clearRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h);
        const grad = ctx.createLinearGradient(
          finalBox.x,
          finalBox.y,
          finalBox.x + finalBox.w,
          finalBox.y + finalBox.h
        );
        grad.addColorStop(0, primaryColor);
        grad.addColorStop(0.5, secondaryColor);
        grad.addColorStop(1, primaryColor);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = primaryColor;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.roundRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h, 12);
        ctx.stroke();
        ctx.shadowBlur = 0;
        return;
      }
      if (pts.length < 2) return;
      const grad = ctx.createLinearGradient(0, 0, r.width, r.height);
      grad.addColorStop(0, primaryColor);
      grad.addColorStop(0.5, secondaryColor);
      grad.addColorStop(1, primaryColor);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 6;
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    };
    circleStage.addEventListener('pointerdown', (e) => {
      syncInTabCanvasSize();
      const r = circleStage.getBoundingClientRect();
      inTabDrawing = true;
      inTabPts = [{ x: e.clientX - r.left, y: e.clientY - r.top }];
      try {
        circleStage.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    });
    circleStage.addEventListener('pointermove', (e) => {
      if (!inTabDrawing) return;
      const r = circleStage.getBoundingClientRect();
      inTabPts.push({
        x: Math.max(0, Math.min(r.width, e.clientX - r.left)),
        y: Math.max(0, Math.min(r.height, e.clientY - r.top))
      });
      drawInTabTrail(inTabPts);
    });
    const finishInTabLasso = () => {
      if (!inTabDrawing) return;
      inTabDrawing = false;
      const r = circleStage.getBoundingClientRect();
      if (inTabPts.length < 3 || !r.width || !r.height) {
        drawInTabTrail([]);
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of inTabPts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const nw = circleImg.naturalWidth || r.width;
      const nh = circleImg.naturalHeight || r.height;
      const cr = r.width / r.height;
      const mr = nw / nh;
      let fw = r.width;
      let fh = r.height;
      let fx = 0;
      let fy = 0;
      if (mr > cr) {
        fh = r.width / mr;
        fy = (r.height - fh) / 2;
      } else {
        fw = r.height * mr;
        fx = (r.width - fw) / 2;
      }
      const padX = fw * 0.02;
      const padY = fh * 0.02;
      const bx1 = Math.max(fx, minX - padX);
      const by1 = Math.max(fy, minY - padY);
      const bx2 = Math.min(fx + fw, maxX + padX);
      const by2 = Math.min(fy + fh, maxY + padY);
      const wNorm = (bx2 - bx1) / fw;
      const hNorm = (by2 - by1) / fh;
      if (wNorm < 0.02 || hNorm < 0.02) {
        drawInTabTrail([]);
        return;
      }
      stagedRegion = {
        x: (bx1 - fx) / fw,
        y: (by1 - fy) / fh,
        w: wNorm,
        h: hNorm
      };
      drawInTabTrail([], { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 });
      circleHint.textContent = '✦ Area circled — type a question below (optional) & press Ask';
      circleAskForm.style.display = 'flex';
      onSelectScreenRegion?.(stagedRegion);
      requestAnimationFrame(() => circleAskInput.focus());
    };
    circleStage.addEventListener('pointerup', finishInTabLasso);
    circleStage.addEventListener('pointercancel', () => {
      inTabDrawing = false;
      drawInTabTrail([]);
    });

    const animateScreenPanel = !screenPanelAnimated;
    screenPanelAnimated = true;
    screenPanel = el(
      'div',
      { className: `ai-screen-panel${animateScreenPanel ? ' is-entering' : ''}` },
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
            el('strong', { style: { fontSize: '13.5px' } }, 'Gemini Circle to Search'),
            el(
              'span',
              {
                className: 'muted',
                style: { fontSize: '12px' },
                dataset: { screenAssistStatus: '1' }
              },
              screenAssist.status || 'Circle an area or tap Solve Screen'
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
            className: 'btn btn-tonal btn-sm',
            onClick: () => {
              pickerOpen = !pickerOpen;
              if (pickerOpen) {
                const fresh = onRefreshScreenSnapshot?.();
                if (fresh) circleImg.src = fresh;
              }
              circlePickerWrap.style.display = pickerOpen ? 'flex' : 'none';
              if (pickerOpen) requestAnimationFrame(syncInTabCanvasSize);
            }
          },
          icon('sparkle', 14),
          'Circle Area'
        ),
        el(
          'button',
          {
            type: 'button',
            className: screenAssist.analyzing ? 'btn btn-danger btn-sm' : 'btn btn-tonal btn-sm',
            dataset: { screenAssistScan: '1' },
            onClick: () => {
              if (screenAssist.analyzing) {
                onCancelScreenSolve?.();
              } else {
                onScanScreenNow?.();
              }
            }
          },
          icon(screenAssist.analyzing ? 'close' : 'sparkle', 14),
          screenAssist.analyzing ? 'Stop Solving' : 'Solve Screen'
        ),
        screenPipSupported
          ? el(
              'button',
              {
                type: 'button',
                className: `btn btn-sm ${screenAssist.pipOpen ? 'btn-outline' : 'btn-primary'}`,
                onClick: onOpenScreenPip
              },
              icon('popout', 14),
              screenAssist.pipOpen ? 'Floating on Top' : 'Float on Top'
            )
          : null,
        onSwitchScreen
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: onSwitchScreen
              },
              icon('screen', 14),
              'Switch Screen'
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
      circleRecBar,
      circlePickerWrap,
      answerBody
    );
  } else {
    screenPanelAnimated = false;
  }

  // Gemini-app-style Saved Chats sidebar (desktop) / slide-over drawer (mobile)
  const historyListNode = savedChats.length
    ? el(
        'div',
        { className: 'ai-history-list' },
        ...savedChats.map((chat) =>
          renderHistoryChatItem(chat, {
            isActive: (chat.chatId || chat.docId) === activeChatId,
            isStreaming,
            onSelectChat,
            onRenameChat,
            onDeleteChat
          })
        )
      )
    : el(
        'div',
        { className: 'ai-history-empty' },
        el('div', { className: 'ai-history-empty-icon' }, icon('history', 22)),
        el('strong', { style: { fontSize: '13.5px' } }, 'No saved chats yet'),
        el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '12.5px', lineHeight: '1.45' } },
          'Your conversations with Gemini save here automatically and sync across your devices.'
        )
      );

  const historyPanel = el(
    'aside',
    {
      className: `ai-history-panel${historyOpen ? ' is-open' : ''}`,
      'aria-label': 'Saved Gemini chats'
    },
    el(
      'div',
      { className: 'ai-history-panel-header' },
      el(
        'div',
        { className: 'row-gap', style: { gap: '7px' } },
        icon('history', 18),
        el('strong', { style: { fontSize: '15px' } }, 'Chats'),
        savedChats.length > 0
          ? el('span', { className: 'badge badge-neutral' }, String(savedChats.length))
          : null
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          'aria-label': 'Close saved chats panel',
          title: 'Collapse sidebar',
          onClick: () => onToggleHistory?.(false)
        },
        icon('close', 18)
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-tonal ai-history-new-btn',
        disabled: isStreaming,
        onClick: onClearChat
      },
      icon('plus', 17),
      'New chat'
    ),
    el('div', { className: 'ai-history-section-label' }, 'Recent'),
    historyListNode
  );

  const historyBackdrop = historyOpen
    ? el('div', {
        className: 'ai-history-backdrop',
        'aria-hidden': 'true',
        onClick: () => onToggleHistory?.(false)
      })
    : null;

  const shell = el(
    'div',
    { className: 'ai-tab-shell' },
    header,
    legacyQuotaStrip,
    !showingPaywall ? modelSelectorBar : null,
    !showingPaywall ? screenPanel : null,
    feed,
    !showingPaywall ? composer : null
  );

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

  const layout = el(
    'div',
    { className: `ai-workspace-layout${historyOpen ? ' history-open' : ''}` },
    historyBackdrop,
    historyPanel,
    shell
  );

  container.appendChild(layout);

  requestAnimationFrame(() => {
    feed.scrollTop = feed.scrollHeight;
  });
}

function renderComposerAttachment(att, onRemoveAttachment) {
  const isNew = Boolean(att.id && !seenAttachmentIds.has(att.id));
  if (att.id) seenAttachmentIds.add(att.id);
  if (att.previewUrl) {
    return el(
      'div',
      { className: `ai-attach-thumb${isNew ? ' is-new' : ''}`, title: att.name || 'Image' },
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
    { className: `ai-attach-file${isNew ? ' is-new' : ''}`, title: att.name || 'Attached file' },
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

function renderChatMessageBubble(msg, { isStreaming, onSaveAsNote, onRetry, onToast }) {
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
        el('span', { className: 'muted', style: { fontSize: '13px', marginLeft: '4px' } }, 'Thinking…')
      )
    );
  } else {
    bodyNode.appendChild(renderFormattedAiText(msg.text));
  }

  const safeWebSources = Array.isArray(msg.webSources)
    ? msg.webSources.filter((src) => src && isSafeExternalUrl(src.uri))
    : [];
  const safeSearchQueries = Array.isArray(msg.searchQueries)
    ? msg.searchQueries.map((q) => String(q || '').trim()).filter(Boolean)
    : [];
  const webSourcesNode =
    !isUser && !msg.isStreaming && (safeWebSources.length > 0 || safeSearchQueries.length > 0)
      ? el(
          'div',
          { className: 'ai-web-sources' },
          el(
            'div',
            { className: 'ai-web-sources-header' },
            icon('globe', 13),
            el('span', {}, 'Web Sources')
          ),
          safeSearchQueries.length
            ? el(
                'div',
                { className: 'ai-web-sources-queries' },
                `Searched: ${safeSearchQueries.join(' · ')}`
              )
            : null,
          safeWebSources.length
            ? el(
                'div',
                { className: 'ai-web-sources-list' },
                ...safeWebSources.map((src) =>
                  el(
                    'a',
                    {
                      className: 'ai-web-source-chip',
                      href: src.uri,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      title: src.uri
                    },
                    icon('external', 12),
                    el('span', {}, src.title || 'Web source')
                  )
                )
              )
            : null
        )
      : null;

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
          className: 'btn btn-ghost btn-sm ai-msg-action',
          onClick: async () => {
            try {
              await navigator.clipboard?.writeText(cleanPlainAiCopy(msg.text));
              onToast?.('Copied reply');
            } catch {
              onToast?.('Unable to copy');
            }
          }
        },
        'Copy'
      ),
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
    if (isAppCheckRecoveryErrorText(msg.text)) {
      actions.push(buildResetVerificationReloadButton(false));
    }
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
            el('span', {}, msg.isError ? 'Gemini Error' : 'Gemini')
          )
        : null,
      attachmentsRow,
      bodyNode,
      webSourcesNode,
      actions.length ? el('div', { className: 'ai-msg-actions' }, ...actions) : null
    )
  );
}
