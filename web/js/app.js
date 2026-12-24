import { el, icon } from './dom.js?v=87';
import {
  applyTriggerOriginToElement,
  attachNoteDragLift,
  collapseRowAndRun,
  consumeJustCompleted,
  createCheckmarkSvg,
  createDueTodayLogoSvg,
  createOdometerNode,
  createToastStackController,
  createWordmarkLettersNode,
  installTriggerOriginTracker,
  markCheckCompletedNow,
  runThemeCircularWipe,
  sortBySavedNoteOrder,
  wrapCardWithSwipeActions
} from './motion-effects.js?v=2';

installTriggerOriginTracker();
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
  findCourseForClassSession,
  formatAnnouncementsHeaderMeta,
  formatAssignmentGrade,
  formatCountdownBadge,
  formatCourseGrade,
  formatDueDateWithRelative,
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
  isPresenceRecordOnline,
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
import { renderLandingHub } from './landing.js?v=110';
import {
  playPageSwarmTransition,
  startLandingSwarmIntro,
  suppressSwarmIntroForCurrentLoad
} from './swarm-intro.js?v=9';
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
  renderKeyboardShortcutsModal,
  renderLinkPasswordModal,
  renderNoteModal,
  renderScheduleScanModal
} from './modals.js?v=111';
import { handlePrivacyLinkClick, isPrivacyModalOpen, openPrivacyModal } from './privacy-modal.js?v=5';
import { handleTermsLinkClick, isTermsModalOpen, openTermsModal } from './terms-modal.js?v=3';
import {
  handleAccessibilityLinkClick,
  isAccessibilityModalOpen,
  openAccessibilityModal
} from './accessibility-modal.js?v=5';
import { renderInteractiveDemoShell } from './sample-demo.js?v=22';
import { renderOnboardingWizardModal } from './onboarding.js?v=5';
import {
  extractScheduleLocallyFromScreenshots,
  parseScheduleFromPlainText
} from './schedule-scanner.js?v=3';
import {
  applySubmissionDtoToItem,
  clearCanvasConnection,
  downloadCanvasFileBlob,
  fetchAssignmentDetailAndFiles,
  fetchCanvasSnapshot,
  fetchCourseFiles,
  fetchCoursePageDetail,
  fetchCoursePages,
  fetchSingleAssignmentSubmission,
  loadCachedCanvasData,
  loadSavedCanvasConnection,
  saveCachedCanvasData,
  saveCanvasConnection
} from './canvas.js?v=58';
import { renderCanvasConnectModal } from './canvas-modal.js?v=63';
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
} from './focus-tab.js?v=59';
import {
  getLiquidGlassBottomNav,
  initLiquidGlassStage,
  notifyLiquidGlassLayout,
  wakeLiquidGlassStage
} from './liquid-glass-nav.js?v=122';
import {
  markScrollReveal,
  markStaggerItem,
  observeScrollReveals,
  resetAllScrollRevealScopes
} from './scroll-reveal.js?v=2';
import { initGlobalHoverWheelScrolling } from './wheel-scroll.js?v=4';
import {
  DEFAULT_THEME_PALETTE,
  THEME_PRESETS,
  applyCustomThemePalette,
  loadCustomThemePalette,
  renderThemeStudioCard,
  saveCustomThemePalette
} from './theme-studio.js?v=116';
import { renderNoteDetailScreen } from './note-detail.js?v=5';
import {
  renderAssignmentDetailScreen,
  renderCanvasFilePreviewModal
} from './assignment-detail.js?v=8';
import { parseSafeAssignmentContent } from './assignment-content.js?v=2';
import { renderWorkspaceSearchModal } from './workspace-search.js?v=3';
import {
  formatNoteScheduleSummary,
  isDailyRecurringNote,
  isNoteReminderPast
} from './note-reminder.js?v=2';
import { attachRubberBandOverscroll } from './rubber-band.js?v=2';
import {
  LOCAL_WORKSPACE_UID,
  isLocalWorkspaceSessionActive,
  loadLocalWorkspaceData,
  resetLocalWorkspaceData,
  saveLocalWorkspaceData,
  setLocalWorkspaceSessionActive
} from './local-store.js?v=1';
import { createBrowserReminderScheduler } from './reminder-engine.js?v=1';

const FALLBACK_WEB_APP_VERSION = 'v176';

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

function openAccessibilityModalWithLinks(options = {}) {
  openAccessibilityModal({
    ...options,
    onOpenPrivacy: openPrivacyModal,
    onOpenTerms: openTermsModal,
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
  isLocalWorkspace: false,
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

  // Tab UI filter state
  selectedClassDay: currentIsoDayOfWeek(),
  dueSearch: '',
  dueCourseId: null,
  hiddenDueCourseIds: new Set(),
  excludedGradeCourseIds: new Set(),
  dueFilter: 'todo', // 'todo' | 'all' | 'done'
  dueAttentionFilter: 'all', // 'all' | 'missing' | 'graded_missing' | 'late'
  noteFilter: 'todo', // 'todo' | 'reminders' | 'pinned' | 'done'

  // Admin presence console state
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
  announcementsCollapsed: false,
  showOlderAnnouncements: false,
  dismissedAnnouncementIds: new Set(),
  reminderSavedAtMs: 0,
  reminderTestStatus: '',

  // Private read-only Assistant connector state (plaintext key kept only in memory once on creation)
  assistantConnector: {
    loading: false,
    loadedUid: '',
    busy: false,
    hasKey: false,
    keyPrefix: '',
    createdAtMillis: 0,
    lastUsedAtMillis: 0,
    endpoint: '',
    justCreatedKey: '',
    error: ''
  },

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
  detailItemContent: null,
  detailCoursePanel: null,

  // Active modal descriptor
  modal: null
};

const detailItemFileDownloads = new Map();
const detailItemFileBlobCache = new Map();
const detailCoursePageCache = new Map();
const pendingNoteDeletes = new Map();
let pendingCoursePanelCloseTimer = null;
let pendingCoursePanelEnter = false;
let pendingCoursePanelPostAnimTimer = null;
let lastCoursePanelOpenedAtMs = 0;
let coursePanelContentAnimatedKey = '';
let activePreviewBlobUrl = '';
let lastSyncedTickTimer = null;

function revokeActivePreviewBlobUrl() {
  if (activePreviewBlobUrl) {
    try {
      URL.revokeObjectURL(activePreviewBlobUrl);
    } catch {
      // Ignore revoke errors
    }
    activePreviewBlobUrl = '';
  }
}

let unsubWorkspace = null;
let dueAttentionHost = null;
let dueCourseWrapHost = null;
let dueCourseHost = null;
let dueHiddenBannerHost = null;
let dueResultsHost = null;
let classesDayStripHost = null;
let classesDayHeadingHost = null;
let classesDayListHost = null;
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
let activeRubberBandDetach = null;
let activeOverlayRubberBandDetach = null;
let browserReminderScheduler = null;

function detachActiveRubberBands() {
  if (activeRubberBandDetach) {
    activeRubberBandDetach();
    activeRubberBandDetach = null;
  }
  if (activeOverlayRubberBandDetach) {
    activeOverlayRubberBandDetach();
    activeOverlayRubberBandDetach = null;
  }
}

const STARTUP_INIT_FIREBASE_TIMEOUT_MS = 8500;
const STARTUP_EMAIL_LINK_TIMEOUT_MS = 8000;
const STARTUP_AUTH_WATCHDOG_TIMEOUT_MS = 6500;

try {
  window.__dueTodayBoot?.markStarted?.();
} catch {
  // Ignore watchdog handoff errors in restricted environments
}

// UI motion & scroll preservation state (kept separate from background sync renders)
let pendingNavAnim = null;
let pendingModalCloseTimer = null;
let pendingNoteDetailCloseTimer = null;
let pendingItemDetailCloseTimer = null;
let pendingItemDetailPostAnimTimer = null;
let lastItemDetailOpenedAtMs = 0;
let lastProgressPct = null;
let landingAnimDone = false;
let initialSwarmHandled = false;
let lastRenderedTab = null;

const CANVAS_AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const CANVAS_BOOT_STALE_MS = 2 * 60 * 1000;
const CANVAS_RESUME_STALE_MS = 5 * 60 * 1000;
const CANVAS_STALE_24H_MS = 24 * 60 * 60 * 1000;
const SW_UPDATE_THROTTLE_MS = 20 * 1000;

function announcementsCollapsedStorageKey(uid) {
  return uid ? `duetoday_announcements_collapsed_v1_${uid}` : '';
}

function loadAnnouncementsCollapsed(uid) {
  const key = announcementsCollapsedStorageKey(uid);
  if (!key) return false;
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveAnnouncementsCollapsed(uid, collapsed) {
  const next = Boolean(collapsed);
  state.announcementsCollapsed = next;
  const key = announcementsCollapsedStorageKey(uid);
  if (key) {
    try {
      localStorage.setItem(key, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }
  return next;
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

function showToast(message, options = {}) {
  if (!toastRoot || !message) return;
  if (!toastStackController) {
    toastStackController = createToastStackController(toastRoot, el);
  }
  toastStackController.push(message, options);
}

/**
 * Animates a toggle switch's thumb spring + track pop immediately on the live DOM node
 * before calling commitFn() / render(), so the button never snaps lifelessly on state updates.
 */
function animateSwitchToggle(event, nextChecked, commitFn) {
  const btn = event?.currentTarget || null;
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!btn || reduced) {
    return Promise.resolve().then(() => commitFn());
  }
  if (btn.dataset.switching === '1') return Promise.resolve();

  btn.dataset.switching = '1';
  btn.classList.toggle('on', nextChecked);
  btn.setAttribute('aria-checked', String(nextChecked));

  return new Promise((resolve) => {
    window.setTimeout(async () => {
      btn.dataset.switching = '0';
      try {
        await commitFn();
      } catch (err) {
        if (btn.isConnected) {
          btn.classList.toggle('on', !nextChecked);
          btn.setAttribute('aria-checked', String(!nextChecked));
        }
        throw err;
      } finally {
        resolve();
      }
    }, 290);
  });
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    showToast('Could not copy automatically — please copy from the address bar.');
  }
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

function openModal(modalDescriptor) {
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  const activeEl = document.activeElement;
  if (
    activeEl instanceof HTMLElement &&
    activeEl !== document.body &&
    (!modalRoot || !modalRoot.contains(activeEl))
  ) {
    lastModalTriggerEl = activeEl;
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
  if (pendingCoursePanelCloseTimer) {
    clearTimeout(pendingCoursePanelCloseTimer);
    pendingCoursePanelCloseTimer = null;
  }
  if (pendingCoursePanelPostAnimTimer) {
    clearTimeout(pendingCoursePanelPostAnimTimer);
    pendingCoursePanelPostAnimTimer = null;
  }
  pendingCoursePanelEnter = false;
  lastCoursePanelOpenedAtMs = 0;
  coursePanelContentAnimatedKey = '';
  revokeActivePreviewBlobUrl();
  detailItemFileDownloads.clear();
  detailItemFileBlobCache.clear();
  detailCoursePageCache.clear();
  lastItemDetailOpenedAtMs = 0;
  state.detailItemKey = null;
  state.detailItemFallback = null;
  state.detailItemCourse = null;
  state.detailItemCanRefresh = false;
  state.detailItemRefreshing = false;
  state.detailItemProxyNeedsCommentsUpdate = false;
  state.detailItemContent = null;
  state.detailCoursePanel = null;
}

function getActiveDetailCourseId() {
  const item =
    state.items.find(
      (it) =>
        (it.docId && it.docId === state.detailItemKey) ||
        (it.itemId && it.itemId === state.detailItemKey)
    ) || state.detailItemFallback;
  const cid = String(item?.courseId || '').trim();
  return /^\d+$/.test(cid) ? cid : '';
}

async function openCourseResourcePanel(mode) {
  if (mode !== 'pages' && mode !== 'files') return;
  const courseId = getActiveDetailCourseId();
  if (!courseId) return;

  if (pendingCoursePanelCloseTimer) {
    clearTimeout(pendingCoursePanelCloseTimer);
    pendingCoursePanelCloseTimer = null;
  }
  if (pendingCoursePanelPostAnimTimer) {
    clearTimeout(pendingCoursePanelPostAnimTimer);
    pendingCoursePanelPostAnimTimer = null;
  }

  const prev = state.detailCoursePanel || {
    mode: null,
    closing: false,
    courseId,
    pages: null,
    pagesLoading: false,
    pagesDisabled: false,
    pagesError: '',
    pagesSearch: '',
    activePageSlug: '',
    activePageTitle: '',
    activePage: null,
    activePageLoading: false,
    activePageError: '',
    files: null,
    filesLoading: false,
    filesDisabled: false,
    filesError: '',
    filesSearch: ''
  };

  const wasClosed = !prev.mode || Boolean(prev.closing);
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (wasClosed) {
    pendingCoursePanelEnter = !reducedMotion;
    lastCoursePanelOpenedAtMs = reducedMotion ? 0 : Date.now();
    coursePanelContentAnimatedKey = '';
  }

  const panel = prev.courseId === courseId
    ? { ...prev, mode, closing: false }
    : {
        mode,
        closing: false,
        courseId,
        pages: null,
        pagesLoading: false,
        pagesDisabled: false,
        pagesError: '',
        pagesSearch: '',
        activePageSlug: '',
        activePageTitle: '',
        activePage: null,
        activePageLoading: false,
        activePageError: '',
        files: null,
        filesLoading: false,
        filesDisabled: false,
        filesError: '',
        filesSearch: ''
      };

  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();
  const openedKey = state.detailItemKey;

  const scheduleCoursePanelRender = () => {
    if (state.detailItemKey !== openedKey || !state.detailCoursePanel) return;
    const elapsed = Date.now() - lastCoursePanelOpenedAtMs;
    if (!reducedMotion && lastCoursePanelOpenedAtMs > 0 && elapsed < 390) {
      if (pendingCoursePanelPostAnimTimer) clearTimeout(pendingCoursePanelPostAnimTimer);
      pendingCoursePanelPostAnimTimer = window.setTimeout(() => {
        pendingCoursePanelPostAnimTimer = null;
        if (state.detailItemKey === openedKey && state.detailCoursePanel) {
          render();
        }
      }, 390 - elapsed);
    } else {
      render();
    }
  };

  if (mode === 'pages' && panel.pages === null && !panel.pagesLoading) {
    panel.pagesLoading = true;
    panel.pagesDisabled = false;
    panel.pagesError = '';
    state.detailCoursePanel = panel;
    render();
    const res = await fetchCoursePages({
      schoolHost: conn?.schoolHost || '',
      accessToken: conn?.accessToken || '',
      proxyUrl,
      courseId,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    });
    if (state.detailItemKey !== openedKey || !state.detailCoursePanel) return;
    state.detailCoursePanel = {
      ...state.detailCoursePanel,
      pagesLoading: false,
      pagesDisabled: Boolean(res.disabled),
      pages: res.pages || [],
      pagesError: res.error || ''
    };
    scheduleCoursePanelRender();
    return;
  }

  if (mode === 'files' && panel.files === null && !panel.filesLoading) {
    panel.filesLoading = true;
    panel.filesDisabled = false;
    panel.filesError = '';
    state.detailCoursePanel = panel;
    render();
    const res = await fetchCourseFiles({
      schoolHost: conn?.schoolHost || '',
      accessToken: conn?.accessToken || '',
      proxyUrl,
      courseId,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    });
    if (state.detailItemKey !== openedKey || !state.detailCoursePanel) return;
    state.detailCoursePanel = {
      ...state.detailCoursePanel,
      filesLoading: false,
      filesDisabled: Boolean(res.disabled),
      files: res.files || [],
      filesError: res.error || ''
    };
    scheduleCoursePanelRender();
    return;
  }

  state.detailCoursePanel = panel;
  render();
}

function closeCourseResourcePanel() {
  if (!state.detailCoursePanel?.mode) return;
  if (pendingCoursePanelCloseTimer) {
    clearTimeout(pendingCoursePanelCloseTimer);
    pendingCoursePanelCloseTimer = null;
  }
  if (pendingCoursePanelPostAnimTimer) {
    clearTimeout(pendingCoursePanelPostAnimTimer);
    pendingCoursePanelPostAnimTimer = null;
  }
  pendingCoursePanelEnter = false;
  lastCoursePanelOpenedAtMs = 0;
  coursePanelContentAnimatedKey = '';
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reduced) {
    state.detailCoursePanel = { ...state.detailCoursePanel, mode: null, closing: false };
    render();
    return;
  }
  state.detailCoursePanel = { ...state.detailCoursePanel, closing: true };
  render();
  pendingCoursePanelCloseTimer = window.setTimeout(() => {
    pendingCoursePanelCloseTimer = null;
    if (state.detailCoursePanel) {
      state.detailCoursePanel = { ...state.detailCoursePanel, mode: null, closing: false };
      render();
    }
  }, 170);
}

async function openCoursePageInPanel(pageSummary) {
  const slug = String(pageSummary?.slug || '').trim();
  const courseId = getActiveDetailCourseId();
  if (!slug || !courseId || !state.detailCoursePanel) return;

  const cacheKey = `${courseId}:${slug}`;
  const cached = detailCoursePageCache.get(cacheKey);
  if (cached) {
    state.detailCoursePanel = {
      ...state.detailCoursePanel,
      mode: 'pages',
      activePageSlug: slug,
      activePageTitle: cached.title || pageSummary?.title || slug,
      activePage: cached,
      activePageLoading: false,
      activePageError: cached.error || ''
    };
    render();
    return;
  }

  const openedKey = state.detailItemKey;
  state.detailCoursePanel = {
    ...state.detailCoursePanel,
    mode: 'pages',
    activePageSlug: slug,
    activePageTitle: pageSummary?.title || slug,
    activePage: null,
    activePageLoading: true,
    activePageError: ''
  };
  render();

  const conn = state.canvasConn;
  const res = await fetchCoursePageDetail({
    schoolHost: conn?.schoolHost || '',
    accessToken: conn?.accessToken || '',
    proxyUrl: getCanvasProxyUrl(),
    courseId,
    pageSlug: slug,
    parseContentFn: parseSafeAssignmentContent,
    getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
  });

  if (state.detailItemKey !== openedKey || !state.detailCoursePanel) return;
  if (!res.error) {
    detailCoursePageCache.set(cacheKey, res);
  }
  state.detailCoursePanel = {
    ...state.detailCoursePanel,
    activePageLoading: false,
    activePage: res.error ? null : res,
    activePageError: res.error || ''
  };
  render();
}

function backToCoursePagesList() {
  if (!state.detailCoursePanel) return;
  state.detailCoursePanel = {
    ...state.detailCoursePanel,
    activePageSlug: '',
    activePageTitle: '',
    activePage: null,
    activePageLoading: false,
    activePageError: ''
  };
  render();
}

async function loadAssignmentDetailContentWeb(item) {
  if (!item) return;
  const itemId = String(item.itemId || '');
  const courseId = String(item.courseId || '');
  const assignmentId = itemId.startsWith('asgn_') ? itemId.slice('asgn_'.length) : '';
  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();
  const hasRemoteFetch = Boolean(
    conn?.accessToken &&
    conn?.schoolHost &&
    proxyUrl &&
    /^\d+$/.test(courseId) &&
    /^\d+$/.test(assignmentId)
  );

  const matchesActiveDetail = () => Boolean(
    state.detailItemKey &&
    (state.detailItemKey === item.docId ||
      state.detailItemKey === itemId ||
      state.detailItemFallback?.itemId === itemId)
  );

  const localParsed = parseSafeAssignmentContent({
    descriptionHtml: item.descriptionHtml || '',
    descriptionPlain: item.descriptionPlain || '',
    attachments: [],
    schoolHost: conn?.schoolHost || '',
    defaultCourseId: courseId
  });

  state.detailItemContent = {
    loading: hasRemoteFetch,
    descriptionHtml: item.descriptionHtml || '',
    descriptionPlain: localParsed.plainText || item.descriptionPlain || '',
    links: localParsed.links || [],
    files: localParsed.fileRefs || [],
    proxyNeedsFilesUpdate: false,
    fetchError: ''
  };

  if (!hasRemoteFetch) {
    if (matchesActiveDetail()) render();
    return;
  }

  try {
    const result = await fetchAssignmentDetailAndFiles({
      schoolHost: conn.schoolHost,
      accessToken: conn.accessToken,
      proxyUrl,
      courseId,
      assignmentId,
      parseContentFn: parseSafeAssignmentContent,
      fallbackDescriptionHtml: item.descriptionHtml || '',
      fallbackDescriptionPlain: item.descriptionPlain || '',
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    });

    if (result.descriptionHtml && result.descriptionHtml !== item.descriptionHtml) {
      state.items = state.items.map((existing) =>
        existing.itemId === itemId || (item.docId && existing.docId === item.docId)
          ? {
              ...existing,
              descriptionHtml: result.descriptionHtml,
              descriptionPlain: result.descriptionPlain || existing.descriptionPlain
            }
          : existing
      );
      if (state.detailItemFallback && (state.detailItemFallback.itemId === itemId || state.detailItemFallback.docId === item.docId)) {
        state.detailItemFallback = {
          ...state.detailItemFallback,
          descriptionHtml: result.descriptionHtml,
          descriptionPlain: result.descriptionPlain || state.detailItemFallback.descriptionPlain
        };
      }
    }

    if (matchesActiveDetail()) {
      state.detailItemContent = {
        loading: false,
        descriptionHtml: result.descriptionHtml || item.descriptionHtml || '',
        descriptionPlain: result.descriptionPlain || item.descriptionPlain || '',
        links: result.links || [],
        files: result.files || [],
        proxyNeedsFilesUpdate: Boolean(result.proxyNeedsFilesUpdate),
        fetchError: result.fetchError || ''
      };
      render();
    }
  } catch (err) {
    if (matchesActiveDetail()) {
      state.detailItemContent = {
        ...(state.detailItemContent || {}),
        loading: false,
        fetchError: err?.message || 'Could not load assignment files from Canvas. Open in Canvas instead.'
      };
      render();
    }
  }
}

function triggerBrowserBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'download';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore cleanup error
    }
  }, 60_000);
}

async function handleDownloadCanvasFile(file) {
  const fid = String(file?.fileId || '').trim();
  if (!fid) return;
  const current = detailItemFileDownloads.get(fid);
  if (current?.downloading) return;

  const cached = detailItemFileBlobCache.get(fid);
  if (cached?.blob) {
    triggerBrowserBlobDownload(cached.blob, cached.filename || file.filename || file.displayName);
    return;
  }

  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();
  if (!conn?.accessToken || !conn?.schoolHost || !proxyUrl) {
    detailItemFileDownloads.set(fid, {
      downloading: false,
      percent: null,
      error: 'Connect Canvas on this device to download files, or open in Canvas.'
    });
    render();
    return;
  }

  let lastPaintedPercent = -1;
  detailItemFileDownloads.set(fid, { downloading: true, previewing: false, percent: 0, error: '' });
  render();

  try {
    const result = await downloadCanvasFileBlob({
      schoolHost: conn.schoolHost,
      accessToken: conn.accessToken,
      proxyUrl,
      file,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false),
      onProgress: ({ percent }) => {
        const nextPct = percent == null ? null : percent;
        if (nextPct !== null && Math.abs(nextPct - lastPaintedPercent) < 8 && nextPct < 100) return;
        lastPaintedPercent = nextPct ?? lastPaintedPercent;
        const prev = detailItemFileDownloads.get(fid) || {};
        detailItemFileDownloads.set(fid, { ...prev, downloading: true, percent: nextPct, error: '' });
        const dlBtn = appRoot?.querySelector(`.assignment-file-dl-btn[disabled]`);
        if (dlBtn) {
          if (nextPct != null && nextPct > 0 && nextPct < 100) {
            dlBtn.style.setProperty('--dl-progress', `${nextPct}%`);
            const textNode = Array.from(dlBtn.childNodes).find((n) => n.nodeType === 3);
            if (textNode) textNode.nodeValue = `Downloading ${nextPct}%`;
          }
        }
      }
    });

    detailItemFileBlobCache.set(fid, result);
    detailItemFileDownloads.delete(fid);
    triggerBrowserBlobDownload(result.blob, result.filename);
    render();
  } catch (err) {
    detailItemFileDownloads.set(fid, {
      downloading: false,
      previewing: false,
      percent: null,
      error: err?.message || 'Could not download file from Canvas. Open in Canvas instead.'
    });
    render();
    showToast(err?.message || 'Could not download file from Canvas');
  }
}

