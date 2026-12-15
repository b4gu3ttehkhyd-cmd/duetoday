import { el, icon } from './dom.js?v=86';
import {
  BUCKET_LABELS,
  BUCKET_ORDER,
  canonicalAcademicKeys,
  classifyBucket,
  countTeacherComments,
  courseColor,
  currentIsoDayOfWeek,
  dedupeAcademicItems,
  evaluateClassStatusToday,
  formatAssignmentGrade,
  formatCountdownBadge,
  formatCourseGrade,
  formatFullDueDateTime,
  formatHeaderDate,
  formatPoints,
  formatTimeRange,
  fullDayLabel,
  isDueTodayCalendarDay,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  isWithinNextDays,
  isWithinThisWeek,
  shortDayLabel,
  detectPlatform
} from './formatters.js?v=30';
import {
  approveAiAccessAdmin,
  approveAiTopUpAdmin,
  clearPendingEmailLinkUrl,
  clearPresenceSessionCache,
  completeSignInWithEmailLink,
  consumeAiRequestQuotaCloud,
  consumeFreeLiteQuotaCloud,
  createEmailAccount,
  currentUserHasPasswordProvider,
  deleteAiPaymentRequestAdmin,
  deleteCanvasIntegrationCloud,
  deleteClassSessionCloud,
  deleteGeminiChatCloud,
  deletePersonalNoteCloud,
  ensureUserProfile,
  evaluateAiAccess,
  fetchAllAiPaymentRequestsAdmin,
  fetchAllUserPresenceAdmin,
  friendlyCloudError,
  getCanvasProxyUrl,
  getCurrentFirebaseIdToken,
  getPendingEmailLinkAddress,
  initFirebase,
  isAdminUser,
  isAiAvailable,
  isOfflineFirestoreError,
  isPendingEmailLinkUrl,
  linkPasswordToCurrentUser,
  markAiPaymentReviewedAdmin,
  markAllAnnouncementsReadCloud,
  onAuthChanged,
  purgeStaleFirestoreIndexedDb,
  reconnectCloudSync,
  resetStudentUsageAdmin,
  revokeAiAccessAdmin,
  saveCanvasIntegrationCloud,
  saveClassSessionsCloud,
  saveExtractedClassesBatchCloud,
  saveGeminiChatCloud,
  savePersonalNoteCloud,
  sendAdminVerificationEmailCloud,
  sendPasswordResetForEmail,
  sendSignInLinkForEmail,
  setUserPresenceCloud,
  signInWithEmailAccount,
  signInWithGoogleAccount,
  signOutAccount,
  submitAiPaymentRequestCloud,
  submitAutoVerifiedAiPaymentCloud,
  subscribeUserWorkspace,
  syncCanvasWorkspaceToCloud,
  toggleNoteFieldCloud,
  updateAcademicItemStatus,
  updateAnnouncementReadCloud,
  updateShowCompletedPref,
  upsertAcademicItemSubmissionCloud,
  withFirestoreTimeout
} from './firebase.js?v=89';
import { renderEmbeddedGetAppCard, renderLandingHub } from './landing.js?v=86';
import {
  formatRelativePostedTime,
  renderAdminAiModal,
  renderAllAnnouncementsModal,
  renderAnnouncementDetailModal,
  renderClassModal,
  renderCompleteEmailLinkModal,
  renderConfirmDialogModal,
  renderCourseVisibilityModal,
  renderEmailAuthModal,
  renderIosInstallModal,
  renderLinkPasswordModal,
  renderNoteModal,
  renderScheduleScanModal
} from './modals.js?v=95';
import {
  analyzeScreenSnapshot,
  buildAnnouncementHelpPrompt,
  buildAssignmentHelpPrompt,
  buildNoteHelpPrompt,
  extractScheduleFromAttachments,
  isModelChoiceAllowed,
  normalizeAiModelChoice,
  normalizeAiSourceMode,
  streamStudyReply
} from './ai.js?v=90';
import {
  renderAutoRoutingGuideModal,
  renderGeminiTab,
  updateScreenAssistDom,
  updateStreamingMessageDom
} from './gemini-tab.js?v=96';
import { createScreenAssistController } from './screen-assist.js?v=109';
import {
  applySubmissionDtoToItem,
  clearCanvasConnection,
  fetchCanvasIcsViaProxy,
  fetchCanvasSnapshot,
  fetchSingleAssignmentSubmission,
  loadCachedCanvasData,
  loadSavedCanvasConnection,
  normalizeCanvasConnectionRecord,
  saveCachedCanvasData,
  saveCanvasConnection
} from './canvas.js?v=54';
import { renderCanvasConnectModal } from './canvas-modal.js?v=56';
import {
  FOCUS_MODES,
  completeFocusSessionIfDue,
  defaultFocusState,
  getConfiguredMinutes,
  loadFocusState,
  playFocusChime,
  renderFocusTab,
  saveFocusState,
  updateFocusClockDom
} from './focus-tab.js?v=57';
import {
  getLiquidGlassBottomNav,
  initLiquidGlassStage,
  notifyLiquidGlassLayout
} from './liquid-glass-nav.js?v=114';
import {
  DEFAULT_THEME_PALETTE,
  THEME_PRESETS,
  applyCustomThemePalette,
  loadCustomThemePalette,
  renderThemeStudioCard,
  saveCustomThemePalette
} from './theme-studio.js?v=108';
import { renderNoteDetailScreen } from './note-detail.js?v=4';
import { renderAssignmentDetailScreen } from './assignment-detail.js?v=3';
import {
  formatNoteScheduleSummary,
  isDailyRecurringNote,
  isNoteReminderPast
} from './note-reminder.js?v=1';

const WEB_APP_VERSION = 'v119';

const TABS = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'classes', label: 'Classes', icon: 'classes' },
  { id: 'due', label: 'Due', icon: 'due' },
  { id: 'focus', label: 'Focus', icon: 'timer' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
  { id: 'account', label: 'Account', icon: 'account' }
];

const appRoot = document.getElementById('app-root');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

const platform = detectPlatform();

const state = {
  booting: true,
  firebaseReady: false,
  user: null,
  authBusy: false,
  authError: null,
  showLanding: true,
  activeTab: 'today',
  theme: loadSavedTheme(),
  customTheme: loadCustomThemePalette(loadSavedTheme()),
  buildInfo: null,

  // Synced Firestore workspace data
  profile: null,
  courses: [],
  classes: [],
  notes: [],
  items: [],
  announcements: [],
  syncError: null,
  cloudSyncing: false,

  // Tab UI filter state
  selectedClassDay: currentIsoDayOfWeek(),
  dueSearch: '',
  dueCourseId: null,
  hiddenDueCourseIds: new Set(),
  excludedGradeCourseIds: new Set(),
  dueFilter: 'todo', // 'todo' | 'all' | 'done'
  dueAttentionFilter: 'all', // 'all' | 'missing' | 'graded_missing' | 'late'
  noteFilter: 'todo', // 'todo' | 'reminders' | 'pinned' | 'done'

  // Gemini Study Helper state
  geminiOpen: false,
  geminiTopUpOpen: false,
  geminiPaywallPreselect: null,
  geminiMessages: [],
  geminiDraft: '',
  geminiAttachments: [],
  geminiStreaming: false,
  geminiChats: [],
  activeGeminiChatId: null,
  activeGeminiChatTitle: '',
  geminiHistoryOpen: false,
  selectedAiModel: loadSavedAiModelChoice(),
  selectedAiSourceMode: loadSavedAiSourceMode(),

  // AlipayHK Gemini Subscription & Admin Console state
  aiSubscription: null,
  aiPaymentRequest: null,
  adminAiRequests: [],
  adminAiLoading: false,
  adminAiError: '',
  adminPresenceUsers: [],
  adminPresenceLoading: false,
  adminPresenceError: '',
  adminModalTab: 'presence',
  adminNeedsEmailVerification: false,
  adminVerificationEmailSent: false,

  // Automatic Canvas LMS sync state
  canvasConn: null,
  cloudCanvasLoaded: false,
  canvasSyncing: false,
  canvasSyncError: null,

  // Focus timer state (persisted locally)
  focus: defaultFocusState(),

  // Note detail screen state
  detailNoteDocId: null,

  // Assignment detail screen state
  detailItemKey: null,
  detailItemFallback: null,
  detailItemCourse: null,
  detailItemCanRefresh: false,
  detailItemRefreshing: false,
  detailItemProxyNeedsCommentsUpdate: false,

  // Active modal descriptor
  modal: null
};

let unsubWorkspace = null;
let dueAttentionHost = null;
let dueCourseHost = null;
let dueHiddenBannerHost = null;
let dueResultsHost = null;
let canvasAutoSyncTimer = null;
let focusTickerInterval = null;
let visibilitySyncBound = false;
let swRegistration = null;
let lastSwUpdateCheckMs = 0;

// UI motion & scroll preservation state (kept separate from background sync renders)
let pendingNavAnim = null;
let pendingFocusGeminiInput = false;
let pendingModalCloseTimer = null;
let pendingGeminiCloseTimer = null;
let pendingNoteDetailCloseTimer = null;
let pendingItemDetailCloseTimer = null;
let pendingItemDetailPostAnimTimer = null;
let lastItemDetailOpenedAtMs = 0;
let lastProgressPct = null;
let landingAnimDone = false;
let lastLocalQuotaCommitAtMs = 0;

let screenAssistState = {
  active: false,
  analyzing: false,
  overlayOpen: false,
  displaySurface: '',
  countdownSec: 0,
  pipOpen: false,
  pipMode: 'none',
  cropRect: null,
  pendingAsk: false,
  status: 'Idle',
  answer: '',
  error: '',
  previewDataUrl: '',
  fullFrameDataUrl: '',
  updatedAt: 0
};

function saveScreenAssistAnswerToChat() {
  if (!screenAssistState.answer) return;
  state.geminiMessages = [
    ...state.geminiMessages,
    {
      id: `screen_user_${Date.now()}`,
      role: 'user',
      text: screenAssistState.cropRect ? 'Circle to Search capture' : 'Live Screen capture',
      attachments: screenAssistState.previewDataUrl
        ? [{ id: `sc_${Date.now()}`, name: 'screen.jpg', badge: 'IMG', previewUrl: screenAssistState.previewDataUrl }]
        : []
    },
    {
      id: `screen_ai_${Date.now() + 1}`,
      role: 'assistant',
      text: screenAssistState.answer,
      isStreaming: false,
      isError: false,
      savedAsNote: false
    }
  ];
  persistActiveGeminiChat();
  showToast('Added live screen answers to chat');
  if (state.geminiOpen) {
    render();
  }
}

function updateScreenAssistDockDom(nextState) {
  const dockStatus = document.querySelector('[data-screen-dock-status]');
  const dockFloatBtn = document.querySelector('[data-screen-dock-float]');
  if (!dockStatus) return false;
  dockStatus.textContent = nextState.status || 'Circle an area or tap Solve';
  if (dockFloatBtn) {
    dockFloatBtn.replaceChildren(
      icon('popout', 14),
      nextState.pipOpen ? 'Floating Answers' : 'Float Answers'
    );
    dockFloatBtn.className = 'btn btn-sm btn-outline';
  }
  return true;
}

const screenAssist = createScreenAssistController({
  onBeforeShowAnswer: () => {
    // Answers display directly inside the floating pop-up (Document PiP or mini-popup)
    // without hijacking the full workspace.
  },
  onStateChange: (nextState) => {
    const wasActive = screenAssistState.active;
    const wasPip = screenAssistState.pipOpen;
    const wasAnalyzing = screenAssistState.analyzing;
    screenAssistState = nextState;
    if (state.geminiOpen) {
      if (wasActive !== nextState.active || wasPip !== nextState.pipOpen) {
        render();
      } else if (!updateScreenAssistDom(nextState)) {
        render();
      }
    } else if (
      wasActive !== nextState.active ||
      wasPip !== nextState.pipOpen ||
      wasAnalyzing !== nextState.analyzing
    ) {
      render();
    } else if (nextState.active) {
      updateScreenAssistDockDom(nextState);
    }
  },
  onAnalyzeFrame: async ({ base64, mimeType, customQuestion, hasCustomRegion }) => {
    const access = evaluateAiAccess(state.user, state.aiSubscription);
    if (!access.allowed) {
      throw new Error(
        access.reason === 'quota_reached'
          ? 'Active request limit reached. Add a model pack or top up in Gemini Study Helper.'
          : 'An active AlipayHK model pack (Flash 3.8, Hydrogen 4, Neon 4, or Bundle) is required for Live Screen.'
      );
    }
    const { text: answer, usedModel } = await analyzeScreenSnapshot({
      base64,
      mimeType,
      state,
      customQuestion,
      hasCustomRegion,
      aiAccess: access,
      preferredModel: state.selectedAiModel
    });
    if (!access.isAdmin && state.user?.uid && state.aiSubscription) {
      try {
        const updatedSub = await consumeAiRequestQuotaCloud(state.user.uid, state.aiSubscription, usedModel);
        if (updatedSub) {
          lastLocalQuotaCommitAtMs = Date.now();
          state.aiSubscription = updatedSub;
          screenAssist.syncModelState();
          if (state.geminiOpen) render();
        }
      } catch (quotaErr) {
        console.warn('Could not update AI quota after screen capture:', quotaErr?.message || quotaErr);
      }
    }
    return { text: answer, usedModel };
  },
  getModelState: () => ({
    selectedModel: state.selectedAiModel,
    aiAccess: evaluateAiAccess(state.user, state.aiSubscription)
  }),
  getThemePalette: () => state.customTheme,
  onSelectModel: (choiceId) => handleSelectAiModel(choiceId, { fromPip: true }),
  onSaveAnswerToChat: saveScreenAssistAnswerToChat,
  onToast: (msg, opts) => showToast(msg, opts)
});

function handleSelectAiModel(choiceId, { fromPip = false } = {}) {
  const aiAccess = evaluateAiAccess(state.user, state.aiSubscription);
  const normalized = normalizeAiModelChoice(choiceId);
  if (!isModelChoiceAllowed(normalized, aiAccess)) {
    const preselect = normalized === 'AUTO' ? 'BUNDLE_ALL' : normalized;
    const labelMap = {
      NEON: 'Gemini 4 Neon (HK$20 · 50 req / 30d)',
      HYDROGEN: 'Gemini 4 Hydrogen (HK$15 · 100 req / 30d)',
      FLASH_38: 'Gemini 3.8 Flash (HK$8 · 100 req / 30d)',
      BUNDLE_ALL: 'All-in-One Bundle (HK$50 / 30d)'
    };
    showToast(`Add ${labelMap[preselect] || 'a model pack'} to use this model.`);
    if (!fromPip) {
      state.geminiTopUpOpen = true;
      state.geminiPaywallPreselect = preselect;
      render();
    }
    return false;
  }
  state.selectedAiModel = saveAiModelChoice(normalized);
  screenAssist.syncModelState();
  render();
  return true;
}

const CANVAS_AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const CANVAS_BOOT_STALE_MS = 2 * 60 * 1000;
const CANVAS_RESUME_STALE_MS = 5 * 60 * 1000;
const SW_UPDATE_THROTTLE_MS = 20 * 1000;

function loadSavedAiModelChoice() {
  try {
    return normalizeAiModelChoice(localStorage.getItem('duetoday_ai_model'));
  } catch {
    return 'AUTO';
  }
}

