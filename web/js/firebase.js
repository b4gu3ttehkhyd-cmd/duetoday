import { canonicalAcademicKeys } from './formatters.js?v=32';
import {
  combineDateAndMinute,
  computeNextTriggerMillis,
  effectiveDisplayTriggerMillis,
  isDailyRecurrence,
  resolveMinuteOfDay
} from './note-reminder.js?v=2';
import {
  buildSafeAuthContinueUrl,
  canonicalizeEmail,
  sanitizeDisplayName,
  sanitizeSafeRelativePath,
  validatePasswordBounds
} from './security-utils.js?v=2';

const FIREBASE_SDK_VERSION = '13.4.0';
const DEFAULT_CANVAS_PROXY_URL = 'https://duetoday-canvas-proxy.jeffreythepie.workers.dev';

let firebaseModules = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let aiInstance = null;
let aiAppInstance = null;
let aiAppGeneration = 0;
let appCheckInstance = null;
let loadedCanvasProxyUrl = DEFAULT_CANVAS_PROXY_URL;
let loadedProjectId = '';
let loadedDatabaseId = '(default)';
let loadedAppCheckSummary = 'uninitialized';
let firstWebAppCheckError = '';
let lastWebAppCheckError = '';
let lastWebAppCheckErrorAtMs = 0;
let verifiedAppCheckMode = '';
let appCheckThrottledInSession = false;
let cachedAppCheckToken = '';
let cachedAppCheckTokenExpMs = 0;

// Becomes true automatically if Firestore Web SDK hits WatchChangeAggregator/AsyncQueue
// internal assertion (ca9/b815), seamlessly routing all reads/writes through Firestore REST.
let sdkStreamBroken = false;
let activeWorkspaceUid = '';
let activeWorkspaceHandlers = null;
let activeWorkspaceCleanup = null;
let restFallbackActivated = false;

export function isOfflineFirestoreError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document') ||
    msg.includes('timed out') ||
    msg.includes('network')
  );
}

export function isInternalAssertionError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('internal assertion failed') ||
    msg.includes('unexpected state') ||
    msg.includes('asyncqueue is already failed') ||
    msg.includes('(id: ca9)') ||
    msg.includes('(id: b815)')
  );
}

export function friendlyCloudError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '');
  if (isInternalAssertionError(err)) {
    return 'Switching cloud sync to safe REST mode…';
  }
  if (isOfflineFirestoreError(err)) {
    return 'Cloud unreachable right now — showing saved data. Tap Sync Cloud to retry.';
  }
  if (code === 'permission-denied') {
    return 'Cloud access denied — try signing out and signing back in.';
  }
  if (code === 'not-found' && /database/i.test(msg)) {
    return 'Cloud database not found for this Firebase project — check Firebase configuration.';
  }
  return msg || 'Cloud sync paused — showing saved data.';
}

async function getOptionalAppCheckToken() {
  // Never trigger a cold-boot reCAPTCHA Enterprise exchange or poke a throttled App Check
  // session during Firestore REST requests; only attach a verified non-expired cached token.
  if (appCheckThrottledInSession) {
    return '';
  }
  if (cachedAppCheckToken && Date.now() + 60_000 < cachedAppCheckTokenExpMs) {
    return cachedAppCheckToken;
  }
  return '';
}

async function getAuthHeaders() {
  const user = authInstance?.currentUser;
  if (!user) throw new Error('Sign in required for cloud sync.');
  const idToken = await withFirestoreTimeout(user.getIdToken(false), 5000, 'Auth token');
  const headers = {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json'
  };
  const appCheckToken = await getOptionalAppCheckToken(1200);
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }
  return headers;
}

function restDatabaseRoot() {
  const dbId = loadedDatabaseId || '(default)';
  return `projects/${encodeURIComponent(loadedProjectId)}/databases/${encodeURIComponent(dbId)}/documents`;
}

function restDocumentName(relPath) {
  const clean = String(relPath || '').replace(/^\/+/, '');
  return `${restDatabaseRoot()}/${clean}`;
}

function restDocumentUrl(relPath) {
  return `https://firestore.googleapis.com/v1/${restDocumentName(relPath)}`;
}

function encodeRestValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { nullValue: null };
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((v) => encodeRestValue(v)) } };
  }
  if (typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        fields[k] = encodeRestValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function decodeRestValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => decodeRestValue(item));
  }
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeRestValue(v);
    }
    return out;
  }
  return null;
}

function decodeRestDoc(docJson) {
  if (!docJson || typeof docJson !== 'object' || !docJson.name) return null;
  const parts = String(docJson.name).split('/');
  const docId = parts[parts.length - 1] || '';
  const data = {};
  for (const [k, v] of Object.entries(docJson.fields || {})) {
    data[k] = decodeRestValue(v);
  }
  return { docId, id: docId, ...data };
}

const SERVER_TIMESTAMP_SENTINEL = { __serverTimestamp: true };
const DELETE_FIELD_SENTINEL = { __deleteField: true };

function buildRestWrite({ relPath, fields = {}, exists = undefined, updateOnlyFields = null }) {
  const docName = restDocumentName(relPath);
  const encodedFields = {};
  const fieldPaths = [];
  const fieldTransforms = [];

  for (const [k, v] of Object.entries(fields)) {
    if (v === SERVER_TIMESTAMP_SENTINEL) {
      fieldTransforms.push({ fieldPath: k, setToServerValue: 'REQUEST_TIME' });
    } else if (v === DELETE_FIELD_SENTINEL) {
      fieldPaths.push(k);
    } else if (v !== undefined) {
      encodedFields[k] = encodeRestValue(v);
      fieldPaths.push(k);
    }
  }

  const write = {
    update: {
      name: docName,
      fields: encodedFields
    }
  };
  if (updateOnlyFields !== null) {
    write.updateMask = { fieldPaths: Array.from(new Set(updateOnlyFields)) };
  } else if (exists === true) {
    write.updateMask = { fieldPaths: Array.from(new Set(fieldPaths)) };
  }
  if (fieldTransforms.length > 0) {
    write.updateTransforms = fieldTransforms;
  }
  if (exists === true) {
    write.currentDocument = { exists: true };
  } else if (exists === false) {
    write.currentDocument = { exists: false };
  }
  return write;
}

async function restGetDoc(relPath, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(restDocumentUrl(relPath), {
      method: 'GET',
      headers,
      signal: controller.signal
    });
    if (res.status === 404) return null;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || `Firestore HTTP ${res.status}`;
      const err = new Error(msg);
      if (res.status === 403) err.code = 'permission-denied';
      throw err;
    }
    return decodeRestDoc(json);
  } finally {
    clearTimeout(timer);
  }
}

async function restListCollection(relPath, headers) {
  const clean = String(relPath || '').replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length < 1) return [];
  const collectionId = parts[parts.length - 1];
  const parentRelPath = parts.slice(0, -1).join('/');
  const runQueryUrl = parentRelPath
    ? `${restDocumentUrl(parentRelPath)}:runQuery`
    : `https://firestore.googleapis.com/v1/${restDatabaseRoot()}:runQuery`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(runQueryUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit: 500
        }
      }),
      signal: controller.signal
    });
    if (res.status === 404) return [];
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const errObj = Array.isArray(json) ? json[0]?.error : json?.error;
      const msg = errObj?.message || `Firestore HTTP ${res.status}`;
      const err = new Error(msg);
      if (res.status === 403) err.code = 'permission-denied';
      throw err;
    }
    const docs = [];
    if (Array.isArray(json)) {
      for (const row of json) {
        if (row?.document) {
          const parsed = decodeRestDoc(row.document);
          if (parsed) docs.push(parsed);
        }
      }
    }
    return docs;
  } finally {
    clearTimeout(timer);
  }
}

async function restCommitWrites(writes, headersOverride = null) {
  if (!writes.length) return;
  const headers = headersOverride || (await getAuthHeaders());
  const url = `https://firestore.googleapis.com/v1/${restDatabaseRoot()}:commit`;
  for (let i = 0; i < writes.length; i += 350) {
    const chunk = writes.slice(i, i + 350);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ writes: chunk }),
        signal: controller.signal
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = json?.error?.message || `Firestore commit HTTP ${res.status}`;
        const err = new Error(msg);
        if (res.status === 403) err.code = 'permission-denied';
        if (res.status === 404) err.code = 'not-found';
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

async function restDeleteDoc(relPath, headersOverride = null) {
  const headers = headersOverride || (await getAuthHeaders());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(restDocumentUrl(relPath), {
      method: 'DELETE',
      headers,
      signal: controller.signal
    });
    if (res.status === 404 || res.ok) return;
    const json = await res.json().catch(() => ({}));
    const msg = json?.error?.message || `Firestore delete HTTP ${res.status}`;
    const err = new Error(msg);
    if (res.status === 403) err.code = 'permission-denied';
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function sortCourses(list) {
  return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

function sortClasses(list) {
  return [...list].sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay));
}

function sortNotes(list) {
  return [...list].sort((a, b) => {
    if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const aRem = effectiveDisplayTriggerMillis(a) ?? Number.MAX_SAFE_INTEGER;
    const bRem = effectiveDisplayTriggerMillis(b) ?? Number.MAX_SAFE_INTEGER;
    if (aRem !== bRem) return aRem - bRem;
    return (b.updatedAtMillis || 0) - (a.updatedAtMillis || 0);
  });
}

function sortAcademicItems(list) {
  return [...list].sort((a, b) => {
    const aDue = a.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
    if (aDue !== bDue) return aDue - bDue;
    return (a.title || '').localeCompare(b.title || '');
  });
}

function sortGeminiChats(list) {
  return [...list].sort((a, b) => {
    const aTime = Number(a.updatedAtMillis || a.createdAtMillis || 0);
    const bTime = Number(b.updatedAtMillis || b.createdAtMillis || 0);
    return bTime - aTime;
  });
}

function sortAnnouncements(list) {
  return [...list].sort((a, b) => {
    const aTime = Number(a.postedAtMillis || 0);
    const bTime = Number(b.postedAtMillis || 0);
    if (bTime !== aTime) return bTime - aTime;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
}

async function fetchWorkspaceViaRest(uid, handlers) {
  if (!uid || !loadedProjectId || activeWorkspaceUid !== uid) return false;
  const headers = await getAuthHeaders();
  const [profile, courses, classes, notes, items, announcements, canvasDoc, geminiChats, aiSub, aiPaymentReq] = await Promise.all([
    restGetDoc(`users/${uid}`, headers),
    restListCollection(`users/${uid}/courses`, headers),
    restListCollection(`users/${uid}/class_sessions`, headers),
    restListCollection(`users/${uid}/personal_notes`, headers),
    restListCollection(`users/${uid}/academic_items`, headers),
    restListCollection(`users/${uid}/announcements`, headers).catch(() => []),
    restGetDoc(`users/${uid}/integrations/canvas`, headers).catch(() => null),
    restListCollection(`users/${uid}/gemini_chats`, headers).catch(() => []),
    restGetDoc(`users/${uid}/ai_access/subscription`, headers).catch(() => null),
    restGetDoc(`ai_payment_requests/${uid}`, headers).catch(() => null)
  ]);

  if (activeWorkspaceUid !== uid) return false;
  handlers?.onHealthy?.();
  handlers?.onProfile?.(profile, { fromCache: false });
  handlers?.onCourses?.(sortCourses(courses), { fromCache: false, empty: courses.length === 0 });
  handlers?.onClasses?.(sortClasses(classes), { fromCache: false, empty: classes.length === 0 });
  handlers?.onNotes?.(sortNotes(notes), { fromCache: false, empty: notes.length === 0 });
  handlers?.onItems?.(sortAcademicItems(items), { fromCache: false, empty: items.length === 0 });
  handlers?.onAnnouncements?.(sortAnnouncements(announcements), { fromCache: false, empty: announcements.length === 0 });
  handlers?.onCanvasIntegration?.(canvasDoc, { fromCache: false });
  handlers?.onGeminiChats?.(sortGeminiChats(geminiChats), { fromCache: false, empty: geminiChats.length === 0 });
  handlers?.onAiSubscription?.(aiSub, { fromCache: false });
  handlers?.onAiPaymentRequest?.(aiPaymentReq, { fromCache: false });
  return true;
}

function activateRestWorkspaceFallback() {
  sdkStreamBroken = true;
  if (!activeWorkspaceUid || !activeWorkspaceHandlers) return;
  if (restFallbackActivated) return;
  restFallbackActivated = true;

  if (activeWorkspaceCleanup) {
    try {
      activeWorkspaceCleanup();
    } catch {
      // Ignore SDK teardown errors after queue assertion
    }
    activeWorkspaceCleanup = null;
  }

  const uid = activeWorkspaceUid;
  const handlers = activeWorkspaceHandlers;
  let stopped = false;

  const runPull = () => {
    if (stopped || activeWorkspaceUid !== uid) return;
    fetchWorkspaceViaRest(uid, handlers).catch((restErr) => {
      if (!stopped) {
        handlers.onError?.(friendlyCloudError(restErr));
      }
    });
  };

  runPull();
  const timer = setInterval(() => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      runPull();
    }
  }, 20000);

  activeWorkspaceCleanup = () => {
    stopped = true;
    clearInterval(timer);
    restFallbackActivated = false;
  };
}

let globalAssertionGuardInstalled = false;
function installGlobalAssertionGuard() {
  if (globalAssertionGuardInstalled || typeof window === 'undefined') return;
  globalAssertionGuardInstalled = true;

  window.addEventListener('error', (event) => {
    const err = event?.error || event?.message || '';
    if (isInternalAssertionError(err)) {
      event.preventDefault?.();
      console.warn('Caught Firestore Web SDK internal assertion; switching to REST sync.');
      activateRestWorkspaceFallback();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (isInternalAssertionError(event?.reason)) {
      event.preventDefault?.();
      console.warn('Caught Firestore Web SDK async rejection; switching to REST sync.');
      activateRestWorkspaceFallback();
    }
  });
}

async function getOptionalAppCheckHeaders() {
  const token = await getOptionalAppCheckToken(1200);
  return token ? { 'X-Firebase-AppCheck': token } : {};
}

function decodeJwtDiagnostic(idToken, expectedProjectId, expectedUid) {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length < 2) return { aud: '', sub: '', tag: 'tok:malformed' };
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const payload = JSON.parse(atob(b64 + pad));
    const aud = String(payload?.aud || '');
    const sub = String(payload?.sub || payload?.user_id || '');
    const prov = String(payload?.firebase?.sign_in_provider || 'none');
    const audTag = aud === expectedProjectId ? 'aud=ok' : `aud=${aud || 'empty'}`;
    const subTag = sub === expectedUid
      ? `uid=${sub.slice(0, 6)}`
      : `uid!=${sub.slice(0, 6)}/${String(expectedUid).slice(0, 6)}`;
    return { aud, sub, prov, tag: `${audTag} ${subTag} prov=${prov}` };
  } catch {
    return { aud: '', sub: '', prov: '', tag: 'tok:unparsed' };
  }
}

async function probeFirestoreRestWeb(projectId, targetDbId, uid, idToken, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(targetDbId)}/documents/users/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { ...extraHeaders, Authorization: `Bearer ${idToken}` },
      signal: controller.signal
    });
    let errStatus = '';
    let errMsg = '';
    try {
      const json = await res.json();
      if (json?.error) {
        errStatus = String(json.error.status || '');
        errMsg = String(json.error.message || '');
      }
    } catch {
      // Non-JSON body
    }
    return { status: res.status, errStatus, errMsg };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeWorkspaceRestHealth(uidOverride = '', { forceTokenRefresh = false } = {}) {
  const projectId = loadedProjectId;
  const dbId = loadedDatabaseId || '(default)';
  const user = authInstance?.currentUser;
  const uid = uidOverride || user?.uid || '';
  if (!projectId || !uid || !user) {
    return { ok: false, message: 'Sign in required for cloud sync.' };
  }
  let idToken = '';
  try {
    idToken = await withFirestoreTimeout(user.getIdToken(forceTokenRefresh), 5000, 'Auth token');
  } catch {
    return { ok: false, message: `Sign-in token unavailable for ${projectId} — try signing out and back in.` };
  }
  const extraHeaders = await getOptionalAppCheckHeaders();
  const jwtDiag = decodeJwtDiagnostic(idToken, projectId, uid);
  try {
    const [userProbe, coursesProbe] = await Promise.all([
      probeFirestoreRestWeb(projectId, dbId, uid, idToken, extraHeaders),
      probeFirestoreRestRunQueryWeb(projectId, dbId, `users/${encodeURIComponent(uid)}`, 'courses', idToken, extraHeaders).catch(() => null)
    ]);
    const effective = userProbe.status === 403 || userProbe.status === 401
      ? userProbe
      : (coursesProbe && coursesProbe.status >= 400 ? coursesProbe : userProbe);
    const msgLower = (effective.errMsg || '').toLowerCase();
    const shortMsg = (effective.errMsg || '').slice(0, 140) || `HTTP ${effective.status}`;
    const probeTag = `[u:${userProbe.status} q:${coursesProbe?.status ?? 'err'} ${jwtDiag.tag}]`;
    if (effective.status === 200 || effective.status === 404 && !(msgLower.includes('database') && msgLower.includes('does not exist'))) {
      return { ok: true, status: effective.status };
    }
    if (effective.status === 404 && msgLower.includes('database') && msgLower.includes('does not exist')) {
      if (dbId !== '(default)') {
        const defProbe = await probeFirestoreRestWeb(projectId, '(default)', uid, idToken, extraHeaders).catch(() => null);
        const defaultExists = defProbe && (defProbe.status === 200 || (defProbe.status === 404 && !defProbe.errMsg.toLowerCase().includes('database')));
        if (defaultExists) {
          return { ok: false, status: 404, message: `Firestore DB '${dbId}' not found in '${projectId}' ('(default)' exists). Check FIRESTORE_DATABASE_ID.` };
        }
      }
      return { ok: false, status: 404, message: `Firestore DB '${dbId}' does not exist in '${projectId}'. Create Firestore Database in Firebase Console.` };
    }
    if (effective.status === 403 && (msgLower.includes('api has not been used') || msgLower.includes('disabled'))) {
      return { ok: false, status: 403, message: `Cloud Firestore API is disabled in '${projectId}'. Enable Firestore in Firebase Console.` };
    }
    if ((effective.status === 401 || effective.status === 403) && (msgLower.includes('app check') || msgLower.includes('attestation'))) {
      return { ok: false, status: effective.status, message: `Firebase App Check rejected Web on '${projectId}' (${dbId}). ${probeTag}` };
    }
    if ((effective.status === 401 || effective.status === 403) && jwtDiag.aud && jwtDiag.aud !== projectId) {
      return { ok: false, status: effective.status, message: `Signed-in session belongs to '${jwtDiag.aud}' instead of '${projectId}' — sign out in Account and sign back in. ${probeTag}` };
    }
    if (effective.status === 403) {
      return { ok: false, status: 403, message: `Firestore rules denied access on '${projectId}' (${dbId}): ${shortMsg} ${probeTag}` };
    }
    if (effective.status === 401) {
      return { ok: false, status: 401, message: `Firebase auth rejected on '${projectId}' (${dbId}): ${shortMsg} ${probeTag}` };
    }
    if (effective.status === 429 || effective.errStatus === 'RESOURCE_EXHAUSTED') {
      return { ok: false, status: 429, message: `Firestore daily quota exceeded on '${projectId}'.` };
    }
    return { ok: false, status: effective.status, message: `Firestore HTTP ${effective.status} on '${projectId}' (${dbId}): ${shortMsg}` };
  } catch (netErr) {
    return { ok: false, status: 0, message: `Cannot reach firestore.googleapis.com (${netErr?.name || 'NetworkError'}). Check Wi-Fi, VPN, or Private DNS.` };
  }
}