async function handlePreviewCanvasFile(file, previewKind) {
  const fid = String(file?.fileId || '').trim();
  if (!fid || !previewKind) return;

  const makeSafePreviewBlobUrl = (rawBlob, kind) => {
    if (kind === 'pdf') {
      return URL.createObjectURL(new Blob([rawBlob], { type: 'application/pdf' }));
    }
    const safeImgType = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(String(rawBlob?.type || '').split(';')[0].trim())
      ? rawBlob.type
      : 'image/png';
    return URL.createObjectURL(new Blob([rawBlob], { type: safeImgType }));
  };

  const cached = detailItemFileBlobCache.get(fid);
  if (cached?.blob) {
    revokeActivePreviewBlobUrl();
    activePreviewBlobUrl = makeSafePreviewBlobUrl(cached.blob, previewKind);
    openModal({
      type: 'canvasFilePreview',
      file,
      previewKind,
      blobUrl: activePreviewBlobUrl
    });
    return;
  }

  const conn = state.canvasConn;
  const proxyUrl = getCanvasProxyUrl();
  if (!conn?.accessToken || !conn?.schoolHost || !proxyUrl) {
    showToast('Connect Canvas on this device to preview files, or open in Canvas.');
    return;
  }

  const prev = detailItemFileDownloads.get(fid) || {};
  detailItemFileDownloads.set(fid, { ...prev, previewing: true, error: '' });
  render();

  try {
    const result = await downloadCanvasFileBlob({
      schoolHost: conn.schoolHost,
      accessToken: conn.accessToken,
      proxyUrl,
      file,
      getFirebaseIdToken: () => getCurrentFirebaseIdToken(false)
    });
    detailItemFileBlobCache.set(fid, result);
    detailItemFileDownloads.delete(fid);
    revokeActivePreviewBlobUrl();
    activePreviewBlobUrl = makeSafePreviewBlobUrl(result.blob, previewKind);
    render();
    openModal({
      type: 'canvasFilePreview',
      file,
      previewKind,
      blobUrl: activePreviewBlobUrl
    });
  } catch (err) {
    detailItemFileDownloads.set(fid, {
      downloading: false,
      previewing: false,
      percent: null,
      error: err?.message || 'Could not preview file from Canvas. Open in Canvas instead.'
    });
    render();
    showToast(err?.message || 'Could not preview file from Canvas');
  }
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
    detailItemFileDownloads.clear();
    detailItemFileBlobCache.clear();
  }
  state.detailItemKey = key;
  state.detailItemFallback = item;
  state.detailItemCourse = course || null;
  state.detailItemCanRefresh = canRefresh;
  state.detailItemRefreshing = canRefresh;
  state.detailItemProxyNeedsCommentsUpdate = false;
  // Prefetch assignment description, links, and Canvas file metadata immediately on open
  loadAssignmentDetailContentWeb(item);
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
    }, 155);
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
  if (!state.modal && !backdrop && (!modalRoot || !modalRoot.childNodes.length)) return;
  if (pendingModalCloseTimer) {
    clearTimeout(pendingModalCloseTimer);
    pendingModalCloseTimer = null;
  }
  detachModalFocusTrap();
  if (backdrop) {
    backdrop.classList.add('closing');
    pendingModalCloseTimer = setTimeout(() => {
      pendingModalCloseTimer = null;
      state.modal = null;
      renderModal();
      restoreModalFocus();
    }, 150);
  } else {
    state.modal = null;
    renderModal();
    restoreModalFocus();
  }
}

function navigateToTab(tabId) {
  if (pendingNoteDetailCloseTimer) {
    clearTimeout(pendingNoteDetailCloseTimer);
    pendingNoteDetailCloseTimer = null;
  }
  if (pendingItemDetailCloseTimer) {
    clearTimeout(pendingItemDetailCloseTimer);
    pendingItemDetailCloseTimer = null;
  }
  const wasNoteDetail = Boolean(state.detailNoteDocId);
  const wasItemDetail = Boolean(state.detailItemKey);
  const prevIdx = TABS.findIndex((t) => t.id === state.activeTab);
  const nextIdx = TABS.findIndex((t) => t.id === tabId);
  state.detailNoteDocId = null;
  clearDetailItemState();
  if (wasNoteDetail || wasItemDetail) {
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
  if (dayIso === prev && classesDayStripHost?.isConnected) return;
  state.selectedClassDay = dayIso;
  if (
    classesDayStripHost?.isConnected &&
    classesDayHeadingHost?.isConnected &&
    classesDayListHost?.isConnected
  ) {
    updateClassesDayOnly(prev);
    return;
  }
  if (dayIso !== prev) {
    pendingNavAnim = dayIso > prev ? 'day-next' : 'day-prev';
  }
  render();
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
    }, 155);
  } else {
    state.detailNoteDocId = null;
    render();
  }
}