function saveAiModelChoice(choice) {
  const normalized = normalizeAiModelChoice(choice);
  try {
    localStorage.setItem('duetoday_ai_model', normalized);
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

function loadSavedAiSourceMode() {
  try {
    return normalizeAiSourceMode(localStorage.getItem('duetoday_ai_source_mode'));
  } catch {
    return 'STANDARD';
  }
}

function saveAiSourceMode(mode) {
  const normalized = normalizeAiSourceMode(mode);
  try {
    localStorage.setItem('duetoday_ai_source_mode', normalized);
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

function handleSelectAiSourceMode(mode) {
  state.selectedAiSourceMode = saveAiSourceMode(mode);
  render();
}

function hiddenDueCoursesStorageKey(uid) {
  return uid ? `duetoday_hidden_due_courses_${uid}` : '';
}

function loadHiddenDueCourseIds(uid) {
  const key = hiddenDueCoursesStorageKey(uid);
  if (!key) return new Set();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((id) => String(id).trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function saveHiddenDueCourseIds(uid, nextSet) {
  const clean = new Set(Array.from(nextSet || []).map((id) => String(id).trim()).filter(Boolean));
  state.hiddenDueCourseIds = clean;
  const key = hiddenDueCoursesStorageKey(uid);
  if (key) {
    try {
      if (clean.size) {
        localStorage.setItem(key, JSON.stringify(Array.from(clean)));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return clean;
}

function toggleCourseHiddenInDueAll(courseId) {
  const cid = String(courseId ?? '').trim();
  if (!cid) return;
  const next = new Set(state.hiddenDueCourseIds);
  if (next.has(cid)) {
    next.delete(cid);
  } else {
    next.add(cid);
  }
  saveHiddenDueCourseIds(state.user?.uid, next);
  if (state.activeTab === 'due') {
    updateDueResultsOnly();
  } else {
    render();
  }
}

function showAllCoursesInDueAll() {
  saveHiddenDueCourseIds(state.user?.uid, new Set());
  if (state.activeTab === 'due') {
    updateDueResultsOnly();
  } else {
    render();
  }
}

function excludedGradeCoursesStorageKey(uid) {
  return uid ? `duetoday_excluded_grade_courses_${uid}` : '';
}

function loadExcludedGradeCourseIds(uid) {
  const key = excludedGradeCoursesStorageKey(uid);
  if (!key) return new Set();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((id) => String(id).trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function saveExcludedGradeCourseIds(uid, nextSet) {
  const clean = new Set(Array.from(nextSet || []).map((id) => String(id).trim()).filter(Boolean));
  state.excludedGradeCourseIds = clean;
  const key = excludedGradeCoursesStorageKey(uid);
  if (key) {
    try {
      if (clean.size) {
        localStorage.setItem(key, JSON.stringify(Array.from(clean)));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return clean;
}

function toggleCourseGradeExcluded(courseId) {
  const cid = String(courseId ?? '').trim();
  if (!cid) return;
  const next = new Set(state.excludedGradeCourseIds);
  if (next.has(cid)) {
    next.delete(cid);
  } else {
    next.add(cid);
  }
  saveExcludedGradeCourseIds(state.user?.uid, next);
  render();
}

function includeAllCoursesInGrades() {
  saveExcludedGradeCourseIds(state.user?.uid, new Set());
  render();
}

function getCourseVisibilityOptions() {
  const counts = new Map();
  for (const it of state.items) {
    const cid = String(it.courseId ?? '').trim();
    if (!cid) continue;
    counts.set(cid, (counts.get(cid) || 0) + 1);
  }
  const byId = new Map();
  for (const c of state.courses) {
    const cid = String(c.courseId ?? c.docId ?? '').trim();
    if (!cid || byId.has(cid)) continue;
    byId.set(cid, {
      courseId: cid,
      name: c.name || c.courseCode || 'Course',
      courseCode: c.courseCode || '',
      colorIndex: c.colorIndex ?? 0,
      itemCount: counts.get(cid) || 0,
      gradeLabel: formatCourseGrade(c)
    });
  }
  for (const it of state.items) {
    const cid = String(it.courseId ?? '').trim();
    if (!cid || byId.has(cid)) continue;
    byId.set(cid, {
      courseId: cid,
      name: it.courseName || 'Other',
      courseCode: '',
      colorIndex: it.courseColorIndex ?? 0,
      itemCount: counts.get(cid) || 0,
      gradeLabel: null
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function mergeIncomingAiSubscription(prevSub, incomingSub, meta) {
  if (!incomingSub || !prevSub) return incomingSub;
  const withinLocalCommitWindow = Date.now() - lastLocalQuotaCommitAtMs < 8000;
  if (!meta?.fromCache && !withinLocalCommitWindow) {
    return incomingSub;
  }
  const sameShape =
    String(prevSub.plan || '') === String(incomingSub.plan || '') &&
    Number(prevSub.monthlyLimit || 0) === Number(incomingSub.monthlyLimit || 0) &&
    Number(prevSub.expiresAtMillis || 0) === Number(incomingSub.expiresAtMillis || 0) &&
    Number(prevSub.neonLimit || 0) === Number(incomingSub.neonLimit || 0) &&
    Number(prevSub.hydrogenLimit || 0) === Number(incomingSub.hydrogenLimit || 0) &&
    Number(prevSub.flashLimit || 0) === Number(incomingSub.flashLimit || 0) &&
    Number(prevSub.neonExpiresAtMillis || 0) === Number(incomingSub.neonExpiresAtMillis || 0) &&
    Number(prevSub.hydrogenExpiresAtMillis || 0) === Number(incomingSub.hydrogenExpiresAtMillis || 0) &&
    Number(prevSub.flashExpiresAtMillis || 0) === Number(incomingSub.flashExpiresAtMillis || 0);
  if (!sameShape) return incomingSub;
  return {
    ...incomingSub,
    requestsUsed: Math.max(Number(prevSub.requestsUsed || 0), Number(incomingSub.requestsUsed || 0)),
    neonUsed: Math.max(Number(prevSub.neonUsed || 0), Number(incomingSub.neonUsed || 0)),
    hydrogenUsed: Math.max(Number(prevSub.hydrogenUsed || 0), Number(incomingSub.hydrogenUsed || 0)),
    flashUsed: Math.max(Number(prevSub.flashUsed || 0), Number(incomingSub.flashUsed || 0)),
    freeLiteUsed: Math.max(Number(prevSub.freeLiteUsed || 0), Number(incomingSub.freeLiteUsed || 0))
  };
}

function loadSavedTheme() {
  try {
    const saved = localStorage.getItem('duetoday_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

function applyTheme(theme) {
  const mode = applyCustomThemePalette(state.customTheme || loadCustomThemePalette(theme));
  state.theme = mode;
  try {
    localStorage.setItem('duetoday_theme', mode);
  } catch {
    // Ignore storage errors
  }
  notifyLiquidGlassLayout(mode);
  screenAssist.syncTheme(state.customTheme);
}

function updateCustomTheme(nextPalette, { rerender = true } = {}) {
  state.customTheme = { ...nextPalette };
  saveCustomThemePalette(state.customTheme);
  state.theme = applyCustomThemePalette(state.customTheme);
  screenAssist.syncTheme(state.customTheme);
  if (rerender) {
    render();
  }
}

function resetCustomTheme() {
  updateCustomTheme({ ...DEFAULT_THEME_PALETTE }, { rerender: true });
  showToast('Reset to Obsidian & White');
}

function toggleTheme() {
  const targetPresetId = state.theme === 'dark' ? 'crystal_light' : 'obsidian_white';
  const preset = THEME_PRESETS.find((p) => p.id === targetPresetId);
  if (preset) {
    updateCustomTheme(
      {
        presetId: preset.id,
        bgHex: preset.bgHex,
        accentHex: preset.accentHex,
        secondaryHex: preset.secondaryHex,
        tintHex: preset.tintHex,
        tintDensity: preset.tintDensity
      },
      { rerender: true }
    );
  } else {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    render();
  }
}

let activeToastTimer = null;

function showToast(message, { actionLabel = null, onAction = null, durationMs } = {}) {
  if (!toastRoot || !message) return;
  if (activeToastTimer) {
    clearTimeout(activeToastTimer);
    activeToastTimer = null;
  }
  toastRoot.replaceChildren();

  let actionHandled = false;
  const node = el(
    'div',
    { className: `toast${actionLabel ? ' toast-with-action' : ''}` },
    el('span', { className: 'toast-message' }, message),
    actionLabel && typeof onAction === 'function'
      ? el(
          'button',
          {
            type: 'button',
            className: 'toast-action-btn',
            onClick: async () => {
              if (actionHandled) return;
              actionHandled = true;
              if (activeToastTimer) {
                clearTimeout(activeToastTimer);
                activeToastTimer = null;
              }
              node.remove();
              await onAction();
            }
          },
          actionLabel
        )
      : null
  );

  toastRoot.appendChild(node);
  const timeout = durationMs ?? (actionLabel ? 6000 : 3200);
  activeToastTimer = setTimeout(() => {
    activeToastTimer = null;
    node.classList.add('closing');
    setTimeout(() => {
      if (node.parentNode) node.remove();
    }, 180);
  }, timeout);
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    showToast('Could not copy automatically — please copy from the address bar.');
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) {
        reloaded = true;
        window.location.reload();
      }
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          lastSwUpdateCheckMs = Date.now();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                installing.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
          return reg.update().catch(() => {});
        })
        .catch(() => {
          // Non-fatal in preview contexts
        });
    });
  }
}

async function checkForAppUpdate({ silent = false, forceReload = false } = {}) {
  const now = Date.now();
  if (silent && now - lastSwUpdateCheckMs < SW_UPDATE_THROTTLE_MS) return;
  lastSwUpdateCheckMs = now;

  try {
    if (forceReload) {
      if (!silent) showToast('Updating DueToday…');
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all(
          regs.map(async (reg) => {
            try {
              if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              await reg.unregister();
            } catch {
              // Non-fatal
            }
          })
        );
      }
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
      await purgeStaleFirestoreIndexedDb().catch(() => {});
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('v', `${WEB_APP_VERSION}_${Date.now()}`);
      window.location.replace(nextUrl.toString());
      return;
    }

    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
  } catch {
    if (forceReload) {
      window.location.reload();
    }
  }
}

async function fetchBuildInfo() {
  try {
    const res = await fetch(`./downloads/build-info.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      state.buildInfo = await res.json();
      render();
    }
  } catch {
    // Expected before first GitHub Actions build
  }
}

function openModal(modalDescriptor) {
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  state.modal = modalDescriptor;
  renderModal();
}

function canRefreshCanvasSubmission(item) {
  if (!item) return false;
  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();
  if (!conn?.accessToken || !conn?.schoolHost || !proxyUrl) return false;
  const itemId = String(item.itemId || '');
  const courseId = String(item.courseId || '');
  return /^asgn_\d+$/.test(itemId) && /^\d+$/.test(courseId);
}

function clearDetailItemState() {
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  lastItemDetailOpenedAtMs = 0;
  state.detailItemKey = null;
  state.detailItemFallback = null;
  state.detailItemCourse = null;
  state.detailItemCanRefresh = false;
  state.detailItemRefreshing = false;
  state.detailItemProxyNeedsCommentsUpdate = false;
}

function openAssignmentDetailScreen(item, course) {
  const key = item?.docId || item?.itemId;
  if (!key) return;
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  state.detailNoteDocId = null;
  const canRefresh = canRefreshCanvasSubmission(item);
  if (state.detailItemKey !== key) {
    pendingNavAnim = 'item-detail-in';
    lastItemDetailOpenedAtMs = Date.now();
  }
  state.detailItemKey = key;
  state.detailItemFallback = item;
  state.detailItemCourse = course || null;
  state.detailItemCanRefresh = canRefresh;
  state.detailItemRefreshing = canRefresh;
  state.detailItemProxyNeedsCommentsUpdate = false;
  render();
  if (canRefresh) {
    refreshAssignmentSubmissionWeb(item, { silent: true });
  }
}

function closeAssignmentDetailScreen() {
  if (!state.detailItemKey) return;
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  const overlay = appRoot?.querySelector('.assignment-detail-overlay');
  if (overlay) {
    overlay.classList.remove('is-entering');
    overlay.classList.add('closing');
    pendingItemDetailCloseTimer = setTimeout(() => {
      pendingItemDetailCloseTimer = null;
      clearDetailItemState();
      render();
    }, 240);
  } else {
    clearDetailItemState();
    render();
  }
}

async function refreshAssignmentSubmissionWeb(item, { silent = false } = {}) {
  if (!item || !canRefreshCanvasSubmission(item)) return;
  const itemId = String(item.itemId || '');
  const assignmentId = itemId.slice('asgn_'.length);
  const courseId = String(item.courseId || '');
  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();

  const matchesActiveDetail = () => Boolean(
    state.detailItemKey &&
    (state.detailItemKey === item.docId ||
      state.detailItemKey === itemId ||
      state.detailItemFallback?.itemId === itemId)
  );

  const scheduleOrRenderDetail = () => {
    if (!matchesActiveDetail()) return;
    const elapsed = Date.now() - lastItemDetailOpenedAtMs;
    if (silent && lastItemDetailOpenedAtMs > 0 && elapsed < 580) {
      if (pendingItemDetailPostAnimTimer) {
        clearTimeout(pendingItemDetailPostAnimTimer);
      }
      pendingItemDetailPostAnimTimer = setTimeout(() => {
        pendingItemDetailPostAnimTimer = null;
        if (matchesActiveDetail()) {
          render();
        }
      }, 580 - elapsed);
    } else {
      render();
    }
  };

  if (matchesActiveDetail() && !state.detailItemRefreshing) {
    state.detailItemRefreshing = true;
    render();
  }

  try {
    const { submission, proxyNeedsCommentsUpdate } = await fetchSingleAssignmentSubmission({
      schoolHost: conn.schoolHost,
      accessToken: conn.accessToken,
      proxyUrl,
      courseId,
      assignmentId,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    });

    let updatedItem = item;
    if (submission) {
      updatedItem = applySubmissionDtoToItem(item, submission, Date.now());
      state.items = dedupeAcademicItems(
        state.items.map((existing) =>
          existing.itemId === itemId || (item.docId && existing.docId === item.docId)
            ? { ...existing, ...updatedItem }
            : existing
        )
      );
      if (state.user?.uid) {
        saveCachedCanvasData(state.user.uid, {
          courses: state.courses,
          items: state.items,
          announcements: state.announcements,
          syncedAtMillis: Date.now()
        });
        upsertAcademicItemSubmissionCloud(state.user.uid, updatedItem).catch(() => {});
      }
    }

    if (matchesActiveDetail()) {
      const latestItem = state.items.find((it) => it.itemId === itemId || (item.docId && it.docId === item.docId)) || updatedItem;
      state.detailItemFallback = latestItem;
      state.detailItemRefreshing = false;
      state.detailItemProxyNeedsCommentsUpdate = Boolean(proxyNeedsCommentsUpdate);
      scheduleOrRenderDetail();
    } else if (submission) {
      render();
    }
    if (!silent) {
      showToast(submission ? 'Grade & comments updated' : 'No new submission updates yet');
    }
  } catch (err) {
    if (matchesActiveDetail()) {
      state.detailItemRefreshing = false;
      scheduleOrRenderDetail();
    }
    if (!silent) {
      showToast(err?.message || 'Could not refresh grade from Canvas');
    }
  }
}

function closeModal() {
  const backdrop = modalRoot?.querySelector('.modal-backdrop');
  if (!state.modal && !backdrop && (!modalRoot || !modalRoot.childNodes.length)) return;
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  if (backdrop) {
    backdrop.classList.add('closing');
    pendingModalCloseTimer = setTimeout(() => {
      pendingModalCloseTimer = null;
      state.modal = null;
      renderModal();
    }, 190);
  } else {
    state.modal = null;
    renderModal();
  }
}

function navigateToTab(tabId) {
  if (pendingGeminiCloseTimer) {
    clearTimeout(pendingGeminiCloseTimer);
    pendingGeminiCloseTimer = null;
  }
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  const wasGemini = state.geminiOpen;
  const wasNoteDetail = Boolean(state.detailNoteDocId);
  const wasItemDetail = Boolean(state.detailItemKey);
  const prevIdx = TABS.findIndex((t) => t.id === state.activeTab);
  const nextIdx = TABS.findIndex((t) => t.id === tabId);
  state.geminiOpen = false;
  state.detailNoteDocId = null;
  clearDetailItemState();
  if (wasGemini || wasNoteDetail || wasItemDetail) {
    pendingNavAnim = 'tab-fade';
  } else if (prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
    pendingNavAnim = nextIdx > prevIdx ? 'tab-next' : 'tab-prev';
  } else {
    pendingNavAnim = null;
  }
  state.activeTab = tabId;
  render();
}

function selectClassDay(dayIso) {
  const prev = state.selectedClassDay;
  if (dayIso !== prev) {
    pendingNavAnim = dayIso > prev ? 'day-next' : 'day-prev';
  }
  state.selectedClassDay = dayIso;
  render();
}

let geminiHistoryToggledByUser = false;

function openGeminiOverlay({ topUp = false, preselect = null, autoFocus = true } = {}) {
  if (pendingGeminiCloseTimer) {
    clearTimeout(pendingGeminiCloseTimer);
    pendingGeminiCloseTimer = null;
  }
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  state.detailNoteDocId = null;
  clearDetailItemState();
  if (!state.geminiOpen) {
    pendingNavAnim = 'gemini-in';
    if (!geminiHistoryToggledByUser && window.innerWidth >= 980 && state.geminiChats.length > 0) {
      state.geminiHistoryOpen = true;
    }
  }
  state.geminiOpen = true;
  state.geminiTopUpOpen = Boolean(topUp);
  state.geminiPaywallPreselect = preselect || null;
  if (!topUp && autoFocus) {
    pendingFocusGeminiInput = true;
  }
  render();
}

function closeGeminiOverlay() {
  if (!state.geminiOpen) return;
  if (pendingGeminiCloseTimer) {
    clearTimeout(pendingGeminiCloseTimer);
    pendingGeminiCloseTimer = null;
  }
  const overlay = appRoot?.querySelector('.gemini-overlay');
  if (overlay) {
    overlay.classList.remove('is-entering');
    overlay.classList.add('closing');
    pendingGeminiCloseTimer = setTimeout(() => {
      pendingGeminiCloseTimer = null;
      state.geminiOpen = false;
      state.geminiTopUpOpen = false;
      state.geminiPaywallPreselect = null;
      render();
    }, 310);
  } else {
    state.geminiOpen = false;
    state.geminiTopUpOpen = false;
    state.geminiPaywallPreselect = null;
    render();
  }
}

function openNoteDetailScreen(note) {
  if (!note?.docId) return;
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  clearDetailItemState();
  if (state.detailNoteDocId !== note.docId) {
    pendingNavAnim = 'note-detail-in';
  }
  state.detailNoteDocId = note.docId;
  render();
}

function closeNoteDetailScreen() {
  if (!state.detailNoteDocId) return;
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  const overlay = appRoot?.querySelector('.note-detail-overlay:not(.assignment-detail-overlay)');
  if (overlay) {
    overlay.classList.remove('is-entering');
    overlay.classList.add('closing');
    pendingNoteDetailCloseTimer = setTimeout(() => {
      pendingNoteDetailCloseTimer = null;
      state.detailNoteDocId = null;
      render();
    }, 240);
  } else {
    state.detailNoteDocId = null;
    render();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (screenAssistState.overlayOpen) {
      return;
    }
    if (state.modal) {
      closeModal();
    } else if (state.geminiOpen && state.geminiHistoryOpen && window.innerWidth < 980) {
      state.geminiHistoryOpen = false;
      render();
    } else if (state.geminiOpen) {
      closeGeminiOverlay();
    } else if (state.detailNoteDocId) {
      closeNoteDetailScreen();
    } else if (state.detailItemKey) {
      closeAssignmentDetailScreen();
    }
  }
});

async function handleSignIn() {
  if (state.authBusy) return;
  // Start signInWithPopup synchronously inside the click gesture BEFORE calling render(),
  // because destroying/rebuilding the clicked button first can drop browser popup activation.
  const signInPromise = signInWithGoogleAccount();
  state.authBusy = true;
  state.authError = null;
  render();
  try {
    await signInPromise;
  } catch (err) {
    const code = err?.code || '';
    if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      state.authError = {
        code,
        message: err?.message || 'Sign-in failed. Please try again.'
      };
    }
  } finally {
    state.authBusy = false;
    render();
  }
}

function resetWorkspaceStateForAccountSwitch() {
  stopCanvasAutoSyncLoop();
  stopFocusTicker();
  if (screenAssistState.active) {
    screenAssist.stop();
  }
  pendingCloudCanvasMirror = null;
  cloudMirrorInFlight = false;
  if (unsubWorkspace) {
    unsubWorkspace();
    unsubWorkspace = null;
  }
  state.profile = null;
  state.courses = [];
  state.classes = [];
  state.notes = [];
  state.items = [];
  state.announcements = [];
  state.syncError = null;
  state.cloudSyncing = false;
  state.dueSearch = '';
  state.dueCourseId = null;
  state.hiddenDueCourseIds = new Set();
  state.excludedGradeCourseIds = new Set();
  state.dueAttentionFilter = 'all';
  state.geminiOpen = false;
  state.geminiMessages = [];
  state.geminiDraft = '';
  state.geminiAttachments = [];
  state.geminiStreaming = false;
  state.geminiChats = [];
  state.activeGeminiChatId = null;
  state.activeGeminiChatTitle = '';
  state.geminiHistoryOpen = false;
  geminiHistoryToggledByUser = false;
  state.aiSubscription = null;
  state.aiPaymentRequest = null;
  state.adminAiRequests = [];
  state.adminAiLoading = false;
  state.adminAiError = '';
  state.adminPresenceUsers = [];
  state.adminPresenceLoading = false;
  state.adminPresenceError = '';
  state.canvasConn = null;
  state.cloudCanvasLoaded = false;
  state.canvasSyncing = false;
  state.canvasSyncError = null;
  state.focus = defaultFocusState();
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  state.detailNoteDocId = null;
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  clearDetailItemState();
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  state.modal = null;
  renderModal();
}

async function handleSignOut() {
  try {
    const leavingUser = state.user;
    if (leavingUser) {
      await setUserPresenceCloud(leavingUser, false).catch(() => {});
    }
    // Always wipe device-stored Canvas tokens & cached coursework on sign-out (protects shared school computers).
    clearCanvasConnection(leavingUser?.uid, { purgeAll: true });
    clearPresenceSessionCache();
    activeAuthUid = '';
    resetWorkspaceStateForAccountSwitch();
    await signOutAccount();
    await purgeStaleFirestoreIndexedDb().catch(() => {});
    state.user = null;
    state.showLanding = true;
    showToast('Signed out · Canvas token cleared from this device');
    render();
  } catch (err) {
    showToast(err?.message || 'Could not sign out');
  }
}

function isCanvasConnected() {
  return Boolean(state.canvasConn && (state.canvasConn.accessToken || state.canvasConn.icsFeedUrl));
}

function formatLastSynced(ms) {
  if (!ms || ms <= 0) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function stopCanvasAutoSyncLoop() {
  if (canvasAutoSyncTimer) {
    clearInterval(canvasAutoSyncTimer);
    canvasAutoSyncTimer = null;
  }
}

function startCanvasAutoSyncLoop({ triggerIfStale = false } = {}) {
  stopCanvasAutoSyncLoop();
  if (!state.user || !isCanvasConnected()) return;

  if (triggerIfStale) {
    const last = state.canvasConn?.lastSyncMillis || 0;
    if (Date.now() - last > CANVAS_BOOT_STALE_MS) {
      runCanvasSync({ silent: true });
    }
  }

  canvasAutoSyncTimer = setInterval(() => {
    if (
      state.user &&
      isCanvasConnected() &&
      !state.canvasSyncing &&
      document.visibilityState === 'visible'
    ) {
      runCanvasSync({ silent: true });
    }
  }, CANVAS_AUTO_SYNC_INTERVAL_MS);
}

function applyCanvasSnapshotLocally(uid, snapshot, { resetLocalDone = false } = {}) {
  const existingDoneKeys = new Set();
  const existingDocByKey = new Map();
  if (!resetLocalDone) {
    for (const prev of state.items) {
      const keys = canonicalAcademicKeys(prev);
      for (const k of keys) {
        if (prev.docId && !existingDocByKey.has(k)) {
          existingDocByKey.set(k, prev.docId);
        }
        if (prev.localCompleted) {
          existingDoneKeys.add(k);
        }
      }
    }
  }

  const nextCourses = (snapshot.courses || []).map((c) => ({
    ...c,
    docId: c.docId || `local_crs_${c.courseId}`
  }));

  const rawItems = (snapshot.items || []).map((it) => {
    const keys = canonicalAcademicKeys(it);
    const matchedDocId = keys.map((k) => existingDocByKey.get(k)).find(Boolean);
    const isDoneLocal = Boolean(it.localCompleted || keys.some((k) => existingDoneKeys.has(k)));
    return {
      ...it,
      docId: it.docId || matchedDocId || `local_item_${it.itemId}`,
      localCompleted: isDoneLocal
    };
  });

  const existingAnnById = new Map();
  if (!resetLocalDone) {
    for (const prev of state.announcements) {
      const key = String(prev.announcementId || prev.docId || '');
      if (key) existingAnnById.set(key, prev);
    }
  }

  const nextAnnouncements = Array.isArray(snapshot.announcements) && snapshot.announcements.length > 0
    ? snapshot.announcements.map((ann) => {
        const prev = existingAnnById.get(String(ann.announcementId || ''));
        return {
          ...ann,
          docId: ann.docId || prev?.docId || `local_ann_${ann.announcementId}`,
          messagePlain: ann.messagePlain || prev?.messagePlain || '',
          authorName: ann.authorName || prev?.authorName || '',
          htmlUrl: ann.htmlUrl || prev?.htmlUrl || null,
          read: Boolean(prev?.read || ann.read)
        };
      })
    : (resetLocalDone ? [] : state.announcements);

  state.courses = nextCourses;
  state.items = dedupeAcademicItems(rawItems);
  state.announcements = nextAnnouncements;
  saveCachedCanvasData(uid, {
    courses: state.courses,
    items: state.items,
    announcements: state.announcements,
    syncedAtMillis: snapshot.syncedAtMillis || Date.now()
  });
}

let activeAuthUid = '';
let pendingCloudCanvasMirror = null;
let cloudMirrorInFlight = false;

async function flushPendingCanvasCloudMirror({ showFeedback = false } = {}) {
  if (cloudMirrorInFlight || !pendingCloudCanvasMirror) return;
  const payload = pendingCloudCanvasMirror;
  if (!state.user || state.user.uid !== payload.uid) {
    pendingCloudCanvasMirror = null;
    return;
  }
  cloudMirrorInFlight = true;
  state.cloudSyncing = true;
  try {
    const summary = await syncCanvasWorkspaceToCloud(payload.uid, payload.snapshot);
    if (payload.conn) {
      await saveCanvasIntegrationCloud(payload.uid, payload.conn);
    }
    if (summary?.cloudDeferred) {
      state.syncError = summary.cloudError || 'Cloud unreachable right now — showing saved data. Tap Sync Cloud to retry.';
      if (showFeedback) {
        showToast('Cloud unreachable — saved on this device');
      }
    } else {
      pendingCloudCanvasMirror = null;
      state.syncError = null;
      if (showFeedback) {
        showToast('Synced to your Google account');
      }
    }
  } catch (err) {
    state.syncError = friendlyCloudError(err);
    if (showFeedback) {
      showToast(state.syncError);
    }
  } finally {
    cloudMirrorInFlight = false;
    state.cloudSyncing = false;
    render();
  }
}

function attachWorkspaceSubscription(user) {
  if (!user?.uid) return;
  if (unsubWorkspace) {
    unsubWorkspace();
    unsubWorkspace = null;
  }

  let profileEnsureAttempted = false;
  const runEnsureProfile = () => {
    if (profileEnsureAttempted || state.user?.uid !== user.uid) return;
    profileEnsureAttempted = true;
    ensureUserProfile(user).catch((err) => {
      if (state.user?.uid !== user.uid) return;
      if (!isOfflineFirestoreError(err)) {
        state.syncError = friendlyCloudError(err);
        render();
      }
    });
  };

  unsubWorkspace = subscribeUserWorkspace(user.uid, {
    onHealthy: () => {
      if (state.user?.uid !== user.uid) return;
      if (state.syncError) {
        state.syncError = null;
        render();
      }
    },
    onProfile: (profile, meta) => {
      if (state.user?.uid !== user.uid) return;
      state.profile = profile;
      if (!profile && meta && !meta.fromCache) {
        profileEnsureAttempted = false;
        runEnsureProfile();
      }
      render();
    },
    onCourses: (courses, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && courses.length === 0 && state.courses.length > 0) {
        return;
      }
      const byId = new Map();
      for (const c of courses) {
        const key = String(c.courseId || c.docId || '');
        if (!key) continue;
        if (!byId.has(key)) byId.set(key, c);
      }
      state.courses = Array.from(byId.values());
      if (state.courses.length || !meta?.fromCache) {
        saveCachedCanvasData(user.uid, { courses: state.courses, items: state.items, announcements: state.announcements });
      }
      render();
    },
    onClasses: (classes, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && classes.length === 0 && state.classes.length > 0) {
        return;
      }
      state.classes = classes;
      render();
    },
    onNotes: (notes, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && notes.length === 0 && state.notes.length > 0) {
        return;
      }
      state.notes = notes;
      render();
    },
    onItems: (items, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && items.length === 0 && state.items.length > 0) {
        return;
      }
      const lateKeys = new Set();
      const cached = loadCachedCanvasData(user.uid);
      for (const prev of [...(state.items || []), ...(cached?.items || [])]) {
        if (!prev?.canvasLate) continue;
        for (const k of canonicalAcademicKeys(prev)) lateKeys.add(k);
        if (prev.itemId) lateKeys.add(`item:${prev.itemId}`);
        if (prev.docId) lateKeys.add(`doc:${prev.docId}`);
      }
      const enriched = items.map((it) => {
        if (it.canvasLate) return it;
        const isLateKnown =
          (it.itemId && lateKeys.has(`item:${it.itemId}`)) ||
          (it.docId && lateKeys.has(`doc:${it.docId}`)) ||
          canonicalAcademicKeys(it).some((k) => lateKeys.has(k));
        return isLateKnown ? { ...it, canvasLate: true } : it;
      });
      state.items = dedupeAcademicItems(enriched);
      if (state.items.length || !meta?.fromCache) {
        saveCachedCanvasData(user.uid, { courses: state.courses, items: state.items, announcements: state.announcements });
      }
      render();
    },
    onAnnouncements: (announcements, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && announcements.length === 0 && state.announcements.length > 0) {
        return;
      }
      state.announcements = announcements;
      if (state.announcements.length || !meta?.fromCache) {
        saveCachedCanvasData(user.uid, { courses: state.courses, items: state.items, announcements: state.announcements });
      }
      if (state.modal?.type === 'announcementDetail' && state.modal.announcement) {
        const key = state.modal.announcement.announcementId || state.modal.announcement.docId;
        const fresh = announcements.find((a) => (a.announcementId || a.docId) === key);
        if (fresh) {
          state.modal = { ...state.modal, announcement: fresh };
        }
      }
      render();
    },
    onAiSubscription: (sub, meta) => {
      if (state.user?.uid !== user.uid) return;
      state.aiSubscription = mergeIncomingAiSubscription(state.aiSubscription, sub, meta);
      screenAssist.syncModelState();
      render();
    },
    onAiPaymentRequest: (req) => {
      if (state.user?.uid !== user.uid) return;
      state.aiPaymentRequest = req;
      render();
    },
    onCanvasIntegration: (cloudDoc) => {
      if (state.user?.uid !== user.uid) return;
      const wasLoaded = state.cloudCanvasLoaded;
      const localConn = state.canvasConn;
      // Cloud integration stores only non-secret metadata (and optional read-only ICS feed URL).
      // Raw Canvas access tokens stay strictly on-device and are never overwritten by empty cloud fields.
      if (cloudDoc && typeof cloudDoc === 'object') {
        const cloudIcs = String(cloudDoc.icsFeedUrl || '').trim();
        const localToken = String(localConn?.accessToken || '').trim();
        const effectiveIcs = localToken ? '' : (cloudIcs || String(localConn?.icsFeedUrl || '').trim());
        if (localToken || effectiveIcs) {
          const merged = {
            schoolHost: cloudDoc.schoolHost || localConn?.schoolHost || '',
            accessToken: localToken,
            proxyUrl: '',
            icsFeedUrl: effectiveIcs,
            studentName: cloudDoc.studentName || localConn?.studentName || '',
            lastSyncMillis: Math.max(Number(cloudDoc.lastSyncMillis) || 0, Number(localConn?.lastSyncMillis) || 0),
            autoSyncEnabled: cloudDoc.autoSyncEnabled !== false,
            sessionOnly: Boolean(localConn?.sessionOnly)
          };
          state.canvasConn = merged;
          state.cloudCanvasLoaded = true;
          saveCanvasConnection(merged, user.uid);
          startCanvasAutoSyncLoop({ triggerIfStale: !state.canvasSyncing });
          render();
        } else {
          state.cloudCanvasLoaded = true;
        }
      } else {
        if (!wasLoaded && isCanvasConnected()) {
          state.cloudCanvasLoaded = true;
          saveCanvasIntegrationCloud(user.uid, state.canvasConn);
        } else if (wasLoaded && state.canvasConn) {
          state.cloudCanvasLoaded = true;
          clearCanvasConnection(user.uid);
          state.canvasConn = null;
          stopCanvasAutoSyncLoop();
          render();
        } else {
          state.cloudCanvasLoaded = true;
        }
      }
    },
    onGeminiChats: (chats, meta) => {
      if (state.user?.uid !== user.uid) return;
      if (meta?.fromCache && chats.length === 0 && state.geminiChats.length > 0) {
        return;
      }
      state.geminiChats = chats;
      saveCachedGeminiChats(user.uid, chats);
      if (state.activeGeminiChatId) {
        const active = chats.find((c) => (c.chatId || c.docId) === state.activeGeminiChatId);
        if (active && active.title) {
          state.activeGeminiChatTitle = active.title;
        }
      }
      render();
    },
    onError: (msg) => {
      if (state.user?.uid !== user.uid) return;
      state.syncError = msg;
      render();
    }
  });
}

async function handleRetryCloudSync() {
  if (!state.user || state.cloudSyncing) return;
  state.cloudSyncing = true;
  render();
  try {
    const connResult = await reconnectCloudSync(state.user.uid);
    if (!connResult?.ok) {
      state.syncError = connResult?.message || 'Cloud sync access denied — try signing out and back in.';
      showToast(state.syncError);
      return;
    }

    await ensureUserProfile(state.user);
    attachWorkspaceSubscription(state.user);

    if (pendingCloudCanvasMirror) {
      cloudMirrorInFlight = false;
      state.cloudSyncing = false;
      await flushPendingCanvasCloudMirror({ showFeedback: true });
      return;
    }
    if (state.courses.length || state.items.length || state.announcements.length) {
      const summary = await syncCanvasWorkspaceToCloud(state.user.uid, {
        schoolHost: state.canvasConn?.schoolHost || '',
        courses: state.courses,
        items: state.items,
        announcements: state.announcements,
        meta: { canPruneCourses: false, canPruneItems: false, canPruneAnnouncements: false }
      });
      if (state.canvasConn) {
        await saveCanvasIntegrationCloud(state.user.uid, state.canvasConn);
      }
      if (summary?.cloudDeferred) {
        state.syncError = summary.cloudError || 'Cloud unreachable right now — showing saved data. Tap Sync Cloud to retry.';
        showToast('Cloud still unreachable — saved on this device');
      } else {
        state.syncError = null;
        showToast('Synced to your Google account');
      }
    } else {
      state.syncError = null;
      showToast(connResult.mode === 'rest' ? 'Synced via cloud backup mode' : 'Reconnected to cloud sync');
    }
  } catch (err) {
    state.syncError = friendlyCloudError(err);
    showToast(state.syncError);
  } finally {
    state.cloudSyncing = false;
    render();
  }
}

async function runCanvasSync({ silent = false } = {}) {
  if (!state.user || !isCanvasConnected() || state.canvasSyncing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!silent) showToast('You are offline — Canvas will sync when reconnected.');
    return;
  }
  const uid = state.user.uid;
  const conn = state.canvasConn;
  const effectiveProxy = getCanvasProxyUrl();
  if (!effectiveProxy) {
    const msg = 'Canvas sync proxy URL is not configured yet.';
    state.canvasSyncError = msg;
    if (!silent) showToast(msg);
    render();
    return;
  }

  state.canvasSyncing = true;
  state.canvasSyncError = null;
  render();

  let syncedSnapshot = null;
  let updatedConn = null;

  try {
    syncedSnapshot = await withFirestoreTimeout(
      conn.accessToken
        ? fetchCanvasSnapshot({
            schoolHost: conn.schoolHost,
            accessToken: conn.accessToken,
            proxyUrl: effectiveProxy,
            skipUserProfile: Boolean(conn.studentName),
            getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
          })
        : fetchCanvasIcsViaProxy({
            icsFeedUrl: conn.icsFeedUrl,
            proxyUrl: effectiveProxy,
            getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
          }),
      22000,
      'Canvas sync'
    );

    if (!state.user || state.user.uid !== uid) return;

    applyCanvasSnapshotLocally(uid, syncedSnapshot);
    updatedConn = {
      ...conn,
      proxyUrl: '',
      schoolHost: syncedSnapshot.schoolHost || conn.schoolHost,
      studentName: syncedSnapshot.studentName || conn.studentName || '',
      lastSyncMillis: Date.now(),
      autoSyncEnabled: true
    };
    state.canvasConn = updatedConn;
    state.canvasSyncError = null;
    saveCanvasConnection(updatedConn, uid);

    if (!silent) {
      const annCount = Array.isArray(syncedSnapshot.announcements) ? syncedSnapshot.announcements.length : 0;
      showToast(
        annCount > 0
          ? `Synced ${syncedSnapshot.courses.length} courses, ${syncedSnapshot.items.length} deadlines & ${annCount} announcements`
          : `Synced ${syncedSnapshot.courses.length} courses & ${syncedSnapshot.items.length} deadlines`
      );
    }
  } catch (err) {
    const msg = err?.message || 'Canvas sync failed. Check your connection and try again.';
    state.canvasSyncError = msg;
    if (!silent) showToast(msg);
  } finally {
    state.canvasSyncing = false;
    render();
  }

  // Mirror to Firestore asynchronously in the background so Canvas sync finishes immediately
  if (syncedSnapshot && updatedConn && state.user?.uid === uid) {
    pendingCloudCanvasMirror = { uid, snapshot: syncedSnapshot, conn: updatedConn };
    flushPendingCanvasCloudMirror({ showFeedback: false });
  }
}

async function handleConnectAndSyncCanvas({ mode, schoolHost, accessToken, icsFeedUrl, sessionOnly = false }) {
  if (!state.user) throw new Error('Sign in with Google first to sync Canvas.');
  const uid = state.user.uid;
  const effectiveProxy = getCanvasProxyUrl();
  if (!effectiveProxy) {
    throw new Error('Canvas proxy URL is required for automatic browser sync.');
  }

  const snapshot = await withFirestoreTimeout(
    mode === 'token'
      ? fetchCanvasSnapshot({
          schoolHost,
          accessToken,
          proxyUrl: effectiveProxy,
          skipUserProfile: false,
          getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
        })
      : fetchCanvasIcsViaProxy({
          icsFeedUrl,
          proxyUrl: effectiveProxy,
          getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
        }),
    22000,
    'Canvas connection'
  );

  applyCanvasSnapshotLocally(uid, snapshot, { resetLocalDone: true });

  const nextConn = {
    schoolHost: snapshot.schoolHost || schoolHost || '',
    accessToken: mode === 'token' ? accessToken : '',
    icsFeedUrl: mode === 'ics' ? icsFeedUrl : '',
    proxyUrl: '',
    studentName: snapshot.studentName || '',
    lastSyncMillis: Date.now(),
    autoSyncEnabled: true,
    sessionOnly: Boolean(sessionOnly)
  };
  state.canvasConn = nextConn;
  state.cloudCanvasLoaded = true;
  state.canvasSyncError = null;
  saveCanvasConnection(nextConn, uid);
  startCanvasAutoSyncLoop({ triggerIfStale: false });
  showToast(
    sessionOnly
      ? `Canvas connected (session-only) · Synced ${snapshot.courses.length} courses & ${snapshot.items.length} deadlines`
      : `Canvas connected! Synced ${snapshot.courses.length} courses & ${snapshot.items.length} deadlines`
  );
  render();

  const replaceSnapshot = {
    ...snapshot,
    meta: {
      ...(snapshot.meta || {}),
      canPruneCourses: true,
      canPruneItems: true,
      forcePruneCourses: true,
      forcePruneItems: true
    }
  };
  pendingCloudCanvasMirror = { uid, snapshot: replaceSnapshot, conn: nextConn };
  flushPendingCanvasCloudMirror({ showFeedback: false });
}

async function handleImportIcsSnapshot(snapshot) {
  if (!state.user) throw new Error('Sign in with Google first to import deadlines.');
  const uid = state.user.uid;
  applyCanvasSnapshotLocally(uid, snapshot);
  showToast(`Imported ${snapshot.items.length} deadlines from .ics file`);
  render();
  pendingCloudCanvasMirror = { uid, snapshot, conn: state.canvasConn };
  flushPendingCanvasCloudMirror({ showFeedback: false });
}

async function handleDisconnectCanvas() {
  const uid = state.user?.uid;
  stopCanvasAutoSyncLoop();
  clearCanvasConnection(uid);
  saveHiddenDueCourseIds(uid, new Set());
  state.dueCourseId = null;
  state.canvasConn = null;
  state.canvasSyncError = null;
  if (uid) {
    await deleteCanvasIntegrationCloud(uid);
  }
  showToast('Canvas auto-sync disconnected');
  render();
}

function requestToggleItem(item) {
  if (!state.user || !item?.docId) return;
  if (isItemDone(item)) {
    executeToggleItem(item);
    return;
  }
  openModal({
    type: 'confirmDone',
    title: 'Mark as done?',
    message: `Mark "${item.title || 'this assignment'}" as done? You can undo right after or mark it as due again anytime.`,
    confirmLabel: 'Mark Done',
    onConfirm: () => executeToggleItem(item)
  });
}

async function executeToggleItem(item) {
  if (!state.user || !item?.docId) return;
  const uid = state.user.uid;
  const targetDocIds = item._duplicateDocIds?.length ? item._duplicateDocIds : [item.docId];
  const cloudDocIds = targetDocIds.filter((id) => id && !String(id).startsWith('local_'));
  const prevState = {
    localCompleted: Boolean(item.localCompleted),
    canvasSubmitted: Boolean(item.canvasSubmitted),
    canvasGraded: Boolean(item.canvasGraded)
  };
  const markAsDue = isItemDone(item);
  const nextState = markAsDue
    ? { localCompleted: false, canvasSubmitted: false, canvasGraded: false }
    : { localCompleted: true, canvasSubmitted: prevState.canvasSubmitted, canvasGraded: prevState.canvasGraded };

  const applyLocalStatus = (patch) => {
    const idSet = new Set(targetDocIds);
    state.items = state.items.map((it) => (idSet.has(it.docId) ? { ...it, ...patch } : it));
    saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
    render();
  };

  try {
    applyLocalStatus(nextState);
    if (cloudDocIds.length) {
      await updateAcademicItemStatus(uid, cloudDocIds, nextState);
    }
    showToast(markAsDue ? 'Marked as due' : 'Marked as done', {
      actionLabel: 'Undo',
      onAction: async () => {
        try {
          applyLocalStatus(prevState);
          if (cloudDocIds.length) {
            await updateAcademicItemStatus(uid, cloudDocIds, prevState);
          }
          showToast('Undone');
        } catch (err) {
          showToast(err?.message || 'Could not undo');
        }
      }
    });
  } catch (err) {
    applyLocalStatus(prevState);
    showToast(err?.message || 'Could not update assignment');
  }
}

function requestToggleNote(note) {
  if (!state.user || !note?.docId) return;
  if (note.completed) {
    executeToggleNote(note);
    return;
  }
  openModal({
    type: 'confirmDone',
    title: 'Mark as done?',
    message: `Mark "${note.title || 'this note'}" as done? You can undo right after or mark it as due again anytime.`,
    confirmLabel: 'Mark Done',
    onConfirm: () => executeToggleNote(note)
  });
}

async function executeToggleNote(note) {
  if (!state.user || !note?.docId) return;
  const prevDone = Boolean(note.completed);
  try {
    await toggleNoteFieldCloud(state.user.uid, note, 'completed', !prevDone);
    showToast(prevDone ? 'Marked as due' : 'Marked as done', {
      actionLabel: 'Undo',
      onAction: async () => {
        try {
          await toggleNoteFieldCloud(state.user.uid, note, 'completed', prevDone);
          showToast('Undone');
        } catch (err) {
          showToast(err?.message || 'Could not undo');
        }
      }
    });
  } catch (err) {
    showToast(err?.message || 'Could not update note');
  }
}

function requestDeleteNote(note) {
  if (!state.user || !note?.docId) return;
  openModal({
    type: 'confirmDone',
    title: 'Delete note?',
    message: `Permanently delete "${note.title || 'Untitled Note'}"? This cannot be undone.`,
    confirmLabel: 'Delete',
    onConfirm: async () => {
      try {
        await deletePersonalNoteCloud(state.user.uid, note.docId);
        if (state.detailNoteDocId === note.docId) {
          state.detailNoteDocId = null;
        }
        showToast('Note deleted');
        render();
      } catch (err) {
        showToast(err?.message || 'Could not delete note');
      }
    }
  });
}

function makeMsgId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function geminiChatsCacheKey(uid) {
  return `duetoday_gemini_chats_v1_${uid || 'anon'}`;
}

function loadCachedGeminiChats(uid) {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(geminiChatsCacheKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedGeminiChats(uid, chats) {
  if (!uid) return;
  try {
    localStorage.setItem(geminiChatsCacheKey(uid), JSON.stringify((chats || []).slice(0, 60)));
  } catch {
    // Ignore storage quota warnings
  }
}

function makeGeminiChatId() {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateGeminiChatTitle(messages, fallback = 'New Chat') {
  const firstUser = (messages || []).find((m) => m.role === 'user' && (m.text || '').trim());
  const source = (firstUser?.text || (messages || []).find((m) => (m.text || '').trim())?.text || fallback || 'New Chat')
    .replace(/\r?\n+/g, ' ')
    .replace(/^[#\-*•>\s]+/, '')
    .replace(/[*_`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!source) return 'New Chat';
  return source.length > 56 ? `${source.slice(0, 55).trim()}…` : source;
}

function generateGeminiChatPreview(messages) {
  const candidates = (messages || []).filter((m) => !m.isStreaming && !m.isError && (m.text || '').trim());
  const last = candidates[candidates.length - 1];
  if (!last) return '';
  const cleaned = String(last.text || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 140 ? `${cleaned.slice(0, 139).trim()}…` : cleaned;
}

function encodeGeminiMessagesJson(messages) {
  const persistable = (messages || [])
    .filter((m) => !m.isStreaming && !m.isError && ((m.text || '').trim() || (m.attachments && m.attachments.length)))
    .slice(-200)
    .map((m) => {
      const entry = {
        id: String(m.id || makeMsgId(m.role === 'user' ? 'user' : 'ai')),
        role: m.role === 'user' ? 'user' : 'assistant',
        text: String(m.text || '')
      };
      if (m.savedAsNote) entry.savedAsNote = true;
      if (Array.isArray(m.attachments) && m.attachments.length) {
        entry.attachments = m.attachments.slice(0, 5).map((att) => ({
          name: String(att.name || 'Attachment').slice(0, 120),
          badge: String(att.badge || (att.previewUrl || att.kind === 'image' ? 'IMG' : 'FILE')).slice(0, 12),
          mimeType: String(att.mimeType || '').slice(0, 80)
        }));
      }
      if (Array.isArray(m.webSources) && m.webSources.length) {
        entry.webSources = m.webSources.slice(0, 8).map((src) => ({
          title: String(src.title || 'Web source').slice(0, 80),
          uri: String(src.uri || '').slice(0, 400)
        }));
      }
      if (Array.isArray(m.searchQueries) && m.searchQueries.length) {
        entry.searchQueries = m.searchQueries.slice(0, 4).map((q) => String(q || '').slice(0, 120));
      }
      return entry;
    });

  let working = persistable;
  let json = JSON.stringify(working);
  while (json.length > 190000 && working.length > 1) {
    working = working.slice(1);
    json = JSON.stringify(working);
  }
  if (json.length > 190000 && working.length === 1) {
    working = [{ ...working[0], text: working[0].text.slice(0, 180000) }];
    json = JSON.stringify(working);
  }
  return { messagesJson: json, messageCount: working.length };
}

function decodeGeminiMessagesJson(rawJson) {
  if (!rawJson || typeof rawJson !== 'string') return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => m && typeof m === 'object')
      .map((m, idx) => ({
        id: String(m.id || `msg_${idx}_${Date.now()}`),
        role: m.role === 'user' ? 'user' : 'assistant',
        text: String(m.text || ''),
        isStreaming: false,
        isError: false,
        savedAsNote: Boolean(m.savedAsNote),
        attachments: Array.isArray(m.attachments)
          ? m.attachments.map((att, aIdx) => ({
              id: `att_${idx}_${aIdx}`,
              name: String(att.name || 'Attachment'),
              badge: String(att.badge || 'FILE'),
              mimeType: String(att.mimeType || '')
            }))
          : [],
        webSources: Array.isArray(m.webSources)
          ? m.webSources
              .filter((s) => s && typeof s.uri === 'string' && /^https?:\/\//i.test(s.uri))
              .slice(0, 8)
              .map((s) => ({ title: String(s.title || 'Web source').slice(0, 80), uri: String(s.uri) }))
          : [],
        searchQueries: Array.isArray(m.searchQueries)
          ? m.searchQueries.map((q) => String(q || '').trim()).filter(Boolean).slice(0, 4)
          : []
      }));
  } catch {
    return [];
  }
}

function persistActiveGeminiChat({ titleOverride = '' } = {}) {
  const uid = state.user?.uid;
  const { messagesJson, messageCount } = encodeGeminiMessagesJson(state.geminiMessages);
  if (messageCount === 0) return;

  const nowMs = Date.now();
  const chatId = state.activeGeminiChatId || makeGeminiChatId();
  const existing = state.geminiChats.find((c) => (c.chatId || c.docId) === chatId);
  const resolvedTitle = (
    String(titleOverride || '').trim() ||
    existing?.title?.trim() ||
    String(state.activeGeminiChatTitle || '').trim() ||
    generateGeminiChatTitle(state.geminiMessages)
  ).slice(0, 160);

  const record = {
    docId: chatId,
    chatId,
    userId: uid || '',
    title: resolvedTitle || 'New Chat',
    preview: generateGeminiChatPreview(state.geminiMessages),
    messagesJson,
    messageCount,
    createdAtMillis: Number(existing?.createdAtMillis || nowMs),
    updatedAtMillis: nowMs
  };

  state.activeGeminiChatId = chatId;
  state.activeGeminiChatTitle = record.title;
  state.geminiChats = [
    record,
    ...state.geminiChats.filter((c) => (c.chatId || c.docId) !== chatId)
  ].sort((a, b) => Number(b.updatedAtMillis || 0) - Number(a.updatedAtMillis || 0));

  if (uid) {
    saveCachedGeminiChats(uid, state.geminiChats);
    saveGeminiChatCloud(uid, record).catch((err) => {
      console.warn('Could not sync Gemini chat to cloud:', err?.message || err);
    });
  }
}

function handleNewGeminiChat() {
  if (state.geminiStreaming) return;
  state.activeGeminiChatId = null;
  state.activeGeminiChatTitle = '';
  state.geminiMessages = [];
  state.geminiDraft = '';
  state.geminiAttachments = [];
  if (window.innerWidth < 980) {
    state.geminiHistoryOpen = false;
  }
  pendingFocusGeminiInput = true;
  render();
}

function handleSelectSavedGeminiChat(chatId) {
  if (state.geminiStreaming || !chatId) return;
  const target = state.geminiChats.find((c) => (c.chatId || c.docId) === chatId);
  if (!target) return;
  state.activeGeminiChatId = target.chatId || target.docId;
  state.activeGeminiChatTitle = (target.title || '').trim() || 'New Chat';
  state.geminiMessages = decodeGeminiMessagesJson(target.messagesJson);
  state.geminiDraft = '';
  state.geminiAttachments = [];
  if (window.innerWidth < 980) {
    state.geminiHistoryOpen = false;
  }
  render();
}

async function handleRenameSavedGeminiChat(chatId, nextTitle) {
  if (!chatId) return;
  const cleanTitle = String(nextTitle || '').trim().slice(0, 160);
  if (!cleanTitle) return;
  const target = state.geminiChats.find((c) => (c.chatId || c.docId) === chatId);
  if (!target) return;

  const updated = {
    ...target,
    title: cleanTitle,
    updatedAtMillis: Date.now()
  };

  state.geminiChats = [
    updated,
    ...state.geminiChats.filter((c) => (c.chatId || c.docId) !== chatId)
  ].sort((a, b) => Number(b.updatedAtMillis || 0) - Number(a.updatedAtMillis || 0));

  if (state.activeGeminiChatId === chatId) {
    state.activeGeminiChatTitle = cleanTitle;
  }

  const uid = state.user?.uid;
  if (uid) {
    saveCachedGeminiChats(uid, state.geminiChats);
    try {
      await saveGeminiChatCloud(uid, updated);
    } catch (err) {
      console.warn('Could not rename Gemini chat in cloud:', err?.message || err);
    }
  }
  showToast('Chat renamed');
  render();
}

async function handleDeleteSavedGeminiChat(chatId) {
  if (!chatId || state.geminiStreaming) return;
  state.geminiChats = state.geminiChats.filter((c) => (c.chatId || c.docId) !== chatId);
  if (state.activeGeminiChatId === chatId) {
    state.activeGeminiChatId = null;
    state.activeGeminiChatTitle = '';
    state.geminiMessages = [];
    state.geminiDraft = '';
    state.geminiAttachments = [];
  }
  const uid = state.user?.uid;
  if (uid) {
    saveCachedGeminiChats(uid, state.geminiChats);
    try {
      await deleteGeminiChatCloud(uid, chatId);
    } catch (err) {
      console.warn('Could not delete Gemini chat from cloud:', err?.message || err);
    }
  }
  showToast('Chat deleted');
  render();
}

let lastAdminAlertedReceiptTs = 0;

function countAdminAttentionRequests(requests) {
  return (requests || []).filter((r) => {
    const st = String(r?.status || '').toUpperCase();
    return st === 'PENDING' || (st === 'AUTO_APPROVED' && Boolean(r?.needsAdminReview));
  }).length;
}

async function refreshAdminAiRequests({ silent = false } = {}) {
  if (!isAdminUser(state.user)) return;
  state.adminAiLoading = true;
  state.adminAiError = '';
  if (state.modal?.type === 'adminAi') renderModal();
  try {
    state.adminAiRequests = await fetchAllAiPaymentRequestsAdmin();
    state.adminNeedsEmailVerification = false;
    state.adminVerificationEmailSent = false;
    if (silent) {
      const attention = (state.adminAiRequests || []).filter((r) => {
        const st = String(r?.status || '').toUpperCase();
        return st === 'PENDING' || (st === 'AUTO_APPROVED' && Boolean(r?.needsAdminReview));
      });
      const newestTs = attention.reduce(
        (mx, r) => Math.max(mx, Number(r?.updatedAtMillis || r?.createdAtMillis || 0)),
        0
      );
      if (attention.length > 0 && newestTs > lastAdminAlertedReceiptTs) {
        lastAdminAlertedReceiptTs = newestTs;
        const autoCnt = attention.filter((r) => String(r?.status || '').toUpperCase() === 'AUTO_APPROVED').length;
        const pendCnt = attention.filter((r) => String(r?.status || '').toUpperCase() === 'PENDING').length;
        const msg =
          autoCnt > 0 && pendCnt > 0
            ? `AlipayHK Admin: ${autoCnt} auto-unlocked receipt(s) & ${pendCnt} pending to check.`
            : autoCnt > 0
              ? `AlipayHK Admin: ${autoCnt} auto-unlocked receipt(s) ready for review.`
              : `AlipayHK Admin: ${pendCnt} payment request(s) waiting for review.`;
        showToast(msg);
      }
    }
  } catch (err) {
    state.adminNeedsEmailVerification = err?.code === 'ADMIN_EMAIL_UNVERIFIED';
    state.adminAiError = err?.message || 'Could not load student payment requests.';
    if (!silent) showToast(state.adminAiError);
  } finally {
    state.adminAiLoading = false;
    render();
    if (state.modal?.type === 'adminAi') renderModal();
  }
}

async function handleSendAdminVerificationEmail() {
  try {
    await sendAdminVerificationEmailCloud();
    state.adminVerificationEmailSent = true;
    showToast('Verification email sent! Check your inbox, then click I Verified.');
    if (state.modal?.type === 'adminAi') renderModal();
  } catch (err) {
    showToast(err?.message || 'Could not send verification email.');
  }
}

async function refreshAdminPresence({ silent = false } = {}) {
  if (!isAdminUser(state.user)) return;
  state.adminPresenceLoading = true;
  state.adminPresenceError = '';
  if (state.modal?.type === 'adminAi') renderModal();
  try {
    state.adminPresenceUsers = await fetchAllUserPresenceAdmin();
    state.adminNeedsEmailVerification = false;
    state.adminVerificationEmailSent = false;
  } catch (err) {
    if (err?.code === 'ADMIN_EMAIL_UNVERIFIED') {
      state.adminNeedsEmailVerification = true;
      state.adminAiError = err?.message || state.adminAiError;
    }
    state.adminPresenceError = err?.message || 'Could not load active users.';
    if (!silent) showToast(state.adminPresenceError);
  } finally {
    state.adminPresenceLoading = false;
    render();
    if (state.modal?.type === 'adminAi') renderModal();
  }
}

async function refreshAdminPanel({ silent = false } = {}) {
  if (!isAdminUser(state.user)) return;
  await Promise.allSettled([
    refreshAdminAiRequests({ silent }),
    refreshAdminPresence({ silent: true })
  ]);
}

function openAdminAiModal() {
  if (!isAdminUser(state.user)) return;
  openModal({ type: 'adminAi' });
  refreshAdminPanel({ silent: false });
}

async function handleSubmitAiPaymentRequest({
  requestedPlan,
  alipayNote,
  alipayPhone,
  receiptImageBase64 = '',
  receiptHash = '',
  aiVerified = false,
  aiSummary = '',
  aiExtractedAmountHkd = 0
}) {
  if (!state.user) return;
  await submitAiPaymentRequestCloud(state.user, {
    requestedPlan,
    alipayNote,
    alipayPhone,
    receiptImageBase64,
    receiptHash,
    aiVerified,
    aiSummary,
    aiExtractedAmountHkd
  });
  const labelMap = {
    BUNDLE_ALL: 'All-in-One Bundle (HK$50 · 80N + 100H + 100F)',
    NEON: 'Neon 4 (HK$20 · 50 req / 30d)',
    HYDROGEN: 'Hydrogen 4 (HK$15 · 100 req / 30d)',
    FLASH_38: 'Flash 3.8 (HK$8 · 100 req / 30d)',
    TOPUP_100: '+100 Requests Top-Up (HK$5 · Flash / Hydrogen)'
  };
  const label = labelMap[requestedPlan] || 'All-in-One Bundle (HK$50)';
  showToast(`Payment request sent for ${label}! Waiting for admin review.`);
  render();
}

async function handleAutoUnlockWithReceipt({
  requestedPlan,
  alipayNote,
  alipayPhone,
  verification
}) {
  if (!state.user) return;
  const updatedSub = await submitAutoVerifiedAiPaymentCloud(state.user, {
    requestedPlan,
    alipayNote,
    alipayPhone,
    receiptImageBase64: verification.previewBase64DataUrl,
    receiptHash: verification.receiptHash,
    aiSummary: verification.summary,
    aiExtractedAmountHkd: verification.extractedAmountHkd
  });
  state.aiSubscription = updatedSub;
  state.geminiTopUpOpen = false;
  state.geminiPaywallPreselect = null;
  const labelMap = {
    BUNDLE_ALL: 'All-in-One Bundle',
    NEON: 'Neon 4',
    HYDROGEN: 'Hydrogen 4',
    FLASH_38: 'Flash 3.8',
    TOPUP_100: '+100 Requests Top-Up'
  };
  showToast(`Receipt verified! ${labelMap[requestedPlan] || 'Gemini Study Helper'} unlocked immediately.`);
  render();
}

async function runGeminiTurn(priorMessages, userPrompt, attachments) {
  const access = evaluateAiAccess(state.user, state.aiSubscription);
  if (!access.canChat) {
    state.geminiTopUpOpen = true;
    showToast(
      access.reason === 'quota_reached'
        ? 'Active request limit reached. Add a model pack or top up via AlipayHK to continue.'
        : 'All 100 free Gemini 3.5 Lite requests used. Upgrade to a paid Gemini pack to keep chatting.'
    );
    render();
    return;
  }

  const effectiveAttachments = access.hasPaidOrAdminAccess
    ? attachments
    : (attachments || []).filter((a) => Boolean(a?.previewUrl) || a?.kind === 'image');

  const assistantId = makeMsgId('ai');
  const assistantPlaceholder = {
    id: assistantId,
    role: 'assistant',
    text: '',
    isStreaming: true,
    isError: false,
    savedAsNote: false
  };

  state.geminiStreaming = true;
  state.geminiMessages = [...state.geminiMessages, assistantPlaceholder];
  render();

  try {
    const { text: finalReply, usedModel, webSources, searchQueries } = await streamStudyReply({
      state,
      priorMessages,
      userPrompt,
      attachments: effectiveAttachments,
      aiAccess: access,
      preferredModel: state.selectedAiModel,
      sourceMode: state.selectedAiSourceMode,
      onStreamingText: (partialText) => {
        const target = state.geminiMessages.find((m) => m.id === assistantId);
        if (target) {
          target.text = partialText;
          target.isStreaming = true;
        }
        if (!updateStreamingMessageDom(assistantId, partialText)) {
          render();
        }
      }
    });

    state.geminiStreaming = false;
    const hasReply = Boolean(finalReply && finalReply.trim());
    state.geminiMessages = state.geminiMessages.map((m) => {
      if (m.id !== assistantId) return m;
      if (hasReply) {
        return {
          ...m,
          text: finalReply,
          isStreaming: false,
          isError: false,
          webSources: Array.isArray(webSources) ? webSources : [],
          searchQueries: Array.isArray(searchQueries) ? searchQueries : []
        };
      }
      return {
        ...m,
        text: 'Gemini returned an empty response. Please try again.',
        isStreaming: false,
        isError: true
      };
    });
    if (hasReply && !access.isAdmin && state.user?.uid) {
      try {
        if (usedModel === 'FREE_LITE' || !access.allowed) {
          const updatedSub = await consumeFreeLiteQuotaCloud(state.user, state.aiSubscription);
          if (updatedSub) {
            lastLocalQuotaCommitAtMs = Date.now();
            state.aiSubscription = updatedSub;
            screenAssist.syncModelState();
          }
        } else if (state.aiSubscription) {
          const updatedSub = await consumeAiRequestQuotaCloud(state.user.uid, state.aiSubscription, usedModel);
          if (updatedSub) {
            lastLocalQuotaCommitAtMs = Date.now();
            state.aiSubscription = updatedSub;
            screenAssist.syncModelState();
          }
        }
      } catch (quotaErr) {
        console.warn('Could not update AI request counter:', quotaErr?.message || quotaErr);
      }
    }
    persistActiveGeminiChat();
    render();
  } catch (err) {
    state.geminiStreaming = false;
    const rawMsg = err?.message || 'Could not reach Gemini right now. Please try again.';
    state.geminiMessages = state.geminiMessages.map((m) =>
      m.id === assistantId
        ? { ...m, text: rawMsg, isStreaming: false, isError: true }
        : m
    );
    persistActiveGeminiChat();
    render();
  }
}

async function handleSendGeminiPrompt(promptText) {
  if (state.geminiStreaming) return;
  const access = evaluateAiAccess(state.user, state.aiSubscription);
  if (!access.canChat) {
    state.geminiTopUpOpen = true;
    showToast(
      access.reason === 'quota_reached'
        ? 'Active request limit reached. Add a model pack or top up via AlipayHK to continue.'
        : 'All 100 free Gemini 3.5 Lite requests used. Upgrade via AlipayHK to keep chatting.'
    );
    render();
    return;
  }
  const cleanPrompt = String(promptText || '').trim();
  const rawAttachments = [...(state.geminiAttachments || [])];
  const attachments = access.hasPaidOrAdminAccess
    ? rawAttachments
    : rawAttachments.filter((a) => Boolean(a?.previewUrl) || a?.kind === 'image');
  if (!access.hasPaidOrAdminAccess && attachments.length < rawAttachments.length) {
    showToast('Free Gemini 3.5 Lite supports photos only. Upgrade to upload PDFs & other files.');
  }
  if (!cleanPrompt && !attachments.length) return;

  const priorMessages = [...state.geminiMessages];
  const allImages = attachments.length > 0 && attachments.every((a) => Boolean(a?.previewUrl) || a?.kind === 'image');
  const defaultAttachmentPrompt = allImages
    ? attachments.length > 1
      ? 'Please analyze these photos and help me with this work.'
      : 'Please analyze this photo and help me with this work.'
    : attachments.length > 1
      ? 'Please analyze these attached files and help me with this work.'
      : 'Please analyze this attached file and help me with this work.';
  const userMsg = {
    id: makeMsgId('user'),
    role: 'user',
    text: cleanPrompt || defaultAttachmentPrompt,
    attachments
  };

  state.geminiDraft = '';
  state.geminiAttachments = [];
  state.geminiMessages = [...priorMessages, userMsg];
  persistActiveGeminiChat();
  await runGeminiTurn(priorMessages, userMsg.text, attachments);
}

async function handleRetryGemini() {
  if (state.geminiStreaming) return;
  const access = evaluateAiAccess(state.user, state.aiSubscription);
  if (!access.canChat) {
    state.geminiTopUpOpen = true;
    render();
    return;
  }
  const lastUserIdx = [...state.geminiMessages].map((m) => m.role).lastIndexOf('user');
  if (lastUserIdx === -1) return;
  const lastUser = state.geminiMessages[lastUserIdx];
  const priorMessages = state.geminiMessages.slice(0, lastUserIdx);
  state.geminiMessages = [...priorMessages, lastUser];
  await runGeminiTurn(priorMessages, lastUser.text, lastUser.attachments || []);
}

async function handleSaveGeminiAsNote(msg) {
  if (!state.user || !msg?.text || msg.savedAsNote) return;
  const lines = msg.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const rawTitle = (lines[0] || 'Gemini Study Plan')
    .replace(/^[#\-*•\s]+/, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .slice(0, 80)
    .trim() || 'Gemini Study Plan';
  const cleanBody = msg.text.replace(/\*\*/g, '').trim().slice(0, 5000);

  try {
    await savePersonalNoteCloud(state.user.uid, {
      title: rawTitle,
      body: cleanBody,
      remindAtMillis: null,
      pinned: true,
      colorIndex: 0
    });
    state.geminiMessages = state.geminiMessages.map((m) =>
      m.id === msg.id ? { ...m, savedAsNote: true } : m
    );
    persistActiveGeminiChat();
    showToast('Saved Gemini plan to Notes');
    render();
  } catch (err) {
    showToast(err?.message || 'Could not save note');
  }
}

function handleAskGeminiAboutItem(item, course) {
  if (state.geminiStreaming) return;
  const cid = String(course?.courseId ?? course?.docId ?? item?.courseId ?? '').trim();
  const prompt = buildAssignmentHelpPrompt(item, course, Date.now(), {
    isGradeExcluded: Boolean(cid && state.excludedGradeCourseIds.has(cid))
  });
  state.activeGeminiChatId = null;
  state.activeGeminiChatTitle = item?.title ? String(item.title).trim().slice(0, 80) : '';
  state.geminiMessages = [];
  state.geminiDraft = '';
  state.geminiAttachments = [];
  openGeminiOverlay();
  handleSendGeminiPrompt(prompt);
}

function handleAskGeminiAboutAnnouncement(announcement) {
  if (state.geminiStreaming || !announcement) return;
  const prompt = buildAnnouncementHelpPrompt(announcement);
  state.activeGeminiChatId = null;
  state.activeGeminiChatTitle = announcement?.title ? String(announcement.title).trim().slice(0, 80) : 'Announcement';
  state.geminiMessages = [];
  state.geminiDraft = '';
  state.geminiAttachments = [];
  openGeminiOverlay();
  handleSendGeminiPrompt(prompt);
}

function handleAskGeminiAboutNote(note) {
  if (state.geminiStreaming || !note) return;
  const prompt = buildNoteHelpPrompt(note);
  state.activeGeminiChatId = null;
  state.activeGeminiChatTitle = note?.title ? String(note.title).trim().slice(0, 80) : 'Note';
  state.geminiMessages = [];
  state.geminiDraft = '';
  state.geminiAttachments = [];
  openGeminiOverlay();
  handleSendGeminiPrompt(prompt);
}

async function setAnnouncementReadState(announcement, nextRead) {
  if (!state.user || !announcement) return;
  const uid = state.user.uid;
  const key = announcement.announcementId || announcement.docId;
  state.announcements = state.announcements.map((a) =>
    (a.announcementId || a.docId) === key ? { ...a, read: Boolean(nextRead) } : a
  );
  saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
  render();
  if (announcement.docId && !String(announcement.docId).startsWith('local_')) {
    try {
      await updateAnnouncementReadCloud(uid, announcement.docId, Boolean(nextRead));
    } catch (err) {
      console.warn('Could not update announcement read state in cloud:', err?.message || err);
    }
  }
}

function openAnnouncementDetail(announcement) {
  if (!announcement) return;
  const nextAnn = announcement.read ? announcement : { ...announcement, read: true };
  if (!announcement.read) {
    setAnnouncementReadState(announcement, true);
  }
  openModal({ type: 'announcementDetail', announcement: nextAnn });
}

async function handleToggleAnnouncementRead(announcement) {
  if (!announcement) return;
  const nextRead = !announcement.read;
  await setAnnouncementReadState(announcement, nextRead);
  showToast(nextRead ? 'Marked as read' : 'Marked as unread');
}

async function handleMarkAllAnnouncementsRead() {
  if (!state.user) return;
  const uid = state.user.uid;
  const unreadDocIds = state.announcements
    .filter((a) => !a.read && a.docId && !String(a.docId).startsWith('local_'))
    .map((a) => a.docId);
  state.announcements = state.announcements.map((a) => ({ ...a, read: true }));
  saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
  render();
  if (unreadDocIds.length) {
    try {
      await markAllAnnouncementsReadCloud(uid, unreadDocIds);
    } catch (err) {
      console.warn('Could not mark all announcements read in cloud:', err?.message || err);
    }
  }
  showToast('All announcements marked read');
}

/* ---------- FOCUS TIMER CONTROLLER ---------- */

function focusUid() {
  return state.user?.uid || '';
}

function stopFocusTicker() {
  if (focusTickerInterval) {
    clearInterval(focusTickerInterval);
    focusTickerInterval = null;
  }
}

function startFocusTickerIfNeeded() {
  stopFocusTicker();
  if (!state.focus?.isRunning || !state.focus?.endAtMs) return;
  focusTickerInterval = setInterval(() => {
    const now = Date.now();
    const current = state.focus;
    if (!current.isRunning || !current.endAtMs) {
      stopFocusTicker();
      return;
    }
    const rem = Math.max(0, current.endAtMs - now);
    if (rem <= 0) {
      const res = completeFocusSessionIfDue(focusUid(), current, { nowMs: now });
      if (res) {
        onFocusPhaseCompleted(res);
      } else {
        stopFocusTicker();
      }
      return;
    }
    state.focus = { ...current, remainingMs: rem };
    updateFocusClockDom(state.focus);
  }, 250);
}

function reconcileFocusTimer() {
  const now = Date.now();
  const uid = focusUid();
  const loaded = loadFocusState(uid, now);
  if (loaded.isRunning && loaded.endAtMs && loaded.endAtMs <= now + 500) {
    const res = completeFocusSessionIfDue(uid, loaded, { nowMs: now });
    if (res) {
      onFocusPhaseCompleted(res);
      return;
    }
  }
  state.focus = loaded;
  if (loaded.isRunning) {
    startFocusTickerIfNeeded();
  } else {
    stopFocusTicker();
  }
}

function onFocusPhaseCompleted(res) {
  state.focus = res.nextState;
  if (res.nextState.soundEnabled) {
    playFocusChime();
  }
  if (res.nextState.isRunning && res.nextState.endAtMs) {
    startFocusTickerIfNeeded();
  } else {
    stopFocusTicker();
  }
  const msg = res.completedMode === 'focus'
    ? `Focus complete (${res.completedMinutes}m)! Ready for a break.`
    : 'Break complete — ready for another Focus block.';
  showToast(msg);
  render();
}

function handleSelectFocusMode(modeId) {
  const modeMeta = FOCUS_MODES[modeId];
  if (!modeMeta) return;
  const current = state.focus;
  if (current.mode === modeId && !current.isRunning) return;
  stopFocusTicker();
  const mins = modeId === 'short'
    ? current.shortBreakMinutes
    : modeId === 'long'
      ? current.longBreakMinutes
      : current.focusMinutes;
  const totalMs = mins * 60_000;
  state.focus = saveFocusState(focusUid(), {
    ...current,
    mode: modeId,
    totalDurationMs: totalMs,
    remainingMs: totalMs,
    endAtMs: null,
    isRunning: false
  });
  render();
}

function handleToggleFocusRun() {
  const now = Date.now();
  const current = state.focus;
  if (current.isRunning) {
    const remaining = current.endAtMs ? Math.max(0, current.endAtMs - now) : current.remainingMs;
    stopFocusTicker();
    state.focus = saveFocusState(focusUid(), {
      ...current,
      remainingMs: remaining,
      endAtMs: null,
      isRunning: false
    }, now);
    render();
    return;
  }

  const configuredMs = getConfiguredMinutes(current) * 60_000;
  const remaining = current.remainingMs >= 1000 ? current.remainingMs : configuredMs;
  const total = current.remainingMs >= 1000 && current.totalDurationMs >= remaining ? current.totalDurationMs : configuredMs;
  state.focus = saveFocusState(focusUid(), {
    ...current,
    totalDurationMs: total,
    remainingMs: remaining,
    endAtMs: now + remaining,
    isRunning: true
  }, now);
  startFocusTickerIfNeeded();
  render();
}

function handleResetFocus() {
  const current = state.focus;
  const freshMs = getConfiguredMinutes(current) * 60_000;
  stopFocusTicker();
  state.focus = saveFocusState(focusUid(), {
    ...current,
    totalDurationMs: freshMs,
    remainingMs: freshMs,
    endAtMs: null,
    isRunning: false
  });
  render();
}

function handleSkipFocusPhase() {
  stopFocusTicker();
  const res = completeFocusSessionIfDue(focusUid(), state.focus, { forceComplete: true });
  if (!res) return;
  state.focus = res.nextState;
  if (res.nextState.isRunning && res.nextState.endAtMs) {
    startFocusTickerIfNeeded();
  }
  showToast(
    res.completedMode === 'focus'
      ? `Logged ${res.completedMinutes}m focus session`
      : 'Skipped to focus session'
  );
  render();
}

function handleSelectFocusPreset(minutes) {
  const current = state.focus;
  const meta = FOCUS_MODES[current.mode] || FOCUS_MODES.focus;
  const clamped = Math.max(meta.min, Math.min(meta.max, Math.round(minutes)));
  const totalMs = clamped * 60_000;
  stopFocusTicker();
  const patch = current.mode === 'short'
    ? { shortBreakMinutes: clamped }
    : current.mode === 'long'
      ? { longBreakMinutes: clamped }
      : { focusMinutes: clamped };
  state.focus = saveFocusState(focusUid(), {
    ...current,
    ...patch,
    totalDurationMs: totalMs,
    remainingMs: totalMs,
    endAtMs: null,
    isRunning: false
  });
  render();
}

function handleAdjustFocusMinutes(delta) {
  handleSelectFocusPreset(getConfiguredMinutes(state.focus) + delta);
}

function handleLinkFocusItem(item) {
  const course = courseMapById().get(String(item.courseId ?? ''));
  state.focus = saveFocusState(focusUid(), {
    ...state.focus,
    linkedTaskId: `item:${item.docId}`,
    linkedTaskTitle: item.title || 'Untitled assignment',
    linkedCourseName: course?.name || item.courseName || ''
  });
  render();
}

function handleLinkFocusNote(note) {
  state.focus = saveFocusState(focusUid(), {
    ...state.focus,
    linkedTaskId: `note:${note.docId}`,
    linkedTaskTitle: note.title || 'Note',
    linkedCourseName: 'Note'
  });
  render();
}

function handleSetCustomFocusGoal(goalText) {
  const clean = String(goalText || '').trim().slice(0, 120);
  if (!clean) return;
  state.focus = saveFocusState(focusUid(), {
    ...state.focus,
    linkedTaskId: 'custom',
    linkedTaskTitle: clean,
    linkedCourseName: 'Custom Goal'
  });
  render();
}

function handleClearFocusGoal() {
  state.focus = saveFocusState(focusUid(), {
    ...state.focus,
    linkedTaskId: null,
    linkedTaskTitle: '',
    linkedCourseName: ''
  });
  render();
}

function handleToggleFocusSound(enabled) {
  state.focus = saveFocusState(focusUid(), { ...state.focus, soundEnabled: Boolean(enabled) });
  render();
}

function handleToggleFocusAutoBreak(enabled) {
  state.focus = saveFocusState(focusUid(), { ...state.focus, autoStartBreak: Boolean(enabled) });
  render();
}

function handleStartFocusForItem(item, course) {
  const now = Date.now();
  const current = state.focus;
  const durationMs = (current.focusMinutes || 25) * 60_000;
  stopFocusTicker();
  state.focus = saveFocusState(focusUid(), {
    ...current,
    mode: 'focus',
    totalDurationMs: durationMs,
    remainingMs: durationMs,
    endAtMs: now + durationMs,
    isRunning: true,
    linkedTaskId: `item:${item.docId}`,
    linkedTaskTitle: item.title || 'Untitled assignment',
    linkedCourseName: course?.name || item.courseName || ''
  }, now);
  startFocusTickerIfNeeded();
  showToast(`Started ${current.focusMinutes || 25}m focus for ${item.title || 'assignment'}`);
  navigateToTab('focus');
}

function handleStartFocusForNote(note) {
  if (!note) return;
  const now = Date.now();
  const current = state.focus;
  const durationMs = (current.focusMinutes || 25) * 60_000;
  stopFocusTicker();
  state.focus = saveFocusState(focusUid(), {
    ...current,
    mode: 'focus',
    totalDurationMs: durationMs,
    remainingMs: durationMs,
    endAtMs: now + durationMs,
    isRunning: true,
    linkedTaskId: `note:${note.docId}`,
    linkedTaskTitle: note.title || 'Untitled Note',
    linkedCourseName: 'Note'
  }, now);
  startFocusTickerIfNeeded();
  showToast(`Started ${current.focusMinutes || 25}m focus for ${note.title || 'note'}`);
  navigateToTab('focus');
}

function appendNodes(parent, ...nodes) {
  for (const node of nodes) {
    if (node instanceof Node) {
      parent.appendChild(node);
    }
  }
}

function courseMapById() {
  const map = new Map();
  for (const c of state.courses) {
    const id = c.courseId ?? c.docId;
    if (id != null && id !== '') map.set(String(id), c);
  }
  return map;
}

function createBootScreenNode(labelText = 'Loading DueToday…') {
  const ns = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  };

  const svg = svgEl('svg', {
    class: 'boot-logo-svg',
    viewBox: '0 0 512 512',
    role: 'img',
    'aria-label': 'DueToday'
  });

  const defs = svgEl('defs');
  const addLinear = (id, x1, y1, x2, y2, stops) => {
    const g = svgEl('linearGradient', { id, x1, y1, x2, y2 });
    for (const [offset, color, opacity] of stops) {
      g.appendChild(svgEl('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
    }
    defs.appendChild(g);
  };

  addLinear('bootGlassCore', '15%', '10%', '85%', '95%', [
    ['0%', '#4A4A58', '0.92'],
    ['42%', '#14141C', '0.96'],
    ['82%', '#282834', '0.94'],
    ['100%', '#EAEAF4', '0.95']
  ]);
  addLinear('bootCrystalRim', '0%', '0%', '100%', '100%', [
    ['0%', '#FFFFFF', '0.95'],
    ['40%', '#B8B8C8', '0.72'],
    ['72%', '#FFFFFF', '0.96'],
    ['100%', '#FFFFFF', '1']
  ]);
  addLinear('bootTopSpec', '0%', '0%', '0%', '100%', [
    ['0%', '#FFFFFF', '0.88'],
    ['65%', '#FFFFFF', '0.12'],
    ['100%', '#FFFFFF', '0']
  ]);

  const caustic = svgEl('radialGradient', { id: 'bootCausticGlow', cx: '43%', cy: '76%', r: '36%' });
  for (const [offset, color, opacity] of [
    ['0%', '#FFFFFF', '0.85'],
    ['45%', '#FFFFFF', '0.22'],
    ['100%', '#FFFFFF', '0']
  ]) {
    caustic.appendChild(svgEl('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
  }
  defs.appendChild(caustic);

  const filter = svgEl('filter', {
    id: 'bootOpticBloom',
    x: '-24%',
    y: '-24%',
    width: '148%',
    height: '148%'
  });
  filter.appendChild(
    svgEl('feDropShadow', {
      dx: '0',
      dy: '14',
      stdDeviation: '16',
      'flood-color': '#FFFFFF',
      'flood-opacity': '0.34'
    })
  );
  defs.appendChild(filter);
  svg.appendChild(defs);

  svg.appendChild(
    svgEl('ellipse', {
      class: 'boot-caustic-ellipse',
      cx: '220',
      cy: '396',
      rx: '112',
      ry: '38',
      fill: 'url(#bootCausticGlow)'
    })
  );

  const paths = [
    {
      class: 'boot-check-shadow',
      d: 'M114 274 L214 374 L402 152',
      stroke: '#08080C',
      'stroke-opacity': '0.55',
      'stroke-width': '112'
    },
    {
      class: 'boot-check-rim',
      d: 'M114 274 L214 374 L402 152',
      stroke: 'url(#bootCrystalRim)',
      'stroke-width': '102',
      filter: 'url(#bootOpticBloom)'
    },
    {
      class: 'boot-check-core',
      d: 'M114 274 L214 374 L402 152',
      stroke: 'url(#bootGlassCore)',
      'stroke-width': '80'
    },
    {
      class: 'boot-check-spec',
      d: 'M106 258 L214 358 L392 142',
      stroke: 'url(#bootTopSpec)',
      'stroke-width': '18'
    },
    {
      class: 'boot-check-bottom',
      d: 'M138 308 L214 384 L388 182',
      stroke: '#FFFFFF',
      'stroke-opacity': '0.82',
      'stroke-width': '10'
    },
    {
      class: 'boot-check-shimmer',
      d: 'M114 274 L214 374 L402 152',
      stroke: '#FFFFFF',
      'stroke-opacity': '0.9',
      'stroke-width': '22'
    }
  ];

  for (const p of paths) {
    svg.appendChild(
      svgEl('path', {
        ...p,
        pathLength: '100',
        fill: 'none',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    );
  }

  return el(
    'div',
    { className: 'boot-screen', 'aria-live': 'polite' },
    el(
      'div',
      { className: 'boot-brand' },
      el('div', { className: 'boot-aura', 'aria-hidden': 'true' }),
      el('div', { className: 'boot-orbit', 'aria-hidden': 'true' }),
      el('div', { className: 'boot-logo-stage' }, svg)
    ),
    el('p', { className: 'boot-label' }, labelText)
  );
}

function render() {
  if (!appRoot) return;
  const prevMain = appRoot.querySelector('.workspace-main');
  const prevMainScrollTop = prevMain ? prevMain.scrollTop : 0;
  const navAnim = pendingNavAnim;
  pendingNavAnim = null;

  const activeEl = document.activeElement;
  const restoreDueSearch =
    activeEl &&
    activeEl.tagName === 'INPUT' &&
    activeEl.type === 'search' &&
    state.activeTab === 'due' &&
    !state.geminiOpen;
  const restoreGeminiInput =
    activeEl &&
    activeEl.tagName === 'TEXTAREA' &&
    activeEl.classList.contains('ai-composer-input') &&
    state.geminiOpen;
  const selStart = (restoreDueSearch || restoreGeminiInput) ? activeEl.selectionStart : null;
  const selEnd = (restoreDueSearch || restoreGeminiInput) ? activeEl.selectionEnd : null;

  dueAttentionHost = null;
  dueCourseHost = null;
  dueHiddenBannerHost = null;
  dueResultsHost = null;
  if (state.booting) {
    const existingBoot = appRoot.firstElementChild;
    if (existingBoot && existingBoot.classList?.contains('boot-screen')) {
      const labelEl = existingBoot.querySelector('.boot-label');
      if (labelEl) labelEl.textContent = 'Loading DueToday…';
      return;
    }
    appRoot.replaceChildren(createBootScreenNode('Loading DueToday…'));
    return;
  }

  appRoot.replaceChildren();

  if (state.showLanding || !state.user) {
    const animateEnter = !landingAnimDone;
    landingAnimDone = true;
    appRoot.appendChild(
      renderLandingHub({
        platform,
        user: state.user,
        firebaseReady: state.firebaseReady,
        authBusy: state.authBusy,
        authError: state.authError,
        buildInfo: state.buildInfo,
        theme: state.theme,
        animateEnter,
        onToggleTheme: toggleTheme,
        onSignIn: handleSignIn,
        onSignInEmail: () => {
          state.authError = null;
          openModal({ type: 'emailAuth' });
        },
        onOpenWorkspace: () => {
          pendingNavAnim = 'tab-fade';
          state.showLanding = false;
          render();
        },
        onOpenIosGuide: () => openModal({ type: 'ios' })
      })
    );
    notifyLiquidGlassLayout(state.theme);
    return;
  }

  appRoot.appendChild(renderWorkspaceShell(navAnim));

  const newMain = appRoot.querySelector('.workspace-main');
  if (newMain) {
    const switchedTab = navAnim === 'tab-next' || navAnim === 'tab-prev' || navAnim === 'tab-fade';
    newMain.scrollTop = switchedTab ? 0 : prevMainScrollTop;
  }

  const shouldFocusGeminiComposer = pendingFocusGeminiInput && state.geminiOpen && !state.geminiTopUpOpen && !state.modal;
  pendingFocusGeminiInput = false;

  const restoreTarget = restoreDueSearch
    ? appRoot.querySelector('input[type="search"]')
    : restoreGeminiInput
      ? appRoot.querySelector('textarea.ai-composer-input')
      : null;
  if (restoreTarget && !restoreTarget.disabled) {
    restoreTarget.focus();
    if (selStart != null && selEnd != null) {
      try {
        restoreTarget.setSelectionRange(selStart, selEnd);
      } catch {
        // Ignore unsupported selection APIs
      }
    }
  } else if (shouldFocusGeminiComposer) {
    const geminiTextarea = appRoot.querySelector('textarea.ai-composer-input');
    if (geminiTextarea && !geminiTextarea.disabled) {
      requestAnimationFrame(() => {
        try {
          geminiTextarea.focus({ preventScroll: true });
        } catch {
          geminiTextarea.focus();
        }
      });
    }
  }
  notifyLiquidGlassLayout(state.theme);
}

function staggerNode(node, idx, enabled) {
  if (enabled && node instanceof Element) {
    node.classList.add('anim-stagger');
    node.style.setProperty('--stagger-i', String(Math.min(idx, 8)));
  }
  return node;
}

let persistentDesktopRailSlider = null;

function getDesktopRailSliderTrack() {
  if (!persistentDesktopRailSlider) {
    const btnMap = new Map();
    let focusDot = null;
    let geminiDot = null;
    const track = el(
      'div',
      {
        className: 'rail-slider-track',
        role: 'tablist',
        'aria-orientation': 'vertical',
        'aria-label': 'Workspace navigation',
        dataset: {
          lgSliderId: 'desktop-rail-nav',
          lgSliderAxis: 'y'
        }
      },
      ...TABS.map((tab) => {
        const dot =
          tab.id === 'focus'
            ? el('span', { className: 'rail-dot', 'aria-label': 'Timer running', style: { display: 'none' } })
            : null;
        if (dot) focusDot = dot;
        const btn = el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': 'false',
            className: 'rail-btn',
            onClick: () => navigateToTab(tab.id)
          },
          icon(tab.icon, 19),
          el('span', { className: 'rail-btn-label' }, tab.label),
          dot
        );
        btnMap.set(tab.id, btn);
        return btn;
      }),
      (() => {
        geminiDot = el('span', {
          className: 'rail-dot',
          'aria-label': 'Gemini Live active',
          style: { display: 'none' }
        });
        const geminiBtn = el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': 'false',
            className: 'rail-btn rail-btn-ai',
            onClick: () => openGeminiOverlay({ autoFocus: !track.classList.contains('is-dragging') })
          },
          icon('sparkle', 19),
          el('span', { className: 'rail-btn-label' }, 'Ask Gemini'),
          geminiDot
        );
        btnMap.set('gemini', geminiBtn);
        return geminiBtn;
      })()
    );
    persistentDesktopRailSlider = { track, btnMap, focusDot, geminiDot };
  }

  const { track, btnMap, focusDot, geminiDot } = persistentDesktopRailSlider;
  track.classList.remove('is-inactive');
  for (const tab of TABS) {
    const btn = btnMap.get(tab.id);
    if (!btn) continue;
    const isActive = !state.geminiOpen && state.activeTab === tab.id;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  }
  const geminiBtn = btnMap.get('gemini');
  if (geminiBtn) {
    const isGeminiActive = Boolean(state.geminiOpen);
    geminiBtn.classList.toggle('active', isGeminiActive);
    geminiBtn.setAttribute('aria-selected', isGeminiActive ? 'true' : 'false');
  }
  if (focusDot) {
    focusDot.style.display = state.focus?.isRunning ? '' : 'none';
  }
  if (geminiDot) {
    geminiDot.style.display =
      screenAssistState.active || screenAssistState.pipOpen ? '' : 'none';
  }
  return track;
}

function renderWorkspaceShell(navAnim) {
  const railName = state.profile?.displayName || state.user?.displayName || 'DueToday Student';
  const railEmail = state.profile?.email || state.user?.email || '';
  const railInitial = (railName.trim()[0] || 'D').toUpperCase();

  const desktopRail = el(
    'aside',
    { className: 'desktop-rail', 'aria-label': 'Primary navigation' },
    el(
      'div',
      {},
      el(
        'div',
        { className: 'brand-lockup', style: { padding: '2px 6px' } },
        el('img', { src: './icons/icon.svg', alt: 'DueToday', className: 'brand-icon', width: '36', height: '36' }),
        el(
          'div',
          { className: 'brand-text' },
          el('span', { className: 'brand-name' }, 'DueToday'),
          el('span', { className: 'brand-tagline' }, 'Academic Planner')
        )
      ),
      el(
        'nav',
        { className: 'rail-nav-list' },
        el('span', { className: 'rail-section-label' }, 'Workspace'),
        getDesktopRailSliderTrack()
      )
    ),
    el(
      'div',
      { className: 'rail-footer' },
      el(
        'button',
        {
          type: 'button',
          className: 'rail-user-card',
          title: 'Open Account & Sync Settings',
          onClick: () => navigateToTab('account')
        },
        el('div', { className: 'rail-user-avatar' }, railInitial),
        el(
          'div',
          { className: 'rail-user-meta' },
          el('span', { className: 'rail-user-name' }, railName),
          railEmail ? el('span', { className: 'rail-user-email' }, railEmail) : null
        )
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'rail-btn',
          onClick: () => {
            if (pendingGeminiCloseTimer) {
              clearTimeout(pendingGeminiCloseTimer);
              pendingGeminiCloseTimer = null;
            }
            if (pendingNoteDetailCloseTimer) {
              clearTimeout(pendingNoteDetailCloseTimer);
              pendingNoteDetailCloseTimer = null;
            }
            if (pendingItemDetailCloseTimer) {
              clearTimeout(pendingItemDetailCloseTimer);
              pendingItemDetailCloseTimer = null;
            }
            landingAnimDone = false;
            state.geminiOpen = false;
            state.detailNoteDocId = null;
            clearDetailItemState();
            state.showLanding = true;
            render();
          }
        },
        icon('download', 18),
        'Get App / APK'
      ),
      el(
        'button',
        { type: 'button', className: 'rail-btn', onClick: toggleTheme },
        icon(state.theme === 'dark' ? 'sun' : 'moon', 18),
        state.theme === 'dark' ? 'Light Mode' : 'Dark Mode'
      )
    )
  );

  const stackAnimClass =
    navAnim === 'tab-next'
      ? ' anim-tab-next'
      : navAnim === 'tab-prev'
        ? ' anim-tab-prev'
        : navAnim === 'tab-fade'
          ? ' anim-tab-fade'
          : '';
  const shouldStagger = Boolean(stackAnimClass);
  const mainStack = el('div', { className: `workspace-stack${stackAnimClass}` });
  const main = el('main', { className: 'workspace-main' }, mainStack);
  if (state.syncError) {
    mainStack.appendChild(
      el(
        'div',
        { className: 'info-callout warn row-between', style: { gap: '10px', alignItems: 'center' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('strong', {}, 'Sync notice'),
          el('span', {}, state.syncError)
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            disabled: state.cloudSyncing,
            onClick: handleRetryCloudSync
          },
          state.cloudSyncing ? 'Syncing...' : 'Sync Cloud'
        )
      )
    );
  }

  if (state.activeTab === 'today') {
    renderTodayTab(mainStack, { shouldStagger });
  } else if (state.activeTab === 'classes') {
    renderClassesTab(mainStack, { shouldStagger, navAnim });
  } else if (state.activeTab === 'due') {
    renderDueTab(mainStack, { shouldStagger });
  } else if (state.activeTab === 'focus') {
    renderFocusTab(mainStack, {
      state,
      focusState: state.focus,
      shouldStagger,
      onSelectMode: handleSelectFocusMode,
      onToggleRun: handleToggleFocusRun,
      onReset: handleResetFocus,
      onSkipPhase: handleSkipFocusPhase,
      onSelectPreset: handleSelectFocusPreset,
      onAdjustMinutes: handleAdjustFocusMinutes,
      onLinkItem: handleLinkFocusItem,
      onLinkNote: handleLinkFocusNote,
      onSetCustomGoal: handleSetCustomFocusGoal,
      onClearGoal: handleClearFocusGoal,
      onToggleSound: handleToggleFocusSound,
      onToggleAutoBreak: handleToggleFocusAutoBreak
    });
  } else if (state.activeTab === 'notes') {
    renderNotesTab(mainStack, { shouldStagger });
  } else {
    renderAccountTab(mainStack, { shouldStagger });
  }

  const fab = renderMobileFab();

  const mobileNav = getLiquidGlassBottomNav({
    tabs: TABS,
    activeTab: state.activeTab,
    focusRunning: Boolean(state.focus?.isRunning),
    theme: state.theme,
    onSelectTab: navigateToTab,
    scrollContainer: main
  });

  let geminiOverlay = null;
  if (state.geminiOpen) {
    const aiAccess = evaluateAiAccess(state.user, state.aiSubscription);
    const adminPendingCount = aiAccess.isAdmin
      ? countAdminAttentionRequests(state.adminAiRequests)
      : 0;
    const inner = el('div', { className: 'gemini-overlay-inner' });
    renderGeminiTab(inner, {
      state,
      aiAvailable: isAiAvailable(),
      aiAccess,
      aiPaymentRequest: state.aiPaymentRequest,
      adminPendingCount,
      screenAssist: screenAssistState,
      screenAssistSupported: screenAssist.isSupported(),
      screenPipSupported: screenAssist.isPipSupported(),
      onBack: closeGeminiOverlay,
      onSendPrompt: handleSendGeminiPrompt,
      onRetry: handleRetryGemini,
      onClearChat: handleNewGeminiChat,
      onToggleHistory: (open) => {
        geminiHistoryToggledByUser = true;
        state.geminiHistoryOpen = Boolean(open);
        render();
      },
      onSelectChat: handleSelectSavedGeminiChat,
      onRenameChat: handleRenameSavedGeminiChat,
      onDeleteChat: handleDeleteSavedGeminiChat,
      onSaveAsNote: handleSaveGeminiAsNote,
      onDraftChange: (val) => {
        state.geminiDraft = val;
      },
      onAddAttachments: (added) => {
        const filtered = aiAccess.hasPaidOrAdminAccess
          ? added
          : (added || []).filter((a) => Boolean(a?.previewUrl) || a?.kind === 'image');
        if (!aiAccess.hasPaidOrAdminAccess && filtered.length < (added || []).length) {
          showToast('Free Gemini 3.5 Lite supports photos only. Upgrade to upload PDFs & other files.');
        }
        if (!filtered.length) return;
        state.geminiAttachments = [...state.geminiAttachments, ...filtered].slice(0, 5);
        render();
      },
      onRemoveAttachment: (id) => {
        state.geminiAttachments = state.geminiAttachments.filter((a) => a.id !== id);
        render();
      },
      onToggleScreenAssist: () => {
        if (!aiAccess.hasPaidOrAdminAccess) {
          showToast('Circle to Search / Live Screen requires a paid Gemini pack.');
          state.geminiTopUpOpen = true;
          render();
          return;
        }
        if (screenAssistState.active) {
          screenAssist.stop();
        } else {
          screenAssist.start();
        }
      },
      onOpenCircleOverlay: () => screenAssist.triggerCircleFromPopup({ fromPip: false }),
      onDelayedScreenSnap: () => screenAssist.startDelayedSnap(3),
      onScanScreenNow: () => screenAssist.scanNow({ fullScreen: true }),
      onCancelScreenSolve: () => screenAssist.cancelSolving(),
      onSelectScreenRegion: (cropRect) => screenAssist.selectCropRegion(cropRect),
      onSolveScreenRegion: (cropRect, customQuestion = '') =>
        screenAssist.scanNow({ cropRect, customQuestion }),
      onRefreshScreenSnapshot: () => screenAssist.refreshFullFrameSnapshot(),
      onSwitchScreen: () => screenAssist.switchScreen(),
      onOpenScreenPip: () => screenAssist.openFloatingWindow(),
      onSendScreenAnswerToChat: saveScreenAssistAnswerToChat,
      onSubmitPaymentRequest: handleSubmitAiPaymentRequest,
      onAutoUnlockWithReceipt: handleAutoUnlockWithReceipt,
      onOpenAdminAiModal: openAdminAiModal,
      showTopUpPaywall: Boolean(state.geminiTopUpOpen),
      paywallPreselectOption: state.geminiPaywallPreselect,
      onOpenTopUp: () => {
        state.geminiTopUpOpen = true;
        state.geminiPaywallPreselect = null;
        render();
      },
      onCloseTopUp: () => {
        state.geminiTopUpOpen = false;
        state.geminiPaywallPreselect = null;
        render();
      },
      selectedModel: state.selectedAiModel,
      onSelectModel: (choiceId) => handleSelectAiModel(choiceId, { fromPip: false }),
      onOpenAutoGuide: () => openModal({ type: 'autoRoutingGuide', aiAccess }),
      selectedSourceMode: state.selectedAiSourceMode,
      onSelectSourceMode: handleSelectAiSourceMode,
      isEntering: navAnim === 'gemini-in',
      onToast: showToast
    });
    geminiOverlay = el(
      'div',
      {
        className: `gemini-overlay${navAnim === 'gemini-in' ? ' is-entering' : ''}`,
        role: 'dialog',
        'aria-label': 'Gemini Study Helper'
      },
      inner
    );
  }

  let screenDock = null;
  if (!state.geminiOpen && screenAssistState.active && screenAssistState.pipOpen) {
    screenDock = el(
      'div',
      { className: 'ai-screen-dock', role: 'status', 'aria-live': 'polite' },
      el(
        'div',
        { className: 'ai-screen-dock-meta' },
        el('span', { className: 'ai-screen-dot' }),
        el(
          'div',
          { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
          el('strong', { style: { fontSize: '12.5px' } }, 'Gemini Live'),
          el(
            'span',
            { className: 'muted ai-screen-dock-status', dataset: { screenDockStatus: '1' } },
            screenAssistState.status || 'Tap ◯ Circle on the pop-up'
          )
        )
      ),
      el(
        'div',
        { className: 'ai-screen-dock-actions' },
        screenAssistState.analyzing
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                onClick: () => screenAssist.cancelSolving()
              },
              'Stop Solving'
            )
          : null,
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            onClick: () => screenAssist.triggerCircleFromPopup({ fromPip: false })
          },
          icon('sparkle', 14),
          'Circle Screen'
        ),
        screenAssist.isPipSupported()
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-sm btn-outline',
                dataset: { screenDockFloat: '1' },
                onClick: () => screenAssist.openFloatingWindow()
              },
              icon('popout', 14),
              screenAssistState.pipOpen ? 'Floating Answers' : 'Float Answers'
            )
          : null,
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-tonal btn-sm',
            onClick: openGeminiOverlay
          },
          'Open'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'aria-label': 'Stop Live Screen',
            title: 'Stop Live Screen',
            onClick: () => screenAssist.stop()
          },
          icon('close', 16)
        )
      )
    );
  }

  let noteDetailOverlay = null;
  if (state.detailNoteDocId && !state.geminiOpen) {
    const detailNote = state.notes.find((n) => n.docId === state.detailNoteDocId) || null;
    if (!detailNote) {
      state.detailNoteDocId = null;
    } else {
      const inner = renderNoteDetailScreen({
        note: detailNote,
        onBack: closeNoteDetailScreen,
        onEdit: (target) => openModal({ type: 'note', note: target }),
        onToggleComplete: requestToggleNote,
        onTogglePin: async (target) => {
          try {
            await toggleNoteFieldCloud(state.user.uid, target, 'pinned', !target.pinned);
            showToast(target.pinned ? 'Unpinned note' : 'Pinned note');
          } catch (err) {
            showToast(err?.message || 'Could not update pin');
          }
        },
        onDelete: requestDeleteNote,
        onStartFocus: handleStartFocusForNote,
        onAskGemini: handleAskGeminiAboutNote,
        onCopy: async (text) => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(text);
              showToast('Note copied to clipboard');
            } else {
              showToast('Clipboard copy unavailable in this browser');
            }
          } catch (_) {
            showToast('Could not copy note');
          }
        }
      });
      noteDetailOverlay = el(
        'div',
        {
          className: `note-detail-overlay${navAnim === 'note-detail-in' ? ' is-entering' : ''}`,
          role: 'dialog',
          'aria-label': detailNote.title ? `Note Details: ${detailNote.title}` : 'Note Details'
        },
        inner
      );
    }
  }

  let assignmentDetailOverlay = null;
  if (state.detailItemKey && !state.geminiOpen && !state.detailNoteDocId) {
    const detailItem =
      state.items.find(
        (it) =>
          (it.docId && it.docId === state.detailItemKey) ||
          (it.itemId && it.itemId === state.detailItemKey)
      ) || state.detailItemFallback;
    if (!detailItem) {
      clearDetailItemState();
    } else {
      const detailCourse =
        state.courses.find(
          (c) => c.docId === detailItem.courseId || c.courseId === detailItem.courseId
        ) || state.detailItemCourse || null;
      const inner = renderAssignmentDetailScreen({
        item: detailItem,
        course: detailCourse,
        isRefreshingSubmission: Boolean(state.detailItemRefreshing),
        canRefreshSubmission: Boolean(state.detailItemCanRefresh),
        proxyNeedsCommentsUpdate: Boolean(state.detailItemProxyNeedsCommentsUpdate),
        onRefreshSubmission: (targetItem) => refreshAssignmentSubmissionWeb(targetItem, { silent: false }),
        onBack: closeAssignmentDetailScreen,
        onToggleComplete: requestToggleItem,
        onAskGemini: handleAskGeminiAboutItem,
        onStartFocus: handleStartFocusForItem,
        onCopy: async (text) => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(text);
              showToast('Assignment details copied to clipboard');
            } else {
              showToast('Clipboard copy unavailable in this browser');
            }
          } catch (_) {
            showToast('Could not copy assignment details');
          }
        }
      });
      assignmentDetailOverlay = el(
        'div',
        {
          className: `note-detail-overlay assignment-detail-overlay${navAnim === 'item-detail-in' ? ' is-entering' : ''}`,
          role: 'dialog',
          'aria-label': detailItem.title ? `Assignment Details: ${detailItem.title}` : 'Assignment Details'
        },
        inner
      );
    }
  }

  return el('div', { className: 'workspace-shell' }, desktopRail, main, fab, screenDock, mobileNav, assignmentDetailOverlay, noteDetailOverlay, geminiOverlay);
}

function renderMobileFab() {
  if (state.geminiOpen || state.detailNoteDocId || state.detailItemKey) return null;
  if (state.activeTab === 'today' || state.activeTab === 'due') {
    return el(
      'button',
      {
        type: 'button',
        className: 'fab-extended',
        onClick: openGeminiOverlay
      },
      icon('sparkle', 20),
      el('span', {}, 'Ask Gemini')
    );
  }
  if (state.activeTab === 'classes') {
    return el(
      'button',
      {
        type: 'button',
        className: 'fab-extended',
        onClick: () => openModal({ type: 'class', defaultDay: state.selectedClassDay })
      },
      icon('plus', 20),
      el('span', {}, 'Add Class')
    );
  }
  if (state.activeTab === 'notes') {
    return el(
      'button',
      {
        type: 'button',
        className: 'fab-extended',
        onClick: () => openModal({ type: 'note' })
      },
      icon('plus', 20),
      el('span', {}, 'Add Note')
    );
  }
  return null;
}

/* ---------- TODAY TAB ---------- */

function renderTodayTab(container, { shouldStagger = false } = {}) {
  const nowMs = Date.now();
  const todayIso = currentIsoDayOfWeek(nowMs);
  const cMap = courseMapById();
  const showCompleted = state.profile?.showCompletedInToday !== false;
  const connected = isCanvasConnected();

  const todayClasses = state.classes.filter((s) => Number(s.dayOfWeek) === todayIso);
  const overdueItems = state.items.filter((it) => isItemOverdue(it, nowMs));
  const dueTodayOpen = state.items.filter(
    (it) => !isItemDone(it) && !isItemOverdue(it, nowMs) && isDueTodayCalendarDay(it.dueAtMillis, nowMs)
  );
  const completedToday = state.items.filter(
    (it) => isItemDone(it) && isDueTodayCalendarDay(it.dueAtMillis, nowMs)
  );
  const upNextItems = state.items
    .filter((it) => !isItemDone(it) && isWithinNextDays(it.dueAtMillis, 3, nowMs))
    .slice(0, 6);
  const thisWeekCount = state.items.filter((it) => !isItemDone(it) && isWithinThisWeek(it.dueAtMillis, nowMs)).length;

  const todayTotal = dueTodayOpen.length + completedToday.length;
  const progressPct = todayTotal > 0 ? Math.round((completedToday.length / todayTotal) * 100) : 100;

  const startPct = shouldStagger
    ? 0
    : (lastProgressPct !== null && lastProgressPct !== progressPct ? lastProgressPct : progressPct);
  const progressFillEl = el('div', { className: 'progress-fill', style: { width: `${startPct}%` } });
  if (startPct !== progressPct) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        progressFillEl.style.width = `${progressPct}%`;
      });
    });
  }
  lastProgressPct = progressPct;

  const firstName = (state.profile?.displayName || state.user?.displayName || 'Student').split(' ')[0];
  const syncSubtitle = connected
    ? `Synced ${formatLastSynced(state.canvasConn?.lastSyncMillis)}`
    : state.items.length
      ? 'Synced via cloud'
      : 'Canvas not linked yet';

  let sIdx = 0;
  appendNodes(
    container,
    staggerNode(
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'center' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
          el('span', { className: 'eyebrow' }, formatHeaderDate(nowMs)),
          el('h1', { className: 'heading-lg' }, `Hi, ${firstName}`),
          el(
            'span',
            { className: 'sync-status-pill' },
            el('span', { className: `sync-status-dot${connected || state.items.length ? '' : ' idle'}`, 'aria-hidden': 'true' }),
            syncSubtitle
          )
        ),
        connected
          ? el(
              'button',
              {
                type: 'button',
                className: `btn btn-tonal btn-sm${state.canvasSyncing ? ' is-syncing' : ''}`,
                disabled: state.canvasSyncing,
                onClick: () => runCanvasSync({ silent: false })
              },
              icon('refresh', 16),
              state.canvasSyncing ? 'Syncing…' : 'Sync Canvas'
            )
          : el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => openModal({ type: 'canvasConnect' })
              },
              icon('cloud', 16),
              'Link Canvas'
            )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'section',
        { className: 'pulse-card', 'aria-label': 'Today summary' },
        el(
          'div',
          { className: 'pulse-metrics' },
          pulseMetric(todayClasses.length, 'Classes'),
          pulseMetric(dueTodayOpen.length, 'Due Today'),
          pulseMetric(overdueItems.length, 'Overdue', { isAlert: overdueItems.length > 0 }),
          pulseMetric(thisWeekCount, 'This Week')
        ),
        el(
          'div',
          { className: 'stack-sm', style: { gap: '6px' } },
          el(
            'div',
            { className: 'row-between', style: { fontSize: '12.5px', color: 'rgba(255,255,255,0.85)' } },
            el('span', {}, todayTotal > 0 ? `${completedToday.length} of ${todayTotal} done today` : 'All clear for today'),
            el('span', { className: 'mono' }, `${progressPct}%`)
          ),
          el('div', { className: 'progress-track' }, progressFillEl)
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'button',
        {
          type: 'button',
          className: 'ai-promo-card',
          onClick: openGeminiOverlay
        },
        el(
          'div',
          { className: 'row-gap', style: { gap: '12px' } },
          el('div', { className: 'platform-icon-box' }, icon('sparkle', 22)),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { className: 'heading-sm' }, 'Ask Gemini about your coursework'),
            el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Plan today around your classes, grades & Canvas deadlines.')
          )
        ),
        el('span', { className: 'badge badge-primary' }, 'Open')
      ),
      sIdx++,
      shouldStagger
    )
  );

  // Today's Classes
  container.appendChild(
    staggerNode(
      sectionHeader(`Today's Classes (${fullDayLabel(todayIso)})`, 'Manage', () => {
        state.selectedClassDay = todayIso;
        navigateToTab('classes');
      }),
      sIdx++,
      shouldStagger
    )
  );
  if (todayClasses.length) {
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...todayClasses.map((s) => renderClassCard(s, true))),
        sIdx++,
        shouldStagger
      )
    );
  } else {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'card-subtle row-between' },
          el('span', { className: 'muted', style: { fontSize: '14px' } }, 'No classes scheduled today.'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => openModal({ type: 'class', defaultDay: todayIso })
            },
            icon('plus', 16),
            'Add Class'
          )
        ),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Canvas Course Announcements
  if (state.announcements.length) {
    const unreadAnnCount = state.announcements.filter((a) => !a.read).length;
    const annHeading = unreadAnnCount > 0
      ? `Announcements (${unreadAnnCount} unread)`
      : 'Announcements';
    container.appendChild(
      staggerNode(
        sectionHeader(annHeading, `See All (${state.announcements.length})`, () => {
          openModal({ type: 'allAnnouncements' });
        }),
        sIdx++,
        shouldStagger
      )
    );
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'stack-sm' },
          ...state.announcements.slice(0, 3).map((ann) => renderAnnouncementRowCard(ann))
        ),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Overdue / Needs Attention
  if (overdueItems.length) {
    container.appendChild(
      staggerNode(
        sectionHeader(`Needs Attention (${overdueItems.length})`, 'See All', () => {
          state.dueFilter = 'todo';
          navigateToTab('due');
        }),
        sIdx++,
        shouldStagger
      )
    );
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...overdueItems.slice(0, 6).map((it) => renderAcademicItemCard(it, cMap))),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Due Today
  container.appendChild(
    staggerNode(
      sectionHeader('Due Today', 'All Deadlines', () => {
        navigateToTab('due');
      }),
      sIdx++,
      shouldStagger
    )
  );
  if (dueTodayOpen.length) {
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...dueTodayOpen.map((it) => renderAcademicItemCard(it, cMap))),
        sIdx++,
        shouldStagger
      )
    );
  } else {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, 'Nothing else due today'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13.5px' } },
            state.items.length
              ? 'Check Up Next below or open Due to plan ahead.'
              : 'Connect Canvas in Account or Due Dates to automatically sync your assignments here.'
          )
        ),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Up Next
  if (upNextItems.length) {
    container.appendChild(staggerNode(sectionHeader('Up Next (3 Days)'), sIdx++, shouldStagger));
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...upNextItems.map((it) => renderAcademicItemCard(it, cMap))),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Completed Today
  if (showCompleted && completedToday.length) {
    container.appendChild(staggerNode(sectionHeader(`Completed Today (${completedToday.length})`), sIdx++, shouldStagger));
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...completedToday.map((it) => renderAcademicItemCard(it, cMap))),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Grades Strip (excluding non-graded classes turned off by the student)
  const gradedCourses = state.courses.filter((c) => {
    const cid = String(c.courseId ?? c.docId ?? '').trim();
    return !state.excludedGradeCourseIds.has(cid) && formatCourseGrade(c) !== null;
  });
  if (gradedCourses.length) {
    container.appendChild(
      staggerNode(
        sectionHeader('Class Grades', 'Grades & Avg', () => {
          openModal({ type: 'courseVisibility', initialTab: 'grades' });
        }),
        sIdx++,
        shouldStagger
      )
    );
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'grade-strip' },
          ...gradedCourses.map((c) =>
            el(
              'button',
              {
                type: 'button',
                className: 'grade-card',
                onClick: () => {
                  state.dueCourseId = c.courseId ?? c.docId;
                  navigateToTab('due');
                }
              },
              el(
                'div',
                { className: 'row-gap' },
                el('span', { className: 'course-dot', style: { backgroundColor: courseColor(c.colorIndex) } }),
                el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600' } }, c.courseCode || 'Course')
              ),
              el('strong', { className: 'heading-sm', style: { fontSize: '14px' } }, c.name),
              el('span', { className: 'badge badge-primary', style: { alignSelf: 'flex-start' } }, formatCourseGrade(c))
            )
          )
        ),
        sIdx++,
        shouldStagger
      )
    );
  }

  // Notes preview
  const activeNotes = state.notes.filter((n) => !n.completed).slice(0, 3);
  container.appendChild(
    staggerNode(
      sectionHeader('Notes & Reminders', 'View All', () => {
        navigateToTab('notes');
      }),
      sIdx++,
      shouldStagger
    )
  );
  if (activeNotes.length) {
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...activeNotes.map((n) => renderNoteCard(n))),
        sIdx++,
        shouldStagger
      )
    );
  } else {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'card-subtle row-between' },
          el('span', { className: 'muted', style: { fontSize: '14px' } }, 'Capture quick study notes or reminders.'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => openModal({ type: 'note' })
            },
            icon('plus', 16),
            'Add Note'
          )
        ),
        sIdx++,
        shouldStagger
      )
    );
  }
}

