const FIREBASE_SDK_VERSION = '13.4.0';

let firebaseModules = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let aiInstance = null;

async function loadFirebaseSdk() {
  if (firebaseModules) return firebaseModules;
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appMod, authMod, fsMod, aiMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-ai.js`).catch(() => null)
  ]);
  firebaseModules = { appMod, authMod, fsMod, aiMod };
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

  const { appMod, authMod, fsMod } = await loadFirebaseSdk();
  const firebaseConfig = {
    apiKey: config.apiKey,
    authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
    projectId: config.projectId,
    storageBucket: config.storageBucket || `${config.projectId}.firebasestorage.app`,
    messagingSenderId: config.messagingSenderId || '',
    appId: config.appId || ''
  };

  appInstance = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig);
  authInstance = authMod.getAuth(appInstance);
  dbInstance = config.databaseId
    ? fsMod.getFirestore(appInstance, config.databaseId)
    : fsMod.getFirestore(appInstance);
  aiInstance = null;

  // Resolve any pending Google Sign-In redirect (e.g., iOS Safari Home Screen PWA)
  try {
    await authMod.getRedirectResult(authInstance);
  } catch (err) {
    console.warn('Redirect sign-in check:', err?.code || err?.message);
  }

  return { ready: true, config };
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
    throw err;
  }
}

export async function signOutAccount() {
  if (!authInstance || !firebaseModules) return;
  await firebaseModules.authMod.signOut(authInstance);
}

export function subscribeUserWorkspace(uid, handlers) {
  if (!dbInstance || !firebaseModules || !uid) return () => {};
  const { fsMod } = firebaseModules;
  const userRef = fsMod.doc(dbInstance, 'users', uid);

  const unsubs = [];
  const handleError = (err) => {
    handlers.onError?.(err?.message || 'Cloud sync interrupted');
  };

  unsubs.push(
    fsMod.onSnapshot(
      userRef,
      (snap) => {
        handlers.onProfile?.(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'courses'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        handlers.onCourses?.(list);
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'class_sessions'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || (a.startMinuteOfDay - b.startMinuteOfDay));
        handlers.onClasses?.(list);
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'personal_notes'),
      (snap) => {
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
        handlers.onNotes?.(list);
      },
      handleError
    )
  );

  unsubs.push(
    fsMod.onSnapshot(
      fsMod.collection(userRef, 'academic_items'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ docId: d.id, ...d.data() }))
          .sort((a, b) => {
            const aDue = a.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
            const bDue = b.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
            if (aDue !== bDue) return aDue - bDue;
            return (a.title || '').localeCompare(b.title || '');
          });
        handlers.onItems?.(list);
      },
      handleError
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
  const snap = await fsMod.getDoc(ref);
  if (!snap.exists()) {
    await fsMod.setDoc(ref, {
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
    });
  }
}

export async function updateShowCompletedPref(uid, showCompleted) {
  if (!dbInstance || !firebaseModules || !uid) return;
  const { fsMod } = firebaseModules;
  const ref = fsMod.doc(dbInstance, 'users', uid);
  await fsMod.updateDoc(ref, {
    showCompletedInToday: Boolean(showCompleted),
    updatedAt: fsMod.serverTimestamp()
  });
}

export async function toggleAcademicItemCompleted(uid, docId, nextCompleted) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
  const { fsMod } = firebaseModules;
  const ref = fsMod.doc(dbInstance, 'users', uid, 'academic_items', docId);
  await fsMod.updateDoc(ref, {
    localCompleted: Boolean(nextCompleted),
    updatedAt: fsMod.serverTimestamp()
  });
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

  await batch.commit();
}

export async function deleteClassSessionCloud(uid, docId) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
  const { fsMod } = firebaseModules;
  await fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'class_sessions', docId));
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
        await batch.commit();
        batch = fsMod.writeBatch(dbInstance);
        opsInBatch = 0;
      }
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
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
    await fsMod.updateDoc(ref, {
      title: cleanTitle,
      body: cleanBody,
      remindAtMillis: remindAtMillis !== null ? remindAtMillis : fsMod.deleteField(),
      completed: Boolean(payload.completed),
      pinned: Boolean(payload.pinned),
      colorIndex,
      updatedAtMillis: nowMs,
      updatedAt: fsMod.serverTimestamp()
    });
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
    await fsMod.setDoc(ref, data);
  }
}

export async function toggleNoteFieldCloud(uid, note, field, nextValue) {
  if (!dbInstance || !firebaseModules || !uid || !note?.docId) return;
  const { fsMod } = firebaseModules;
  const ref = fsMod.doc(dbInstance, 'users', uid, 'personal_notes', note.docId);
  await fsMod.updateDoc(ref, {
    [field]: Boolean(nextValue),
    updatedAtMillis: Date.now(),
    updatedAt: fsMod.serverTimestamp()
  });
}

export async function deletePersonalNoteCloud(uid, docId) {
  if (!dbInstance || !firebaseModules || !uid || !docId) return;
  const { fsMod } = firebaseModules;
  await fsMod.deleteDoc(fsMod.doc(dbInstance, 'users', uid, 'personal_notes', docId));
}
