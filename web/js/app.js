import { el, icon } from './dom.js?v=86';
import {
  animateCardToDetail,
  animateDetailBackToCard,
  animateSheetBackToTrigger,
  animateSheetFromTrigger,
  animateTabPanelInterruptible,
  animatedScrollToTarget,
  applyTriggerOriginToElement,
  attachNoteDragLift,
  captureCardTransitionOrigin,
  captureFlipPositions,
  clearAsyncActionSuccess,
  collapseRowAndRun,
  consumeJustCompleted,
  createButtonCheckNode,
  createButtonSpinnerNode,
  createCheckmarkSvg,
  createDueTodayLogoSvg,
  createExpandableSearchControl,
  createMorphIconSvg,
  createOdometerNode,
  createSkeletonList,
  createSmoothCounterNode,
  createToastStackController,
  createWordmarkLettersNode,
  crossfadeSwapIcon,
  enhanceTabPillGlides,
  getRecentTriggerElement,
  installBorderBeamLifecycleController,
  installCardMouseSpotlight,
  installPrimaryMagneticButtons,
  installToggleSquashEnhancer,
  installTriggerOriginTracker,
  isAsyncActionSuccess,
  markAsyncActionSuccess,
  markCheckCompletedNow,
  markSkeletonHandoffArrival,
  playFlipTransitions,
  resolveSkeletonHandoffState,
  runFlipReorder,
  runThemeCircularWipe,
  runViewTransitionUpdate,
  shouldTriggerCompletionConfetti,
  sortBySavedNoteOrder,
  syncStageFocus,
  syncToggleSquashStates,
  triggerCompletionConfetti,
  wrapCardWithSwipeActions
} from './motion-effects.js?v=10';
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
  extractGreetingName,
  findMatchingCourseForSession,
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
  resolveGreetingName,
  shortDayLabel,
  detectPlatform
} from './formatters.js?v=34';
import {
  clearPendingEmailLinkUrl,
  clearPresenceSessionCache,
  completeSignInWithEmailLink,
  createEmailAccount,
  currentUserHasPasswordProvider,
  deleteAllUserWorkspaceDataCloud,
  deleteCanvasIntegrationCloud,
  deleteClassSessionCloud,
  deleteGeminiChatCloud,
  deletePersonalNoteCloud,
  ensureUserProfile,
  fetchAllUserPresenceAdmin,
  friendlyCloudError,
  getCanvasProxyUrl,
  getCurrentFirebaseIdToken,
  getPendingEmailLinkAddress,
  initFirebase,
  isAdminUser,
  isOfflineFirestoreError,
  isPendingEmailLinkUrl,
  linkPasswordToCurrentUser,
  markAllAnnouncementsReadCloud,
  onAuthChanged,
  purgeStaleFirestoreIndexedDb,
  reconnectCloudSync,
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
  subscribeUserWorkspace,
  syncCanvasWorkspaceToCloud,
  toggleNoteFieldCloud,
  updateAcademicItemStatus,
  updateAnnouncementReadCloud,
  updateReminderPreferencesCloud,
  updateShowCompletedPref,
  upsertAcademicItemSubmissionCloud,
  withFirestoreTimeout
} from './firebase.js?v=95';
import { renderEmbeddedGetAppCard, renderLandingHub } from './landing.js?v=109';
import {
  formatRelativePostedTime,
  renderAdminPresenceModal,
  renderAllAnnouncementsModal,
  renderAnnouncementDetailModal,
  renderClassModal,
  renderCompleteEmailLinkModal,
  renderConfirmDialogModal,
  renderCourseVisibilityModal,
  renderDeleteAccountModal,
  renderEmailAuthModal,
  renderFeedbackModal,
  renderIosInstallModal,
  renderLinkPasswordModal,
  renderNoteModal,
  renderScheduleScanModal
} from './modals.js?v=111';
import { handlePrivacyLinkClick, isPrivacyModalOpen, openPrivacyModal } from './privacy-modal.js?v=7';
import { handleTermsLinkClick, isTermsModalOpen, openTermsModal } from './terms-modal.js?v=4';
import {
  handleAccessibilityLinkClick,
  isAccessibilityModalOpen,
  openAccessibilityModal
} from './accessibility-modal.js?v=7';
import { renderInteractiveDemoShell } from './sample-demo.js?v=9';
import { renderOnboardingWizardModal } from './onboarding.js?v=4';
import {
  extractScheduleLocallyFromScreenshots,
  parseScheduleFromPlainText
} from './schedule-scanner.js?v=2';
import {
  applySubmissionDtoToItem,
  clearCanvasConnection,
  fetchCanvasSnapshot,
  fetchSingleAssignmentSubmission,
  loadCachedCanvasData,
  loadSavedCanvasConnection,
  normalizeCanvasConnectionRecord,
  saveCachedCanvasData,
  saveCanvasConnection
} from './canvas.js?v=55';
import { renderCanvasConnectModal } from './canvas-modal.js?v=64';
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
} from './focus-tab.js?v=63';
import {
  getLiquidGlassBottomNav,
  initLiquidGlassStage,
  isNavWheelScrubbing,
  notifyLiquidGlassLayout,
  wakeLiquidGlassStage
} from './liquid-glass-nav.js?v=125';
import {
  markScrollReveal,
  observeScrollReveals,
  resetScrollRevealScope
} from './scroll-reveal.js?v=6';
import { initGlobalHoverWheelScrolling } from './wheel-scroll.js?v=4';
import { applyRubberBandContainers, initRubberBandScrolling } from './rubber-band.js?v=5';
import {
  DEFAULT_THEME_PALETTE,
  THEME_PRESETS,
  applyCustomThemePalette,
  loadCustomThemePalette,
  renderThemeStudioCard,
  saveCustomThemePalette
} from './theme-studio.js?v=116';
import { renderNoteDetailScreen } from './note-detail.js?v=8';
import { renderAssignmentDetailScreen } from './assignment-detail.js?v=7';
import {
  formatNoteScheduleSummary,
  isDailyRecurringNote,
  isNoteReminderPast
} from './note-reminder.js?v=2';
import { PRESENCE_HEARTBEAT_MS } from './presence-utils.js?v=1';

installTriggerOriginTracker();
installToggleSquashEnhancer();
installPrimaryMagneticButtons({ onFrameWake: wakeLiquidGlassStage });
installCardMouseSpotlight();
installBorderBeamLifecycleController();

const FALLBACK_WEB_APP_VERSION = 'v145';

function parseWebVersionNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  const match = String(raw || '').trim().match(/^v?(\d+)$/i);
  return match ? Number(match[1]) : 0;
}

function readInitialWebVersion() {
  try {
    const meta = document.querySelector('meta[name="duetoday-web-version"]');
    const num = parseWebVersionNumber(meta?.getAttribute('content'));
    if (num > 0) return `v${num}`;
  } catch {
    // Fall back to baseline version
  }
  return FALLBACK_WEB_APP_VERSION;
}

const INITIAL_WEB_APP_VERSION = readInitialWebVersion();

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
const liveStatusRegion = document.getElementById('live-status-region');
const liveAlertRegion = document.getElementById('live-alert-region');
let lastModalTriggerEl = null;
let activeModalFocusTrap = null;

function announceLiveRegion(region, message) {
  if (!region) return;
  const text = String(message || '').trim();
  if (!text) return;
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = text;
  });
}

function announceStatus(message) {
  announceLiveRegion(liveStatusRegion, message);
}

function announceAlert(message) {
  announceLiveRegion(liveAlertRegion, message);
}

function openPrivacyModalWithLinks(options = {}) {
  openPrivacyModal({
    ...options,
    onOpenTerms: openTermsModalWithLinks
  });
}

function openTermsModalWithLinks(options = {}) {
  openTermsModal({
    ...options,
    onOpenPrivacy: openPrivacyModalWithLinks
  });
}

function openAccessibilityModalWithLinks(options = {}) {
  openAccessibilityModal({
    ...options,
    onOpenPrivacy: openPrivacyModalWithLinks,
    onOpenTerms: openTermsModalWithLinks,
    onOpenFeedback: ({ category = 'accessibility' } = {}) =>
      openModal({ type: 'feedback', initialCategory: category })
  });
}

const platform = detectPlatform();

const state = {
  booting: true,
  bootError: null,
  firebaseReady: false,
  user: null,
  authBusy: false,
  authError: null,
  showLanding: true,
  demoMode: false,
  activeTab: 'today',
  theme: loadSavedTheme(),
  customTheme: loadCustomThemePalette(loadSavedTheme()),
  webVersion: INITIAL_WEB_APP_VERSION,
  webVersionInfo: null,
  availableWebVersion: null,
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
  workspaceLoaded: false,
  signOutBusy: false,
  exportBusy: false,

  // Tab UI filter state
  selectedClassDay: currentIsoDayOfWeek(),
  dueSearch: '',
  dueCourseId: null,
  hiddenDueCourseIds: new Set(),
  excludedGradeCourseIds: new Set(),
  dueFilter: 'todo', // 'todo' | 'all' | 'done'
  dueAttentionFilter: 'all', // 'all' | 'missing' | 'graded_missing' | 'late'
  dueSort: 'due_date', // 'due_date' | 'name' | 'status'
  noteFilter: 'todo', // 'todo' | 'reminders' | 'pinned' | 'done'
  notesSort: 'custom', // 'custom' | 'name' | 'status'
  classesSort: 'time', // 'time' | 'name'

  // Gemini Study Helper state
  geminiOpen: false,
  geminiMessages: [],
  geminiDraft: '',
  geminiAttachments: [],
  geminiStreaming: false,
  geminiChats: [],
  activeGeminiChatId: null,
  activeGeminiChatTitle: '',
  geminiHistoryOpen: false,

  // Admin Console (Active Users) state
  adminPresenceUsers: [],
  adminPresenceLoading: false,
  adminPresenceError: '',
  adminNeedsEmailVerification: false,
  adminVerificationEmailSent: false,

  // Automatic Canvas LMS sync state
  canvasConn: null,
  cloudCanvasMeta: null,
  cloudCanvasLoaded: false,
  canvasSyncing: false,
  canvasSyncError: null,
  showOlderAnnouncements: false,
  announcementsCollapsed: false,
  dismissedAnnouncementIds: new Set(),
  reminderSavedAtMs: 0,
  reminderTestStatus: '',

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
let dueCourseWrapHost = null;
let dueCourseHost = null;
let dueHiddenBannerHost = null;
let dueResultsHost = null;
let pendingSwWaitingWorker = null;
let swUpdateToastShown = false;
let swUpdateApplying = false;
let swReloadTriggered = false;
let swPromptedWorkers = new WeakSet();
const inFlightItemToggles = new Set();
const inFlightNoteMutations = new Set();
let deleteAccountInFlight = false;
let disconnectCanvasInFlight = false;
let storageSyncBound = false;
const CROSS_TAB_ACCOUNT_EVENT_KEY = 'duetoday_account_event_v1';
let canvasAutoSyncTimer = null;
let focusTickerInterval = null;
let visibilitySyncBound = false;
let swRegistration = null;
let lastSwUpdateCheckMs = 0;
let authAttemptSeq = 0;
let bootstrapRunSeq = 0;
let unsubAuthState = null;
let startupAuthWatchdogTimer = null;
let onboardingCheckedUid = '';
let pendingOnboardingTimer = null;
let presenceHeartbeatTimer = null;

const STARTUP_INIT_FIREBASE_TIMEOUT_MS = 8500;
const STARTUP_EMAIL_LINK_TIMEOUT_MS = 8000;
const STARTUP_AUTH_WATCHDOG_TIMEOUT_MS = 6500;

function stopPresenceHeartbeat() {
  if (presenceHeartbeatTimer) {
    clearInterval(presenceHeartbeatTimer);
    presenceHeartbeatTimer = null;
  }
}

function startPresenceHeartbeat() {
  stopPresenceHeartbeat();
  if (!state.user || document.visibilityState !== 'visible') return;
  presenceHeartbeatTimer = setInterval(() => {
    if (!state.user || document.visibilityState !== 'visible') {
      stopPresenceHeartbeat();
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    setUserPresenceCloud(state.user, true, { forceRefresh: true }).catch(() => {});
  }, PRESENCE_HEARTBEAT_MS);
}

try {
  window.__dueTodayBoot?.markStarted?.();
} catch {
  // Ignore watchdog handoff errors in restricted environments
}

// UI motion & scroll preservation state (kept separate from background sync renders)
let pendingNavAnim = null;
let pendingFocusGeminiInput = false;
let pendingModalCloseTimer = null;
let cancelModalCloseAnim = null;
let lastAnimatedModalObj = null;
let pendingGeminiCloseTimer = null;
let pendingNoteDetailCloseTimer = null;
let cancelDetailNoteCloseAnim = null;
let isClosingNoteDetail = false;
let detailNoteSessionSeq = 0;
let activeDetailNoteOrigin = null;
let lastDetailNoteTriggerEl = null;
let pendingItemDetailCloseTimer = null;
let cancelDetailItemCloseAnim = null;
let pendingItemDetailPostAnimTimer = null;
let lastItemDetailOpenedAtMs = 0;
let detailItemSessionSeq = 0;
let isClosingAssignmentDetail = false;
let activeDetailItemOrigin = null;
let lastDetailItemTriggerEl = null;
let lastProgressPct = null;
let landingAnimDone = false;

const CANVAS_AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const CANVAS_BOOT_STALE_MS = 2 * 60 * 1000;
const CANVAS_RESUME_STALE_MS = 5 * 60 * 1000;
const CANVAS_STALE_24H_MS = 24 * 60 * 60 * 1000;
const SW_UPDATE_THROTTLE_MS = 20 * 1000;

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

function announcementsCollapsedStorageKey(uid) {
  const clean = String(uid || '').trim();
  return `duetoday_announcements_collapsed_v1_${clean || 'device'}`;
}

function loadAnnouncementsCollapsed(uid) {
  try {
    return localStorage.getItem(announcementsCollapsedStorageKey(uid)) === '1';
  } catch {
    return false;
  }
}

function saveAnnouncementsCollapsed(uid, collapsed) {
  const next = Boolean(collapsed);
  state.announcementsCollapsed = next;
  try {
    localStorage.setItem(announcementsCollapsedStorageKey(uid), next ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  return next;
}

state.announcementsCollapsed = loadAnnouncementsCollapsed('');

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
}

function updateCustomTheme(nextPalette, { rerender = true } = {}) {
  state.customTheme = { ...nextPalette };
  saveCustomThemePalette(state.customTheme);
  state.theme = applyCustomThemePalette(state.customTheme);
  if (rerender) {
    render();
  }
}

function resetCustomTheme() {
  updateCustomTheme({ ...DEFAULT_THEME_PALETTE }, { rerender: true });
  showToast('Reset to Obsidian & White');
}

function toggleTheme(eventOrOpts, maybeOpts) {
  const isEvent =
    eventOrOpts &&
    typeof eventOrOpts === 'object' &&
    ('clientX' in eventOrOpts || 'currentTarget' in eventOrOpts || eventOrOpts instanceof Element);
  const triggerEvt = isEvent ? eventOrOpts : null;
  const opts = isEvent ? maybeOpts : eventOrOpts;
  const shouldRerender = opts && typeof opts === 'object' && 'rerender' in opts ? Boolean(opts.rerender) : true;
  const targetPresetId = state.theme === 'dark' ? 'crystal_light' : 'obsidian_white';
  const preset = THEME_PRESETS.find((p) => p.id === targetPresetId);

  lastThemeIconSwapAtMs = Date.now();
  runThemeCircularWipe(triggerEvt, () => {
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
        { rerender: shouldRerender }
      );
    } else {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      if (shouldRerender) render();
    }
  });
}

let toastStackController = null;
let hasCompletedInitialBoot = false;
const visitedTabScopes = new Set();
let lastThemeIconSwapAtMs = 0;
const recentPinToggleAtMs = new Map();
const recentAnnReadToggleAtMs = new Map();
const recentlyRestoredRowIds = new Map();

function markRowRestored(id) {
  if (!id) return;
  recentlyRestoredRowIds.set(String(id), Date.now());
}

function consumeRowRestored(id) {
  if (!id) return false;
  const k = String(id);
  const ts = recentlyRestoredRowIds.get(k);
  if (!ts) return false;
  recentlyRestoredRowIds.delete(k);
  return Date.now() - ts <= 1200;
}

function showToast(message, options = {}) {
  if (!toastRoot || !message) return;
  if (!toastStackController) {
    toastStackController = createToastStackController(toastRoot, el);
    window.addEventListener('pagehide', () => toastStackController?.flushPending?.());
  }
  toastStackController.push(message, options);
  announceStatus(options?.actionLabel ? `${message}. ${options.actionLabel} available.` : message);
}

async function copyText(text, successMsg) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      if (successMsg) showToast(successMsg);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = String(text ?? '');
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand?.('copy');
    ta.remove();
    if (ok) {
      if (successMsg) showToast(successMsg);
      return true;
    }
  } catch {
    // Fall through to error toast
  }
  showToast('Could not copy automatically — please copy manually.');
  return false;
}

function triggerSwReloadOnce() {
  if (swReloadTriggered) return;
  swReloadTriggered = true;
  window.location.reload();
}

function isGenuineWaitingServiceWorker(waitingWorker) {
  if (!waitingWorker || !('serviceWorker' in navigator)) return false;
  const controller = navigator.serviceWorker.controller;
  // Never show an update prompt on first install (no existing controller) or if the worker is already active/redundant.
  if (!controller) return false;
  if (waitingWorker === controller) return false;
  if (waitingWorker.state && waitingWorker.state !== 'installed') return false;
  return true;
}

let promptedWebVersion = '';

function getDisplayedWebVersion() {
  return state.webVersion || INITIAL_WEB_APP_VERSION;
}

function getWebUpdateToastMessage(nextVersion = '') {
  const current = getDisplayedWebVersion();
  const target = nextVersion || state.availableWebVersion || '';
  if (target && target !== current) {
    return `Web update ready (${current} → ${target}) — Refresh`;
  }
  return 'Web update available — Refresh';
}

function promptWebVersionUpdate(nextVersion) {
  if (!nextVersion || swUpdateApplying || swReloadTriggered) return;
  if (promptedWebVersion === nextVersion && swUpdateToastShown) return;
  promptedWebVersion = nextVersion;
  swUpdateToastShown = true;
  showToast(getWebUpdateToastMessage(nextVersion), {
    actionLabel: 'Refresh',
    durationMs: 0,
    onAction: () => {
      if (swUpdateApplying) return;
      swUpdateApplying = true;
      checkForAppUpdate({ silent: false, forceReload: true });
    }
  });
}

function promptServiceWorkerUpdate(waitingWorker) {
  if (swUpdateApplying || swReloadTriggered) return;
  if (!isGenuineWaitingServiceWorker(waitingWorker)) return;
  if (swPromptedWorkers.has(waitingWorker)) return;
  swPromptedWorkers.add(waitingWorker);
  pendingSwWaitingWorker = waitingWorker;
  if (swUpdateToastShown) return;
  swUpdateToastShown = true;
  showToast(getWebUpdateToastMessage(), {
    actionLabel: 'Refresh',
    durationMs: 0,
    onAction: () => {
      if (swUpdateApplying) return;
      swUpdateApplying = true;
      const target = pendingSwWaitingWorker || waitingWorker;
      if (!target || target.state === 'activated') {
        triggerSwReloadOnce();
        return;
      }
      if (target.state === 'redundant') {
        swUpdateApplying = false;
        swUpdateToastShown = false;
        return;
      }
      target.addEventListener('statechange', () => {
        if (target.state === 'activated') {
          triggerSwReloadOnce();
        }
      });
      try {
        target.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        triggerSwReloadOnce();
      }
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && (swUpdateApplying || swUpdateToastShown)) {
      triggerSwReloadOnce();
    }
  });

  const startRegistration = () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        lastSwUpdateCheckMs = Date.now();
        if (reg.waiting && isGenuineWaitingServiceWorker(reg.waiting)) {
          fetchWebVersionInfo({ checkForUpdate: true }).finally(() => {
            promptServiceWorkerUpdate(reg.waiting);
          });
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              const candidate = reg.waiting || installing;
              if (isGenuineWaitingServiceWorker(candidate)) {
                fetchWebVersionInfo({ checkForUpdate: true }).finally(() => {
                  promptServiceWorkerUpdate(candidate);
                });
              }
            }
          });
        });
        return reg.update().catch(() => {});
      })
      .catch(() => {
        // Non-fatal in preview contexts
      });
  };

  if (document.readyState === 'complete') {
    startRegistration();
  } else {
    window.addEventListener('load', startRegistration, { once: true });
  }
}

async function checkForAppUpdate({ silent = false, forceReload = false } = {}) {
  const now = Date.now();
  if (silent && !forceReload && now - lastSwUpdateCheckMs < SW_UPDATE_THROTTLE_MS) return;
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
      const targetVer = state.availableWebVersion || getDisplayedWebVersion();
      nextUrl.searchParams.set('v', `${targetVer}_${Date.now()}`);
      window.location.replace(nextUrl.toString());
      return;
    }

    await fetchWebVersionInfo({ checkForUpdate: true });

    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update().catch(() => {});
        if (reg.waiting && isGenuineWaitingServiceWorker(reg.waiting)) {
          promptServiceWorkerUpdate(reg.waiting);
        }
      }
    }
  } catch {
    if (forceReload) {
      window.location.reload();
    }
  }
}

function isValidWebVersionInfo(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return parseWebVersionNumber(data.versionNumber || data.version) > 0;
}