function pulseMetric(value, label, { isAlert = false } = {}) {
  return el(
    'div',
    { className: `pulse-metric${isAlert ? ' is-alert' : ''}` },
    el('span', { className: 'pulse-metric-value' }, String(value)),
    el('span', { className: 'pulse-metric-label' }, label)
  );
}

function sectionHeader(title, actionLabel, onAction) {
  return el(
    'div',
    { className: 'section-header' },
    el('h2', { className: 'heading-md' }, title),
    actionLabel && onAction
      ? el('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: onAction }, actionLabel)
      : null
  );
}

function renderAnnouncementRowCard(ann) {
  const color = courseColor(ann?.courseColorIndex ?? 0);
  const snippet = String(ann?.messagePlain || '').replace(/\s+/g, ' ').trim();
  return el(
    'button',
    {
      type: 'button',
      className: `announcement-card${ann?.read ? '' : ' unread'}`,
      onClick: () => openAnnouncementDetail(ann)
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { gap: '8px' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '6px', minWidth: '0' } },
          !ann?.read ? el('span', { className: 'announcement-unread-dot', 'aria-label': 'Unread' }) : null,
          el(
            'span',
            {
              className: 'muted',
              style: {
                fontSize: '12px',
                fontWeight: '600',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }
            },
            ann?.courseName || 'Canvas'
          )
        ),
        el(
          'span',
          { className: 'muted', style: { fontSize: '11.5px', flexShrink: '0' } },
          formatRelativePostedTime(ann?.postedAtMillis)
        )
      ),
      el('strong', { className: 'item-title' }, ann?.title || 'Announcement'),
      snippet ? el('div', { className: 'announcement-snippet' }, snippet) : null,
      ann?.authorName ? el('div', { className: 'item-meta' }, `Posted by ${ann.authorName}`) : null
    )
  );
}

