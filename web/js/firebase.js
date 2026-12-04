import { canonicalAcademicKeys } from './formatters.js?v=22';

const FIREBASE_SDK_VERSION = '13.4.0';
const DEFAULT_CANVAS_PROXY_URL = 'https://duetoday-canvas-proxy.jeffreythepie.workers.dev';

let firebaseModules = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let aiInstance = null;
let appCheckInstance = null;
let loadedCanvasProxyUrl = DEFAULT_CANVAS_PROXY_URL;
let loadedProjectId = '';
let loadedDatabaseId = '(default)';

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

function isInternalAssertionError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('internal assertion failed') || msg.includes('unexpected state');
}

export function friendlyCloudError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '');
  if (isInternalAssertionError(err)) {
    return 'Cloud cache reset needed — tap Update Web App or refresh this page to finish syncing.';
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

async function probeFirestoreRestWeb(projectId, targetDbId, uid, idToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(targetDbId)}/documents/users/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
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

export async function diagnoseFirestoreRestError(err, uidOverride = '') {
  if (!isOfflineFirestoreError(err)) {
    return friendlyCloudError(err);
  }
  const projectId = loadedProjectId;
  const dbId = loadedDatabaseId || '(default)';
  const user = authInstance?.currentUser;
  const uid = uidOverride || user?.uid || '';
  if (!projectId || !uid || !user) {
    return friendlyCloudError(err);
  }
  let idToken = '';
  try {
    idToken = await withFirestoreTimeout(user.getIdToken(false), 4000, 'Auth token');
  } catch {
    return `Sign-in token unavailable for ${projectId} — try signing out and back in.`;
  }
  try {
    const probe = await probeFirestoreRestWeb(projectId, dbId, uid, idToken);
    const msgLower = probe.errMsg.toLowerCase();
    const shortMsg = probe.errMsg.slice(0, 120) || `HTTP ${probe.status}`;
    if (probe.status === 404 && msgLower.includes('database') && msgLower.includes('does not exist')) {
      if (dbId !== '(default)') {
        const defProbe = await probeFirestoreRestWeb(projectId, '(default)', uid, idToken).catch(() => null);
        const defaultExists = defProbe && (defProbe.status === 200 || (defProbe.status === 404 && !defProbe.errMsg.toLowerCase().includes('database')));
        if (defaultExists) {
          return `Firestore DB '${dbId}' not found in '${projectId}' ('(default)' exists). Check FIRESTORE_DATABASE_ID.`;
        }
      }
      return `Firestore DB '${dbId}' does not exist in '${projectId}'. Create Firestore Database in Firebase Console.`;
    }
    if (probe.status === 403 && (msgLower.includes('api has not been used') || msgLower.includes('disabled'))) {
      return `Cloud Firestore API is disabled in '${projectId}'. Enable Firestore in Firebase Console.`;
    }
    if ((probe.status === 401 || probe.status === 403) && (msgLower.includes('app check') || msgLower.includes('attestation'))) {
      return `Firebase App Check rejected Web on '${projectId}' (${dbId}).`;
    }
    if (probe.status === 403) {
      return `Firestore rules denied access on '${projectId}' (${dbId}): ${shortMsg}`;
    }
    if (probe.status === 401) {
      return `Firebase auth rejected on '${projectId}' (${dbId}): ${shortMsg}`;
    }
    if (probe.status === 429 || probe.errStatus === 'RESOURCE_EXHAUSTED') {
      return `Firestore daily quota exceeded on '${projectId}'.`;
    }
    if (probe.status === 200 || probe.status === 404) {
      return `Firestore HTTPS works (${projectId} / ${dbId}), but live stream failed (${err?.code || 'offline'}). Try refreshing or disabling ad-blocker/VPN.`;
    }
    return `Firestore HTTP ${probe.status} on '${projectId}' (${dbId}): ${shortMsg}`;
  } catch (netErr) {
    return `Cannot reach firestore.googleapis.com (${netErr?.name || 'NetworkError'}). Check Wi-Fi, VPN, or Private DNS.`;
  }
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

async function loadFirebaseSdk() {
  if (firebaseModules) return firebaseModules;
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appMod, authMod, fsMod, aiMod, appCheckMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-ai.js`).catch(() => null),
    import(`${base}/firebase-app-check.js`).catch(() => null)
  ]);
  firebaseModules = { appMod, authMod, fsMod, aiMod, appCheckMod };
  return firebaseModules;
}

export async function initFirebase() {
  let config = null;
  try {
    const res = await fetch('./firebase-config.json', { cache: 'no-store' });
    if (res.ok) {
      config = await res.json();
    }
  } catch {
    config = null;
  }

  if (!config || !config.apiKey || !config.projectId) {
    return { ready: false, reason: 'config_missing' };
  }

  let sdk;
  try {
    sdk = await loadFirebaseSdk();
  } catch (err) {
    console.warn('Firebase SDK load failed:', err?.message || err);
    return { ready: false, reason: 'sdk_load_failed' };
  }

  const { appMod, authMod, fsMod, appCheckMod } = sdk;
  const firebaseConfig = {
    apiKey: config.apiKey,
    authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
    projectId: config.projectId,
    storageBucket: config.storageBucket || `${config.projectId}.firebasestorage.app`,
    messagingSenderId: config.messagingSenderId || '',
    appId: config.webAppId || config.appId || ''
  };

  appInstance = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig);
  const recaptchaSiteKey = String(config.recaptchaSiteKey || '').trim();
  if (recaptchaSiteKey && appCheckMod && !appCheckInstance) {
    try {
      appCheckInstance = appCheckMod.initializeAppCheck(appInstance, {
        provider: new appCheckMod.ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    } catch (err) {
      console.warn('Web App Check initialization warning:', err?.message || err);
    }
  }
  authInstance = authMod.getAuth(appInstance);
  loadedProjectId = String(config.projectId || '').trim();
  const databaseId = config.databaseId || undefined;
  loadedDatabaseId = databaseId || '(default)';

  // Purge any leftover Firestore IndexedDB persistence from earlier builds/projects
  // so stale Watch target IDs never trigger "INTERNAL ASSERTION FAILED (ID: ca9 / b815)".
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

  try {
    if (typeof fsMod.initializeFirestore === 'function') {
      const settings = {
        experimentalAutoDetectLongPolling: true
      };
      if (typeof fsMod.memoryLocalCache === 'function') {
        settings.localCache = fsMod.memoryLocalCache();
      }
      dbInstance = fsMod.initializeFirestore(appInstance, settings, databaseId);
    } else {
      dbInstance = databaseId
        ? fsMod.getFirestore(appInstance, databaseId)
        : fsMod.getFirestore(appInstance);
    }
  } catch (initErr) {
    console.warn('Memory Firestore init fallback:', initErr?.message || initErr);
    dbInstance = databaseId
      ? fsMod.getFirestore(appInstance, databaseId)
      : fsMod.getFirestore(appInstance);
  }
  aiInstance = null;
  loadedCanvasProxyUrl = String(config.canvasProxyUrl || DEFAULT_CANVAS_PROXY_URL).trim().replace(/\/+$/, '');

  // Resolve any pending Google Sign-In redirect without blocking initial render indefinitely
  try {
    await Promise.race([
      authMod.getRedirectResult(authInstance),
      new Promise((resolve) => setTimeout(resolve, 3000))
    ]);
  } catch (err) {
    console.warn('Redirect sign-in check:', err?.code || err?.message);
  }

  return { ready: true, config };
}

export function getCanvasProxyUrl() {
  return loadedCanvasProxyUrl;
}

export function isAiAvailable() {
  return Boolean(appInstance && firebaseModules?.aiMod);
}

export function createGenerativeModel({ model, generationConfig, systemInstruction }) {
  if (!appInstance || !firebaseModules?.aiMod) {
    throw new Error('Firebase AI Logic is not available in this session yet.');
  }
  const { aiMod } = firebaseModules;
  if (!aiInstance) {
    aiInstance = aiMod.getAI(appInstance, { backend: new aiMod.GoogleAIBackend() });
  }
  const params = { model };
  if (generationConfig) params.generationConfig = generationConfig;
  if (systemInstruction) params.systemInstruction = systemInstruction;
  return aiMod.getGenerativeModel(aiInstance, params);
}

export function onAuthChanged(callback) {
  if (!authInstance || !firebaseModules) return () => {};
  return firebaseModules.authMod.onAuthStateChanged(authInstance, callback);
}

export async function signInWithGoogleAccount() {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase cloud sync is not configured for this preview.');
  }
  const { authMod } = firebaseModules;
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await authMod.signInWithPopup(authInstance, provider);
  } catch (err) {
    const code = err?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await authMod.signInWithRedirect(authInstance, provider);
      return;
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Add "${host}" to Authorized Domains in Firebase Console (${loadedProjectId || 'your project'}) → Authentication → Settings → Authorized domains.`
      );
    }
    throw err;
  }
}