async function fetchWebVersionInfo({ checkForUpdate = false } = {}) {
  try {
    const res = await fetch(`./web-version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const parsed = await res.json();
    if (!isValidWebVersionInfo(parsed)) return null;

    const remoteNum = parseWebVersionNumber(parsed.versionNumber || parsed.version);
    const remoteVersion = `v${remoteNum}`;
    const currentNum = parseWebVersionNumber(state.webVersion || INITIAL_WEB_APP_VERSION);
    const initialNum = parseWebVersionNumber(INITIAL_WEB_APP_VERSION);
    state.webVersionInfo = parsed;

    const hasNewerVersion = remoteNum > currentNum;
    const bootedFromOlderCachedShell =
      !checkForUpdate &&
      remoteNum > initialNum &&
      'serviceWorker' in navigator &&
      Boolean(navigator.serviceWorker.controller);

    if (checkForUpdate && hasNewerVersion) {
      const changed = state.availableWebVersion !== remoteVersion;
      state.availableWebVersion = remoteVersion;
      promptWebVersionUpdate(remoteVersion);
      if (changed) render();
    } else if (bootedFromOlderCachedShell) {
      state.availableWebVersion = remoteVersion;
      promptWebVersionUpdate(remoteVersion);
    } else if (remoteNum > currentNum) {
      state.webVersion = remoteVersion;
      render();
    }
    return parsed;
  } catch {
    return null;
  }
}

function isValidBuildInfo(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return Boolean(
    (typeof data.versionName === 'string' && data.versionName.trim()) ||
    (typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes) && data.sizeBytes > 0) ||
    (typeof data.sha256 === 'string' && data.sha256.trim()) ||
    (typeof data.builtAtIso === 'string' && data.builtAtIso.trim())
  );
}

async function fetchBuildInfo() {
  try {
    const res = await fetch(`./downloads/build-info.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const parsed = await res.json();
      if (isValidBuildInfo(parsed)) {
        state.buildInfo = parsed;
        render();
      }
    }
  } catch {
    // Expected if build-info.json is not deployed on this host; Platforms card shows GitHub Releases fallback
  }
}

function openModal(modalDescriptor, sourceEl = null) {
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  if (cancelModalCloseAnim) {
    cancelModalCloseAnim();
    cancelModalCloseAnim = null;
  }
  const activeEl = document.activeElement;
  const recentTrigger = getRecentTriggerElement();
  const candidate =
    sourceEl instanceof HTMLElement
      ? sourceEl
      : recentTrigger instanceof HTMLElement && (!modalRoot || !modalRoot.contains(recentTrigger))
        ? recentTrigger
        : activeEl instanceof HTMLElement &&
            activeEl !== document.body &&
            (!modalRoot || !modalRoot.contains(activeEl))
          ? activeEl
          : null;
  if (candidate) {
    lastModalTriggerEl = candidate;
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
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  if (cancelDetailItemCloseAnim) {
    cancelDetailItemCloseAnim();
    cancelDetailItemCloseAnim = null;
  }
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  lastItemDetailOpenedAtMs = 0;
  isClosingAssignmentDetail = false;
  activeDetailItemOrigin = null;
  state.detailItemKey = null;
  state.detailItemFallback = null;
  state.detailItemCourse = null;
  state.detailItemCanRefresh = false;
  state.detailItemRefreshing = false;
  state.detailItemProxyNeedsCommentsUpdate = false;
}

function restoreDetailItemFocus(cardKey = '') {
  const trigger = lastDetailItemTriggerEl;
  lastDetailItemTriggerEl = null;
  let target = trigger && document.contains(trigger) ? trigger : null;
  if (!target && cardKey && appRoot) {
    try {
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(cardKey)
        : cardKey.replace(/"/g, '\\"');
      target = appRoot.querySelector(`[data-card-key="${escaped}"]`);
    } catch {
      target = null;
    }
  }
  if (target instanceof HTMLElement) {
    if (!target.hasAttribute('tabindex') && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
      target.setAttribute('tabindex', '-1');
    }
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  }
}

function patchOpenAssignmentDetailOverlay() {
  if (!state.detailItemKey || isClosingAssignmentDetail || !appRoot) return false;
  const overlay = appRoot.querySelector('.assignment-detail-overlay:not(.closing)');
  if (!overlay) return false;

  const detailItem =
    state.items.find(
      (it) =>
        (it.docId && it.docId === state.detailItemKey) ||
        (it.itemId && it.itemId === state.detailItemKey)
    ) || state.detailItemFallback;
  if (!detailItem) return false;

  const detailCourse =
    state.courses.find(
      (c) => c.docId === detailItem.courseId || c.courseId === detailItem.courseId
    ) || state.detailItemCourse || null;

  const prevScrollTop = overlay.querySelector('.note-detail-scroll')?.scrollTop || 0;
  const inner = renderAssignmentDetailScreen({
    item: detailItem,
    course: detailCourse,
    isRefreshingSubmission: Boolean(state.detailItemRefreshing),
    canRefreshSubmission: Boolean(state.detailItemCanRefresh),
    proxyNeedsCommentsUpdate: Boolean(state.detailItemProxyNeedsCommentsUpdate),
    onRefreshSubmission: (targetItem) => refreshAssignmentSubmissionWeb(targetItem, { silent: false }),
    onBack: closeAssignmentDetailScreen,
    onToggleComplete: requestToggleItem,
    onStartFocus: handleStartFocusForItem,
    onCopy: (text) => copyText(text, 'Assignment details copied to clipboard')
  });
  overlay.classList.remove('is-entering');
  overlay.replaceChildren(inner);
  const nextScroll = overlay.querySelector('.note-detail-scroll');
  if (nextScroll && prevScrollTop > 0) {
    nextScroll.scrollTop = prevScrollTop;
  }
  applyRubberBandContainers(overlay);
  return true;
}

function openAssignmentDetailScreen(item, course, sourceEl = null) {
  const key = item?.docId || item?.itemId;
  if (!key) return;
  detailItemSessionSeq += 1;
  const wasClosedOrClosing = !state.detailItemKey || isClosingAssignmentDetail;
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  if (cancelDetailItemCloseAnim) {
    cancelDetailItemCloseAnim();
    cancelDetailItemCloseAnim = null;
  }
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (cancelDetailNoteCloseAnim) {
    cancelDetailNoteCloseAnim();
    cancelDetailNoteCloseAnim = null;
  }
  isClosingAssignmentDetail = false;
  isClosingNoteDetail = false;
  state.detailNoteDocId = null;

  const cardKey = `item:${key}`;
  if (wasClosedOrClosing) {
    activeDetailItemOrigin = captureCardTransitionOrigin(sourceEl, cardKey);
    const activeEl = document.activeElement;
    if (sourceEl instanceof HTMLElement) {
      lastDetailItemTriggerEl = sourceEl;
    } else if (
      activeEl instanceof HTMLElement &&
      !activeEl.closest('.assignment-detail-overlay')
    ) {
      lastDetailItemTriggerEl = activeEl;
    }
  }

  const canRefresh = canRefreshCanvasSubmission(item);
  if (wasClosedOrClosing || state.detailItemKey !== key) {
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

  const backBtn = appRoot?.querySelector('.assignment-detail-overlay .note-detail-header .icon-btn');
  if (backBtn instanceof HTMLElement) {
    try {
      backBtn.focus({ preventScroll: true });
    } catch {
      backBtn.focus();
    }
  }

  if (canRefresh) {
    refreshAssignmentSubmissionWeb(item, { silent: true, sessionSeq: detailItemSessionSeq });
  }
}

function closeAssignmentDetailScreen() {
  if (!state.detailItemKey || isClosingAssignmentDetail) return;
  detailItemSessionSeq += 1;
  isClosingAssignmentDetail = true;
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  if (cancelDetailItemCloseAnim) {
    cancelDetailItemCloseAnim();
    cancelDetailItemCloseAnim = null;
  }
  if (pendingItemDetailPostAnimTimer) {
    clearTimeout(pendingItemDetailPostAnimTimer);
    pendingItemDetailPostAnimTimer = null;
  }
  const closingCardKey = `item:${state.detailItemKey}`;
  const savedOrigin = activeDetailItemOrigin;
  const overlay = appRoot?.querySelector('.assignment-detail-overlay');
  const closeSeq = detailItemSessionSeq;
  const finishClose = () => {
    cancelDetailItemCloseAnim = null;
    pendingItemDetailCloseTimer = null;
    if (closeSeq !== detailItemSessionSeq) return;
    clearDetailItemState();
    render();
    restoreDetailItemFocus(closingCardKey);
  };
  if (overlay instanceof HTMLElement) {
    cancelDetailItemCloseAnim = animateDetailBackToCard(overlay, {
      cardKey: closingCardKey,
      fallbackRect: savedOrigin?.rect || null,
      borderRadius: savedOrigin?.borderRadius || '22px',
      rootContainer: appRoot || document,
      onFrameWake: wakeLiquidGlassStage,
      onDone: finishClose
    });
  } else {
    finishClose();
  }
}

async function refreshAssignmentSubmissionWeb(item, { silent = false, sessionSeq = detailItemSessionSeq } = {}) {
  if (!item || !canRefreshCanvasSubmission(item)) return;
  const itemId = String(item.itemId || '');
  const assignmentId = itemId.slice('asgn_'.length);
  const courseId = String(item.courseId || '');
  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();

  const matchesActiveDetail = () => Boolean(
    !isClosingAssignmentDetail &&
    sessionSeq === detailItemSessionSeq &&
    state.detailItemKey &&
    (state.detailItemKey === item.docId ||
      state.detailItemKey === itemId ||
      state.detailItemFallback?.itemId === itemId)
  );

  const updateDetailQuietly = () => {
    if (!matchesActiveDetail()) return;
    if (!patchOpenAssignmentDetailOverlay()) {
      render();
    }
  };

  if (matchesActiveDetail() && !state.detailItemRefreshing) {
    state.detailItemRefreshing = true;
    updateDetailQuietly();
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
      updateDetailQuietly();
    }
    if (!silent && !isClosingAssignmentDetail) {
      showToast(submission ? 'Grade & comments updated' : 'No new submission updates yet');
    }
  } catch (err) {
    if (matchesActiveDetail()) {
      state.detailItemRefreshing = false;
      updateDetailQuietly();
    }
    if (!silent && !isClosingAssignmentDetail) {
      showToast(err?.message || 'Could not refresh grade from Canvas');
    }
  }
}

function detachModalFocusTrap() {
  if (activeModalFocusTrap) {
    document.removeEventListener('keydown', activeModalFocusTrap, true);
    activeModalFocusTrap = null;
  }
}

function restoreModalFocus() {
  const trigger = lastModalTriggerEl;
  lastModalTriggerEl = null;
  if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) {
    try {
      trigger.focus({ preventScroll: true });
    } catch {
      trigger.focus();
    }
  }
}

function closeModal() {
  const backdrop = modalRoot?.querySelector('.modal-backdrop');
  const activeSheet = modalRoot?.querySelector('.modal-sheet');
  if (!state.modal && !backdrop && (!modalRoot || !modalRoot.childNodes.length)) return;
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  if (cancelModalCloseAnim) {
    cancelModalCloseAnim();
    cancelModalCloseAnim = null;
  }
  detachModalFocusTrap();
  const finishClose = () => {
    cancelModalCloseAnim = null;
    pendingModalCloseTimer = null;
    lastAnimatedModalObj = null;
    state.modal = null;
    syncStageFocus(false);
    renderModal();
    restoreModalFocus();
  };
  if (backdrop && activeSheet instanceof HTMLElement) {
    syncStageFocus(false);
    cancelModalCloseAnim = animateSheetBackToTrigger(backdrop, activeSheet, lastModalTriggerEl, {
      onDone: finishClose
    });
  } else if (backdrop) {
    backdrop.classList.add('closing');
    syncStageFocus(false);
    pendingModalCloseTimer = setTimeout(finishClose, 145);
  } else {
    finishClose();
  }
}

let pendingJumpTarget = null;

function navigateToTab(tabId, { skipViewTransition = false, jumpTarget = null } = {}) {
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
  const prevTab = state.activeTab;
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
  pendingJumpTarget = jumpTarget || null;
  const shouldUseViewTransition =
    !skipViewTransition &&
    !isNavWheelScrubbing() &&
    (prevTab !== tabId || wasGemini || wasNoteDetail || wasItemDetail);
  if (shouldUseViewTransition) {
    const vtKind = pendingNavAnim === 'tab-next' || pendingNavAnim === 'tab-prev' ? 'slide' : 'fade';
    runViewTransitionUpdate(() => {
      render();
    }, { kind: vtKind });
  } else {
    render();
  }
}

function jumpToCourseAssignments(courseId) {
  state.dueCourseId = courseId ?? null;
  state.dueSearch = '';
  navigateToTab('due', {
    jumpTarget: {
      selector: '#due-results-host .item-card, #due-results-host .empty-state',
      fallbackSelector: '#due-results-host',
      offsetPx: 20
    }
  });
}

function jumpToClassAssignments(session) {
  if (!session) return;
  const matchedCourse = findMatchingCourseForSession(session, state.courses);
  if (matchedCourse) {
    state.dueCourseId = matchedCourse.courseId ?? matchedCourse.docId ?? null;
    state.dueSearch = '';
  } else {
    state.dueCourseId = null;
    state.dueSearch = String(session.courseCode || session.className || '').trim();
  }
  navigateToTab('due', {
    jumpTarget: {
      selector: '#due-results-host .item-card, #due-results-host .empty-state',
      fallbackSelector: '#due-results-host',
      offsetPx: 20
    }
  });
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

function openGeminiOverlay({ autoFocus = true } = {}) {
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
  if (autoFocus) {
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
      render();
    }, 155);
  } else {
    state.geminiOpen = false;
    render();
  }
}

function restoreDetailNoteFocus(cardKey = '') {
  const trigger = lastDetailNoteTriggerEl;
  lastDetailNoteTriggerEl = null;
  let target = trigger && document.contains(trigger) ? trigger : null;
  if (!target && cardKey && appRoot) {
    try {
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(cardKey)
        : cardKey.replace(/"/g, '\\"');
      target = appRoot.querySelector(`[data-card-key="${escaped}"]`);
    } catch {
      target = null;
    }
  }
  if (target instanceof HTMLElement) {
    if (!target.hasAttribute('tabindex') && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
      target.setAttribute('tabindex', '-1');
    }
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  }
}

function openNoteDetailScreen(note, sourceEl = null) {
  if (!note?.docId) return;
  detailNoteSessionSeq += 1;
  const wasClosedOrClosing = !state.detailNoteDocId || isClosingNoteDetail;
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (cancelDetailNoteCloseAnim) {
    cancelDetailNoteCloseAnim();
    cancelDetailNoteCloseAnim = null;
  }
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  isClosingNoteDetail = false;
  clearDetailItemState();
  const cardKey = `note:${note.docId}`;
  if (wasClosedOrClosing) {
    activeDetailNoteOrigin = captureCardTransitionOrigin(sourceEl, cardKey);
    const activeEl = document.activeElement;
    if (sourceEl instanceof HTMLElement) {
      lastDetailNoteTriggerEl = sourceEl;
    } else if (activeEl instanceof HTMLElement && !activeEl.closest('.note-detail-overlay')) {
      lastDetailNoteTriggerEl = activeEl;
    }
  }
  if (wasClosedOrClosing || state.detailNoteDocId !== note.docId) {
    pendingNavAnim = 'note-detail-in';
  }
  state.detailNoteDocId = note.docId;
  render();

  const backBtn = appRoot?.querySelector('.note-detail-overlay:not(.assignment-detail-overlay) .note-detail-header .icon-btn');
  if (backBtn instanceof HTMLElement) {
    try {
      backBtn.focus({ preventScroll: true });
    } catch {
      backBtn.focus();
    }
  }
}

function closeNoteDetailScreen() {
  if (!state.detailNoteDocId || isClosingNoteDetail) return;
  detailNoteSessionSeq += 1;
  isClosingNoteDetail = true;
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (cancelDetailNoteCloseAnim) {
    cancelDetailNoteCloseAnim();
    cancelDetailNoteCloseAnim = null;
  }
  const closingCardKey = `note:${state.detailNoteDocId}`;
  const savedOrigin = activeDetailNoteOrigin;
  const closeSeq = detailNoteSessionSeq;
  const overlay = appRoot?.querySelector('.note-detail-overlay:not(.assignment-detail-overlay)');
  const finishClose = () => {
    cancelDetailNoteCloseAnim = null;
    pendingNoteDetailCloseTimer = null;
    if (closeSeq !== detailNoteSessionSeq) return;
    isClosingNoteDetail = false;
    activeDetailNoteOrigin = null;
    state.detailNoteDocId = null;
    render();
    restoreDetailNoteFocus(closingCardKey);
  };
  if (overlay instanceof HTMLElement) {
    cancelDetailNoteCloseAnim = animateDetailBackToCard(overlay, {
      cardKey: closingCardKey,
      fallbackRect: savedOrigin?.rect || null,
      borderRadius: savedOrigin?.borderRadius || '22px',
      rootContainer: appRoot || document,
      onFrameWake: wakeLiquidGlassStage,
      onDone: finishClose
    });
  } else {
    finishClose();
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isPrivacyModalOpen() || isTermsModalOpen() || isAccessibilityModalOpen()) {
      return;
    }
    if (state.modal) {
      closeModal();
    } else if (state.geminiOpen) {
      closeGeminiOverlay();
    } else if (state.detailNoteDocId) {
      closeNoteDetailScreen();
    } else if (state.detailItemKey) {
      closeAssignmentDetailScreen();
    }
  }
});

function cancelSignIn() {
  authAttemptSeq += 1;
  if (state.authBusy) {
    state.authBusy = false;
    state.authError = null;
    render();
  }
}

async function handleSignIn() {
  if (state.authBusy) {
    return { ok: false, cancelled: false, error: 'Google sign-in is already in progress. Click Cancel to reset.' };
  }
  const attemptId = ++authAttemptSeq;
  // Start signInWithPopup synchronously inside the click gesture BEFORE calling render(),
  // because destroying/rebuilding the clicked button first can drop browser popup activation.
  const signInPromise = signInWithGoogleAccount();
  state.authBusy = true;
  state.authError = null;
  render();
  try {
    await signInPromise;
    if (attemptId !== authAttemptSeq) {
      return { ok: false, cancelled: true, error: '' };
    }
    state.authBusy = false;
    state.authError = null;
    if (state.modal?.type === 'emailAuth') {
      closeModal();
    }
    render();
    return { ok: true, cancelled: false, error: '' };
  } catch (err) {
    if (attemptId !== authAttemptSeq) {
      return { ok: false, cancelled: true, error: '' };
    }
    const code = err?.code || '';
    const cancelled = code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
    const message = err?.message || 'Sign-in failed. Please try again or use Email instead.';
    if (!cancelled) {
      state.authError = { code, message };
    }
    state.authBusy = false;
    render();
    return { ok: false, cancelled, error: cancelled ? '' : message };
  }
}

function onboardingSeenKey(uid) {
  return uid ? `duetoday_onboarding_seen_${uid}` : '';
}

function hasSeenOnboarding(uid) {
  const key = onboardingSeenKey(uid);
  if (!key) return true;
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return true;
  }
}

function markOnboardingSeen(uid) {
  const key = onboardingSeenKey(uid);
  if (!key) return;
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Ignore storage quota errors
  }
}

function maybeOpenOnboardingForNewUser() {
  const uid = state.user?.uid;
  if (!uid || onboardingCheckedUid === uid) return;
  onboardingCheckedUid = uid;
  if (hasSeenOnboarding(uid)) return;
  if (state.showLanding || state.demoMode || state.modal) return;
  const hasAnyWorkspaceData =
    isCanvasConnected() ||
    (state.courses && state.courses.length > 0) ||
    (state.classes && state.classes.length > 0) ||
    (state.items && state.items.length > 0);
  if (hasAnyWorkspaceData) {
    markOnboardingSeen(uid);
    return;
  }
  openModal({ type: 'onboarding' });
}