/* ---------- CLASSES TAB ---------- */

function renderClassesTab(container, { shouldStagger = false, navAnim = null } = {}) {
  const todayIso = currentIsoDayOfWeek();
  const countByDay = new Map();
  for (const c of state.classes) {
    const d = Number(c.dayOfWeek);
    countByDay.set(d, (countByDay.get(d) || 0) + 1);
  }
  const selectedSessions = state.classes.filter((c) => Number(c.dayOfWeek) === state.selectedClassDay);
  const isToday = state.selectedClassDay === todayIso;

  let sIdx = 0;
  appendNodes(
    container,
    staggerNode(
      el(
        'div',
        { className: 'row-between' },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'WEEKLY TIMETABLE'),
          el('h1', { className: 'heading-lg' }, 'Class Schedule')
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => openModal({ type: 'scanSchedule' })
            },
            icon('scan', 16),
            'Scan Schedule'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm desktop-only',
              onClick: () => openModal({ type: 'class', defaultDay: state.selectedClassDay })
            },
            icon('plus', 16),
            'Add Class'
          )
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'div',
        {
          className: 'day-strip',
          role: 'tablist',
          'aria-label': 'Select day of the week',
          dataset: { lgSliderId: 'class-day-strip' }
        },
        ...[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const count = countByDay.get(d) || 0;
          const selected = state.selectedClassDay === d;
          const pillToday = d === todayIso;
          return el(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(selected),
              className: `day-pill${selected ? ' selected' : ''}${pillToday ? ' today' : ''}`,
              onClick: () => selectClassDay(d)
            },
            el('span', {}, shortDayLabel(d)),
            count > 0
              ? el('span', { className: 'day-dot', title: `${count} ${count === 1 ? 'class' : 'classes'}` })
              : el('span', { style: { height: '5px' } })
          );
        })
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'div',
        { className: 'row-between' },
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          el('h2', { className: 'heading-md' }, fullDayLabel(state.selectedClassDay)),
          isToday
            ? el('span', { className: 'badge badge-primary' }, 'Today')
            : el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm',
                  style: { minHeight: '30px', padding: '0 8px' },
                  onClick: () => selectClassDay(todayIso)
                },
                'Back to Today'
              )
        ),
        el('span', { className: 'muted', style: { fontSize: '13px' } }, `${selectedSessions.length} ${selectedSessions.length === 1 ? 'class' : 'classes'}`)
      ),
      sIdx++,
      shouldStagger
    )
  );

  const dayAnimClass =
    navAnim === 'day-next'
      ? ' slide-next'
      : navAnim === 'day-prev'
        ? ' slide-prev'
        : '';

  if (selectedSessions.length) {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: `stack-sm day-list-anim${dayAnimClass}` },
          ...selectedSessions.map((s) => renderClassCard(s, isToday))
        ),
        sIdx++,
        shouldStagger
      )
    );
  } else {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: `empty-state day-list-anim${dayAnimClass}` },
          el('strong', { className: 'heading-sm' }, `No classes on ${fullDayLabel(state.selectedClassDay)}`),
          el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Add your lectures, labs, or study blocks and they will sync straight to Android & iOS.'),
          el(
            'div',
            { className: 'row-wrap', style: { justifyContent: 'center', marginTop: '6px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => openModal({ type: 'scanSchedule' })
              },
              icon('scan', 16),
              'Scan Screenshot'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-sm',
                onClick: () => openModal({ type: 'class', defaultDay: state.selectedClassDay })
              },
              icon('plus', 16),
              'Add Class Session'
            )
          )
        ),
        sIdx++,
        shouldStagger
      )
    );
  }
}

