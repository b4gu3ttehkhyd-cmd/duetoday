import { el, icon } from './dom.js?v=50';
import { formatFileSize } from './formatters.js?v=27';
import {
  AI_MODEL_OPTIONS,
  buildStudyDigest,
  buildSuggestedPrompts,
  cleanPlainAiCopy,
  effectiveAiModelChoice,
  isModelChoiceAllowed,
  normalizeAiModelChoice,
  prepareChatFileAttachment,
  recommendCircleToSearchModel,
  renderFormattedAiText
} from './ai.js?v=65';
import { ALIPAY_QR_DATA_URL } from './alipayhk-qr-data.js?v=51';

const MAX_CHAT_ATTACHMENTS = 5;
const ACCEPTED_FILE_TYPES =
  'image/*,.pdf,.mhtml,.mht,.txt,.md,.csv,.tsv,.json,.js,.ts,.jsx,.tsx,.py,.java,.kt,.c,.cpp,.h,.cs,.html,.css,.xml,.yaml,.yml,.sql,.tex,.rtf,.log,audio/*';

const seenMessageIds = new Set();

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

function renderAutoRoutingGuideCard(aiAccess, activeModelChoice) {
  let expanded = activeModelChoice === 'AUTO';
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

  const chevronEl = el('span', { className: 'ai-auto-guide-chevron', 'aria-hidden': 'true' }, expanded ? '▲' : '▼');
  const summaryEl = el(
    'span',
    { className: 'ai-auto-guide-summary', style: { display: expanded ? 'none' : 'block' } },
    'Math → 4 Hydrogen · Proofs & Code → 4 Neon · Quick Q&A → 3.8 Flash'
  );
  const bodyEl = el(
    'div',
    { className: 'ai-auto-guide-body', style: { display: expanded ? 'flex' : 'none' } },
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '12.5px', lineHeight: '1.45' } },
      'Auto switches models per question from your unlocked packs so you get top accuracy without wasting higher-tier requests.'
    ),
    el(
      'div',
      { className: 'ai-auto-rule-list' },
      ...rules.map((r) =>
        el(
          'div',
          { className: `ai-auto-rule-row ${r.tierClass}${r.unlocked ? '' : ' is-locked'}` },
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
      { className: 'muted', style: { fontSize: '11.5px' } },
      'Only uses packs you own — automatically falls back if a model is locked or out of requests.'
    )
  );

  const toggleBtn = el(
    'button',
    {
      type: 'button',
      className: 'ai-auto-guide-toggle',
      'aria-expanded': String(expanded),
      onClick: () => {
        expanded = !expanded;
        toggleBtn.setAttribute('aria-expanded', String(expanded));
        bodyEl.style.display = expanded ? 'flex' : 'none';
        summaryEl.style.display = expanded ? 'none' : 'block';
        chevronEl.textContent = expanded ? '▲' : '▼';
      }
    },
    el('span', { className: 'ai-auto-guide-icon' }, icon('sparkle', 16)),
    el(
      'div',
      { className: 'ai-auto-guide-heading' },
      el('strong', {}, 'How Auto Smart Routing Works'),
      summaryEl
    ),
    chevronEl
  );

  return el('div', { className: 'ai-auto-guide-card' }, toggleBtn, bodyEl);
}