function broadcastCrossTabAccountEvent(type, uid) {
  try {
    localStorage.setItem(
      CROSS_TAB_ACCOUNT_EVENT_KEY,
      JSON.stringify({ type, uid: uid || '', at: Date.now() })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function purgePerUserLocalStorage(uid) {
  if (!uid) return;
  const keys = [
    onboardingSeenKey(uid),
    geminiChatsCacheKey(uid),
    `duetoday_hidden_due_courses_v1_${uid}`,
    `duetoday_excluded_grade_courses_v1_${uid}`,
    `duetoday_focus_v1_${uid}`
  ];
  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

function handleExportMyData() {
  if (!state.user || state.booting || state.exportBusy) return;
  if (!state.workspaceLoaded) {
    showToast('Still loading your workspace — try exporting again in a moment.');
    return;
  }
  state.exportBusy = true;
  render();
  const payload = {
    exportedAtIso: new Date().toISOString(),
    app: 'DueToday (duetodays.com)',
    note: 'Canvas access tokens are stored strictly on-device and are intentionally excluded from this export.',
    account: {
      uid: state.user.uid,
      email: state.profile?.email || state.user.email || '',
      displayName: state.profile?.displayName || state.user.displayName || ''
    },
    preferences: {
      showCompletedInToday: state.profile?.showCompletedInToday !== false,
      morningSummaryEnabled: state.profile?.morningSummaryEnabled !== false,
      morningSummaryHour: state.profile?.morningSummaryHour ?? 7,
      morningSummaryMinute: state.profile?.morningSummaryMinute ?? 30,
      assignmentRemindersEnabled: state.profile?.assignmentRemindersEnabled !== false,
      assignmentReminderLeadHours: state.profile?.assignmentReminderLeadHours ?? 12,
      classRemindersEnabled: Boolean(state.profile?.classRemindersEnabled),
      theme: state.theme
    },
    courses: state.courses || [],
    classes: state.classes || [],
    academicItems: state.items || [],
    announcements: state.announcements || [],
    notes: state.notes || []
  };
  let exportSucceeded = false;
  clearAsyncActionSuccess('export_data');
  try {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duetoday-export-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    exportSucceeded = true;
    showToast('Exported your DueToday data (JSON) — Canvas tokens excluded');
  } catch (err) {
    showToast(err?.message || 'Could not export data right now');
  } finally {
    setTimeout(() => {
      state.exportBusy = false;
      if (exportSucceeded) {
        markAsyncActionSuccess('export_data', { durationMs: 1200, onExpire: () => render() });
      }
      render();
    }, 360);
  }
}

async function handleDeleteMyDataAndAccount() {
  if (deleteAccountInFlight) return;
  const targetUser = state.user;
  if (!targetUser?.uid) return;
  deleteAccountInFlight = true;
  const uid = targetUser.uid;
  const deleteGen = authSessionGeneration;
  try {
    const result = await deleteAllUserWorkspaceDataCloud(uid);
    // Re-verify session did not switch before wiping active workspace state or signing out
    if (authSessionGeneration !== deleteGen || state.user?.uid !== uid) {
      clearCanvasConnection(uid, { purgeAll: false });
      purgePerUserLocalStorage(uid);
      showToast('Account session changed during deletion — new session was left untouched.');
      return;
    }
    authSessionGeneration += 1;
    // Always wipe local device tokens, cached coursework, focus/chat caches, and onboarding flag.
    clearCanvasConnection(uid, { purgeAll: true });
    clearPresenceSessionCache();
    purgePerUserLocalStorage(uid);
    broadcastCrossTabAccountEvent('deleted', uid);
    activeAuthUid = '';
    onboardingCheckedUid = '';
    resetWorkspaceStateForAccountSwitch();
    if (!result.authDeleted) {
      await signOutAccount().catch(() => {});
    }
    await purgeStaleFirestoreIndexedDb().catch(() => {});
    state.user = null;
    state.showLanding = true;
    state.demoMode = false;
    render();
    if (result.requiresRecentLogin) {
      showToast(
        'All cloud workspace data & local tokens deleted. Sign in once more and tap Delete My Data & Account to remove the email login so it can register fresh.',
        { durationMs: 7500 }
      );
    } else {
      showToast('Your DueToday data and account have been permanently deleted.', { durationMs: 5000 });
    }
  } catch (err) {
    if (err?.code === 'SESSION_CHANGED') {
      showToast(err.message || 'Signed-in account changed during deletion. Stopped safely.');
      return;
    }
    throw err;
  } finally {
    deleteAccountInFlight = false;
  }
}

function resetWorkspaceStateForAccountSwitch() {
  visitedTabScopes.clear();
  stopCanvasAutoSyncLoop();
  stopFocusTicker();
  pendingCloudCanvasMirror = null;
  cloudMirrorInFlight = false;
  inFlightItemToggles.clear();
  inFlightNoteMutations.clear();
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
  state.workspaceLoaded = false;
  state.signOutBusy = false;
  state.exportBusy = false;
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
  state.adminPresenceUsers = [];
  state.adminPresenceLoading = false;
  state.adminPresenceError = '';
  state.canvasConn = null;
  state.cloudCanvasMeta = null;
  state.cloudCanvasLoaded = false;
  state.canvasSyncing = false;
  state.canvasSyncError = null;
  state.showOlderAnnouncements = false;
  state.announcementsCollapsed = loadAnnouncementsCollapsed('');
  state.dismissedAnnouncementIds = new Set();
  state.reminderSavedAtMs = 0;
  state.reminderTestStatus = '';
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
  if (state.signOutBusy) return;
  state.signOutBusy = true;
  authSessionGeneration += 1;
  const leavingUser = state.user;
  activeAuthUid = '';
  pendingCloudCanvasMirror = null;
  state.canvasConn = null;
  state.cloudCanvasMeta = null;
  clearCanvasConnection(leavingUser?.uid, { purgeAll: true });
  render();
  try {
    stopPresenceHeartbeat();
    if (leavingUser) {
      await setUserPresenceCloud(leavingUser, false, { forceRefresh: true }).catch(() => {});
    }
    // Always wipe device-stored Canvas tokens & cached coursework on sign-out (protects shared school computers).
    clearCanvasConnection(leavingUser?.uid, { purgeAll: true });
    clearPresenceSessionCache();
    broadcastCrossTabAccountEvent('signout', leavingUser?.uid || '');
    resetWorkspaceStateForAccountSwitch();
    await signOutAccount();
    await purgeStaleFirestoreIndexedDb().catch(() => {});
    state.user = null;
    state.showLanding = true;
    resetScrollRevealScope('landing');
    showToast('Signed out · Canvas token cleared from this device');
    render();
  } catch (err) {
    state.signOutBusy = false;
    showToast(err?.message || 'Could not sign out');
    render();
  }
}

function isCanvasConnected() {
  return Boolean(state.canvasConn && state.canvasConn.accessToken);
}

function getLatestSyncedCanvasTimestampMs() {
  let latest = Math.max(
    Number(state.canvasConn?.lastSyncMillis) || 0,
    Number(state.cloudCanvasMeta?.lastSyncMillis) || 0,
    Number(state.profile?.canvasLastSyncMillis) || 0
  );
  if (!latest) {
    for (const it of state.items || []) {
      const ts = Number(it?.syncedAtMillis) || 0;
      if (ts > latest) latest = ts;
    }
    for (const c of state.courses || []) {
      const ts = Number(c?.syncedAtMillis || c?.updatedAtMillis) || 0;
      if (ts > latest) latest = ts;
    }
  }
  return latest;
}

function isCanvasSyncStale(lastSyncMillis, nowMs = Date.now()) {
  const ts = Number(lastSyncMillis) || 0;
  return ts > 0 && (nowMs - ts) > CANVAS_STALE_24H_MS;
}

function formatExactDateTime(ms) {
  const ts = Number(ms) || 0;
  if (!ts || ts <= 0) return '';
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

function getCanvasConnectionState(nowMs = Date.now()) {
  const lastSyncMillis = getLatestSyncedCanvasTimestampMs();
  const isStale = isCanvasSyncStale(lastSyncMillis, nowMs);
  const exactLastSynced = lastSyncMillis ? formatExactDateTime(lastSyncMillis) : '';
  const hasToken = Boolean(state.canvasConn?.accessToken);
  if (hasToken) {
    return { mode: 'connected', connectionType: 'token', lastSyncMillis, isStale, exactLastSynced };
  }
  const hasSyncedData =
    (state.courses && state.courses.length > 0) ||
    (state.items && state.items.length > 0) ||
    (state.announcements && state.announcements.length > 0) ||
    Boolean(state.cloudCanvasMeta?.lastSyncMillis) ||
    Boolean(state.profile?.canvasLastSyncMillis);
  if (hasSyncedData) {
    return { mode: 'synced_no_local_token', connectionType: 'none', lastSyncMillis, isStale, exactLastSynced };
  }
  return { mode: 'disconnected', connectionType: 'none', lastSyncMillis: 0, isStale: false, exactLastSynced: '' };
}

function dismissedAnnouncementsStorageKey(uid) {
  return uid ? `duetoday_dismissed_ann_${uid}` : '';
}

function loadDismissedAnnouncementIds(uid) {
  const key = dismissedAnnouncementsStorageKey(uid);
  if (!key) return new Set();
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveDismissedAnnouncementIds(uid, idSet) {
  const key = dismissedAnnouncementsStorageKey(uid);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(idSet).slice(-250)));
  } catch {
    // Ignore storage quota issues
  }
}

function announcementStableKey(ann) {
  return String(ann?.docId || ann?.announcementId || `${ann?.courseId || ''}:${ann?.title || ''}`);
}

async function handleDismissAnnouncement(ann) {
  if (!ann || !state.user?.uid) return;
  const key = announcementStableKey(ann);
  const next = new Set(state.dismissedAnnouncementIds);
  next.add(key);
  state.dismissedAnnouncementIds = next;
  saveDismissedAnnouncementIds(state.user.uid, next);
  if (!ann.read) {
    await setAnnouncementReadState(ann, true);
  } else {
    render();
  }
  showToast('Announcement dismissed', {
    actionLabel: 'Undo',
    onAction: () => handleRestoreDismissedAnnouncement(ann)
  });
}

function handleRestoreDismissedAnnouncement(ann) {
  if (!ann || !state.user?.uid) return;
  const key = announcementStableKey(ann);
  const next = new Set(state.dismissedAnnouncementIds);
  next.delete(key);
  state.dismissedAnnouncementIds = next;
  saveDismissedAnnouncementIds(state.user.uid, next);
  render();
}

function formatLastSynced(ms) {
  if (!ms || ms <= 0) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatExactDateTime(ms);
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
    const last = getLatestSyncedCanvasTimestampMs();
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

function renderStaleCanvasBanner(canvasState) {
  if (!canvasState?.isStale || state.canvasSyncing) return null;
  const exactText = canvasState.exactLastSynced || formatLastSynced(canvasState.lastSyncMillis);
  const isToken = canvasState.mode === 'connected' && canvasState.connectionType === 'token';
  const bodyCopy = isToken
    ? `Canvas data was last synced on ${exactText} (over 24 hours ago). Sync now or reconnect to refresh your latest assignments and grades.`
    : `Canvas data was last synced on ${exactText} (over 24 hours ago) and no Canvas token is saved on this device. Reconnect to refresh your latest assignments and grades.`;

  return el(
    'div',
    { className: 'stale-sync-banner', role: 'status' },
    el(
      'div',
      { className: 'stale-sync-banner-copy' },
      el(
        'div',
        { className: 'stale-sync-banner-title' },
        icon('timer', 15),
        el('strong', {}, `Last synced ${exactText}`)
      ),
      el('p', { className: 'stale-sync-banner-desc' }, bodyCopy)
    ),
    el(
      'div',
      { className: 'stale-sync-banner-actions' },
      isToken
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              dataset: { magnetic: 'primary' },
              disabled: state.canvasSyncing,
              onClick: () => runCanvasSync({ silent: false })
            },
            icon('refresh', 14),
            'Sync Now'
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: isToken ? 'btn btn-outline btn-sm' : 'btn btn-tonal btn-sm',
          ...(!isToken ? { dataset: { magnetic: 'primary' } } : {}),
          onClick: () => openModal({ type: 'canvasConnect' })
        },
        icon('refresh', 14),
        'Reconnect to refresh'
      )
    )
  );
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
let authSessionGeneration = 0;
let pendingCloudCanvasMirror = null;
let cloudMirrorInFlight = false;

async function flushPendingCanvasCloudMirror({ showFeedback = false } = {}) {
  if (cloudMirrorInFlight || !pendingCloudCanvasMirror) return;
  const payload = pendingCloudCanvasMirror;
  const sessionGen = authSessionGeneration;
  if (
    state.signOutBusy ||
    deleteAccountInFlight ||
    !state.user ||
    state.user.uid !== payload.uid ||
    (payload.sessionGen != null && payload.sessionGen !== sessionGen)
  ) {
    pendingCloudCanvasMirror = null;
    return;
  }
  cloudMirrorInFlight = true;
  state.cloudSyncing = true;
  try {
    const summary = await syncCanvasWorkspaceToCloud(payload.uid, payload.snapshot);
    if (authSessionGeneration !== sessionGen || state.signOutBusy || deleteAccountInFlight || state.user?.uid !== payload.uid) {
      pendingCloudCanvasMirror = null;
      return;
    }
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
      state.workspaceLoaded = true;
      if (!profile && meta && !meta.fromCache) {
        profileEnsureAttempted = false;
        runEnsureProfile();
      }
      if (meta && !meta.fromCache && onboardingCheckedUid !== user.uid) {
        if (pendingOnboardingTimer) clearTimeout(pendingOnboardingTimer);
        pendingOnboardingTimer = setTimeout(() => {
          pendingOnboardingTimer = null;
          maybeOpenOnboardingForNewUser();
        }, 900);
      }
      render();
    },
    onCourses: (courses, meta) => {
      if (state.user?.uid !== user.uid) return;
      state.workspaceLoaded = true;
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
      state.workspaceLoaded = true;
      if (meta?.fromCache && classes.length === 0 && state.classes.length > 0) {
        return;
      }
      state.classes = classes;
      if (state.modal?.type === 'class' && state.modal.session?.docId) {
        const latest = classes.find((c) => c.docId === state.modal.session.docId) || null;
        modalRoot?.firstElementChild?._duetodayCheckRemoteSync?.(latest);
      }
      render();
    },
    onNotes: (notes, meta) => {
      if (state.user?.uid !== user.uid) return;
      state.workspaceLoaded = true;
      if (meta?.fromCache && notes.length === 0 && state.notes.length > 0) {
        return;
      }
      state.notes = notes;
      if (state.modal?.type === 'note' && state.modal.note?.docId) {
        const latest = notes.find((n) => n.docId === state.modal.note.docId) || null;
        modalRoot?.firstElementChild?._duetodayCheckRemoteSync?.(latest);
      }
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
    onCanvasIntegration: (cloudDoc) => {
      if (state.signOutBusy || deleteAccountInFlight || state.user?.uid !== user.uid) return;
      state.dismissedAnnouncementIds = loadDismissedAnnouncementIds(user.uid);
      const wasLoaded = state.cloudCanvasLoaded;
      const localConn = state.canvasConn;
      // Cloud integration stores only non-secret metadata.
      // Raw Canvas access tokens stay strictly on-device and are never overwritten by empty cloud fields.
      if (cloudDoc && typeof cloudDoc === 'object') {
        state.cloudCanvasMeta = {
          schoolHost: cloudDoc.schoolHost || '',
          studentName: cloudDoc.studentName || '',
          lastSyncMillis: Number(cloudDoc.lastSyncMillis) || 0,
          updatedAtMillis: Number(cloudDoc.updatedAtMillis) || 0
        };
        const localToken = String(localConn?.accessToken || '').trim();
        if (localToken) {
          const merged = {
            schoolHost: cloudDoc.schoolHost || localConn?.schoolHost || '',
            accessToken: localToken,
            proxyUrl: '',
            icsFeedUrl: '',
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
          render();
        }
      } else {
        state.cloudCanvasMeta = null;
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
  clearAsyncActionSuccess('cloud_sync');
  state.cloudSyncing = true;
  render();
  let syncSucceeded = false;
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
      syncSucceeded = !state.syncError;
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
        syncSucceeded = true;
        showToast('Synced to your Google account');
      }
    } else {
      state.syncError = null;
      syncSucceeded = true;
      showToast(connResult.mode === 'rest' ? 'Synced via cloud backup mode' : 'Reconnected to cloud sync');
    }
  } catch (err) {
    state.syncError = friendlyCloudError(err);
    showToast(state.syncError);
  } finally {
    state.cloudSyncing = false;
    if (syncSucceeded) {
      markAsyncActionSuccess('cloud_sync', { durationMs: 1150, onExpire: () => render() });
    }
    render();
  }
}

async function runCanvasSync({ silent = false } = {}) {
  if (!state.user || state.signOutBusy || deleteAccountInFlight || !isCanvasConnected() || state.canvasSyncing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!silent) showToast('You are offline — Canvas will sync when reconnected.');
    return;
  }
  const uid = state.user.uid;
  const sessionGen = authSessionGeneration;
  const conn = state.canvasConn;
  const effectiveProxy = getCanvasProxyUrl();
  if (!effectiveProxy) {
    const msg = 'Canvas sync proxy URL is not configured yet.';
    state.canvasSyncError = msg;
    if (!silent) showToast(msg);
    render();
    return;
  }

  clearAsyncActionSuccess('canvas_sync');
  state.canvasSyncing = true;
  state.canvasSyncError = null;
  render();

  let syncedSnapshot = null;
  let updatedConn = null;
  let syncSucceeded = false;

  try {
    syncedSnapshot = await withFirestoreTimeout(
      fetchCanvasSnapshot({
        schoolHost: conn.schoolHost,
        accessToken: conn.accessToken,
        proxyUrl: effectiveProxy,
        skipUserProfile: Boolean(conn.studentName),
        getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
      }),
      22000,
      'Canvas sync'
    );

    if (
      authSessionGeneration !== sessionGen ||
      state.signOutBusy ||
      deleteAccountInFlight ||
      !state.user ||
      state.user.uid !== uid
    ) {
      syncedSnapshot = null;
      return;
    }

    const nowMs = Date.now();
    const hadPriorItems = state.items.length > 0;
    const prevUnsubmittedDueTodayKeys = new Set();
    if (hadPriorItems) {
      for (const prevIt of state.items) {
        if (!prevIt.canvasSubmitted && isDueTodayCalendarDay(prevIt.dueAtMillis, nowMs)) {
          for (const key of canonicalAcademicKeys(prevIt)) {
            prevUnsubmittedDueTodayKeys.add(key);
          }
        }
      }
    }

    applyCanvasSnapshotLocally(uid, syncedSnapshot);

    const newlySubmittedDueToday =
      hadPriorItems &&
      prevUnsubmittedDueTodayKeys.size > 0 &&
      state.items.some(
        (nextIt) =>
          Boolean(nextIt.canvasSubmitted) &&
          isDueTodayCalendarDay(nextIt.dueAtMillis, nowMs) &&
          canonicalAcademicKeys(nextIt).some((k) => prevUnsubmittedDueTodayKeys.has(k))
      );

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
    syncSucceeded = true;

    if (shouldTriggerCompletionConfetti({ newlySubmittedDueToday })) {
      triggerCompletionConfetti();
    }

    if (!silent) {
      const annCount = Array.isArray(syncedSnapshot.announcements) ? syncedSnapshot.announcements.length : 0;
      showToast(
        annCount > 0
          ? `Synced ${syncedSnapshot.courses.length} courses, ${syncedSnapshot.items.length} deadlines & ${annCount} announcements`
          : `Synced ${syncedSnapshot.courses.length} courses & ${syncedSnapshot.items.length} deadlines`
      );
    }
  } catch (err) {
    if (authSessionGeneration === sessionGen && !state.signOutBusy && state.user?.uid === uid) {
      const msg = err?.message || 'Canvas sync failed. Check your connection and try again.';
      state.canvasSyncError = msg;
      if (!silent) showToast(msg);
    }
  } finally {
    state.canvasSyncing = false;
    if (syncSucceeded && !silent) {
      markAsyncActionSuccess('canvas_sync', { durationMs: 1150, onExpire: () => render() });
    }
    render();
  }

  // Mirror to Firestore asynchronously in the background so Canvas sync finishes immediately
  if (
    syncedSnapshot &&
    updatedConn &&
    authSessionGeneration === sessionGen &&
    !state.signOutBusy &&
    !deleteAccountInFlight &&
    state.user?.uid === uid
  ) {
    pendingCloudCanvasMirror = { uid, sessionGen, snapshot: syncedSnapshot, conn: updatedConn };
    flushPendingCanvasCloudMirror({ showFeedback: false });
  }
}

async function handleConnectAndSyncCanvas({ schoolHost, accessToken, sessionOnly = false }) {
  if (!state.user || state.signOutBusy || deleteAccountInFlight) {
    throw new Error('Sign in with Google first to sync Canvas.');
  }
  const uid = state.user.uid;
  const sessionGen = authSessionGeneration;
  const effectiveProxy = getCanvasProxyUrl();
  if (!effectiveProxy) {
    throw new Error('Canvas proxy URL is required for automatic browser sync.');
  }

  const snapshot = await withFirestoreTimeout(
    fetchCanvasSnapshot({
      schoolHost,
      accessToken,
      proxyUrl: effectiveProxy,
      skipUserProfile: false,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    }),
    22000,
    'Canvas connection'
  );

  // Abort cleanly if user signed out, switched accounts, or started account deletion while fetch was in flight.
  if (
    authSessionGeneration !== sessionGen ||
    state.signOutBusy ||
    deleteAccountInFlight ||
    !state.user ||
    state.user.uid !== uid
  ) {
    return;
  }

  applyCanvasSnapshotLocally(uid, snapshot, { resetLocalDone: true });

  const nextConn = {
    schoolHost: snapshot.schoolHost || schoolHost || '',
    accessToken,
    icsFeedUrl: '',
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
  pendingCloudCanvasMirror = { uid, sessionGen, snapshot: replaceSnapshot, conn: nextConn };
  flushPendingCanvasCloudMirror({ showFeedback: false });
}

async function handleDisconnectCanvas() {
  if (disconnectCanvasInFlight) return;
  disconnectCanvasInFlight = true;
  try {
    const uid = state.user?.uid;
    stopCanvasAutoSyncLoop();
    clearCanvasConnection(uid);
    saveHiddenDueCourseIds(uid, new Set());
    broadcastCrossTabAccountEvent('canvas_disconnect', uid || '');
    state.dueCourseId = null;
    state.canvasConn = null;
    state.canvasSyncError = null;
    if (uid) {
      await deleteCanvasIntegrationCloud(uid);
    }
    showToast('Canvas auto-sync disconnected');
    render();
  } finally {
    disconnectCanvasInFlight = false;
  }
}

function requestToggleItem(item) {
  if (!state.user?.uid || !item?.docId) return;
  if (inFlightItemToggles.has(item.docId)) return;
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
  const uid = state.user?.uid;
  if (!uid || !item?.docId) return;
  if (inFlightItemToggles.has(item.docId)) return;
  inFlightItemToggles.add(item.docId);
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

  const applyLocalStatus = (patch, { animateFlip = true } = {}) => {
    const prevRects = animateFlip ? captureFlipPositions(appRoot, 'due') : new Map();
    const idSet = new Set(targetDocIds);
    state.items = state.items.map((it) => (idSet.has(it.docId) ? { ...it, ...patch } : it));
    saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
    render();
    if (animateFlip && prevRects.size > 0) {
      requestAnimationFrame(() => playFlipTransitions(prevRects, appRoot, { scopeKey: 'due' }));
    }
  };

  try {
    const triggerEl = getRecentTriggerElement();
    const nowMs = Date.now();
    const prevDueToday = state.items.filter((it) => isDueTodayCalendarDay(it.dueAtMillis, nowMs));
    const prevPendingDueToday = prevDueToday.filter((it) => !isItemDone(it)).length;

    if (!markAsDue) markCheckCompletedNow(item.docId);
    applyLocalStatus(nextState);

    const nextDueToday = state.items.filter((it) => isDueTodayCalendarDay(it.dueAtMillis, nowMs));
    const nextPendingDueToday = nextDueToday.filter((it) => !isItemDone(it)).length;
    if (
      shouldTriggerCompletionConfetti({
        prevPendingDueToday,
        nextPendingDueToday,
        nextTotalDueToday: nextDueToday.length,
        isUndoOrMarkDue: markAsDue
      })
    ) {
      triggerCompletionConfetti({ originEl: triggerEl });
    }

    if (cloudDocIds.length) {
      await updateAcademicItemStatus(uid, cloudDocIds, nextState);
    }
    let undoRan = false;
    showToast(markAsDue ? 'Marked as due' : 'Marked as done', {
      actionLabel: 'Undo',
      actionAriaLabel: `Undo marking ${item.title || 'assignment'} as ${markAsDue ? 'due' : 'done'}`,
      onAction: async () => {
        if (undoRan || inFlightItemToggles.has(item.docId) || state.user?.uid !== uid) return;
        undoRan = true;
        inFlightItemToggles.add(item.docId);
        try {
          markRowRestored(item.docId || item.itemId);
          applyLocalStatus(prevState);
          if (cloudDocIds.length) {
            await updateAcademicItemStatus(uid, cloudDocIds, prevState);
          }
          showToast('Undone');
        } catch (err) {
          undoRan = false;
          showToast(err?.message || 'Could not undo');
        } finally {
          inFlightItemToggles.delete(item.docId);
        }
      }
    });
  } catch (err) {
    applyLocalStatus(prevState, { animateFlip: false });
    showToast(err?.message || 'Could not update assignment');
  } finally {
    inFlightItemToggles.delete(item.docId);
  }
}

function requestToggleNote(note) {
  if (!state.user?.uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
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
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  inFlightNoteMutations.add(note.docId);
  const prevDone = Boolean(note.completed);
  const nextDone = !prevDone;
  const targetDocId = note.docId;

  const applyLocalCompleted = (completedVal) => {
    state.notes = state.notes.map((n) => (n.docId === targetDocId ? { ...n, completed: completedVal } : n));
    render();
  };

  try {
    if (nextDone) markCheckCompletedNow(targetDocId);
    applyLocalCompleted(nextDone);
    await toggleNoteFieldCloud(uid, note, 'completed', nextDone);
    let undoRan = false;
    showToast(prevDone ? 'Marked as due' : 'Marked as done', {
      actionLabel: 'Undo',
      actionAriaLabel: `Undo marking ${note.title || 'note'} as ${prevDone ? 'due' : 'done'}`,
      onAction: async () => {
        if (undoRan || inFlightNoteMutations.has(targetDocId) || state.user?.uid !== uid) return;
        undoRan = true;
        inFlightNoteMutations.add(targetDocId);
        markRowRestored(targetDocId);
        applyLocalCompleted(prevDone);
        try {
          await toggleNoteFieldCloud(uid, note, 'completed', prevDone);
          showToast('Undone');
        } catch (err) {
          undoRan = false;
          applyLocalCompleted(nextDone);
          showToast(err?.message || 'Could not undo');
        } finally {
          inFlightNoteMutations.delete(targetDocId);
        }
      }
    });
  } catch (err) {
    applyLocalCompleted(prevDone);
    showToast(err?.message || 'Could not update note');
  } finally {
    inFlightNoteMutations.delete(targetDocId);
  }
}

async function handleToggleNotePin(note, { showFeedback = false } = {}) {
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  inFlightNoteMutations.add(note.docId);
  const targetDocId = note.docId;
  const prevPinned = Boolean(note.pinned);
  const nextPinned = !prevPinned;
  recentPinToggleAtMs.set(targetDocId, Date.now());
  state.notes = state.notes.map((n) => (n.docId === targetDocId ? { ...n, pinned: nextPinned } : n));
  render();
  try {
    await toggleNoteFieldCloud(uid, note, 'pinned', nextPinned);
    if (showFeedback) showToast(nextPinned ? 'Pinned note' : 'Unpinned note');
  } catch (err) {
    state.notes = state.notes.map((n) => (n.docId === targetDocId ? { ...n, pinned: prevPinned } : n));
    render();
    showToast(err?.message || 'Could not update pin');
  } finally {
    inFlightNoteMutations.delete(targetDocId);
  }
}

function requestDeleteNote(note) {
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;

  const targetDocId = note.docId;
  const noteSnapshot = { ...note };
  const originalIdx = state.notes.findIndex((n) => n.docId === targetDocId);
  if (originalIdx === -1) return;

  inFlightNoteMutations.add(targetDocId);
  const escapedId =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(targetDocId)
      : String(targetDocId).replace(/"/g, '\\"');

  collapseRowAndRun(`[data-row-id="${escapedId}"]`, () => {
    state.notes = state.notes.filter((n) => n.docId !== targetDocId);
    if (state.detailNoteDocId === targetDocId) {
      state.detailNoteDocId = null;
    }
    inFlightNoteMutations.delete(targetDocId);
    render();

    let settled = false;
    showToast(`Deleted "${noteSnapshot.title || 'Untitled Note'}"`, {
      actionLabel: 'Undo',
      actionAriaLabel: `Undo deleting ${noteSnapshot.title || 'note'}`,
      durationMs: 6000,
      onAction: () => {
        if (settled || state.user?.uid !== uid) return;
        settled = true;
        if (!state.notes.some((n) => n.docId === targetDocId)) {
          const nextNotes = [...state.notes];
          const insertAt = Math.max(0, Math.min(originalIdx, nextNotes.length));
          nextNotes.splice(insertAt, 0, noteSnapshot);
          state.notes = nextNotes;
        }
        markRowRestored(targetDocId);
        render();
        showToast('Note restored');
      },
      onExpire: async () => {
        if (settled) return;
        settled = true;
        try {
          await deletePersonalNoteCloud(uid, targetDocId);
        } catch (err) {
          if (state.user?.uid === uid && !state.notes.some((n) => n.docId === targetDocId)) {
            const nextNotes = [...state.notes];
            nextNotes.splice(Math.max(0, Math.min(originalIdx, nextNotes.length)), 0, noteSnapshot);
            state.notes = nextNotes;
            render();
          }
          showToast(err?.message || 'Could not delete note');
        }
      }
    });
  }).catch(() => {
    inFlightNoteMutations.delete(targetDocId);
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

async function handleSendAdminVerificationEmail() {
  try {
    await sendAdminVerificationEmailCloud();
    state.adminVerificationEmailSent = true;
    showToast('Verification email sent! Check your inbox, then click I Verified.');
    if (state.modal?.type === 'adminPresence') renderModal();
  } catch (err) {
    showToast(err?.message || 'Could not send verification email.');
  }
}

async function refreshAdminPresence({ silent = false } = {}) {
  if (!isAdminUser(state.user)) return;
  clearAsyncActionSuccess('admin_refresh');
  state.adminPresenceLoading = true;
  state.adminPresenceError = '';
  if (state.modal?.type === 'adminPresence') renderModal();
  let refreshedOk = false;
  try {
    state.adminPresenceUsers = await fetchAllUserPresenceAdmin();
    state.adminNeedsEmailVerification = false;
    state.adminVerificationEmailSent = false;
    refreshedOk = true;
  } catch (err) {
    if (err?.code === 'ADMIN_EMAIL_UNVERIFIED') {
      state.adminNeedsEmailVerification = true;
    }
    state.adminPresenceError = err?.message || 'Could not load active users.';
    if (!silent) showToast(state.adminPresenceError);
  } finally {
    state.adminPresenceLoading = false;
    if (refreshedOk && !silent) {
      markAsyncActionSuccess('admin_refresh', {
        durationMs: 1150,
        onExpire: () => {
          render();
          if (state.modal?.type === 'adminPresence') renderModal();
        }
      });
    }
    render();
    if (state.modal?.type === 'adminPresence') renderModal();
  }
}

function openAdminPresenceModal() {
  if (!isAdminUser(state.user)) return;
  openModal({ type: 'adminPresence' });
  refreshAdminPresence({ silent: false });
}

function handleReturnToMainWebsite() {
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

async function setAnnouncementReadState(announcement, nextRead) {
  if (!state.user || !announcement) return;
  const uid = state.user.uid;
  const key = announcement.announcementId || announcement.docId;
  const prevRead = Boolean(announcement.read);
  const desiredRead = Boolean(nextRead);
  recentAnnReadToggleAtMs.set(String(key), Date.now());
  state.announcements = state.announcements.map((a) =>
    (a.announcementId || a.docId) === key ? { ...a, read: desiredRead } : a
  );
  saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
  render();
  if (announcement.docId && !String(announcement.docId).startsWith('local_')) {
    try {
      await updateAnnouncementReadCloud(uid, announcement.docId, desiredRead);
    } catch (err) {
      state.announcements = state.announcements.map((a) =>
        (a.announcementId || a.docId) === key ? { ...a, read: prevRead } : a
      );
      saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
      render();
      showToast(err?.message || 'Could not save announcement read state');
    }
  }
}

function openAnnouncementDetail(announcement, sourceEl = null) {
  if (!announcement) return;
  const nextAnn = announcement.read ? announcement : { ...announcement, read: true };
  if (!announcement.read) {
    setAnnouncementReadState(announcement, true);
  }
  openModal({ type: 'announcementDetail', announcement: nextAnn }, sourceEl);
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
  const prevReadByKey = new Map(
    state.announcements.map((a) => [a.announcementId || a.docId, Boolean(a.read)])
  );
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
      state.announcements = state.announcements.map((a) => ({
        ...a,
        read: prevReadByKey.get(a.announcementId || a.docId) ?? Boolean(a.read)
      }));
      saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
      render();
      showToast(err?.message || 'Could not mark announcements read in cloud');
      return;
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

function createBootScreenNode(labelText = 'Loading DueToday…', { mode = 'boot' } = {}) {
  const effectiveMode = mode === 'loading' || hasCompletedInitialBoot ? 'loading' : 'boot';
  const logoSvg = createDueTodayLogoSvg({ mode: effectiveMode, size: 68 });
  const wordmark = createWordmarkLettersNode('DueToday');

  return el(
    'div',
    {
      className: `boot-screen${effectiveMode === 'loading' ? ' is-loading-mode' : ''}`,
      'aria-live': 'polite'
    },
    el(
      'div',
      { className: 'boot-brand' },
      el('div', { className: 'boot-logo-stage' }, logoSvg)
    ),
    effectiveMode === 'boot'
      ? wordmark
      : el('p', { className: 'boot-label' }, labelText)
  );
}

function buildRenderRecoveryFallbackNode(err) {
  const screen = document.createElement('div');
  screen.className = 'boot-screen';

  const card = document.createElement('section');
  card.className = 'boot-recovery-card';
  card.setAttribute('role', 'alert');
  card.setAttribute('aria-live', 'assertive');

  const heading = document.createElement('h1');
  heading.className = 'boot-recovery-title';
  heading.textContent = 'Unable to display DueToday';

  const desc = document.createElement('p');
  desc.className = 'boot-recovery-desc';
  const msg = String(err?.message || '').trim();
  desc.textContent = msg
    ? `Something went wrong while loading this view (${msg}). Retry below or reset cached app files — your cloud data stays safe.`
    : 'Something went wrong while loading this view. Retry below or reset cached app files — your cloud data stays safe.';

  const actions = document.createElement('div');
  actions.className = 'boot-recovery-actions';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn btn-primary btn-sm';
  retryBtn.textContent = 'Retry';
  retryBtn.addEventListener('click', () => {
    state.bootError = null;
    render();
  });
  actions.appendChild(retryBtn);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-outline btn-sm';
  resetBtn.textContent = 'Reset App Cache & Reload';
  resetBtn.addEventListener('click', () => {
    resetBtn.disabled = true;
    resetBtn.textContent = 'Clearing cache…';
    if (window.__dueTodayBoot && typeof window.__dueTodayBoot.resetAppCacheAndReload === 'function') {
      window.__dueTodayBoot.resetAppCacheAndReload();
    } else {
      window.location.reload();
    }
  });
  actions.appendChild(resetBtn);

  if (state.user) {
    const signOutBtn = document.createElement('button');
    signOutBtn.type = 'button';
    signOutBtn.className = 'btn btn-outline btn-sm';
    signOutBtn.textContent = 'Sign Out';
    signOutBtn.addEventListener('click', () => {
      handleSignOut();
    });
    actions.appendChild(signOutBtn);
  }

  const links = document.createElement('nav');
  links.className = 'boot-recovery-links';
  links.setAttribute('aria-label', 'Help and policy links');
  const privacyLink = document.createElement('a');
  privacyLink.href = './privacy.html';
  privacyLink.textContent = 'Privacy & Security';
  const sep = document.createElement('span');
  sep.setAttribute('aria-hidden', 'true');
  sep.textContent = ' · ';
  const a11yLink = document.createElement('a');
  a11yLink.href = './accessibility.html';
  a11yLink.textContent = 'Accessibility';
  links.appendChild(privacyLink);
  links.appendChild(sep);
  links.appendChild(a11yLink);

  card.appendChild(heading);
  card.appendChild(desc);
  card.appendChild(actions);
  card.appendChild(links);
  screen.appendChild(card);
  return screen;
}

function render() {
  if (!appRoot) return;
  const prevMain = appRoot.querySelector('.workspace-main');
  const prevMainScrollTop = prevMain ? prevMain.scrollTop : 0;
  const prevRail = appRoot.querySelector('.desktop-rail');
  const prevRailScrollTop = prevRail ? prevRail.scrollTop : 0;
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
  dueCourseWrapHost = null;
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
    appRoot.replaceChildren(createBootScreenNode('Loading DueToday…', { mode: hasCompletedInitialBoot ? 'loading' : 'boot' }));
    return;
  }

  try {
    if (state.demoMode) {
      const demoNode = renderInteractiveDemoShell({
        theme: state.theme,
        onToggleTheme: (e) => toggleTheme(e, { rerender: false }),
        onExitDemo: () => {
          state.demoMode = false;
          render();
        },
        onCreateAccount: () => {
          state.demoMode = false;
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'chooser', intent: 'getstarted' });
          render();
        }
      });
      if (!(demoNode instanceof Node)) {
        throw new Error('Demo view returned an empty node');
      }
      appRoot.replaceChildren(demoNode);
      hasCompletedInitialBoot = true;
      window.__dueTodayBoot?.markSettled?.();
      notifyLiquidGlassLayout(state.theme);
      return;
    }

    if (state.showLanding || !state.user) {
      const animateEnter = !landingAnimDone;
      landingAnimDone = true;
      const landingNode = renderLandingHub({
        platform,
        user: state.user,
        firebaseReady: state.firebaseReady,
        bootError: state.bootError,
        authBusy: state.authBusy,
        authError: state.authError,
        buildInfo: state.buildInfo,
        appVersion: getDisplayedWebVersion(),
        theme: state.theme,
        animateEnter,
        onToggleTheme: toggleTheme,
        onRetryBoot: handleRetryStartup,
        onOpenSignIn: () => {
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'chooser', intent: 'signin' });
        },
        onGetStarted: () => {
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'chooser', intent: 'getstarted' });
        },
        onOpenDemo: () => {
          state.demoMode = true;
          render();
        },
        onCancelSignIn: cancelSignIn,
        onRetrySignIn: handleSignIn,
        onSignInEmail: () => {
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'signin', intent: 'signin' });
        },
        onOpenWorkspace: () => {
          pendingNavAnim = 'tab-fade';
          state.showLanding = false;
          runViewTransitionUpdate(() => {
            render();
          }, { kind: 'fade' });
        },
        onOpenIosGuide: () => openModal({ type: 'ios' }),
        onOpenFeedback: ({ category = 'bug' } = {}) => openModal({ type: 'feedback', initialCategory: category }),
        onOpenPrivacy: openPrivacyModalWithLinks,
        onOpenTerms: openTermsModalWithLinks,
        onOpenAccessibility: openAccessibilityModalWithLinks,
        onLayoutMotion: wakeLiquidGlassStage
      });
      if (!(landingNode instanceof Node)) {
        throw new Error('Landing view returned an empty node');
      }
      appRoot.replaceChildren(landingNode);
      observeScrollReveals(appRoot, {
        scope: 'landing',
        controllerId: 'landing-main',
        scrollRoot: null,
        rootMargin: '0px 0px 16px 0px',
        threshold: 0.01,
        maxStaggerIndex: 6,
        staggerStepMs: 48,
        animDurationMs: 400,
        onReveal: wakeLiquidGlassStage
      });
      enhanceTabPillGlides(appRoot);
      syncToggleSquashStates(appRoot);
      hasCompletedInitialBoot = true;
      window.__dueTodayBoot?.markSettled?.();
      notifyLiquidGlassLayout(state.theme);
      return;
    }

    const switchedTab = navAnim === 'tab-next' || navAnim === 'tab-prev' || navAnim === 'tab-fade';
    if (switchedTab) {
      resetScrollRevealScope(state.activeTab);
    }

    const workspaceNode = renderWorkspaceShell(navAnim, switchedTab);
    if (!(workspaceNode instanceof Node)) {
      throw new Error('Workspace view returned an empty node');
    }
    appRoot.replaceChildren(workspaceNode);
    visitedTabScopes.add(state.activeTab);

    if (switchedTab) {
      const newStack = appRoot.querySelector('.workspace-stack');
      if (newStack instanceof HTMLElement) {
        animateTabPanelInterruptible(newStack, navAnim);
      }
    }

    if (navAnim === 'item-detail-in') {
      const enteringOverlay = appRoot.querySelector('.assignment-detail-overlay.is-entering');
      if (enteringOverlay instanceof HTMLElement) {
        const animated = animateCardToDetail(enteringOverlay, activeDetailItemOrigin, {
          onFrameWake: wakeLiquidGlassStage
        });
        if (!animated) applyTriggerOriginToElement(enteringOverlay);
      }
    } else if (navAnim === 'note-detail-in') {
      const enteringOverlay = appRoot.querySelector('.note-detail-overlay:not(.assignment-detail-overlay).is-entering');
      if (enteringOverlay instanceof HTMLElement) {
        const animated = animateCardToDetail(enteringOverlay, activeDetailNoteOrigin, {
          onFrameWake: wakeLiquidGlassStage
        });
        if (!animated) applyTriggerOriginToElement(enteringOverlay);
      }
    }
    applyRubberBandContainers(appRoot);

    const newMain = appRoot.querySelector('.workspace-main');
    if (newMain) {
      newMain.scrollTop = switchedTab ? 0 : prevMainScrollTop;
      observeScrollReveals(newMain, {
        scope: state.activeTab,
        controllerId: 'workspace-main',
        scrollRoot: newMain,
        onReveal: wakeLiquidGlassStage
      });
      if (pendingJumpTarget) {
        const jumpSpec = pendingJumpTarget;
        pendingJumpTarget = null;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!newMain.isConnected) return;
            const dest =
              (jumpSpec.selector && newMain.querySelector(jumpSpec.selector)) ||
              (jumpSpec.fallbackSelector && newMain.querySelector(jumpSpec.fallbackSelector));
            if (dest instanceof HTMLElement) {
              animatedScrollToTarget(dest, {
                scrollContainer: newMain,
                offsetPx: jumpSpec.offsetPx ?? 20,
                highlight: true,
                focus: true
              });
            }
          });
        });
      }
    }
    const newRail = appRoot.querySelector('.desktop-rail');
    if (newRail) {
      newRail.scrollTop = prevRailScrollTop;
    }

    const shouldFocusGeminiComposer = pendingFocusGeminiInput && state.geminiOpen && !state.modal;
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
    enhanceTabPillGlides(appRoot);
    syncToggleSquashStates(appRoot);
    hasCompletedInitialBoot = true;
    window.__dueTodayBoot?.markSettled?.();
    notifyLiquidGlassLayout(state.theme);
  } catch (renderErr) {
    console.error('DueToday render error:', renderErr);
    try {
      const recoveryNode = buildRenderRecoveryFallbackNode(renderErr);
      appRoot.replaceChildren(recoveryNode);
      hasCompletedInitialBoot = true;
      window.__dueTodayBoot?.markSettled?.();
    } catch {
      // Leave watchdog active if even fallback DOM insertion failed
    }
  }
}