function renderClassCard(session, showLiveStatus) {
  const statusInfo = showLiveStatus
    ? evaluateClassStatusToday(session.startMinuteOfDay, session.endMinuteOfDay)
    : null;
  const badgeClass = statusInfo?.status === 'now'
    ? 'badge-secondary'
    : statusInfo?.status === 'soon'
      ? 'badge-primary'
      : 'badge-neutral';

  const metaParts = [formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay)];
  if (session.location) metaParts.push(session.location);
  if (session.instructor) metaParts.push(session.instructor);

  return el(
    'div',
    {
      className: 'item-card',
      onClick: () => openModal({ type: 'class', session })
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: courseColor(session.colorIndex) } }),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'flex-start' } },
        el('h3', { className: 'item-title' }, session.className),
        statusInfo ? el('span', { className: `badge ${badgeClass}` }, statusInfo.label) : null
      ),
      session.courseCode ? el('span', { className: 'muted mono', style: { fontSize: '12px' } }, session.courseCode) : null,
      el('div', { className: 'item-meta' }, metaParts.join(' • '))
    )
  );
}

/* ---------- DUE DATES TAB ---------- */

function renderDueTab(container, { shouldStagger = false } = {}) {
  const searchInput = el('input', {
    className: 'input',
    type: 'search',
    placeholder: 'Search assignments, quizzes, courses…',
    'aria-label': 'Search assignments',
    value: state.dueSearch,
    onInput: (e) => {
      state.dueSearch = e.target.value;
      updateDueResultsOnly();
    }
  });

  const filterChips = el(
    'div',
    {
      className: 'segmented-control',
      role: 'tablist',
      'aria-label': 'Filter assignments by status',
      dataset: { lgSliderId: 'due-status-filter' }
    },
    ...[
      { id: 'todo', label: 'To Do' },
      { id: 'all', label: 'All' },
      { id: 'done', label: 'Done' }
    ].map((f) =>
      el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(state.dueFilter === f.id),
          className: `segment-btn${state.dueFilter === f.id ? ' selected' : ''}`,
          onClick: () => {
            state.dueFilter = f.id;
            render();
          }
        },
        f.label
      )
    )
  );

  dueCourseHost = el('div', { className: 'chip-scroll', 'aria-label': 'Filter by course' });
  dueHiddenBannerHost = el('div', { style: { display: 'none' } });

  dueAttentionHost = el('div', {
    className: 'chip-scroll',
    role: 'group',
    'aria-label': 'Filter by Missing, Graded Missing, or Late'
  });

  dueResultsHost = el('div', { className: 'stack-md' });

  const connected = isCanvasConnected();

  let sIdx = 0;
  appendNodes(
    container,
    staggerNode(
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'CANVAS DEADLINES'),
          el('h1', { className: 'heading-lg' }, 'Upcoming Deadlines')
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          connected
            ? el(
                'button',
                {
                  type: 'button',
                  className: `btn btn-tonal btn-sm${state.canvasSyncing ? ' is-syncing' : ''}`,
                  disabled: state.canvasSyncing,
                  onClick: () => runCanvasSync({ silent: false })
                },
                icon('refresh', 15),
                state.canvasSyncing ? 'Syncing…' : 'Sync'
              )
            : el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  onClick: () => openModal({ type: 'canvasConnect' })
                },
                icon('cloud', 15),
                'Link Canvas'
              )
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(searchInput, sIdx++, shouldStagger),
    staggerNode(filterChips, sIdx++, shouldStagger),
    staggerNode(dueAttentionHost, sIdx++, shouldStagger),
    staggerNode(dueCourseHost, sIdx++, shouldStagger),
    staggerNode(dueHiddenBannerHost, sIdx++, shouldStagger),
    staggerNode(dueResultsHost, sIdx++, shouldStagger)
  );

  updateDueResultsOnly();
}