export async function signOutAccount() {
  if (!authInstance || !firebaseModules) return;
  await firebaseModules.authMod.signOut(authInstance);
}

export async function reconnectCloudSync() {
  if (!dbInstance || !firebaseModules?.fsMod?.enableNetwork) return false;
  try {
    await withFirestoreTimeout(firebaseModules.fsMod.enableNetwork(dbInstance), 4000, 'Reconnect cloud');
    return true;
  } catch (err) {
    console.warn('Cloud reconnect attempt warning:', err?.message || err);
    return false;
  }
}

export function subscribeUserWorkspace(uid, handlers) {
  if (!dbInstance || !firebaseModules || !uid) return () => {};
  const { fsMod } = firebaseModules;
  const userRef = fsMod.doc(dbInstance, 'users', uid);

  const unsubs = [];
  const handleError = (err) => {
    handlers.onError?.(friendlyCloudError(err));
    if (isOfflineFirestoreError(err)) {
      diagnoseFirestoreRestError(err, uid)
        .then((detailed) => {
          if (detailed) handlers.onError?.(detailed);
        })
        .catch(() => {});
    }
  };

  unsubs.push(
    fsMod.onSnapshot(
      userRef,
      (snap) => {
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
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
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
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay));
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
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => {
            if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            const aRem = a.remindAtMillis ?? Number.MAX_SAFE_INTEGER;
            const bRem = b.remindAtMillis ?? Number.MAX_SAFE_INTEGER;
            if (aRem !== bRem) return aRem - bRem;
            return (b.updatedAtMillis || 0) - (a.updatedAtMillis || 0);
          });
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
        if (!snap.metadata?.fromCache) handlers.onHealthy?.();
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => {
            const aDue = a.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
            const bDue = b.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
            if (aDue !== bDue) return aDue - bDue;
            return (a.title || '').localeCompare(b.title || '');
          });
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
        handlers.onCanvasIntegration?.(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
          fromCache: Boolean(snap.metadata?.fromCache)
        });
      },
      (err) => {
        console.warn('Canvas integration listener warning:', err?.code || err?.message || err);
        handlers.onCanvasIntegrationError?.(err);
      }
    )
  );

  return () => {
    unsubs.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    });
  };
}