function staggerNode(node, idx, enabled) {
  if (enabled && node instanceof Element) {
    node.classList.add('anim-stagger');
    node.style.setProperty('--stagger-i', String(Math.min(idx, 8)));
  }
  return node;
}

let persistentDesktopRailSlider = null;

function handleDesktopRailWheel(e) {
  if (state.modal || e.defaultPrevented || e.ctrlKey) return;
  const target = e.target instanceof Element ? e.target : null;
  // Let the inner Liquid Glass rail track handle events directly over it (avoid double-handling)
  if (target && target.closest('[data-lg-slider-id]')) return;
  const track = persistentDesktopRailSlider?.track;
  if (track && typeof track._lgHandleWheel === 'function') {
    track._lgHandleWheel(e);
  }
}

function getDesktopRailSliderTrack() {
  if (!persistentDesktopRailSlider) {
    const btnMap = new Map();
    let focusDot = null;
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
      })
    );
    persistentDesktopRailSlider = { track, btnMap, focusDot };
  }

  const { track, btnMap, focusDot } = persistentDesktopRailSlider;
  track.classList.remove('is-inactive');
  for (const tab of TABS) {
    const btn = btnMap.get(tab.id);
    if (!btn) continue;
    const isActive = state.activeTab === tab.id;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  }
  if (focusDot) {
    focusDot.style.display = state.focus?.isRunning ? '' : 'none';
  }
  return track;
}