function renderDueCourseControls() {
  const options = getCourseVisibilityOptions();
  const hasAnyCourse = state.courses.length > 0 || options.length > 0;
  if (dueCourseHost) {
    if (!hasAnyCourse) {
      dueCourseHost.style.display = 'none';
      dueCourseHost.replaceChildren();
    } else {
      dueCourseHost.style.display = '';
      const hiddenCount = options.filter((opt) => state.hiddenDueCourseIds.has(String(opt.courseId))).length;
      const visibleCourses = state.courses.filter((c) => {
        const cid = String(c.courseId ?? c.docId ?? '');
        return !state.hiddenDueCourseIds.has(cid) || String(state.dueCourseId ?? '') === cid;
      });
      dueCourseHost.replaceChildren(
        el(
          'button',
          {
            type: 'button',
            className: `chip${hiddenCount > 0 ? ' selected' : ''}`,
            onClick: () => openModal({ type: 'courseVisibility' })
          },
          icon(hiddenCount > 0 ? 'visibilityOff' : 'filter', 14),
          hiddenCount > 0 ? `Classes (${hiddenCount} off)` : 'Classes'
        ),
        el(
          'button',
          {
            type: 'button',
            className: `chip${state.dueCourseId === null ? ' selected' : ''}`,
            onClick: () => {
              state.dueCourseId = null;
              updateDueResultsOnly();
            }
          },
          'All Courses'
        ),
        ...visibleCourses.map((c) => {
          const cid = c.courseId ?? c.docId;
          const isSelected = String(state.dueCourseId ?? '') === String(cid);
          return el(
            'button',
            {
              type: 'button',
              className: `chip${isSelected ? ' selected' : ''}`,
              onClick: () => {
                state.dueCourseId = isSelected ? null : cid;
                updateDueResultsOnly();
              }
            },
            el('span', { className: 'course-dot', style: { backgroundColor: courseColor(c.colorIndex) } }),
            c.courseCode || c.name
          );
        })
      );
    }
  }

  if (dueHiddenBannerHost) {
    const hiddenOptions = options.filter((opt) => state.hiddenDueCourseIds.has(String(opt.courseId)));
    if (state.dueCourseId === null && hiddenOptions.length > 0) {
      const names = hiddenOptions.map((opt) => opt.courseCode || opt.name).join(', ');
      dueHiddenBannerHost.style.display = '';
      dueHiddenBannerHost.replaceChildren(
        el(
          'button',
          {
            type: 'button',
            className: 'due-hidden-banner',
            onClick: () => openModal({ type: 'courseVisibility' })
          },
          el(
            'span',
            { className: 'due-hidden-banner-main' },
            icon('visibilityOff', 15),
            el('span', { className: 'due-hidden-banner-text' }, `Hidden in All: ${names}`)
          ),
          el('span', { className: 'due-hidden-banner-action' }, 'Edit')
        )
      );
    } else if (state.dueCourseId !== null && state.hiddenDueCourseIds.has(String(state.dueCourseId))) {
      const targetId = String(state.dueCourseId);
      dueHiddenBannerHost.style.display = '';
      dueHiddenBannerHost.replaceChildren(
        el(
          'button',
          {
            type: 'button',
            className: 'due-hidden-banner',
            onClick: () => toggleCourseHiddenInDueAll(targetId)
          },
          el(
            'span',
            { className: 'due-hidden-banner-main' },
            icon('visibilityOff', 15),
            el('span', { className: 'due-hidden-banner-text' }, 'Turned off in All Courses')
          ),
          el('span', { className: 'due-hidden-banner-action' }, 'Show in All')
        )
      );
    } else {
      dueHiddenBannerHost.style.display = 'none';
      dueHiddenBannerHost.replaceChildren();
    }
  }
}