async function probeFirestoreRestRunQueryWeb(projectId, targetDbId, parentSubPath, collectionId, idToken, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(targetDbId)}/documents/${parentSubPath}:runQuery`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        ...extraHeaders,
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit: 1
        }
      }),
      signal: controller.signal
    });
    let errStatus = '';
    let errMsg = '';
    try {
      const json = await res.json();
      const errObj = Array.isArray(json) ? json[0]?.error : json?.error;
      if (errObj) {
        errStatus = String(errObj.status || '');
        errMsg = String(errObj.message || '');
      }
    } catch {
      // Non-JSON body
    }
    return { status: res.status, errStatus, errMsg };
  } finally {
    clearTimeout(timer);
  }
}

export async function diagnoseFirestoreRestError(err, uidOverride = '') {
  if (isInternalAssertionError(err)) {
    return 'Switching cloud sync to safe REST mode…';
  }
  const code = String(err?.code || '').toLowerCase();
  if (!isOfflineFirestoreError(err) && code !== 'permission-denied') {
    return friendlyCloudError(err);
  }
  const projectId = loadedProjectId;
  const dbId = loadedDatabaseId || '(default)';
  const user = authInstance?.currentUser;
  const uid = uidOverride || user?.uid || '';
  if (!projectId || !uid || !user) {
    return friendlyCloudError(err);
  }
  const health = await probeWorkspaceRestHealth(uid, { forceTokenRefresh: code === 'permission-denied' });
  if (health.ok) {
    if (code === 'permission-denied') {
      return '';
    }
    return `Firestore HTTPS works (${projectId} / ${dbId}), but live stream failed (${err?.code || 'offline'}). Try refreshing or disabling ad-blocker/VPN.`;
  }
  return health.message || friendlyCloudError(err);
}


class FirestoreTimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FirestoreTimeoutError';
    this.code = 'deadline-exceeded';
  }
}

export function withFirestoreTimeout(promise, ms = 12000, label = 'Cloud sync') {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new FirestoreTimeoutError(`${label} timed out after ${Math.round(ms / 1000)}s.`));
      }, ms);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function commitWriteWithTimeout(promise, ms = 8000, label = 'Cloud save') {
  try {
    await withFirestoreTimeout(promise, ms, label);
    return { queuedOffline: false };
  } catch (err) {
    if (err instanceof FirestoreTimeoutError || isOfflineFirestoreError(err)) {
      console.warn(`${label} queued for background cloud sync:`, err?.message || err);
      return { queuedOffline: true };
    }
    throw err;
  }
}

// --- GEMINI AI SUBSCRIPTION (ALIPAYHK) & ADMIN APPROVALS ---

export const ADMIN_EMAILS = ['jeffreythepie@gmail.com', 'jeffrey.ho@hkaa.edu.hk'];
export const ADMIN_EMAIL = ADMIN_EMAILS[0];
export const DEFAULT_MONTHLY_AI_LIMIT = 100;
export const FREE_LITE_REQUESTS_LIMIT = 100;
export const FLASH_PACK_REQUESTS = 100;
export const FLASH_PACK_PRICE_HKD = 8;
export const HYDROGEN_PACK_REQUESTS = 100;
export const HYDROGEN_PACK_PRICE_HKD = 15;
export const NEON_PACK_REQUESTS = 50;
export const NEON_PACK_PRICE_HKD = 20;
export const BUNDLE_ALL_NEON_REQUESTS = 80;
export const BUNDLE_ALL_PRICE_HKD = 50;
export const BUNDLE_ALL_TOTAL_REQUESTS = BUNDLE_ALL_NEON_REQUESTS + HYDROGEN_PACK_REQUESTS + FLASH_PACK_REQUESTS;
export const TOPUP_REQUESTS_AMOUNT = 100;
export const TOPUP_PRICE_HKD = 5;

export const AI_PLAN_CATALOG = {
  BUNDLE_ALL: {
    id: 'BUNDLE_ALL',
    name: 'All-in-One Bundle',
    priceHkd: BUNDLE_ALL_PRICE_HKD,
    monthlyLimit: BUNDLE_ALL_TOTAL_REQUESTS,
    subtitle: '80 Neon + 100 Hydrogen + 100 Flash 3.8 · 30 days',
    summary: 'All 3 models unlocked for 30 days with separate request counters (280 total).'
  },
  NEON: {
    id: 'NEON',
    name: 'Neon 4',
    priceHkd: NEON_PACK_PRICE_HKD,
    monthlyLimit: NEON_PACK_REQUESTS,
    subtitle: 'Gemini 4 Neon · 50 requests / 30 days',
    summary: 'Flagship reasoning for hardest math, STEM, coding & exam prep.'
  },
  HYDROGEN: {
    id: 'HYDROGEN',
    name: 'Hydrogen 4',
    priceHkd: HYDROGEN_PACK_PRICE_HKD,
    monthlyLimit: HYDROGEN_PACK_REQUESTS,
    subtitle: 'Gemini 4 Hydrogen · 100 requests / 30 days',
    summary: 'Strong STEM, essays, math & Circle to Search reasoning.'
  },
  FLASH_38: {
    id: 'FLASH_38',
    name: 'Flash 3.8',
    priceHkd: FLASH_PACK_PRICE_HKD,
    monthlyLimit: FLASH_PACK_REQUESTS,
    subtitle: 'Gemini 3.8 Flash · 100 requests / 30 days',
    summary: 'Fast everyday homework, worksheets & Live Screen help.'
  },
  TOPUP_100: {
    id: 'TOPUP_100',
    name: '+100 Requests Top-Up',
    priceHkd: TOPUP_PRICE_HKD,
    bonusRequests: TOPUP_REQUESTS_AMOUNT,
    subtitle: '+100 extra requests (Flash 3.8 / Hydrogen) · 30 days',
    summary: 'Adds +100 requests to your active Flash 3.8 or Hydrogen pack.'
  }
};

export function isAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return ADMIN_EMAILS.includes(email);
}

function currentActorEmail() {
  const email = String(authInstance?.currentUser?.email || '').trim().toLowerCase();
  return email || ADMIN_EMAIL;
}

export function currentCycleKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function hasExplicitBuckets(sub) {
  if (!sub) return false;
  return (
    Number(sub.neonLimit || 0) > 0 ||
    Number(sub.hydrogenLimit || 0) > 0 ||
    Number(sub.flashLimit || 0) > 0
  );
}

function buildModelBucket(model, shortLabel, limitRaw, usedRaw, expRaw, nowMs) {
  const limit = Math.max(0, Math.min(10000, Math.round(Number(limitRaw || 0))));
  const used = Math.max(0, Math.min(limit, Math.round(Number(usedRaw || 0))));
  const expiresAtMillis = Math.max(0, Number(expRaw || 0));
  const isActiveWindow = limit > 0 && expiresAtMillis > nowMs;
  const activeLimit = isActiveWindow ? limit : 0;
  const activeUsed = isActiveWindow ? used : 0;
  const remaining = isActiveWindow ? Math.max(0, activeLimit - activeUsed) : 0;
  return {
    model,
    shortLabel,
    limit: activeLimit,
    used: activeUsed,
    remaining,
    expiresAtMillis,
    isActiveWindow,
    isOwned: activeLimit > 0 && isActiveWindow,
    isUsable: activeLimit > 0 && isActiveWindow && remaining > 0
  };
}

export function evaluateAiAccess(user, subscription, nowMs = Date.now()) {
  const freeLiteUsed = Math.max(
    0,
    Math.min(FREE_LITE_REQUESTS_LIMIT, Math.round(Number(subscription?.freeLiteUsed || 0)))
  );
  const freeLiteRemaining = Math.max(0, FREE_LITE_REQUESTS_LIMIT - freeLiteUsed);

  if (isAdminUser(user)) {
    const unlimitedBucket = (model, shortLabel) => ({
      model,
      shortLabel,
      limit: Infinity,
      used: 0,
      remaining: Infinity,
      expiresAtMillis: 0,
      isActiveWindow: true,
      isOwned: true,
      isUsable: true
    });
    return {
      allowed: true,
      isAdmin: true,
      plan: 'BUNDLE_ALL',
      effectiveTier: 'BUNDLE_ALL',
      planLabel: 'Admin · Unlimited',
      requestsUsed: 0,
      monthlyLimit: Infinity,
      remaining: Infinity,
      expiresAtMillis: 0,
      reason: 'admin',
      usesPerModelBuckets: true,
      neonQuota: unlimitedBucket('NEON', 'Neon'),
      hydrogenQuota: unlimitedBucket('HYDROGEN', 'Hydrogen'),
      flashQuota: unlimitedBucket('FLASH_38', 'Flash 3.8'),
      activeModelBuckets: [],
      canRequestTopUp: false,
      canAddModels: false,
      freeLiteLimit: FREE_LITE_REQUESTS_LIMIT,
      freeLiteUsed: 0,
      freeLiteRemaining: Infinity,
      hasPaidOrAdminAccess: true,
      canChat: true,
      isUsingFreeLite: false
    };
  }

  const rawPlan = String(subscription?.plan || 'NONE').toUpperCase();
  const validPlan =
    rawPlan === 'BUNDLE_ALL' || rawPlan === 'NEON' || rawPlan === 'HYDROGEN' || rawPlan === 'FLASH_38'
      ? rawPlan
      : 'NONE';

  const emptyNeon = buildModelBucket('NEON', 'Neon', 0, 0, 0, nowMs);
  const emptyHydrogen = buildModelBucket('HYDROGEN', 'Hydrogen', 0, 0, 0, nowMs);
  const emptyFlash = buildModelBucket('FLASH_38', 'Flash 3.8', 0, 0, 0, nowMs);

  const withFreeMeta = (base) => {
    const hasPaidOrAdminAccess = Boolean(base.isAdmin || base.allowed);
    const canChat = hasPaidOrAdminAccess || freeLiteRemaining > 0;
    return {
      ...base,
      freeLiteLimit: FREE_LITE_REQUESTS_LIMIT,
      freeLiteUsed,
      freeLiteRemaining,
      hasPaidOrAdminAccess,
      canChat,
      isUsingFreeLite: !hasPaidOrAdminAccess && freeLiteRemaining > 0
    };
  };

  if (!subscription || (validPlan === 'NONE' && !hasExplicitBuckets(subscription))) {
    return withFreeMeta({
      allowed: false,
      isAdmin: false,
      plan: 'NONE',
      effectiveTier: 'NONE',
      planLabel: freeLiteRemaining > 0 ? 'Gemini 3.5 Lite (Free)' : 'Free Limit Reached',
      requestsUsed: 0,
      monthlyLimit: DEFAULT_MONTHLY_AI_LIMIT,
      remaining: 0,
      expiresAtMillis: 0,
      reason: 'no_plan',
      usesPerModelBuckets: false,
      neonQuota: emptyNeon,
      hydrogenQuota: emptyHydrogen,
      flashQuota: emptyFlash,
      activeModelBuckets: [],
      canRequestTopUp: false,
      canAddModels: true
    });
  }

  if (hasExplicitBuckets(subscription)) {
    const neonQuota = buildModelBucket(
      'NEON', 'Neon',
      subscription.neonLimit, subscription.neonUsed, subscription.neonExpiresAtMillis, nowMs
    );
    const hydrogenQuota = buildModelBucket(
      'HYDROGEN', 'Hydrogen',
      subscription.hydrogenLimit, subscription.hydrogenUsed, subscription.hydrogenExpiresAtMillis, nowMs
    );
    const flashQuota = buildModelBucket(
      'FLASH_38', 'Flash 3.8',
      subscription.flashLimit, subscription.flashUsed, subscription.flashExpiresAtMillis, nowMs
    );
    const activeModelBuckets = [neonQuota, hydrogenQuota, flashQuota].filter((b) => b.isOwned);
    const maxExp = Math.max(
      Number(subscription.expiresAtMillis || 0),
      Number(subscription.neonExpiresAtMillis || 0),
      Number(subscription.hydrogenExpiresAtMillis || 0),
      Number(subscription.flashExpiresAtMillis || 0)
    );
    if (activeModelBuckets.length === 0) {
      return withFreeMeta({
        allowed: false,
        isAdmin: false,
        plan: validPlan,
        effectiveTier: 'NONE',
        planLabel: 'Expired',
        requestsUsed: Math.max(0, Number(subscription.requestsUsed || 0)),
        monthlyLimit: Math.max(0, Number(subscription.monthlyLimit || 0)),
        remaining: 0,
        expiresAtMillis: maxExp,
        reason: 'expired',
        usesPerModelBuckets: true,
        neonQuota,
        hydrogenQuota,
        flashQuota,
        activeModelBuckets: [],
        canRequestTopUp: false,
        canAddModels: true
      });
    }
    const totalLimit = activeModelBuckets.reduce((sum, b) => sum + b.limit, 0);
    const totalUsed = activeModelBuckets.reduce((sum, b) => sum + b.used, 0);
    const totalRemaining = activeModelBuckets.reduce((sum, b) => sum + b.remaining, 0);
    const derivedPlan =
      activeModelBuckets.length === 3
        ? 'BUNDLE_ALL'
        : neonQuota.isOwned
          ? 'NEON'
          : hydrogenQuota.isOwned
            ? 'HYDROGEN'
            : 'FLASH_38';
    const planLabel =
      activeModelBuckets.length === 3
        ? 'All-in-One Bundle'
        : activeModelBuckets.map((b) => b.shortLabel).join(' + ');
    return withFreeMeta({
      allowed: totalRemaining > 0,
      isAdmin: false,
      plan: derivedPlan,
      effectiveTier: totalRemaining > 0 ? derivedPlan : 'NONE',
      planLabel,
      requestsUsed: totalUsed,
      monthlyLimit: totalLimit,
      remaining: totalRemaining,
      expiresAtMillis: maxExp,
      reason: totalRemaining > 0 ? 'active' : 'quota_reached',
      usesPerModelBuckets: true,
      neonQuota,
      hydrogenQuota,
      flashQuota,
      activeModelBuckets,
      canRequestTopUp: hydrogenQuota.isOwned || flashQuota.isOwned,
      canAddModels: true
    });
  }

  // Backwards-compatible legacy single-pool subscription
  const monthlyLimit = Math.max(0, Number(subscription?.monthlyLimit ?? DEFAULT_MONTHLY_AI_LIMIT) || 0);
  const expiresAtMillis = Number(subscription?.expiresAtMillis || 0);
  const cycleNow = currentCycleKey(nowMs);
  const subCycle = String(subscription?.cycleKey || '');
  const requestsUsed = subCycle === cycleNow ? Math.max(0, Number(subscription?.requestsUsed || 0)) : 0;
  const remaining = Math.max(0, monthlyLimit - requestsUsed);
  const legacyPlanName =
    validPlan === 'NEON' ? 'Neon 4' : validPlan === 'HYDROGEN' ? 'Hydrogen 4' : 'Flash 3.8';

  if (expiresAtMillis > 0 && nowMs > expiresAtMillis) {
    return withFreeMeta({
      allowed: false,
      isAdmin: false,
      plan: validPlan,
      effectiveTier: 'NONE',
      planLabel: `${legacyPlanName} (Expired)`,
      requestsUsed,
      monthlyLimit,
      remaining: 0,
      expiresAtMillis,
      reason: 'expired',
      usesPerModelBuckets: false,
      neonQuota: emptyNeon,
      hydrogenQuota: emptyHydrogen,
      flashQuota: emptyFlash,
      activeModelBuckets: [],
      canRequestTopUp: false,
      canAddModels: true
    });
  }

  const neonQuota =
    validPlan === 'NEON'
      ? buildModelBucket('NEON', 'Neon', monthlyLimit, requestsUsed, expiresAtMillis || nowMs + 86400000, nowMs)
      : emptyNeon;
  const hydrogenQuota =
    validPlan === 'HYDROGEN'
      ? buildModelBucket('HYDROGEN', 'Hydrogen', monthlyLimit, requestsUsed, expiresAtMillis || nowMs + 86400000, nowMs)
      : emptyHydrogen;
  const flashQuota =
    validPlan === 'FLASH_38'
      ? buildModelBucket('FLASH_38', 'Flash 3.8', monthlyLimit, requestsUsed, expiresAtMillis || nowMs + 86400000, nowMs)
      : emptyFlash;
  const activeModelBuckets = [neonQuota, hydrogenQuota, flashQuota].filter((b) => b.isOwned);

  return withFreeMeta({
    allowed: remaining > 0,
    isAdmin: false,
    plan: validPlan,
    effectiveTier: remaining > 0 ? validPlan : 'NONE',
    planLabel: legacyPlanName,
    requestsUsed,
    monthlyLimit,
    remaining,
    expiresAtMillis,
    reason: remaining > 0 ? 'active' : 'quota_reached',
    usesPerModelBuckets: false,
    neonQuota,
    hydrogenQuota,
    flashQuota,
    activeModelBuckets,
    canRequestTopUp: validPlan === 'FLASH_38' || validPlan === 'HYDROGEN',
    canAddModels: true
  });
}

async function fetchFreshAiSubscriptionDoc(uid) {
  try {
    const headers = await getAuthHeaders();
    return await restGetDoc(`users/${uid}/ai_access/subscription`, headers);
  } catch {
    return null;
  }
}

async function commitAiQuotaFields(uid, fields, updateOnlyFields) {
  // Prefer direct Firestore REST commit so quota increments never get silently stuck in a
  // timed-out WebChannel offline queue and roll back on the next snapshot.
  try {
    await restCommitWrites([
      buildRestWrite({
        relPath: `users/${uid}/ai_access/subscription`,
        fields: {
          ...fields,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields
      })
    ]);
    return { confirmedServer: true };
  } catch (restErr) {
    if (restErr?.code === 'permission-denied' || restErr?.code === 'not-found') {
      throw restErr;
    }
    if (!dbInstance || !firebaseModules || sdkStreamBroken) {
      throw restErr;
    }
    const { fsMod } = firebaseModules;
    const ref = fsMod.doc(dbInstance, 'users', uid, 'ai_access', 'subscription');
    await withFirestoreTimeout(
      fsMod.updateDoc(ref, {
        ...fields,
        updatedAt: fsMod.serverTimestamp()
      }),
      8000,
      'AI quota update'
    );
    return { confirmedServer: true };
  }
}

export async function consumeAiRequestQuotaCloud(uid, currentSubscription, usedModel = 'FLASH_38') {
  if (!uid || !currentSubscription) return null;

  const attemptConsume = async (baseSub) => {
    const nowMs = Date.now();
    if (!baseSub) return null;

    if (hasExplicitBuckets(baseSub)) {
      const normalizedModel = String(usedModel || 'FLASH_38').toUpperCase();
      const spec =
        normalizedModel === 'NEON'
          ? { usedField: 'neonUsed', limitField: 'neonLimit', expField: 'neonExpiresAtMillis' }
          : normalizedModel === 'HYDROGEN'
            ? { usedField: 'hydrogenUsed', limitField: 'hydrogenLimit', expField: 'hydrogenExpiresAtMillis' }
            : { usedField: 'flashUsed', limitField: 'flashLimit', expField: 'flashExpiresAtMillis' };
      const limit = Math.max(0, Math.round(Number(baseSub[spec.limitField] || 0)));
      const currentUsed = Math.max(0, Math.round(Number(baseSub[spec.usedField] || 0)));
      const exp = Number(baseSub[spec.expField] || 0);
      if (limit <= 0 || exp <= nowMs || currentUsed >= limit) {
        return baseSub;
      }
      const nextBucketUsed = currentUsed + 1;
      const nextTotalUsed = Math.max(0, Math.round(Number(baseSub.requestsUsed || 0))) + 1;

      await commitAiQuotaFields(
        uid,
        {
          [spec.usedField]: nextBucketUsed,
          requestsUsed: nextTotalUsed
        },
        [spec.usedField, 'requestsUsed']
      );

      return {
        ...baseSub,
        [spec.usedField]: nextBucketUsed,
        requestsUsed: nextTotalUsed
      };
    }

    // Legacy single-pool decrement
    const cycleNow = currentCycleKey(nowMs);
    const prevCycle = String(baseSub.cycleKey || '');
    const isNewCycle = prevCycle !== cycleNow && cycleNow > prevCycle;
    const nextUsed = isNewCycle
      ? 1
      : Math.max(0, Math.round(Number(baseSub.requestsUsed || 0))) + 1;
    const nextCycle = isNewCycle ? cycleNow : (prevCycle || cycleNow);

    await commitAiQuotaFields(
      uid,
      {
        requestsUsed: nextUsed,
        cycleKey: nextCycle
      },
      ['requestsUsed', 'cycleKey']
    );

    return {
      ...baseSub,
      requestsUsed: nextUsed,
      cycleKey: nextCycle
    };
  };

  // Always read the freshest server baseline first so concurrent tabs or stale cache
  // never violate Firestore's strict `+1` rule and roll back the counter.
  const freshRemote = await fetchFreshAiSubscriptionDoc(uid);
  const initialBase = freshRemote || currentSubscription;

  try {
    return await attemptConsume(initialBase);
  } catch (err) {
    // If another device/tab incremented simultaneously, re-read server once and retry.
    const retryRemote = await fetchFreshAiSubscriptionDoc(uid);
    if (retryRemote) {
      return await attemptConsume(retryRemote);
    }
    throw err;
  }
}

export async function consumeFreeLiteQuotaCloud(user, currentSubscription = null) {
  const uid = user?.uid;
  if (!uid) return currentSubscription;
  const freshRemote = await fetchFreshAiSubscriptionDoc(uid);
  const baseSub = freshRemote || currentSubscription;

  if (baseSub) {
    const currentUsed = Math.max(
      0,
      Math.min(FREE_LITE_REQUESTS_LIMIT, Math.round(Number(baseSub.freeLiteUsed || 0)))
    );
    if (currentUsed >= FREE_LITE_REQUESTS_LIMIT) {
      return baseSub;
    }
    const nextFreeUsed = Math.min(FREE_LITE_REQUESTS_LIMIT, currentUsed + 1);
    try {
      await commitAiQuotaFields(uid, { freeLiteUsed: nextFreeUsed }, ['freeLiteUsed']);
      return {
        ...baseSub,
        freeLiteUsed: nextFreeUsed
      };
    } catch (err) {
      const retryRemote = await fetchFreshAiSubscriptionDoc(uid);
      if (retryRemote) {
        const retryUsed = Math.max(
          0,
          Math.min(FREE_LITE_REQUESTS_LIMIT, Math.round(Number(retryRemote.freeLiteUsed || 0)))
        );
        if (retryUsed >= FREE_LITE_REQUESTS_LIMIT) return retryRemote;
        const retryNext = Math.min(FREE_LITE_REQUESTS_LIMIT, retryUsed + 1);
        await commitAiQuotaFields(uid, { freeLiteUsed: retryNext }, ['freeLiteUsed']);
        return { ...retryRemote, freeLiteUsed: retryNext };
      }
      throw err;
    }
  }

  const cycleKey = currentCycleKey();
  const cleanEmail = String(user.email || currentSubscription?.email || '').trim().slice(0, 200);
  const cleanName = String(user.displayName || currentSubscription?.displayName || '').trim().slice(0, 120);
  const existingRemote = null;

  if (existingRemote) {
    const remoteUsed = Math.max(
      0,
      Math.min(FREE_LITE_REQUESTS_LIMIT, Math.round(Number(existingRemote.freeLiteUsed || 0)))
    );
    const updatedUsed = Math.min(FREE_LITE_REQUESTS_LIMIT, remoteUsed + 1);
    if (updatedUsed > remoteUsed) {
      await runSdkOrRest(
        async () => {
          const { fsMod } = firebaseModules;
          const ref = fsMod.doc(dbInstance, 'users', uid, 'ai_access', 'subscription');
          await commitWriteWithTimeout(
            fsMod.updateDoc(ref, {
              freeLiteUsed: updatedUsed,
              updatedAt: fsMod.serverTimestamp()
            }),
            8000,
            'Free Lite quota update'
          );
        },
        async () => {
          await restCommitWrites([
            buildRestWrite({
              relPath: `users/${uid}/ai_access/subscription`,
              fields: {
                freeLiteUsed: updatedUsed,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: true,
              updateOnlyFields: ['freeLiteUsed']
            })
          ]);
        }
      );
    }
    return {
      ...existingRemote,
      freeLiteUsed: updatedUsed
    };
  }

  const initFields = {
    userId: uid,
    email: cleanEmail,
    displayName: cleanName,
    plan: 'NONE',
    monthlyLimit: 0,
    requestsUsed: 0,
    cycleKey,
    expiresAtMillis: 0,
    approvedBy: 'free-tier',
    freeLiteUsed: 1
  };

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'ai_access', 'subscription');
      await commitWriteWithTimeout(
        fsMod.setDoc(ref, {
          ...initFields,
          createdAt: fsMod.serverTimestamp(),
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Free Lite quota init'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}/ai_access/subscription`,
          fields: {
            ...initFields,
            createdAt: SERVER_TIMESTAMP_SENTINEL,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: false
        })
      ]);
    }
  );

  return initFields;
}