function renderWorkspaceShell(navAnim = null, switchedTab = false) {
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
        { type: 'button', className: 'rail-btn', onClick: toggleTheme },
        el(
          'span',
          { className: 'dt-icon-slot' },
          createMorphIconSvg('theme', state.theme === 'dark', 18)
        ),
        state.theme === 'dark' ? 'Light Mode' : 'Dark Mode'
      )
    )
  );
  desktopRail.addEventListener('wheel', handleDesktopRailWheel, { passive: false });

  const shouldStagger = navAnim === 'tab-next' || navAnim === 'tab-prev' || navAnim === 'tab-fade';
  const mainStack = el('div', { className: 'workspace-stack' });
  const main = el('main', { id: 'main-content', tabIndex: '-1', className: 'workspace-main' }, mainStack);
  if (state.syncError) {
    mainStack.appendChild(
      el(
        'div',
        {
          className: 'info-callout warn row-between',
          role: 'alert',
          style: { gap: '10px', alignItems: 'center' }
        },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el(
            'strong',
            { className: 'row-gap', style: { gap: '6px', alignItems: 'center' } },
            icon('alert', 15),
            'Sync notice'
          ),
          el('span', {}, state.syncError)
        ),
        el(
          'button',
          {
            type: 'button',
            className: `btn btn-tonal btn-sm${state.cloudSyncing ? ' dt-btn-busy' : isAsyncActionSuccess('cloud_sync') ? ' dt-btn-success' : ''}`,
            dataset: { magnetic: 'primary' },
            disabled: state.cloudSyncing,
            'aria-busy': String(state.cloudSyncing),
            onClick: handleRetryCloudSync
          },
          state.cloudSyncing
            ? createButtonSpinnerNode(15)
            : isAsyncActionSuccess('cloud_sync')
              ? createButtonCheckNode(15)
              : icon('refresh', 15),
          state.cloudSyncing ? 'Syncing…' : isAsyncActionSuccess('cloud_sync') ? 'Synced' : 'Sync Cloud'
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

  const geminiOverlay = null;
  const screenDock = null;

  let noteDetailOverlay = null;
  if (state.detailNoteDocId) {
    const detailNote = state.notes.find((n) => n.docId === state.detailNoteDocId) || null;
    if (!detailNote) {
      state.detailNoteDocId = null;
    } else {
      const inner = renderNoteDetailScreen({
        note: detailNote,
        onBack: closeNoteDetailScreen,
        onEdit: (target) => openModal({ type: 'note', note: target }),
        onToggleComplete: requestToggleNote,
        onTogglePin: (target) => handleToggleNotePin(target, { showFeedback: true }),
        onDelete: requestDeleteNote,
        onStartFocus: handleStartFocusForNote,
        onCopy: (text) => copyText(text, 'Note copied to clipboard')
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
  if (state.detailItemKey && !isClosingAssignmentDetail && !state.geminiOpen && !state.detailNoteDocId) {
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
        onStartFocus: handleStartFocusForItem,
        onCopy: (text) => copyText(text, 'Assignment details copied to clipboard')
      });
      assignmentDetailOverlay = el(
        'div',
        {
          className: `note-detail-overlay assignment-detail-overlay${navAnim === 'item-detail-in' ? ' is-entering' : ''}`,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': detailItem.title ? `Assignment Details: ${detailItem.title}` : 'Assignment Details',
          onClick: (e) => {
            if (e.target === assignmentDetailOverlay) {
              closeAssignmentDetailScreen();
            }
          }
        },
        inner
      );
    }
  }

  const skipLink = el('a', { href: '#main-content', className: 'skip-link' }, 'Skip to main content');
  return el('div', { className: 'workspace-shell' }, skipLink, desktopRail, main, fab, screenDock, mobileNav, assignmentDetailOverlay, noteDetailOverlay, geminiOverlay);
}

function renderMobileFab() {
  if (state.detailNoteDocId || state.detailItemKey) return null;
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

  const firstName = resolveGreetingName({
    preferredName: state.profile?.preferredName,
    displayName: state.profile?.displayName || state.user?.displayName,
    studentName: state.canvasConn?.studentName || state.cloudCanvasMeta?.studentName,
    fallback: 'Student'
  });
  const canvasSyncedOk = !state.canvasSyncing && isAsyncActionSuccess('canvas_sync');
  const canvasState = getCanvasConnectionState();
  const syncSubtitle =
    canvasState.mode === 'connected'
      ? canvasState.isStale
        ? `Last synced ${canvasState.exactLastSynced}`
        : `Synced ${formatLastSynced(canvasState.lastSyncMillis)}`
      : canvasState.mode === 'synced_no_local_token'
        ? `Canvas synced • Token not on this device${canvasState.lastSyncMillis ? ` · Last synced ${canvasState.isStale ? canvasState.exactLastSynced : formatLastSynced(canvasState.lastSyncMillis)}` : ''}`
        : 'Canvas not linked yet';

  const itemStableKey = (it, fallbackIdx) => String(it?.docId || it?.itemId || `${it?.courseId || 'c'}:${it?.title || fallbackIdx}`);
  const classStableKey = (s, fallbackIdx) => String(s?.docId || `${s?.dayOfWeek || todayIso}:${s?.startMinuteOfDay || 0}:${s?.className || fallbackIdx}`);

  appendNodes(
    container,
    markScrollReveal(
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'center', flexWrap: 'wrap', gap: '10px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
          el('span', { className: 'eyebrow' }, formatHeaderDate(nowMs)),
          el('h1', { className: 'heading-lg' }, `Hi, ${firstName}`),
          el(
            'span',
            { className: 'sync-status-pill' },
            el(
              'span',
              {
                className: `sync-status-dot${canvasState.mode === 'disconnected' ? ' idle' : canvasState.isStale ? ' stale' : ''}`,
                'aria-hidden': 'true'
              }
            ),
            syncSubtitle
          )
        ),
        canvasState.mode === 'connected'
          ? el(
              'button',
              {
                type: 'button',
                className: `btn btn-tonal btn-sm${state.canvasSyncing ? ' is-syncing dt-btn-busy' : canvasSyncedOk ? ' dt-btn-success' : ''}`,
                dataset: { magnetic: 'primary' },
                disabled: state.canvasSyncing,
                'aria-busy': String(state.canvasSyncing),
                onClick: () => runCanvasSync({ silent: false })
              },
              state.canvasSyncing ? createButtonSpinnerNode(16) : canvasSyncedOk ? createButtonCheckNode(16) : icon('refresh', 16),
              state.canvasSyncing ? 'Syncing…' : canvasSyncedOk ? 'Synced' : 'Sync Canvas'
            )
          : canvasState.mode === 'synced_no_local_token'
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-tonal btn-sm',
                  dataset: { magnetic: 'primary' },
                  onClick: () => openModal({ type: 'canvasConnect' })
                },
                icon('refresh', 16),
                'Reconnect on this device to refresh'
              )
            : el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  dataset: { magnetic: 'primary' },
                  onClick: () => openModal({ type: 'canvasConnect' })
                },
                icon('cloud', 16),
                'Link Canvas'
              )
      ),
      'today:header'
    ),
    canvasState.isStale && !state.canvasSyncing
      ? markScrollReveal(renderStaleCanvasBanner(canvasState), 'today:stale')
      : null,
    markScrollReveal(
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
            createSmoothCounterNode('today:progress', progressPct, {
              format: (v) => `${Math.round(v)}%`,
              className: 'mono'
            })
          ),
          el('div', { className: 'progress-track' }, progressFillEl)
        )
      ),
      'today:pulse'
    )
  );

  // Weekly Summary & Upcoming Tests/Exams Countdowns
  const weekDoneCount = state.items.filter((it) => isItemDone(it) && isWithinThisWeek(it.dueAtMillis, nowMs)).length;
  const weekTotalCount = thisWeekCount + weekDoneCount;
  const examKeywordRe = /\b(exam|test|quiz|midterm|final|assessment|checkpoint|mock)\b/i;
  const upcomingExams = state.items
    .filter((it) => {
      if (isItemDone(it) || !it.dueAtMillis) return false;
      const diffMs = Number(it.dueAtMillis) - nowMs;
      if (diffMs < 0 || diffMs > 21 * 86400000) return false;
      const typeStr = String(it.type || '').toUpperCase();
      return typeStr === 'QUIZ' || typeStr === 'EXAM' || examKeywordRe.test(String(it.title || ''));
    })
    .sort((a, b) => Number(a.dueAtMillis) - Number(b.dueAtMillis))
    .slice(0, 4);

  if (weekTotalCount > 0 || upcomingExams.length > 0) {
    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'today-weekly-strip card-subtle stack-sm', 'aria-label': 'Weekly summary and exam countdowns' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el(
              'span',
              { className: 'row-gap', style: { gap: '6px', fontSize: '13px', fontWeight: '600' } },
              icon('today', 15),
              weekTotalCount > 0
                ? `This Week: ${weekDoneCount} done · ${thisWeekCount} remaining`
                : 'Upcoming Tests & Exams'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => navigateToTab('due')
              },
              'Weekly View'
            )
          ),
          upcomingExams.length
            ? el(
                'div',
                { className: 'exam-countdown-grid' },
                ...upcomingExams
                  .filter((it) => Number.isFinite(Number(it.dueAtMillis)) && Number(it.dueAtMillis) > 0)
                  .map((it) => {
                    const course = cMap.get(String(it.courseId ?? '')) || null;
                    const diffMs = Number(it.dueAtMillis) - nowMs;
                    const diffHrs = Number.isFinite(diffMs) ? Math.max(1, Math.ceil(diffMs / 3600000)) : 1;
                    const countdownLabel = diffHrs < 24 ? `${diffHrs}h left` : `${Math.ceil(diffHrs / 24)}d left`;
                    return el(
                      'button',
                      {
                        type: 'button',
                        className: 'exam-countdown-chip',
                        onClick: () => openAssignmentDetailScreen(it, course)
                      },
                      el('span', { className: 'badge badge-secondary mono' }, icon('timer', 11), countdownLabel),
                      el(
                        'span',
                        { className: 'exam-countdown-copy' },
                        el('strong', {}, it.title),
                        el('span', { className: 'muted' }, course?.name || it.courseName || 'Canvas')
                      )
                    );
                  })
              )
            : null
        ),
        'today:weekly'
      )
    );
  }

  // Build balanced responsive Today grid:
  // Row 1 (split >=740px tablet / >=980px w/ rail): Tasks/Deadlines alongside Today's Classes
  // Full-width bands below: Announcements (multi-card grid), Class Grades (adaptive strip), Notes & Reminders
  const todayGrid = el('div', { className: 'today-layout-grid' });
  const tasksBand = el('section', { className: 'today-band today-band-tasks stack-md', 'aria-label': 'Tasks and deadlines' });
  const classesBand = el('section', { className: 'today-band today-band-classes stack-md', 'aria-label': "Today's classes" });

  // Today's Classes
  classesBand.appendChild(
    markScrollReveal(
      sectionHeader(`Today's Classes (${fullDayLabel(todayIso)})`, 'Manage', () => {
        state.selectedClassDay = todayIso;
        navigateToTab('classes', {
          jumpTarget: {
            selector: '.workspace-stack .item-card, .workspace-stack .empty-state',
            offsetPx: 20
          }
        });
      }),
      'today:classes-header'
    )
  );
  if (todayClasses.length) {
    classesBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...todayClasses.map((s, idx) => markScrollReveal(renderClassCard(s, true), `today:class:${classStableKey(s, idx)}`))
      )
    );
  } else {
    classesBand.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'card-subtle row-between' },
          el('span', { className: 'muted', style: { fontSize: '14px' } }, 'No classes scheduled today.'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              dataset: { magnetic: 'primary' },
              onClick: () => openModal({ type: 'class', defaultDay: todayIso })
            },
            icon('plus', 16),
            'Add Class'
          )
        ),
        'today:classes-empty'
      )
    );
  }

  // Overdue / Needs Attention
  if (overdueItems.length) {
    tasksBand.appendChild(
      markScrollReveal(
        sectionHeader(`Needs Attention (${overdueItems.length})`, 'See All', () => {
          state.dueFilter = 'todo';
          navigateToTab('due', {
            jumpTarget: {
              selector: '#due-results-host .item-card, #due-results-host .empty-state',
              fallbackSelector: '#due-results-host',
              offsetPx: 20
            }
          });
        }),
        'today:overdue-header'
      )
    );
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...overdueItems.slice(0, 6).map((it, idx) => markScrollReveal(renderAcademicItemCard(it, cMap), `today:overdue:${itemStableKey(it, idx)}`))
      )
    );
  }

  // Due Today
  tasksBand.appendChild(
    markScrollReveal(
      sectionHeader('Due Today', 'All Deadlines', () => {
        navigateToTab('due', {
          jumpTarget: {
            selector: '#due-results-host .item-card, #due-results-host .empty-state',
            fallbackSelector: '#due-results-host',
            offsetPx: 20
          }
        });
      }),
      'today:due-header'
    )
  );
  const todaySkelState = resolveSkeletonHandoffState({
    isLoading: Boolean(state.canvasSyncing || state.cloudSyncing),
    hasData: dueTodayOpen.length > 0 || state.items.length > 0,
    hasError: Boolean(state.canvasLastError),
    wasShowingSkeleton: wasTodayShowingSkeleton
  });
  wasTodayShowingSkeleton = todaySkelState.mode === 'skeleton';

  if (todaySkelState.mode === 'skeleton') {
    tasksBand.appendChild(
      createSkeletonList({ count: 3, variant: 'assignment', label: 'Syncing your assignments…' })
    );
  } else if (dueTodayOpen.length) {
    const dueListNode = el(
      'div',
      { className: 'stack-sm' },
      ...dueTodayOpen.map((it, idx) => markScrollReveal(renderAcademicItemCard(it, cMap), `today:due:${itemStableKey(it, idx)}`))
    );
    markSkeletonHandoffArrival(dueListNode, todaySkelState.animateHandoff);
    tasksBand.appendChild(dueListNode);
  } else {
    const emptyTodayNode = markScrollReveal(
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
      'today:due-empty'
    );
    markSkeletonHandoffArrival(emptyTodayNode, todaySkelState.animateHandoff);
    tasksBand.appendChild(emptyTodayNode);
  }

  // Up Next
  if (upNextItems.length) {
    tasksBand.appendChild(markScrollReveal(sectionHeader('Up Next (3 Days)'), 'today:upnext-header'));
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...upNextItems.map((it, idx) => markScrollReveal(renderAcademicItemCard(it, cMap), `today:upnext:${itemStableKey(it, idx)}`))
      )
    );
  }

  // Completed Today
  if (showCompleted && completedToday.length) {
    tasksBand.appendChild(markScrollReveal(sectionHeader(`Completed Today (${completedToday.length})`), 'today:done-header'));
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...completedToday.map((it, idx) => markScrollReveal(renderAcademicItemCard(it, cMap), `today:done:${itemStableKey(it, idx)}`))
      )
    );
  }

  todayGrid.appendChild(tasksBand);
  todayGrid.appendChild(classesBand);

  // Canvas Course Announcements (collapsible, full-width responsive band so cards never squish)
  if (state.announcements.length) {
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const nonDismissedAnns = state.announcements.filter((a) => !state.dismissedAnnouncementIds.has(announcementStableKey(a)));
    const olderAnns = nonDismissedAnns.filter((a) => a.postedAtMillis && nowMs - Number(a.postedAtMillis) > THIRTY_DAYS_MS);
    const visibleAnns = state.showOlderAnnouncements
      ? nonDismissedAnns
      : nonDismissedAnns.filter((a) => !a.postedAtMillis || nowMs - Number(a.postedAtMillis) <= THIRTY_DAYS_MS);
    const unreadAnnCount = visibleAnns.filter((a) => !a.read).length;
    const totalAnnCount = visibleAnns.length || state.announcements.length;
    const annCountText = unreadAnnCount > 0 ? `${unreadAnnCount} unread` : `${totalAnnCount}`;
    const latestAnn = visibleAnns[0] || nonDismissedAnns[0] || state.announcements[0] || null;
    const latestPreviewText = latestAnn
      ? `${latestAnn.courseName ? `${latestAnn.courseName}: ` : ''}${latestAnn.title || latestAnn.messagePlain || 'New announcement'}`
      : 'No recent announcements';
    const isCollapsed = Boolean(state.announcementsCollapsed);
    const panelId = 'today-announcements-panel';

    const announcementsBand = el('section', {
      className: `today-band today-band-announcements today-band-full stack-md${isCollapsed ? ' is-collapsed' : ''}`,
      'aria-label': 'Course announcements',
      dataset: { collapsed: String(isCollapsed) }
    });

    const bodyContent = visibleAnns.length
      ? el(
          'div',
          { className: 'announcements-grid' },
          ...visibleAnns.slice(0, 3).map((ann) => markScrollReveal(renderAnnouncementRowCard(ann), `today:ann:${announcementStableKey(ann)}`))
        )
      : markScrollReveal(
          el(
            'div',
            { className: 'card-subtle row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el(
              'span',
              { className: 'muted', style: { fontSize: '13.5px' } },
              olderAnns.length > 0
                ? `No announcements from the last 30 days (${olderAnns.length} older hidden).`
                : 'All recent announcements dismissed.'
            ),
            olderAnns.length > 0
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
                    onClick: () => {
                      state.showOlderAnnouncements = true;
                      render();
                    }
                  },
                  `Show older (${olderAnns.length})`
                )
              : null
          ),
          'today:ann-empty'
        );

    const collapsibleBody = el(
      'div',
      {
        id: panelId,
        className: `ann-collapsible-body${isCollapsed ? ' is-collapsed' : ''}`,
        'aria-hidden': String(isCollapsed)
      },
      el('div', { className: 'ann-collapsible-inner' }, bodyContent)
    );
    if (isCollapsed) {
      collapsibleBody.inert = true;
    }

    const collapsedPreviewBtn = el(
      'button',
      {
        type: 'button',
        className: `ann-collapsed-preview card-subtle${isCollapsed ? '' : ' is-hidden'}`,
        'aria-label': `Expand announcements (${annCountText}). Latest: ${latestPreviewText}`,
        onClick: () => setCollapsed(false)
      },
      el('span', { className: 'badge badge-primary ann-preview-count' }, annCountText),
      el('span', { className: 'ann-preview-text' }, latestPreviewText),
      el('span', { className: 'muted ann-preview-hint' }, 'Show')
    );

    const chevronEl = el(
      'span',
      { className: 'ann-chevron', 'aria-hidden': 'true' },
      icon('chevronDown', 16)
    );

    const collapseToggleBtn = el(
      'button',
      {
        type: 'button',
        className: 'ann-collapse-toggle',
        'aria-expanded': String(!isCollapsed),
        'aria-controls': panelId,
        onClick: () => setCollapsed(!state.announcementsCollapsed)
      },
      chevronEl,
      el('h2', { className: 'heading-md' }, 'Announcements'),
      el(
        'span',
        { className: `badge ${unreadAnnCount > 0 ? 'badge-primary' : 'badge-neutral'} ann-count-badge` },
        annCountText
      )
    );

    function setCollapsed(nextCollapsed) {
      const next = Boolean(nextCollapsed);
      saveAnnouncementsCollapsed(state.user?.uid, next);
      announcementsBand.classList.toggle('is-collapsed', next);
      announcementsBand.dataset.collapsed = String(next);
      collapseToggleBtn.setAttribute('aria-expanded', String(!next));
      collapsibleBody.classList.toggle('is-collapsed', next);
      collapsibleBody.setAttribute('aria-hidden', String(next));
      collapsibleBody.inert = next;
      collapsedPreviewBtn.classList.toggle('is-hidden', !next);
      wakeLiquidGlassStage(420);
      announceStatus(next ? 'Announcements collapsed' : 'Announcements expanded');
    }

    announcementsBand.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'section-header ann-header-row' },
          collapseToggleBtn,
          el(
            'div',
            { className: 'row-gap', style: { gap: '4px' } },
            olderAnns.length > 0
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-ghost btn-sm',
                    onClick: () => {
                      state.showOlderAnnouncements = !state.showOlderAnnouncements;
                      render();
                    }
                  },
                  state.showOlderAnnouncements ? 'Hide older' : `Show older (${olderAnns.length})`
                )
              : null,
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => openModal({ type: 'allAnnouncements' })
              },
              `See All (${state.announcements.length})`
            )
          )
        ),
        'today:ann-header'
      )
    );
    announcementsBand.appendChild(collapsedPreviewBtn);
    announcementsBand.appendChild(collapsibleBody);
    todayGrid.appendChild(announcementsBand);
  }

  // Grades Strip (full-width adaptive band, excluding non-graded classes turned off by the student)
  const gradedCourses = state.courses.filter((c) => {
    const cid = String(c.courseId ?? c.docId ?? '').trim();
    return !state.excludedGradeCourseIds.has(cid) && formatCourseGrade(c) !== null;
  });
  if (gradedCourses.length) {
    const gradesBand = el('section', {
      className: 'today-band today-band-grades today-band-full stack-md',
      'aria-label': 'Class grades'
    });
    gradesBand.appendChild(
      markScrollReveal(
        sectionHeader('Class Grades', 'Grades & Avg', () => {
          openModal({ type: 'courseVisibility', initialTab: 'grades' });
        }),
        'today:grades-header'
      )
    );
    gradesBand.appendChild(
      el(
        'div',
        { className: 'grade-strip' },
        ...gradedCourses.map((c, idx) =>
          markScrollReveal(
            el(
              'button',
              {
                type: 'button',
                className: 'grade-card',
                onClick: () => {
                  jumpToCourseAssignments(c.courseId ?? c.docId);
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
            ),
            `today:grade:${c.courseId ?? c.docId ?? idx}`
          )
        )
      )
    );
    todayGrid.appendChild(gradesBand);
  }

  // Notes preview (full-width band with responsive card grid)
  const activeNotes = state.notes.filter((n) => !n.completed).slice(0, 3);
  const notesBand = el('section', {
    className: 'today-band today-band-notes today-band-full stack-md',
    'aria-label': 'Notes and reminders'
  });
  notesBand.appendChild(
    markScrollReveal(
      sectionHeader('Notes & Reminders', 'View All', () => {
        navigateToTab('notes');
      }),
      'today:notes-header'
    )
  );
  if (activeNotes.length) {
    notesBand.appendChild(
      el(
        'div',
        { className: 'notes-preview-grid' },
        ...activeNotes.map((n, idx) => markScrollReveal(renderNoteCard(n), `today:note:${n.docId || idx}`))
      )
    );
  } else {
    notesBand.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'card-subtle row-between' },
          el('span', { className: 'muted', style: { fontSize: '14px' } }, 'Capture quick study notes or reminders.'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              dataset: { magnetic: 'primary' },
              onClick: () => openModal({ type: 'note' })
            },
            icon('plus', 16),
            'Add Note'
          )
        ),
        'today:notes-empty'
      )
    );
  }
  todayGrid.appendChild(notesBand);

  container.appendChild(todayGrid);
}