function renderDueAttentionChips(missingCount, gradedMissingCount, lateCount) {
  if (!dueAttentionHost) return;
  const current = state.dueAttentionFilter || 'all';
  const defs = [
    { id: 'all', label: 'All', kindClass: '', iconName: null, count: null },
    { id: 'missing', label: `Missing (${missingCount})`, kindClass: 'chip-error', iconName: 'error', count: missingCount },
    { id: 'graded_missing', label: `Graded · Missing (${gradedMissingCount})`, kindClass: 'chip-error', iconName: 'error', count: gradedMissingCount },
    { id: 'late', label: `Late (${lateCount})`, kindClass: 'chip-late', iconName: 'due', count: lateCount }
  ];

  dueAttentionHost.replaceChildren(
    ...defs.map((def) => {
      const selected = current === def.id;
      const hasCount = def.count != null && def.count > 0;
      const cls = ['chip'];
      if (def.kindClass) cls.push(def.kindClass);
      if (hasCount) cls.push('has-count');
      if (selected) cls.push('selected');
      return el(
        'button',
        {
          type: 'button',
          className: cls.join(' '),
          'aria-pressed': String(selected),
          onClick: () => {
            state.dueAttentionFilter = def.id === 'all'
              ? 'all'
              : (selected ? 'all' : def.id);
            updateDueResultsOnly();
          }
        },
        def.iconName ? icon(def.iconName, 14) : null,
        def.label
      );
    })
  );
}

function updateDueResultsOnly() {
  if (!dueResultsHost) return;
  renderDueCourseControls();
  dueResultsHost.replaceChildren();

  const nowMs = Date.now();
  const cMap = courseMapById();
  const q = state.dueSearch.trim().toLowerCase();
  const baseFiltered = state.items.filter((it) => {
    const done = isItemDone(it);
    if (state.dueFilter === 'todo' && done) return false;
    if (state.dueFilter === 'done' && !done) return false;
    if (state.dueCourseId !== null) {
      if (String(it.courseId ?? '') !== String(state.dueCourseId)) return false;
    } else if (state.hiddenDueCourseIds.has(String(it.courseId ?? ''))) {
      return false;
    }
    if (q) {
      const courseName = (cMap.get(String(it.courseId ?? ''))?.name || it.courseName || '').toLowerCase();
      const title = (it.title || '').toLowerCase();
      if (!title.includes(q) && !courseName.includes(q)) return false;
    }
    return true;
  });

  const missingCount = baseFiltered.filter((it) => isItemMissingOnly(it)).length;
  const gradedMissingCount = baseFiltered.filter((it) => isItemGradedMissing(it)).length;
  const lateCount = baseFiltered.filter((it) => isItemLate(it, nowMs)).length;
  renderDueAttentionChips(missingCount, gradedMissingCount, lateCount);

  const filtered = baseFiltered.filter((it) => {
    if (state.dueAttentionFilter === 'missing') return isItemMissingOnly(it);
    if (state.dueAttentionFilter === 'graded_missing') return isItemGradedMissing(it);
    if (state.dueAttentionFilter === 'late') return isItemLate(it, nowMs);
    return true;
  });

  if (!filtered.length) {
    dueResultsHost.appendChild(
      el(
        'div',
        { className: 'empty-state' },
        el('strong', { className: 'heading-sm' }, 'No matching deadlines'),
        el(
          'span',
          { className: 'muted', style: { fontSize: '13.5px' } },
          state.items.length
            ? 'Try clearing your search or switching filters.'
            : 'Connect Canvas right here (or in the Android app) to automatically sync your assignments and grades.'
        ),
        !state.items.length
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                style: { marginTop: '6px' },
                onClick: () => openModal({ type: 'canvasConnect' })
              },
              icon('cloud', 16),
              'Connect Canvas Auto-Sync'
            )
          : null
      )
    );
    return;
  }

  const buckets = new Map();
  for (const it of filtered) {
    const bucket = classifyBucket(it.dueAtMillis, isItemDone(it), Boolean(it.canvasMissing), nowMs, it);
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push(it);
  }

  for (const key of BUCKET_ORDER) {
    const list = buckets.get(key);
    if (!list || !list.length) continue;
    dueResultsHost.appendChild(
      el(
        'section',
        { className: 'stack-sm' },
        el(
          'div',
          { className: 'row-between' },
          el('h2', { className: 'heading-sm', style: { color: key === 'OVERDUE' ? 'var(--error)' : 'var(--ink)' } }, BUCKET_LABELS[key]),
          el('span', { className: 'muted mono', style: { fontSize: '12px' } }, String(list.length))
        ),
        ...list.map((it) => renderAcademicItemCard(it, cMap))
      )
    );
  }
}

function renderAcademicItemCard(item, courseMap) {
  const nowMs = Date.now();
  const done = isItemDone(item);
  const course = courseMap.get(String(item.courseId ?? ''));
  const color = courseColor(course?.colorIndex ?? item.courseColorIndex ?? 0);
  const badgeText = formatCountdownBadge(item.dueAtMillis, Boolean(item.allDay ?? item.isAllDay), done, nowMs);
  const missingOnly = isItemMissingOnly(item);
  const gradedMissing = isItemGradedMissing(item);
  const missing = missingOnly || gradedMissing;
  const late = isItemLate(item, nowMs);
  const submittedLate = done && Boolean(item.canvasLate) && !item.canvasMissing;
  const unsubmittedLate = !done && !item.canvasMissing && late;
  const points = formatPoints(item.pointsPossible);
  const courseLabel = course?.courseCode || course?.name || item.courseName || 'Course';

  const badgeClass = missing
    ? 'badge-error'
    : submittedLate
      ? 'badge-secondary'
      : done
        ? 'badge-tertiary'
        : unsubmittedLate
          ? 'badge-secondary'
          : isItemOverdue(item, nowMs)
            ? 'badge-error'
            : 'badge-primary';

  const typeLabelMap = {
    ASSIGNMENT: 'Assignment',
    QUIZ: 'Quiz',
    DISCUSSION: 'Discussion',
    CALENDAR_EVENT: 'Event',
    PLANNER_NOTE: 'Note',
    ANNOUNCEMENT: 'Announcement'
  };
  const metaParts = [];
  if (item.itemType) metaParts.push(typeLabelMap[item.itemType] || String(item.itemType).replace(/_/g, ' '));
  if (points) metaParts.push(points);

  const statusBadgeText = missing
    ? 'Missing'
    : submittedLate
      ? 'Submitted · Late'
      : (item.canvasSubmitted || (item.canvasGraded && !item.canvasMissing))
        ? 'Submitted'
        : (unsubmittedLate && !badgeText.startsWith('Late'))
          ? 'Late'
          : badgeText;

  const gradeDisplay = formatAssignmentGrade(item);
  const commentCount = countTeacherComments(item.teacherCommentsJson);

  let gradePillEl = null;
  if (gradeDisplay) {
    const gradeTone = gradedMissing ? 'is-error' : late ? 'is-late' : 'is-graded';
    gradePillEl = el(
      'span',
      {
        className: `item-grade-pill ${gradeTone}`,
        title: `Grade: ${gradeDisplay.primaryText}${gradeDisplay.secondaryText ? ` (${gradeDisplay.secondaryText})` : ''}`
      },
      gradeDisplay.compactBadge
    );
  }

  let commentsPillEl = null;
  if (commentCount > 0) {
    commentsPillEl = el(
      'span',
      {
        className: 'item-comments-pill',
        title: `${commentCount} teacher ${commentCount === 1 ? 'comment' : 'comments'}`
      },
      icon('chat', 13),
      el('span', {}, String(commentCount))
    );
  }

  let horizontalStatusEl = null;
  if (gradedMissing) {
    horizontalStatusEl = el(
      'span',
      { className: 'item-meta-status is-error' },
      icon('error', 13),
      el('span', {}, 'Graded · Missing')
    );
  } else if (missingOnly) {
    horizontalStatusEl = el(
      'span',
      { className: 'item-meta-status is-error' },
      icon('error', 13),
      el('span', {}, 'Missing')
    );
  } else if (late) {
    horizontalStatusEl = el(
      'span',
      { className: 'item-meta-status is-late' },
      icon('due', 13),
      el('span', {}, done && item.canvasGraded ? 'Graded · Late' : 'Late')
    );
  } else if (item.canvasGraded && !item.canvasMissing) {
    horizontalStatusEl = el(
      'span',
      { className: 'item-meta-status is-graded' },
      icon('check', 13),
      el('span', {}, 'Graded')
    );
  }

  const cardClasses = ['item-card'];
  if (done) cardClasses.push('done');
  if (missing) cardClasses.push('is-missing');
  else if (unsubmittedLate) cardClasses.push('is-late');

  return el(
    'div',
    {
      className: cardClasses.join(' '),
      onClick: () => openAssignmentDetailScreen(item, course)
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
    el(
      'button',
      {
        type: 'button',
        className: `check-btn${done ? ' checked' : ''}`,
        'aria-label': done ? `Mark ${item.title} as due` : `Mark ${item.title} as done`,
        onClick: (e) => {
          e.stopPropagation();
          requestToggleItem(item);
        }
      },
      done ? icon('check', 16) : null
    ),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'center', gap: '8px' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '6px', minWidth: '0', flex: '1' } },
          el('span', { className: 'course-dot', style: { backgroundColor: color } }),
          el('span', { className: 'muted item-course-label' }, courseLabel)
        ),
        el('span', { className: `badge ${badgeClass}` }, statusBadgeText)
      ),
      el('h3', { className: 'item-title' }, item.title || 'Untitled item'),
      (metaParts.length || horizontalStatusEl || gradePillEl || commentsPillEl)
        ? el(
            'div',
            { className: 'item-meta' },
            metaParts.length ? el('span', { className: 'item-meta-text' }, metaParts.join(' • ')) : null,
            horizontalStatusEl,
            gradePillEl,
            commentsPillEl
          )
        : null
    )
  );
}

/* ---------- NOTES TAB ---------- */

function renderNotesTab(container, { shouldStagger = false } = {}) {
  const filtered = state.notes.filter((n) => {
    if (state.noteFilter === 'todo') return !n.completed;
    if (state.noteFilter === 'reminders') return !n.completed && (n.remindAtMillis != null || isDailyRecurringNote(n));
    if (state.noteFilter === 'pinned') return !n.completed && Boolean(n.pinned);
    return Boolean(n.completed);
  });

  let sIdx = 0;
  appendNodes(
    container,
    staggerNode(
      el(
        'div',
        { className: 'row-between' },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'PERSONAL PLANNER'),
          el('h1', { className: 'heading-lg' }, 'Notes & Reminders')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm desktop-only',
            onClick: () => openModal({ type: 'note' })
          },
          icon('plus', 16),
          'Add Note'
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'div',
        { className: 'chip-scroll', role: 'tablist', 'aria-label': 'Filter notes' },
        ...[
          { id: 'todo', label: 'To Do' },
          { id: 'reminders', label: 'Reminders' },
          { id: 'pinned', label: 'Pinned' },
          { id: 'done', label: 'Done' }
        ].map((f) =>
          el(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(state.noteFilter === f.id),
              className: `chip${state.noteFilter === f.id ? ' selected' : ''}`,
              onClick: () => {
                state.noteFilter = f.id;
                render();
              }
            },
            f.label
          )
        )
      ),
      sIdx++,
      shouldStagger
    )
  );

  if (filtered.length) {
    container.appendChild(
      staggerNode(
        el('div', { className: 'stack-sm' }, ...filtered.map((n) => renderNoteCard(n))),
        sIdx++,
        shouldStagger
      )
    );
  } else {
    container.appendChild(
      staggerNode(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, 'No notes in this view'),
          el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Add a note or reminder and it will sync across Android, iPhone, and Web.')
        ),
        sIdx++,
        shouldStagger
      )
    );
  }
}

function renderNoteCard(note) {
  const done = Boolean(note.completed);
  const isRecurring = isDailyRecurringNote(note);
  const reminderSummary = formatNoteScheduleSummary(note);
  const isPast = isNoteReminderPast(note);
  return el(
    'div',
    {
      className: `item-card${done ? ' done' : ''}`,
      onClick: () => openNoteDetailScreen(note)
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: courseColor(note.colorIndex) } }),
    el(
      'button',
      {
        type: 'button',
        className: `check-btn${done ? ' checked' : ''}`,
        'aria-label': done ? `Mark ${note.title} as due` : `Mark ${note.title} as done`,
        onClick: (e) => {
          e.stopPropagation();
          requestToggleNote(note);
        }
      },
      done ? icon('check', 16) : null
    ),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'flex-start' } },
        el('h3', { className: 'item-title' }, note.title),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            style: { width: '34px', height: '34px', color: note.pinned ? 'var(--secondary)' : 'var(--muted)' },
            'aria-label': note.pinned ? 'Unpin note' : 'Pin note',
            onClick: async (e) => {
              e.stopPropagation();
              try {
                await toggleNoteFieldCloud(state.user.uid, note, 'pinned', !note.pinned);
              } catch (err) {
                showToast(err?.message || 'Could not update pin');
              }
            }
          },
          icon('pin', 17)
        )
      ),
      note.body
        ? el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px', whiteSpace: 'pre-wrap' } }, note.body.slice(0, 180))
        : null,
      reminderSummary
        ? el(
            'span',
            {
              className: `badge ${done ? 'badge-neutral' : isPast ? 'badge-error' : 'badge-secondary'}`,
              style: { alignSelf: 'flex-start', marginTop: '4px', gap: '5px', whiteSpace: 'normal' }
            },
            icon(isRecurring ? 'repeat' : 'bell', 12),
            isRecurring ? reminderSummary : `Reminder • ${reminderSummary}`
          )
        : null
    )
  );
}

/* ---------- ACCOUNT TAB ---------- */

function renderAccountTab(container, { shouldStagger = false } = {}) {
  const displayName = state.profile?.displayName || state.user?.displayName || 'DueToday Student';
  const email = state.profile?.email || state.user?.email || '';
  const initial = (displayName.trim()[0] || 'D').toUpperCase();
  const showCompleted = state.profile?.showCompletedInToday !== false;
  const hasPasswordLogin = currentUserHasPasswordProvider();

  let sIdx = 0;
  appendNodes(
    container,
    staggerNode(
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('span', { className: 'eyebrow' }, 'SYNC & PREFERENCES'),
        el('h1', { className: 'heading-lg' }, 'Account')
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'div',
        { className: 'card stack-md' },
        el(
          'div',
          { className: 'account-card-head' },
          el(
            'div',
            { className: 'account-card-identity' },
            el('div', { className: 'avatar-circle' }, initial),
            el(
              'div',
              { className: 'account-card-identity-text' },
              el('strong', { className: 'heading-sm' }, displayName),
              el('span', { className: 'muted account-card-email' }, email)
            )
          ),
          el(
            'div',
            { className: 'account-card-badges' },
            el('span', { className: 'badge', title: 'Web app version' }, `Web ${WEB_APP_VERSION}`),
            hasPasswordLogin
              ? el('span', { className: 'badge badge-primary', title: 'You can sign in with Gmail & password on school Wi-Fi' }, 'Email Login Ready')
              : null,
            el(
              'span',
              { className: state.syncError ? 'badge badge-warn' : 'badge badge-tertiary' },
              state.cloudSyncing ? 'Syncing...' : state.syncError ? 'Cloud Paused' : 'Cloud Active'
            )
          )
        ),
        el(
          'div',
          { className: 'row-wrap' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              disabled: state.cloudSyncing,
              onClick: handleRetryCloudSync
            },
            icon('refresh', 16),
            state.cloudSyncing ? 'Syncing Cloud...' : 'Sync Cloud'
          ),
          !hasPasswordLogin && email
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-tonal btn-sm',
                  onClick: () => openModal({ type: 'linkPassword' })
                },
                icon('lock', 16),
                'Set School Login Password'
              )
            : null,
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => checkForAppUpdate({ silent: false, forceReload: true })
            },
            icon('refresh', 16),
            'Update Web App'
          ),
          el(
            'button',
            { type: 'button', className: 'btn btn-outline btn-sm', onClick: handleSignOut },
            icon('logout', 16),
            'Sign Out'
          )
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      el(
        'div',
        { className: 'card stack-md' },
        el('h2', { className: 'heading-md' }, 'Display Preferences'),
        el(
          'div',
          { className: 'switch-row' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { style: { fontSize: '14.5px' } }, 'Show completed items in Today'),
            el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Syncs with your Android & iOS planner.')
          ),
          el('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': String(showCompleted),
            'aria-label': 'Show completed items in Today',
            className: `switch${showCompleted ? ' on' : ''}`,
            onClick: async () => {
              try {
                await updateShowCompletedPref(state.user.uid, !showCompleted);
              } catch (err) {
                showToast(err?.message || 'Could not save preference');
              }
            }
          })
        ),
        el(
          'div',
          { className: 'switch-row' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { style: { fontSize: '14.5px' } }, 'Appearance'),
            el('span', { className: 'muted', style: { fontSize: '13px' } }, `Currently using ${state.theme} mode`)
          ),
          el(
            'button',
            { type: 'button', className: 'btn btn-outline btn-sm', onClick: toggleTheme },
            icon(state.theme === 'dark' ? 'sun' : 'moon', 16),
            state.theme === 'dark' ? 'Light Mode' : 'Dark Mode'
          )
        )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      renderThemeStudioCard({
        palette: state.customTheme,
        onLiveChange: (next) => updateCustomTheme(next, { rerender: false }),
        onCommitChange: (next) => updateCustomTheme(next, { rerender: true }),
        onReset: resetCustomTheme
      }),
      sIdx++,
      shouldStagger
    ),
    staggerNode(renderAiSubscriptionAccountCard(), sIdx++, shouldStagger),
    staggerNode(renderCanvasAccountCard(), sIdx++, shouldStagger),
    staggerNode(
      el(
        'div',
        { className: 'card stack-md' },
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
          el('h2', { className: 'heading-md' }, `Synced Courses (${state.courses.length})`),
          getCourseVisibilityOptions().length
            ? el(
                'div',
                { className: 'row-wrap', style: { gap: '4px' } },
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-ghost btn-sm',
                    onClick: () => openModal({ type: 'courseVisibility', initialTab: 'due' })
                  },
                  'Show / Hide in All'
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-ghost btn-sm',
                    onClick: () => openModal({ type: 'courseVisibility', initialTab: 'grades' })
                  },
                  'Grades & Avg'
                )
              )
            : el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Synced with Canvas')
        ),
        state.courses.length
          ? el(
              'div',
              { className: 'stack-sm' },
              ...state.courses.map((c) => {
                const cid = String(c.courseId ?? c.docId ?? '');
                const isGradeExcluded = state.excludedGradeCourseIds.has(cid);
                const grade = isGradeExcluded ? null : formatCourseGrade(c);
                const isHiddenInAll = state.hiddenDueCourseIds.has(cid);
                return el(
                  'button',
                  {
                    type: 'button',
                    className: 'item-card',
                    style: { width: '100%', textAlign: 'left', alignItems: 'center' },
                    onClick: () => {
                      state.dueCourseId = c.courseId ?? c.docId;
                      navigateToTab('due');
                    }
                  },
                  el('span', { className: 'course-dot', style: { backgroundColor: courseColor(c.colorIndex), width: '12px', height: '12px' } }),
                  el(
                    'div',
                    { className: 'item-body' },
                    el('strong', { className: 'item-title' }, c.name),
                    c.courseCode ? el('span', { className: 'muted mono', style: { fontSize: '12px' } }, c.courseCode) : null,
                    isHiddenInAll ? el('span', { className: 'muted', style: { fontSize: '11.5px' } }, 'Hidden in All') : null
                  ),
                  isGradeExcluded
                    ? el('span', { className: 'badge badge-neutral' }, 'Grades off')
                    : grade
                      ? el('span', { className: 'badge badge-primary' }, grade)
                      : null
                );
              })
            )
          : el(
              'p',
              { className: 'muted', style: { margin: '0', fontSize: '14px' } },
              'No Canvas courses synced yet. Tap "Connect Canvas" above to enable automatic sync on iPhone, Web, and Android.'
            )
      ),
      sIdx++,
      shouldStagger
    ),
    staggerNode(
      renderEmbeddedGetAppCard({
        buildInfo: state.buildInfo,
        onOpenIosGuide: () => openModal({ type: 'ios' })
      }),
      sIdx++,
      shouldStagger
    )
  );
}

function renderCanvasAccountCard() {
  const connected = isCanvasConnected();
  const conn = state.canvasConn;
  const modeLabel = conn?.accessToken ? 'Full Canvas API (Courses, Grades & Deadlines)' : 'Canvas Calendar Feed (.ics)';
  const hostDisplay = conn?.schoolHost || state.profile?.canvasSchoolHost || '';

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
      el('h2', { className: 'heading-md' }, 'Canvas Auto-Sync'),
      el(
        'span',
        { className: `badge ${connected ? 'badge-tertiary' : 'badge-neutral'}` },
        connected ? 'Auto-Sync On' : 'Not Connected'
      )
    ),
    connected
      ? el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el(
            'span',
            { style: { fontSize: '14px', fontWeight: '600' } },
            hostDisplay ? `${hostDisplay}${conn.studentName ? ` • ${conn.studentName}` : ''}` : modeLabel
          ),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13px' } },
            conn.sessionOnly
              ? `${modeLabel} • Last synced: ${formatLastSynced(conn.lastSyncMillis)} • Session-only mode (token clears when this tab closes and is never stored in the cloud).`
              : `${modeLabel} • Last synced: ${formatLastSynced(conn.lastSyncMillis)} • Token stays strictly on this device (never uploaded to the cloud) and wipes automatically on Sign Out.`
          )
        )
      : el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
          'Connect your Canvas account directly on iPhone or Web to automatically sync courses, live grades, and deadlines in the background — or import a Canvas .ics calendar file instantly.'
        ),
    state.canvasSyncError
      ? el(
          'div',
          { className: 'info-callout error' },
          el('strong', {}, 'Last sync issue'),
          el('span', {}, state.canvasSyncError)
        )
      : null,
    el(
      'div',
      { className: 'row-wrap' },
      connected
        ? el(
            'button',
            {
              type: 'button',
              className: `btn btn-primary btn-sm${state.canvasSyncing ? ' is-syncing' : ''}`,
              disabled: state.canvasSyncing,
              onClick: () => runCanvasSync({ silent: false })
            },
            icon('refresh', 16),
            state.canvasSyncing ? 'Syncing Canvas…' : 'Sync Now'
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: connected ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm',
          onClick: () => openModal({ type: 'canvasConnect' })
        },
        icon('cloud', 16),
        connected ? 'Manage Canvas' : 'Connect Canvas'
      )
    )
  );
}

/* ---------- MODALS ---------- */