export async function submitAiPaymentRequestCloud(
  user,
  {
    requestedPlan,
    alipayNote = '',
    alipayPhone = '',
    receiptImageBase64 = '',
    receiptHash = '',
    aiVerified = false,
    aiSummary = '',
    aiExtractedAmountHkd = 0
  }
) {
  if (!user?.uid) throw new Error('Sign in required before requesting Gemini access.');
  const rawPlan = String(requestedPlan || '').trim().toUpperCase();
  const planPriceMap = {
    BUNDLE_ALL: BUNDLE_ALL_PRICE_HKD,
    NEON: NEON_PACK_PRICE_HKD,
    HYDROGEN: HYDROGEN_PACK_PRICE_HKD,
    FLASH_38: FLASH_PACK_PRICE_HKD,
    TOPUP_100: TOPUP_PRICE_HKD
  };
  const plan = Object.prototype.hasOwnProperty.call(planPriceMap, rawPlan) ? rawPlan : 'BUNDLE_ALL';
  const amountHkd = planPriceMap[plan];
  const cleanNote = String(alipayNote || '').trim().slice(0, 160);
  const rawPhone = String(alipayPhone || '').trim();
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const cleanPhone = (
    phoneDigits
      ? `${rawPhone.startsWith('+') ? '+' : ''}${phoneDigits}`
      : rawPhone
  ).slice(0, 40);
  if (!cleanNote) {
    throw new Error('Please enter your AlipayHK name before requesting access.');
  }
  if (phoneDigits.length < 6) {
    throw new Error('Please enter the phone number linked to the AlipayHK account you paid from.');
  }
  const cleanEmail = String(user.email || '').trim().slice(0, 200);
  const cleanName = String(user.displayName || '').trim().slice(0, 120);
  const nowMs = Date.now();

  const receiptExtras = {
    aiVerified: Boolean(aiVerified),
    aiExtractedAmountHkd: Math.max(0, Math.min(10000, Number(aiExtractedAmountHkd) || 0)),
    needsAdminReview: true
  };
  const cleanPreview = String(receiptImageBase64 || '').slice(0, 235000);
  const cleanHash = String(receiptHash || '').trim().slice(0, 128);
  const cleanSummary = String(aiSummary || '').trim().slice(0, 400);
  if (cleanPreview) receiptExtras.receiptImageBase64 = cleanPreview;
  if (cleanHash) receiptExtras.receiptHash = cleanHash;
  if (cleanSummary) receiptExtras.aiSummary = cleanSummary;

  const extraFieldKeys = Object.keys(receiptExtras);

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'ai_payment_requests', user.uid);
      const snap = await withFirestoreTimeout(fsMod.getDoc(ref), 9000, 'Check request');
      if (snap.exists()) {
        await commitWriteWithTimeout(
          fsMod.updateDoc(ref, {
            email: cleanEmail,
            displayName: cleanName,
            requestedPlan: plan,
            amountHkd,
            alipayNote: cleanNote,
            alipayPhone: cleanPhone,
            status: 'PENDING',
            adminNote: '',
            ...receiptExtras,
            updatedAtMillis: nowMs,
            updatedAt: fsMod.serverTimestamp()
          }),
          9000,
          'Update payment request'
        );
      } else {
        await commitWriteWithTimeout(
          fsMod.setDoc(ref, {
            userId: user.uid,
            email: cleanEmail,
            displayName: cleanName,
            requestedPlan: plan,
            amountHkd,
            alipayNote: cleanNote,
            alipayPhone: cleanPhone,
            status: 'PENDING',
            adminNote: '',
            ...receiptExtras,
            createdAtMillis: nowMs,
            updatedAtMillis: nowMs,
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp()
          }),
          9000,
          'Create payment request'
        );
      }
    },
    async () => {
      const headers = await getAuthHeaders();
      const existing = await restGetDoc(`ai_payment_requests/${user.uid}`, headers);
      if (existing) {
        await restCommitWrites(
          [
            buildRestWrite({
              relPath: `ai_payment_requests/${user.uid}`,
              fields: {
                email: cleanEmail,
                displayName: cleanName,
                requestedPlan: plan,
                amountHkd,
                alipayNote: cleanNote,
                alipayPhone: cleanPhone,
                status: 'PENDING',
                adminNote: '',
                ...receiptExtras,
                updatedAtMillis: nowMs,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: true,
              updateOnlyFields: [
                'email', 'displayName', 'requestedPlan', 'amountHkd',
                'alipayNote', 'alipayPhone', 'status', 'adminNote', 'updatedAtMillis',
                ...extraFieldKeys
              ]
            })
          ],
          headers
        );
      } else {
        await restCommitWrites(
          [
            buildRestWrite({
              relPath: `ai_payment_requests/${user.uid}`,
              fields: {
                userId: user.uid,
                email: cleanEmail,
                displayName: cleanName,
                requestedPlan: plan,
                amountHkd,
                alipayNote: cleanNote,
                alipayPhone: cleanPhone,
                status: 'PENDING',
                adminNote: '',
                ...receiptExtras,
                createdAtMillis: nowMs,
                updatedAtMillis: nowMs,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: false
            })
          ],
          headers
        );
      }
      if (activeWorkspaceHandlers && activeWorkspaceUid === user.uid) {
        fetchWorkspaceViaRest(user.uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function submitAutoVerifiedAiPaymentCloud(
  user,
  {
    requestedPlan,
    alipayNote = '',
    alipayPhone = '',
    receiptImageBase64 = '',
    receiptHash = '',
    aiSummary = '',
    aiExtractedAmountHkd = 0
  }
) {
  if (!user?.uid) throw new Error('Sign in required before unlocking Gemini access.');
  const rawPlan = String(requestedPlan || '').trim().toUpperCase();
  const planPriceMap = {
    BUNDLE_ALL: BUNDLE_ALL_PRICE_HKD,
    NEON: NEON_PACK_PRICE_HKD,
    HYDROGEN: HYDROGEN_PACK_PRICE_HKD,
    FLASH_38: FLASH_PACK_PRICE_HKD,
    TOPUP_100: TOPUP_PRICE_HKD
  };
  const plan = Object.prototype.hasOwnProperty.call(planPriceMap, rawPlan) ? rawPlan : 'BUNDLE_ALL';
  const amountHkd = planPriceMap[plan];
  const cleanNote = String(alipayNote || '').trim().slice(0, 160);
  const rawPhone = String(alipayPhone || '').trim();
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const cleanPhone = (
    phoneDigits
      ? `${rawPhone.startsWith('+') ? '+' : ''}${phoneDigits}`
      : rawPhone
  ).slice(0, 40);
  const cleanHash = String(receiptHash || '').trim().slice(0, 128);
  const cleanPreview = String(receiptImageBase64 || '').slice(0, 235000);
  const cleanSummary = String(aiSummary || '').trim().slice(0, 400);
  const extractedAmt = Math.max(0, Math.min(10000, Number(aiExtractedAmountHkd) || 0));

  if (!cleanNote) throw new Error('Please enter your AlipayHK name first.');
  if (phoneDigits.length < 6) {
    throw new Error('Please enter the phone number linked to the AlipayHK account you paid from.');
  }
  if (cleanPreview.length < 100 || cleanHash.length < 16) {
    throw new Error('Please attach your AlipayHK receipt screenshot.');
  }

  const cleanEmail = String(user.email || '').trim().slice(0, 200);
  const cleanName = String(user.displayName || '').trim().slice(0, 120);
  const headers = await getAuthHeaders();

  const [existingReq, existingSub] = await Promise.all([
    restGetDoc(`ai_payment_requests/${user.uid}`, headers).catch(() => null),
    restGetDoc(`users/${user.uid}/ai_access/subscription`, headers).catch(() => null)
  ]);

  if (existingReq?.receiptHash === cleanHash || existingSub?.lastAutoReceiptHash === cleanHash) {
    throw new Error('This AlipayHK receipt was already used to unlock access. Please upload a new receipt for another purchase.');
  }

  const nowMs = Date.now();
  const cycleKey = currentCycleKey(nowMs);
  const thirtyDaysFromNow = nowMs + 30 * 86400000;
  const b = seedBucketsFromExisting(existingSub, nowMs, cycleKey);

  if (plan === 'FLASH_38') {
    b.flashLimit = Math.min(500, b.flashLimit + FLASH_PACK_REQUESTS);
    b.flashExp = Math.max(b.flashExp, thirtyDaysFromNow);
  } else if (plan === 'HYDROGEN') {
    b.hydrogenLimit = Math.min(500, b.hydrogenLimit + HYDROGEN_PACK_REQUESTS);
    b.hydrogenExp = Math.max(b.hydrogenExp, thirtyDaysFromNow);
  } else if (plan === 'NEON') {
    b.neonLimit = Math.min(500, b.neonLimit + NEON_PACK_REQUESTS);
    b.neonExp = Math.max(b.neonExp, thirtyDaysFromNow);
  } else if (plan === 'BUNDLE_ALL') {
    b.neonLimit = Math.min(500, b.neonLimit + BUNDLE_ALL_NEON_REQUESTS);
    b.neonExp = Math.max(b.neonExp, thirtyDaysFromNow);
    b.hydrogenLimit = Math.min(500, b.hydrogenLimit + HYDROGEN_PACK_REQUESTS);
    b.hydrogenExp = Math.max(b.hydrogenExp, thirtyDaysFromNow);
    b.flashLimit = Math.min(500, b.flashLimit + FLASH_PACK_REQUESTS);
    b.flashExp = Math.max(b.flashExp, thirtyDaysFromNow);
  } else if (plan === 'TOPUP_100') {
    const hasActiveHydrogen = b.hydrogenLimit > 0 && b.hydrogenExp > nowMs;
    const hasActiveFlash = b.flashLimit > 0 && b.flashExp > nowMs;
    if (!existingSub || (!hasActiveHydrogen && !hasActiveFlash)) {
      throw new Error('You need an active Flash 3.8 or Hydrogen 4 pack for the HK$5 +100 top-up.');
    }
    if (hasActiveHydrogen) {
      b.hydrogenLimit = Math.min(500, b.hydrogenLimit + TOPUP_REQUESTS_AMOUNT);
      b.hydrogenExp = Math.max(b.hydrogenExp, thirtyDaysFromNow);
    } else {
      b.flashLimit = Math.min(500, b.flashLimit + TOPUP_REQUESTS_AMOUNT);
      b.flashExp = Math.max(b.flashExp, thirtyDaysFromNow);
    }
  }

  const totalLimit = Math.max(1, b.neonLimit + b.hydrogenLimit + b.flashLimit);
  const totalUsed = Math.max(0, Math.min(totalLimit, b.neonUsed + b.hydrogenUsed + b.flashUsed));
  const newExpiry = Math.max(b.neonExp, b.hydrogenExp, b.flashExp, thirtyDaysFromNow);
  const activeCount = [b.neonLimit, b.hydrogenLimit, b.flashLimit].filter((n) => n > 0).length;
  const derivedPlan =
    activeCount === 3
      ? 'BUNDLE_ALL'
      : b.neonLimit > 0
        ? 'NEON'
        : b.hydrogenLimit > 0
          ? 'HYDROGEN'
          : 'FLASH_38';

  // Step 1: Commit AUTO_APPROVED receipt request FIRST so Firestore rules get() verifies it
  const reqFields = {
    email: cleanEmail,
    displayName: cleanName,
    requestedPlan: plan,
    amountHkd,
    alipayNote: cleanNote,
    alipayPhone: cleanPhone,
    status: 'AUTO_APPROVED',
    adminNote: '',
    receiptImageBase64: cleanPreview,
    receiptHash: cleanHash,
    aiVerified: true,
    aiSummary: cleanSummary,
    aiExtractedAmountHkd: extractedAmt,
    needsAdminReview: true,
    updatedAtMillis: nowMs,
    updatedAt: SERVER_TIMESTAMP_SENTINEL
  };

  await restCommitWrites(
    [
      existingReq
        ? buildRestWrite({
            relPath: `ai_payment_requests/${user.uid}`,
            fields: reqFields,
            exists: true,
            updateOnlyFields: [
              'email', 'displayName', 'requestedPlan', 'amountHkd',
              'alipayNote', 'alipayPhone', 'status', 'adminNote',
              'receiptImageBase64', 'receiptHash', 'aiVerified', 'aiSummary',
              'aiExtractedAmountHkd', 'needsAdminReview', 'updatedAtMillis'
            ]
          })
        : buildRestWrite({
            relPath: `ai_payment_requests/${user.uid}`,
            fields: {
              userId: user.uid,
              ...reqFields,
              createdAtMillis: nowMs,
              createdAt: SERVER_TIMESTAMP_SENTINEL
            },
            exists: false
          })
    ],
    headers
  );

  // Step 2: Grant bounded subscription pack immediately
  const subFields = {
    email: cleanEmail,
    displayName: cleanName,
    plan: derivedPlan,
    monthlyLimit: totalLimit,
    requestsUsed: totalUsed,
    cycleKey,
    expiresAtMillis: newExpiry,
    neonLimit: b.neonLimit,
    neonUsed: b.neonUsed,
    neonExpiresAtMillis: b.neonExp,
    hydrogenLimit: b.hydrogenLimit,
    hydrogenUsed: b.hydrogenUsed,
    hydrogenExpiresAtMillis: b.hydrogenExp,
    flashLimit: b.flashLimit,
    flashUsed: b.flashUsed,
    flashExpiresAtMillis: b.flashExp,
    approvedBy: 'auto-gemini',
    lastAutoReceiptHash: cleanHash,
    updatedAt: SERVER_TIMESTAMP_SENTINEL
  };

  await restCommitWrites(
    [
      existingSub
        ? buildRestWrite({
            relPath: `users/${user.uid}/ai_access/subscription`,
            fields: subFields,
            exists: true,
            updateOnlyFields: [
              'email', 'displayName', 'plan', 'monthlyLimit', 'requestsUsed', 'cycleKey', 'expiresAtMillis',
              'neonLimit', 'neonUsed', 'neonExpiresAtMillis',
              'hydrogenLimit', 'hydrogenUsed', 'hydrogenExpiresAtMillis',
              'flashLimit', 'flashUsed', 'flashExpiresAtMillis',
              'approvedBy', 'lastAutoReceiptHash'
            ]
          })
        : buildRestWrite({
            relPath: `users/${user.uid}/ai_access/subscription`,
            fields: {
              userId: user.uid,
              ...subFields,
              createdAt: SERVER_TIMESTAMP_SENTINEL
            },
            exists: false
          })
    ],
    headers
  );

  if (activeWorkspaceHandlers && activeWorkspaceUid === user.uid) {
    fetchWorkspaceViaRest(user.uid, activeWorkspaceHandlers).catch(() => {});
  }

  return {
    userId: user.uid,
    email: cleanEmail,
    displayName: cleanName,
    plan: derivedPlan,
    monthlyLimit: totalLimit,
    requestsUsed: totalUsed,
    cycleKey,
    expiresAtMillis: newExpiry,
    neonLimit: b.neonLimit,
    neonUsed: b.neonUsed,
    neonExpiresAtMillis: b.neonExp,
    hydrogenLimit: b.hydrogenLimit,
    hydrogenUsed: b.hydrogenUsed,
    hydrogenExpiresAtMillis: b.hydrogenExp,
    flashLimit: b.flashLimit,
    flashUsed: b.flashUsed,
    flashExpiresAtMillis: b.flashExp,
    approvedBy: 'auto-gemini',
    lastAutoReceiptHash: cleanHash,
    freeLiteUsed: Math.max(0, Math.min(FREE_LITE_REQUESTS_LIMIT, Math.round(Number(existingSub?.freeLiteUsed || 0))))
  };
}

export async function markAiPaymentReviewedAdmin(studentUid) {
  if (!studentUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const headers = await getAuthHeaders();
  const nowMs = Date.now();
  await restCommitWrites(
    [
      buildRestWrite({
        relPath: `ai_payment_requests/${studentUid}`,
        fields: {
          needsAdminReview: false,
          adminNote: 'Checked & confirmed by admin',
          updatedAtMillis: nowMs,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['needsAdminReview', 'adminNote', 'updatedAtMillis']
      })
    ],
    headers
  );
}

async function ensureVerifiedAdminSession() {
  const user = authInstance?.currentUser;
  if (!user) throw new Error('Sign in required.');
  if (!isAdminUser(user)) throw new Error('Admin account required.');
  if (!user.emailVerified) {
    try {
      await withFirestoreTimeout(user.reload(), 6000, 'Admin session reload');
      await withFirestoreTimeout(user.getIdToken(true), 6000, 'Admin token refresh');
    } catch {
      // ignore refresh errors
    }
  }
  if (!authInstance?.currentUser?.emailVerified) {
    const err = new Error(
      'Admin access requires a verified email. Sign in with Google, or click Send Verification Email below and open the link in your inbox.'
    );
    err.code = 'ADMIN_EMAIL_UNVERIFIED';
    throw err;
  }
}

export async function sendAdminVerificationEmailCloud() {
  const user = authInstance?.currentUser;
  if (!user) throw new Error('Sign in required.');
  if (user.emailVerified) return;
  const { authMod } = firebaseModules || (await loadFirebaseSdk());
  await withAuthTimeout(authMod.sendEmailVerification(user), 15_000, 'Send verification email');
}

export async function fetchAllAiPaymentRequestsAdmin() {
  await ensureVerifiedAdminSession();
  let headers = await getAuthHeaders();
  let requests;
  try {
    requests = await restListCollection('ai_payment_requests', headers);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      try {
        if (authInstance?.currentUser) {
          await withFirestoreTimeout(authInstance.currentUser.reload(), 6000, 'Admin session reload');
          await withFirestoreTimeout(authInstance.currentUser.getIdToken(true), 6000, 'Admin token refresh');
        }
      } catch {
        // ignore
      }
      if (!authInstance?.currentUser?.emailVerified) {
        const verifyErr = new Error(
          'Admin access requires a verified email. Sign in with Google, or click Send Verification Email below and open the link in your inbox.'
        );
        verifyErr.code = 'ADMIN_EMAIL_UNVERIFIED';
        throw verifyErr;
      }
      headers = await getAuthHeaders();
      requests = await restListCollection('ai_payment_requests', headers);
    } else {
      throw err;
    }
  }
  const enriched = await Promise.all(
    requests.map(async (req) => {
      const studentUid = req.userId || req.docId || req.id;
      let subscription = null;
      if (studentUid) {
        subscription = await restGetDoc(`users/${studentUid}/ai_access/subscription`, headers).catch(() => null);
      }
      return {
        ...req,
        studentUid,
        subscription
      };
    })
  );

  // Sort: PENDING first, then AUTO_APPROVED needing review, then reviewed/approved, then rejected
  const statusWeight = (req) => {
    const s = String(req?.status || '').toUpperCase();
    if (s === 'PENDING') return 0;
    if (s === 'AUTO_APPROVED' && req?.needsAdminReview) return 1;
    if (s === 'AUTO_APPROVED' || s === 'APPROVED') return 2;
    return 3;
  };
  return enriched.sort((a, b) => {
    const sw = statusWeight(a) - statusWeight(b);
    if (sw !== 0) return sw;
    return (Number(b.updatedAtMillis) || 0) - (Number(a.updatedAtMillis) || 0);
  });
}

function seedBucketsFromExisting(existingSub, nowMs, cycleKey) {
  let neonLimit = 0;
  let neonUsed = 0;
  let neonExp = 0;
  let hydrogenLimit = 0;
  let hydrogenUsed = 0;
  let hydrogenExp = 0;
  let flashLimit = 0;
  let flashUsed = 0;
  let flashExp = 0;

  if (!existingSub) {
    return {
      neonLimit, neonUsed, neonExp,
      hydrogenLimit, hydrogenUsed, hydrogenExp,
      flashLimit, flashUsed, flashExp
    };
  }

  if (hasExplicitBuckets(existingSub)) {
    if (Number(existingSub.neonExpiresAtMillis || 0) > nowMs && Number(existingSub.neonLimit || 0) > 0) {
      neonLimit = Math.round(Number(existingSub.neonLimit || 0));
      neonUsed = Math.max(0, Math.min(neonLimit, Math.round(Number(existingSub.neonUsed || 0))));
      neonExp = Number(existingSub.neonExpiresAtMillis || 0);
    }
    if (Number(existingSub.hydrogenExpiresAtMillis || 0) > nowMs && Number(existingSub.hydrogenLimit || 0) > 0) {
      hydrogenLimit = Math.round(Number(existingSub.hydrogenLimit || 0));
      hydrogenUsed = Math.max(0, Math.min(hydrogenLimit, Math.round(Number(existingSub.hydrogenUsed || 0))));
      hydrogenExp = Number(existingSub.hydrogenExpiresAtMillis || 0);
    }
    if (Number(existingSub.flashExpiresAtMillis || 0) > nowMs && Number(existingSub.flashLimit || 0) > 0) {
      flashLimit = Math.round(Number(existingSub.flashLimit || 0));
      flashUsed = Math.max(0, Math.min(flashLimit, Math.round(Number(existingSub.flashUsed || 0))));
      flashExp = Number(existingSub.flashExpiresAtMillis || 0);
    }
  } else {
    // Migrate active legacy single-pool subscription
    const legacyExp = Number(existingSub.expiresAtMillis || 0);
    const legacyPlan = String(existingSub.plan || 'NONE').toUpperCase();
    if (legacyExp > nowMs && legacyPlan !== 'NONE') {
      const legacyLim = Math.max(1, Math.min(10000, Math.round(Number(existingSub.monthlyLimit || DEFAULT_MONTHLY_AI_LIMIT))));
      const legacyUsed =
        String(existingSub.cycleKey || '') === cycleKey
          ? Math.max(0, Math.min(legacyLim, Math.round(Number(existingSub.requestsUsed || 0))))
          : 0;
      if (legacyPlan === 'NEON') {
        neonLimit = legacyLim;
        neonUsed = legacyUsed;
        neonExp = legacyExp;
      } else if (legacyPlan === 'HYDROGEN') {
        hydrogenLimit = legacyLim;
        hydrogenUsed = legacyUsed;
        hydrogenExp = legacyExp;
      } else if (legacyPlan === 'FLASH_38') {
        flashLimit = legacyLim;
        flashUsed = legacyUsed;
        flashExp = legacyExp;
      }
    }
  }

  return {
    neonLimit, neonUsed, neonExp,
    hydrogenLimit, hydrogenUsed, hydrogenExp,
    flashLimit, flashUsed, flashExp
  };
}

export async function approveAiAccessAdmin({
  studentUid,
  email = '',
  displayName = '',
  plan = 'HYDROGEN',
  durationDays = 30,
  resetUsage = false,
  adminNote = ''
}) {
  if (!studentUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const rawPlan = String(plan || 'HYDROGEN').toUpperCase();
  const safePlan =
    rawPlan === 'BUNDLE_ALL' || rawPlan === 'NEON' || rawPlan === 'HYDROGEN' || rawPlan === 'FLASH_38'
      ? rawPlan
      : 'HYDROGEN';
  const amountHkd =
    safePlan === 'BUNDLE_ALL'
      ? BUNDLE_ALL_PRICE_HKD
      : safePlan === 'NEON'
        ? NEON_PACK_PRICE_HKD
        : safePlan === 'HYDROGEN'
          ? HYDROGEN_PACK_PRICE_HKD
          : FLASH_PACK_PRICE_HKD;
  const nowMs = Date.now();
  const packExpiry = nowMs + Math.max(1, Number(durationDays) || 30) * 86400000;
  const cycleKey = currentCycleKey(nowMs);
  const cleanEmail = String(email || '').trim().slice(0, 200);
  const cleanName = String(displayName || '').trim().slice(0, 120);
  const defaultNote =
    safePlan === 'BUNDLE_ALL'
      ? 'Approved All-in-One Bundle (HK$50 · 50N + 100H + 100F · 30d)'
      : safePlan === 'NEON'
        ? 'Approved Neon 4 (HK$20 · 50 req · 30d)'
        : safePlan === 'HYDROGEN'
          ? 'Approved Hydrogen 4 (HK$15 · 100 req · 30d)'
          : 'Approved Flash 3.8 (HK$8 · 100 req · 30d)';
  const cleanNote = String(adminNote || defaultNote).trim().slice(0, 200);

  const headers = await getAuthHeaders();
  const [existingSub, existingReq] = await Promise.all([
    restGetDoc(`users/${studentUid}/ai_access/subscription`, headers).catch(() => null),
    restGetDoc(`ai_payment_requests/${studentUid}`, headers).catch(() => null)
  ]);

  const b = seedBucketsFromExisting(existingSub, nowMs, cycleKey);
  const addToBucket = (curLim, curUsed, curExp, addCount) => {
    const active = curExp > nowMs && curLim > 0;
    const nextLim = Math.min(10000, (active ? curLim : 0) + addCount);
    const nextUsed = resetUsage || !active ? 0 : Math.min(nextLim, curUsed);
    const nextExp = Math.max(active ? curExp : 0, packExpiry);
    return [nextLim, nextUsed, nextExp];
  };

  if (safePlan === 'BUNDLE_ALL') {
    [b.neonLimit, b.neonUsed, b.neonExp] = addToBucket(b.neonLimit, b.neonUsed, b.neonExp, BUNDLE_ALL_NEON_REQUESTS);
    [b.hydrogenLimit, b.hydrogenUsed, b.hydrogenExp] = addToBucket(b.hydrogenLimit, b.hydrogenUsed, b.hydrogenExp, HYDROGEN_PACK_REQUESTS);
    [b.flashLimit, b.flashUsed, b.flashExp] = addToBucket(b.flashLimit, b.flashUsed, b.flashExp, FLASH_PACK_REQUESTS);
  } else if (safePlan === 'NEON') {
    [b.neonLimit, b.neonUsed, b.neonExp] = addToBucket(b.neonLimit, b.neonUsed, b.neonExp, NEON_PACK_REQUESTS);
  } else if (safePlan === 'HYDROGEN') {
    [b.hydrogenLimit, b.hydrogenUsed, b.hydrogenExp] = addToBucket(b.hydrogenLimit, b.hydrogenUsed, b.hydrogenExp, HYDROGEN_PACK_REQUESTS);
  } else {
    [b.flashLimit, b.flashUsed, b.flashExp] = addToBucket(b.flashLimit, b.flashUsed, b.flashExp, FLASH_PACK_REQUESTS);
  }

  const totalLimit = Math.max(1, Math.min(10000, b.neonLimit + b.hydrogenLimit + b.flashLimit));
  const totalUsed = Math.max(0, Math.min(totalLimit, b.neonUsed + b.hydrogenUsed + b.flashUsed));
  const maxExp = Math.max(b.neonExp, b.hydrogenExp, b.flashExp, packExpiry);
  const activeCount = [b.neonLimit, b.hydrogenLimit, b.flashLimit].filter((n) => n > 0).length;
  const storedPlan =
    activeCount === 3
      ? 'BUNDLE_ALL'
      : b.neonLimit > 0
        ? 'NEON'
        : b.hydrogenLimit > 0
          ? 'HYDROGEN'
          : 'FLASH_38';

  const subFields = {
    email: cleanEmail || String(existingSub?.email || ''),
    displayName: cleanName || String(existingSub?.displayName || ''),
    plan: storedPlan,
    monthlyLimit: totalLimit,
    requestsUsed: totalUsed,
    cycleKey,
    expiresAtMillis: maxExp,
    neonLimit: b.neonLimit,
    neonUsed: b.neonUsed,
    neonExpiresAtMillis: b.neonExp,
    hydrogenLimit: b.hydrogenLimit,
    hydrogenUsed: b.hydrogenUsed,
    hydrogenExpiresAtMillis: b.hydrogenExp,
    flashLimit: b.flashLimit,
    flashUsed: b.flashUsed,
    flashExpiresAtMillis: b.flashExp,
    approvedBy: currentActorEmail(),
    updatedAt: SERVER_TIMESTAMP_SENTINEL
  };

  const writes = [];
  if (existingSub) {
    writes.push(
      buildRestWrite({
        relPath: `users/${studentUid}/ai_access/subscription`,
        fields: subFields,
        exists: true,
        updateOnlyFields: [
          'email', 'displayName', 'plan', 'monthlyLimit', 'requestsUsed', 'cycleKey', 'expiresAtMillis',
          'neonLimit', 'neonUsed', 'neonExpiresAtMillis',
          'hydrogenLimit', 'hydrogenUsed', 'hydrogenExpiresAtMillis',
          'flashLimit', 'flashUsed', 'flashExpiresAtMillis',
          'approvedBy'
        ]
      })
    );
  } else {
    writes.push(
      buildRestWrite({
        relPath: `users/${studentUid}/ai_access/subscription`,
        fields: {
          userId: studentUid,
          ...subFields,
          createdAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: false
      })
    );
  }

  if (existingReq) {
    writes.push(
      buildRestWrite({
        relPath: `ai_payment_requests/${studentUid}`,
        fields: {
          status: 'APPROVED',
          requestedPlan: safePlan,
          amountHkd,
          adminNote: cleanNote,
          needsAdminReview: false,
          updatedAtMillis: nowMs,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['status', 'requestedPlan', 'amountHkd', 'adminNote', 'needsAdminReview', 'updatedAtMillis']
      })
    );
  }

  await restCommitWrites(writes, headers);
}

export async function approveAiTopUpAdmin({
  studentUid,
  email = '',
  displayName = '',
  bonusRequests = TOPUP_REQUESTS_AMOUNT,
  durationDays = 30,
  adminNote = 'Approved +100 requests (HK$5 · resets in 30 days)'
}) {
  if (!studentUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const nowMs = Date.now();
  const cycleKey = currentCycleKey(nowMs);
  const headers = await getAuthHeaders();
  const [existingSub, existingReq] = await Promise.all([
    restGetDoc(`users/${studentUid}/ai_access/subscription`, headers).catch(() => null),
    restGetDoc(`ai_payment_requests/${studentUid}`, headers).catch(() => null)
  ]);

  if (!existingSub) {
    throw new Error('Student needs an active Flash 3.8 or Hydrogen pack before topping up.');
  }

  const b = seedBucketsFromExisting(existingSub, nowMs, cycleKey);
  const hasActiveHydrogen = b.hydrogenLimit > 0 && b.hydrogenExp > nowMs;
  const hasActiveFlash = b.flashLimit > 0 && b.flashExp > nowMs;
  if (!hasActiveHydrogen && !hasActiveFlash) {
    throw new Error('+100 top-up (HK$5) applies only to active Flash 3.8 or Hydrogen packs. Approve a Neon 4 pack (HK$20 / 50 req) for Neon.');
  }

  const bonus = Math.max(1, Math.round(Number(bonusRequests) || TOPUP_REQUESTS_AMOUNT));
  const thirtyDaysFromNow = nowMs + Math.max(1, Number(durationDays) || 30) * 86400000;
  if (hasActiveHydrogen) {
    b.hydrogenLimit = Math.min(10000, b.hydrogenLimit + bonus);
    b.hydrogenExp = Math.max(b.hydrogenExp, thirtyDaysFromNow);
  } else {
    b.flashLimit = Math.min(10000, b.flashLimit + bonus);
    b.flashExp = Math.max(b.flashExp, thirtyDaysFromNow);
  }

  const totalLimit = Math.max(1, Math.min(10000, b.neonLimit + b.hydrogenLimit + b.flashLimit));
  const totalUsed = Math.max(0, Math.min(totalLimit, b.neonUsed + b.hydrogenUsed + b.flashUsed));
  const newExpiry = Math.max(b.neonExp, b.hydrogenExp, b.flashExp, thirtyDaysFromNow);
  const activeCount = [b.neonLimit, b.hydrogenLimit, b.flashLimit].filter((n) => n > 0).length;
  const storedPlan =
    activeCount === 3
      ? 'BUNDLE_ALL'
      : b.neonLimit > 0
        ? 'NEON'
        : b.hydrogenLimit > 0
          ? 'HYDROGEN'
          : 'FLASH_38';
  const cleanEmail = String(email || existingSub.email || '').trim().slice(0, 200);
  const cleanName = String(displayName || existingSub.displayName || '').trim().slice(0, 120);
  const cleanNote = String(adminNote || 'Approved +100 requests (HK$5 · resets in 30 days)').trim().slice(0, 200);

  const writes = [
    buildRestWrite({
      relPath: `users/${studentUid}/ai_access/subscription`,
      fields: {
        email: cleanEmail,
        displayName: cleanName,
        plan: storedPlan,
        monthlyLimit: totalLimit,
        requestsUsed: totalUsed,
        cycleKey,
        expiresAtMillis: newExpiry,
        neonLimit: b.neonLimit,
        neonUsed: b.neonUsed,
        neonExpiresAtMillis: b.neonExp,
        hydrogenLimit: b.hydrogenLimit,
        hydrogenUsed: b.hydrogenUsed,
        hydrogenExpiresAtMillis: b.hydrogenExp,
        flashLimit: b.flashLimit,
        flashUsed: b.flashUsed,
        flashExpiresAtMillis: b.flashExp,
        approvedBy: currentActorEmail(),
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      },
      exists: true,
      updateOnlyFields: [
        'email', 'displayName', 'plan', 'monthlyLimit', 'requestsUsed', 'cycleKey', 'expiresAtMillis',
        'neonLimit', 'neonUsed', 'neonExpiresAtMillis',
        'hydrogenLimit', 'hydrogenUsed', 'hydrogenExpiresAtMillis',
        'flashLimit', 'flashUsed', 'flashExpiresAtMillis',
        'approvedBy'
      ]
    })
  ];

  if (existingReq) {
    writes.push(
      buildRestWrite({
        relPath: `ai_payment_requests/${studentUid}`,
        fields: {
          status: 'APPROVED',
          requestedPlan: 'TOPUP_100',
          amountHkd: TOPUP_PRICE_HKD,
          adminNote: cleanNote,
          needsAdminReview: false,
          updatedAtMillis: nowMs,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['status', 'requestedPlan', 'amountHkd', 'adminNote', 'needsAdminReview', 'updatedAtMillis']
      })
    );
  }

  await restCommitWrites(writes, headers);
}

export async function resetStudentUsageAdmin(studentUid) {
  if (!studentUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const headers = await getAuthHeaders();
  const cycleKey = currentCycleKey();
  await restCommitWrites(
    [
      buildRestWrite({
        relPath: `users/${studentUid}/ai_access/subscription`,
        fields: {
          requestsUsed: 0,
          neonUsed: 0,
          hydrogenUsed: 0,
          flashUsed: 0,
          freeLiteUsed: 0,
          cycleKey,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['requestsUsed', 'neonUsed', 'hydrogenUsed', 'flashUsed', 'freeLiteUsed', 'cycleKey']
      })
    ],
    headers
  );
}

export async function revokeAiAccessAdmin({
  studentUid,
  email = '',
  displayName = '',
  adminNote = 'Payment not verified or access revoked.'
}) {
  if (!studentUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const nowMs = Date.now();
  const headers = await getAuthHeaders();
  const [existingSub, existingReq] = await Promise.all([
    restGetDoc(`users/${studentUid}/ai_access/subscription`, headers).catch(() => null),
    restGetDoc(`ai_payment_requests/${studentUid}`, headers).catch(() => null)
  ]);

  const writes = [];
  if (existingSub) {
    writes.push(
      buildRestWrite({
        relPath: `users/${studentUid}/ai_access/subscription`,
        fields: {
          email: String(email || existingSub.email || '').trim().slice(0, 200),
          displayName: String(displayName || existingSub.displayName || '').trim().slice(0, 120),
          plan: 'NONE',
          monthlyLimit: 0,
          requestsUsed: 0,
          expiresAtMillis: 0,
          neonLimit: 0,
          neonUsed: 0,
          neonExpiresAtMillis: 0,
          hydrogenLimit: 0,
          hydrogenUsed: 0,
          hydrogenExpiresAtMillis: 0,
          flashLimit: 0,
          flashUsed: 0,
          flashExpiresAtMillis: 0,
          approvedBy: currentActorEmail(),
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: [
          'email', 'displayName', 'plan', 'monthlyLimit', 'requestsUsed', 'expiresAtMillis',
          'neonLimit', 'neonUsed', 'neonExpiresAtMillis',
          'hydrogenLimit', 'hydrogenUsed', 'hydrogenExpiresAtMillis',
          'flashLimit', 'flashUsed', 'flashExpiresAtMillis',
          'approvedBy'
        ]
      })
    );
  }
  if (existingReq) {
    writes.push(
      buildRestWrite({
        relPath: `ai_payment_requests/${studentUid}`,
        fields: {
          status: 'REJECTED',
          adminNote: String(adminNote || '').trim().slice(0, 200),
          needsAdminReview: false,
          updatedAtMillis: nowMs,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['status', 'adminNote', 'needsAdminReview', 'updatedAtMillis']
      })
    );
  }
  if (writes.length) {
    await restCommitWrites(writes, headers);
  }
}

export async function deleteAiPaymentRequestAdmin(studentUid) {
  const cleanUid = String(studentUid || '').trim();
  if (!cleanUid) throw new Error('Missing student user ID.');
  await ensureVerifiedAdminSession();
  const headers = await getAuthHeaders();
  await restDeleteDoc(`ai_payment_requests/${cleanUid}`, headers);
}

/* ---------- EVENT-ONLY USER PRESENCE (ONLINE / OFFLINE TRANSITIONS ONLY) ---------- */

let lastPublishedPresence = { uid: '', online: null };
let presenceDocExistsUid = '';
let cachedPresenceAuth = { uid: '', headers: null };

function detectPresencePlatform() {
  try {
    const standalone =
      window.navigator?.standalone === true ||
      Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    const ua = navigator.userAgent || '';
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1);
    if (standalone && isIos) return 'IOS_PWA';
  } catch {
    // ignore
  }
  return 'WEB';
}

export function clearPresenceSessionCache() {
  lastPublishedPresence = { uid: '', online: null };
  presenceDocExistsUid = '';
  cachedPresenceAuth = { uid: '', headers: null };
}

/**
 * Writes the signed-in user's online/offline status ONLY when state actually changes.
 * Zero heartbeats, zero polling — fires strictly on sign-in, visibilitychange, pagehide, or sign-out.
 */
export async function setUserPresenceCloud(user, online, { keepalive = false } = {}) {
  const uid = String(user?.uid || '').trim();
  if (!uid || !loadedProjectId) return;
  const targetOnline = Boolean(online);

  // Deduplicate identical transitions so redundant lifecycle callbacks never write to Firestore.
  if (lastPublishedPresence.uid === uid && lastPublishedPresence.online === targetOnline) {
    return;
  }
  lastPublishedPresence = { uid, online: targetOnline };

  const nowMs = Date.now();
  const cleanEmail = String(user?.email || '').trim().slice(0, 200);
  const cleanDisplayName = String(user?.displayName || cleanEmail.split('@')[0] || 'Student')
    .trim()
    .slice(0, 120);
  const platformTag = detectPresencePlatform();
  const relPath = `user_presence/${uid}`;

  // Fast keepalive path for tab hide / browser close so the browser finishes the offline commit
  // synchronously without waiting on async getIdToken() during teardown.
  if (keepalive && !targetOnline) {
    if (cachedPresenceAuth.uid === uid && cachedPresenceAuth.headers && presenceDocExistsUid === uid) {
      const updateWrite = buildRestWrite({
        relPath,
        fields: {
          email: cleanEmail,
          displayName: cleanDisplayName,
          online: false,
          platform: platformTag,
          lastChangedAtMillis: nowMs,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['email', 'displayName', 'online', 'platform', 'lastChangedAtMillis']
      });
      const url = `https://firestore.googleapis.com/v1/${restDatabaseRoot()}:commit`;
      try {
        fetch(url, {
          method: 'POST',
          headers: cachedPresenceAuth.headers,
          body: JSON.stringify({ writes: [updateWrite] }),
          keepalive: true
        }).catch(() => {});
      } catch {
        // ignore teardown errors
      }
    }
    return;
  }

  try {
    const headers = await getAuthHeaders();
    cachedPresenceAuth = { uid, headers };

    const updateWrite = buildRestWrite({
      relPath,
      fields: {
        email: cleanEmail,
        displayName: cleanDisplayName,
        online: targetOnline,
        platform: platformTag,
        lastChangedAtMillis: nowMs,
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      },
      exists: true,
      updateOnlyFields: ['email', 'displayName', 'online', 'platform', 'lastChangedAtMillis']
    });

    if (presenceDocExistsUid === uid) {
      try {
        await restCommitWrites([updateWrite], headers);
        return;
      } catch (err) {
        if (err?.code !== 'not-found') throw err;
        presenceDocExistsUid = '';
      }
    }

    const existing = await restGetDoc(relPath, headers).catch(() => null);
    if (existing) {
      await restCommitWrites([updateWrite], headers);
      presenceDocExistsUid = uid;
      return;
    }

    const createWrite = buildRestWrite({
      relPath,
      fields: {
        userId: uid,
        email: cleanEmail,
        displayName: cleanDisplayName,
        online: targetOnline,
        platform: platformTag,
        lastChangedAtMillis: nowMs,
        createdAt: SERVER_TIMESTAMP_SENTINEL,
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      },
      exists: false
    });
    await restCommitWrites([createWrite], headers);
    presenceDocExistsUid = uid;
  } catch (err) {
    // Allow a future transition to retry if the write failed (e.g. briefly offline).
    if (lastPublishedPresence.uid === uid && lastPublishedPresence.online === targetOnline) {
      lastPublishedPresence = { uid, online: null };
    }
    throw err;
  }
}

export async function fetchAllUserPresenceAdmin() {
  await ensureVerifiedAdminSession();
  let headers = await getAuthHeaders();
  let docs;
  try {
    docs = await restListCollection('user_presence', headers);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      try {
        if (authInstance?.currentUser) {
          await withFirestoreTimeout(authInstance.currentUser.reload(), 6000, 'Admin session reload');
          await withFirestoreTimeout(authInstance.currentUser.getIdToken(true), 6000, 'Admin token refresh');
        }
      } catch {
        // ignore
      }
      if (!authInstance?.currentUser?.emailVerified) {
        const verifyErr = new Error(
          'Admin access requires a verified email. Sign in with Google, or click Send Verification Email below and open the link in your inbox.'
        );
        verifyErr.code = 'ADMIN_EMAIL_UNVERIFIED';
        throw verifyErr;
      }
      headers = await getAuthHeaders();
      docs = await restListCollection('user_presence', headers);
    } else {
      throw err;
    }
  }

  return (docs || [])
    .map((d) => ({
      userId: String(d.userId || d.docId || d.id || ''),
      email: String(d.email || ''),
      displayName: String(d.displayName || ''),
      online: Boolean(d.online),
      platform: String(d.platform || 'WEB').toUpperCase(),
      lastChangedAtMillis: Number(d.lastChangedAtMillis) || 0
    }))
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return (b.lastChangedAtMillis || 0) - (a.lastChangedAtMillis || 0);
    });
}

const FB_CONFIG_CACHE_KEY = 'duetoday_fb_cfg_v1';
const FB_IDB_PURGED_KEY = 'duetoday_idb_purged_v1';
const FB_APPCHECK_IDB_PURGED_KEY = 'duetoday_ac_idb_purged_v75';
const FB_REDIRECT_PENDING_KEY = 'duetoday_auth_redirect_pending';

let aiSdkLoadPromise = null;
let loadedFirebaseConfig = null;

async function loadCoreFirebaseSdk() {
  if (firebaseModules?.appMod && firebaseModules?.authMod && firebaseModules?.fsMod) {
    return firebaseModules;
  }
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`)
  ]);
  firebaseModules = {
    ...(firebaseModules || {}),
    appMod,
    authMod,
    fsMod
  };
  return firebaseModules;
}

function buildResolvedFirebaseConfig(config) {
  const isDefaultDueTodayProject = String(config?.projectId || '').trim() === 'gen-lang-client-0478206806';
  const resolvedWebAppId = String(
    config?.webAppId || (isDefaultDueTodayProject ? '1:657237958495:web:4a1b433d3a59917ebd60ea' : '') || config?.appId || ''
  ).trim();
  return {
    apiKey: config.apiKey,
    authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
    projectId: config.projectId,
    storageBucket: config.storageBucket || `${config.projectId}.firebasestorage.app`,
    messagingSenderId: config.messagingSenderId || '',
    appId: resolvedWebAppId
  };
}

function isWebAppCheckThrottleText(msg) {
  const lower = String(msg || '').toLowerCase();
  return lower.includes('appcheck/throttled') || lower.includes('requests throttled');
}

function recordWebAppCheckError(detail) {
  const clean = String(detail || '').trim();
  if (!clean) return;
  lastWebAppCheckError = clean;
  lastWebAppCheckErrorAtMs = Date.now();
  if (isWebAppCheckThrottleText(clean)) {
    appCheckThrottledInSession = true;
  }
  if (!firstWebAppCheckError || (isWebAppCheckThrottleText(firstWebAppCheckError) && !isWebAppCheckThrottleText(clean))) {
    firstWebAppCheckError = clean;
  }
}

export async function clearAppCheckThrottleStorage({ preserveConfigCache = false } = {}) {
  cachedAppCheckToken = '';
  cachedAppCheckTokenExpMs = 0;
  firstWebAppCheckError = '';
  lastWebAppCheckError = '';
  lastWebAppCheckErrorAtMs = 0;
  verifiedAppCheckMode = '';
  appCheckThrottledInSession = false;

  if (!preserveConfigCache) {
    try {
      localStorage.removeItem(FB_CONFIG_CACHE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  }

  try {
    if (typeof indexedDB !== 'undefined') {
      const dbNames = new Set(['firebase-app-check-database']);
      if (typeof indexedDB.databases === 'function') {
        const dbs = await Promise.race([
          indexedDB.databases(),
          new Promise((resolve) => setTimeout(() => resolve([]), 1000))
        ]);
        for (const d of dbs || []) {
          if (typeof d?.name === 'string' && d.name.startsWith('firebase-app-check')) {
            dbNames.add(d.name);
          }
        }
      }
      await Promise.all(
        Array.from(dbNames).map(
          (name) =>
            new Promise((resolve) => {
              try {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
                setTimeout(resolve, 600);
              } catch {
                resolve();
              }
            })
        )
      );
    }
  } catch {
    // Non-fatal IndexedDB cleanup
  }
}

const recaptchaScriptLoadPromises = new Map();

function loadRecaptchaScript(scriptUrl, readyCheckFn, timeoutMs = 10000) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.reject(new Error('Browser DOM unavailable for reCAPTCHA'));
  }
  if (readyCheckFn()) {
    return Promise.resolve();
  }
  if (recaptchaScriptLoadPromises.has(scriptUrl)) {
    return recaptchaScriptLoadPromises.get(scriptUrl);
  }
  const promise = new Promise((resolve, reject) => {
    let settled = false;
    const finishOk = () => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      resolve();
    };
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      recaptchaScriptLoadPromises.delete(scriptUrl);
      reject(err);
    };

    const existing = Array.from(document.scripts || []).find((s) => s.src === scriptUrl);
    if (!existing) {
      const script = document.createElement('script');
      script.src = scriptUrl;
      script.async = true;
      script.defer = true;
      script.onerror = () => finishErr(new Error(`Failed to load ${scriptUrl.split('?')[0]}`));
      (document.head || document.documentElement).appendChild(script);
    }

    const pollTimer = setInterval(() => {
      if (readyCheckFn()) finishOk();
    }, 60);
    const timeoutTimer = setTimeout(() => {
      if (readyCheckFn()) {
        finishOk();
      } else {
        finishErr(new Error(`Timed out waiting for reCAPTCHA script (${scriptUrl.includes('enterprise') ? 'enterprise.js' : 'api.js'})`));
      }
    }, timeoutMs);
  });
  recaptchaScriptLoadPromises.set(scriptUrl, promise);
  return promise;
}

async function executeRecaptchaForAppCheck(mode, siteKey, timeoutMs = 10000) {
  if (mode === 'enterprise') {
    const url = `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(siteKey)}`;
    await loadRecaptchaScript(
      url,
      () => typeof window !== 'undefined' && typeof window.grecaptcha?.enterprise?.ready === 'function',
      timeoutMs
    );
    return Promise.race([
      new Promise((resolve, reject) => {
        try {
          window.grecaptcha.enterprise.ready(() => {
            Promise.resolve(window.grecaptcha.enterprise.execute(siteKey, { action: 'fire_app_check' }))
              .then((tok) => {
                if (tok) resolve(String(tok));
                else reject(new Error('grecaptcha.enterprise.execute returned empty token'));
              })
              .catch(reject);
          });
        } catch (err) {
          reject(err);
        }
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('reCAPTCHA Enterprise execute timed out')), timeoutMs))
    ]);
  }

  const url = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
  await loadRecaptchaScript(
    url,
    () =>
      typeof window !== 'undefined' &&
      typeof window.grecaptcha?.ready === 'function' &&
      typeof window.grecaptcha?.execute === 'function',
    timeoutMs
  );
  return Promise.race([
    new Promise((resolve, reject) => {
      try {
        window.grecaptcha.ready(() => {
          Promise.resolve(window.grecaptcha.execute(siteKey, { action: 'fire_app_check' }))
            .then((tok) => {
              if (tok) resolve(String(tok));
              else reject(new Error('grecaptcha.execute returned empty token'));
            })
            .catch(reject);
        });
      } catch (err) {
        reject(err);
      }
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('reCAPTCHA v3 execute timed out')), timeoutMs))
  ]);
}

function parseAppCheckExpireTimeMs(token, ttlRaw) {
  const ttlSec = parseFloat(String(ttlRaw || '').replace(/s$/i, ''));
  if (Number.isFinite(ttlSec) && ttlSec > 0) {
    return Date.now() + Math.floor(ttlSec * 1000);
  }
  try {
    const parts = String(token || '').split('.');
    if (parts.length >= 2) {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
      const payload = JSON.parse(atob(b64 + pad));
      if (payload?.exp) return Number(payload.exp) * 1000;
    }
  } catch {
    // Fallback below
  }
  return Date.now() + 55 * 60 * 1000;
}

async function exchangeWebAppCheckToken({ projectId, appId, apiKey, mode, siteKey, debugToken = '' }) {
  const safeProjectId = encodeURIComponent(projectId);
  const safeAppId = encodeURIComponent(appId).replace(/%3A/gi, ':');
  const safeApiKey = encodeURIComponent(apiKey);
  let endpoint = '';
  let body = null;
  if (mode === 'debug' && debugToken) {
    endpoint = `https://firebaseappcheck.googleapis.com/v1/projects/${safeProjectId}/apps/${safeAppId}:exchangeDebugToken?key=${safeApiKey}`;
    body = { debug_token: debugToken };
  } else if (mode === 'enterprise') {
    const recaptchaToken = await executeRecaptchaForAppCheck('enterprise', siteKey);
    endpoint = `https://firebaseappcheck.googleapis.com/v1/projects/${safeProjectId}/apps/${safeAppId}:exchangeRecaptchaEnterpriseToken?key=${safeApiKey}`;
    body = { recaptcha_enterprise_token: recaptchaToken };
  } else {
    const recaptchaToken = await executeRecaptchaForAppCheck('v3', siteKey);
    endpoint = `https://firebaseappcheck.googleapis.com/v1/projects/${safeProjectId}/apps/${safeAppId}:exchangeRecaptchaV3Token?key=${safeApiKey}`;
    body = { recaptcha_v3_token: recaptchaToken };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errStatus = String(json?.error?.status || '').trim();
      const errMsg = String(json?.error?.message || '').trim() || `HTTP ${res.status}`;
      const err = new Error(`HTTP ${res.status}${errStatus ? ` ${errStatus}` : ''}: ${errMsg}`);
      err.httpStatus = res.status;
      err.serverStatus = errStatus;
      err.serverMessage = errMsg;
      throw err;
    }
    const token = String(json?.token || '').trim();
    if (!token) {
      throw new Error('Firebase App Check exchange returned an empty token');
    }
    const expireTimeMillis = parseAppCheckExpireTimeMs(token, json?.ttl);
    cachedAppCheckToken = token;
    cachedAppCheckTokenExpMs = expireTimeMillis;
    return { token, expireTimeMillis };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWorkerCustomAppCheckToken({ workerBaseUrl, appId, timeoutMs = 10000 }) {
  if (authInstance && typeof authInstance.authStateReady === 'function') {
    await Promise.race([
      authInstance.authStateReady().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 3000))
    ]);
  }
  const user = authInstance?.currentUser || null;
  if (!user || typeof user.getIdToken !== 'function') {
    throw new Error('Sign in with Google first so DueToday can verify your session for Gemini AI.');
  }

  const endpoint = `${workerBaseUrl.replace(/\/+$/, '')}/appcheck-token`;
  const requestOnce = async (forceRefreshIdToken) => {
    const idToken = await user.getIdToken(forceRefreshIdToken);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ appId }),
        signal: controller.signal
      });
      const json = await res.json().catch(() => ({}));
      return { res, json };
    } finally {
      clearTimeout(timer);
    }
  };

  let { res, json } = await requestOnce(false);
  if (res.status === 401) {
    ({ res, json } = await requestOnce(true));
  }
  if (!res.ok) {
    const errMsg = String(json?.error || '').trim() || `HTTP ${res.status}`;
    const err = new Error(
      res.status === 405 || res.status === 404
        ? `Cloudflare Worker /appcheck-token is not deployed yet (${errMsg}). Redeploy cloudflare-worker/worker.js.`
        : `Worker App Check HTTP ${res.status}: ${errMsg}`
    );
    err.httpStatus = res.status;
    err.serverMessage = errMsg;
    throw err;
  }

  const token = String(json?.token || '').trim();
  if (!token) {
    throw new Error('Cloudflare Worker returned an empty App Check token.');
  }
  const parsedExp = Number(json?.expireTimeMillis);
  const expireTimeMillis =
    Number.isFinite(parsedExp) && parsedExp > Date.now()
      ? parsedExp
      : parseAppCheckExpireTimeMs(token, json?.ttl);
  cachedAppCheckToken = token;
  cachedAppCheckTokenExpMs = expireTimeMillis;
  return { token, expireTimeMillis };
}

function readOptionalWebAppCheckDebugToken() {
  try {
    if (typeof self !== 'undefined' && typeof self.FIREBASE_APPCHECK_DEBUG_TOKEN === 'string' && self.FIREBASE_APPCHECK_DEBUG_TOKEN.trim()) {
      return self.FIREBASE_APPCHECK_DEBUG_TOKEN.trim();
    }
    if (typeof localStorage !== 'undefined') {
      const stored = String(localStorage.getItem('duetoday_appcheck_debug_token') || '').trim();
      if (stored) return stored;
    }
  } catch {
    // Ignore storage read issues
  }
  return '';
}

function initWebAppCheckForApp(targetApp, appCheckMod, config) {
  if (!targetApp) return null;
  const projectId = String(config?.projectId || '').trim();
  const isDefaultDueTodayProject = projectId === 'gen-lang-client-0478206806';
  const resolvedWebAppId = String(
    config?.webAppId || (isDefaultDueTodayProject ? '1:657237958495:web:4a1b433d3a59917ebd60ea' : '') || config?.appId || ''
  ).trim();
  const apiKey = String(config?.apiKey || '').trim();
  const explicitV3Key = String(config?.recaptchaSiteKey || '').trim();
  const rawExplicitEnterpriseKey = String(config?.recaptchaEnterpriseSiteKey || '').trim();
  const explicitEnterpriseKey =
    rawExplicitEnterpriseKey === '6LcOdEMuAAAAAODr6pZzVefMn9T1cndOAVwx_Kup' ? '' : rawExplicitEnterpriseKey;
  const defaultEnterpriseKey = isDefaultDueTodayProject ? '6LdC5UMuAAAAAMbjVkR4_AnJxxZirobLebtam8-p' : '';
  const recaptchaEnterpriseSiteKey = explicitEnterpriseKey || (!explicitV3Key ? defaultEnterpriseKey : '');
  const recaptchaSiteKey = explicitV3Key;
  const workerBaseUrl = String(
    config?.appCheckWorkerUrl || config?.canvasProxyUrl || loadedCanvasProxyUrl || DEFAULT_CANVAS_PROXY_URL
  )
    .trim()
    .replace(/\/+$/, '');
  const useWorkerProvider = Boolean(workerBaseUrl && (isDefaultDueTodayProject || config?.appCheckWorkerUrl));
  const appIdShort = resolvedWebAppId ? resolvedWebAppId.slice(-10) : 'none';
  const apiKeyPrefix = apiKey.slice(0, 10);
  const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'unknown';

  const debugToken = readOptionalWebAppCheckDebugToken();

  if (!appCheckMod) {
    loadedAppCheckSummary = 'sdk_module_missing';
    return null;
  }

  const hasAnyProvider = Boolean(useWorkerProvider || recaptchaEnterpriseSiteKey || recaptchaSiteKey || debugToken);
  if (!hasAnyProvider) {
    loadedAppCheckSummary = `not_configured(host=${host}, app=…${appIdShort}, key=${apiKeyPrefix}…)`;
    return null;
  }

  // Use CustomProvider backed by the DueToday Cloudflare Worker (/appcheck-token) so
  // Firebase AI Logic can stay Enforced (required for Gemini 4 Neon / 3.8 Flash) without
  // reCAPTCHA / Fraud Defense false-positive 403 rejections.
  if (appCheckMod.CustomProvider && projectId && resolvedWebAppId && (useWorkerProvider || apiKey)) {
    const primaryMode = useWorkerProvider
      ? 'worker'
      : !explicitEnterpriseKey && explicitV3Key
        ? 'v3'
        : 'enterprise';
    const primaryKey = primaryMode === 'v3' ? recaptchaSiteKey : recaptchaEnterpriseSiteKey;
    const primaryLabel = debugToken
      ? 'DebugToken'
      : primaryMode === 'worker'
        ? 'WorkerCustom'
        : primaryMode === 'v3'
          ? `reCAPTCHA-v3(${primaryKey.slice(0, 10)}…)`
          : `reCAPTCHA-Ent(${primaryKey.slice(0, 10)}…)`;
    loadedAppCheckSummary = `${primaryLabel}, host=${host}, app=…${appIdShort}`;

    let inFlightTokenPromise = null;
    try {
      const provider = new appCheckMod.CustomProvider({
        getToken: async () => {
          if (cachedAppCheckToken && Date.now() + 60_000 < cachedAppCheckTokenExpMs) {
            return { token: cachedAppCheckToken, expireTimeMillis: cachedAppCheckTokenExpMs };
          }
          if (inFlightTokenPromise) {
            return inFlightTokenPromise;
          }
          inFlightTokenPromise = (async () => {
            const activeDebugToken = readOptionalWebAppCheckDebugToken();
            if (activeDebugToken && apiKey) {
              try {
                const tok = await exchangeWebAppCheckToken({
                  projectId,
                  appId: resolvedWebAppId,
                  apiKey,
                  mode: 'debug',
                  siteKey: '',
                  debugToken: activeDebugToken
                });
                verifiedAppCheckMode = 'debug';
                firstWebAppCheckError = '';
                lastWebAppCheckError = '';
                loadedAppCheckSummary = `DebugToken(ok), host=${host}, app=…${appIdShort}`;
                return tok;
              } catch (dbgErr) {
                const msg = String(dbgErr?.message || dbgErr || 'Debug token exchange failed');
                recordWebAppCheckError(`debug: ${msg}`);
                throw dbgErr;
              }
            }

            if (useWorkerProvider) {
              try {
                const tok = await fetchWorkerCustomAppCheckToken({
                  workerBaseUrl,
                  appId: resolvedWebAppId
                });
                verifiedAppCheckMode = 'worker';
                firstWebAppCheckError = '';
                lastWebAppCheckError = '';
                loadedAppCheckSummary = `WorkerCustom(ok), host=${host}, app=…${appIdShort}`;
                return tok;
              } catch (workerErr) {
                const detail = String(workerErr?.message || workerErr || 'Worker App Check failed').slice(0, 260);
                recordWebAppCheckError(detail);
                if (!recaptchaEnterpriseSiteKey && !recaptchaSiteKey) {
                  throw workerErr;
                }
                console.warn('Worker App Check unavailable, falling back to reCAPTCHA:', detail);
              }
            }

            const attempts = [];
            if (verifiedAppCheckMode === 'v3' && (recaptchaSiteKey || recaptchaEnterpriseSiteKey)) {
              attempts.push({ mode: 'v3', siteKey: recaptchaSiteKey || recaptchaEnterpriseSiteKey });
            } else if (verifiedAppCheckMode === 'enterprise' && (recaptchaEnterpriseSiteKey || recaptchaSiteKey)) {
              attempts.push({ mode: 'enterprise', siteKey: recaptchaEnterpriseSiteKey || recaptchaSiteKey });
            } else if (primaryMode === 'v3') {
              if (recaptchaSiteKey) attempts.push({ mode: 'v3', siteKey: recaptchaSiteKey });
              const entKey = recaptchaEnterpriseSiteKey || recaptchaSiteKey;
              if (entKey) attempts.push({ mode: 'enterprise', siteKey: entKey });
            } else {
              if (recaptchaEnterpriseSiteKey) attempts.push({ mode: 'enterprise', siteKey: recaptchaEnterpriseSiteKey });
              const v3Key = recaptchaSiteKey || recaptchaEnterpriseSiteKey;
              if (v3Key) attempts.push({ mode: 'v3', siteKey: v3Key });
            }

            const errors = [];
            for (const attempt of attempts) {
              try {
                const tok = await exchangeWebAppCheckToken({
                  projectId,
                  appId: resolvedWebAppId,
                  apiKey,
                  mode: attempt.mode,
                  siteKey: attempt.siteKey
                });
                verifiedAppCheckMode = attempt.mode;
                firstWebAppCheckError = '';
                lastWebAppCheckError = '';
                loadedAppCheckSummary = `${attempt.mode === 'v3' ? 'reCAPTCHA-v3' : 'reCAPTCHA-Ent'}(${attempt.siteKey.slice(0, 10)}…, ok), host=${host}, app=…${appIdShort}, key=${apiKeyPrefix}…`;
                return tok;
              } catch (err) {
                const tag = attempt.mode === 'v3' ? 'v3' : 'ent';
                const detail = String(err?.message || err || 'unknown error').slice(0, 220);
                errors.push(`${tag}=[${detail}]`);
                const lower = detail.toLowerCase();
                if (
                  lower.includes('api key') ||
                  lower.includes('referer') ||
                  lower.includes('referrer') ||
                  lower.includes('firebaseappcheck.googleapis.com') ||
                  lower.includes('has not been used')
                ) {
                  break;
                }
              }
            }
            const combined = errors.join(' | ') || 'App Check token exchange failed';
            recordWebAppCheckError(combined);
            throw new Error(combined);
          })().finally(() => {
            inFlightTokenPromise = null;
          });
          return inFlightTokenPromise;
        }
      });
      return appCheckMod.initializeAppCheck(targetApp, {
        provider,
        isTokenAutoRefreshEnabled: true
      });
    } catch (err) {
      loadedAppCheckSummary = `init_err(${err?.code || err?.message || 'unknown'})`;
      recordWebAppCheckError(String(err?.message || err || ''));
      console.warn('Web App Check CustomProvider initialization warning:', err?.message || err);
    }
  }

  // Fallback to built-in Firebase App Check providers if CustomProvider is unavailable
  try {
    if (recaptchaEnterpriseSiteKey && appCheckMod.ReCaptchaEnterpriseProvider) {
      const instance = appCheckMod.initializeAppCheck(targetApp, {
        provider: new appCheckMod.ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
        isTokenAutoRefreshEnabled: true
      });
      loadedAppCheckSummary = `reCAPTCHA-Ent(${recaptchaEnterpriseSiteKey.slice(0, 10)}…, host=${host}, app=…${appIdShort}, key=${apiKeyPrefix}…)`;
      return instance;
    } else if (recaptchaSiteKey && appCheckMod.ReCaptchaV3Provider) {
      const instance = appCheckMod.initializeAppCheck(targetApp, {
        provider: new appCheckMod.ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true
      });
      loadedAppCheckSummary = `reCAPTCHA-v3(${recaptchaSiteKey.slice(0, 10)}…, host=${host}, app=…${appIdShort}, key=${apiKeyPrefix}…)`;
      return instance;
    }
  } catch (err) {
    loadedAppCheckSummary = `init_err(${err?.code || err?.message || 'unknown'})`;
    recordWebAppCheckError(String(err?.message || err || ''));
    console.warn('Web App Check initialization warning:', err?.message || err);
  }
  return null;
}

function initWebAppCheckIfReady(appCheckMod, config) {
  const targetApp = aiAppInstance || appInstance;
  if (!targetApp || appCheckInstance) return;
  appCheckInstance = initWebAppCheckForApp(targetApp, appCheckMod, config);
}

export async function ensureFirebaseAiReady({ initAppCheck = true } = {}) {
  if (firebaseModules?.aiMod) {
    if (initAppCheck && !appCheckInstance && firebaseModules.appCheckMod && loadedFirebaseConfig) {
      initWebAppCheckIfReady(firebaseModules.appCheckMod, loadedFirebaseConfig);
    }
    return Boolean(appInstance && firebaseModules?.aiMod);
  }
  if (!aiSdkLoadPromise) {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    aiSdkLoadPromise = Promise.all([
      import(`${base}/firebase-ai.js`).catch(() => null),
      import(`${base}/firebase-app-check.js`).catch(() => null)
    ]).then(([aiMod, appCheckMod]) => {
      firebaseModules = {
        ...(firebaseModules || {}),
        aiMod,
        appCheckMod
      };
      return Boolean(appInstance && aiMod);
    });
  }
  const ok = await aiSdkLoadPromise;
  if (ok && initAppCheck && !appCheckInstance && firebaseModules?.appCheckMod && loadedFirebaseConfig) {
    initWebAppCheckIfReady(firebaseModules.appCheckMod, loadedFirebaseConfig);
  }
  return ok;
}

/**
 * Recovers from an in-memory @firebase/app-check throttle lockout or stale token state
 * by spinning up a clean secondary FirebaseApp for AI calls.
 */
export async function resetWebAiAppCheckIfThrottled() {
  if (!firebaseModules?.appMod || !firebaseModules?.aiMod || !loadedFirebaseConfig) {
    return false;
  }
  const { appMod, appCheckMod } = firebaseModules;
  const oldSecondary = aiAppInstance && aiAppInstance !== appInstance ? aiAppInstance : null;
  aiInstance = null;
  appCheckInstance = null;
  await clearAppCheckThrottleStorage();
  const refreshedCfg = await Promise.race([
    fetchFreshFirebaseConfig(),
    new Promise((resolve) => setTimeout(() => resolve(null), 2000))
  ]).catch(() => null);
  if (refreshedCfg && refreshedCfg.apiKey && refreshedCfg.projectId) {
    loadedFirebaseConfig = refreshedCfg;
  }
  if (oldSecondary && typeof appMod.deleteApp === 'function') {
    try {
      await appMod.deleteApp(oldSecondary);
    } catch {
      // Ignore cleanup errors on secondary app
    }
  }
  aiAppGeneration += 1;
  const freshConfig = buildResolvedFirebaseConfig(loadedFirebaseConfig);
  aiAppInstance = appMod.initializeApp(freshConfig, `duetoday-ai-${aiAppGeneration}`);
  if (appCheckMod) {
    appCheckInstance = initWebAppCheckForApp(aiAppInstance, appCheckMod, loadedFirebaseConfig);
  }
  return Boolean(aiAppInstance);
}

function readCachedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(FB_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.apiKey && parsed.projectId) return parsed;
  } catch {
    // Ignore storage failures
  }
  return null;
}

async function fetchFreshFirebaseConfig() {
  try {
    const res = await fetch(`./firebase-config.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const cfg = await res.json();
      if (cfg && cfg.apiKey && cfg.projectId) {
        try {
          localStorage.setItem(FB_CONFIG_CACHE_KEY, JSON.stringify(cfg));
        } catch {
          // Ignore storage quota issues
        }
        return cfg;
      }
    }
  } catch {
    // Network unavailable
  }
  return null;
}

export async function purgeStaleFirestoreIndexedDb() {
  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await Promise.race([
        indexedDB.databases(),
        new Promise((resolve) => setTimeout(() => resolve([]), 1000))
      ]);
      await Promise.all(
        (dbs || [])
          .map((d) => d?.name)
          .filter((name) => typeof name === 'string' && name.startsWith('firestore/'))
          .map(
            (name) =>
              new Promise((resolve) => {
                try {
                  const req = indexedDB.deleteDatabase(name);
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                  setTimeout(resolve, 600);
                } catch {
                  resolve();
                }
              })
          )
      );
    }
  } catch {
    // Non-fatal cleanup
  }
}

export async function initFirebase() {
  installGlobalAssertionGuard();

  const cachedConfig = readCachedFirebaseConfig();
  // Prefer fresh firebase-config.json (with fast fallback to cache if offline) so updated
  // App Check keys, webAppId, or project configs apply immediately on the first load.
  const configPromise = Promise.race([
    fetchFreshFirebaseConfig(),
    new Promise((resolve) => setTimeout(() => resolve(null), 2500))
  ]).then((fresh) => fresh || cachedConfig || fetchFreshFirebaseConfig());

  let config = null;
  let sdk = null;
  try {
    [config, sdk] = await Promise.all([configPromise, loadCoreFirebaseSdk()]);
  } catch (err) {
    console.warn('Firebase SDK load failed:', err?.message || err);
    return { ready: false, reason: 'sdk_load_failed' };
  }

  if (!config || !config.apiKey || !config.projectId) {
    return { ready: false, reason: 'config_missing' };
  }

  loadedFirebaseConfig = config;
  const { appMod, authMod, fsMod } = sdk;
  const firebaseConfig = buildResolvedFirebaseConfig(config);

  appInstance = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig);
  authInstance = authMod.getAuth(appInstance);
  loadedProjectId = String(config.projectId || '').trim();
  const databaseId = config.databaseId || undefined;
  loadedDatabaseId = databaseId || '(default)';

  // Run one-time stale IndexedDB cleanup in background so repeat page loads never stall
  try {
    if (!localStorage.getItem(FB_IDB_PURGED_KEY)) {
      localStorage.setItem(FB_IDB_PURGED_KEY, '1');
      purgeStaleFirestoreIndexedDb().catch(() => {});
    }
  } catch {
    // Ignore storage errors
  }

  // Use default in-memory Firestore settings without experimentalForceLongPolling /
  // experimentalAutoDetectLongPolling, which trigger Firebase JS SDK issues #10008 / #10310
  // (WatchChangeAggregator ca9 / AsyncQueue b815).
  dbInstance = databaseId
    ? fsMod.getFirestore(appInstance, databaseId)
    : fsMod.getFirestore(appInstance);

  aiInstance = null;
  const rawProxy = String(config.canvasProxyUrl || DEFAULT_CANVAS_PROXY_URL).trim().replace(/\/+$/, '');
  loadedCanvasProxyUrl =
    rawProxy.startsWith('/') && typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${rawProxy}`
      : rawProxy;

  // Run one-time stale App Check throttle IDB purge before loading firebase-app-check.js
  // so browsers previously trapped in a 24-hour appCheck/throttled lockout recover immediately.
  try {
    if (!localStorage.getItem(FB_APPCHECK_IDB_PURGED_KEY)) {
      localStorage.setItem(FB_APPCHECK_IDB_PURGED_KEY, '1');
      await clearAppCheckThrottleStorage({ preserveConfigCache: true });
    }
  } catch {
    // Ignore storage errors
  }

  // Preload Firebase AI & App Check JS modules in background without invoking reCAPTCHA on cold boot;
  // App Check initializes lazily on first user-triggered AI request for higher attestation trust.
  ensureFirebaseAiReady({ initAppCheck: false }).catch(() => {});

  // Only invoke getRedirectResult when this tab explicitly initiated a redirect sign-in.
  // Calling getRedirectResult unconditionally on normal visits can stall Firebase Auth's internal
  // auth queue on networks/browsers that restrict third-party iframes, blocking both Google and Email sign-in.
  let hasPendingRedirect = false;
  try {
    hasPendingRedirect = sessionStorage.getItem(FB_REDIRECT_PENDING_KEY) === '1';
    if (hasPendingRedirect) {
      sessionStorage.removeItem(FB_REDIRECT_PENDING_KEY);
    }
  } catch {
    hasPendingRedirect = false;
  }
  if (hasPendingRedirect) {
    try {
      await Promise.race([
        authMod.getRedirectResult(authInstance),
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]);
    } catch (err) {
      console.warn('Redirect sign-in check:', err?.code || err?.message);
    }
  }

  return { ready: true, config };
}

export function getCanvasProxyUrl() {
  return loadedCanvasProxyUrl;
}

export async function getCurrentFirebaseIdToken(forceRefresh = false) {
  const user = authInstance?.currentUser;
  if (!user || typeof user.getIdToken !== 'function') return '';
  try {
    return await withFirestoreTimeout(user.getIdToken(Boolean(forceRefresh)), 5000, 'Auth token');
  } catch {
    return '';
  }
}

export function isAiAvailable() {
  return Boolean(appInstance);
}

export async function diagnoseWebAppCheck(timeoutMs = 8000) {
  const aiHasAc = aiInstance ? (aiInstance.appCheck ? 'yes' : 'no') : 'none';
  if (
    lastWebAppCheckError &&
    (appCheckThrottledInSession ||
      isWebAppCheckThrottleText(lastWebAppCheckError) ||
      Date.now() - lastWebAppCheckErrorAtMs < 15_000)
  ) {
    return `${loadedAppCheckSummary}, aiAC=${aiHasAc}: ${lastWebAppCheckError}`;
  }
  if (!appCheckInstance || !firebaseModules?.appCheckMod?.getToken) {
    return `${loadedAppCheckSummary}, aiAC=${aiHasAc}${firstWebAppCheckError ? `: ${firstWebAppCheckError}` : ''}`;
  }
  const decodeJwtTag = (token) => {
    try {
      const parts = String(token || '').split('.');
      if (parts.length < 2) return 'malformed';
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
      const payload = JSON.parse(atob(b64 + pad));
      if (payload?.exp) {
        cachedAppCheckToken = token;
        cachedAppCheckTokenExpMs = Number(payload.exp) * 1000;
      }
      const sub = payload?.sub ? `sub=…${String(payload.sub).slice(-10)}` : '';
      const aud = Array.isArray(payload?.aud) ? payload.aud.join(',') : String(payload?.aud || '');
      const audShort = aud ? `aud=${aud.slice(0, 28)}` : '';
      const nowSec = Math.floor(Date.now() / 1000);
      const ttl = payload?.exp && payload?.iat ? `ttl=${payload.exp - payload.iat}s` : '';
      const rem = payload?.exp ? `rem=${payload.exp - nowSec}s` : '';
      return [sub, audShort, ttl, rem].filter(Boolean).join(' ') || 'jwt';
    } catch {
      return 'unparsed';
    }
  };
  try {
    const res = await Promise.race([
      firebaseModules.appCheckMod.getToken(appCheckInstance, false),
      new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs))
    ]);
    const token = String(res?.token || '');
    if (!token) {
      return `${loadedAppCheckSummary}, aiAC=${aiHasAc}: empty token returned`;
    }
    return `${loadedAppCheckSummary}, aiAC=${aiHasAc}: token_ok(${decodeJwtTag(token)})`;
  } catch (err) {
    const code = err?.code ? `${err.code}: ` : '';
    const httpStatus = err?.customData?.httpStatus ? ` (HTTP ${err.customData.httpStatus})` : '';
    const msg = String(err?.message || err || 'unknown error').slice(0, 240);
    const detail = `${code}${msg}${httpStatus}`;
    recordWebAppCheckError(detail);
    const rootCause =
      firstWebAppCheckError &&
      !isWebAppCheckThrottleText(firstWebAppCheckError) &&
      isWebAppCheckThrottleText(detail)
        ? `first=${firstWebAppCheckError} | `
        : '';
    return `${loadedAppCheckSummary}, aiAC=${aiHasAc}: ${rootCause}${detail}`;
  }
}

export function createGenerativeModel({ model, generationConfig, systemInstruction, tools }) {
  if (!appInstance || !firebaseModules?.aiMod) {
    throw new Error('Firebase AI Logic is not available in this session yet.');
  }
  if (!authInstance?.currentUser) {
    throw new Error('Sign in to your DueToday account to use Gemini features.');
  }
  const { aiMod, appCheckMod } = firebaseModules;
  const targetApp = aiAppInstance || appInstance;
  if (!appCheckInstance && appCheckMod && loadedFirebaseConfig) {
    appCheckInstance = initWebAppCheckForApp(targetApp, appCheckMod, loadedFirebaseConfig);
  }
  if (!aiInstance) {
    // Use standard cached App Check tokens (useLimitedUseAppCheckTokens: false, Replay Protection OFF)
    // so every message does not execute a fresh reCAPTCHA Enterprise exchange or fail client-side
    // with a 24-hour appCheck/throttled lockout before reaching Gemini.
    aiInstance = aiMod.getAI(targetApp, {
      backend: new aiMod.GoogleAIBackend(),
      useLimitedUseAppCheckTokens: false
    });
  }
  const params = { model };
  if (generationConfig) params.generationConfig = generationConfig;
  if (systemInstruction) params.systemInstruction = systemInstruction;
  if (Array.isArray(tools) && tools.length) params.tools = tools;
  return aiMod.getGenerativeModel(aiInstance, params);
}

export function onAuthChanged(callback) {
  if (!authInstance || !firebaseModules) return () => {};
  return firebaseModules.authMod.onAuthStateChanged(authInstance, callback);
}

function withAuthTimeout(promise, ms = 20_000, label = 'Sign-in') {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(
          `${label} timed out. Check your internet connection (or try Email Sign-In Link if school Wi-Fi blocks Google).`
        );
        err.code = 'auth/timeout';
        reject(err);
      }, ms);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function signInWithGoogleAccount() {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const { authMod } = firebaseModules;
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let unsubAuthRace = null;
  let timeoutId = null;
  try {
    const popupPromise = authMod.signInWithPopup(authInstance, provider);
    // Under strict Cross-Origin-Opener-Policy (COOP) headers, signInWithPopup can stay pending
    // even after Google auth succeeds and onAuthStateChanged fires. Resolve immediately if a user arrives.
    const authCompletedPromise = new Promise((resolve) => {
      const startUid = authInstance.currentUser?.uid || '';
      unsubAuthRace = authMod.onAuthStateChanged(authInstance, (user) => {
        if (user && user.uid && user.uid !== startUid) {
          resolve({ user });
        }
      });
    });
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        const err = new Error(
          'Google sign-in timed out or the popup was blocked. You can retry Google sign-in or switch to Email / Email Link.'
        );
        err.code = 'auth/timeout';
        reject(err);
      }, 25_000);
    });

    const result = await Promise.race([popupPromise, authCompletedPromise, timeoutPromise]);
    return result?.user || authInstance.currentUser || null;
  } catch (err) {
    // If Firebase Auth actually completed in the background despite a popup race error, succeed cleanly.
    if (authInstance?.currentUser) {
      return authInstance.currentUser;
    }
    const code = err?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        sessionStorage.setItem(FB_REDIRECT_PENDING_KEY, '1');
      } catch {
        // Ignore session storage issues
      }
      await withAuthTimeout(authMod.signInWithRedirect(authInstance, provider), 15_000, 'Google redirect sign-in');
      return null;
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Add "${host}" to Authorized Domains in Firebase Console (${loadedProjectId || 'your project'}) → Authentication → Settings → Authorized domains.`
      );
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (typeof unsubAuthRace === 'function') {
      try {
        unsubAuthRace();
      } catch {
        // ignore
      }
    }
  }
}

export function friendlyAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  if (code === 'auth/timeout') {
    return err?.message || 'Sign-in timed out. Please check your connection and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    const pid = loadedProjectId || 'your Firebase project';
    return `Email/Password or Email Link sign-in isn't enabled yet. Open Firebase Console → ${pid} → Authentication → Sign-in method → Email/Password and enable both Email/Password and Email link (passwordless sign-in).`;
  }
  if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    const pid = loadedProjectId || 'your Firebase project';
    return `Add "${host}" to Authorized Domains in Firebase Console (${pid}) → Authentication → Settings → Authorized domains so Email Sign-In Links work here.`;
  }
  if (code === 'auth/quota-exceeded') {
    return 'Today’s Firebase Email Sign-In Link limit was reached (5/day on free Spark plan). Sign in with a password, or upgrade Firebase to Blaze for 25,000/day.';
  }
  if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
    return 'That sign-in link has expired or was already used. Enter your Gmail below to send a fresh sign-in link.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password. If you usually sign in with Google and haven’t set a password yet, use the Email Link tab to sign in via your Gmail inbox—or sign in with Google once and open Account → Set School Login Password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This Gmail already has an account (from Sign in with Google). Switch to the Email Link tab to sign in directly via Gmail, or sign in with Google once and open Account → Set School Login Password.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address (for example, yourname@gmail.com).';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password with at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many sign-in attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Firebase Auth. Check your connection and try again.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'A password is already set on this account.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'For security, please confirm your Google sign-in popup (or sign out and sign back in) and tap Save Password again.';
  }
  return err?.message || 'Authentication failed. Please try again.';
}