function generateLocalId() {
  return Math.floor(100_000 + Math.random() * 1_899_999_999);
}

export async function ensureUserProfile(user) {
  if (!dbInstance || !firebaseModules || !user?.uid) return;
  const { fsMod } = firebaseModules;
  const ref = fsMod.doc(dbInstance, 'users', user.uid);
  try {
    if (typeof fsMod.getDocFromCache === 'function') {
      const cached = await fsMod.getDocFromCache(ref).catch(() => null);
      if (cached?.exists()) return;
    }
    const snap = await withFirestoreTimeout(fsMod.getDoc(ref), 9000, 'Profile fetch');
    if (!snap.exists()) {
      await commitWriteWithTimeout(
        fsMod.setDoc(ref, {
          userId: user.uid,
          displayName: (user.displayName || '').trim().slice(0, 120),
          email: (user.email || '').trim().slice(0, 200),
          showCompletedInToday: true,
          classRemindersEnabled: false,
          morningSummaryEnabled: true,
          morningSummaryHour: 7,
          morningSummaryMinute: 30,
          assignmentRemindersEnabled: true,
          assignmentReminderLeadHours: 2,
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
}

export async function updateShowCompletedPref(uid, showCompleted) {
  if (!dbInstance || !firebaseModules || !uid) return;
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
}

export async function toggleAcademicItemCompleted(uid, docId, nextCompleted) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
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
}

export async function updateAcademicItemStatus(uid, docIdsOrId, { localCompleted, canvasSubmitted, canvasGraded }) {
  if (!dbInstance || !firebaseModules || !uid || !docIdsOrId) return;
  const { fsMod } = firebaseModules;
  const ids = Array.from(new Set((Array.isArray(docIdsOrId) ? docIdsOrId : [docIdsOrId]).filter(Boolean)));
  if (!ids.length) return;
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
}

export async function saveClassSessionsCloud(uid, payload) {
  if (!dbInstance || !firebaseModules || !uid) return;
  const { fsMod } = firebaseModules;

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
}

export async function deleteClassSessionCloud(uid, docId) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
  const { fsMod } = firebaseModules;
  await commitWriteWithTimeout(
    fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId)),
    8000,
    'Class delete'
  );
}

export async function saveExtractedClassesBatchCloud(uid, drafts) {
  if (!dbInstance || !firebaseModules || !uid) return 0;
  const { fsMod } = firebaseModules;
  const selected = (drafts || []).filter((d) => d.selected && d.className && d.daysOfWeek?.length);
  if (!selected.length) return 0;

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
}

export async function savePersonalNoteCloud(uid, payload) {
  if (!dbInstance || !firebaseModules || !uid) return;
  const { fsMod } = firebaseModules;

  const cleanTitle = (payload.title || '').trim().slice(0, 300);
  if (!cleanTitle) throw new Error('Note title is required.');
  const cleanBody = (payload.body || '').trim().slice(0, 5000);
  const colorIndex = Math.max(0, Math.min(7, Math.round(Number(payload.colorIndex) || 0)));
  const remindAtMillis = typeof payload.remindAtMillis === 'number' && payload.remindAtMillis >= 0
    ? Math.round(payload.remindAtMillis)
    : null;
  const nowMs = Date.now();

  if (payload.editingDocId) {
    const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', payload.editingDocId);
    await commitWriteWithTimeout(
      fsMod.updateDoc(ref, {
        title: cleanTitle,
        body: cleanBody,
        remindAtMillis: remindAtMillis !== null ? remindAtMillis : fsMod.deleteField(),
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
    if (remindAtMillis !== null) {
      data.remindAtMillis = remindAtMillis;
    }
    await commitWriteWithTimeout(fsMod.setDoc(ref, data), 8000, 'Note create');
  }
}

export async function toggleNoteFieldCloud(uid, note, field, nextValue) {
  if (!dbInstance || !firebaseModules || !uid || !note?.docId) return;
  const { fsMod } = firebaseModules;
  const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', note.docId);
  await commitWriteWithTimeout(
    fsMod.updateDoc(ref, {
      [field]: Boolean(nextValue),
      updatedAtMillis: Date.now(),
      updatedAt: fsMod.serverTimestamp()
    }),
    8000,
    'Note toggle'
  );
}

export async function deletePersonalNoteCloud(uid, docId) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
  const { fsMod } = firebaseModules;
  await commitWriteWithTimeout(
    fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'personal_notes', docId)),
    8000,
    'Note delete'
  );
}

export async function saveCanvasIntegrationCloud(uid, conn) {
  if (!dbInstance || !firebaseModules || !uid || !conn) return;
  const { fsMod } = firebaseModules;
  const accessToken = String(conn.accessToken || '').trim();
  const icsFeedUrl = String(conn.icsFeedUrl || '').trim();
  if (!accessToken && !icsFeedUrl) return;

  const mode = accessToken ? 'CANVAS_API' : 'ICS_FEED';
  const ref = fsMod.doc(dbInstance, 'users', uid, 'integrations', 'canvas');
  const fields = {
    mode,
    schoolHost: String(conn.schoolHost || '').trim().slice(0, 200),
    accessToken: accessToken ? accessToken.slice(0, 2000) : '',
    icsFeedUrl: !accessToken && icsFeedUrl ? icsFeedUrl.slice(0, 2000) : '',
    proxyUrl: String(conn.proxyUrl || '').trim().slice(0, 500),
    studentName: String(conn.studentName || '').trim().slice(0, 160),
    lastSyncMillis: Math.max(0, Math.round(Number(conn.lastSyncMillis) || 0)),
    autoSyncEnabled: conn.autoSyncEnabled !== false,
    updatedAt: fsMod.serverTimestamp()
  };

  try {
    let exists = false;
    if (typeof fsMod.getDocFromCache === 'function') {
      const cached = await fsMod.getDocFromCache(ref).catch(() => null);
      if (cached?.exists()) exists = true;
    }
    if (!exists) {
      const existingSnap = await withFirestoreTimeout(fsMod.getDoc(ref), 8000, 'Canvas config lookup');
      exists = existingSnap.exists();
    }
    if (exists) {
      await commitWriteWithTimeout(fsMod.updateDoc(ref, fields), 8000, 'Canvas config update');
    } else {
      await commitWriteWithTimeout(
        fsMod.setDoc(ref, {
          userId: uid,
          ...fields,
          createdAt: fsMod.serverTimestamp()
        }),
        8000,
        'Canvas config create'
      );
    }
  } catch (err) {
    console.warn('Could not save Canvas connection to cloud:', err?.code || err?.message || err);
  }
}

export async function deleteCanvasIntegrationCloud(uid) {
  if (!dbInstance || !firebaseModules || !uid) return;
  const { fsMod } = firebaseModules;
  try {
    await commitWriteWithTimeout(
      fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'integrations', 'canvas')),
      8000,
      'Canvas config delete'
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
 * Writes Canvas courses & assignments to Firestore using the exact same SHA-256 doc IDs
 * and schema rules as Android (CloudModels.kt + firestore.rules), preserving localCompleted.
 */
export async function syncCanvasWorkspaceToCloud(uid, { schoolHost, courses = [], items = [], meta = {} }) {
  if (!dbInstance || !firebaseModules || !uid) {
    return { coursesCount: courses.length, itemsCount: items.length, cloudDeferred: true };
  }
  const { fsMod } = firebaseModules;
  const userRef = fsMod.doc(dbInstance, 'users', uid);

  await reconnectCloudSync();

  let readFromServer = true;
  let userSnap = null;
  let existingCoursesSnap = null;
  let existingItemsSnap = null;

  try {
    const getDocFn = typeof fsMod.getDocFromServer === 'function' ? fsMod.getDocFromServer : fsMod.getDoc;
    const getDocsFn = typeof fsMod.getDocsFromServer === 'function' ? fsMod.getDocsFromServer : fsMod.getDocs;
    [userSnap, existingCoursesSnap, existingItemsSnap] = await withFirestoreTimeout(
      Promise.all([
        getDocFn(userRef).catch(() => null),
        getDocsFn(fsMod.collection(userRef, 'courses')),
        getDocsFn(fsMod.collection(userRef, 'academic_items'))
      ]),
      10000,
      'Cloud inventory lookup'
    );
  } catch (err) {
    readFromServer = false;
    if (!isOfflineFirestoreError(err)) throw err;
    if (typeof fsMod.getDocsFromCache === 'function') {
      const [cachedUser, cachedCourses, cachedItems] = await Promise.all([
        fsMod.getDocFromCache(userRef).catch(() => null),
        fsMod.getDocsFromCache(fsMod.collection(userRef, 'courses')).catch(() => null),
        fsMod.getDocsFromCache(fsMod.collection(userRef, 'academic_items')).catch(() => null)
      ]);
      userSnap = cachedUser;
      existingCoursesSnap = cachedCourses;
      existingItemsSnap = cachedItems;
    }
    const hasAnyCachedDocs =
      Boolean(existingCoursesSnap?.docs?.length) || Boolean(existingItemsSnap?.docs?.length);
    if (!hasAnyCachedDocs) {
      const detailedError = await diagnoseFirestoreRestError(err, uid).catch(() => friendlyCloudError(err));
      return {
        coursesCount: Math.min(courses.length, 60),
        itemsCount: Math.min(items.length, 200),
        cloudDeferred: true,
        cloudError: detailedError
      };
    }
  }

  const existingCourseDocs = existingCoursesSnap?.docs || [];
  const existingItemDocs = existingItemsSnap?.docs || [];
  const existingCourseIds = new Set(existingCourseDocs.map((d) => d.id));
  const existingItemsById = new Map(existingItemDocs.map((d) => [d.id, d.data() || {}]));

  // Preserve `localCompleted` across legacy IDs (e.g. `assign_123` -> `asgn_123`) & duplicate docs
  const preservedDoneKeys = new Set();
  for (const d of existingItemDocs) {
    const data = d.data() || {};
    if (data.localCompleted) {
      for (const k of canonicalAcademicKeys({ docId: d.id, ...data })) {
        preservedDoneKeys.add(k);
      }
    }
  }

  const targetCourseDocIds = new Set();
  const targetItemDocIds = new Set();

  const ALLOWED_TYPES = new Set(['ASSIGNMENT', 'QUIZ', 'DISCUSSION', 'EVENT', 'TODO']);
  let batch = fsMod.writeBatch(dbInstance);
  let ops = 0;
  let cloudDeferred = false;

  const commitBatchBounded = async () => {
    const res = await commitWriteWithTimeout(batch.commit(), 10000, 'Canvas cloud batch');
    if (res.queuedOffline) {
      cloudDeferred = true;
    }
    batch = fsMod.writeBatch(dbInstance);
    ops = 0;
  };

  const commitIfFull = async () => {
    if (ops >= 400) {
      await commitBatchBounded();
    }
  };

  if (schoolHost && userSnap?.exists()) {
    batch.update(userRef, {
      canvasSchoolHost: String(schoolHost).trim().slice(0, 200),
      updatedAt: fsMod.serverTimestamp()
    });
    ops += 1;
  }

  const boundedCourses = courses.slice(0, 60);
  for (const c of boundedCourses) {
    const rawCid = String(c.courseId || '').trim().slice(0, 128);
    const cleanName = String(c.name || '').trim().slice(0, 200);
    if (!rawCid || !cleanName) continue;
    const docId = `crs_${await sha256Hex32(rawCid)}`;
    targetCourseDocIds.add(docId);
    const ref = fsMod.doc(dbInstance, 'users', uid, 'courses', docId);
    const validScore = typeof c.currentScore === 'number' && c.currentScore >= 0 && c.currentScore <= 200 && !Number.isNaN(c.currentScore)
      ? c.currentScore
      : null;
    const validGrade = typeof c.currentGrade === 'string' && c.currentGrade.trim()
      ? c.currentGrade.trim().slice(0, 24)
      : null;
    const colorIdx = Math.max(0, Math.min(7, Math.round(Number(c.colorIndex) || 0)));
    const code = String(c.courseCode || '').trim().slice(0, 120);

    if (existingCourseIds.has(docId)) {
      batch.update(ref, {
        name: cleanName,
        courseCode: code,
        colorIndex: colorIdx,
        currentScore: validScore !== null ? validScore : fsMod.deleteField(),
        currentGrade: validGrade !== null ? validGrade : fsMod.deleteField(),
        updatedAt: fsMod.serverTimestamp()
      });
    } else if (readFromServer) {
      const payload = {
        userId: uid,
        courseId: rawCid,
        name: cleanName,
        courseCode: code,
        colorIndex: colorIdx,
        createdAt: fsMod.serverTimestamp(),
        updatedAt: fsMod.serverTimestamp()
      };
      if (validScore !== null) payload.currentScore = validScore;
      if (validGrade !== null) payload.currentGrade = validGrade;
      batch.set(ref, payload);
      existingCourseIds.add(docId);
    } else {
      continue;
    }
    ops += 1;
    await commitIfFull();
  }

  const boundedItems = items.slice(0, 200);
  for (const it of boundedItems) {
    const rawItemId = String(it.itemId || '').trim().slice(0, 256);
    const rawCid = String(it.courseId || 'canvas_general').trim().slice(0, 128);
    const cleanTitle = String(it.title || '').trim().slice(0, 400);
    if (!rawItemId || !cleanTitle) continue;
    const docId = `item_${await sha256Hex32(rawItemId)}`;
    targetItemDocIds.add(docId);
    const ref = fsMod.doc(dbInstance, 'users', uid, 'academic_items', docId);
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

    if (prev) {
      batch.update(ref, {
        courseId: rawCid,
        courseName: String(it.courseName || 'Canvas').trim().slice(0, 200),
        courseColorIndex: colorIdx,
        title: cleanTitle,
        itemType: safeType,
        dueAtMillis: dueAt !== null ? dueAt : fsMod.deleteField(),
        allDay: Boolean(it.allDay),
        pointsPossible: pts !== null ? pts : fsMod.deleteField(),
        descriptionPlain: desc,
        htmlUrl: htmlUrl !== null ? htmlUrl : fsMod.deleteField(),
        canvasSubmitted: Boolean(it.canvasSubmitted),
        canvasGraded: Boolean(it.canvasGraded),
        canvasMissing: Boolean(it.canvasMissing),
        localCompleted: isLocalDone,
        syncedAtMillis: syncedAt,
        updatedAt: fsMod.serverTimestamp()
      });
    } else if (readFromServer) {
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
        localCompleted: isLocalDone,
        syncedAtMillis: syncedAt,
        createdAt: fsMod.serverTimestamp(),
        updatedAt: fsMod.serverTimestamp()
      };
      if (dueAt !== null) payload.dueAtMillis = dueAt;
      if (pts !== null) payload.pointsPossible = pts;
      if (htmlUrl !== null) payload.htmlUrl = htmlUrl;
      batch.set(ref, payload);
      existingItemsById.set(docId, payload);
    } else {
      continue;
    }
    ops += 1;
    await commitIfFull();
  }

  // Only prune removed courses/items when server inventory & Canvas endpoints both succeeded
  const canPruneCourses = readFromServer && meta.canPruneCourses !== false && boundedCourses.length > 0;
  const canPruneItems = readFromServer && meta.canPruneItems !== false && boundedItems.length > 0;

  if (canPruneCourses) {
    for (const d of existingCourseDocs) {
      if (!targetCourseDocIds.has(d.id)) {
        batch.delete(d.ref);
        ops += 1;
        await commitIfFull();
      }
    }
  }
  if (canPruneItems) {
    for (const d of existingItemDocs) {
      if (!targetItemDocIds.has(d.id)) {
        batch.delete(d.ref);
        ops += 1;
        await commitIfFull();
      }
    }
  }

  if (ops > 0) {
    await commitBatchBounded();
  }

  return { coursesCount: boundedCourses.length, itemsCount: boundedItems.length, cloudDeferred };
}