function pulseMetric(value, label, { isAlert = false } = {}) {
  const numVal = Number(value);
  return el(
    'div',
    { className: `pulse-metric${isAlert ? ' is-alert' : ''}` },
    el(
      'span',
      { className: 'pulse-metric-value' },
      Number.isFinite(numVal)
        ? createSmoothCounterNode(`pulse:${label}`, numVal)
        : createOdometerNode(`pulse:${label}`, value)
    ),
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
  const annKey = ann?.announcementId || ann?.docId || '';
  return el(
    'div',
    {
      className: `announcement-card announcement-card-shell${ann?.read ? '' : ' unread'}`,
      'data-card-key': annKey ? `ann:${annKey}` : undefined
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
    el(
      'div',
      { className: 'item-body' },
      el(
        'button',
        {
          type: 'button',
          className: 'announcement-card-open',
          onClick: (e) => {
            const cardRoot = e.currentTarget.closest('.announcement-card') || e.currentTarget;
            openAnnouncementDetail(ann, cardRoot);
          }
        },
        el(
          'div',
          { className: 'row-between', style: { gap: '8px', width: '100%' } },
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
      ),
      el(
        'div',
        { className: 'announcement-inline-actions' },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-xs',
            onClick: () => handleToggleAnnouncementRead(ann)
          },
          el(
            'span',
            {
              className: `dt-icon-slot${
                Date.now() - (recentAnnReadToggleAtMs.get(String(ann?.announcementId || ann?.docId || '')) || 0) < 450
                  ? ' dt-icon-swap'
                  : ''
              }`
            },
            icon(ann?.read ? 'check' : 'mail', 13)
          ),
          ann?.read ? 'Mark unread' : 'Mark read'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-xs',
            onClick: () => handleDismissAnnouncement(ann)
          },
          icon('close', 13),
          'Dismiss'
        )
      )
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
  const rawSessions = state.classes.filter((c) => Number(c.dayOfWeek) === state.selectedClassDay);
  const selectedSessions = [...rawSessions].sort((a, b) => {
    if (state.classesSort === 'name') {
      return String(a.className || '').localeCompare(String(b.className || ''));
    }
    return (Number(a.startMinuteOfDay) || 0) - (Number(b.startMinuteOfDay) || 0);
  });
  const isToday = state.selectedClassDay === todayIso;

  appendNodes(
    container,
    markScrollReveal(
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
              className: 'btn btn-primary btn-sm desktop-only dt-expand-btn',
              dataset: { magnetic: 'primary' },
              'aria-label': 'Add Class',
              onClick: () => openModal({ type: 'class', defaultDay: state.selectedClassDay })
            },
            icon('plus', 16),
            el('span', { className: 'dt-expand-btn-label' }, el('span', {}, 'Add Class'))
          )
        )
      ),
      'classes:header'
    ),
    markScrollReveal(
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
      'classes:day-strip'
    ),
    markScrollReveal(
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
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
                  className: 'btn btn-ghost btn-xs',
                  onClick: () => selectClassDay(todayIso)
                },
                'Back to Today'
              )
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          selectedSessions.length > 1
            ? el(
                'div',
                { className: 'dt-sort-bar', role: 'group', 'aria-label': 'Sort classes' },
                ...[
                  { id: 'time', label: 'Time' },
                  { id: 'name', label: 'Name' }
                ].map((opt) =>
                  el(
                    'button',
                    {
                      type: 'button',
                      className: `dt-sort-pill${state.classesSort === opt.id ? ' selected' : ''}`,
                      'aria-pressed': String(state.classesSort === opt.id),
                      onClick: () => {
                        if (state.classesSort === opt.id) return;
                        const prevRects = captureFlipPositions(appRoot, 'classes');
                        state.classesSort = opt.id;
                        render();
                        requestAnimationFrame(() => playFlipTransitions(prevRects, appRoot, { scopeKey: 'classes' }));
                      }
                    },
                    opt.label
                  )
                )
              )
            : null,
          el('span', { className: 'muted', style: { fontSize: '13px' } }, `${selectedSessions.length} ${selectedSessions.length === 1 ? 'class' : 'classes'}`)
        )
      ),
      'classes:day-heading'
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
      el(
        'div',
        { className: `stack-sm day-list-anim${dayAnimClass}` },
        ...selectedSessions.map((s, idx) => {
          const card = renderClassCard(s, isToday);
          return dayAnimClass
            ? card
            : markScrollReveal(card, `classes:day-${state.selectedClassDay}:${s.docId || idx}`);
        })
      )
    );
  } else {
    const emptyCard = el(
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
            dataset: { magnetic: 'primary' },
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
    );
    container.appendChild(
      dayAnimClass ? emptyCard : markScrollReveal(emptyCard, `classes:day-${state.selectedClassDay}:empty`)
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

  const classKey = session.docId || session.className || '';
  return el(
    'div',
    {
      className: 'item-card class-card-clickable',
      role: 'button',
      tabIndex: 0,
      'aria-label': `View assignments for ${session.className}`,
      'data-card-key': classKey ? `class:${classKey}` : undefined,
      'data-flip-scope': 'classes',
      'data-flip-id': classKey ? `class:${classKey}` : undefined,
      onClick: (e) => {
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('.class-card-edit-btn')) {
          return;
        }
        jumpToClassAssignments(session);
      },
      onKeydown: (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          jumpToClassAssignments(session);
        }
      }
    },
    el('div', { className: 'accent-bar', style: { backgroundColor: courseColor(session.colorIndex) } }),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'flex-start', gap: '8px' } },
        el('h3', { className: 'item-title' }, session.className),
        el(
          'div',
          { className: 'class-card-header-actions' },
          statusInfo ? el('span', { className: `badge ${badgeClass}` }, statusInfo.label) : null,
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm class-card-edit-btn',
              'aria-label': `Edit ${session.className}`,
              title: `Edit ${session.className}`,
              onClick: (e) => {
                e.stopPropagation();
                openModal({ type: 'class', session }, e.currentTarget);
              }
            },
            icon('edit', 14),
            el('span', {}, 'Edit')
          )
        )
      ),
      session.courseCode ? el('span', { className: 'muted mono', style: { fontSize: '12px' } }, session.courseCode) : null,
      el('div', { className: 'item-meta' }, metaParts.join(' • '))
    )
  );
}

/* ---------- DUE DATES TAB ---------- */

let dueSearchExpanded = false;
let wasDueShowingSkeleton = false;
let wasTodayShowingSkeleton = false;

function renderDueTab(container, { shouldStagger = false } = {}) {
  const searchCtrl = createExpandableSearchControl({
    value: state.dueSearch,
    placeholder: 'Search assignments, quizzes, courses…',
    ariaLabel: 'Search assignments',
    collapsedLabel: 'Search',
    initialExpanded: dueSearchExpanded || Boolean(state.dueSearch),
    onExpandedChange: (next) => {
      dueSearchExpanded = next;
    },
    onInput: (val) => {
      runFlipReorder(
        dueResultsHost,
        () => {
          state.dueSearch = val;
          updateDueResultsOnly();
        },
        { scopeKey: 'due' }
      );
    }
  });
  const searchInput = searchCtrl.root;
  if (searchCtrl.input) {
    searchCtrl.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && dueResultsHost) {
        const firstCard = dueResultsHost.querySelector('.item-card, .empty-state');
        if (firstCard instanceof HTMLElement) {
          e.preventDefault();
          animatedScrollToTarget(firstCard, {
            scrollContainer: dueResultsHost.closest('.workspace-main'),
            offsetPx: 20,
            highlight: true,
            focus: true
          });
        }
      }
    });
  }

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
            if (state.dueFilter === f.id) return;
            runFlipReorder(
              appRoot,
              () => {
                state.dueFilter = f.id;
                render();
              },
              { scopeKey: 'due' }
            );
          }
        },
        f.label
      )
    )
  );

  dueCourseHost = el('div', { className: 'chip-scroll', 'aria-label': 'Filter by course' });
  const courseScrollHintBtn = el(
    'button',
    {
      type: 'button',
      className: 'chip-scroll-hint-btn',
      'aria-label': 'Scroll more courses',
      title: 'More courses',
      onClick: () => {
        dueCourseHost.scrollBy({ left: 180, behavior: 'smooth' });
      }
    },
    icon('arrowRight', 14)
  );
  dueCourseWrapHost = el('div', { className: 'chip-scroll-wrap' }, dueCourseHost, courseScrollHintBtn);
  let courseScrollMaxCached = 0;
  let courseScrollHintRaf = 0;
  const flushCourseScrollHints = () => {
    courseScrollHintRaf = 0;
    if (!dueCourseHost || !dueCourseWrapHost) return;
    const sl = dueCourseHost.scrollLeft;
    const hasLeft = sl > 4;
    const hasRight = courseScrollMaxCached - sl > 6;
    dueCourseWrapHost.classList.toggle('has-overflow-left', hasLeft);
    dueCourseWrapHost.classList.toggle('has-overflow-right', hasRight);
  };
  const updateCourseScrollHints = () => {
    if (!dueCourseHost || !dueCourseWrapHost) return;
    courseScrollMaxCached = Math.max(0, dueCourseHost.scrollWidth - dueCourseHost.clientWidth);
    flushCourseScrollHints();
  };
  const onCourseScroll = () => {
    if (courseScrollHintRaf) return;
    courseScrollHintRaf = requestAnimationFrame(flushCourseScrollHints);
  };
  dueCourseHost.addEventListener('scroll', onCourseScroll, { passive: true });
  dueCourseWrapHost._updateHints = updateCourseScrollHints;

  dueHiddenBannerHost = el('div', { style: { display: 'none' } });

  dueAttentionHost = el('div', {
    className: 'chip-scroll',
    role: 'group',
    'aria-label': 'Filter by Missing, Graded Missing, or Late'
  });

  dueResultsHost = el('div', { id: 'due-results-host', className: 'stack-md' });

  const canvasState = getCanvasConnectionState();

  const dueSortBar = el(
    'div',
    { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
    el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600' } }, 'Sort by'),
    el(
      'div',
      { className: 'dt-sort-bar', role: 'group', 'aria-label': 'Sort assignments' },
      ...[
        { id: 'due_date', label: 'Due Date' },
        { id: 'name', label: 'Name' },
        { id: 'status', label: 'Status' }
      ].map((opt) =>
        el(
          'button',
          {
            type: 'button',
            className: `dt-sort-pill${state.dueSort === opt.id ? ' selected' : ''}`,
            'aria-pressed': String(state.dueSort === opt.id),
            onClick: (e) => {
              if (state.dueSort === opt.id) return;
              const prevRects = captureFlipPositions(dueResultsHost, 'due');
              state.dueSort = opt.id;
              const bar = e.currentTarget.parentElement;
              if (bar) {
                bar.querySelectorAll('.dt-sort-pill').forEach((b) => {
                  const active = b === e.currentTarget;
                  b.classList.toggle('selected', active);
                  b.setAttribute('aria-pressed', String(active));
                });
              }
              updateDueResultsOnly();
              requestAnimationFrame(() => playFlipTransitions(prevRects, dueResultsHost, { scopeKey: 'due' }));
            }
          },
          opt.label
        )
      )
    )
  );

  appendNodes(
    container,
    markScrollReveal(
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
          canvasState.mode === 'connected'
            ? (() => {
                const syncedOk = !state.canvasSyncing && isAsyncActionSuccess('canvas_sync');
                return el(
                  'button',
                  {
                    type: 'button',
                    className: `btn btn-tonal btn-sm${state.canvasSyncing ? ' is-syncing dt-btn-busy' : syncedOk ? ' dt-btn-success' : ''}`,
                    dataset: { magnetic: 'primary' },
                    disabled: state.canvasSyncing,
                    'aria-busy': String(state.canvasSyncing),
                    onClick: () => runCanvasSync({ silent: false })
                  },
                  state.canvasSyncing ? createButtonSpinnerNode(15) : syncedOk ? createButtonCheckNode(15) : icon('refresh', 15),
                  state.canvasSyncing ? 'Syncing…' : syncedOk ? 'Synced' : 'Sync'
                );
              })()
            : canvasState.mode === 'synced_no_local_token'
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-tonal btn-sm',
                    dataset: { magnetic: 'primary' },
                    onClick: () => openModal({ type: 'canvasConnect' })
                  },
                  icon('refresh', 15),
                  'Reconnect on this device to refresh'
                )
              : el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    dataset: { magnetic: 'primary' },
                    onClick: () => openModal({ type: 'canvasConnect' })
                  },
                  icon('cloud', 15),
                  'Link Canvas'
                )
        )
      ),
      'due:header'
    ),
    canvasState.isStale && !state.canvasSyncing
      ? markScrollReveal(renderStaleCanvasBanner(canvasState), 'due:stale')
      : null,
    markScrollReveal(searchInput, 'due:search'),
    markScrollReveal(filterChips, 'due:filters'),
    markScrollReveal(dueSortBar, 'due:sort'),
    markScrollReveal(dueAttentionHost, 'due:attention'),
    markScrollReveal(dueCourseWrapHost, 'due:courses'),
    dueHiddenBannerHost,
    dueResultsHost
  );

  updateDueResultsOnly();
}

function renderDueCourseControls() {
  const options = getCourseVisibilityOptions();
  const hasAnyCourse = state.courses.length > 0 || options.length > 0;
  if (dueCourseHost) {
    if (!hasAnyCourse) {
      if (dueCourseWrapHost) dueCourseWrapHost.style.display = 'none';
      dueCourseHost.style.display = 'none';
      dueCourseHost.replaceChildren();
    } else {
      if (dueCourseWrapHost) dueCourseWrapHost.style.display = '';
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
              if (state.dueCourseId === null) return;
              runFlipReorder(
                dueResultsHost,
                () => {
                  state.dueCourseId = null;
                  updateDueResultsOnly();
                },
                { scopeKey: 'due' }
              );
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
                runFlipReorder(
                  dueResultsHost,
                  () => {
                    state.dueCourseId = isSelected ? null : cid;
                    updateDueResultsOnly();
                  },
                  { scopeKey: 'due' }
                );
              }
            },
            el('span', { className: 'course-dot', style: { backgroundColor: courseColor(c.colorIndex) } }),
            c.courseCode || c.name
          );
        })
      );
      if (dueCourseWrapHost && typeof dueCourseWrapHost._updateHints === 'function') {
        requestAnimationFrame(() => dueCourseWrapHost?._updateHints?.());
      }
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
            const nextAttention = def.id === 'all' ? 'all' : (selected ? 'all' : def.id);
            if (nextAttention === state.dueAttentionFilter) return;
            runFlipReorder(
              dueResultsHost,
              () => {
                state.dueAttentionFilter = nextAttention;
                updateDueResultsOnly();
              },
              { scopeKey: 'due' }
            );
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

  const dueSkelState = resolveSkeletonHandoffState({
    isLoading: Boolean(state.canvasSyncing || state.cloudSyncing),
    hasData: filtered.length > 0,
    hasError: Boolean(state.canvasLastError),
    wasShowingSkeleton: wasDueShowingSkeleton
  });
  wasDueShowingSkeleton = dueSkelState.mode === 'skeleton' && !state.items.length;

  if (wasDueShowingSkeleton) {
    dueResultsHost.appendChild(
      createSkeletonList({ count: 4, variant: 'assignment', label: 'Syncing Canvas deadlines…' })
    );
    return;
  }

  if (!filtered.length) {
    dueResultsHost.appendChild(
      markScrollReveal(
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
                  dataset: { magnetic: 'primary' },
                  style: { marginTop: '6px' },
                  onClick: () => openModal({ type: 'canvasConnect' })
                },
                icon('cloud', 16),
                'Connect Canvas Auto-Sync'
              )
            : null
        ),
        'due:empty'
      )
    );
    markSkeletonHandoffArrival(dueResultsHost, dueSkelState.animateHandoff);
    if (dueResultsHost.isConnected) {
      observeScrollReveals(dueResultsHost, {
        scope: 'due',
        controllerId: 'due-results',
        scrollRoot: dueResultsHost.closest('.workspace-main'),
        onReveal: wakeLiquidGlassStage
      });
    }
    return;
  }

  if (state.dueSort === 'name' || state.dueSort === 'status') {
    const statusRank = (it) => {
      if (isItemMissingOnly(it) || isItemGradedMissing(it)) return 0;
      if (isItemOverdue(it, nowMs)) return 1;
      if (!isItemDone(it)) return 2;
      return 3;
    };
    const sorted = [...filtered].sort((a, b) => {
      if (state.dueSort === 'name') {
        return String(a.title || '').localeCompare(String(b.title || ''));
      }
      const sr = statusRank(a) - statusRank(b);
      if (sr !== 0) return sr;
      return (Number(a.dueAtMillis) || Number.MAX_SAFE_INTEGER) - (Number(b.dueAtMillis) || Number.MAX_SAFE_INTEGER);
    });
    dueResultsHost.appendChild(
      el(
        'section',
        { className: 'stack-sm' },
        ...sorted.map((it, idx) =>
          markScrollReveal(renderAcademicItemCard(it, cMap), `due:item:${it.docId || it.itemId || idx}`)
        )
      )
    );
  } else {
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
          markScrollReveal(
            el(
              'div',
              { className: 'row-between' },
              el('h2', { className: 'heading-sm', style: { color: key === 'OVERDUE' ? 'var(--error)' : 'var(--ink)' } }, BUCKET_LABELS[key]),
              el('span', { className: 'muted mono', style: { fontSize: '12px' } }, String(list.length))
            ),
            `due:bucket:${key}`
          ),
          ...list.map((it, idx) => markScrollReveal(renderAcademicItemCard(it, cMap), `due:item:${it.docId || it.itemId || idx}`))
        )
      );
    }
  }

  markSkeletonHandoffArrival(dueResultsHost, dueSkelState.animateHandoff);

  if (dueResultsHost.isConnected) {
    observeScrollReveals(dueResultsHost, {
      scope: 'due',
      controllerId: 'due-results',
      scrollRoot: dueResultsHost.closest('.workspace-main'),
      onReveal: wakeLiquidGlassStage
    });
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
      createOdometerNode(`grade:${item.docId || item.itemId || item.title}`, gradeDisplay.compactBadge)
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

  const itemKey = item.docId || item.itemId || '';
  const animateCheck = consumeJustCompleted(item.docId);
  const cardEl = el(
    'div',
    {
      className: cardClasses.join(' '),
      'data-card-key': itemKey ? `item:${itemKey}` : undefined,
      onClick: (e) => openAssignmentDetailScreen(item, course, e.currentTarget)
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
      createCheckmarkSvg(done, animateCheck)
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

  const wrapped = wrapCardWithSwipeActions(cardEl, {
    done,
    onToggleComplete: () => requestToggleItem(item),
    itemId: item.docId || item.itemId || ''
  });
  const flipId = String(item.docId || item.itemId || item.title || '');
  if (flipId) {
    wrapped.dataset.flipScope = 'due';
    wrapped.dataset.flipId = flipId;
    if (consumeRowRestored(flipId)) {
      wrapped.classList.add('dt-row-restored');
    }
  }
  return wrapped;
}

/* ---------- NOTES TAB ---------- */

function renderNotesTab(container, { shouldStagger = false } = {}) {
  const filtered = state.notes.filter((n) => {
    if (state.noteFilter === 'todo') return !n.completed;
    if (state.noteFilter === 'reminders') return !n.completed && (n.remindAtMillis != null || isDailyRecurringNote(n));
    if (state.noteFilter === 'pinned') return !n.completed && Boolean(n.pinned);
    return Boolean(n.completed);
  });

  appendNodes(
    container,
    markScrollReveal(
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
            className: 'btn btn-primary btn-sm desktop-only dt-expand-btn',
            dataset: { magnetic: 'primary' },
            'aria-label': 'Add Note',
            onClick: () => openModal({ type: 'note' })
          },
          icon('plus', 16),
          el('span', { className: 'dt-expand-btn-label' }, el('span', {}, 'Add Note'))
        )
      ),
      'notes:header'
    ),
    markScrollReveal(
      el(
        'div',
        {
          className: 'chip-scroll',
          role: 'tablist',
          'aria-label': 'Filter notes',
          dataset: { tabGlideId: 'notes-filter-tabs' }
        },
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
      'notes:filters'
    )
  );

  const noteOrderKey = state.user?.uid ? `duetoday_note_order_v1_${state.user.uid}_${state.noteFilter}` : '';
  let orderedNotes = sortBySavedNoteOrder(filtered, noteOrderKey);
  if (state.notesSort === 'name') {
    orderedNotes = [...orderedNotes].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else if (state.notesSort === 'status') {
    orderedNotes = [...orderedNotes].sort((a, b) => {
      const rank = (n) => (n.completed ? 2 : n.pinned ? 0 : 1);
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  if (orderedNotes.length > 1) {
    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
          el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600' } }, 'Sort by'),
          el(
            'div',
            { className: 'dt-sort-bar', role: 'group', 'aria-label': 'Sort notes' },
            ...[
              { id: 'custom', label: 'Custom' },
              { id: 'name', label: 'Name' },
              { id: 'status', label: 'Status' }
            ].map((opt) =>
              el(
                'button',
                {
                  type: 'button',
                  className: `dt-sort-pill${state.notesSort === opt.id ? ' selected' : ''}`,
                  'aria-pressed': String(state.notesSort === opt.id),
                  onClick: () => {
                    if (state.notesSort === opt.id) return;
                    const prevRects = captureFlipPositions(appRoot, 'notes');
                    state.notesSort = opt.id;
                    render();
                    requestAnimationFrame(() => playFlipTransitions(prevRects, appRoot, { scopeKey: 'notes' }));
                  }
                },
                opt.label
              )
            )
          )
        ),
        'notes:sort'
      )
    );
  }

  const allowCustomDrag = state.notesSort === 'custom' && orderedNotes.length > 1;
  if (orderedNotes.length) {
    const listEl = el(
      'div',
      { className: 'stack-sm notes-reorder-list' },
      ...orderedNotes.map((n, idx) =>
        markScrollReveal(renderNoteCard(n, { enableDrag: allowCustomDrag }), `notes:item:${state.noteFilter}:${n.docId || idx}`)
      )
    );
    if (allowCustomDrag) {
      attachNoteDragLift(listEl, { storageKey: noteOrderKey, onAnnounce: announceStatus });
    }
    container.appendChild(listEl);
  } else {
    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, 'No notes in this view'),
          el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Add a note or reminder and it will sync across Android, iPhone, and Web.')
        ),
        `notes:empty:${state.noteFilter}`
      )
    );
  }
}