export async function signInWithEmailAccount(email, password) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const emailCheck = canonicalizeEmail(email);
  if (!emailCheck.ok) {
    throw new Error(emailCheck.error);
  }
  const cleanEmail = emailCheck.email;
  const pwdCheck = validatePasswordBounds(password);
  if (!pwdCheck.ok) {
    throw new Error(pwdCheck.error);
  }
  const cleanPassword = pwdCheck.password;
  try {
    const cred = await withAuthTimeout(
      firebaseModules.authMod.signInWithEmailAndPassword(authInstance, cleanEmail, cleanPassword),
      20_000,
      'Email sign-in'
    );
    return cred?.user || authInstance.currentUser || null;
  } catch (err) {
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

export async function createEmailAccount(email, password, displayName = '') {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const emailCheck = canonicalizeEmail(email);
  if (!emailCheck.ok) {
    throw new Error(emailCheck.error);
  }
  const cleanEmail = emailCheck.email;
  const pwdCheck = validatePasswordBounds(password);
  if (!pwdCheck.ok) {
    throw new Error(pwdCheck.error);
  }
  const cleanPassword = pwdCheck.password;
  const cleanName = sanitizeDisplayName(displayName);
  try {
    const cred = await withAuthTimeout(
      firebaseModules.authMod.createUserWithEmailAndPassword(
        authInstance,
        cleanEmail,
        cleanPassword
      ),
      20_000,
      'Account creation'
    );
    if (cleanName && cred?.user && firebaseModules.authMod.updateProfile) {
      await withAuthTimeout(
        firebaseModules.authMod.updateProfile(cred.user, { displayName: cleanName }),
        6000,
        'Profile update'
      ).catch(() => {});
    }
    return cred?.user || authInstance.currentUser || null;
  } catch (err) {
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

export async function sendPasswordResetForEmail(email) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const emailCheck = canonicalizeEmail(email);
  if (!emailCheck.ok) {
    throw new Error('Enter a valid Gmail or email address first so we know where to send the link.');
  }
  const cleanEmail = emailCheck.email;
  try {
    await withAuthTimeout(
      firebaseModules.authMod.sendPasswordResetEmail(authInstance, cleanEmail),
      20_000,
      'Password reset'
    );
  } catch (err) {
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

const EMAIL_LINK_STORAGE_KEY = 'duetoday_email_link_pending';

export async function sendSignInLinkForEmail(email) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const emailCheck = canonicalizeEmail(email);
  if (!emailCheck.ok) {
    throw new Error('Enter a valid Gmail or email address first so we know where to send the sign-in link.');
  }
  const cleanEmail = emailCheck.email;
  const continueUrl = buildSafeAuthContinueUrl({
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/'
  });
  try {
    await withAuthTimeout(
      firebaseModules.authMod.sendSignInLinkToEmail(authInstance, cleanEmail, {
        url: continueUrl,
        handleCodeInApp: true
      }),
      20_000,
      'Sending sign-in link'
    );
    try {
      window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
    } catch {
      // Private browsing storage failure is non-fatal; user will confirm email on return
    }
  } catch (err) {
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

export function isPendingEmailLinkUrl(href = '') {
  if (!authInstance || !firebaseModules?.authMod?.isSignInWithEmailLink) return false;
  const target = href || (typeof window !== 'undefined' ? window.location.href : '');
  if (!target) return false;
  try {
    return Boolean(firebaseModules.authMod.isSignInWithEmailLink(authInstance, target));
  } catch {
    return false;
  }
}

export function getPendingEmailLinkAddress() {
  try {
    return String(window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function clearPendingEmailLinkUrl() {
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const safePath = sanitizeSafeRelativePath(window.location.pathname);
      window.history.replaceState({}, document.title, safePath);
    }
  } catch {
    // Ignore history errors
  }
}

export async function completeSignInWithEmailLink(email, href = '') {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const emailCheck = canonicalizeEmail(email);
  if (!emailCheck.ok) {
    throw new Error('Please enter the Gmail or email address that received this sign-in link.');
  }
  const cleanEmail = emailCheck.email;
  const targetUrl = href || (typeof window !== 'undefined' ? window.location.href : '');
  try {
    const result = await withAuthTimeout(
      firebaseModules.authMod.signInWithEmailLink(authInstance, cleanEmail, targetUrl),
      20_000,
      'Email link sign-in'
    );
    try {
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    clearPendingEmailLinkUrl();
    return result?.user || authInstance.currentUser || null;
  } catch (err) {
    clearPendingEmailLinkUrl();
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

export function currentUserHasPasswordProvider() {
  const user = authInstance?.currentUser;
  if (!user || !Array.isArray(user.providerData)) return false;
  return user.providerData.some((p) => p?.providerId === 'password');
}

export async function linkPasswordToCurrentUser(password) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const user = authInstance.currentUser;
  if (!user || !user.email) {
    throw new Error('You must be signed in with an email address first.');
  }
  const pwdCheck = validatePasswordBounds(password);
  if (!pwdCheck.ok) {
    throw new Error(pwdCheck.error);
  }
  const cleanPassword = pwdCheck.password;
  const { authMod } = firebaseModules;
  const credential = authMod.EmailAuthProvider.credential(user.email, cleanPassword);
  try {
    await authMod.linkWithCredential(user, credential);
  } catch (err) {
    const code = String(err?.code || '').toLowerCase();
    if (code === 'auth/requires-recent-login' && typeof authMod.reauthenticateWithPopup === 'function') {
      try {
        const provider = new authMod.GoogleAuthProvider();
        provider.setCustomParameters({ login_hint: user.email, prompt: 'select_account' });
        await authMod.reauthenticateWithPopup(user, provider);
        await authMod.linkWithCredential(user, credential);
        return;
      } catch (reauthErr) {
        const wrappedReauth = new Error(friendlyAuthError(reauthErr));
        wrappedReauth.code = reauthErr?.code || '';
        throw wrappedReauth;
      }
    }
    const wrapped = new Error(friendlyAuthError(err));
    wrapped.code = err?.code || '';
    throw wrapped;
  }
}

export async function signOutAccount() {
  if (!authInstance || !firebaseModules) return;
  await firebaseModules.authMod.signOut(authInstance);
}

export async function reconnectCloudSync(uidOverride = '') {
  const user = authInstance?.currentUser;
  const uid = uidOverride || activeWorkspaceUid || user?.uid || '';
  if (!uid || !user) {
    return { ok: false, message: 'Sign in required for cloud sync.' };
  }

  const health = await probeWorkspaceRestHealth(uid, { forceTokenRefresh: true });
  if (!health.ok) {
    return {
      ok: false,
      message: health.message || 'Cloud sync access failed — try signing out and signing back in.'
    };
  }

  if (sdkStreamBroken || !dbInstance || !firebaseModules?.fsMod?.enableNetwork) {
    if (activeWorkspaceUid === uid && activeWorkspaceHandlers) {
      try {
        await fetchWorkspaceViaRest(uid, activeWorkspaceHandlers);
        return { ok: true, mode: 'rest' };
      } catch (err) {
        console.warn('REST cloud refresh warning:', err?.message || err);
        return { ok: false, message: friendlyCloudError(err) };
      }
    }
    return { ok: true, mode: 'rest' };
  }

  try {
    await withFirestoreTimeout(firebaseModules.fsMod.enableNetwork(dbInstance), 4000, 'Reconnect cloud');
    return { ok: true, mode: 'sdk' };
  } catch (err) {
    if (isInternalAssertionError(err)) {
      activateRestWorkspaceFallback();
      return { ok: true, mode: 'rest' };
    }
    console.warn('Cloud reconnect attempt warning (switching to REST):', err?.message || err);
    activateRestWorkspaceFallback();
    return { ok: true, mode: 'rest' };
  }
}

export function subscribeUserWorkspace(uid, handlers) {
  if (!firebaseModules || !uid) return () => {};
  if (activeWorkspaceCleanup) {
    try {
      activeWorkspaceCleanup();
    } catch {
      // Ignore stale teardown errors
    }
    activeWorkspaceCleanup = null;
  }
  activeWorkspaceUid = uid;
  activeWorkspaceHandlers = handlers;

  if (sdkStreamBroken || !dbInstance) {
    activateRestWorkspaceFallback();
    return () => {
      if (activeWorkspaceUid === uid) {
        activeWorkspaceUid = '';
        activeWorkspaceHandlers = null;
      }
      if (activeWorkspaceCleanup) {
        activeWorkspaceCleanup();
        activeWorkspaceCleanup = null;
      }
    };
  }

  const { fsMod } = firebaseModules;
  const userRef = fsMod.doc(dbInstance, 'users', uid);

  const unsubs = [];
  let handledPermProbe = false;
  const handleError = (err) => {
    if (activeWorkspaceUid !== uid) return;
    if (isInternalAssertionError(err)) {
      activateRestWorkspaceFallback();
      return;
    }
    const code = String(err?.code || '').toLowerCase();
    if (code === 'permission-denied') {
      if (handledPermProbe) return;
      handledPermProbe = true;
      probeWorkspaceRestHealth(uid, { forceTokenRefresh: true })
        .then((health) => {
          if (activeWorkspaceUid !== uid) return;
          if (health.ok) {
            console.warn('Firestore Web SDK stream reported permission-denied while REST works; switching to REST sync.');
            handlers.onHealthy?.();
            activateRestWorkspaceFallback();
          } else {
            handlers.onError?.(health.message || friendlyCloudError(err));
          }
        })
        .catch(() => {
          if (activeWorkspaceUid === uid) {
            handlers.onError?.(friendlyCloudError(err));
          }
        });
      return;
    }
    handlers.onError?.(friendlyCloudError(err));
    if (isOfflineFirestoreError(err)) {
      diagnoseFirestoreRestError(err, uid)
        .then((detailed) => {
          if (detailed && activeWorkspaceUid === uid) handlers.onError?.(detailed);
        })
        .catch(() => {});
    }
  };

  unsubs.push(
    fsMod.onSnapshot(
      userRef,
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        handlers.onProfile?.(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
          fromCache: Boolean(snap.metadata?.fromCache)
        });
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'courses'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = sortCourses(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onCourses?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'class_sessions'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = sortClasses(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onClasses?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'personal_notes'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = sortNotes(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onNotes?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'academic_items'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = sortAcademicItems(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onItems?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.doc(userRef, 'integrations', 'canvas'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        handlers.onCanvasIntegration?.(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
          fromCache: Boolean(snap.metadata?.fromCache)
        });
      },
      (err) => {
        if (activeWorkspaceUid !== uid) return;
        if (isInternalAssertionError(err)) {
          activateRestWorkspaceFallback();
          return;
        }
        console.warn('Canvas integration listener warning:', err?.code || err?.message || err);
        handlers.onCanvasIntegrationError?.(err);
      }
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'gemini_chats'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        const list = sortGeminiChats(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onGeminiChats?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      (err) => {
        if (activeWorkspaceUid !== uid) return;
        if (isInternalAssertionError(err)) {
          activateRestWorkspaceFallback();
          return;
        }
        console.warn('Gemini chats listener warning:', err?.code || err?.message || err);
      }
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'announcements'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = sortAnnouncements(snap.docs.map((d) => ({ docId: d.id, ...d.data() })));
        handlers.onAnnouncements?.(list, {
          fromCache: Boolean(snap.metadata?.fromCache),
          empty: snap.empty
        });
      },
      (err) => {
        if (activeWorkspaceUid !== uid) return;
        if (isInternalAssertionError(err)) {
          activateRestWorkspaceFallback();
          return;
        }
        console.warn('Announcements listener warning:', err?.code || err?.message || err);
      }
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.doc(userRef, 'ai_access', 'subscription'),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        handlers.onAiSubscription?.(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
          fromCache: Boolean(snap.metadata?.fromCache)
        });
      },
      (err) => {
        if (activeWorkspaceUid !== uid) return;
        if (isInternalAssertionError(err)) {
          activateRestWorkspaceFallback();
          return;
        }
        console.warn('AI subscription listener warning:', err?.code || err?.message || err);
      }
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.doc(dbInstance, 'ai_payment_requests', uid),
      (snap) => {
        if (activeWorkspaceUid !== uid) return;
        handlers.onAiPaymentRequest?.(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
          fromCache: Boolean(snap.metadata?.fromCache)
        });
      },
      (err) => {
        if (activeWorkspaceUid !== uid) return;
        if (isInternalAssertionError(err)) {
          activateRestWorkspaceFallback();
          return;
        }
        console.warn('AI payment request listener warning:', err?.code || err?.message || err);
      }
    )
  );

  const sdkTeardown = () => {
    unsubs.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    });
  };
  activeWorkspaceCleanup = sdkTeardown;

  return () => {
    if (activeWorkspaceUid === uid) {
      activeWorkspaceUid = '';
      activeWorkspaceHandlers = null;
    }
    if (activeWorkspaceCleanup) {
      activeWorkspaceCleanup();
      activeWorkspaceCleanup = null;
    } else {
      sdkTeardown();
    }
  };
}

function generateLocalId() {
  return Math.floor(100_000 + Math.random() * 1_899_999_999);
}

async function runSdkOrRest(sdkOp, restOp) {
  if (sdkStreamBroken || !dbInstance || !firebaseModules) {
    return restOp();
  }
  try {
    return await sdkOp();
  } catch (err) {
    if (isInternalAssertionError(err)) {
      activateRestWorkspaceFallback();
      return restOp();
    }
    throw err;
  }
}

export async function ensureUserProfile(user) {
  if (!user?.uid) return;
  const profileFields = {
    userId: user.uid,
    displayName: sanitizeDisplayName(user.displayName || ''),
    email: String(user.email || '').trim().toLowerCase().slice(0, 200),
    showCompletedInToday: true,
    classRemindersEnabled: false,
    morningSummaryEnabled: true,
    morningSummaryHour: 7,
    morningSummaryMinute: 30,
    assignmentRemindersEnabled: true,
    assignmentReminderLeadHours: 2
  };

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', user.uid);
      try {
        const snap = await withFirestoreTimeout(fsMod.getDoc(ref), 9000, 'Profile fetch');
        if (!snap.exists()) {
          await commitWriteWithTimeout(
            fsMod.setDoc(ref, {
              ...profileFields,
              createdAt: fsMod.serverTimestamp(),
              updatedAt: fsMod.serverTimestamp()
            }),
            9000,
            'Profile create'
          );
        }
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          console.warn('Profile initialization deferred until online:', err?.message || err);
          return;
        }
        throw err;
      }
    },
    async () => {
      const headers = await getAuthHeaders();
      const existing = await restGetDoc(`users/${user.uid}`, headers);
      if (!existing) {
        await restCommitWrites(
          [
            buildRestWrite({
              relPath: `users/${user.uid}`,
              fields: {
                ...profileFields,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: false
            })
          ],
          headers
        );
      }
    }
  );
}

export async function updateShowCompletedPref(uid, showCompleted) {
  if (!uid) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          showCompletedInToday: Boolean(showCompleted),
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Preference update'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}`,
          fields: {
            showCompletedInToday: Boolean(showCompleted),
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['showCompletedInToday']
        })
      ]);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function updateReminderPreferencesCloud(uid, prefs = {}) {
  if (!uid) return;
  const classRemindersEnabled = Boolean(prefs.classRemindersEnabled);
  const morningSummaryEnabled = Boolean(prefs.morningSummaryEnabled);
  const morningSummaryHour = Math.max(0, Math.min(23, Math.round(Number(prefs.morningSummaryHour ?? 7))));
  const morningSummaryMinute = Math.max(0, Math.min(59, Math.round(Number(prefs.morningSummaryMinute ?? 30))));
  const assignmentRemindersEnabled = Boolean(prefs.assignmentRemindersEnabled);
  const assignmentReminderLeadHours = Math.max(
    1,
    Math.min(48, Math.round(Number(prefs.assignmentReminderLeadHours ?? 12)))
  );

  const fields = {
    classRemindersEnabled,
    morningSummaryEnabled,
    morningSummaryHour,
    morningSummaryMinute,
    assignmentRemindersEnabled,
    assignmentReminderLeadHours
  };

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          ...fields,
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Reminder preferences update'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}`,
          fields: {
            ...fields,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: Object.keys(fields)
        })
      ]);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function toggleAcademicItemCompleted(uid, docId, nextCompleted) {
  if (!uid || !docId) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'academic_items', docId);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          localCompleted: Boolean(nextCompleted),
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Assignment update'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}/academic_items/${docId}`,
          fields: {
            localCompleted: Boolean(nextCompleted),
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['localCompleted']
        })
      ]);
    }
  );
}