function isTypingInTextField(target) {
  if (!target || !(target instanceof Element)) return false;
  const tag = String(target.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('[contenteditable="true"], [role="textbox"]')) return true;
  return false;
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isPrivacyModalOpen() || isTermsModalOpen() || isAccessibilityModalOpen()) {
      return;
    }
    if (state.modal) {
      closeModal();
    } else if (state.detailCoursePanel?.mode) {
      closeCourseResourcePanel();
    } else if (state.detailNoteDocId) {
      closeNoteDetailScreen();
    } else if (state.detailItemKey) {
      closeAssignmentDetailScreen();
    }
    return;
  }

  // Workspace keyboard shortcuts (Chromebook / laptop): disabled when not in workspace or typing in a field
  if (!state.user || state.authLoading || e.defaultPrevented) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (isTypingInTextField(e.target) || isTypingInTextField(document.activeElement)) return;
  if (isPrivacyModalOpen() || isTermsModalOpen() || isAccessibilityModalOpen()) return;

  if (e.key === '?') {
    e.preventDefault();
    if (state.modal?.type === 'keyboardShortcuts') {
      closeModal();
    } else if (!state.modal) {
      openModal({ type: 'keyboardShortcuts' });
    }
    return;
  }

  if (state.modal) return;

  if (e.key === '/') {
    e.preventDefault();
    openModal({ type: 'globalSearch' });
    return;
  }

  if (e.key >= '1' && e.key <= '6') {
    const idx = Number(e.key) - 1;
    const targetTab = TABS[idx];
    if (targetTab) {
      e.preventDefault();
      if (state.detailNoteDocId) state.detailNoteDocId = null;
      if (state.detailItemKey) clearDetailItemState();
      navigateToTab(targetTab.id);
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
    announcementsCollapsedStorageKey(uid),
    dismissedAnnouncementsStorageKey(uid),
    hiddenDueCoursesStorageKey(uid),
    `duetoday_hidden_due_courses_v1_${uid}`,
    `duetoday_excluded_grade_courses_v1_${uid}`,
    `duetoday_focus_v1_${uid}`
  ].filter(Boolean);
  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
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
    await revokeAssistantConnectorKeySilent();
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

function stopBrowserReminderEngine() {
  if (browserReminderScheduler) {
    browserReminderScheduler.stop();
    browserReminderScheduler = null;
  }
}

function startBrowserReminderEngine() {
  stopBrowserReminderEngine();
  browserReminderScheduler = createBrowserReminderScheduler({
    getSnapshot: () => ({
      profile: state.profile,
      classes: state.classes,
      items: state.items,
      notes: state.notes
    }),
    onFallbackToast: (msg) => {
      showToast(msg, { durationMs: 6500 });
    }
  });
  browserReminderScheduler.start();
}

function syncLocalWorkspaceSnapshot() {
  if (!state.isLocalWorkspace) return;
  saveLocalWorkspaceData({
    profile: state.profile,
    courses: state.courses,
    classes: state.classes,
    notes: state.notes,
    items: state.items,
    announcements: state.announcements
  });
}

function enterLocalWorkspace({ resetEmpty = false, resetSample = false } = {}) {
  stopCanvasAutoSyncLoop();
  stopFocusTicker();
  if (unsubWorkspace) {
    unsubWorkspace();
    unsubWorkspace = null;
  }
  const data = resetSample
    ? resetLocalWorkspaceData({ empty: false })
    : resetEmpty
      ? resetLocalWorkspaceData({ empty: true })
      : loadLocalWorkspaceData();

  state.isLocalWorkspace = true;
  state.demoMode = false;
  state.showLanding = false;
  state.booting = false;
  state.bootError = null;
  state.authBusy = false;
  state.authError = null;
  state.syncError = null;
  state.cloudSyncing = false;
  state.activeTab = 'today';
  state.detailNoteDocId = null;
  clearDetailItemState();

  state.profile = data.profile || {
    userId: LOCAL_WORKSPACE_UID,
    displayName: 'Alex Chen',
    email: 'Local Workspace (This Device)',
    showCompletedInToday: true,
    morningSummaryEnabled: true,
    morningSummaryHour: 7,
    morningSummaryMinute: 30,
    assignmentRemindersEnabled: true,
    assignmentReminderLeadHours: 12,
    classRemindersEnabled: true
  };
  state.user = {
    uid: LOCAL_WORKSPACE_UID,
    displayName: state.profile.displayName || 'Alex Chen',
    email: state.profile.email || 'Local Workspace (This Device)'
  };
  state.courses = Array.isArray(data.courses) ? data.courses : [];
  state.classes = Array.isArray(data.classes) ? data.classes : [];
  state.notes = Array.isArray(data.notes) ? data.notes : [];
  state.items = dedupeAcademicItems(Array.isArray(data.items) ? data.items : []);
  state.announcements = Array.isArray(data.announcements) ? data.announcements : [];
  state.workspaceLoaded = true;
  state.canvasConn = loadSavedCanvasConnection(LOCAL_WORKSPACE_UID);
  state.hiddenDueCourseIds = loadHiddenDueCourseIds(LOCAL_WORKSPACE_UID);
  state.excludedGradeCourseIds = loadExcludedGradeCourseIds(LOCAL_WORKSPACE_UID);
  state.announcementsCollapsed = loadAnnouncementsCollapsed(LOCAL_WORKSPACE_UID);
  state.dismissedAnnouncementIds = loadDismissedAnnouncementIds(LOCAL_WORKSPACE_UID);

  setLocalWorkspaceSessionActive(true);
  reconcileFocusTimer();
  startBrowserReminderEngine();
  pendingNavAnim = null;
  render();
}

function resetWorkspaceStateForAccountSwitch() {
  stopCanvasAutoSyncLoop();
  stopFocusTicker();
  stopBrowserReminderEngine();
  state.isLocalWorkspace = false;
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
  state.dueSearch = '';
  state.dueCourseId = null;
  state.hiddenDueCourseIds = new Set();
  state.assistantConnector = {
    loading: false,
    loadedUid: '',
    busy: false,
    hasKey: false,
    keyPrefix: '',
    createdAtMillis: 0,
    lastUsedAtMillis: 0,
    endpoint: '',
    justCreatedKey: '',
    error: ''
  };
  state.excludedGradeCourseIds = new Set();
  state.dueAttentionFilter = 'all';
  state.announcementsCollapsed = false;
  state.adminPresenceUsers = [];
  state.adminPresenceLoading = false;
  state.adminPresenceError = '';
  state.canvasConn = null;
  state.cloudCanvasMeta = null;
  state.cloudCanvasLoaded = false;
  state.canvasSyncing = false;
  state.canvasSyncError = null;
  state.showOlderAnnouncements = false;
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
  if (state.isLocalWorkspace) {
    syncLocalWorkspaceSnapshot();
    setLocalWorkspaceSessionActive(false);
    resetWorkspaceStateForAccountSwitch();
    state.user = null;
    state.showLanding = true;
    showToast('Returned to main website · Local workspace saved on this device');
    render();
    return;
  }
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
    if (leavingUser) {
      await setUserPresenceCloud(leavingUser, false).catch(() => {});
    }
    // Always wipe device-stored Canvas tokens & cached coursework on sign-out (protects shared school computers).
    clearCanvasConnection(leavingUser?.uid, { purgeAll: true });
    clearPresenceSessionCache();
    broadcastCrossTabAccountEvent('signout', leavingUser?.uid || '');
    resetWorkspaceStateForAccountSwitch();
    resetAllScrollRevealScopes();
    await signOutAccount();
    await purgeStaleFirestoreIndexedDb().catch(() => {});
    state.user = null;
    state.showLanding = true;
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
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatExactDateTime(ms);
}

function startLastSyncedLabelTicker() {
  if (lastSyncedTickTimer || typeof window === 'undefined') return;
  lastSyncedTickTimer = window.setInterval(() => {
    if (!state.user || state.authLoading) return;
    if (state.activeTab !== 'today' && state.activeTab !== 'due') return;
    const canvasState = getCanvasConnectionState();
    if (!canvasState.lastSyncMillis) return;
    const pills = appRoot?.querySelectorAll('[data-sync-updated-label]');
    if (!pills || !pills.length) return;
    const label = state.canvasSyncing
      ? `Updating… · updated ${formatLastSynced(canvasState.lastSyncMillis)}`
      : canvasState.isStale
        ? `Updated ${canvasState.exactLastSynced}`
        : `Updated ${formatLastSynced(canvasState.lastSyncMillis)}`;
    pills.forEach((node) => {
      node.textContent = label;
    });
  }, 60_000);
}
startLastSyncedLabelTicker();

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
      // Only accept a profile record that explicitly belongs to this signed-in user (prevents stale/cross-profile name leakage)
      if (profile && profile.userId && String(profile.userId) !== String(user.uid)) {
        return;
      }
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

  state.canvasSyncing = true;
  state.canvasSyncError = null;
  render();

  let syncedSnapshot = null;
  let updatedConn = null;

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
    if (authSessionGeneration === sessionGen && !state.signOutBusy && state.user?.uid === uid) {
      const msg = err?.message || 'Canvas sync failed. Check your connection and try again.';
      state.canvasSyncError = msg;
      if (!silent) showToast(msg);
    }
  } finally {
    state.canvasSyncing = false;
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
  executeToggleItem(item);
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

  const applyLocalStatus = (patch) => {
    const idSet = new Set(targetDocIds);
    state.items = state.items.map((it) => (idSet.has(it.docId) ? { ...it, ...patch } : it));
    if (state.detailItemFallback && idSet.has(state.detailItemFallback.docId)) {
      state.detailItemFallback = { ...state.detailItemFallback, ...patch };
    }
    if (state.isLocalWorkspace) {
      syncLocalWorkspaceSnapshot();
    } else {
      saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
    }
    render();
  };

  try {
    if (!markAsDue) markCheckCompletedNow(item.docId);
    applyLocalStatus(nextState);
    if (!state.isLocalWorkspace && cloudDocIds.length) {
      await updateAcademicItemStatus(uid, cloudDocIds, nextState);
    }
    let undoRan = false;
    showToast(markAsDue ? 'Marked as due' : 'Marked as done', {
      durationMs: 5500,
      actionLabel: 'Undo',
      onAction: async () => {
        if (undoRan || inFlightItemToggles.has(item.docId) || state.user?.uid !== uid) return;
        undoRan = true;
        inFlightItemToggles.add(item.docId);
        try {
          applyLocalStatus(prevState);
          if (!state.isLocalWorkspace && cloudDocIds.length) {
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
    applyLocalStatus(prevState);
    showToast(err?.message || 'Could not update assignment');
  } finally {
    inFlightItemToggles.delete(item.docId);
  }
}

function requestToggleNote(note) {
  if (!state.user?.uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  executeToggleNote(note);
}

async function executeToggleNote(note) {
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  inFlightNoteMutations.add(note.docId);
  const prevDone = Boolean(note.completed);
  const setNoteCompletedLocal = (val) => {
    state.notes = state.notes.map((n) =>
      n.docId === note.docId ? { ...n, completed: Boolean(val), updatedAtMillis: Date.now() } : n
    );
    syncLocalWorkspaceSnapshot();
    render();
  };
  try {
    if (!prevDone) markCheckCompletedNow(note.docId);
    if (state.isLocalWorkspace) {
      setNoteCompletedLocal(!prevDone);
    } else {
      await toggleNoteFieldCloud(uid, note, 'completed', !prevDone);
    }
    let undoRan = false;
    showToast(prevDone ? 'Marked as due' : 'Marked as done', {
      durationMs: 5500,
      actionLabel: 'Undo',
      onAction: async () => {
        if (undoRan || inFlightNoteMutations.has(note.docId) || state.user?.uid !== uid) return;
        undoRan = true;
        inFlightNoteMutations.add(note.docId);
        try {
          if (state.isLocalWorkspace) {
            setNoteCompletedLocal(prevDone);
          } else {
            await toggleNoteFieldCloud(uid, note, 'completed', prevDone);
          }
          showToast('Undone');
        } catch (err) {
          undoRan = false;
          showToast(err?.message || 'Could not undo');
        } finally {
          inFlightNoteMutations.delete(note.docId);
        }
      }
    });
  } catch (err) {
    showToast(err?.message || 'Could not update note');
  } finally {
    inFlightNoteMutations.delete(note.docId);
  }
}

async function handleToggleNotePin(note, { showFeedback = false } = {}) {
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  inFlightNoteMutations.add(note.docId);
  const nextPinned = !note.pinned;
  try {
    if (state.isLocalWorkspace) {
      state.notes = state.notes.map((n) =>
        n.docId === note.docId ? { ...n, pinned: nextPinned, updatedAtMillis: Date.now() } : n
      );
      syncLocalWorkspaceSnapshot();
      render();
    } else {
      await toggleNoteFieldCloud(uid, note, 'pinned', nextPinned);
    }
    if (showFeedback) showToast(nextPinned ? 'Pinned note' : 'Unpinned note');
  } catch (err) {
    showToast(err?.message || 'Could not update pin');
  } finally {
    inFlightNoteMutations.delete(note.docId);
  }
}

async function requestDeleteNote(note) {
  const uid = state.user?.uid;
  if (!uid || !note?.docId) return;
  if (inFlightNoteMutations.has(note.docId)) return;
  inFlightNoteMutations.add(note.docId);

  const noteSnapshot = { ...note };
  const prevIndex = state.notes.findIndex((n) => n.docId === note.docId);
  const isLocal = Boolean(state.isLocalWorkspace);

  const restoreNote = () => {
    if (state.user?.uid !== uid) return;
    if (state.notes.some((n) => n.docId === noteSnapshot.docId)) return;
    const nextNotes = [...state.notes];
    const insertAt = prevIndex >= 0 && prevIndex <= nextNotes.length ? prevIndex : 0;
    nextNotes.splice(insertAt, 0, noteSnapshot);
    state.notes = nextNotes;
    if (isLocal) {
      syncLocalWorkspaceSnapshot();
    }
    render();
  };

  try {
    const escapedId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(note.docId)
      : String(note.docId).replace(/"/g, '\\"');
    await collapseRowAndRun(`[data-row-id="${escapedId}"]`, () => {
      state.notes = state.notes.filter((n) => n.docId !== note.docId);
      if (isLocal) {
        syncLocalWorkspaceSnapshot();
      }
    });
    if (state.detailNoteDocId === note.docId) {
      state.detailNoteDocId = null;
    }
    render();

    let undone = false;
    let committedToCloud = isLocal;
    const commitCloudDelete = async () => {
      if (undone || committedToCloud) return;
      committedToCloud = true;
      pendingNoteDeletes.delete(noteSnapshot.docId);
      try {
        await deletePersonalNoteCloud(uid, noteSnapshot.docId);
      } catch (err) {
        restoreNote();
        showToast(err?.message || 'Could not delete note');
      }
    };

    if (!isLocal) {
      const existingPending = pendingNoteDeletes.get(noteSnapshot.docId);
      if (existingPending?.timer) clearTimeout(existingPending.timer);
      const timer = window.setTimeout(commitCloudDelete, 6000);
      pendingNoteDeletes.set(noteSnapshot.docId, { timer, flush: commitCloudDelete });
    }

    showToast('Note deleted', {
      durationMs: 5800,
      actionLabel: 'Undo',
      onAction: async () => {
        if (undone || state.user?.uid !== uid) return;
        undone = true;
        const pending = pendingNoteDeletes.get(noteSnapshot.docId);
        if (pending?.timer) {
          clearTimeout(pending.timer);
          pendingNoteDeletes.delete(noteSnapshot.docId);
        }
        restoreNote();
        if (!isLocal && committedToCloud) {
          try {
            await savePersonalNoteCloud(uid, {
              editingDocId: null,
              title: noteSnapshot.title,
              body: noteSnapshot.body,
              remindAtMillis: noteSnapshot.remindAtMillis ?? null,
              reminderRecurrence: noteSnapshot.reminderRecurrence ?? null,
              reminderStartMillis: noteSnapshot.reminderStartMillis ?? null,
              reminderEndMillis: noteSnapshot.reminderEndMillis ?? null,
              reminderMinuteOfDay: noteSnapshot.reminderMinuteOfDay ?? null,
              pinned: Boolean(noteSnapshot.pinned),
              completed: Boolean(noteSnapshot.completed),
              colorIndex: noteSnapshot.colorIndex ?? 0
            });
          } catch (err) {
            showToast(err?.message || 'Could not restore note to cloud');
            return;
          }
        }
        showToast('Note restored');
      }
    });
  } catch (err) {
    restoreNote();
    showToast(err?.message || 'Could not delete note');
  } finally {
    inFlightNoteMutations.delete(note.docId);
  }
}

function makeMsgId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
  state.adminPresenceLoading = true;
  state.adminPresenceError = '';
  if (state.modal?.type === 'adminPresence') renderModal();
  try {
    state.adminPresenceUsers = await fetchAllUserPresenceAdmin();
    state.adminNeedsEmailVerification = false;
    state.adminVerificationEmailSent = false;
  } catch (err) {
    if (err?.code === 'ADMIN_EMAIL_UNVERIFIED') {
      state.adminNeedsEmailVerification = true;
    }
    state.adminPresenceError = err?.message || 'Could not load active users.';
    if (!silent) showToast(state.adminPresenceError);
  } finally {
    state.adminPresenceLoading = false;
    render();
    if (state.modal?.type === 'adminPresence') renderModal();
  }
}

async function refreshAdminPanel({ silent = false } = {}) {
  if (!isAdminUser(state.user)) return;
  await refreshAdminPresence({ silent });
}

function openAdminPresenceModal() {
  if (!isAdminUser(state.user)) return;
  openModal({ type: 'adminPresence' });
  refreshAdminPanel({ silent: false });
}

function getExternalMainWebsiteUrl() {
  try {
    const host = String(window.location.hostname || '').toLowerCase();
    if (host === 'duetodays.com' || host === 'www.duetodays.com') {
      return 'https://duetodays.com/?view=website';
    }
    return `${window.location.origin}/?view=website`;
  } catch {
    return 'https://duetodays.com/?view=website';
  }
}

function getExternalBrowserLaunchUrl() {
  const httpsUrl = getExternalMainWebsiteUrl();
  if (!platform.isStandalone) return httpsUrl;
  try {
    const parsed = new URL(httpsUrl);
    const scheme = parsed.protocol.replace(/:$/, '') || 'https';
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (platform.isAndroid) {
      return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(httpsUrl)};end;`;
    }
    if (platform.isIOS) {
      return `x-safari-${scheme}://${hostAndPath}`;
    }
  } catch {
    // Fallback to plain HTTPS URL
  }
  return httpsUrl;
}

function openExternalMainWebsite() {
  const launchUrl = getExternalBrowserLaunchUrl();
  if (platform.isStandalone && (platform.isIOS || platform.isAndroid)) {
    window.location.href = launchUrl;
    return;
  }
  const link = document.createElement('a');
  link.href = launchUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function handleReturnToMainWebsite() {
  if (platform.isStandalone) {
    openExternalMainWebsite();
    return;
  }
  initialSwarmHandled = true;
  suppressSwarmIntroForCurrentLoad();
  playPageSwarmTransition(
    appRoot,
    () => {
      if (pendingNoteDetailCloseTimer) {
        clearTimeout(pendingNoteDetailCloseTimer);
        pendingNoteDetailCloseTimer = null;
      }
      if (pendingItemDetailCloseTimer) {
        clearTimeout(pendingItemDetailCloseTimer);
        pendingItemDetailCloseTimer = null;
      }
      if (state.isLocalWorkspace) {
        syncLocalWorkspaceSnapshot();
        setLocalWorkspaceSessionActive(false);
      }
      landingAnimDone = false;
      state.detailNoteDocId = null;
      clearDetailItemState();
      state.showLanding = true;
      render();
    },
    { mode: 'short', durationMs: 1400 }
  );
}

async function setAnnouncementReadState(announcement, nextRead) {
  if (!state.user || !announcement) return;
  const uid = state.user.uid;
  const key = announcement.announcementId || announcement.docId;
  state.announcements = state.announcements.map((a) =>
    (a.announcementId || a.docId) === key ? { ...a, read: Boolean(nextRead) } : a
  );
  if (state.isLocalWorkspace) {
    syncLocalWorkspaceSnapshot();
  } else {
    saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
  }
  render();
  if (!state.isLocalWorkspace && announcement.docId && !String(announcement.docId).startsWith('local_')) {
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
  if (state.isLocalWorkspace) {
    syncLocalWorkspaceSnapshot();
  } else {
    saveCachedCanvasData(uid, { courses: state.courses, items: state.items, announcements: state.announcements });
  }
  render();
  if (!state.isLocalWorkspace && unreadDocIds.length) {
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

function render() {
  if (!appRoot) return;
  const prevMain = appRoot.querySelector('.workspace-main');
  const prevMainScrollTop = prevMain ? prevMain.scrollTop : 0;
  const prevRail = appRoot.querySelector('.desktop-rail');
  const prevRailScrollTop = prevRail ? prevRail.scrollTop : 0;
  const prevDetailScroll = appRoot.querySelector('.assignment-detail-overlay:not(.closing) .note-detail-scroll');
  const prevDetailScrollTop = prevDetailScroll ? prevDetailScroll.scrollTop : 0;
  const prevCoursePanelScroll = appRoot.querySelector('.course-panel-scroll');
  const prevCoursePanelScrollTop = prevCoursePanelScroll ? prevCoursePanelScroll.scrollTop : 0;
  const prevCoursePanelKey = prevCoursePanelScroll ? prevCoursePanelScroll.dataset?.coursePanelKey || '' : '';
  const navAnim = pendingNavAnim;
  pendingNavAnim = null;
  const coursePanelEnter = pendingCoursePanelEnter;
  pendingCoursePanelEnter = false;
  const nextCoursePanelContentKey =
    state.detailCoursePanel?.mode && !state.detailCoursePanel?.closing
      ? `${state.detailCoursePanel.mode}:${state.detailCoursePanel.activePageSlug || ''}:${state.detailCoursePanel.pages ? 1 : 0}:${state.detailCoursePanel.files ? 1 : 0}:${state.detailCoursePanel.activePage ? 1 : 0}`
      : '';
  const animateCoursePanelContent = Boolean(
    nextCoursePanelContentKey && nextCoursePanelContentKey !== coursePanelContentAnimatedKey
  );
  if (nextCoursePanelContentKey) {
    coursePanelContentAnimatedKey = nextCoursePanelContentKey;
  }
  const coursePanelRenderOpts = { coursePanelEnter, animateCoursePanelContent };

  const activeEl = document.activeElement;
  const restoreCoursePanelSearchId =
    activeEl &&
    (activeEl.id === 'course-files-search-input' || activeEl.id === 'course-pages-search-input')
      ? activeEl.id
      : '';
  const panelSelStart = restoreCoursePanelSearchId ? activeEl.selectionStart : null;
  const panelSelEnd = restoreCoursePanelSearchId ? activeEl.selectionEnd : null;
  const restoreDueSearch =
    !restoreCoursePanelSearchId &&
    activeEl &&
    activeEl.tagName === 'INPUT' &&
    activeEl.type === 'search' &&
    state.activeTab === 'due';
  const selStart = restoreDueSearch ? activeEl.selectionStart : null;
  const selEnd = restoreDueSearch ? activeEl.selectionEnd : null;

  dueAttentionHost = null;
  dueCourseWrapHost = null;
  dueCourseHost = null;
  dueHiddenBannerHost = null;
  dueResultsHost = null;
  classesDayStripHost = null;
  classesDayHeadingHost = null;
  classesDayListHost = null;
  if (state.booting) {
    const existingBoot = appRoot.firstElementChild;
    if (existingBoot && existingBoot.classList?.contains('boot-screen')) {
      const labelEl = existingBoot.querySelector('.boot-label');
      if (labelEl) labelEl.textContent = 'Loading DueToday…';
      return;
    }
    detachActiveRubberBands();
    appRoot.replaceChildren(createBootScreenNode('Loading DueToday…', { mode: hasCompletedInitialBoot ? 'loading' : 'boot' }));
    return;
  }

  hasCompletedInitialBoot = true;
  try {
    window.__dueTodayBoot?.markSettled?.();
  } catch {
    // Ignore watchdog handoff errors
  }
  if (state.demoMode) {
    detachActiveRubberBands();
    appRoot.replaceChildren();
    appRoot.appendChild(
      renderInteractiveDemoShell({
        theme: state.theme,
        onToggleTheme: (e) => toggleTheme(e, { rerender: false }),
        onExitDemo: () => {
          if (platform.isStandalone) {
            openExternalMainWebsite();
            return;
          }
          initialSwarmHandled = true;
          suppressSwarmIntroForCurrentLoad();
          playPageSwarmTransition(
            appRoot,
            () => {
              landingAnimDone = false;
              state.demoMode = false;
              render();
            },
            { mode: 'short', durationMs: 1400 }
          );
        },
        onCreateAccount: () => {
          state.demoMode = false;
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'chooser', intent: 'getstarted' });
          render();
        }
      })
    );
    if (!initialSwarmHandled) {
      initialSwarmHandled = true;
      startLandingSwarmIntro(appRoot);
    }
    notifyLiquidGlassLayout(state.theme);
    return;
  }

  if (state.showLanding || !state.user) {
    detachActiveRubberBands();
    appRoot.replaceChildren();
    const animateEnter = !landingAnimDone;
    landingAnimDone = true;
    appRoot.appendChild(
      renderLandingHub({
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
          initialSwarmHandled = true;
          suppressSwarmIntroForCurrentLoad();
          playPageSwarmTransition(
            appRoot,
            () => {
              enterLocalWorkspace();
            },
            { mode: 'short', durationMs: 1400 }
          );
        },
        onCancelSignIn: cancelSignIn,
        onRetrySignIn: handleSignIn,
        onSignInEmail: () => {
          state.authError = null;
          openModal({ type: 'emailAuth', initialMode: 'signin', intent: 'signin' });
        },
        onOpenWorkspace: () => {
          initialSwarmHandled = true;
          suppressSwarmIntroForCurrentLoad();
          playPageSwarmTransition(
            appRoot,
            () => {
              pendingNavAnim = null;
              state.showLanding = false;
              render();
            },
            { mode: 'short', durationMs: 1400 }
          );
        },
        onOpenIosGuide: () => openModal({ type: 'ios' }),
        onOpenFeedback: ({ category = 'bug' } = {}) => openModal({ type: 'feedback', initialCategory: category }),
        onOpenPrivacy: openPrivacyModal,
        onOpenTerms: openTermsModal,
        onOpenAccessibility: openAccessibilityModalWithLinks
      })
    );
    if (!initialSwarmHandled) {
      initialSwarmHandled = true;
      startLandingSwarmIntro(appRoot);
    }
    observeScrollReveals(appRoot, {
      scope: 'landing',
      controllerId: 'landing-main',
      scrollRoot: null,
      onReveal: wakeLiquidGlassStage
    });
    notifyLiquidGlassLayout(state.theme);
    return;
  }

  const switchedTab =
    navAnim === 'tab-next' ||
    navAnim === 'tab-prev' ||
    navAnim === 'tab-fade' ||
    (lastRenderedTab !== null && lastRenderedTab !== state.activeTab);
  lastRenderedTab = state.activeTab;

  detachActiveRubberBands();

  const existingShell =
    appRoot.firstElementChild &&
    appRoot.firstElementChild.matches('.workspace-shell:not(.demo-workspace-shell)')
      ? appRoot.firstElementChild
      : null;
  if (!existingShell) {
    appRoot.replaceChildren();
    appRoot.appendChild(renderWorkspaceShell(navAnim, null, coursePanelRenderOpts));
  } else {
    renderWorkspaceShell(navAnim, existingShell, coursePanelRenderOpts);
  }

  const newMain = appRoot.querySelector('.workspace-main');
  if (newMain) {
    newMain.scrollTop = switchedTab ? 0 : prevMainScrollTop;
    const stackTarget = newMain.querySelector('.workspace-stack');
    const ptrPill = newMain.querySelector('.pull-to-refresh-pill');
    if (stackTarget) {
      activeRubberBandDetach = attachRubberBandOverscroll(newMain, stackTarget, {
        pullToRefreshThresholdPx: 72,
        onPullProgress: ({ offset, progress, ready }) => {
          if (!ptrPill) return;
          if (offset > 6 && !state.canvasSyncing) {
            ptrPill.classList.add('is-visible');
            ptrPill.classList.toggle('is-ready', Boolean(ready));
            ptrPill.style.setProperty('--ptr-progress', String(progress));
            ptrPill.style.transform = `translate3d(-50%, ${Math.round(Math.min(offset, 78) * 0.65)}px, 0)`;
            const labelEl = ptrPill.querySelector('.ptr-label');
            if (labelEl) {
              labelEl.textContent = isCanvasConnected()
                ? (ready ? 'Release to sync Canvas' : 'Pull to refresh Canvas')
                : (ready ? 'Release to connect Canvas' : 'Pull to connect Canvas');
            }
          } else {
            ptrPill.classList.remove('is-visible', 'is-ready');
            ptrPill.style.transform = '';
          }
        },
        onPullRefresh: () => {
          if (state.canvasSyncing) return;
          if (isCanvasConnected()) {
            runCanvasSync({ silent: false });
          } else {
            openModal({ type: 'canvasConnect' });
          }
        }
      });
    }
    observeScrollReveals(newMain, {
      scope: state.activeTab,
      controllerId: 'workspace-main',
      scrollRoot: newMain,
      onReveal: wakeLiquidGlassStage
    });
  }
  const detailOverlay = appRoot.querySelector('.note-detail-overlay:not(.closing)');
  if (detailOverlay) {
    const detailScroll = detailOverlay.querySelector('.note-detail-scroll') || detailOverlay;
    if (detailOverlay.classList.contains('assignment-detail-overlay') && prevDetailScrollTop > 0 && navAnim !== 'item-detail-in') {
      detailScroll.scrollTop = prevDetailScrollTop;
    }
    const detailContent = detailOverlay.querySelector('.note-detail-content') || detailOverlay.firstElementChild;
    if (detailScroll && detailContent) {
      activeOverlayRubberBandDetach = attachRubberBandOverscroll(detailScroll, detailContent);
    }
    const newCoursePanelScroll = detailOverlay.querySelector('.course-panel-scroll');
    if (newCoursePanelScroll) {
      const nextKey = newCoursePanelScroll.dataset?.coursePanelKey || '';
      newCoursePanelScroll.scrollTop = nextKey && nextKey === prevCoursePanelKey ? prevCoursePanelScrollTop : 0;
    }
  }
  const newRail = appRoot.querySelector('.desktop-rail');
  if (newRail) {
    newRail.scrollTop = prevRailScrollTop;
  }

  if (restoreCoursePanelSearchId) {
    const panelInput = appRoot.querySelector(`#${restoreCoursePanelSearchId}`);
    if (panelInput && !panelInput.disabled) {
      panelInput.focus({ preventScroll: true });
      if (panelSelStart != null && panelSelEnd != null) {
        try {
          panelInput.setSelectionRange(panelSelStart, panelSelEnd);
        } catch {
          // Ignore unsupported selection APIs
        }
      }
    }
  }

  const restoreTarget = restoreDueSearch
    ? appRoot.querySelector('input[type="search"]')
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
  }
  if (!initialSwarmHandled) {
    initialSwarmHandled = true;
    startLandingSwarmIntro(appRoot);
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
let persistentDesktopRailBrandBtn = null;

function createInlineBrandIconSvg(prefix = 'dtRail') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 512 512');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '36');
  svg.setAttribute('class', 'brand-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';
  svg.innerHTML = `<defs>
    <linearGradient id="${prefix}GlassCore" x1="15%" y1="10%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#4A4A58" stop-opacity="0.92"/>
      <stop offset="42%" stop-color="#14141C" stop-opacity="0.96"/>
      <stop offset="82%" stop-color="#282834" stop-opacity="0.94"/>
      <stop offset="100%" stop-color="#EAEAF4" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="${prefix}CrystalRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
      <stop offset="40%" stop-color="#B8B8C8" stop-opacity="0.72"/>
      <stop offset="72%" stop-color="#FFFFFF" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="1"/>
    </linearGradient>
    <linearGradient id="${prefix}TopSpec" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
      <stop offset="65%" stop-color="#FFFFFF" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${prefix}CausticGlow" cx="43%" cy="76%" r="36%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="${prefix}OpticBloom" x="-24%" y="-24%" width="148%" height="148%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#FFFFFF" flood-opacity="0.34"/>
    </filter>
  </defs>
  <ellipse cx="220" cy="396" rx="112" ry="38" fill="url(#${prefix}CausticGlow)"/>
  <path d="M114 274 L214 374 L402 152" fill="none" stroke="#08080C" stroke-opacity="0.55" stroke-width="112" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M114 274 L214 374 L402 152" fill="none" stroke="url(#${prefix}CrystalRim)" stroke-width="102" stroke-linecap="round" stroke-linejoin="round" filter="url(#${prefix}OpticBloom)"/>
  <path d="M114 274 L214 374 L402 152" fill="none" stroke="url(#${prefix}GlassCore)" stroke-width="80" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M106 258 L214 358 L392 142" fill="none" stroke="url(#${prefix}TopSpec)" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M138 308 L214 384 L388 182" fill="none" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg;
}

function getDesktopRailBrandButton() {
  if (!persistentDesktopRailBrandBtn) {
    persistentDesktopRailBrandBtn = el(
      'button',
      {
        type: 'button',
        className: 'brand-lockup brand-link brand-btn',
        'aria-label': 'DueToday — Back to landing page',
        title: 'Back to landing page',
        style: { padding: '2px 6px' },
        onClick: handleReturnToMainWebsite
      },
      createInlineBrandIconSvg('dtRail'),
      el(
        'div',
        { className: 'brand-text' },
        el('span', { className: 'brand-name' }, 'DueToday'),
        el('span', { className: 'brand-tagline' }, 'Academic Planner')
      )
    );
  }
  return persistentDesktopRailBrandBtn;
}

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

function renderWorkspaceShell(navAnim, existingShell = null, coursePanelRenderOpts = {}) {
  const railName = state.profile?.displayName || state.user?.displayName || 'DueToday Student';
  const railEmail = state.profile?.email || state.user?.email || '';
  const railInitial = (railName.trim()[0] || 'D').toUpperCase();

  const desktopRail = el(
    'aside',
    { className: 'desktop-rail', 'aria-label': 'Primary navigation' },
    el(
      'div',
      {},
      getDesktopRailBrandButton(),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm rail-search-trigger',
          'aria-label': 'Search everything (shortcut /)',
          title: 'Search everything (/)',
          onClick: () => openModal({ type: 'globalSearch' })
        },
        el('span', { className: 'row-gap', style: { gap: '8px', minWidth: '0' } }, icon('search', 16), el('span', {}, 'Search')),
        el('kbd', { className: 'shortcut-kbd mono' }, '/')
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
          title: 'Keyboard shortcuts (?)',
          onClick: () => openModal({ type: 'keyboardShortcuts' })
        },
        icon('keyboard', 18),
        'Shortcuts',
        el('kbd', { className: 'shortcut-kbd mono', style: { marginLeft: 'auto' } }, '?')
      ),
      el(
        'button',
        { type: 'button', className: 'rail-btn', onClick: toggleTheme },
        icon(state.theme === 'dark' ? 'sun' : 'moon', 18),
        state.theme === 'dark' ? 'Light Mode' : 'Dark Mode'
      )
    )
  );
  desktopRail.addEventListener('wheel', handleDesktopRailWheel, { passive: false });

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
  const pullToRefreshPill = el(
    'div',
    { className: 'pull-to-refresh-pill', 'aria-hidden': 'true' },
    icon('refresh', 15),
    el('span', { className: 'ptr-label' }, 'Pull to refresh Canvas')
  );
  const main = el('main', { id: 'main-content', tabIndex: '-1', className: 'workspace-main' }, pullToRefreshPill, mainStack);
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
  if (state.detailItemKey && !state.detailNoteDocId) {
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
        schoolHost: state.canvasConn?.schoolHost || '',
        hasLocalCanvasToken: Boolean(state.canvasConn?.accessToken),
        isRefreshingSubmission: Boolean(state.detailItemRefreshing),
        canRefreshSubmission: Boolean(state.detailItemCanRefresh),
        proxyNeedsCommentsUpdate: Boolean(state.detailItemProxyNeedsCommentsUpdate),
        detailContent: state.detailItemContent,
        fileDownloadStates: detailItemFileDownloads,
        coursePanel: state.detailCoursePanel
          ? {
              ...state.detailCoursePanel,
              entering: Boolean(coursePanelRenderOpts?.coursePanelEnter),
              animateContent: Boolean(coursePanelRenderOpts?.animateCoursePanelContent)
            }
          : null,
        onOpenCoursePanel: openCourseResourcePanel,
        onCloseCoursePanel: closeCourseResourcePanel,
        onOpenCoursePage: openCoursePageInPanel,
        onBackToCoursePagesList: backToCoursePagesList,
        onRefreshSubmission: (targetItem) => {
          loadAssignmentDetailContentWeb(targetItem);
          refreshAssignmentSubmissionWeb(targetItem, { silent: false });
        },
        onDownloadFile: handleDownloadCanvasFile,
        onPreviewFile: handlePreviewCanvasFile,
        onBack: closeAssignmentDetailScreen,
        onToggleComplete: requestToggleItem,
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

  const skipLink = el('a', { href: '#main-content', className: 'skip-link' }, 'Skip to main content');
  if (existingShell) {
    Array.from(existingShell.childNodes).forEach((node) => {
      if (node !== mobileNav) node.remove();
    });
    if (mobileNav && mobileNav.parentElement === existingShell) {
      existingShell.insertBefore(skipLink, mobileNav);
      existingShell.insertBefore(desktopRail, mobileNav);
      existingShell.insertBefore(main, mobileNav);
      if (fab) existingShell.insertBefore(fab, mobileNav);
      if (assignmentDetailOverlay) existingShell.appendChild(assignmentDetailOverlay);
      if (noteDetailOverlay) existingShell.appendChild(noteDetailOverlay);
    } else {
      appendNodes(existingShell, skipLink, desktopRail, main, fab, mobileNav, assignmentDetailOverlay, noteDetailOverlay);
    }
    return existingShell;
  }
  return el(
    'div',
    { className: 'workspace-shell' },
    skipLink,
    desktopRail,
    main,
    fab,
    mobileNav,
    assignmentDetailOverlay,
    noteDetailOverlay
  );
}

function renderMobileFab() {
  return null;
}

/* ---------- SHARED EMPTY STATES & SKELETON LOADERS ---------- */

function renderEmptyState({
  iconName = 'today',
  title = '',
  message = '',
  actionLabel = '',
  actionIcon = '',
  actionClass = 'btn btn-tonal btn-sm',
  onAction = null,
  extraClass = ''
}) {
  return el(
    'div',
    { className: `empty-state${extraClass ? ` ${extraClass}` : ''}` },
    iconName ? el('span', { className: 'empty-state-icon', 'aria-hidden': 'true' }, icon(iconName, 22)) : null,
    title ? el('strong', { className: 'heading-sm' }, title) : null,
    message ? el('span', { className: 'muted', style: { fontSize: '13.5px', maxWidth: '340px' } }, message) : null,
    actionLabel && typeof onAction === 'function'
      ? el(
          'button',
          {
            type: 'button',
            className: actionClass,
            style: { marginTop: '6px' },
            onClick: onAction
          },
          actionIcon ? icon(actionIcon, 16) : null,
          actionLabel
        )
      : null
  );
}

function renderSkeletonCards(count = 3, { compact = false } = {}) {
  return el(
    'div',
    { className: 'stack-sm skeleton-list', 'aria-busy': 'true', 'aria-label': 'Syncing from Canvas' },
    ...Array.from({ length: count }, () =>
      el(
        'div',
        { className: `skeleton-card${compact ? ' is-compact' : ''}` },
        el('div', { className: 'skeleton-dot' }),
        el(
          'div',
          { className: 'stack-sm', style: { flex: '1', gap: '8px', minWidth: '0' } },
          el('div', { className: 'skeleton-line', style: { width: '38%', height: '10px' } }),
          el('div', { className: 'skeleton-line', style: { width: '76%', height: '14px' } }),
          !compact ? el('div', { className: 'skeleton-line', style: { width: '52%', height: '10px' } }) : null
        )
      )
    )
  );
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

  const greetingName = resolveGreetingName({
    user: state.user,
    profile: state.profile,
    canvasStudentName: state.canvasConn?.studentName || state.cloudCanvasMeta?.studentName || ''
  });
  const canvasState = getCanvasConnectionState();
  const syncSubtitle =
    canvasState.mode === 'connected'
      ? state.canvasSyncing
        ? (canvasState.lastSyncMillis ? `Updating… · updated ${formatLastSynced(canvasState.lastSyncMillis)}` : 'Syncing Canvas…')
        : canvasState.isStale
          ? `Updated ${canvasState.exactLastSynced}`
          : canvasState.lastSyncMillis
            ? `Updated ${formatLastSynced(canvasState.lastSyncMillis)}`
            : 'Canvas connected'
      : canvasState.mode === 'synced_no_local_token'
        ? `Canvas synced · Token not on this device${canvasState.lastSyncMillis ? ` · updated ${canvasState.isStale ? canvasState.exactLastSynced : formatLastSynced(canvasState.lastSyncMillis)}` : ''}`
        : 'Canvas not linked yet';

  const showInitialCanvasSkeleton = Boolean(state.canvasSyncing && state.items.length === 0);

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
          el('h1', { className: 'heading-lg' }, greetingName ? `Hi, ${greetingName}` : 'Hi'),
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
            el('span', { dataset: { syncUpdatedLabel: '1' } }, syncSubtitle)
          )
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn mobile-search-trigger',
              'aria-label': 'Search everything',
              title: 'Search everything (/)',
              onClick: () => openModal({ type: 'globalSearch' })
            },
            icon('search', 19)
          ),
          canvasState.mode === 'connected'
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
            : canvasState.mode === 'synced_no_local_token'
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-tonal btn-sm',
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
                    onClick: () => openModal({ type: 'canvasConnect' })
                  },
                  icon('cloud', 16),
                  'Link Canvas'
                )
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
            createOdometerNode('today:progress', `${progressPct}%`, { className: 'mono' })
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
        navigateToTab('classes');
      }),
      'today:classes-header'
    )
  );
  if (todayClasses.length) {
    classesBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...todayClasses.map((s, idx) =>
          markStaggerItem(renderClassCard(s, true), `today:class:${classStableKey(s, idx)}`, { group: 'today-classes' })
        )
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
          navigateToTab('due');
        }),
        'today:overdue-header'
      )
    );
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...overdueItems.slice(0, 6).map((it, idx) =>
          markStaggerItem(renderAcademicItemCard(it, cMap), `today:overdue:${itemStableKey(it, idx)}`, { group: 'today-overdue' })
        )
      )
    );
  }

  // Due Today
  tasksBand.appendChild(
    markScrollReveal(
      sectionHeader('Due Today', 'All Deadlines', () => {
        navigateToTab('due');
      }),
      'today:due-header'
    )
  );
  if (dueTodayOpen.length) {
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...dueTodayOpen.map((it, idx) =>
          markStaggerItem(renderAcademicItemCard(it, cMap), `today:due:${itemStableKey(it, idx)}`, { group: 'today-due' })
        )
      )
    );
  } else if (showInitialCanvasSkeleton) {
    tasksBand.appendChild(renderSkeletonCards(3));
  } else {
    tasksBand.appendChild(
      markScrollReveal(
        renderEmptyState({
          iconName: 'check',
          title: 'Nothing else due today',
          message: state.items.length
            ? 'You are caught up for today. Check upcoming deadlines to get ahead.'
            : 'Connect Canvas to pull in your assignments, quizzes, and due dates automatically.',
          actionLabel: state.items.length ? 'View Upcoming Deadlines' : 'Connect Canvas',
          actionIcon: state.items.length ? 'due' : 'cloud',
          actionClass: state.items.length ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
          onAction: () => {
            if (state.items.length) {
              navigateToTab('due');
            } else {
              openModal({ type: 'canvasConnect' });
            }
          }
        }),
        'today:due-empty'
      )
    );
  }

  // Up Next
  if (upNextItems.length) {
    tasksBand.appendChild(markScrollReveal(sectionHeader('Up Next (3 Days)'), 'today:upnext-header'));
    tasksBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...upNextItems.map((it, idx) =>
          markStaggerItem(renderAcademicItemCard(it, cMap), `today:upnext:${itemStableKey(it, idx)}`, { group: 'today-upnext' })
        )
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
        ...completedToday.map((it, idx) =>
          markStaggerItem(renderAcademicItemCard(it, cMap), `today:done:${itemStableKey(it, idx)}`, { group: 'today-done' })
        )
      )
    );
  }

  todayGrid.appendChild(tasksBand);
  todayGrid.appendChild(classesBand);

  // Canvas Course Announcements (always shows helpful empty state if none or all dismissed)
  {
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const nonDismissedAnns = state.announcements.filter((a) => !state.dismissedAnnouncementIds.has(announcementStableKey(a)));
    const olderAnns = nonDismissedAnns.filter((a) => a.postedAtMillis && nowMs - Number(a.postedAtMillis) > THIRTY_DAYS_MS);
    const visibleAnns = state.showOlderAnnouncements
      ? nonDismissedAnns
      : nonDismissedAnns.filter((a) => !a.postedAtMillis || nowMs - Number(a.postedAtMillis) <= THIRTY_DAYS_MS);
    const unreadAnnCount = visibleAnns.filter((a) => !a.read).length;
    const isCollapsed = Boolean(state.announcementsCollapsed);
    const headerMeta = formatAnnouncementsHeaderMeta({
      totalCount: state.announcements.length,
      visibleCount: visibleAnns.length,
      unreadCount: unreadAnnCount,
      collapsed: isCollapsed
    });

    const announcementsBand = el('section', {
      className: `today-band today-band-announcements today-band-full stack-md${isCollapsed ? ' is-collapsed' : ''}`,
      'aria-label': 'Course announcements'
    });
    announcementsBand.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'section-header' },
          el(
            'button',
            {
              type: 'button',
              className: 'announcements-collapse-btn',
              'aria-expanded': String(!isCollapsed),
              'aria-controls': 'today-announcements-panel',
              onClick: () => {
                saveAnnouncementsCollapsed(state.user?.uid, !isCollapsed);
                render();
              }
            },
            el('h2', { className: 'heading-md' }, headerMeta.heading),
            state.announcements.length
              ? el(
                  'span',
                  { className: unreadAnnCount > 0 ? 'badge badge-primary' : 'badge badge-neutral' },
                  headerMeta.countBadge
                )
              : null,
            el('span', { className: 'announcements-collapse-label muted' }, headerMeta.toggleLabel)
          ),
          state.announcements.length
            ? el(
                'div',
                { className: 'row-gap', style: { gap: '4px' } },
                !isCollapsed && olderAnns.length > 0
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
            : null
        ),
        'today:ann-header'
      )
    );
    const panelChildren = [];
    if (!isCollapsed) {
      if (visibleAnns.length) {
        panelChildren.push(
          el(
            'div',
            { className: 'announcements-grid' },
            ...visibleAnns.slice(0, 3).map((ann) =>
              markStaggerItem(renderAnnouncementRowCard(ann), `today:ann:${announcementStableKey(ann)}`, { group: 'today-ann' })
            )
          )
        );
      } else if (showInitialCanvasSkeleton) {
        panelChildren.push(renderSkeletonCards(2, { compact: true }));
      } else if (olderAnns.length > 0) {
        panelChildren.push(
          markScrollReveal(
            renderEmptyState({
              iconName: 'campaign',
              title: 'No recent announcements',
              message: `No announcements in the last 30 days (${olderAnns.length} older hidden).`,
              actionLabel: `Show older (${olderAnns.length})`,
              actionClass: 'btn btn-tonal btn-sm',
              onAction: () => {
                state.showOlderAnnouncements = true;
                render();
              }
            }),
            'today:ann-empty'
          )
        );
      } else if (state.announcements.length > 0) {
        panelChildren.push(
          markScrollReveal(
            renderEmptyState({
              iconName: 'campaign',
              title: 'All announcements dismissed',
              message: 'You cleared all recent course announcements from Today.',
              actionLabel: 'Restore dismissed',
              actionIcon: 'refresh',
              actionClass: 'btn btn-tonal btn-sm',
              onAction: () => {
                state.dismissedAnnouncementIds = new Set();
                if (state.user?.uid) saveDismissedAnnouncementIds(state.user.uid, state.dismissedAnnouncementIds);
                render();
              }
            }),
            'today:ann-empty'
          )
        );
      } else {
        panelChildren.push(
          markScrollReveal(
            renderEmptyState({
              iconName: 'campaign',
              title: 'No announcements yet',
              message: connected
                ? 'Teacher posts from your Canvas courses will show up here as soon as they are published.'
                : 'Connect Canvas to see course announcements from your teachers here.',
              actionLabel: connected ? 'Sync Canvas' : 'Connect Canvas',
              actionIcon: connected ? 'refresh' : 'cloud',
              actionClass: connected ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
              onAction: () => {
                if (connected) {
                  runCanvasSync({ silent: false });
                } else {
                  openModal({ type: 'canvasConnect' });
                }
              }
            }),
            'today:ann-empty'
          )
        );
      }
    }
    announcementsBand.appendChild(
      el(
        'div',
        {
          id: 'today-announcements-panel',
          hidden: isCollapsed
        },
        ...panelChildren
      )
    );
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
        ...activeNotes.map((n, idx) =>
          markStaggerItem(renderNoteCard(n), `today:note:${n.docId || idx}`, { group: 'today-notes' })
        )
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
  return el(
    'div',
    { className: `pulse-metric${isAlert ? ' is-alert' : ''}` },
    el('span', { className: 'pulse-metric-value' }, createOdometerNode(`pulse:${label}`, value)),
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
    'div',
    { className: `announcement-card announcement-card-shell${ann?.read ? '' : ' unread'}` },
    el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
    el(
      'div',
      { className: 'item-body' },
      el(
        'button',
        {
          type: 'button',
          className: 'announcement-card-open',
          onClick: () => openAnnouncementDetail(ann)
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
          icon('check', 13),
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

function updateClassesDayOnly(prevDay = state.selectedClassDay) {
  if (!classesDayStripHost || !classesDayHeadingHost || !classesDayListHost) return;
  const todayIso = currentIsoDayOfWeek();
  const selectedSessions = state.classes.filter((c) => Number(c.dayOfWeek) === state.selectedClassDay);
  const isToday = state.selectedClassDay === todayIso;

  const pills = classesDayStripHost.querySelectorAll('.day-pill');
  pills.forEach((btn, idx) => {
    const d = idx + 1;
    const isSel = state.selectedClassDay === d;
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-selected', String(isSel));
  });

  classesDayHeadingHost.replaceChildren(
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
    el(
      'span',
      { className: 'muted', style: { fontSize: '13px' } },
      `${selectedSessions.length} ${selectedSessions.length === 1 ? 'class' : 'classes'}`
    )
  );

  const dayAnimClass =
    state.selectedClassDay > prevDay
      ? ' slide-next'
      : state.selectedClassDay < prevDay
        ? ' slide-prev'
        : '';

  if (selectedSessions.length) {
    classesDayListHost.replaceChildren(
      el(
        'div',
        { className: `stack-sm day-list-anim${dayAnimClass}` },
        ...selectedSessions.map((s, idx) =>
          markStaggerItem(
            renderClassCard(s, isToday),
            `classes:day-${state.selectedClassDay}:${s.docId || idx}`,
            { group: `classes-day-${state.selectedClassDay}` }
          )
        )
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
    classesDayListHost.replaceChildren(
      dayAnimClass ? emptyCard : markScrollReveal(emptyCard, `classes:day-${state.selectedClassDay}:empty`)
    );
  }

  if (classesDayListHost.isConnected) {
    observeScrollReveals(classesDayListHost, {
      scope: 'classes',
      controllerId: 'classes-day-list',
      scrollRoot: classesDayListHost.closest('.workspace-main'),
      onReveal: wakeLiquidGlassStage
    });
    wakeLiquidGlassStage(420);
  }
}

function renderClassesTab(container, { shouldStagger = false, navAnim = null } = {}) {
  const todayIso = currentIsoDayOfWeek();
  const countByDay = new Map();
  for (const c of state.classes) {
    const d = Number(c.dayOfWeek);
    countByDay.set(d, (countByDay.get(d) || 0) + 1);
  }

  classesDayStripHost = el(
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
  );

  classesDayHeadingHost = el('div', { className: 'row-between' });
  classesDayListHost = el('div', { className: 'stack-sm' });

  appendNodes(
    container,
    markScrollReveal(
      el(
        'div',
        { className: 'row-between page-header-row' },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'WEEKLY TIMETABLE'),
          el('h1', { className: 'heading-lg' }, 'Class Schedule')
        ),
        el(
          'div',
          { className: 'row-gap page-header-actions', style: { gap: '8px', flexWrap: 'wrap' } },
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
              className: 'btn btn-primary btn-sm',
              onClick: () => openModal({ type: 'class', defaultDay: state.selectedClassDay })
            },
            icon('plus', 16),
            'Add Class'
          )
        )
      ),
      'classes:header'
    ),
    markScrollReveal(classesDayStripHost, 'classes:day-strip'),
    markScrollReveal(classesDayHeadingHost, 'classes:day-heading'),
    classesDayListHost
  );

  const initialPrev =
    navAnim === 'day-next'
      ? state.selectedClassDay - 1
      : navAnim === 'day-prev'
        ? state.selectedClassDay + 1
        : state.selectedClassDay;
  updateClassesDayOnly(initialPrev);

  // Android ClassScheduleScreen.kt: Alma Student Portal quick-access card + Class Reminders quick card
  const classRemindersOn = Boolean(state.profile?.classRemindersEnabled);
  container.appendChild(
    markScrollReveal(
      el(
        'div',
        { className: 'card-subtle row-between', style: { flexWrap: 'wrap', gap: '10px', alignItems: 'center' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '10px', minWidth: '0' } },
          icon('globe', 18),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { style: { fontSize: '14px' } }, 'Alma Student Portal'),
            el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Check your official HKAA timetable and attendance on Alma')
          )
        ),
        el(
          'a',
          {
            href: 'https://hkaa.getalma.com',
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn-tonal btn-sm'
          },
          icon('external', 14),
          'Open Alma'
        )
      ),
      'classes:alma'
    )
  );

  container.appendChild(
    markScrollReveal(
      el(
        'div',
        { className: 'card-subtle stack-sm', style: { gap: '10px' } },
        el(
          'div',
          { className: 'switch-row' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('strong', { style: { fontSize: '14px' } }, 'Class Reminders'),
            el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'Alert before each scheduled class period using browser notifications')
          ),
          el('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': String(classRemindersOn),
            'aria-label': 'Toggle class reminders',
            className: `switch${classRemindersOn ? ' on' : ''}`,
            onClick: (e) => {
              const nextVal = !classRemindersOn;
              animateSwitchToggle(e, nextVal, async () => {
                if (state.isLocalWorkspace) {
                  state.profile = { ...(state.profile || {}), classRemindersEnabled: nextVal };
                  syncLocalWorkspaceSnapshot();
                  showToast(nextVal ? 'Class reminders enabled' : 'Class reminders paused');
                  render();
                } else if (state.user?.uid) {
                  try {
                    await updateReminderPreferencesCloud(state.user.uid, { classRemindersEnabled: nextVal });
                    showToast(nextVal ? 'Class reminders enabled' : 'Class reminders paused');
                  } catch (err) {
                    showToast(err?.message || 'Could not update reminder setting');
                  }
                }
              });
            }
          })
        ),
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
          el('span', { className: 'muted', style: { fontSize: '12px' } }, 'Configure morning summary & lead times in Account → Reminders.'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              onClick: () => navigateToTab('account')
            },
            icon('bell', 14),
            'Reminder Settings'
          )
        )
      ),
      'classes:reminders'
    )
  );
}

function openAssignmentsForClassSession(session) {
  if (!session) return;
  const matchedCourse = findCourseForClassSession(session, state.courses);
  state.dueFilter = 'todo';
  state.dueAttentionFilter = 'all';
  if (matchedCourse) {
    state.dueCourseId = matchedCourse.courseId ?? matchedCourse.docId ?? null;
    state.dueSearch = '';
  } else {
    state.dueCourseId = null;
    state.dueSearch = String(session.courseCode || session.className || '').trim();
  }
  navigateToTab('due');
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

  const matchedCourse = findCourseForClassSession(session, state.courses);
  const matchedCourseId = matchedCourse ? String(matchedCourse.courseId ?? matchedCourse.docId ?? '') : '';
  const courseGradeLabel =
    matchedCourse && !state.excludedGradeCourseIds.has(matchedCourseId)
      ? formatCourseGrade(matchedCourse)
      : null;

  const metaParts = [formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay)];
  if (session.location) metaParts.push(session.location);
  if (session.instructor) metaParts.push(session.instructor);
  const classLabel = String(session.className || 'Class').trim() || 'Class';

  return el(
    'div',
    { className: 'item-card class-card-row' },
    el('div', { className: 'accent-bar', style: { backgroundColor: courseColor(session.colorIndex) } }),
    el(
      'button',
      {
        type: 'button',
        className: 'class-card-main-btn',
        'aria-label': `View assignments for ${classLabel}`,
        onClick: () => openAssignmentsForClassSession(session)
      },
      el(
        'div',
        { className: 'item-body' },
        el(
          'div',
          { className: 'row-between class-card-head', style: { alignItems: 'flex-start', gap: '8px' } },
          el('h3', { className: 'item-title' }, classLabel),
          courseGradeLabel || statusInfo
            ? el(
                'div',
                { className: 'row-gap class-card-badges', style: { gap: '6px', flexShrink: '0' } },
                courseGradeLabel ? el('span', { className: 'badge badge-primary mono' }, courseGradeLabel) : null,
                statusInfo ? el('span', { className: `badge ${badgeClass}` }, statusInfo.label) : null
              )
            : null
        ),
        session.courseCode ? el('span', { className: 'muted mono class-card-code', style: { fontSize: '12px' } }, session.courseCode) : null,
        el(
          'div',
          { className: 'item-meta' },
          el('span', {}, metaParts.join(' • ')),
          session.reminderEnabled
            ? el('span', { className: 'badge badge-neutral class-card-reminder-badge' }, icon('bell', 11), `${session.reminderMinutesBefore || 15}m`)
            : null
        )
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-ghost btn-sm class-card-edit-btn',
        'aria-label': `Edit ${classLabel}`,
        onClick: () => openModal({ type: 'class', session })
      },
      icon('edit', 16),
      el('span', { className: 'class-card-edit-label' }, 'Edit')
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

  const dueFilterBtns = [];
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
    ].map((f) => {
      const btn = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(state.dueFilter === f.id),
          className: `segment-btn${state.dueFilter === f.id ? ' selected' : ''}`,
          onClick: () => {
            if (state.dueFilter === f.id) return;
            state.dueFilter = f.id;
            dueFilterBtns.forEach(({ id, el: b }) => {
              const active = id === f.id;
              b.classList.toggle('selected', active);
              b.setAttribute('aria-selected', String(active));
            });
            updateDueResultsOnly();
          }
        },
        f.label
      );
      dueFilterBtns.push({ id: f.id, el: btn });
      return btn;
    })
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
  const dueCourseClipBox = el('div', { className: 'chip-scroll-clip' }, dueCourseHost);
  dueCourseWrapHost = el('div', { className: 'chip-scroll-wrap' }, dueCourseClipBox, courseScrollHintBtn);
  const updateCourseScrollHints = () => {
    if (!dueCourseHost || !dueCourseWrapHost) return;
    const maxScroll = Math.max(0, dueCourseHost.scrollWidth - dueCourseHost.clientWidth);
    const hasLeft = dueCourseHost.scrollLeft > 4;
    const hasRight = maxScroll - dueCourseHost.scrollLeft > 6;
    dueCourseWrapHost.classList.toggle('has-overflow-left', hasLeft);
    dueCourseWrapHost.classList.toggle('has-overflow-right', hasRight);
  };
  dueCourseHost.addEventListener('scroll', updateCourseScrollHints, { passive: true });
  dueCourseWrapHost._updateHints = updateCourseScrollHints;

  dueHiddenBannerHost = el('div', { style: { display: 'none' } });

  dueAttentionHost = el('div', {
    className: 'chip-scroll',
    role: 'group',
    'aria-label': 'Filter by Missing, Graded Missing, or Late'
  });

  dueResultsHost = el('div', { className: 'stack-md' });

  const canvasState = getCanvasConnectionState();
  const dueSyncSubtitle =
    canvasState.mode === 'connected'
      ? state.canvasSyncing
        ? (canvasState.lastSyncMillis ? `Updating… · updated ${formatLastSynced(canvasState.lastSyncMillis)}` : 'Syncing Canvas…')
        : canvasState.isStale
          ? `Updated ${canvasState.exactLastSynced}`
          : canvasState.lastSyncMillis
            ? `Updated ${formatLastSynced(canvasState.lastSyncMillis)}`
            : ''
      : '';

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
          el('h1', { className: 'heading-lg' }, 'Upcoming Deadlines'),
          dueSyncSubtitle
            ? el(
                'span',
                { className: 'sync-status-pill' },
                el('span', { className: `sync-status-dot${canvasState.isStale ? ' stale' : ''}`, 'aria-hidden': 'true' }),
                el('span', { dataset: { syncUpdatedLabel: '1' } }, dueSyncSubtitle)
              )
            : null
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px' } },
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn mobile-search-trigger',
              'aria-label': 'Search everything',
              title: 'Search everything (/)',
              onClick: () => openModal({ type: 'globalSearch' })
            },
            icon('search', 19)
          ),
          canvasState.mode === 'connected'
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
            : canvasState.mode === 'synced_no_local_token'
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-tonal btn-sm',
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
    markScrollReveal(
      el('div', { className: 'chip-scroll-wrap' }, el('div', { className: 'chip-scroll-clip' }, dueAttentionHost)),
      'due:attention'
    ),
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
    if (state.canvasSyncing && state.items.length === 0) {
      dueResultsHost.appendChild(renderSkeletonCards(4));
      return;
    }
    const hasActiveFilters = Boolean(
      state.dueSearch.trim() ||
      state.dueFilter !== 'all' ||
      state.dueCourseId !== null ||
      state.dueAttentionFilter !== 'all'
    );
    dueResultsHost.appendChild(
      markScrollReveal(
        renderEmptyState({
          iconName: state.items.length ? 'check' : 'due',
          title: state.items.length ? 'No matching deadlines' : 'No assignments synced yet',
          message: state.items.length
            ? (hasActiveFilters
                ? 'Nothing matches your current filters. Clear filters to see all deadlines.'
                : 'You are all caught up with no upcoming deadlines.')
            : 'Connect Canvas to automatically sync your assignments, quizzes, and due dates.',
          actionLabel: state.items.length
            ? (hasActiveFilters ? 'Show All Deadlines' : 'Sync Canvas')
            : 'Connect Canvas',
          actionIcon: state.items.length ? (hasActiveFilters ? 'filter' : 'refresh') : 'cloud',
          actionClass: state.items.length ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
          onAction: () => {
            if (!state.items.length) {
              openModal({ type: 'canvasConnect' });
            } else if (hasActiveFilters) {
              state.dueSearch = '';
              state.dueFilter = 'all';
              state.dueCourseId = null;
              state.dueAttentionFilter = 'all';
              render();
            } else if (isCanvasConnected()) {
              runCanvasSync({ silent: false });
            } else {
              openModal({ type: 'canvasConnect' });
            }
          }
        }),
        'due:empty'
      )
    );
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

  dueResultsHost.classList.remove('due-results-fade');
  void dueResultsHost.offsetWidth;
  dueResultsHost.classList.add('due-results-fade');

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
        ...list.map((it, idx) =>
          markStaggerItem(renderAcademicItemCard(it, cMap), `due:item:${it.docId || it.itemId || idx}`, { group: `due-bucket-${key}` })
        )
      )
    );
  }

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
  const dueDateLine = item.dueAtMillis != null
    ? formatDueDateWithRelative(item.dueAtMillis, Boolean(item.allDay ?? item.isAllDay), done, nowMs)
    : '';
  const metaParts = [];
  if (dueDateLine) metaParts.push(dueDateLine);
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

  const animateCheck = consumeJustCompleted(item.docId);
  const cardEl = el(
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

  return wrapCardWithSwipeActions(cardEl, {
    done,
    onToggleComplete: () => requestToggleItem(item),
    itemId: item.docId || item.itemId || ''
  });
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
        { className: 'row-between page-header-row' },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'PERSONAL PLANNER'),
          el('h1', { className: 'heading-lg' }, 'Notes & Reminders')
        ),
        el(
          'div',
          { className: 'row-gap page-header-actions', style: { gap: '8px', flexWrap: 'wrap' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              onClick: () => openModal({ type: 'note' })
            },
            icon('plus', 16),
            'Add Note'
          )
        )
      ),
      'notes:header'
    ),
    markScrollReveal(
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
      'notes:filters'
    )
  );

  const noteOrderKey = state.user?.uid ? `duetoday_note_order_v1_${state.user.uid}_${state.noteFilter}` : '';
  const orderedNotes = sortBySavedNoteOrder(filtered, noteOrderKey);

  if (orderedNotes.length) {
    const listEl = el(
      'div',
      { className: 'stack-sm notes-reorder-list due-results-fade' },
      ...orderedNotes.map((n, idx) =>
        markStaggerItem(renderNoteCard(n, { enableDrag: orderedNotes.length > 1 }), `notes:item:${n.docId || idx}`, { group: 'notes-list' })
      )
    );
    if (orderedNotes.length > 1) {
      attachNoteDragLift(listEl, { storageKey: noteOrderKey, onAnnounce: announceStatus });
    }
    container.appendChild(listEl);
  } else {
    const isFilteredEmpty = state.notes.length > 0 && state.noteFilter !== 'todo';
    container.appendChild(
      markScrollReveal(
        renderEmptyState({
          iconName: 'notes',
          title: isFilteredEmpty ? `No ${state.noteFilter} notes yet` : 'No notes yet',
          message: isFilteredEmpty
            ? 'Switch back to To Do to see your notes, or create a new note or reminder.'
            : 'Capture quick study notes or reminders and they will sync across Android, iPhone, and Web.',
          actionLabel: isFilteredEmpty ? 'View To Do Notes' : 'Add Note',
          actionIcon: isFilteredEmpty ? 'notes' : 'plus',
          actionClass: isFilteredEmpty ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
          onAction: () => {
            if (isFilteredEmpty) {
              state.noteFilter = 'todo';
              render();
            } else {
              openModal({ type: 'note' });
            }
          }
        }),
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
            icon('pin', 17)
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
  if (note.docId) wrapped.dataset.noteId = String(note.docId);
  return wrapped;
}

/* ---------- ACCOUNT TAB ---------- */

function renderAccountTab(container, { shouldStagger = false } = {}) {
  const displayName = state.profile?.displayName || state.user?.displayName || 'DueToday Student';
  const email = state.profile?.email || state.user?.email || '';
  const initial = (displayName.trim()[0] || 'D').toUpperCase();
  const showCompleted = state.profile?.showCompletedInToday !== false;
  const hasPasswordLogin = currentUserHasPasswordProvider();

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
            !state.isLocalWorkspace && hasPasswordLogin
              ? el('span', { className: 'badge badge-primary', title: 'You can sign in with Gmail & password on school Wi-Fi' }, 'Email Login Ready')
              : null,
            el(
              'span',
              { className: state.isLocalWorkspace ? 'badge badge-primary' : state.syncError ? 'badge badge-warn' : 'badge badge-tertiary' },
              state.isLocalWorkspace
                ? 'Saved on This Device'
                : state.cloudSyncing
                  ? 'Syncing...'
                  : state.syncError
                    ? 'Cloud Paused'
                    : 'Cloud Active'
            )
          )
        ),
        el(
          'div',
          { className: 'row-wrap' },
          state.isLocalWorkspace
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  onClick: () => openModal({ type: 'emailAuth', initialMode: 'chooser', intent: 'signin' })
                },
                icon('cloud', 16),
                'Sign In for Cloud Sync'
              )
            : el(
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
          !state.isLocalWorkspace && !hasPasswordLogin && email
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
            state.availableWebVersion && state.availableWebVersion !== getDisplayedWebVersion()
              ? `Update Web (${state.availableWebVersion})`
              : 'Update Web App'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              disabled: state.signOutBusy,
              onClick: handleSignOut
            },
            icon('logout', 16),
            state.isLocalWorkspace ? 'Exit Workspace' : state.signOutBusy ? 'Signing Out…' : 'Sign Out'
          )
        )
      ),
      'account:profile'
    ),
    isAdminUser(state.user)
      ? markScrollReveal(
          (() => {
            const nowMs = Date.now();
            const onlineCount = (state.adminPresenceUsers || []).filter((u) => isPresenceRecordOnline(u, nowMs)).length;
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
                'See who is currently online across Web, iPhone PWA, and Android. Online status expires automatically after 24 hours of inactivity.'
              ),
              el(
                'div',
                { className: 'row-wrap', style: { gap: '8px' } },
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    onClick: openAdminPresenceModal
                  },
                  icon('shield', 16),
                  'View Online Users'
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
                    disabled: state.adminPresenceLoading,
                    onClick: () => refreshAdminPresence({ silent: false })
                  },
                  icon('refresh', 16),
                  state.adminPresenceLoading ? 'Refreshing…' : 'Refresh'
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
            onClick: (e) => {
              const nextVal = !showCompleted;
              animateSwitchToggle(e, nextVal, async () => {
                if (state.isLocalWorkspace) {
                  state.profile = { ...(state.profile || {}), showCompletedInToday: nextVal };
                  syncLocalWorkspaceSnapshot();
                  render();
                  return;
                }
                try {
                  await updateShowCompletedPref(state.user.uid, nextVal);
                } catch (err) {
                  showToast(err?.message || 'Could not save preference');
                  throw err;
                }
              });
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
            {
              type: 'button',
              className: 'btn btn-outline btn-sm btn-switch-pop',
              onClick: (e) => {
                const btn = e.currentTarget;
                btn?.classList.add('is-switching');
                window.setTimeout(() => btn?.classList.remove('is-switching'), 280);
                toggleTheme(e);
              }
            },
            icon(state.theme === 'dark' ? 'sun' : 'moon', 16),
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
            el(
              'span',
              { className: 'muted', style: { fontSize: '13px' } },
              platform.isStandalone
                ? 'Open the DueToday home page in Chrome or Safari'
                : 'Return to the DueToday home page and platform downloads'
            )
          ),
          platform.isStandalone
            ? el(
                'a',
                platform.isIOS || platform.isAndroid
                  ? {
                      href: getExternalBrowserLaunchUrl(),
                      className: 'btn btn-outline btn-sm back-to-main-btn'
                    }
                  : {
                      href: getExternalMainWebsiteUrl(),
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'btn btn-outline btn-sm back-to-main-btn'
                    },
                icon('external', 16),
                'Open Main Website'
              )
            : el(
                'button',
                { type: 'button', className: 'btn btn-outline btn-sm back-to-main-btn', onClick: handleReturnToMainWebsite },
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
    markScrollReveal(renderAssistantConnectorCard(), 'account:assistant'),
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
      'account:courses'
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
    if (state.isLocalWorkspace) {
      state.profile = { ...(state.profile || {}), ...safePatch };
      syncLocalWorkspaceSnapshot();
      state.reminderSavedAtMs = Date.now();
      render();
      if (toastMsg) showToast(`Saved · ${toastMsg}`);
      return;
    }
    try {
      await updateReminderPreferencesCloud(uid, safePatch);
      state.reminderSavedAtMs = Date.now();
      render();
      if (toastMsg) showToast(`Saved · ${toastMsg}`);
    } catch (err) {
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
            style: { width: 'auto', minHeight: '34px', padding: '4px 10px', fontSize: '13px' },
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
          onClick: (e) => {
            const nextVal = !morningEnabled;
            animateSwitchToggle(e, nextVal, () =>
              saveReminderPatch({ morningSummaryEnabled: nextVal }, 'Morning summary')
            );
          }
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
            style: { width: 'auto', minHeight: '34px', padding: '4px 10px', fontSize: '13px' },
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
          onClick: (e) => {
            const nextVal = !assignEnabled;
            animateSwitchToggle(e, nextVal, () =>
              saveReminderPatch({ assignmentRemindersEnabled: nextVal }, 'Assignment reminders')
            );
          }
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
        onClick: (e) => {
          const nextVal = !classEnabled;
          animateSwitchToggle(e, nextVal, () =>
            saveReminderPatch({ classRemindersEnabled: nextVal }, 'Class reminders')
          );
        }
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

const DEFAULT_ASSISTANT_WORKER_ORIGIN = 'https://duetoday-canvas-proxy.jeffreythepie.workers.dev';

function getAssistantConnectorBaseUrl() {
  const raw = String(getCanvasProxyUrl() || '').trim();
  if (!raw) return DEFAULT_ASSISTANT_WORKER_ORIGIN;
  if (raw === '/canvas-proxy' || raw.startsWith('/canvas-proxy/')) {
    return DEFAULT_ASSISTANT_WORKER_ORIGIN;
  }
  try {
    const pageOrigin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const parsed = new URL(raw, pageOrigin || undefined);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const normalizedPath = parsed.pathname.replace(/\/+$/, '');
      if (normalizedPath === '/canvas-proxy' || normalizedPath.startsWith('/canvas-proxy/')) {
        return DEFAULT_ASSISTANT_WORKER_ORIGIN;
      }
      return parsed.origin;
    }
  } catch {
    // Fall back to default Cloudflare Worker origin below
  }
  return DEFAULT_ASSISTANT_WORKER_ORIGIN;
}

async function callAssistantKeyApi(method, pathSuffix = '/assistant/key') {
  const baseUrl = getAssistantConnectorBaseUrl();
  if (!baseUrl) {
    throw new Error('Assistant connector service URL is not configured.');
  }
  const idToken = await getCurrentFirebaseIdToken(false);
  if (!idToken) {
    throw new Error('Sign in with your DueToday account first.');
  }
  const res = await fetch(`${baseUrl}${pathSuffix}`, {
    method,
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json'
    },
    cache: 'no-store'
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404 || res.status === 405) {
      throw new Error('Assistant connector endpoint is not deployed on the Cloudflare Worker yet. Redeploy cloudflare-worker/worker.js.');
    }
    throw new Error(json?.error || `Request failed (HTTP ${res.status}).`);
  }
  return json;
}

async function revokeAssistantConnectorKeySilent() {
  try {
    if (!state.user?.uid || state.isLocalWorkspace) return;
    await callAssistantKeyApi('POST', '/assistant/key/revoke');
  } catch {
    // Best-effort cleanup during account deletion
  }
}

async function loadAssistantConnectorStatus({ force = false } = {}) {
  const uid = state.user?.uid || '';
  if (!uid || state.isLocalWorkspace) return;
  const ac = state.assistantConnector;
  if (!force && (ac.loading || ac.loadedUid === uid)) return;
  ac.loading = true;
  ac.error = '';
  const gen = authSessionGeneration;
  try {
    const data = await callAssistantKeyApi('GET');
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.loadedUid = uid;
    ac.hasKey = Boolean(data?.hasKey);
    ac.keyPrefix = String(data?.keyPrefix || '');
    ac.createdAtMillis = Number(data?.createdAtMillis || 0);
    ac.lastUsedAtMillis = Number(data?.lastUsedAtMillis || 0);
    ac.endpoint = String(data?.endpoint || `${getAssistantConnectorBaseUrl()}/v1/assistant/summary`);
  } catch (err) {
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.loadedUid = uid;
    ac.error = err?.message || 'Could not load assistant connector status.';
  } finally {
    ac.loading = false;
    if (authSessionGeneration === gen && state.user?.uid === uid && state.activeTab === 'account') {
      render();
    }
  }
}

async function handleCreateAssistantConnectorKey() {
  const uid = state.user?.uid || '';
  if (!uid || state.isLocalWorkspace) return;
  const ac = state.assistantConnector;
  if (ac.busy) return;
  ac.busy = true;
  ac.error = '';
  render();
  const gen = authSessionGeneration;
  try {
    const data = await callAssistantKeyApi('POST');
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.loadedUid = uid;
    ac.hasKey = true;
    ac.keyPrefix = String(data?.keyPrefix || '');
    ac.createdAtMillis = Number(data?.createdAtMillis || Date.now());
    ac.lastUsedAtMillis = 0;
    ac.endpoint = String(data?.endpoint || `${getAssistantConnectorBaseUrl()}/v1/assistant/summary`);
    ac.justCreatedKey = String(data?.apiKey || '');
    showToast('Read-only assistant key created — copy it now');
  } catch (err) {
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.error = err?.message || 'Could not create assistant connector key.';
    showToast(ac.error);
  } finally {
    ac.busy = false;
    if (authSessionGeneration === gen && state.user?.uid === uid) {
      render();
    }
  }
}

async function handleRevokeAssistantConnectorKey() {
  const uid = state.user?.uid || '';
  if (!uid || state.isLocalWorkspace) return;
  const ac = state.assistantConnector;
  if (ac.busy) return;
  ac.busy = true;
  ac.error = '';
  render();
  const gen = authSessionGeneration;
  try {
    await callAssistantKeyApi('POST', '/assistant/key/revoke');
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.loadedUid = uid;
    ac.hasKey = false;
    ac.keyPrefix = '';
    ac.createdAtMillis = 0;
    ac.lastUsedAtMillis = 0;
    ac.justCreatedKey = '';
    showToast('Assistant connector key revoked');
  } catch (err) {
    if (authSessionGeneration !== gen || state.user?.uid !== uid) return;
    ac.error = err?.message || 'Could not revoke assistant connector key.';
    showToast(ac.error);
  } finally {
    ac.busy = false;
    if (authSessionGeneration === gen && state.user?.uid === uid) {
      render();
    }
  }
}

function renderAssistantConnectorCard() {
  const uid = state.user?.uid || '';
  const isSignedInCloud = Boolean(uid) && !state.isLocalWorkspace;
  const ac = state.assistantConnector;
  const endpointUrl = ac.endpoint || `${getAssistantConnectorBaseUrl()}/v1/assistant/summary`;

  if (isSignedInCloud && ac.loadedUid !== uid && !ac.loading) {
    queueMicrotask(() => {
      loadAssistantConnectorStatus();
    });
  }

  const formatTimestamp = (ms) => {
    if (!ms || ms <= 0) return '';
    try {
      return new Date(ms).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  };

  return el(
    'div',
    { className: 'card stack-md' },
    el(
      'div',
      { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        icon('link', 18),
        el('h2', { className: 'heading-md' }, 'Assistant connector')
      ),
      el(
        'span',
        {
          className: !isSignedInCloud
            ? 'badge badge-neutral'
            : ac.hasKey
              ? 'badge badge-tertiary'
              : 'badge badge-neutral'
        },
        !isSignedInCloud
          ? 'Sign-In Required'
          : ac.loading && ac.loadedUid !== uid
            ? 'Checking…'
            : ac.hasKey
              ? 'Read-Only Active'
              : 'Not Created'
      )
    ),
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
      'Create a personal read-only API key so your assistant (such as Tofu) can read your classes, assignments, and today/focus summary without opening a browser. Scoped strictly to your account, read-only, never includes your Canvas token, and revocable anytime.'
    ),
    !isSignedInCloud
      ? el(
          'div',
          { className: 'info-callout', style: { fontSize: '13px' } },
          'Sign in to Cloud Sync above to create a personal read-only assistant connector key.'
        )
      : el(
          'div',
          { className: 'stack-sm' },
          ac.error
            ? el(
                'div',
                {
                  className: 'info-callout',
                  role: 'alert',
                  style: {
                    fontSize: '13px',
                    borderColor: 'var(--error)',
                    color: 'var(--on-error-container)'
                  }
                },
                ac.error
              )
            : null,
          ac.justCreatedKey
            ? el(
                'div',
                { className: 'info-callout stack-sm', style: { gap: '8px' } },
                el(
                  'strong',
                  { style: { fontSize: '13px' } },
                  'Copy your key now — it is shown once and only its SHA-256 hash is stored.'
                ),
                el(
                  'code',
                  {
                    className: 'mono',
                    style: {
                      display: 'block',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      background: 'var(--bg)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '12px',
                      wordBreak: 'break-all',
                      userSelect: 'all'
                    }
                  },
                  ac.justCreatedKey
                ),
                el(
                  'div',
                  { className: 'row-wrap', style: { gap: '8px' } },
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-primary btn-sm',
                      onClick: () => copyText(ac.justCreatedKey, 'Copied read-only assistant key')
                    },
                    icon('copy', 15),
                    'Copy Key'
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-tonal btn-sm',
                      onClick: () => copyText(endpointUrl, 'Copied read-only endpoint URL')
                    },
                    icon('copy', 15),
                    'Copy Endpoint URL'
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-outline btn-sm',
                      onClick: () => {
                        ac.justCreatedKey = '';
                        render();
                      }
                    },
                    icon('visibilityOff', 15),
                    'Hide Key'
                  )
                ),
                el(
                  'span',
                  { className: 'muted mono', style: { fontSize: '11.5px', wordBreak: 'break-all' } },
                  `GET ${endpointUrl}  ·  Header: Authorization: Bearer <key>`
                )
              )
            : null,
          ac.hasKey && !ac.justCreatedKey
            ? el(
                'div',
                { className: 'info-callout stack-sm', style: { gap: '4px', fontSize: '13px' } },
                el(
                  'div',
                  { className: 'row-between', style: { flexWrap: 'wrap', gap: '6px' } },
                  el('strong', {}, 'Active personal key'),
                  el('code', { className: 'mono', style: { fontSize: '12px' } }, ac.keyPrefix || 'dt_ak_••••••')
                ),
                ac.createdAtMillis
                  ? el(
                      'span',
                      { className: 'muted', style: { fontSize: '12px' } },
                      `Created ${formatTimestamp(ac.createdAtMillis)}${ac.lastUsedAtMillis ? ` · Last used ${formatTimestamp(ac.lastUsedAtMillis)}` : ' · Not used yet'}`
                    )
                  : null,
                el(
                  'span',
                  { className: 'muted mono', style: { fontSize: '11.5px', wordBreak: 'break-all' } },
                  `GET ${endpointUrl}`
                )
              )
            : null,
          el(
            'div',
            { className: 'row-wrap', style: { gap: '8px' } },
            el(
              'button',
              {
                type: 'button',
                className: ac.hasKey ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
                disabled: ac.busy,
                onClick: handleCreateAssistantConnectorKey
              },
              icon(ac.hasKey ? 'refresh' : 'lock', 15),
              ac.busy
                ? 'Working…'
                : ac.hasKey
                  ? 'Rotate Key (Replaces Old)'
                  : 'Create Read-Only Key'
            ),
            ac.hasKey
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
                    disabled: ac.busy,
                    onClick: () => copyText(endpointUrl, 'Copied read-only endpoint URL')
                  },
                  icon('copy', 15),
                  'Copy Endpoint'
                )
              : null,
            ac.hasKey
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
                    style: { color: 'var(--error)', borderColor: 'color-mix(in srgb, var(--error) 45%, var(--outline))' },
                    disabled: ac.busy,
                    onClick: handleRevokeAssistantConnectorKey
                  },
                  icon('trash', 15),
                  'Revoke Key'
                )
              : null
          )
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
      state.isLocalWorkspace
        ? 'Re-run guided setup anytime, reset your local workspace, or send feedback.'
        : 'Re-run guided setup anytime, send feedback, or permanently delete your workspace data and account.'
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
      state.isLocalWorkspace
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                initialSwarmHandled = true;
                playPageSwarmTransition(
                  appRoot,
                  () => {
                    enterLocalWorkspace({ resetSample: true });
                  },
                  { mode: 'short', durationMs: 1400 }
                );
                showToast('Sample semester workspace restored');
              }
            },
            icon('refresh', 15),
            'Reset Sample Data'
          )
        : null,
      state.isLocalWorkspace
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                initialSwarmHandled = true;
                playPageSwarmTransition(
                  appRoot,
                  () => {
                    enterLocalWorkspace({ resetEmpty: true });
                  },
                  { mode: 'short', durationMs: 1400 }
                );
                showToast('Started with an empty local workspace');
              }
            },
            icon('trash', 15),
            'Start Empty'
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          onClick: () => openModal({ type: 'feedback', initialCategory: 'bug' })
        },
        icon('mail', 15),
        'Send feedback directly to DueToday'
      ),
      !state.isLocalWorkspace
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              disabled: deleteAccountInFlight,
              onClick: () => openModal({ type: 'deleteAccount' })
            },
            icon('trash', 15),
            'Delete My Data & Account'
          )
        : null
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
            onClick: (e) => handlePrivacyLinkClick(e, openPrivacyModal)
          },
          'Privacy & Security Policy'
        ),
        el(
          'a',
          {
            href: './terms.html',
            className: 'site-footer-link',
            onClick: (e) => handleTermsLinkClick(e, openTermsModal)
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
        ),
        el(
          'a',
          {
            href: 'mailto:duetodaysupport@gmail.com',
            className: 'site-footer-link'
          },
          'duetodaysupport@gmail.com'
        )
      ),
      el(
        'span',
        { className: 'mono muted', style: { fontSize: '12px' }, title: 'Installed DueToday web and Android versions' },
        state.buildInfo?.versionName
          ? `DueToday Web ${getDisplayedWebVersion()} · Android v${state.buildInfo.versionName}`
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
  const modeLabel = 'Read-Only Canvas API (Courses, Grades, Announcements & Deadlines)';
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
            'Connect your Canvas account with a read-only device access token to automatically sync courses, announcements, live grades, and deadlines across Web, iPhone, and Android.'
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
  if (!state.modal) return;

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
          if (state.isLocalWorkspace) {
            const added = [];
            for (const d of drafts || []) {
              const days = Array.isArray(d.daysOfWeek) && d.daysOfWeek.length ? d.daysOfWeek : [d.dayOfWeek || 1];
              for (const day of days) {
                added.push({
                  docId: makeMsgId('cls'),
                  className: String(d.className || 'Class').trim(),
                  courseCode: String(d.courseCode || '').trim(),
                  location: String(d.location || '').trim(),
                  instructor: String(d.instructor || '').trim(),
                  dayOfWeek: Number(day) || 1,
                  startMinuteOfDay: Number(d.startMinuteOfDay) || 540,
                  endMinuteOfDay: Number(d.endMinuteOfDay) || 590,
                  colorIndex: Number(d.colorIndex) || 0,
                  reminderEnabled: d.reminderEnabled !== false,
                  reminderMinutesBefore: Number(d.reminderMinutesBefore) || 15,
                  updatedAtMillis: Date.now()
                });
              }
            }
            state.classes = [...state.classes, ...added].sort(
              (a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay)
            );
            syncLocalWorkspaceSnapshot();
            render();
            showToast(`Imported ${added.length} class ${added.length === 1 ? 'session' : 'sessions'}`);
            return;
          }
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
        syncedCourses: state.courses,
        onImportFromScreenshot: () => openModal({ type: 'scanSchedule' }),
        getLatestSession: (docId) => state.classes.find((c) => c.docId === docId) || null,
        onReloadLatest: (latest) => openModal({ type: 'class', session: latest }),
        onClose: closeModal,
        onSave: async (payload) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before saving a class.');
          if (state.isLocalWorkspace) {
            const days = Array.isArray(payload.daysOfWeek) && payload.daysOfWeek.length ? payload.daysOfWeek : [1];
            const nowMs = Date.now();
            if (payload.editingDocId) {
              const primaryDay = Number(days[0]) || 1;
              state.classes = state.classes.map((c) =>
                c.docId === payload.editingDocId
                  ? {
                      ...c,
                      className: payload.className.trim(),
                      courseCode: (payload.courseCode || '').trim(),
                      location: (payload.location || '').trim(),
                      instructor: (payload.instructor || '').trim(),
                      dayOfWeek: primaryDay,
                      startMinuteOfDay: payload.startMinuteOfDay,
                      endMinuteOfDay: payload.endMinuteOfDay,
                      colorIndex: payload.colorIndex,
                      reminderEnabled: Boolean(payload.reminderEnabled),
                      reminderMinutesBefore: Number(payload.reminderMinutesBefore) || 15,
                      updatedAtMillis: nowMs
                    }
                  : c
              );
              for (const extraDay of days.slice(1)) {
                state.classes.push({
                  docId: makeMsgId('cls'),
                  className: payload.className.trim(),
                  courseCode: (payload.courseCode || '').trim(),
                  location: (payload.location || '').trim(),
                  instructor: (payload.instructor || '').trim(),
                  dayOfWeek: Number(extraDay) || 1,
                  startMinuteOfDay: payload.startMinuteOfDay,
                  endMinuteOfDay: payload.endMinuteOfDay,
                  colorIndex: payload.colorIndex,
                  reminderEnabled: Boolean(payload.reminderEnabled),
                  reminderMinutesBefore: Number(payload.reminderMinutesBefore) || 15,
                  updatedAtMillis: nowMs
                });
              }
            } else {
              for (const day of days) {
                state.classes.push({
                  docId: makeMsgId('cls'),
                  className: payload.className.trim(),
                  courseCode: (payload.courseCode || '').trim(),
                  location: (payload.location || '').trim(),
                  instructor: (payload.instructor || '').trim(),
                  dayOfWeek: Number(day) || 1,
                  startMinuteOfDay: payload.startMinuteOfDay,
                  endMinuteOfDay: payload.endMinuteOfDay,
                  colorIndex: payload.colorIndex,
                  reminderEnabled: Boolean(payload.reminderEnabled),
                  reminderMinutesBefore: Number(payload.reminderMinutesBefore) || 15,
                  updatedAtMillis: nowMs
                });
              }
            }
            state.classes.sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay));
            syncLocalWorkspaceSnapshot();
            render();
            showToast(payload.editingDocId ? 'Class updated' : 'Class added');
            return;
          }
          await saveClassSessionsCloud(uid, payload);
          showToast(payload.editingDocId ? 'Class updated' : 'Class added');
        },
        onDelete: async (docId) => {
          const uid = state.user?.uid;
          if (!uid) throw new Error('Please sign in before deleting a class.');
          if (state.isLocalWorkspace) {
            state.classes = state.classes.filter((c) => c.docId !== docId);
            syncLocalWorkspaceSnapshot();
            render();
            showToast('Class deleted');
            return;
          }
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
          if (state.isLocalWorkspace) {
            const nowMs = Date.now();
            if (payload.editingDocId) {
              state.notes = state.notes.map((n) =>
                n.docId === payload.editingDocId
                  ? {
                      ...n,
                      title: String(payload.title || '').trim(),
                      body: String(payload.body || ''),
                      colorIndex: Number(payload.colorIndex) || 0,
                      pinned: Boolean(payload.pinned),
                      completed: Boolean(payload.completed),
                      remindAtMillis: payload.remindAtMillis ?? null,
                      reminderRecurrence: payload.reminderRecurrence ?? null,
                      reminderStartMillis: payload.reminderStartMillis ?? null,
                      reminderEndMillis: payload.reminderEndMillis ?? null,
                      reminderMinuteOfDay: payload.reminderMinuteOfDay ?? null,
                      attachments: Array.isArray(payload.attachments) ? payload.attachments : n.attachments || [],
                      updatedAtMillis: nowMs
                    }
                  : n
              );
            } else {
              state.notes = [
                {
                  docId: makeMsgId('note'),
                  title: String(payload.title || '').trim(),
                  body: String(payload.body || ''),
                  colorIndex: Number(payload.colorIndex) || 0,
                  pinned: Boolean(payload.pinned),
                  completed: Boolean(payload.completed),
                  remindAtMillis: payload.remindAtMillis ?? null,
                  reminderRecurrence: payload.reminderRecurrence ?? null,
                  reminderStartMillis: payload.reminderStartMillis ?? null,
                  reminderEndMillis: payload.reminderEndMillis ?? null,
                  reminderMinuteOfDay: payload.reminderMinuteOfDay ?? null,
                  attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
                  createdAtMillis: nowMs,
                  updatedAtMillis: nowMs
                },
                ...state.notes
              ];
            }
            syncLocalWorkspaceSnapshot();
            render();
            showToast(payload.editingDocId ? 'Note updated' : 'Note added');
            return;
          }
          await savePersonalNoteCloud(uid, payload);
          showToast(payload.editingDocId ? 'Note updated' : 'Note added');
        },
        onDelete: async (docId) => {
          const target = state.notes.find((n) => n.docId === docId);
          if (target) {
            await requestDeleteNote(target);
          }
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
        onSkipToClasses: () => navigateToTab('classes'),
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
          if (state.isLocalWorkspace) {
            state.profile = { ...(state.profile || {}), ...prefs };
            syncLocalWorkspaceSnapshot();
            render();
            showToast('Reminder preferences saved');
            return;
          }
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
          initialSwarmHandled = true;
          suppressSwarmIntroForCurrentLoad();
          playPageSwarmTransition(
            appRoot,
            () => {
              closeModal();
              enterLocalWorkspace();
            },
            { mode: 'short', durationMs: 1400 }
          );
        },
        onOpenPrivacy: openPrivacyModal,
        onOpenTerms: openTermsModal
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
        presenceError: state.adminPresenceError,
        needsEmailVerification: state.adminNeedsEmailVerification,
        verificationEmailSent: state.adminVerificationEmailSent,
        onSendVerificationEmail: handleSendAdminVerificationEmail,
        onRefresh: () => refreshAdminPanel({ silent: false }),
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'globalSearch') {
    modalRoot.appendChild(
      renderWorkspaceSearchModal({
        initialQuery: state.modal.initialQuery || '',
        getData: () => ({
          items: state.items,
          classes: state.classes,
          announcements: state.announcements,
          notes: state.notes,
          courses: state.courses
        }),
        onClose: closeModal,
        onSelectAssignment: (item, course) => openAssignmentDetailScreen(item, course),
        onSelectClass: (session) => {
          if (session?.dayOfWeek) state.selectedClassDay = Number(session.dayOfWeek);
          navigateToTab('classes');
          openModal({ type: 'class', session });
        },
        onSelectAnnouncement: (ann) => openAnnouncementDetail(ann),
        onSelectNote: (note) => openNoteDetailScreen(note)
      })
    );
  } else if (state.modal.type === 'keyboardShortcuts') {
    modalRoot.appendChild(
      renderKeyboardShortcutsModal({
        onClose: closeModal
      })
    );
  } else if (state.modal.type === 'canvasFilePreview') {
    modalRoot.appendChild(
      renderCanvasFilePreviewModal({
        file: state.modal.file,
        previewKind: state.modal.previewKind,
        blobUrl: state.modal.blobUrl,
        onDownload: (file) => handleDownloadCanvasFile(file),
        onClose: () => {
          revokeActivePreviewBlobUrl();
          closeModal();
        }
      })
    );
  }
  const activeSheet = modalRoot?.querySelector('.modal-sheet');
  detachModalFocusTrap();
  if (activeSheet) {
    applyTriggerOriginToElement(activeSheet);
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
    vv.addEventListener('resize', sync, { passive: true });
    vv.addEventListener('scroll', sync, { passive: true });
  }
  window.addEventListener('resize', sync, { passive: true });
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
    if (isLocalWorkspaceSessionActive()) {
      enterLocalWorkspace();
      return;
    }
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
              : 'Could not reach sign-in services right now. Tap Retry to try again, or open the interactive workspace.'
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
        openPrivacyModal();
      } else if (hash === '#terms' || params.get('terms') === '1') {
        openTermsModal();
      } else if (hash === '#accessibility' || params.get('accessibility') === '1') {
        openAccessibilityModalWithLinks();
      }
    } catch {
      // Never crash on malformed URL params or hashes
    }
  };

  // Bounded 6.5s auth-state watchdog: never leave the user stuck on "Preparing your workspace…"
  // if Firebase Auth persistence or IndexedDB stalls. Falls back safely to signed-out Landing/Sign-In
  // with zero previous-user data exposed and zero paid/admin access granted.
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
    const enteringWorkspaceFromLanding = Boolean(
      user && initialAuthResolved && (state.showLanding || !state.user || state.isLocalWorkspace)
    );
    try {
      const nextUid = user?.uid || '';
      if (!user || nextUid !== activeAuthUid) {
        authSessionGeneration += 1;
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

      const forceLandingView = (() => {
        try {
          return new URLSearchParams(window.location.search).get('view') === 'website';
        } catch {
          return false;
        }
      })();

      if (user) {
        state.showLanding = forceLandingView;
        state.authError = null;
        try {
          if (document.visibilityState === 'visible') {
            setUserPresenceCloud(user, true).catch(() => {});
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
          reconcileFocusTimer();
          startBrowserReminderEngine();
          attachWorkspaceSubscription(user);
          startCanvasAutoSyncLoop({ triggerIfStale: true });
          if (isAdminUser(user)) {
            refreshAdminPresence({ silent: true });
          }
        } catch (setupErr) {
          console.warn('Workspace startup warning:', setupErr?.message || setupErr);
        }
      } else if (!initialAuthResolved) {
        if (!forceLandingView && isLocalWorkspaceSessionActive()) {
          enterLocalWorkspace();
          initialAuthResolved = true;
          handleInitialUrlIntent();
          return;
        }
        state.showLanding = true;
      }
    } finally {
      initialAuthResolved = true;
      if (enteringWorkspaceFromLanding) {
        initialSwarmHandled = true;
        suppressSwarmIntroForCurrentLoad();
        playPageSwarmTransition(
          appRoot,
          () => {
            pendingNavAnim = null;
            render();
          },
          { mode: 'short', durationMs: 1400 }
        );
      } else {
        render();
      }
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
          '.mobile-bottom-nav-wrap, .lg-dock, .lg-nav-wrapper, .lg-slider-ready, [data-lg-slider-id], input, textarea, select, [contenteditable="true"], .chip-scroll, .theme-preset-strip, .chip-row'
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

initLiquidGlassStage();
initGlobalHoverWheelScrolling();
initMainTabSwipeGesture();
bootstrap().catch((err) => {
  console.warn('Unexpected bootstrap failure:', err?.message || err);
  failStartupSafely(
    'startup/unexpected',
    'DueToday could not finish starting. Tap Retry to reload your sign-in connection.'
  );
});