function renderNoteCard(note, { enableDrag = false } = {}) {
  const done = Boolean(note.completed);
  const isRecurring = isDailyRecurringNote(note);
  const reminderSummary = formatNoteScheduleSummary(note);
  const isPast = isNoteReminderPast(note);
  const animateCheck = consumeJustCompleted(note.docId);

  const cardEl = el(
    'div',
    {
      className: `item-card${done ? ' done' : ''}`,
      'data-card-key': note.docId ? `note:${note.docId}` : undefined,
      onClick: (e) => openNoteDetailScreen(note, e.currentTarget)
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
      createCheckmarkSvg(done, animateCheck)
    ),
    el(
      'div',
      { className: 'item-body' },
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'flex-start' } },
        el('h3', { className: 'item-title' }, note.title),
        el(
          'div',
          { className: 'row-gap', style: { gap: '2px', flexShrink: '0' } },
          enableDrag
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'icon-btn note-drag-handle drag-handle-btn',
                  title: 'Drag or press Up/Down arrow keys to reorder',
                  'aria-label': `Reorder ${note.title}. Use Up or Down arrow keys to move.`,
                  onClick: (e) => e.stopPropagation()
                },
                el('span', { className: 'drag-dots', 'aria-hidden': 'true' }, '⋮⋮')
              )
            : null,
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn',
              style: { color: note.pinned ? 'var(--secondary)' : 'var(--muted)' },
              'aria-label': note.pinned ? 'Unpin note' : 'Pin note',
              onClick: (e) => {
                e.stopPropagation();
                handleToggleNotePin(note);
              }
            },
            el(
              'span',
              { className: 'dt-icon-slot' },
              createMorphIconSvg('pin', Boolean(note.pinned), 17)
            )
          )
        )
      ),
      note.body
        ? el(
            'p',
            {
              className: 'muted card-note-body',
              style: { margin: '0', fontSize: '13.5px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word' }
            },
            note.body.slice(0, 180)
          )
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

  const wrapped = wrapCardWithSwipeActions(cardEl, {
    done,
    onToggleComplete: () => requestToggleNote(note),
    onDelete: () => requestDeleteNote(note),
    itemId: note.docId || ''
  });
  if (note.docId) {
    wrapped.dataset.noteId = String(note.docId);
    wrapped.dataset.flipScope = 'notes';
    wrapped.dataset.flipId = String(note.docId);
    if (consumeRowRestored(note.docId)) {
      wrapped.classList.add('dt-row-restored');
    }
  }
  return wrapped;
}

/* ---------- ACCOUNT TAB ---------- */

function renderAccountTab(container, { shouldStagger = false } = {}) {
  const displayName = state.profile?.displayName || state.user?.displayName || 'DueToday Student';
  const email = state.profile?.email || state.user?.email || '';
  const preferredGreeting = resolveGreetingName({
    preferredName: state.profile?.preferredName,
    displayName: state.profile?.displayName || state.user?.displayName,
    studentName: state.canvasConn?.studentName || state.cloudCanvasMeta?.studentName,
    fallback: ''
  });
  const initial = ((preferredGreeting || displayName).trim()[0] || 'D').toUpperCase();
  const showCompleted = state.profile?.showCompletedInToday !== false;
  const hasPasswordLogin = currentUserHasPasswordProvider();
  const cloudSyncedOk = !state.cloudSyncing && isAsyncActionSuccess('cloud_sync');
  const adminRefreshedOk = !state.adminPresenceLoading && isAsyncActionSuccess('admin_refresh');

  appendNodes(
    container,
    markScrollReveal(
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('span', { className: 'eyebrow' }, 'SYNC & PREFERENCES'),
        el('h1', { className: 'heading-lg' }, 'Account')
      ),
      'account:header'
    ),
    markScrollReveal(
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
            el('span', { className: 'badge', title: 'Web app version' }, `Web ${getDisplayedWebVersion()}`),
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
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
          el(
            'div',
            { className: 'account-secondary-actions' },
            el(
              'button',
              {
                type: 'button',
                className: `btn btn-tonal btn-sm${state.cloudSyncing ? ' dt-btn-busy' : cloudSyncedOk ? ' dt-btn-success' : ''}`,
                dataset: { magnetic: 'primary' },
                disabled: state.cloudSyncing,
                'aria-busy': String(state.cloudSyncing),
                onClick: handleRetryCloudSync
              },
              state.cloudSyncing ? createButtonSpinnerNode(16) : cloudSyncedOk ? createButtonCheckNode(16) : icon('refresh', 16),
              state.cloudSyncing ? 'Syncing Cloud…' : cloudSyncedOk ? 'Synced' : 'Sync Cloud'
            ),
            !hasPasswordLogin && email
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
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
                dataset: { magnetic: 'primary' },
                onClick: () => checkForAppUpdate({ silent: false, forceReload: true })
              },
              icon('refresh', 16),
              state.availableWebVersion && state.availableWebVersion !== getDisplayedWebVersion()
                ? `Update Web (${state.availableWebVersion})`
                : 'Update Web App'
            )
          ),
          el(
            'button',
            {
              type: 'button',
              className: `btn btn-ghost btn-sm${state.signOutBusy ? ' dt-btn-busy' : ''}`,
              disabled: state.signOutBusy,
              'aria-busy': String(state.signOutBusy),
              title: state.signOutBusy ? 'Signing you out…' : '',
              onClick: handleSignOut
            },
            state.signOutBusy ? createButtonSpinnerNode(16) : icon('logout', 16),
            state.signOutBusy ? 'Signing Out…' : 'Sign Out'
          )
        )
      ),
      'account:profile'
    ),
    isAdminUser(state.user)
      ? markScrollReveal(
          (() => {
            const onlineCount = (state.adminPresenceUsers || []).filter((u) => Boolean(u.online)).length;
            const totalTracked = (state.adminPresenceUsers || []).length;
            return el(
              'div',
              { className: 'card stack-md' },
              el(
                'div',
                { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
                el(
                  'div',
                  { className: 'row-gap', style: { gap: '8px' } },
                  icon('shield', 18),
                  el('h2', { className: 'heading-md' }, 'Admin Console')
                ),
                el(
                  'span',
                  { className: onlineCount > 0 ? 'badge badge-tertiary' : 'badge badge-neutral' },
                  state.adminPresenceLoading && !totalTracked
                    ? 'Checking…'
                    : `${onlineCount} Online`
                )
              ),
              el(
                'p',
                { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
                'See who is currently online across Web, iPhone PWA, and Android.'
              ),
              el(
                'div',
                { className: 'row-wrap', style: { gap: '8px' } },
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    dataset: { magnetic: 'primary' },
                    onClick: openAdminPresenceModal
                  },
                  icon('shield', 16),
                  'View Online Users'
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: `btn btn-outline btn-sm${state.adminPresenceLoading ? ' dt-btn-busy' : adminRefreshedOk ? ' dt-btn-success' : ''}`,
                    disabled: state.adminPresenceLoading,
                    'aria-busy': String(state.adminPresenceLoading),
                    onClick: () => refreshAdminPresence({ silent: false })
                  },
                  state.adminPresenceLoading
                    ? createButtonSpinnerNode(16)
                    : adminRefreshedOk
                      ? createButtonCheckNode(16)
                      : icon('refresh', 16),
                  state.adminPresenceLoading ? 'Refreshing…' : adminRefreshedOk ? 'Updated' : 'Refresh'
                )
              )
            );
          })(),
          'account:admin'
        )
      : null,
    markScrollReveal(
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
              const prevShow = Boolean(showCompleted);
              const nextShow = !prevShow;
              state.profile = { ...(state.profile || {}), showCompletedInToday: nextShow };
              render();
              try {
                await updateShowCompletedPref(state.user.uid, nextShow);
              } catch (err) {
                state.profile = { ...(state.profile || {}), showCompletedInToday: prevShow };
                render();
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
            el(
              'span',
              { className: `dt-icon-slot${Date.now() - lastThemeIconSwapAtMs < 450 ? ' dt-icon-swap' : ''}` },
              icon(state.theme === 'dark' ? 'sun' : 'moon', 16)
            ),
            state.theme === 'dark' ? 'Light Mode' : 'Dark Mode'
          )
        ),
        el(
          'div',
          { className: 'switch-row' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { style: { fontSize: '14.5px' } }, 'Main Website'),
            el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Return to the DueToday home page and platform downloads')
          ),
          el(
            'button',
            { type: 'button', className: 'btn btn-outline btn-sm', onClick: handleReturnToMainWebsite },
            icon('globe', 16),
            'Back to Main Website'
          )
        )
      ),
      'account:display'
    ),
    markScrollReveal(renderReminderPreferencesCard(), 'account:reminders'),
    markScrollReveal(
      renderThemeStudioCard({
        palette: state.customTheme,
        onLiveChange: (next) => updateCustomTheme(next, { rerender: false }),
        onCommitChange: (next) => updateCustomTheme(next, { rerender: true }),
        onReset: resetCustomTheme
      }),
      'account:theme-studio'
    ),
    markScrollReveal(renderCanvasAccountCard(), 'account:canvas'),
    markScrollReveal(renderDataAndPrivacyAccountCard(), 'account:privacy'),
    markScrollReveal(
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
                      jumpToCourseAssignments(c.courseId ?? c.docId);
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
      'account:courses'
    ),
    markScrollReveal(
      renderEmbeddedGetAppCard({
        buildInfo: state.buildInfo,
        onOpenIosGuide: () => openModal({ type: 'ios' })
      }),
      'account:get-app'
    )
  );
}

function renderReminderPreferencesCard() {
  const morningEnabled = state.profile?.morningSummaryEnabled !== false;
  const morningHour = Number.isFinite(Number(state.profile?.morningSummaryHour)) ? Number(state.profile.morningSummaryHour) : 7;
  const morningMinute = Number.isFinite(Number(state.profile?.morningSummaryMinute)) ? Number(state.profile.morningSummaryMinute) : 30;
  const assignEnabled = state.profile?.assignmentRemindersEnabled !== false;
  const leadHours = Number.isFinite(Number(state.profile?.assignmentReminderLeadHours))
    ? Number(state.profile.assignmentReminderLeadHours)
    : 12;
  const classEnabled = Boolean(state.profile?.classRemindersEnabled);
  const recentlySaved = state.reminderSavedAtMs > 0 && Date.now() - state.reminderSavedAtMs < 6000;

  const notifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const notifPermission = notifSupported ? Notification.permission : 'unsupported';

  const saveReminderPatch = async (patch, toastMsg) => {
    const uid = state.user?.uid;
    if (!uid) return;
    const safePatch = { ...patch };
    if ('morningSummaryHour' in safePatch) {
      const h = Number(safePatch.morningSummaryHour);
      if (!Number.isInteger(h) || h < 0 || h > 23) return;
      safePatch.morningSummaryHour = h;
    }
    if ('morningSummaryMinute' in safePatch) {
      const m = Number(safePatch.morningSummaryMinute);
      if (!Number.isInteger(m) || m < 0 || m > 59) return;
      safePatch.morningSummaryMinute = m;
    }
    if ('assignmentReminderLeadHours' in safePatch) {
      const hrs = Number(safePatch.assignmentReminderLeadHours);
      if (!Number.isInteger(hrs) || hrs < 1 || hrs > 168) return;
      safePatch.assignmentReminderLeadHours = hrs;
    }
    const prevProfile = state.profile ? { ...state.profile } : {};
    state.profile = { ...prevProfile, ...safePatch };
    state.reminderSavedAtMs = Date.now();
    render();
    try {
      await updateReminderPreferencesCloud(uid, safePatch);
      if (toastMsg) showToast(`Saved · ${toastMsg}`);
    } catch (err) {
      state.profile = prevProfile;
      render();
      showToast(err?.message || 'Could not save reminder preference');
    }
  };

  const handleSendTestReminder = async () => {
    if (!notifSupported) {
      state.reminderTestStatus = 'This browser does not support web notifications. Your saved preferences still sync to the Android app.';
      render();
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'denied') {
        state.reminderTestStatus =
          'Browser notifications are blocked for this site. To allow them, click the lock or site-settings icon in your browser address bar, set Notifications to Allow, and reload.';
        render();
        return;
      }
      if (perm === 'granted') {
        const title = 'DueToday Test Reminder';
        const options = {
          body: 'Your reminders are active! You will see morning summaries and assignment alerts according to your preferences.',
          icon: './icons/icon-192.png'
        };
        if (swRegistration && typeof swRegistration.showNotification === 'function') {
          await swRegistration.showNotification(title, options);
        } else {
          new Notification(title, options);
        }
        state.reminderTestStatus = 'Test reminder sent! Check your device notification tray.';
        showToast('Test reminder sent');
        render();
      }
    } catch (err) {
      state.reminderTestStatus = err?.message || 'Could not trigger a browser notification on this device.';
      render();
    }
  };

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
      el('h2', { className: 'heading-md' }, 'Reminder Preferences'),
      el(
        'div',
        { className: 'row-gap', style: { gap: '6px' } },
        recentlySaved
          ? el('span', { className: 'badge badge-tertiary', role: 'status' }, icon('check', 12), 'Saved')
          : null,
        el('span', { className: 'badge badge-neutral' }, icon('bell', 12), 'Synced to Android & Web')
      )
    ),
    el(
      'div',
      { className: 'switch-row' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '14.5px' } }, 'Morning Summary'),
        el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Daily digest of today’s classes and due dates')
      ),
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        el(
          'select',
          {
            className: 'input',
            'aria-label': 'Morning summary time',
            style: { width: 'auto', minHeight: '44px', padding: '4px 10px', fontSize: '13px' },
            disabled: !morningEnabled,
            onChange: (e) => {
              const [h, m] = String(e.target.value).split(':').map(Number);
              saveReminderPatch({ morningSummaryHour: h, morningSummaryMinute: m }, 'Morning summary time');
            }
          },
          ...[
            ['6:30', '6:30 AM'],
            ['7:00', '7:00 AM'],
            ['7:30', '7:30 AM'],
            ['8:00', '8:00 AM']
          ].map(([val, lbl]) =>
            el('option', { value: val, selected: `${morningHour}:${morningMinute === 0 ? '00' : morningMinute}` === val }, lbl)
          )
        ),
        el('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': String(morningEnabled),
          'aria-label': 'Toggle morning summary',
          className: `switch${morningEnabled ? ' on' : ''}`,
          onClick: () => saveReminderPatch({ morningSummaryEnabled: !morningEnabled }, 'Morning summary')
        })
      )
    ),
    el(
      'div',
      { className: 'switch-row' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '14.5px' } }, 'Assignment Deadline Reminders'),
        el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Lead time before Canvas assignments are due')
      ),
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        el(
          'select',
          {
            className: 'input',
            'aria-label': 'Assignment reminder lead time',
            style: { width: 'auto', minHeight: '44px', padding: '4px 10px', fontSize: '13px' },
            disabled: !assignEnabled,
            onChange: (e) => saveReminderPatch({ assignmentReminderLeadHours: Number(e.target.value) }, 'Reminder lead time')
          },
          ...[
            [3, '3h before'],
            [6, '6h before'],
            [12, '12h before'],
            [24, '24h before']
          ].map(([hrs, lbl]) => el('option', { value: String(hrs), selected: leadHours === hrs }, lbl))
        ),
        el('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': String(assignEnabled),
          'aria-label': 'Toggle assignment deadline reminders',
          className: `switch${assignEnabled ? ' on' : ''}`,
          onClick: () => saveReminderPatch({ assignmentRemindersEnabled: !assignEnabled }, 'Assignment reminders')
        })
      )
    ),
    el(
      'div',
      { className: 'switch-row' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('strong', { style: { fontSize: '14.5px' } }, 'Class Reminders'),
        el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Alert before each scheduled class period (Android)')
      ),
      el('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': String(classEnabled),
        'aria-label': 'Toggle class reminders',
        className: `switch${classEnabled ? ' on' : ''}`,
        onClick: () => saveReminderPatch({ classRemindersEnabled: !classEnabled }, 'Class reminders')
      })
    ),
    el(
      'div',
      { className: 'reminder-test-footer stack-sm', style: { gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' } },
      notifSupported
        ? el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el(
              'span',
              { className: 'muted', style: { fontSize: '12.5px' } },
              notifPermission === 'denied'
                ? 'Browser notifications are currently blocked for this site.'
                : notifPermission === 'granted'
                  ? 'Browser notifications are allowed on this device.'
                  : 'Test browser notification delivery on this device.'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: handleSendTestReminder
              },
              icon('bell', 15),
              'Send test reminder'
            )
          )
        : el(
            'span',
            { className: 'muted', style: { fontSize: '12.5px' } },
            'Web notifications are not supported in this browser (e.g. Safari outside Home Screen). Your preferences still sync to Android.'
          ),
      notifPermission === 'denied'
        ? el(
            'div',
            { className: 'info-callout warn', role: 'status' },
            el('strong', {}, 'Browser notifications are blocked'),
            el(
              'span',
              {},
              'To enable web notifications, click the lock/tune icon next to the website address, open Site Settings → Notifications → Allow, then reload DueToday.'
            )
          )
        : null,
      state.reminderTestStatus && notifPermission !== 'denied'
        ? el('span', { className: 'muted', role: 'status', style: { fontSize: '12.5px' } }, state.reminderTestStatus)
        : null
    )
  );
}

function renderDataAndPrivacyAccountCard() {
  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
      el('h2', { className: 'heading-md' }, 'Your Data & Privacy'),
      el('span', { className: 'badge badge-tertiary' }, icon('shield', 12), 'You Stay in Control')
    ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
      'Re-run guided setup anytime, export your courses, timetable, deadlines, and notes as JSON (Canvas tokens are never included), or permanently delete all your DueToday cloud data and account.'
    ),
    el(
      'div',
      { className: 'row-wrap', style: { gap: '8px' } },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: () => openModal({ type: 'onboarding' })
        },
        icon('sparkle', 15),
        'Guided Setup'
      ),
      (() => {
        const exportDoneOk = !state.exportBusy && isAsyncActionSuccess('export_data');
        const exportLoadingWorkspace = !state.workspaceLoaded && !state.exportBusy;
        return el(
          'button',
          {
            type: 'button',
            className: `btn btn-outline btn-sm${state.exportBusy ? ' dt-btn-busy' : exportDoneOk ? ' dt-btn-success' : ''}`,
            disabled: state.exportBusy || !state.workspaceLoaded,
            'aria-busy': String(state.exportBusy),
            title: exportLoadingWorkspace
              ? 'Waiting for your workspace data to finish loading before exporting'
              : state.exportBusy
                ? 'Preparing your JSON export…'
                : '',
            'aria-describedby': exportLoadingWorkspace ? 'export-disabled-reason' : undefined,
            onClick: handleExportMyData
          },
          state.exportBusy ? createButtonSpinnerNode(15) : exportDoneOk ? createButtonCheckNode(15) : icon('download', 15),
          state.exportBusy ? 'Exporting…' : exportDoneOk ? 'Exported' : !state.workspaceLoaded ? 'Loading Data…' : 'Export My Data (JSON)'
        );
      })()
    ),
    !state.workspaceLoaded
      ? el(
          'span',
          { id: 'export-disabled-reason', className: 'dt-disabled-reason', role: 'status', 'aria-live': 'polite' },
          'Export unlocks as soon as your synced workspace finishes loading.'
        )
      : null,
    el('hr', { className: 'account-danger-divider' }),
    el(
      'div',
      { className: 'account-danger-row' },
      el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Permanently delete your DueToday cloud workspace & login'),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger-outline btn-sm',
          disabled: deleteAccountInFlight,
          title: deleteAccountInFlight ? 'Account deletion is currently in progress' : '',
          onClick: () => openModal({ type: 'deleteAccount' })
        },
        icon('trash', 15),
        'Delete My Data & Account'
      )
    ),
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '12px', fontSize: '13px', paddingTop: '4px' } },
      el(
        'div',
        { className: 'row-wrap', style: { gap: '14px' } },
        el(
          'a',
          {
            href: './privacy.html',
            className: 'site-footer-link',
            onClick: (e) => handlePrivacyLinkClick(e, openPrivacyModalWithLinks)
          },
          'Privacy & Security Policy'
        ),
        el(
          'a',
          {
            href: './terms.html',
            className: 'site-footer-link',
            onClick: (e) => handleTermsLinkClick(e, openTermsModalWithLinks)
          },
          'Terms of Use'
        ),
        el(
          'a',
          {
            href: './accessibility.html',
            className: 'site-footer-link',
            onClick: (e) => handleAccessibilityLinkClick(e, openAccessibilityModalWithLinks)
          },
          'Accessibility'
        )
      ),
      el(
        'span',
        { className: 'mono muted', style: { fontSize: '12px' }, title: 'Installed DueToday web and Android versions' },
        state.buildInfo?.versionName
          ? `DueToday Web ${getDisplayedWebVersion()} · Android v${state.buildInfo.versionName}${state.buildInfo.commitSha ? ` (${String(state.buildInfo.commitSha).slice(0, 7)})` : ''}`
          : `DueToday Web ${getDisplayedWebVersion()}`
      )
    )
  );
}