export async function updateAcademicItemStatus(uid, docIdsOrId, { localCompleted, canvasSubmitted, canvasGraded }) {
  if (!uid || !docIdsOrId) return;
  const ids = Array.from(new Set((Array.isArray(docIdsOrId) ? docIdsOrId : [docIdsOrId]).filter(Boolean)));
  if (!ids.length) return;

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      await commitWriteWithTimeout(
        Promise.all(
          ids.map((docId) => {
            const ref = fsMod.doc(dbInstance, 'users', uid, 'academic_items', docId);
            return fsMod.updateDoc(ref, {
              localCompleted: Boolean(localCompleted),
              canvasSubmitted: Boolean(canvasSubmitted),
              canvasGraded: Boolean(canvasGraded),
              updatedAt: fsMod.serverTimestamp()
            }).catch((err) => {
              if (err?.code === 'not-found' && ids.length > 1) return;
              throw err;
            });
          })
        ),
        8000,
        'Assignment status update'
      );
    },
    async () => {
      const headers = await getAuthHeaders();
      const writes = ids.map((docId) =>
        buildRestWrite({
          relPath: `users/${uid}/academic_items/${docId}`,
          fields: {
            localCompleted: Boolean(localCompleted),
            canvasSubmitted: Boolean(canvasSubmitted),
            canvasGraded: Boolean(canvasGraded),
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['localCompleted', 'canvasSubmitted', 'canvasGraded']
        })
      );
      await restCommitWrites(writes, headers);
    }
  );
}