function renderAiPaywallView({
  aiAccess,
  aiPaymentRequest,
  initialOption = null,
  onBackToChat = null,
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

  const isExpired = aiAccess?.reason === 'expired';
  const isQuotaReached = aiAccess?.reason === 'quota_reached';
  const isAddMode = Boolean(aiAccess?.allowed);
  const reqStatus = String(aiPaymentRequest?.status || '').toUpperCase();
  const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];

  const headerTitle = isAddMode
    ? 'Upgrade Models or Top Up'
    : isQuotaReached
      ? 'Request Limit Reached'
      : isExpired
        ? 'Your Gemini Pack Expired'
        : 'Gemini Study Shop';

  const headerDesc = isAddMode
    ? 'Buy any model pack separately (each keeps its own request counter), unlock all 3 with the HK$50 Bundle, or boost Flash 3.8 / Hydrogen (+100 for HK$5).'
    : isQuotaReached
      ? `You used all ${aiAccess.monthlyLimit} active requests. Add another model pack, grab the All-in-One Bundle, or top up Flash/Hydrogen (+100 for HK$5) below.`
      : isExpired
        ? 'Your 30-day access has ended. Pick any model pack or the HK$50 All-in-One Bundle via AlipayHK below. Your planner, Canvas sync, notes, and schedule remain free.'
        : 'A normal Gemini 4 Neon subscription costs HK$158/month. Unlock student 30-day passes from HK$8 via AlipayHK — buy models separately or grab all 3 together.';

  const pendingReqLabelMap = {
    BUNDLE_ALL: 'All-in-One Bundle (HK$50 · 80N + 100H + 100F)',
    NEON: 'Neon 4 (HK$20 · 50 req / 30d)',
    HYDROGEN: 'Hydrogen 4 (HK$15 · 100 req / 30d)',
    FLASH_38: 'Flash 3.8 (HK$8 · 100 req / 30d)',
    TOPUP_100: '+100 Requests Top-Up (HK$5 · Flash / Hydrogen)'
  };
  const pendingReqLabel = pendingReqLabelMap[pendingPlan] || 'All-in-One Bundle (HK$50)';

  const activePacksBanner =
    activeBuckets.length > 0
      ? el(
          'div',
          { className: 'info-callout', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '6px' } },
          el('strong', {}, 'Your active model packs'),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '6px' } },
            ...activeBuckets.map((b) =>
              el(
                'span',
                { className: 'badge badge-primary' },
                `${b.shortLabel} ${b.remaining}/${b.limit} left${b.expiresAtMillis ? ` · Exp ${formatShortExpiryDate(b.expiresAtMillis)}` : ''}`
              )
            )
          )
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

  const plans = [
    {
      id: 'BUNDLE_ALL',
      name: 'All-in-One Bundle',
      price: 'HK$50',
      originalPrice: 'HK$158/mo',
      period: '/ 30 days',
      badge: 'Best Value',
      savingsTag: 'Save HK$108+ (68%)',
      tagline: 'Every Gemini model unlocked with 3 separate counters — all for a fraction of a HK$158/mo subscription.',
      featured: true,
      features: [
        '80 Neon 4 + 100 Hydrogen 4 + 100 Flash 3.8 (280 total)',
        '3 separate request counters + full 3-tier Auto Smart Routing',
        'Circle to Search + Canvas & schedule tutoring for 30 days'
      ]
    },
    {
      id: 'NEON',
      name: 'Neon 4',
      price: 'HK$20',
      originalPrice: 'HK$158/mo',
      period: '/ 30 days',
      badge: 'Flagship',
      savingsTag: 'Save 87%',
      tagline: 'Normally HK$158/month — get flagship Gemini 4 Neon deep reasoning for the hardest exams and proofs.',
      featured: false,
      features: [
        '50 Gemini 4 Neon requests (Medium thinking · HK$0.40/req)',
        'Built for AP/IB/DSE exams, hard proofs, calculus & coding',
        'Stacks separately alongside Hydrogen 4 or Flash 3.8'
      ]
    },
    {
      id: 'HYDROGEN',
      name: 'Hydrogen 4',
      price: 'HK$15',
      originalPrice: '',
      period: '/ 30 days',
      badge: 'Most Popular',
      savingsTag: 'HK$0.15 / req',
      tagline: 'The everyday sweet spot for math homework, science worksheets, essays & Circle to Search.',
      featured: false,
      features: [
        '100 Gemini 4 Hydrogen requests for 30 days',
        'Sharp accuracy on algebra, geometry, diagrams, photos & essays',
        'Auto-picked for math & Circle to Search + HK$5 top-up eligible'
      ]
    },
    {
      id: 'FLASH_38',
      name: 'Flash 3.8',
      price: 'HK$8',
      originalPrice: '',
      period: '/ 30 days',
      badge: 'Starter',
      savingsTag: 'HK$0.08 / req',
      tagline: 'Fastest budget pass for quick everyday Q&A, Canvas study plans, summaries & grammar.',
      featured: false,
      features: [
        '100 Gemini 3.8 Flash requests for 30 days',
        'Instant replies for deadlines, vocab, grammar & everyday chats',
        'Stacks separately + eligible for HK$5 (+100 req) top-ups'
      ]
    }
  ];
  if (canTopUp) {
    plans.push({
      id: 'TOPUP_100',
      name: '+100 Requests Top-Up',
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
    });
  }

  const planCards = new Map();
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
    { className: 'muted', style: { fontSize: '12px' } },
    'Required so the admin can match your AlipayHK transfer.'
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
    { className: 'muted', style: { fontSize: '12px' } },
    'Phone number linked to the AlipayHK account you paid from.'
  );

  const checkoutPlanTitleEl = el('strong', { style: { fontSize: '14px' } });
  const checkoutPricePillEl = el('span', { className: 'ai-checkout-price-pill' });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-primary ai-paywall-submit'
  });

  const planMeta = {
    BUNDLE_ALL: { priceLabel: 'HK$50', planLabel: 'All-in-One Bundle (80N + 100H + 100F)' },
    NEON: { priceLabel: 'HK$20', planLabel: 'Neon 4 (50 req · 30d)' },
    HYDROGEN: { priceLabel: 'HK$15', planLabel: 'Hydrogen 4 (100 req · 30d)' },
    FLASH_38: { priceLabel: 'HK$8', planLabel: 'Flash 3.8 (100 req · 30d)' },
    TOPUP_100: { priceLabel: 'HK$5', planLabel: '+100 Requests Top-Up (Flash / Hydrogen)' }
  };

  const countDigits = (s) => String(s || '').replace(/\D/g, '').length;

  const syncSelectionUi = () => {
    for (const [planId, cardEl] of planCards.entries()) {
      cardEl.classList.toggle('is-selected', planId === selectedPlan);
      cardEl.setAttribute('aria-pressed', String(planId === selectedPlan));
    }
    const hasName = noteInput.value.trim().length > 0;
    const hasPhone = countDigits(phoneInput.value) >= 6;
    const showNameError = hasEditedName && !hasName;
    const showPhoneError = hasEditedPhone && !hasPhone;

    nameHintEl.textContent = showNameError
      ? 'Please enter your AlipayHK name before requesting access.'
      : 'Required so the admin can match your AlipayHK transfer.';
    nameHintEl.style.color = showNameError ? 'var(--danger, #e5534b)' : '';
    noteInput.setAttribute('aria-invalid', String(showNameError));

    phoneHintEl.textContent = showPhoneError
      ? 'Please enter the phone number you paid from on AlipayHK (at least 6 digits).'
      : 'Phone number linked to the AlipayHK account you paid from.';
    phoneHintEl.style.color = showPhoneError ? 'var(--danger, #e5534b)' : '';
    phoneInput.setAttribute('aria-invalid', String(showPhoneError));

    const { priceLabel, planLabel } = planMeta[selectedPlan] || planMeta.BUNDLE_ALL;
    checkoutPlanTitleEl.textContent = planLabel;
    checkoutPricePillEl.textContent = `Pay ${priceLabel}`;

    submitBtn.disabled = busy || !hasName || !hasPhone;
    submitBtn.replaceChildren(
      icon('check', 16),
      busy
        ? 'Sending Request…'
        : reqStatus === 'PENDING'
          ? `Update Request (${priceLabel})`
          : selectedPlan === 'TOPUP_100'
            ? 'I Paid HK$5 via AlipayHK — Request +100 Requests'
            : `I Paid ${priceLabel} via AlipayHK — Request Access`
    );
  };

  const planGrid = el(
    'div',
    { className: 'ai-plan-grid' },
    ...plans.map((p) => {
      const card = el(
        'button',
        {
          type: 'button',
          className: `ai-plan-card${p.featured ? ' is-featured' : ''}${p.id === selectedPlan ? ' is-selected' : ''}`,
          'aria-pressed': String(p.id === selectedPlan),
          onClick: () => {
            selectedPlan = p.id;
            syncSelectionUi();
          }
        },
        el(
          'div',
          { className: 'row-between', style: { width: '100%', gap: '8px', alignItems: 'flex-start' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { className: 'heading-sm' }, p.name),
            p.savingsTag ? el('span', { className: 'ai-plan-savings-tag' }, p.savingsTag) : null
          ),
          el('span', { className: p.id === 'BUNDLE_ALL' || p.id === 'NEON' ? 'badge badge-primary' : 'badge badge-neutral' }, p.badge)
        ),
        el(
          'div',
          { className: 'ai-plan-price-row' },
          p.originalPrice ? el('span', { className: 'ai-plan-strike' }, p.originalPrice) : null,
          el('span', { className: 'ai-plan-price' }, p.price),
          el('span', { className: 'muted', style: { fontSize: '12.5px' } }, p.period)
        ),
        p.tagline ? el('p', { className: 'ai-plan-tagline' }, p.tagline) : null,
        el(
          'ul',
          { className: 'ai-plan-features' },
          ...p.features.map((feat) => el('li', {}, feat))
        )
      );
      planCards.set(p.id, card);
      return card;
    })
  );

  const form = el(
    'form',
    {
      className: 'ai-paywall-form',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy || !onSubmitPaymentRequest) return;
        const cleanNameNote = noteInput.value.trim();
        const cleanPhone = phoneInput.value.trim();
        if (!cleanNameNote) {
          hasEditedName = true;
          syncSelectionUi();
          onToast?.('Please enter your AlipayHK name before requesting access.');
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
        try {
          await onSubmitPaymentRequest({
            requestedPlan: selectedPlan,
            alipayNote: cleanNameNote,
            alipayPhone: cleanPhone
          });
        } catch (err) {
          onToast?.(err?.message || 'Could not send payment request. Please try again.');
        } finally {
          busy = false;
          syncSelectionUi();
        }
      }
    },
    el(
      'div',
      { className: 'ai-paywall-fields-row' },
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'Your AlipayHK Name (Required)'),
        noteInput,
        nameHintEl
      ),
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'AlipayHK Phone Number (Required)'),
        phoneInput,
        phoneHintEl
      )
    ),
    submitBtn
  );

  syncSelectionUi();

  return el(
    'div',
    { className: 'ai-paywall-shell' },
    el(
      'div',
      { className: 'ai-paywall-card' },
      onBackToChat
        ? el(
            'div',
            { style: { width: '100%', display: 'flex', justifyContent: 'flex-start' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: onBackToChat
              },
              icon('back', 16),
              'Back to Chat'
            )
          )
        : null,
      el('span', { className: 'badge badge-primary' }, 'STUDENT ALIPAYHK SHOP · SAVE UP TO 87%'),
      el('h2', { className: 'heading-md', style: { margin: '0', textAlign: 'center' } }, headerTitle),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px', textAlign: 'center', maxWidth: '560px' } },
        headerDesc
      ),
      activePacksBanner,
      statusBanner,
      priceCompareBanner,
      planGrid,
      el(
        'div',
        { className: 'ai-qr-panel' },
        el(
          'div',
          { className: 'ai-qr-frame' },
          el('img', {
            src: './icons/alipayhk-qr.png',
            alt: 'AlipayHK payment QR code',
            className: 'ai-qr-image',
            onerror: (e) => {
              if (e.currentTarget.dataset.fallbackApplied) return;
              e.currentTarget.dataset.fallbackApplied = '1';
              e.currentTarget.src = ALIPAY_QR_DATA_URL;
            }
          })
        ),
        el(
          'div',
          { className: 'ai-qr-instructions' },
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
          el('strong', { style: { fontSize: '14.5px' } }, 'How to unlock in 30 seconds'),
          el(
            'ol',
            { className: 'ai-qr-steps' },
            el('li', {}, 'Open AlipayHK and scan this QR code (or screenshot it and scan from Photos).'),
            el('li', {}, 'Transfer the exact amount shown above for your selected pack.'),
            el('li', {}, 'Enter your AlipayHK Name AND Phone Number below (both required so we verify your payment), then tap Request Access.')
          ),
          form
        )
      )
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
  onSubmitPaymentRequest,
  onOpenAdminAiModal,
  showTopUpPaywall = false,
  paywallPreselectOption = null,
  onOpenTopUp,
  onCloseTopUp,
  selectedModel = 'AUTO',
  onSelectModel,
  onToast
}) {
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
  const accessAllowed = Boolean(aiAccess?.allowed);
  const isAdmin = Boolean(aiAccess?.isAdmin);
  const showingPaywall = !accessAllowed || Boolean(showTopUpPaywall);

  const digestSummaryParts = [];
  if (digest.overdueCount > 0) digestSummaryParts.push(`${digest.overdueCount} overdue`);
  if (digest.dueTodayCount > 0) digestSummaryParts.push(`${digest.dueTodayCount} due today`);
  if (digest.classesTodayCount > 0) {
    digestSummaryParts.push(`${digest.classesTodayCount} ${digest.classesTodayCount === 1 ? 'class' : 'classes'} today`);
  }
  if (!digestSummaryParts.length && digest.courseCount > 0) {
    digestSummaryParts.push(`${digest.courseCount} ${digest.courseCount === 1 ? 'course' : 'courses'} synced`);
  }
  const headerSubtitleText = accessAllowed
    ? digestSummaryParts.length
      ? digestSummaryParts.join(' · ')
      : isAdmin
        ? 'Admin · Unlimited'
        : 'Live workspace synced'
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
      accessAllowed && onToggleScreenAssist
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
      accessAllowed && messages.length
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

  // Only show a compact legacy quota strip if the user is on a single-pool legacy plan without per-model buckets
  const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];
  let legacyQuotaStrip = null;
  if (accessAllowed && !isAdmin && activeBuckets.length === 0 && !showingPaywall) {
    const exp = formatShortExpiryDate(aiAccess.expiresAtMillis);
    legacyQuotaStrip = el(
      'div',
      { className: 'ai-context-strip' },
      el(
        'span',
        { className: 'badge badge-primary' },
        `${aiAccess.remaining}/${aiAccess.monthlyLimit} left${exp ? ` · Exp ${exp}` : ''}`
      )
    );
  }

  const activeModelChoice = effectiveAiModelChoice(selectedModel, aiAccess);
  const bucketByModel = new Map(activeBuckets.map((b) => [b.model, b]));
  const modelSelectorBar = el(
    'div',
    { className: 'ai-model-bar', role: 'group', 'aria-label': 'Gemini model selection' },
    ...AI_MODEL_OPTIONS.map((opt) => {
      const allowed = isModelChoiceAllowed(opt.id, aiAccess);
      const isSelected = activeModelChoice === opt.id;
      const ownedBucket = !isAdmin ? bucketByModel.get(opt.id) : null;
      const isDepleted = Boolean(ownedBucket && ownedBucket.remaining <= 0);
      const pillLabel = ownedBucket
        ? `${opt.label} · ${ownedBucket.remaining}/${ownedBucket.limit}`
        : opt.label;
      const exp = ownedBucket ? formatShortExpiryDate(ownedBucket.expiresAtMillis) : '';
      return el(
        'button',
        {
          type: 'button',
          className: `ai-model-pill${isSelected ? ' is-selected' : ''}${!allowed ? ' is-locked' : ''}${isDepleted ? ' is-depleted' : ''}`,
          disabled: isStreaming,
          'aria-pressed': String(isSelected),
          title: allowed
            ? `${opt.fullLabel}${ownedBucket ? ` (${ownedBucket.remaining}/${ownedBucket.limit} left${exp ? `, exp ${exp}` : ''})` : ''} — ${opt.description}`
            : `Add ${opt.fullLabel} (HK$${opt.priceHkd} / 30d)`,
          onClick: () => onSelectModel?.(opt.id)
        },
        !allowed ? icon('lock', 12) : opt.id === 'AUTO' && isSelected ? icon('sparkle', 12) : null,
        el('span', {}, pillLabel)
      );
    }),
    accessAllowed && !isAdmin && aiAccess?.canAddModels && onOpenTopUp && !showTopUpPaywall
      ? el(
          'button',
          {
            type: 'button',
            className: 'ai-model-pill is-add-action',
            disabled: isStreaming,
            title: 'Add another model pack, upgrade to Bundle, or top up',
            onClick: onOpenTopUp
          },
          icon('plus', 12),
          el('span', {}, 'Add Model')
        )
      : null
  );

  const feed = el('div', { className: 'ai-chat-feed' });

  if (showingPaywall) {
    feed.appendChild(
      renderAiPaywallView({
        aiAccess,
        aiPaymentRequest,
        initialOption: paywallPreselectOption || null,
        onBackToChat: accessAllowed && showTopUpPaywall ? onCloseTopUp : null,
        onSubmitPaymentRequest,
        onToast
      })
    );
  } else {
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
    const activeModelLabel =
      activeModelChoice === 'AUTO'
        ? 'Auto Smart Routing'
        : AI_MODEL_OPTIONS.find((m) => m.id === activeModelChoice)?.label || activeModelChoice;
    const syncPills = [];
    if (digest.overdueCount > 0) syncPills.push(el('span', { className: 'ai-hero-stat is-alert' }, `${digest.overdueCount} overdue`));
    if (digest.dueTodayCount > 0) syncPills.push(el('span', { className: 'ai-hero-stat' }, `${digest.dueTodayCount} due today`));
    if (digest.classesTodayCount > 0) {
      syncPills.push(
        el(
          'span',
          { className: 'ai-hero-stat' },
          `${digest.classesTodayCount} ${digest.classesTodayCount === 1 ? 'class' : 'classes'} today`
        )
      );
    }
    if (digest.courseCount > 0) syncPills.push(el('span', { className: 'ai-hero-stat' }, `${digest.courseCount} courses synced`));

    feed.appendChild(
      el(
        'div',
        { className: 'ai-welcome-card' },
        el(
          'div',
          { className: 'ai-welcome-hero-top' },
          el('div', { className: 'ai-welcome-icon' }, icon('sparkle', 24)),
          el(
            'span',
            { className: 'ai-welcome-mode-pill' },
            icon('sparkle', 13),
            el('span', {}, activeModelLabel)
          )
        ),
        el('h2', { className: 'heading-md ai-welcome-title' }, 'Your Canvas & schedule-aware tutor'),
        el(
          'p',
          { className: 'muted ai-welcome-body' },
          'Plan study blocks around today’s classes, solve math & science worksheets step by step, or drop photos, PDFs, and notes right into the bar below.'
        ),
        syncPills.length ? el('div', { className: 'ai-hero-stats-row' }, ...syncPills) : null,
        el(
          'div',
          { className: 'ai-suggestion-grid' },
          ...suggestions.slice(0, 4).map((promptText, idx) =>
            el(
              'button',
              {
                type: 'button',
                className: `ai-suggestion-chip is-tone-${idx % 3}`,
                disabled: isStreaming || !aiAvailable,
                onClick: () => onSendPrompt(promptText)
              },
              el('span', { className: 'ai-suggestion-icon' }, icon('sparkle', 15)),
              el('span', {}, promptText)
            )
          )
        )
      )
    );

    feed.appendChild(renderAutoRoutingGuideCard(aiAccess, activeModelChoice));

    if (savedChats.length > 0) {
      const recentSlice = savedChats.slice(0, 4);
      feed.appendChild(
        el(
          'div',
          { className: 'ai-recent-chats-card' },
          el(
            'div',
            { className: 'row-between', style: { gap: '8px' } },
            el(
              'div',
              { className: 'row-gap', style: { gap: '7px' } },
              icon('history', 16),
              el('strong', { style: { fontSize: '14px' } }, 'Continue a recent chat')
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => onToggleHistory?.(true)
              },
              savedChats.length > 4 ? `All ${savedChats.length} chats` : 'Manage chats'
            )
          ),
          el(
            'div',
            { className: 'ai-recent-chats-grid' },
            ...recentSlice.map((chat) => {
              const cid = chat.chatId || chat.docId;
              const titleText = (chat.title || '').trim() || 'New Chat';
              const previewText = (chat.preview || '').trim() || `${chat.messageCount || 0} messages`;
              const timeText = formatChatRelativeTime(chat.updatedAtMillis || chat.createdAtMillis);
              return el(
                'button',
                {
                  type: 'button',
                  className: 'ai-recent-chat-btn',
                  disabled: isStreaming,
                  onClick: () => onSelectChat?.(cid)
                },
                el(
                  'div',
                  { className: 'ai-recent-chat-top' },
                  icon('chat', 15),
                  el('span', { className: 'ai-recent-chat-title' }, titleText),
                  timeText ? el('span', { className: 'ai-recent-chat-time' }, timeText) : null
                ),
                el('span', { className: 'ai-recent-chat-preview' }, previewText)
              );
            })
          )
        )
      );
    }
  } else {
    for (const msg of messages) {
      feed.appendChild(renderChatMessageBubble(msg, { isStreaming, onSaveAsNote, onRetry, onToast }));
    }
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
      ctx.clearRect(0, 0, r.width, r.height);
      if (finalBox) {
        ctx.fillStyle = 'rgba(5, 8, 15, 0.54)';
        ctx.fillRect(0, 0, r.width, r.height);
        ctx.clearRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h);
        const grad = ctx.createLinearGradient(
          finalBox.x,
          finalBox.y,
          finalBox.x + finalBox.w,
          finalBox.y + finalBox.h
        );
        grad.addColorStop(0, '#60a5fa');
        grad.addColorStop(0.5, '#818cf8');
        grad.addColorStop(1, '#38bdf8');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = 'rgba(96, 165, 250, 0.8)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.roundRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h, 10);
        ctx.stroke();
        ctx.shadowBlur = 0;
        return;
      }
      if (pts.length < 2) return;
      const grad = ctx.createLinearGradient(0, 0, r.width, r.height);
      grad.addColorStop(0, '#60a5fa');
      grad.addColorStop(0.5, '#818cf8');
      grad.addColorStop(1, '#38bdf8');
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 6;
      ctx.shadowColor = 'rgba(96, 165, 250, 0.85)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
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
      actions.length ? el('div', { className: 'ai-msg-actions' }, ...actions) : null
    )
  );
}