function renderCanvasAccountCard() {
  const canvasState = getCanvasConnectionState();
  const connected = canvasState.mode === 'connected';
  const syncedNoLocalToken = canvasState.mode === 'synced_no_local_token';
  const conn = state.canvasConn;
  const modeLabel = 'Full Canvas API (Courses, Grades & Deadlines)';
  const hostDisplay = conn?.schoolHost || state.cloudCanvasMeta?.schoolHost || state.profile?.canvasSchoolHost || '';
  const lastSyncDisplay = canvasState.isStale
    ? canvasState.exactLastSynced
    : formatLastSynced(canvasState.lastSyncMillis);

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
      el('h2', { className: 'heading-md' }, 'Canvas Auto-Sync'),
      el(
        'span',
        { className: `badge ${connected ? 'badge-tertiary' : syncedNoLocalToken ? 'badge-primary' : 'badge-neutral'}` },
        connected
          ? 'Auto-Sync On'
          : syncedNoLocalToken
            ? 'Canvas synced • Token not on this device'
            : 'Not Connected'
      )
    ),
    connected
      ? el(
          'div',
          { className: 'stack-sm', style: { gap: '4px' } },
          el(
            'span',
            { style: { fontSize: '14px', fontWeight: '600' } },
            hostDisplay
              ? `${hostDisplay}${conn.studentName ? ` • ${conn.studentName}` : ''}`
              : modeLabel
          ),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13px', lineHeight: '1.5' } },
            conn.sessionOnly
              ? `${modeLabel} • Last synced: ${lastSyncDisplay} • Session-only mode (token clears when this tab closes and is never stored in the cloud).`
              : `${modeLabel} • Last synced: ${lastSyncDisplay} • Token stays strictly on this device (never uploaded to the cloud) and wipes automatically on Sign Out.`
          )
        )
      : syncedNoLocalToken
        ? el(
            'div',
            { className: 'stack-sm', style: { gap: '4px' } },
            el(
              'span',
              { style: { fontSize: '14px', fontWeight: '600' } },
              hostDisplay ? `${hostDisplay} • Synced via cloud` : 'Canvas data synced to your account'
            ),
            el(
              'span',
              { className: 'muted', style: { fontSize: '13px', lineHeight: '1.5' } },
              `${canvasState.lastSyncMillis ? `Last synced: ${lastSyncDisplay} • ` : ''}Your Canvas courses and deadlines are synced to your workspace, and your Canvas access token stays strictly device-only (never stored in the cloud). Reconnect on this device whenever you want to pull fresh updates here.`
            )
          )
        : el(
            'p',
            { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
            'Connect your Canvas account directly on iPhone or Web with a read-only Access Token to automatically sync courses, live grades, announcements, and deadlines in the background.'
          ),
    canvasState.isStale && !state.canvasSyncing ? renderStaleCanvasBanner(canvasState) : null,
    state.canvasSyncError
      ? el(
          'div',
          { className: 'info-callout error', role: 'alert' },
          el(
            'strong',
            { className: 'row-gap', style: { gap: '6px', alignItems: 'center' } },
            icon('alert', 15),
            'Last sync issue'
          ),
          el('span', {}, state.canvasSyncError)
        )
      : null,
    el(
      'div',
      { className: 'row-wrap' },
      connected
        ? (() => {
            const canvasSyncedOk = !state.canvasSyncing && isAsyncActionSuccess('canvas_sync');
            return el(
              'button',
              {
                type: 'button',
                className: `btn btn-primary btn-sm${state.canvasSyncing ? ' is-syncing dt-btn-busy' : canvasSyncedOk ? ' dt-btn-success' : ''}`,
                dataset: { magnetic: 'primary' },
                disabled: state.canvasSyncing,
                'aria-busy': String(state.canvasSyncing),
                onClick: () => runCanvasSync({ silent: false })
              },
              state.canvasSyncing ? createButtonSpinnerNode(16) : canvasSyncedOk ? createButtonCheckNode(16) : icon('refresh', 16),
              state.canvasSyncing ? 'Syncing Canvas…' : canvasSyncedOk ? 'Synced' : 'Sync Now'
            );
          })()
        : null,
      el(
        'button',
        {
          type: 'button',
          className: connected ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm',
          ...(!connected ? { dataset: { magnetic: 'primary' } } : {}),
          onClick: () => openModal({ type: 'canvasConnect' })
        },
        icon(syncedNoLocalToken ? 'refresh' : 'cloud', 16),
        connected
          ? 'Manage Canvas'
          : syncedNoLocalToken
            ? 'Reconnect on this device to refresh'
            : 'Connect Canvas'
      )
    )
  );
}

/* ---------- MODALS ---------- */

function renderModal() {
  if (!modalRoot) return;
  modalRoot.replaceChildren();
  if (!state.modal) {
    syncStageFocus(false);
    return;
  }
  const isCriticalModal =
    state.modal.type === 'deleteAccount' ||
    state.modal.type === 'canvasConnect' ||
    (state.modal.type === 'confirmDone' && Boolean(state.modal.destructive));
  syncStageFocus(true, { critical: isCriticalModal });

  if (state.modal.type === 'ios') {
    modalRoot.appendChild(
      renderIosInstallModal({
        platform,
        onClose: closeModal,
        onCopyLink: () => copyText(window.location.href, 'Link copied — open Safari and paste it!')
      })
    );
  } else if (state.modal.type === 'feedback') {
    modalRoot.appendChild(
      renderFeedbackModal({
        initialCategory: state.modal.initialCategory || 'bug',
        onClose: closeModal,
        onCopy: (text, toastMsg) => copyText(text, toastMsg || 'Copied to clipboard')
      })
    );
  } else if (state.modal.type === 'announcementDetail') {
    modalRoot.appendChild(
      renderAnnouncementDetailModal({
        announcement: state.modal.announcement,
        onClose: closeModal,
        onToggleRead: handleToggleAnnouncementRead
      })
    );
  } else if (state.modal.type === 'allAnnouncements') {
    modalRoot.appendChild(
      renderAllAnnouncementsModal({
        announcements: state.announcements,
        dismissedIds: state.dismissedAnnouncementIds,
        onClose: closeModal,
        onSelectAnnouncement: openAnnouncementDetail,
        onToggleRead: handleToggleAnnouncementRead,
        onDismiss: handleDismissAnnouncement,
        onRestoreDismissed: handleRestoreDismissedAnnouncement,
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
        destructive: Boolean(state.modal.destructive),
        holdToConfirm: Boolean(state.modal.holdToConfirm),
        holdMs: state.modal.holdMs || 1100,
        onConfirm: state.modal.onConfirm,
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'scanSchedule') {
    modalRoot.appendChild(
      renderScheduleScanModal({
        onClose: closeModal,
        onExtract: extractScheduleLocallyFromScreenshots,
        onParseText: parseScheduleFromPlainText,
        onSaveDrafts: async (drafts) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before importing classes.');
          const count = await saveExtractedClassesBatchCloud(uid, drafts);
          showToast(`Imported ${count} class ${count === 1 ? 'session' : 'sessions'}`);
        }
      })
    );
  } else if (state.modal.type === 'class') {
    modalRoot.appendChild(
      renderClassModal({
        session: state.modal.session || null,
        defaultDay: state.modal.defaultDay || state.selectedClassDay,
        getLatestSession: (docId) => state.classes.find((c) => c.docId === docId) || null,
        onReloadLatest: (latest) => openModal({ type: 'class', session: latest }),
        onClose: closeModal,
        onSave: async (payload) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before saving a class.');
          await saveClassSessionsCloud(uid, payload);
          showToast(payload.editingDocId ? 'Class updated' : 'Class added');
        },
        onDelete: async (docId) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before deleting a class.');
          await deleteClassSessionCloud(uid, docId);
          showToast('Class deleted');
        }
      })
    );
  } else if (state.modal.type === 'note') {
    modalRoot.appendChild(
      renderNoteModal({
        note: state.modal.note || null,
        getLatestNote: (docId) => state.notes.find((n) => n.docId === docId) || null,
        onReloadLatest: (latest) => openModal({ type: 'note', note: latest }),
        onClose: closeModal,
        onSave: async (payload) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before saving a note.');
          await savePersonalNoteCloud(uid, payload);
          showToast(payload.editingDocId ? 'Note updated' : 'Note added');
        },
        onDelete: async (docId) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before deleting a note.');
          await deletePersonalNoteCloud(uid, docId);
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
        hasCloudIntegration: Boolean(state.cloudCanvasMeta),
        defaultProxyUrl: getCanvasProxyUrl(),
        onClose: closeModal,
        onConnectAndSync: handleConnectAndSyncCanvas,
        onDisconnect: handleDisconnectCanvas
      })
    );
  } else if (state.modal.type === 'onboarding') {
    modalRoot.appendChild(
      renderOnboardingWizardModal({
        profile: state.profile,
        isCanvasConnected: isCanvasConnected(),
        classesCount: state.classes.length,
        onClose: () => {
          markOnboardingSeen(state.user?.uid);
          closeModal();
        },
        onSkipAll: () => {
          markOnboardingSeen(state.user?.uid);
          closeModal();
        },
        onOpenCanvasConnect: () => {
          markOnboardingSeen(state.user?.uid);
          openModal({ type: 'canvasConnect' });
        },
        onOpenScheduleScan: () => {
          markOnboardingSeen(state.user?.uid);
          openModal({ type: 'scanSchedule' });
        },
        onOpenAddClass: () => {
          markOnboardingSeen(state.user?.uid);
          openModal({ type: 'class', defaultDay: state.selectedClassDay });
        },
        onSaveReminders: async (prefs) => {
          await updateReminderPreferencesCloud(state.user.uid, prefs);
          showToast('Reminder preferences saved');
        }
      })
    );
  } else if (state.modal.type === 'deleteAccount') {
    modalRoot.appendChild(
      renderDeleteAccountModal({
        email: state.profile?.email || state.user?.email || '',
        onClose: closeModal,
        onConfirmDelete: handleDeleteMyDataAndAccount
      })
    );
  } else if (state.modal.type === 'emailAuth') {
    modalRoot.appendChild(
      renderEmailAuthModal({
        onClose: () => {
          cancelSignIn();
          closeModal();
        },
        initialMode: state.modal.initialMode || 'chooser',
        intent: state.modal.intent || 'signin',
        initialError: state.modal.initialError || '',
        googleBusy: state.authBusy,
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
        onGoogleFallback: handleSignIn,
        onCancelGoogle: cancelSignIn,
        onOpenDemo: () => {
          closeModal();
          state.demoMode = true;
          render();
        },
        onOpenPrivacy: openPrivacyModalWithLinks,
        onOpenTerms: openTermsModalWithLinks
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
  } else if (state.modal.type === 'adminPresence') {
    modalRoot.appendChild(
      renderAdminPresenceModal({
        presenceUsers: state.adminPresenceUsers,
        presenceLoading: state.adminPresenceLoading,
        presenceSuccess: !state.adminPresenceLoading && isAsyncActionSuccess('admin_refresh'),
        presenceError: state.adminPresenceError,
        needsEmailVerification: state.adminNeedsEmailVerification,
        verificationEmailSent: state.adminVerificationEmailSent,
        onSendVerificationEmail: handleSendAdminVerificationEmail,
        onRefresh: () => refreshAdminPresence({ silent: false }),
        onClose: closeModal
      })
    );
  }
  const activeBackdrop = modalRoot?.querySelector('.modal-backdrop');
  const activeSheet = modalRoot?.querySelector('.modal-sheet');
  detachModalFocusTrap();
  if (activeSheet) {
    const isFreshModalOpen = lastAnimatedModalObj !== state.modal;
    lastAnimatedModalObj = state.modal;
    if (isFreshModalOpen) {
      animateSheetFromTrigger(activeBackdrop, activeSheet, lastModalTriggerEl, {
        onFrameWake: wakeLiquidGlassStage
      });
    } else {
      if (activeBackdrop instanceof HTMLElement) activeBackdrop.dataset.flipManaged = 'true';
      if (activeSheet instanceof HTMLElement) activeSheet.dataset.flipManaged = 'true';
      applyTriggerOriginToElement(activeSheet, lastModalTriggerEl);
    }
    applyRubberBandContainers(modalRoot);
    enhanceTabPillGlides(modalRoot);
    syncToggleSquashStates(modalRoot);
    if (!activeSheet.hasAttribute('tabindex')) {
      activeSheet.setAttribute('tabindex', '-1');
    }
    const getFocusable = () =>
      Array.from(
        activeSheet.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => node instanceof HTMLElement && node.offsetParent !== null);

    activeModalFocusTrap = (event) => {
      if (event.key !== 'Tab' || !modalRoot?.contains(activeSheet)) return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        activeSheet.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !activeSheet.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !activeSheet.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', activeModalFocusTrap, true);

    requestAnimationFrame(() => {
      if (!modalRoot?.contains(activeSheet)) return;
      if (activeSheet.contains(document.activeElement)) return;
      const focusable = getFocusable();
      const target = focusable[0] || activeSheet;
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    });
  }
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

  let cachedRawSafeBottom = null;
  let syncRaf = 0;
  let lastMetricsKey = '';

  const sync = () => {
    const root = document.documentElement;
    const rootStyle = root.style;
    const innerW = window.innerWidth || root.clientWidth || 0;
    const innerH = window.innerHeight || root.clientHeight || 0;
    const vvH = vv ? vv.height : innerH;
    const vvTop = vv ? vv.offsetTop : 0;
    const metricsKey = `${innerW}|${innerH}|${Math.round(vvH)}|${Math.round(vvTop)}`;
    if (metricsKey === lastMetricsKey) return;
    lastMetricsKey = metricsKey;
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

        if (cachedRawSafeBottom === null) {
          cachedRawSafeBottom = parseFloat(getComputedStyle(root).getPropertyValue('--env-safe-bottom')) || 0;
        }
        if (icbGap > 0 && cachedRawSafeBottom < 1 && screenLong >= 812) {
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

  const scheduleSync = () => {
    if (syncRaf) return;
    syncRaf = requestAnimationFrame(() => {
      syncRaf = 0;
      sync();
    });
  };

  sync();
  if (vv) {
    vv.addEventListener('resize', scheduleSync, { passive: true });
    vv.addEventListener('scroll', scheduleSync, { passive: true });
  }
  window.addEventListener('resize', () => {
    cachedRawSafeBottom = null;
    lastMetricsKey = '';
    scheduleSync();
  }, { passive: true });
  window.addEventListener('orientationchange', () => {
    cachedRawSafeBottom = null;
    lastMetricsKey = '';
    scheduleSync();
    setTimeout(() => {
      lastMetricsKey = '';
      scheduleSync();
    }, 120);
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

function withStartupTimeout(promise, ms, label = 'Startup step') {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`${label} timed out after ${(ms / 1000).toFixed(1).replace(/\.0$/, '')}s.`);
        err.code = 'startup/timeout';
        reject(err);
      }, ms);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function clearStartupAuthWatchdog() {
  if (startupAuthWatchdogTimer) {
    clearTimeout(startupAuthWatchdogTimer);
    startupAuthWatchdogTimer = null;
  }
}

function failStartupSafely(code, message) {
  clearStartupAuthWatchdog();
  authSessionGeneration += 1;
  clearPresenceSessionCache();
  resetWorkspaceStateForAccountSwitch();
  activeAuthUid = '';
  state.user = null;
  state.authBusy = false;
  state.booting = false;
  state.showLanding = true;
  state.bootError = { code, message };
  render();
}

function handleRetryStartup() {
  state.bootError = null;
  state.authError = null;
  state.booting = true;
  render();
  bootstrap().catch((err) => {
    console.warn('Retry bootstrap failed:', err?.message || err);
    failStartupSafely(
      'startup/failed',
      'Could not connect to DueToday right now. Check your connection and try again.'
    );
  });
}

async function bootstrap() {
  const runId = ++bootstrapRunSeq;
  clearStartupAuthWatchdog();
  if (typeof unsubAuthState === 'function') {
    try {
      unsubAuthState();
    } catch {
      // Ignore auth listener cleanup error
    }
    unsubAuthState = null;
  }

  applyTheme(state.theme);
  bindViewportMetrics();
  registerServiceWorker();
  fetchWebVersionInfo({ checkForUpdate: false });
  fetchBuildInfo();

  let fbResult = { ready: false, reason: '' };
  try {
    fbResult = await withStartupTimeout(
      initFirebase(),
      STARTUP_INIT_FIREBASE_TIMEOUT_MS,
      'Firebase initialization'
    );
  } catch (err) {
    console.warn('Bootstrap Firebase init failed:', err?.message || err);
    fbResult = {
      ready: false,
      reason: err?.code === 'startup/timeout' ? 'init_timeout' : 'init_failed'
    };
  }
  if (runId !== bootstrapRunSeq) return;

  state.firebaseReady = Boolean(fbResult?.ready);

  if (!fbResult?.ready) {
    const reason = String(fbResult?.reason || '');
    const isTransientFailure =
      reason === 'init_timeout' ||
      reason === 'init_failed' ||
      reason === 'sdk_load_timeout' ||
      reason === 'sdk_load_failed' ||
      reason === 'config_unavailable';
    authSessionGeneration += 1;
    clearPresenceSessionCache();
    resetWorkspaceStateForAccountSwitch();
    activeAuthUid = '';
    state.user = null;
    state.authBusy = false;
    state.booting = false;
    state.showLanding = true;
    state.bootError = isTransientFailure
      ? {
          code: `startup/${reason || 'firebase_unavailable'}`,
          message:
            reason === 'init_timeout' || reason === 'sdk_load_timeout'
              ? 'Connecting to sign-in services timed out. Check your internet connection or school Wi-Fi and tap Retry.'
              : 'Could not reach sign-in services right now. Tap Retry to try again, or explore the interactive demo.'
        }
      : null;
    render();
    return;
  }

  // Handle returning from a Firebase Passwordless Email Sign-In Link (bounded to 8s)
  if (isPendingEmailLinkUrl(window.location.href)) {
    const savedEmail = getPendingEmailLinkAddress();
    const pendingHref = window.location.href;
    if (savedEmail) {
      try {
        await withStartupTimeout(
          completeSignInWithEmailLink(savedEmail, pendingHref),
          STARTUP_EMAIL_LINK_TIMEOUT_MS,
          'Email link sign-in'
        );
        if (runId !== bootstrapRunSeq) return;
        showToast('Signed in via Email Link!');
      } catch (err) {
        if (runId !== bootstrapRunSeq) return;
        state.modal = {
          type: 'emailAuth',
          initialMode: 'emaillink',
          initialError:
            err?.code === 'startup/timeout'
              ? 'Completing your email sign-in link timed out. Check your connection or request a fresh sign-in link below.'
              : err?.message || 'Could not complete sign-in with that email link. Request a fresh link below.'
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
          setUserPresenceCloud(state.user, true, { forceRefresh: true }).catch(() => {});
          startPresenceHeartbeat();
        }
        if (state.user && isCanvasConnected() && !state.canvasSyncing) {
          const last = state.canvasConn?.lastSyncMillis || 0;
          if (Date.now() - last > CANVAS_RESUME_STALE_MS) {
            runCanvasSync({ silent: true });
          }
        }
      } else if (document.visibilityState === 'hidden') {
        stopPresenceHeartbeat();
        if (state.user) {
          setUserPresenceCloud(state.user, false, { keepalive: true }).catch(() => {});
        }
      }
    });
    window.addEventListener('pagehide', () => {
      stopPresenceHeartbeat();
      if (state.user) {
        setUserPresenceCloud(state.user, false, { keepalive: true }).catch(() => {});
      }
    });
    window.addEventListener('beforeunload', () => {
      stopPresenceHeartbeat();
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
          setUserPresenceCloud(state.user, true, { forceRefresh: true }).catch(() => {});
          startPresenceHeartbeat();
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
          setUserPresenceCloud(state.user, true, { forceRefresh: true }).catch(() => {});
          startPresenceHeartbeat();
        }
      }
    });
  }

  if (!storageSyncBound) {
    storageSyncBound = true;
    window.addEventListener('storage', (e) => {
      if (!e.key) return;
      if (e.key === CROSS_TAB_ACCOUNT_EVENT_KEY && e.newValue) {
        try {
          const evt = JSON.parse(e.newValue);
          if ((evt?.type === 'signout' || evt?.type === 'deleted') && state.user) {
            if (!evt.uid || evt.uid === state.user.uid) {
              clearCanvasConnection(state.user.uid, { purgeAll: true });
              clearPresenceSessionCache();
              activeAuthUid = '';
              resetWorkspaceStateForAccountSwitch();
              state.user = null;
              state.showLanding = true;
              render();
              showToast(
                evt.type === 'deleted'
                  ? 'Account deleted in another tab.'
                  : 'Signed out in another tab.'
              );
            }
          } else if (evt?.type === 'canvas_disconnect' && state.user && (!evt.uid || evt.uid === state.user.uid)) {
            stopCanvasAutoSyncLoop();
            state.canvasConn = null;
            state.canvasSyncError = null;
            render();
            showToast('Canvas disconnected in another tab.');
          }
        } catch {
          // Ignore malformed cross-tab event
        }
      } else if (state.user?.uid && e.key === `duetoday_focus_v1_${state.user.uid}`) {
        reconcileFocusTimer();
        render();
      }
    });
  }

  let initialAuthResolved = false;
  let initialLinkHandled = false;
  const handleInitialUrlIntent = () => {
    if (initialLinkHandled) return;
    initialLinkHandled = true;
    try {
      const hash = String(window.location.hash || '').toLowerCase();
      const params = new URLSearchParams(window.location.search || '');
      if (hash === '#privacy' || params.get('privacy') === '1') {
        openPrivacyModalWithLinks();
      } else if (hash === '#terms' || params.get('terms') === '1') {
        openTermsModalWithLinks();
      } else if (hash === '#accessibility' || params.get('accessibility') === '1') {
        openAccessibilityModalWithLinks();
      }
    } catch {
      // Never crash on malformed URL params or hashes
    }
  };

  // Bounded 6.5s auth-state watchdog: never leave the user stuck on "Preparing your workspace…"
  // if Firebase Auth persistence or IndexedDB stalls. Falls back safely to signed-out Landing/Sign-In
  // with zero previous-user data exposed and zero account/admin access granted.
  startupAuthWatchdogTimer = setTimeout(() => {
    startupAuthWatchdogTimer = null;
    if (runId !== bootstrapRunSeq || initialAuthResolved) return;
    console.warn('Auth state check timed out after 6.5s; falling back safely to Sign-In.');
    failStartupSafely(
      'auth/startup-timeout',
      'Checking your sign-in session took longer than expected. You can sign in below or tap Retry.'
    );
    if (state.modal) {
      renderModal();
    }
    handleInitialUrlIntent();
  }, STARTUP_AUTH_WATCHDOG_TIMEOUT_MS);

  unsubAuthState = onAuthChanged(async (user) => {
    if (runId !== bootstrapRunSeq) return;
    clearStartupAuthWatchdog();
    try {
      const nextUid = user?.uid || '';
      if (!user || nextUid !== activeAuthUid) {
        authSessionGeneration += 1;
        stopPresenceHeartbeat();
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
      state.bootError = null;
      state.authBusy = false;

      if (user) {
        state.showLanding = false;
        state.authError = null;
        try {
          if (document.visibilityState === 'visible') {
            setUserPresenceCloud(user, true, { forceRefresh: true }).catch(() => {});
            startPresenceHeartbeat();
          }
          state.canvasConn = loadSavedCanvasConnection(user.uid);
          state.hiddenDueCourseIds = loadHiddenDueCourseIds(user.uid);
          state.excludedGradeCourseIds = loadExcludedGradeCourseIds(user.uid);
          state.announcementsCollapsed = loadAnnouncementsCollapsed(user.uid);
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
            refreshAdminPresence({ silent: true });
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
      if (state.modal) {
        renderModal();
      }
      handleInitialUrlIntent();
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
        isPrivacyModalOpen() ||
        isTermsModalOpen() ||
        isAccessibilityModalOpen() ||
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

try {
  initLiquidGlassStage();
  initGlobalHoverWheelScrolling();
  initRubberBandScrolling();
  initMainTabSwipeGesture();
} catch (initErr) {
  console.warn('Non-fatal UI enhancer init warning:', initErr?.message || initErr);
}
bootstrap().catch((err) => {
  console.warn('Unexpected bootstrap failure:', err?.message || err);
  failStartupSafely(
    'startup/unexpected',
    'DueToday could not finish starting. Tap Retry to reload your sign-in connection.'
  );
});