export async function upsertAcademicItemSubmissionCloud(uid, item) {
  if (!uid || !item || !item.itemId) return;
  const rawItemId = String(item.itemId || '').trim().slice(0, 256);
  const docId = item.docId || `item_${await sha256Hex32(rawItemId)}`;
  if (!docId || String(docId).startsWith('local_')) return;

  const validScore = typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0 && item.score <= 100000
    ? item.score
    : null;
  const validGrade = typeof item.grade === 'string' && item.grade.trim()
    ? item.grade.trim().slice(0, 40)
    : null;
  const validGradedAt = typeof item.gradedAtMillis === 'number' && Number.isFinite(item.gradedAtMillis) && item.gradedAtMillis >= 0
    ? Math.round(item.gradedAtMillis)
    : null;
  const validComments = typeof item.teacherCommentsJson === 'string'
    ? item.teacherCommentsJson.slice(0, 12000)
    : '';
  const syncedAt = Math.max(0, Math.round(Number(item.syncedAtMillis) || Date.now()));

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'academic_items', docId);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          canvasSubmitted: Boolean(item.canvasSubmitted),
          canvasGraded: Boolean(item.canvasGraded),
          canvasMissing: Boolean(item.canvasMissing),
          canvasLate: Boolean(item.canvasLate),
          score: validScore !== null ? validScore : fsMod.deleteField(),
          grade: validGrade !== null ? validGrade : fsMod.deleteField(),
          gradedAtMillis: validGradedAt !== null ? validGradedAt : fsMod.deleteField(),
          teacherCommentsJson: validComments,
          syncedAtMillis: syncedAt,
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Assignment grade update'
      );
    },
    async () => {
      const headers = await getAuthHeaders();
      await restCommitWrites(
        [
          buildRestWrite({
            relPath: `users/${uid}/academic_items/${docId}`,
            fields: {
              canvasSubmitted: Boolean(item.canvasSubmitted),
              canvasGraded: Boolean(item.canvasGraded),
              canvasMissing: Boolean(item.canvasMissing),
              canvasLate: Boolean(item.canvasLate),
              score: validScore !== null ? validScore : DELETE_FIELD_SENTINEL,
              grade: validGrade !== null ? validGrade : DELETE_FIELD_SENTINEL,
              gradedAtMillis: validGradedAt !== null ? validGradedAt : DELETE_FIELD_SENTINEL,
              teacherCommentsJson: validComments,
              syncedAtMillis: syncedAt,
              updatedAt: SERVER_TIMESTAMP_SENTINEL
            },
            exists: true,
            updateOnlyFields: [
              'canvasSubmitted', 'canvasGraded', 'canvasMissing', 'canvasLate',
              'score', 'grade', 'gradedAtMillis', 'teacherCommentsJson', 'syncedAtMillis'
            ]
          })
        ],
        headers
      );
    }
  );
}