function renderModal() {
  if (!modalRoot) return;
  modalRoot.replaceChildren();
  if (!state.modal) return;

  if (state.modal.type === 'ios') {
    modalRoot.appendChild(
      renderIosInstallModal({
        platform,
        onClose: closeModal,
        onCopyLink: () => copyText(window.location.href, 'Link copied — open Safari and paste it!')
      })
    );
  } else if (state.modal.type === 'announcementDetail') {
    modalRoot.appendChild(
      renderAnnouncementDetailModal({
        announcement: state.modal.announcement,
        onClose: closeModal,
        onToggleRead: handleToggleAnnouncementRead,
        onAskGemini: handleAskGeminiAboutAnnouncement
      })
    );
  } else if (state.modal.type === 'allAnnouncements') {
    modalRoot.appendChild(
      renderAllAnnouncementsModal({
        announcements: state.announcements,
        onClose: closeModal,
        onSelectAnnouncement: openAnnouncementDetail,
        onMarkAllRead: handleMarkAllAnnouncementsRead
      })
    );
  } else if (state.modal.type === 'courseVisibility') {
    modalRoot.appendChild(
      renderCourseVisibilityModal({
        options: getCourseVisibilityOptions(),
        initialTab: state.modal.initialTab || 'due',
        hiddenIds: state.hiddenDueCourseIds,
        excludedGradeIds: state.excludedGradeCourseIds,
        onToggleCourse: toggleCourseHiddenInDueAll,
        onShowAll: showAllCoursesInDueAll,
        onToggleCourseGrade: toggleCourseGradeExcluded,
        onIncludeAllGrades: includeAllCoursesInGrades,
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'confirmDone') {
    modalRoot.appendChild(
      renderConfirmDialogModal({
        title: state.modal.title,
        message: state.modal.message,
        confirmLabel: state.modal.confirmLabel || 'Mark Done',
        onConfirm: state.modal.onConfirm,
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'scanSchedule') {
    modalRoot.appendChild(
      renderScheduleScanModal({
        onClose: closeModal,
        onExtract: extractScheduleFromAttachments,
        onSaveDrafts: async (drafts) => {
          const count = await saveExtractedClassesBatchCloud(state.user.uid, drafts);
          showToast(`Imported ${count} class ${count === 1 ? 'session' : 'sessions'}`);
        }
      })
    );
  } else if (state.modal.type === 'class') {
    modalRoot.appendChild(
      renderClassModal({
        session: state.modal.session || null,
        defaultDay: state.modal.defaultDay || state.selectedClassDay,
        onClose: closeModal,
        onSave: async (payload) => {
          await saveClassSessionsCloud(state.user.uid, payload);
          showToast(payload.editingDocId ? 'Class updated' : 'Class added');
        },
        onDelete: async (docId) => {
          await deleteClassSessionCloud(state.user.uid, docId);
          showToast('Class deleted');
        }
      })
    );
  } else if (state.modal.type === 'note') {
    modalRoot.appendChild(
      renderNoteModal({
        note: state.modal.note || null,
        onClose: closeModal,
        onSave: async (payload) => {
          await savePersonalNoteCloud(state.user.uid, payload);
          showToast(payload.editingDocId ? 'Note updated' : 'Note added');
        },
        onDelete: async (docId) => {
          await deletePersonalNoteCloud(state.user.uid, docId);
          if (state.detailNoteDocId === docId) {
            state.detailNoteDocId = null;
          }
          showToast('Note deleted');
        }
      })
    );
  } else if (state.modal.type === 'canvasConnect') {
    modalRoot.appendChild(
      renderCanvasConnectModal({
        connection: state.canvasConn,
        defaultProxyUrl: getCanvasProxyUrl(),
        onClose: closeModal,
        onConnectAndSync: handleConnectAndSyncCanvas,
        onImportIcsSnapshot: handleImportIcsSnapshot,
        onDisconnect: handleDisconnectCanvas
      })
    );
  } else if (state.modal.type === 'emailAuth') {
    modalRoot.appendChild(
      renderEmailAuthModal({
        onClose: closeModal,
        initialMode: state.modal.initialMode || 'signin',
        initialError: state.modal.initialError || '',
        onEmailSignIn: async ({ email, password }) => {
          await signInWithEmailAccount(email, password);
          showToast('Signed in with Gmail / Email');
        },
        onEmailSignUp: async ({ email, password, displayName }) => {
          await createEmailAccount(email, password, displayName);
          showToast('Account created and signed in');
        },
        onSendSignInLink: async (email) => {
          await sendSignInLinkForEmail(email);
          showToast('Sign-in link sent — check your Gmail inbox!');
        },
        onSendPasswordReset: async (email) => {
          await sendPasswordResetForEmail(email);
        },
        onGoogleFallback: handleSignIn
      })
    );
  } else if (state.modal.type === 'completeEmailLink') {
    const linkHref = state.modal.href || window.location.href;
    modalRoot.appendChild(
      renderCompleteEmailLinkModal({
        onClose: () => {
          clearPendingEmailLinkUrl();
          closeModal();
        },
        onComplete: async (email) => {
          await completeSignInWithEmailLink(email, linkHref);
          showToast('Signed in via Email Link!');
        }
      })
    );
  } else if (state.modal.type === 'linkPassword') {
    modalRoot.appendChild(
      renderLinkPasswordModal({
        email: state.user?.email || state.profile?.email || '',
        onClose: closeModal,
        onLinkPassword: async (password) => {
          await linkPasswordToCurrentUser(password);
          showToast('School login password saved — you can now sign in with Gmail & password!');
          render();
        }
      })
    );
  } else if (state.modal.type === 'autoRoutingGuide') {
    const aiAccess = state.modal.aiAccess || evaluateAiAccess(state.user, state.aiSubscription);
    modalRoot.appendChild(
      renderAutoRoutingGuideModal({
        aiAccess,
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'adminAi') {
    modalRoot.appendChild(
      renderAdminAiModal({
        requests: state.adminAiRequests,
        loading: state.adminAiLoading,
        error: state.adminAiError,
        presenceUsers: state.adminPresenceUsers,
        presenceLoading: state.adminPresenceLoading,
        presenceError: state.adminPresenceError,
        activeTab: state.adminModalTab,
        onTabChange: (tab) => {
          state.adminModalTab = tab;
        },
        needsEmailVerification: state.adminNeedsEmailVerification,
        verificationEmailSent: state.adminVerificationEmailSent,
        onSendVerificationEmail: handleSendAdminVerificationEmail,
        onRefresh: () => refreshAdminPanel({ silent: false }),
        onApprove: async (req, plan) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await approveAiAccessAdmin({
              studentUid: uid,
              email: req.email || '',
              displayName: req.displayName || '',
              plan,
              durationDays: 30,
              resetUsage: false
            });
            const approvedLabels = {
              BUNDLE_ALL: 'All-in-One Bundle (HK$50 · 80N + 100H + 100F)',
              NEON: 'Neon 4 (HK$20 · 50 req)',
              HYDROGEN: 'Hydrogen 4 (HK$15 · 100 req)',
              FLASH_38: 'Flash 3.8 (HK$8 · 100 req)'
            };
            showToast(`Approved ${req.email || uid} for ${approvedLabels[plan] || plan}!`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not approve request.');
          }
        },
        onApproveTopUp: async (req) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await approveAiTopUpAdmin({
              studentUid: uid,
              email: req.email || '',
              displayName: req.displayName || '',
              bonusRequests: 100,
              durationDays: 30
            });
            showToast(`Approved +100 requests (HK$5 · Flash/Hydrogen) for ${req.email || uid}!`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not approve +100 top-up.');
          }
        },
        onResetUsage: async (req) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await resetStudentUsageAdmin(uid);
            showToast(`Reset active model request counters for ${req.email || uid}.`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not reset usage.');
          }
        },
        onMarkReviewed: async (req) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await markAiPaymentReviewedAdmin(uid);
            showToast(`Marked ${req.email || uid}'s receipt as checked.`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not mark receipt as checked.');
          }
        },
        onRevoke: async (req) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await revokeAiAccessAdmin({
              studentUid: uid,
              email: req.email || '',
              displayName: req.displayName || ''
            });
            showToast(`Revoked / rejected AI access for ${req.email || uid}.`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not update access.');
          }
        },
        onDeleteRequest: async (req) => {
          const uid = req.studentUid || req.userId || req.docId;
          try {
            await deleteAiPaymentRequestAdmin(uid);
            state.adminAiRequests = (state.adminAiRequests || []).filter(
              (r) => (r.studentUid || r.userId || r.docId) !== uid
            );
            showToast(`Deleted rejected request from ${req.email || uid}.`);
            await refreshAdminAiRequests({ silent: true });
          } catch (err) {
            showToast(err?.message || 'Could not delete rejected request.');
          }
        },
        onClearRejected: async (rejectedReqs) => {
          const targets = Array.isArray(rejectedReqs) ? rejectedReqs : [];
          if (!targets.length) return;
          let deleted = 0;
          let firstErr = null;
          for (const req of targets) {
            const uid = req.studentUid || req.userId || req.docId;
            if (!uid) continue;
            try {
              await deleteAiPaymentRequestAdmin(uid);
              deleted++;
            } catch (err) {
              if (!firstErr) firstErr = err;
            }
          }
          if (deleted > 0) {
            showToast(`Cleared ${deleted} rejected request(s).`);
            await refreshAdminAiRequests({ silent: true });
          } else if (firstErr) {
            showToast(firstErr?.message || 'Could not clear rejected requests.');
          }
        },
        onClose: closeModal
      })
    );
  }
}

function renderAiSubscriptionAccountCard() {
  const access = evaluateAiAccess(state.user, state.aiSubscription);
  const reqStatus = String(state.aiPaymentRequest?.status || '').toUpperCase();
  const pendingCount = access.isAdmin
    ? countAdminAttentionRequests(state.adminAiRequests)
    : 0;

  const onlineUsersCount = access.isAdmin
    ? (state.adminPresenceUsers || []).filter((u) => Boolean(u?.online)).length
    : 0;

  if (access.isAdmin) {
    const adminBtnParts = [];
    if (onlineUsersCount > 0) adminBtnParts.push(`${onlineUsersCount} online`);
    if (pendingCount > 0) adminBtnParts.push(`${pendingCount} pending`);
    const adminBtnLabel = adminBtnParts.length
      ? `Open Admin Console (${adminBtnParts.join(' · ')})`
      : 'Open Admin Console';

    return el(
      'div',
      { className: 'card stack-md' },
      el(
        'div',
        { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('h2', { className: 'heading-md' }, 'Admin Console'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13px' } },
            'See who is currently online (updated only on sign-in, leave, or sign-out) and review student AlipayHK AI requests.'
          )
        ),
        el('span', { className: 'badge badge-primary' }, 'Admin · Unlimited')
      ),
      el(
        'div',
        { className: 'row-wrap' },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            onClick: openAdminAiModal
          },
          icon('lock', 16),
          adminBtnLabel
        )
      )
    );
  }

  const expiryText = access.expiresAtMillis
    ? new Date(access.expiresAtMillis).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '';
  const activeBuckets = Array.isArray(access.activeModelBuckets) ? access.activeModelBuckets : [];
  const statusBadge = access.allowed
    ? el('span', { className: 'badge badge-tertiary' }, `${access.planLabel} · ${access.remaining}/${access.monthlyLimit} left`)
    : reqStatus === 'PENDING'
      ? el('span', { className: 'badge badge-warn' }, 'AlipayHK Pending')
      : access.freeLiteRemaining > 0
        ? el('span', { className: 'badge badge-primary' }, `3.5 Lite Free · ${access.freeLiteRemaining}/${access.freeLiteLimit} left`)
        : el('span', { className: 'badge badge-neutral' }, 'Free Limit Used');

  const desc = access.allowed
    ? `Active through ${expiryText || 'this period'} (${access.requestsUsed} of ${access.monthlyLimit} total requests used). Add another model pack anytime — each model keeps its own counter.`
    : access.reason === 'quota_reached'
      ? `You used all ${access.monthlyLimit} active requests. Add a model pack, grab the All-in-One Bundle (HK$50), or top up Flash/Hydrogen (+100 for HK$5).`
      : reqStatus === 'PENDING'
        ? 'Your AlipayHK payment request is awaiting admin approval. Access updates automatically once confirmed.'
        : access.freeLiteRemaining > 0
          ? `You have ${access.freeLiteRemaining} of ${access.freeLiteLimit} free Gemini 3.5 Lite requests left (photos only; no Circle to Search or PDF/file uploads). Upgrade anytime for 3.8 Flash, 4 Hydrogen & 4 Neon.`
          : 'You used all 100 free Gemini 3.5 Lite requests. Upgrade via AlipayHK from HK$8 to unlock 3.8 Flash, 4 Hydrogen, 4 Neon, Circle to Search & PDF uploads.';

  const bucketStrip =
    activeBuckets.length > 0
      ? el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...activeBuckets.map((b) =>
            el(
              'span',
              { className: b.remaining > 0 ? 'badge badge-primary' : 'badge badge-warn' },
              `${b.shortLabel} ${b.remaining}/${b.limit} left`
            )
          )
        )
      : null;

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } },
      el('h2', { className: 'heading-md' }, 'Gemini Study AI'),
      statusBadge
    ),
    bucketStrip,
    el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, desc),
    el(
      'div',
      { className: 'row-wrap' },
      el(
        'button',
        {
          type: 'button',
          className: access.canChat ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
          onClick: () => openGeminiOverlay({ topUp: !access.canChat })
        },
        icon('sparkle', 16),
        access.canChat ? 'Open Study Helper' : 'View AlipayHK Packs'
      ),
      access.canChat && (access.canAddModels || !access.allowed)
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => openGeminiOverlay({ topUp: true })
            },
            icon('plus', 15),
            access.allowed ? 'Add Model' : 'Upgrade'
          )
        : null
    )
  );
}

/* ---------- BOOTSTRAP ---------- */

function bindViewportMetrics() {
  const vv = window.visualViewport;
  const isIosStandalone = (() => {
    const standalone =
      window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (!standalone) return false;
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  })();

  const sync = () => {
    const root = document.documentElement;
    const rootStyle = root.style;
    const innerW = window.innerWidth || root.clientWidth || 0;
    const innerH = window.innerHeight || root.clientHeight || 0;
    const vvH = vv ? vv.height : innerH;
    const vvTop = vv ? vv.offsetTop : 0;
    const keyboardOpen = innerH - vvH > 100;

    if (keyboardOpen) {
      rootStyle.setProperty('--vvh', `${Math.round(vvH)}px`);
      rootStyle.setProperty('--vvt', `${Math.round(vvTop)}px`);
      rootStyle.setProperty('--app-height', `${Math.round(vvH)}px`);
      rootStyle.setProperty('--icb-gap', '0px');
      return;
    }

    rootStyle.removeProperty('--vvh');
    rootStyle.removeProperty('--vvt');

    if (isIosStandalone) {
      const isPortrait = innerH >= innerW;
      const sw = window.screen?.width || 0;
      const sh = window.screen?.height || 0;
      const screenShort = Math.min(sw, sh);
      const screenLong = Math.max(sw, sh);
      const expectedW = isPortrait ? screenShort : screenLong;
      const expectedH = isPortrait ? screenLong : screenShort;
      const isFullScreen = expectedW > 0 && Math.abs(innerW - expectedW) <= 4;

      if (isFullScreen && expectedH > 0) {
        const fullH = Math.max(innerH, expectedH);
        const icbGap = Math.max(0, Math.round(fullH - innerH));
        rootStyle.setProperty('--app-height', `${Math.round(fullH)}px`);
        rootStyle.setProperty('--icb-gap', `${icbGap}px`);

        const rawSafeBottom = parseFloat(getComputedStyle(root).getPropertyValue('--env-safe-bottom')) || 0;
        if (icbGap > 0 && rawSafeBottom < 1 && screenLong >= 812) {
          rootStyle.setProperty('--safe-bottom', `${isPortrait ? 34 : 21}px`);
        } else {
          rootStyle.removeProperty('--safe-bottom');
        }

        if (window.scrollY !== 0) {
          window.scrollTo(0, 0);
        }
        return;
      }
    }

    rootStyle.removeProperty('--app-height');
    rootStyle.removeProperty('--icb-gap');
    rootStyle.removeProperty('--safe-bottom');
  };

  sync();
  if (vv) {
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
  }
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', () => {
    sync();
    setTimeout(sync, 120);
  });
  window.addEventListener('pageshow', sync);
  window.addEventListener('focusout', () => {
    setTimeout(sync, 120);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      sync();
    }
  });
}

async function bootstrap() {
  applyTheme(state.theme);
  bindViewportMetrics();
  registerServiceWorker();
  fetchBuildInfo();

  let fbResult = { ready: false };
  try {
    fbResult = await initFirebase();
  } catch (err) {
    console.warn('Bootstrap Firebase init failed:', err?.message || err);
    fbResult = { ready: false };
  }
  state.firebaseReady = Boolean(fbResult?.ready);

  if (!fbResult?.ready) {
    state.booting = false;
    render();
    return;
  }

  // Handle returning from a Firebase Passwordless Email Sign-In Link
  if (isPendingEmailLinkUrl(window.location.href)) {
    const savedEmail = getPendingEmailLinkAddress();
    const pendingHref = window.location.href;
    if (savedEmail) {
      try {
        await completeSignInWithEmailLink(savedEmail, pendingHref);
        showToast('Signed in via Email Link!');
      } catch (err) {
        state.modal = {
          type: 'emailAuth',
          initialMode: 'emaillink',
          initialError: err?.message || 'Could not complete sign-in with that email link. Request a fresh link below.'
        };
      }
    } else {
      state.modal = { type: 'completeEmailLink', href: pendingHref };
    }
  }

  if (!visibilitySyncBound) {
    visibilitySyncBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        reconcileFocusTimer();
        checkForAppUpdate({ silent: true, forceReload: false });
        if (state.user) {
          setUserPresenceCloud(state.user, true).catch(() => {});
        }
        if (state.user && isCanvasConnected() && !state.canvasSyncing) {
          const last = state.canvasConn?.lastSyncMillis || 0;
          if (Date.now() - last > CANVAS_RESUME_STALE_MS) {
            runCanvasSync({ silent: true });
          }
        }
      } else if (document.visibilityState === 'hidden') {
        if (state.user) {
          setUserPresenceCloud(state.user, false, { keepalive: true }).catch(() => {});
        }
      }
    });
    window.addEventListener('pagehide', () => {
      if (state.user) {
        setUserPresenceCloud(state.user, false, { keepalive: true }).catch(() => {});
      }
    });
    window.addEventListener('online', () => {
      if (state.syncError && /offline|cached|unreachable|paused/i.test(state.syncError)) {
        state.syncError = null;
        render();
      }
      if (state.user) {
        if (document.visibilityState === 'visible') {
          setUserPresenceCloud(state.user, true).catch(() => {});
        }
        reconnectCloudSync(state.user.uid).then((res) => {
          if (!state.user) return;
          if (!res?.ok) {
            state.syncError = res?.message || state.syncError;
            render();
            return;
          }
          attachWorkspaceSubscription(state.user);
          if (pendingCloudCanvasMirror) {
            flushPendingCanvasCloudMirror({ showFeedback: false });
          }
        });
        if (!state.profile) {
          ensureUserProfile(state.user).catch(() => {});
        }
        if (isCanvasConnected() && !state.canvasSyncing) {
          const last = state.canvasConn?.lastSyncMillis || 0;
          if (Date.now() - last > CANVAS_BOOT_STALE_MS) {
            runCanvasSync({ silent: true });
          }
        }
      }
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        reconcileFocusTimer();
        checkForAppUpdate({ silent: true, forceReload: false });
        if (state.user && document.visibilityState === 'visible') {
          setUserPresenceCloud(state.user, true).catch(() => {});
        }
      }
    });
  }

  let initialAuthResolved = false;
  onAuthChanged(async (user) => {
    try {
      const nextUid = user?.uid || '';
      if (!user || nextUid !== activeAuthUid) {
        clearPresenceSessionCache();
        resetWorkspaceStateForAccountSwitch();
      } else {
        stopCanvasAutoSyncLoop();
        stopFocusTicker();
        if (unsubWorkspace) {
          unsubWorkspace();
          unsubWorkspace = null;
        }
        state.syncError = null;
        state.cloudCanvasLoaded = false;
      }

      activeAuthUid = nextUid;
      state.user = user;
      state.booting = false;
      state.authBusy = false;

      if (user) {
        state.showLanding = false;
        state.authError = null;
        try {
          if (document.visibilityState === 'visible') {
            setUserPresenceCloud(user, true).catch(() => {});
          }
          state.canvasConn = loadSavedCanvasConnection(user.uid);
          state.hiddenDueCourseIds = loadHiddenDueCourseIds(user.uid);
          state.excludedGradeCourseIds = loadExcludedGradeCourseIds(user.uid);
          const cachedData = loadCachedCanvasData(user.uid);
          if (cachedData) {
            if (cachedData.courses.length) state.courses = cachedData.courses;
            if (cachedData.items.length) state.items = dedupeAcademicItems(cachedData.items);
            if (cachedData.announcements?.length) state.announcements = cachedData.announcements;
          }
          const cachedChats = loadCachedGeminiChats(user.uid);
          if (cachedChats.length) {
            state.geminiChats = cachedChats;
          }
          reconcileFocusTimer();
          attachWorkspaceSubscription(user);
          startCanvasAutoSyncLoop({ triggerIfStale: true });
          if (isAdminUser(user)) {
            refreshAdminAiRequests({ silent: true });
          }
        } catch (setupErr) {
          console.warn('Workspace startup warning:', setupErr?.message || setupErr);
        }
      } else if (!initialAuthResolved) {
        state.showLanding = true;
      }
    } finally {
      initialAuthResolved = true;
      render();
    }
  });
}

function initMainTabSwipeGesture() {
  if (!appRoot) return;
  let swipe = null;

  function hasHorizontalScrollableAncestor(target) {
    let node = target instanceof Element ? target : null;
    while (node && node !== appRoot) {
      if (
        node.matches(
          '.lg-nav-wrapper, .lg-slider-ready, [data-lg-slider-id], input, textarea, select, [contenteditable="true"], .theme-preset-strip, .chip-row'
        )
      ) {
        return true;
      }
      if (node.scrollWidth > node.clientWidth + 8) {
        const ox = window.getComputedStyle(node).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  appRoot.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches || e.touches.length !== 1) {
        swipe = null;
        return;
      }
      if (
        state.booting ||
        state.showLanding ||
        !state.user ||
        state.geminiOpen ||
        state.detailNoteDocId ||
        state.detailItemKey ||
        state.modal ||
        (modalRoot && modalRoot.children.length > 0)
      ) {
        swipe = null;
        return;
      }
      if (hasHorizontalScrollableAncestor(e.target)) {
        swipe = null;
        return;
      }
      const touch = e.touches[0];
      swipe = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        startTime: performance.now(),
        axis: null
      };
    },
    { passive: true }
  );

  appRoot.addEventListener(
    'touchmove',
    (e) => {
      if (!swipe || !e.touches || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - swipe.startX;
      const dy = touch.clientY - swipe.startY;
      swipe.lastX = touch.clientX;
      if (!swipe.axis) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
          swipe = null;
          return;
        }
        if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          swipe.axis = 'x';
        }
      }
    },
    { passive: true }
  );

  appRoot.addEventListener(
    'touchend',
    () => {
      if (!swipe || swipe.axis !== 'x') {
        swipe = null;
        return;
      }
      const dx = swipe.lastX - swipe.startX;
      const dt = Math.max(1, performance.now() - swipe.startTime);
      swipe = null;

      const passedThreshold = Math.abs(dx) >= 56 || (Math.abs(dx) >= 36 && dt < 280);
      if (!passedThreshold) return;

      const curIdx = TABS.findIndex((t) => t.id === state.activeTab);
      if (curIdx === -1) return;
      const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
      if (nextIdx >= 0 && nextIdx < TABS.length) {
        navigateToTab(TABS[nextIdx].id);
      }
    },
    { passive: true }
  );

  appRoot.addEventListener(
    'touchcancel',
    () => {
      swipe = null;
    },
    { passive: true }
  );
}

initLiquidGlassStage();
initMainTabSwipeGesture();
bootstrap();