export async function updateAnnouncementReadCloud(uid, docId, nextRead) {
  if (!uid || !docId || String(docId).startsWith('local_')) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'announcements', docId);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          read: Boolean(nextRead),
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Announcement read update'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}/announcements/${docId}`,
          fields: {
            read: Boolean(nextRead),
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['read']
        })
      ]);
    }
  );
}

export async function markAllAnnouncementsReadCloud(uid, docIds = []) {
  if (!uid) return;
  const cleanIds = Array.from(
    new Set((docIds || []).filter((id) => id && !String(id).startsWith('local_')))
  );
  if (!cleanIds.length) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const batch = fsMod.writeBatch(dbInstance);
      for (const docId of cleanIds.slice(0, 100)) {
        const ref = fsMod.doc(dbInstance, 'users', uid, 'announcements', docId);
        batch.update(ref, {
          read: true,
          updatedAt: fsMod.serverTimestamp()
        });
      }
      await commitWriteWithTimeout(batch.commit(), 8000, 'Mark announcements read');
    },
    async () => {
      const writes = cleanIds.slice(0, 100).map((docId) =>
        buildRestWrite({
          relPath: `users/${uid}/announcements/${docId}`,
          fields: {
            read: true,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['read']
        })
      );
      await restCommitWrites(writes);
    }
  );
}

export async function saveClassSessionsCloud(uid, payload) {
  if (!uid) return;
  const cleanName = (payload.className || '').trim().slice(0, 160);
  if (!cleanName) throw new Error('Class name is required.');
  const days = Array.from(new Set(payload.daysOfWeek || []))
    .map((d) => Math.max(1, Math.min(7, Math.round(Number(d)))))
    .sort((a, b) => a - b);
  if (!days.length) throw new Error('Select at least one day of the week.');

  const baseFields = {
    className: cleanName,
    courseCode: (payload.courseCode || '').trim().slice(0, 80),
    location: (payload.location || '').trim().slice(0, 160),
    instructor: (payload.instructor || '').trim().slice(0, 120),
    startMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(payload.startMinuteOfDay) || 540))),
    endMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(payload.endMinuteOfDay) || 590))),
    colorIndex: Math.max(0, Math.min(7, Math.round(Number(payload.colorIndex) || 0))),
    reminderEnabled: Boolean(payload.reminderEnabled),
    reminderMinutesBefore: Math.max(0, Math.min(180, Math.round(Number(payload.reminderMinutesBefore) || 15)))
  };

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const batch = fsMod.writeBatch(dbInstance);
      if (payload.editingDocId && payload.editingLocalId) {
        const primaryDay = days[0];
        const editRef = fsMod.doc(dbInstance, 'users', uid, 'class_sessions', payload.editingDocId);
        batch.update(editRef, {
          ...baseFields,
          dayOfWeek: primaryDay,
          updatedAt: fsMod.serverTimestamp()
        });
        for (const extraDay of days.slice(1)) {
          const localId = generateLocalId();
          const docId = `s_${localId}`;
          const ref = fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId);
          batch.set(ref, {
            userId: uid,
            localId,
            ...baseFields,
            dayOfWeek: extraDay,
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp()
          });
        }
      } else {
        for (const day of days) {
          const localId = generateLocalId();
          const docId = `s_${localId}`;
          const ref = fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId);
          batch.set(ref, {
            userId: uid,
            localId,
            ...baseFields,
            dayOfWeek: day,
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp()
          });
        }
      }
      await commitWriteWithTimeout(batch.commit(), 8000, 'Class save');
    },
    async () => {
      const writes = [];
      if (payload.editingDocId && payload.editingLocalId) {
        writes.push(
          buildRestWrite({
            relPath: `users/${uid}/class_sessions/${payload.editingDocId}`,
            fields: {
              ...baseFields,
              dayOfWeek: days[0],
              updatedAt: SERVER_TIMESTAMP_SENTINEL
            },
            exists: true,
            updateOnlyFields: [...Object.keys(baseFields), 'dayOfWeek']
          })
        );
        for (const extraDay of days.slice(1)) {
          const localId = generateLocalId();
          writes.push(
            buildRestWrite({
              relPath: `users/${uid}/class_sessions/s_${localId}`,
              fields: {
                userId: uid,
                localId,
                ...baseFields,
                dayOfWeek: extraDay,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              }
            })
          );
        }
      } else {
        for (const day of days) {
          const localId = generateLocalId();
          writes.push(
            buildRestWrite({
              relPath: `users/${uid}/class_sessions/s_${localId}`,
              fields: {
                userId: uid,
                localId,
                ...baseFields,
                dayOfWeek: day,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              }
            })
          );
        }
      }
      await restCommitWrites(writes);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function deleteClassSessionCloud(uid, docId) {
  if (!uid || !docId) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      await commitWriteWithTimeout(
        fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId)),
        8000,
        'Class delete'
      );
    },
    async () => {
      await restDeleteDoc(`users/${uid}/class_sessions/${docId}`);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function saveExtractedClassesBatchCloud(uid, drafts) {
  if (!uid) return 0;
  const selected = (drafts || []).filter((d) => d.selected && d.className && d.daysOfWeek?.length);
  if (!selected.length) return 0;

  return runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      let savedCount = 0;
      let batch = fsMod.writeBatch(dbInstance);
      let opsInBatch = 0;

      for (const draft of selected) {
        const cleanName = String(draft.className || '').trim().slice(0, 160);
        if (!cleanName) continue;
        const baseFields = {
          className: cleanName,
          courseCode: String(draft.courseCode || '').trim().slice(0, 80),
          location: String(draft.location || '').trim().slice(0, 160),
          instructor: String(draft.instructor || '').trim().slice(0, 120),
          startMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(draft.startMinuteOfDay) || 540))),
          endMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(draft.endMinuteOfDay) || 590))),
          colorIndex: Math.max(0, Math.min(7, Math.round(Number(draft.colorIndex) || 0))),
          reminderEnabled: true,
          reminderMinutesBefore: 15
        };
        const days = Array.from(new Set(draft.daysOfWeek))
          .map((d) => Math.max(1, Math.min(7, Math.round(Number(d)))))
          .sort((a, b) => a - b);

        for (const day of days) {
          const localId = generateLocalId();
          const docId = `s_${localId}`;
          const ref = fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId);
          batch.set(ref, {
            userId: uid,
            localId,
            ...baseFields,
            dayOfWeek: day,
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp()
          });
          savedCount += 1;
          opsInBatch += 1;
          if (opsInBatch >= 400) {
            await commitWriteWithTimeout(batch.commit(), 8000, 'Schedule batch save');
            batch = fsMod.writeBatch(dbInstance);
            opsInBatch = 0;
          }
        }
      }

      if (opsInBatch > 0) {
        await commitWriteWithTimeout(batch.commit(), 8000, 'Schedule batch save');
      }
      return savedCount;
    },
    async () => {
      const writes = [];
      let savedCount = 0;
      for (const draft of selected) {
        const cleanName = String(draft.className || '').trim().slice(0, 160);
        if (!cleanName) continue;
        const baseFields = {
          className: cleanName,
          courseCode: String(draft.courseCode || '').trim().slice(0, 80),
          location: String(draft.location || '').trim().slice(0, 160),
          instructor: String(draft.instructor || '').trim().slice(0, 120),
          startMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(draft.startMinuteOfDay) || 540))),
          endMinuteOfDay: Math.max(0, Math.min(1439, Math.round(Number(draft.endMinuteOfDay) || 590))),
          colorIndex: Math.max(0, Math.min(7, Math.round(Number(draft.colorIndex) || 0))),
          reminderEnabled: true,
          reminderMinutesBefore: 15
        };
        const days = Array.from(new Set(draft.daysOfWeek))
          .map((d) => Math.max(1, Math.min(7, Math.round(Number(d)))))
          .sort((a, b) => a - b);
        for (const day of days) {
          const localId = generateLocalId();
          writes.push(
            buildRestWrite({
              relPath: `users/${uid}/class_sessions/s_${localId}`,
              fields: {
                userId: uid,
                localId,
                ...baseFields,
                dayOfWeek: day,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              }
            })
          );
          savedCount += 1;
        }
      }
      await restCommitWrites(writes);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
      return savedCount;
    }
  );
}

export async function savePersonalNoteCloud(uid, payload) {
  if (!uid) return;
  const cleanTitle = (payload.title || '').trim().slice(0, 300);
  if (!cleanTitle) throw new Error('Note title is required.');
  const cleanBody = (payload.body || '').trim().slice(0, 5000);
  const colorIndex = Math.max(0, Math.min(7, Math.round(Number(payload.colorIndex) || 0)));
  const nowMs = Date.now();

  const rawRemindAt = typeof payload.remindAtMillis === 'number' && Number.isFinite(payload.remindAtMillis) && payload.remindAtMillis >= 0
    ? Math.max(0, Math.round(payload.remindAtMillis))
    : null;
  const isDaily = isDailyRecurrence(payload.reminderRecurrence);
  const reminderRecurrence = isDaily ? 'DAILY' : null;
  let reminderMinuteOfDay = null;
  let reminderStartMillis = null;
  let reminderEndMillis = null;
  let remindAtMillis = rawRemindAt;

  if (isDaily) {
    const rawStart = typeof payload.reminderStartMillis === 'number' && Number.isFinite(payload.reminderStartMillis) && payload.reminderStartMillis >= 0
      ? Math.max(0, Math.round(payload.reminderStartMillis))
      : null;
    reminderMinuteOfDay = resolveMinuteOfDay(rawRemindAt, rawStart, payload.reminderMinuteOfDay);
    if (reminderMinuteOfDay != null) {
      reminderMinuteOfDay = Math.max(0, Math.min(1439, Math.round(reminderMinuteOfDay)));
    }
    const baseStart = rawStart ?? rawRemindAt ?? nowMs;
    reminderStartMillis = Math.max(
      0,
      Math.round(
        reminderMinuteOfDay != null
          ? combineDateAndMinute(baseStart, reminderMinuteOfDay)
          : baseStart
      )
    );
    if (typeof payload.reminderEndMillis === 'number' && Number.isFinite(payload.reminderEndMillis) && payload.reminderEndMillis >= 0) {
      const rawEnd = Math.max(0, Math.round(payload.reminderEndMillis));
      const normalizedEnd = reminderMinuteOfDay != null
        ? combineDateAndMinute(rawEnd, reminderMinuteOfDay)
        : rawEnd;
      reminderEndMillis = Math.max(reminderStartMillis, Math.round(normalizedEnd));
    }
    const nextTrigger = computeNextTriggerMillis(
      {
        remindAtMillis: rawRemindAt,
        recurrence: reminderRecurrence,
        startMillis: reminderStartMillis,
        endMillis: reminderEndMillis,
        minuteOfDay: reminderMinuteOfDay
      },
      nowMs
    );
    remindAtMillis = Math.max(0, Math.round(nextTrigger ?? reminderStartMillis));
  }

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      if (payload.editingDocId) {
        const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', payload.editingDocId);
        await commitWriteWithTimeout(
          fsMod.updateDoc(ref, {
            title: cleanTitle,
            body: cleanBody,
            remindAtMillis: remindAtMillis !== null ? remindAtMillis : fsMod.deleteField(),
            reminderRecurrence: reminderRecurrence !== null ? reminderRecurrence : fsMod.deleteField(),
            reminderStartMillis: reminderStartMillis !== null ? reminderStartMillis : fsMod.deleteField(),
            reminderEndMillis: reminderEndMillis !== null ? reminderEndMillis : fsMod.deleteField(),
            reminderMinuteOfDay: reminderMinuteOfDay !== null ? reminderMinuteOfDay : fsMod.deleteField(),
            completed: Boolean(payload.completed),
            pinned: Boolean(payload.pinned),
            colorIndex,
            updatedAtMillis: nowMs,
            updatedAt: fsMod.serverTimestamp()
          }),
          8000,
          'Note update'
        );
      } else {
        const localId = generateLocalId();
        const docId = `n_${localId}`;
        const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', docId);
        const data = {
          userId: uid,
          localId,
          title: cleanTitle,
          body: cleanBody,
          completed: false,
          pinned: Boolean(payload.pinned),
          colorIndex,
          createdAtMillis: nowMs,
          updatedAtMillis: nowMs,
          createdAt: fsMod.serverTimestamp(),
          updatedAt: fsMod.serverTimestamp()
        };
        if (remindAtMillis !== null) data.remindAtMillis = remindAtMillis;
        if (reminderRecurrence !== null) data.reminderRecurrence = reminderRecurrence;
        if (reminderStartMillis !== null) data.reminderStartMillis = reminderStartMillis;
        if (reminderEndMillis !== null) data.reminderEndMillis = reminderEndMillis;
        if (reminderMinuteOfDay !== null) data.reminderMinuteOfDay = reminderMinuteOfDay;
        await commitWriteWithTimeout(fsMod.setDoc(ref, data), 8000, 'Note create');
      }
    },
    async () => {
      if (payload.editingDocId) {
        const updateMask = [
          'title',
          'body',
          'remindAtMillis',
          'reminderRecurrence',
          'reminderStartMillis',
          'reminderEndMillis',
          'reminderMinuteOfDay',
          'completed',
          'pinned',
          'colorIndex',
          'updatedAtMillis'
        ];
        await restCommitWrites([
          buildRestWrite({
            relPath: `users/${uid}/personal_notes/${payload.editingDocId}`,
            fields: {
              title: cleanTitle,
              body: cleanBody,
              remindAtMillis: remindAtMillis !== null ? remindAtMillis : DELETE_FIELD_SENTINEL,
              reminderRecurrence: reminderRecurrence !== null ? reminderRecurrence : DELETE_FIELD_SENTINEL,
              reminderStartMillis: reminderStartMillis !== null ? reminderStartMillis : DELETE_FIELD_SENTINEL,
              reminderEndMillis: reminderEndMillis !== null ? reminderEndMillis : DELETE_FIELD_SENTINEL,
              reminderMinuteOfDay: reminderMinuteOfDay !== null ? reminderMinuteOfDay : DELETE_FIELD_SENTINEL,
              completed: Boolean(payload.completed),
              pinned: Boolean(payload.pinned),
              colorIndex,
              updatedAtMillis: nowMs,
              updatedAt: SERVER_TIMESTAMP_SENTINEL
            },
            exists: true,
            updateOnlyFields: updateMask
          })
        ]);
      } else {
        const localId = generateLocalId();
        const fields = {
          userId: uid,
          localId,
          title: cleanTitle,
          body: cleanBody,
          completed: false,
          pinned: Boolean(payload.pinned),
          colorIndex,
          createdAtMillis: nowMs,
          updatedAtMillis: nowMs,
          createdAt: SERVER_TIMESTAMP_SENTINEL,
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        };
        if (remindAtMillis !== null) fields.remindAtMillis = remindAtMillis;
        if (reminderRecurrence !== null) fields.reminderRecurrence = reminderRecurrence;
        if (reminderStartMillis !== null) fields.reminderStartMillis = reminderStartMillis;
        if (reminderEndMillis !== null) fields.reminderEndMillis = reminderEndMillis;
        if (reminderMinuteOfDay !== null) fields.reminderMinuteOfDay = reminderMinuteOfDay;
        await restCommitWrites([
          buildRestWrite({
            relPath: `users/${uid}/personal_notes/n_${localId}`,
            fields
          })
        ]);
      }
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function toggleNoteFieldCloud(uid, note, field, nextValue) {
  if (!uid || !note?.docId) return;
  const nowMs = Date.now();
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', note.docId);
      await commitWriteWithTimeout(
        fsMod.updateDoc(ref, {
          [field]: Boolean(nextValue),
          updatedAtMillis: nowMs,
          updatedAt: fsMod.serverTimestamp()
        }),
        8000,
        'Note toggle'
      );
    },
    async () => {
      await restCommitWrites([
        buildRestWrite({
          relPath: `users/${uid}/personal_notes/${note.docId}`,
          fields: {
            [field]: Boolean(nextValue),
            updatedAtMillis: nowMs,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: [field, 'updatedAtMillis']
        })
      ]);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function deletePersonalNoteCloud(uid, docId) {
  if (!uid || !docId) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      await commitWriteWithTimeout(
        fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'personal_notes', docId)),
        8000,
        'Note delete'
      );
    },
    async () => {
      await restDeleteDoc(`users/${uid}/personal_notes/${docId}`);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function saveGeminiChatCloud(uid, chat) {
  if (!uid || !chat) return;
  const cleanChatId = String(chat.chatId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!cleanChatId) return;

  const nowMs = Date.now();
  const title = (String(chat.title || '').trim() || 'New Chat').slice(0, 160);
  const preview = String(chat.preview || '').trim().slice(0, 300);
  const messagesJson = String(chat.messagesJson || '[]').slice(0, 195000);
  const messageCount = Math.max(0, Math.min(500, Math.round(Number(chat.messageCount) || 0)));
  const createdAtMillis = Math.max(0, Math.round(Number(chat.createdAtMillis) || nowMs));
  const updatedAtMillis = Math.max(0, Math.round(Number(chat.updatedAtMillis) || nowMs));

  const mutableFields = {
    title,
    preview,
    messagesJson,
    messageCount,
    updatedAtMillis
  };

  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      const ref = fsMod.doc(dbInstance, 'users', uid, 'gemini_chats', cleanChatId);
      const existingSnap = await withFirestoreTimeout(fsMod.getDoc(ref), 8000, 'Gemini chat lookup');
      if (existingSnap.exists()) {
        await commitWriteWithTimeout(
          fsMod.updateDoc(ref, {
            ...mutableFields,
            updatedAt: fsMod.serverTimestamp()
          }),
          8000,
          'Gemini chat update'
        );
      } else {
        await commitWriteWithTimeout(
          fsMod.setDoc(ref, {
            userId: uid,
            chatId: cleanChatId,
            ...mutableFields,
            createdAtMillis,
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp()
          }),
          8000,
          'Gemini chat create'
        );
      }
    },
    async () => {
      const headers = await getAuthHeaders();
      const relPath = `users/${uid}/gemini_chats/${cleanChatId}`;
      const existing = await restGetDoc(relPath, headers).catch(() => null);
      if (existing) {
        await restCommitWrites(
          [
            buildRestWrite({
              relPath,
              fields: {
                ...mutableFields,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: true,
              updateOnlyFields: Object.keys(mutableFields)
            })
          ],
          headers
        );
      } else {
        await restCommitWrites(
          [
            buildRestWrite({
              relPath,
              fields: {
                userId: uid,
                chatId: cleanChatId,
                ...mutableFields,
                createdAtMillis,
                createdAt: SERVER_TIMESTAMP_SENTINEL,
                updatedAt: SERVER_TIMESTAMP_SENTINEL
              },
              exists: false
            })
          ],
          headers
        );
      }
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function deleteGeminiChatCloud(uid, chatId) {
  if (!uid || !chatId) return;
  const cleanChatId = String(chatId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!cleanChatId) return;
  await runSdkOrRest(
    async () => {
      const { fsMod } = firebaseModules;
      await commitWriteWithTimeout(
        fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'gemini_chats', cleanChatId)),
        8000,
        'Gemini chat delete'
      );
    },
    async () => {
      await restDeleteDoc(`users/${uid}/gemini_chats/${cleanChatId}`);
      if (activeWorkspaceHandlers && activeWorkspaceUid === uid) {
        fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
      }
    }
  );
}

export async function saveCanvasIntegrationCloud(uid, conn) {
  if (!uid || !conn) return;
  const hasApiToken = Boolean(String(conn.accessToken || '').trim());
  const icsFeedUrl = String(conn.icsFeedUrl || '').trim();
  const schoolHost = String(conn.schoolHost || '').trim();
  if (!hasApiToken && !icsFeedUrl && !schoolHost) return;

  // Security guarantee: NEVER store raw Canvas access tokens or custom proxy URLs in Firestore.
  // Tokens remain strictly device-local (or session-only on shared computers).
  const mode = hasApiToken || !icsFeedUrl ? 'CANVAS_API' : 'ICS_FEED';
  const fields = {
    mode,
    schoolHost: schoolHost.slice(0, 200),
    accessToken: '',
    icsFeedUrl: !hasApiToken && icsFeedUrl ? icsFeedUrl.slice(0, 2000) : '',
    proxyUrl: '',
    studentName: String(conn.studentName || '').trim().slice(0, 160),
    lastSyncMillis: Math.max(0, Math.round(Number(conn.lastSyncMillis) || 0)),
    autoSyncEnabled: conn.autoSyncEnabled !== false
  };

  try {
    await runSdkOrRest(
      async () => {
        const { fsMod } = firebaseModules;
        const ref = fsMod.doc(dbInstance, 'users', uid, 'integrations', 'canvas');
        const existingSnap = await withFirestoreTimeout(fsMod.getDoc(ref), 8000, 'Canvas config lookup');
        if (existingSnap.exists()) {
          await commitWriteWithTimeout(
            fsMod.updateDoc(ref, { ...fields, updatedAt: fsMod.serverTimestamp() }),
            8000,
            'Canvas config update'
          );
        } else {
          await commitWriteWithTimeout(
            fsMod.setDoc(ref, {
              userId: uid,
              ...fields,
              createdAt: fsMod.serverTimestamp(),
              updatedAt: fsMod.serverTimestamp()
            }),
            8000,
            'Canvas config create'
          );
        }
      },
      async () => {
        const headers = await getAuthHeaders();
        const existing = await restGetDoc(`users/${uid}/integrations/canvas`, headers);
        if (existing) {
          await restCommitWrites(
            [
              buildRestWrite({
                relPath: `users/${uid}/integrations/canvas`,
                fields: { ...fields, updatedAt: SERVER_TIMESTAMP_SENTINEL },
                exists: true,
                updateOnlyFields: Object.keys(fields)
              })
            ],
            headers
          );
        } else {
          await restCommitWrites(
            [
              buildRestWrite({
                relPath: `users/${uid}/integrations/canvas`,
                fields: {
                  userId: uid,
                  ...fields,
                  createdAt: SERVER_TIMESTAMP_SENTINEL,
                  updatedAt: SERVER_TIMESTAMP_SENTINEL
                },
                exists: false
              })
            ],
            headers
          );
        }
      }
    );
  } catch (err) {
    console.warn('Could not save Canvas connection to cloud:', err?.code || err?.message || err);
  }
}

export async function deleteCanvasIntegrationCloud(uid) {
  if (!uid) return;
  try {
    await runSdkOrRest(
      async () => {
        const { fsMod } = firebaseModules;
        await commitWriteWithTimeout(
          fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'integrations', 'canvas')),
          8000,
          'Canvas config delete'
        );
      },
      async () => {
        await restDeleteDoc(`users/${uid}/integrations/canvas`);
      }
    );
  } catch (err) {
    console.warn('Could not delete Canvas connection from cloud:', err?.code || err?.message || err);
  }
}

async function sha256Hex32(rawText) {
  const bytes = new TextEncoder().encode(String(rawText || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/**
 * Syncs Canvas courses & assignments to Firestore via REST (zero WatchStream interference)
 * or SDK, preserving localCompleted across legacy IDs and device platforms.
 */
async function syncCanvasWorkspaceViaRest(uid, { schoolHost, courses = [], items = [], announcements = [], meta = {} }) {
  const headers = await getAuthHeaders();
  const [userSnap, existingCourseDocs, existingItemDocs, existingAnnouncementDocs] = await Promise.all([
    restGetDoc(`users/${uid}`, headers).catch(() => null),
    restListCollection(`users/${uid}/courses`, headers),
    restListCollection(`users/${uid}/academic_items`, headers),
    restListCollection(`users/${uid}/announcements`, headers).catch(() => [])
  ]);

  const existingCourseIds = new Set(existingCourseDocs.map((d) => d.docId));
  const existingItemsById = new Map(existingItemDocs.map((d) => [d.docId, d]));
  const existingAnnouncementsById = new Map(existingAnnouncementDocs.map((d) => [d.docId, d]));

  const preservedDoneKeys = new Set();
  for (const data of existingItemDocs) {
    if (data.localCompleted) {
      for (const k of canonicalAcademicKeys(data)) {
        preservedDoneKeys.add(k);
      }
    }
  }

  const targetCourseDocIds = new Set();
  const targetItemDocIds = new Set();
  const targetAnnouncementDocIds = new Set();
  const ALLOWED_TYPES = new Set(['ASSIGNMENT', 'QUIZ', 'DISCUSSION', 'EVENT', 'TODO']);
  const writes = [];

  if (schoolHost && userSnap) {
    writes.push(
      buildRestWrite({
        relPath: `users/${uid}`,
        fields: {
          canvasSchoolHost: String(schoolHost).trim().slice(0, 200),
          updatedAt: SERVER_TIMESTAMP_SENTINEL
        },
        exists: true,
        updateOnlyFields: ['canvasSchoolHost']
      })
    );
  }

  const boundedCourses = courses.slice(0, 60);
  for (const c of boundedCourses) {
    const rawCid = String(c.courseId || '').trim().slice(0, 128);
    const cleanName = String(c.name || '').trim().slice(0, 200);
    if (!rawCid || !cleanName) continue;
    const docId = `crs_${await sha256Hex32(rawCid)}`;
    targetCourseDocIds.add(docId);
    const validScore = typeof c.currentScore === 'number' && c.currentScore >= 0 && c.currentScore <= 200 && !Number.isNaN(c.currentScore)
      ? c.currentScore
      : null;
    const validGrade = typeof c.currentGrade === 'string' && c.currentGrade.trim()
      ? c.currentGrade.trim().slice(0, 24)
      : null;
    const colorIdx = Math.max(0, Math.min(7, Math.round(Number(c.colorIndex) || 0)));
    const code = String(c.courseCode || '').trim().slice(0, 120);

    if (existingCourseIds.has(docId)) {
      writes.push(
        buildRestWrite({
          relPath: `users/${uid}/courses/${docId}`,
          fields: {
            name: cleanName,
            courseCode: code,
            colorIndex: colorIdx,
            currentScore: validScore !== null ? validScore : DELETE_FIELD_SENTINEL,
            currentGrade: validGrade !== null ? validGrade : DELETE_FIELD_SENTINEL,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: ['name', 'courseCode', 'colorIndex', 'currentScore', 'currentGrade']
        })
      );
    } else {
      const payload = {
        userId: uid,
        courseId: rawCid,
        name: cleanName,
        courseCode: code,
        colorIndex: colorIdx,
        createdAt: SERVER_TIMESTAMP_SENTINEL,
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      };
      if (validScore !== null) payload.currentScore = validScore;
      if (validGrade !== null) payload.currentGrade = validGrade;
      writes.push(buildRestWrite({ relPath: `users/${uid}/courses/${docId}`, fields: payload }));
      existingCourseIds.add(docId);
    }
  }

  const boundedItems = items.slice(0, 200);
  for (const it of boundedItems) {
    const rawItemId = String(it.itemId || '').trim().slice(0, 256);
    const rawCid = String(it.courseId || 'canvas_general').trim().slice(0, 128);
    const cleanTitle = String(it.title || '').trim().slice(0, 400);
    if (!rawItemId || !cleanTitle) continue;
    const docId = `item_${await sha256Hex32(rawItemId)}`;
    targetItemDocIds.add(docId);
    const safeType = ALLOWED_TYPES.has(it.itemType) ? it.itemType : 'ASSIGNMENT';
    const dueAt = typeof it.dueAtMillis === 'number' && it.dueAtMillis >= 0 ? Math.round(it.dueAtMillis) : null;
    const pts = typeof it.pointsPossible === 'number' && it.pointsPossible >= 0 && !Number.isNaN(it.pointsPossible)
      ? it.pointsPossible
      : null;
    const htmlUrl = typeof it.htmlUrl === 'string' && it.htmlUrl.trim() ? it.htmlUrl.trim().slice(0, 1000) : null;
    const desc = String(it.descriptionPlain || '').slice(0, 8000);
    const colorIdx = Math.max(0, Math.min(7, Math.round(Number(it.courseColorIndex) || 0)));
    const syncedAt = Math.max(0, Math.round(Number(it.syncedAtMillis) || Date.now()));
    const prev = existingItemsById.get(docId);
    const isLocalDone = Boolean(
      prev?.localCompleted ||
      it.localCompleted ||
      canonicalAcademicKeys(it).some((k) => preservedDoneKeys.has(k))
    );

    const incomingScore = typeof it.score === 'number' && Number.isFinite(it.score) && it.score >= 0 && it.score <= 100000
      ? it.score
      : null;
    const prevScore = typeof prev?.score === 'number' && Number.isFinite(prev.score) && prev.score >= 0 && prev.score <= 100000
      ? prev.score
      : null;
    const mergedScore = incomingScore !== null
      ? incomingScore
      : (meta.submissionsSynced ? null : prevScore);

    const incomingGrade = typeof it.grade === 'string' && it.grade.trim()
      ? it.grade.trim().slice(0, 40)
      : null;
    const prevGrade = typeof prev?.grade === 'string' && prev.grade.trim()
      ? prev.grade.trim().slice(0, 40)
      : null;
    const mergedGrade = incomingGrade !== null
      ? incomingGrade
      : (meta.submissionsSynced ? null : prevGrade);

    const incomingGradedAt = typeof it.gradedAtMillis === 'number' && Number.isFinite(it.gradedAtMillis) && it.gradedAtMillis >= 0
      ? Math.round(it.gradedAtMillis)
      : null;
    const prevGradedAt = typeof prev?.gradedAtMillis === 'number' && Number.isFinite(prev.gradedAtMillis) && prev.gradedAtMillis >= 0
      ? Math.round(prev.gradedAtMillis)
      : null;
    const mergedGradedAt = incomingGradedAt !== null
      ? incomingGradedAt
      : (meta.submissionsSynced ? null : prevGradedAt);

    const incomingComments = typeof it.teacherCommentsJson === 'string'
      ? it.teacherCommentsJson.slice(0, 12000)
      : '';
    const prevComments = typeof prev?.teacherCommentsJson === 'string'
      ? prev.teacherCommentsJson.slice(0, 12000)
      : '';
    // Preserve Android-synced comments if this Web sync hit an older Cloudflare Worker without /students/submissions
    const mergedComments = incomingComments
      ? incomingComments
      : (meta.proxySupportsSubmissionComments === true ? '' : prevComments);

    if (prev) {
      writes.push(
        buildRestWrite({
          relPath: `users/${uid}/academic_items/${docId}`,
          fields: {
            courseId: rawCid,
            courseName: String(it.courseName || 'Canvas').trim().slice(0, 200),
            courseColorIndex: colorIdx,
            title: cleanTitle,
            itemType: safeType,
            dueAtMillis: dueAt !== null ? dueAt : DELETE_FIELD_SENTINEL,
            allDay: Boolean(it.allDay),
            pointsPossible: pts !== null ? pts : DELETE_FIELD_SENTINEL,
            descriptionPlain: desc,
            htmlUrl: htmlUrl !== null ? htmlUrl : DELETE_FIELD_SENTINEL,
            canvasSubmitted: Boolean(it.canvasSubmitted),
            canvasGraded: Boolean(it.canvasGraded),
            canvasMissing: Boolean(it.canvasMissing),
            canvasLate: Boolean(it.canvasLate),
            score: mergedScore !== null ? mergedScore : DELETE_FIELD_SENTINEL,
            grade: mergedGrade !== null ? mergedGrade : DELETE_FIELD_SENTINEL,
            gradedAtMillis: mergedGradedAt !== null ? mergedGradedAt : DELETE_FIELD_SENTINEL,
            teacherCommentsJson: mergedComments,
            localCompleted: isLocalDone,
            syncedAtMillis: syncedAt,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: [
            'courseId', 'courseName', 'courseColorIndex', 'title', 'itemType',
            'dueAtMillis', 'allDay', 'pointsPossible', 'descriptionPlain', 'htmlUrl',
            'canvasSubmitted', 'canvasGraded', 'canvasMissing', 'canvasLate',
            'score', 'grade', 'gradedAtMillis', 'teacherCommentsJson',
            'localCompleted', 'syncedAtMillis'
          ]
        })
      );
    } else {
      const payload = {
        userId: uid,
        itemId: rawItemId,
        courseId: rawCid,
        courseName: String(it.courseName || 'Canvas').trim().slice(0, 200),
        courseColorIndex: colorIdx,
        title: cleanTitle,
        itemType: safeType,
        allDay: Boolean(it.allDay),
        descriptionPlain: desc,
        canvasSubmitted: Boolean(it.canvasSubmitted),
        canvasGraded: Boolean(it.canvasGraded),
        canvasMissing: Boolean(it.canvasMissing),
        canvasLate: Boolean(it.canvasLate),
        teacherCommentsJson: mergedComments,
        localCompleted: isLocalDone,
        syncedAtMillis: syncedAt,
        createdAt: SERVER_TIMESTAMP_SENTINEL,
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      };
      if (dueAt !== null) payload.dueAtMillis = dueAt;
      if (pts !== null) payload.pointsPossible = pts;
      if (htmlUrl !== null) payload.htmlUrl = htmlUrl;
      if (mergedScore !== null) payload.score = mergedScore;
      if (mergedGrade !== null) payload.grade = mergedGrade;
      if (mergedGradedAt !== null) payload.gradedAtMillis = mergedGradedAt;
      writes.push(buildRestWrite({ relPath: `users/${uid}/academic_items/${docId}`, fields: payload }));
      existingItemsById.set(docId, payload);
    }
  }

  const boundedAnnouncements = (Array.isArray(announcements) ? announcements : []).slice(0, 60);
  for (const ann of boundedAnnouncements) {
    const rawAnnId = String(ann.announcementId || '').trim().slice(0, 256);
    const rawCid = String(ann.courseId || 'canvas_general').trim().slice(0, 128);
    const cleanTitle = String(ann.title || '').trim().slice(0, 400);
    if (!rawAnnId || !cleanTitle) continue;
    const docId = `ann_${await sha256Hex32(rawAnnId)}`;
    targetAnnouncementDocIds.add(docId);
    const prev = existingAnnouncementsById.get(docId);
    const cleanCourseName = String(ann.courseName || prev?.courseName || 'Canvas').trim().slice(0, 200);
    const colorIdx = Math.max(0, Math.min(7, Math.round(Number(ann.courseColorIndex ?? prev?.courseColorIndex ?? 0))));
    const cleanMessage = String(ann.messagePlain || prev?.messagePlain || '').slice(0, 8000);
    const cleanAuthor = String(ann.authorName || prev?.authorName || '').trim().slice(0, 160);
    const postedAt = Math.max(0, Math.round(Number(ann.postedAtMillis ?? prev?.postedAtMillis ?? Date.now())));
    const htmlUrlRaw = typeof ann.htmlUrl === 'string' && ann.htmlUrl.trim()
      ? ann.htmlUrl.trim().slice(0, 1000)
      : (typeof prev?.htmlUrl === 'string' && prev.htmlUrl.trim() ? prev.htmlUrl.trim().slice(0, 1000) : null);
    const syncedAt = Math.max(0, Math.round(Number(ann.syncedAtMillis) || Date.now()));
    const mergedRead = Boolean(prev?.read || ann.read);

    if (prev) {
      writes.push(
        buildRestWrite({
          relPath: `users/${uid}/announcements/${docId}`,
          fields: {
            courseId: rawCid,
            courseName: cleanCourseName,
            courseColorIndex: colorIdx,
            title: cleanTitle,
            messagePlain: cleanMessage,
            authorName: cleanAuthor,
            postedAtMillis: postedAt,
            htmlUrl: htmlUrlRaw !== null ? htmlUrlRaw : DELETE_FIELD_SENTINEL,
            read: mergedRead,
            syncedAtMillis: syncedAt,
            updatedAt: SERVER_TIMESTAMP_SENTINEL
          },
          exists: true,
          updateOnlyFields: [
            'courseId', 'courseName', 'courseColorIndex', 'title',
            'messagePlain', 'authorName', 'postedAtMillis', 'htmlUrl', 'read', 'syncedAtMillis'
          ]
        })
      );
    } else {
      const payload = {
        userId: uid,
        announcementId: rawAnnId,
        courseId: rawCid,
        courseName: cleanCourseName,
        courseColorIndex: colorIdx,
        title: cleanTitle,
        messagePlain: cleanMessage,
        authorName: cleanAuthor,
        postedAtMillis: postedAt,
        read: mergedRead,
        syncedAtMillis: syncedAt,
        createdAt: SERVER_TIMESTAMP_SENTINEL,
        updatedAt: SERVER_TIMESTAMP_SENTINEL
      };
      if (htmlUrlRaw !== null) payload.htmlUrl = htmlUrlRaw;
      writes.push(buildRestWrite({ relPath: `users/${uid}/announcements/${docId}`, fields: payload }));
      existingAnnouncementsById.set(docId, payload);
    }
  }

  const canPruneCourses = meta.forcePruneCourses === true || (meta.canPruneCourses !== false && boundedCourses.length > 0);
  const canPruneItems = meta.forcePruneItems === true || (meta.canPruneItems !== false && boundedItems.length > 0);
  const canPruneAnnouncements =
    meta.forcePruneAnnouncements === true ||
    (meta.canPruneAnnouncements === true && boundedAnnouncements.length > 0);
  if (canPruneCourses) {
    for (const d of existingCourseDocs) {
      if (!targetCourseDocIds.has(d.docId)) {
        writes.push({ delete: restDocumentName(`users/${uid}/courses/${d.docId}`) });
      }
    }
  }
  if (canPruneItems) {
    for (const d of existingItemDocs) {
      if (!targetItemDocIds.has(d.docId)) {
        writes.push({ delete: restDocumentName(`users/${uid}/academic_items/${d.docId}`) });
      }
    }
  }
  if (canPruneAnnouncements) {
    for (const d of existingAnnouncementDocs) {
      if (!targetAnnouncementDocIds.has(d.docId)) {
        writes.push({ delete: restDocumentName(`users/${uid}/announcements/${d.docId}`) });
      }
    }
  }

  await restCommitWrites(writes, headers);
  if (sdkStreamBroken && activeWorkspaceHandlers && activeWorkspaceUid === uid) {
    fetchWorkspaceViaRest(uid, activeWorkspaceHandlers).catch(() => {});
  }
  return {
    coursesCount: boundedCourses.length,
    itemsCount: boundedItems.length,
    announcementsCount: boundedAnnouncements.length,
    cloudDeferred: false
  };
}

/**
 * Writes Canvas courses & assignments to Firestore using the exact same SHA-256 doc IDs
 * and schema rules as Android (CloudModels.kt + firestore.rules), preserving localCompleted.
 */
export async function syncCanvasWorkspaceToCloud(uid, payload) {
  if (!uid) {
    return {
      coursesCount: payload?.courses?.length || 0,
      itemsCount: payload?.items?.length || 0,
      cloudDeferred: true
    };
  }
  // Always use Firestore REST batch commit for large Canvas workspace syncs so
  // concurrent cold getDocsFromServer + WatchStream never triggers SDK issue #10008/#10310 (ca9/b815).
  try {
    return await syncCanvasWorkspaceViaRest(uid, payload || {});
  } catch (err) {
    if (isOfflineFirestoreError(err) || /network|fetch|abort/i.test(String(err?.message || ''))) {
      const detailedError = await diagnoseFirestoreRestError(err, uid).catch(() => friendlyCloudError(err));
      return {
        coursesCount: Math.min(payload?.courses?.length || 0, 60),
        itemsCount: Math.min(payload?.items?.length || 0, 200),
        cloudDeferred: true,
        cloudError: detailedError
      };
    }
    throw err;
  }
}

/**
 * Self-serve account & workspace data deletion (strictly respects firestore.rules).
 * Paginates and deletes all owner-owned workspace documents under users/{uid},
 * removes user_presence/{uid}, ai_payment_requests/{uid}, and legacy users/{uid}/ai_access/subscription
 * (deleted after users/{uid} so the post-profile-delete security rule passes),
 * and attempts to remove the Firebase Auth user so the same email can register fresh.
 */
export async function deleteAllUserWorkspaceDataCloud(uid) {
  if (!uid) throw new Error('No signed-in user to delete.');
  const headers = await getAuthHeaders();
  const subcollections = [
    'courses',
    'class_sessions',
    'personal_notes',
    'academic_items',
    'announcements',
    'gemini_chats'
  ];

  let deletedDocs = 0;

  // Paginate each subcollection until empty (handles >500 docs safely)
  for (const col of subcollections) {
    for (let page = 0; page < 15; page += 1) {
      let docs = [];
      try {
        docs = await restListCollection(`users/${uid}/${col}`, headers);
      } catch (err) {
        console.warn(`Skipping ${col} listing during self-serve delete:`, err?.message || err);
        break;
      }
      const batchWrites = docs
        .filter((d) => d?.docId)
        .map((d) => ({ delete: restDocumentName(`users/${uid}/${col}/${d.docId}`) }));
      if (!batchWrites.length) break;
      await restCommitWrites(batchWrites, headers);
      deletedDocs += batchWrites.length;
      if (docs.length < 500) break;
    }
  }

  // Phase 1: delete Canvas integration metadata, root profile doc, presence doc, and legacy AI payment request
  const rootDeletes = [
    { delete: restDocumentName(`users/${uid}/integrations/canvas`) },
    { delete: restDocumentName(`users/${uid}`) },
    { delete: restDocumentName(`user_presence/${uid}`) },
    { delete: restDocumentName(`ai_payment_requests/${uid}`) }
  ];
  await restCommitWrites(rootDeletes, headers);
  deletedDocs += rootDeletes.length;

  // Phase 2: now that users/{uid} no longer exists, delete legacy users/{uid}/ai_access/subscription
  try {
    await restCommitWrites(
      [{ delete: restDocumentName(`users/${uid}/ai_access/subscription`) }],
      headers
    );
    deletedDocs += 1;
  } catch (err) {
    console.warn('Skipping legacy ai_access/subscription delete:', err?.message || err);
  }

  let authDeleted = false;
  let requiresRecentLogin = false;
  if (authInstance?.currentUser && firebaseModules?.authMod?.deleteUser) {
    try {
      await withAuthTimeout(
        firebaseModules.authMod.deleteUser(authInstance.currentUser),
        12_000,
        'Account deletion'
      );
      authDeleted = true;
    } catch (err) {
      if (err?.code === 'auth/requires-recent-login') {
        requiresRecentLogin = true;
      } else {
        console.warn('Auth deleteUser warning after workspace wipe:', err?.code || err?.message || err);
      }
    }
  }

  return {
    deletedDocs,
    authDeleted,
    requiresRecentLogin
  };
}

