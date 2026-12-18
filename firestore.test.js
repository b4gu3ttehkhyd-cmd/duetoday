const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_123";
const BOB_UID = "bob_uid_456";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

function validProfile(uid, ts) {
  return {
    userId: uid,
    displayName: "Alice Student",
    email: "alice@gmail.com",
    showCompletedInToday: true,
    classRemindersEnabled: true,
    morningSummaryEnabled: true,
    morningSummaryHour: 7,
    morningSummaryMinute: 30,
    assignmentRemindersEnabled: true,
    assignmentReminderLeadHours: 2,
    canvasSchoolHost: "hkaa.instructure.com",
    createdAt: ts,
    updatedAt: ts,
  };
}

function validClassSession(uid, localId, ts) {
  return {
    userId: uid,
    localId,
    className: "Biology B",
    courseCode: "P1",
    location: "LB 101",
    instructor: "Sasikala Narayan",
    dayOfWeek: 1,
    startMinuteOfDay: 495,
    endMinuteOfDay: 540,
    colorIndex: 2,
    reminderEnabled: true,
    reminderMinutesBefore: 15,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validPersonalNote(uid, localId, ts) {
  return {
    userId: uid,
    localId,
    title: "Bring lab goggles",
    body: "Required for Friday titration lab",
    remindAtMillis: Date.now() + 3600000,
    completed: false,
    pinned: true,
    colorIndex: 1,
    createdAtMillis: Date.now() - 5000,
    updatedAtMillis: Date.now() - 1000,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validAcademicItem(uid, itemId, ts) {
  return {
    userId: uid,
    itemId,
    courseId: "course_101",
    courseName: "Biology B",
    courseColorIndex: 2,
    title: "Lab Report #4",
    itemType: "ASSIGNMENT",
    dueAtMillis: Date.now() + 86400000,
    allDay: false,
    pointsPossible: 50,
    descriptionPlain: "Submit PDF with lab observations.",
    htmlUrl: "https://hkaa.instructure.com/courses/101/assignments/4",
    canvasSubmitted: false,
    canvasGraded: false,
    canvasMissing: false,
    localCompleted: false,
    syncedAtMillis: Date.now() - 1000,
    createdAt: ts,
    updatedAt: ts,
  };
}

// --- UNAUTHENTICATED DENIAL ---

test("Unauthenticated user: denied across all collections", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const past = new Date(Date.now() - 2000);

  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID, past))
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("class_sessions").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("personal_notes").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("academic_items").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("gemini_chats").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("announcements").get()
  );
});

// --- USER PROFILE & PII ISOLATION ---

test("UserProfile: owner can create, read, and update; non-owner and list denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  // Valid Kotlin create payload
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID, created))
  );

  // Owner read succeeds
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).get());

  // Listing /users is forbidden (PII isolation)
  await assertFails(aliceDb.collection("users").get());

  // Cross-user read & update forbidden
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).update({
      displayName: "Hijacked",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Partial update preserving createdAt succeeds
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      assignmentReminderLeadHours: 6,
      showCompletedInToday: false,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject immutable createdAt mutation
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject ghost/shadow field
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject future timestamp
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      displayName: "Future Alice",
      updatedAt: new Date(Date.now() + 60000),
    })
  );
});

// --- CLASS SESSIONS ---

test("ClassSessions: owner CRUD & list queries succeed; invalid payloads and cross-user denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  // Empty subcollection list query succeeds for owner (matches CloudSyncRepository.observeClassSessions)
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("class_sessions").get()
  );

  // Valid create
  const sessionRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("class_sessions")
    .doc("s_1001");
  await assertSucceeds(sessionRef.set(validClassSession(ALICE_UID, 1001, created)));

  // Valid partial update
  await assertSucceeds(
    sessionRef.update({
      location: "Science Wing 204",
      reminderMinutesBefore: 10,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject @DocumentId "id" inside payload on fresh doc
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("class_sessions")
      .doc("s_1002")
      .set({
        id: "s_1002",
        ...validClassSession(ALICE_UID, 1002, created),
      })
  );

  // Reject out-of-range dayOfWeek
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("class_sessions")
      .doc("s_1003")
      .set({
        ...validClassSession(ALICE_UID, 1003, created),
        dayOfWeek: 9,
      })
  );

  // Cross-user list, get, update, delete denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("class_sessions").get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("class_sessions")
      .doc("s_1001")
      .get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("class_sessions")
      .doc("s_1001")
      .delete()
  );

  // Owner delete succeeds
  await assertSucceeds(sessionRef.delete());
});

// --- PERSONAL NOTES ---

test("PersonalNotes: owner CRUD with optional remindAtMillis succeeds; immutables & cross-user enforced", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  // Empty subcollection list query succeeds for owner
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("personal_notes").get()
  );

  // Valid create with remindAtMillis
  const noteRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("personal_notes")
    .doc("n_5001");
  await assertSucceeds(noteRef.set(validPersonalNote(ALICE_UID, 5001, created)));

  // Valid create omitting optional remindAtMillis (mirrors .filterValues { it != null })
  const noReminderPayload = validPersonalNote(ALICE_UID, 5002, created);
  delete noReminderPayload.remindAtMillis;
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("personal_notes")
      .doc("n_5002")
      .set(noReminderPayload)
  );

  // Valid create with daily recurring date range schedule (e.g. Jan 1 to Jan 12 every 7:00 AM)
  const dailyStartMs = Date.now() + 86400000;
  const dailyEndMs = dailyStartMs + 11 * 86400000;
  const recurringRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("personal_notes")
    .doc("n_5003");
  await assertSucceeds(
    recurringRef.set({
      ...validPersonalNote(ALICE_UID, 5003, created),
      remindAtMillis: dailyStartMs,
      reminderRecurrence: "DAILY",
      reminderStartMillis: dailyStartMs,
      reminderEndMillis: dailyEndMs,
      reminderMinuteOfDay: 420,
    })
  );

  // Valid update switching to open-ended daily repeat (clearing reminderEndMillis to null)
  await assertSucceeds(
    recurringRef.update({
      reminderEndMillis: null,
      reminderMinuteOfDay: 480,
      updatedAtMillis: Date.now() - 450,
      updatedAt: new Date(Date.now() - 450),
    })
  );

  // Reject invalid reminderRecurrence enum
  await assertFails(
    recurringRef.update({
      reminderRecurrence: "HOURLY_SPAM",
      updatedAt: new Date(Date.now() - 440),
    })
  );

  // Reject out-of-range reminderMinuteOfDay (> 1439)
  await assertFails(
    recurringRef.update({
      reminderMinuteOfDay: 1440,
      updatedAt: new Date(Date.now() - 440),
    })
  );

  // Reject inverted range (reminderEndMillis < reminderStartMillis)
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("personal_notes")
      .doc("n_5004")
      .set({
        ...validPersonalNote(ALICE_UID, 5004, created),
        reminderRecurrence: "DAILY",
        reminderStartMillis: dailyEndMs,
        reminderEndMillis: dailyStartMs,
        reminderMinuteOfDay: 420,
      })
  );

  // Valid update toggling completion & pin
  await assertSucceeds(
    noteRef.update({
      completed: true,
      pinned: false,
      updatedAtMillis: Date.now() - 500,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject mutating immutable createdAtMillis
  await assertFails(
    noteRef.update({
      createdAtMillis: Date.now(),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject oversized title (> 300 chars)
  await assertFails(
    noteRef.update({
      title: "x".repeat(301),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Cross-user read & write denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("personal_notes").get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("personal_notes")
      .doc("n_5001")
      .update({ completed: false, updatedAt: new Date(Date.now() - 500) })
  );
});

// --- ACADEMIC ITEMS ---

test("AcademicItems: owner sync & check-off succeeds; enum, shadow keys, and cross-user denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  const itemRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("academic_items")
    .doc("item_abcdef1234567890abcdef1234567890");

  await assertSucceeds(
    itemRef.set(validAcademicItem(ALICE_UID, "asgn_42", created))
  );

  // Action 1: Toggle localCompleted only
  await assertSucceeds(
    itemRef.update({
      localCompleted: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Action 2: Full Canvas metadata refresh including grade and teacher comments
  await assertSucceeds(
    itemRef.update({
      title: "Lab Report #4 (Updated)",
      canvasSubmitted: true,
      canvasGraded: true,
      canvasLate: false,
      score: 47.5,
      grade: "A-",
      gradedAtMillis: Date.now() - 1000,
      teacherCommentsJson: JSON.stringify([
        {
          id: 101,
          authorName: "Ms. Chen",
          comment: "Great lab observations and clear error analysis!",
          createdAtMillis: Date.now() - 900,
        },
      ]),
      syncedAtMillis: Date.now() - 400,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject negative score or oversized teacher comments
  await assertFails(
    itemRef.update({
      score: -5,
      updatedAt: new Date(Date.now() - 350),
    })
  );
  await assertFails(
    itemRef.update({
      teacherCommentsJson: "x".repeat(12001),
      updatedAt: new Date(Date.now() - 350),
    })
  );

  // Reject invalid itemType enum
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("academic_items")
      .doc("item_badtype1234")
      .set({
        ...validAcademicItem(ALICE_UID, "asgn_99", created),
        itemType: "INVALID_TYPE",
      })
  );

  // Reject mutating immutable itemId
  await assertFails(
    itemRef.update({
      itemId: "asgn_changed",
      updatedAt: new Date(Date.now() - 300),
    })
  );

  // Cross-user access denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("academic_items").get()
  );
});

// --- COURSES & GRADES ---

test("Courses: owner syncs courses & grades; invalid scores and cross-user denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  const courseRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("courses")
    .doc("crs_abcdef1234567890");

  await assertSucceeds(
    courseRef.set({
      userId: ALICE_UID,
      courseId: "101",
      name: "Biology B",
      courseCode: "BIO-101",
      colorIndex: 2,
      currentScore: 94.6,
      currentGrade: "A",
      createdAt: created,
      updatedAt: created,
    })
  );

  await assertSucceeds(
    courseRef.update({
      currentScore: 95.1,
      currentGrade: "A",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject impossible negative score
  await assertFails(
    courseRef.update({
      currentScore: -5,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject cross-user read
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("courses").get()
  );
});

// --- CANVAS INTEGRATION ---

test("CanvasIntegration: owner CRUD succeeds on doc 'canvas'; list, invalid payloads, and cross-user denied", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  const canvasRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("integrations")
    .doc("canvas");

  const validIntegration = {
    userId: ALICE_UID,
    mode: "CANVAS_API",
    schoolHost: "hkaa.instructure.com",
    accessToken: "",
    icsFeedUrl: "",
    proxyUrl: "",
    studentName: "Alice Student",
    lastSyncMillis: Date.now() - 5000,
    autoSyncEnabled: true,
    createdAt: created,
    updatedAt: created,
  };

  // Unauthenticated denied
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("integrations").doc("canvas").get()
  );

  // Listing /integrations denied
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("integrations").get()
  );

  // Arbitrary doc IDs denied
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("integrations").doc("other").set(validIntegration)
  );

  // Raw Canvas access tokens must never be accepted in Firestore
  await assertFails(
    canvasRef.set({ ...validIntegration, accessToken: "secret_canvas_token" })
  );

  // Owner create & get succeed
  await assertSucceeds(canvasRef.set(validIntegration));
  await assertSucceeds(canvasRef.get());

  // Owner update succeeds
  await assertSucceeds(
    canvasRef.update({
      lastSyncMillis: Date.now() - 500,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject storing raw access token on update
  await assertFails(
    canvasRef.update({
      accessToken: "leaked_token",
      updatedAt: new Date(Date.now() - 450),
    })
  );

  // Reject invalid mode enum
  await assertFails(
    canvasRef.update({
      mode: "UNKNOWN_MODE",
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject cross-user read, update, delete
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("integrations").doc("canvas").get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("integrations").doc("canvas").delete()
  );

  // Owner delete succeeds
  await assertSucceeds(canvasRef.delete());
});

// --- SAVED GEMINI CHATS ---

test("GeminiChats: owner CRUD & list queries succeed; immutables, bounds, and cross-user denied", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);
  const createdMs = Date.now() - 10000;
  const chatId = "chat_1700000000000_abc123";

  const chatRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("gemini_chats")
    .doc(chatId);

  const validChat = {
    userId: ALICE_UID,
    chatId,
    title: "Biology Lab #4 Help",
    preview: "Start with your hypothesis and variables.",
    messagesJson: JSON.stringify([
      { id: "u1", role: "user", text: "Help me outline Biology Lab #4" },
      { id: "a1", role: "assistant", text: "Start with your hypothesis and variables." },
    ]),
    messageCount: 2,
    createdAtMillis: createdMs,
    updatedAtMillis: createdMs,
    createdAt: created,
    updatedAt: created,
  };

  // Unauthenticated denied
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("gemini_chats").doc(chatId).set(validChat)
  );

  // Empty collection list succeeds for owner
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("gemini_chats").get()
  );

  // Owner create & get succeed
  await assertSucceeds(chatRef.set(validChat));
  await assertSucceeds(chatRef.get());

  // Owner update (append message / rename) succeeds
  await assertSucceeds(
    chatRef.update({
      title: "Biology Lab #4 Outline",
      preview: "Great, here are the three steps.",
      messagesJson: JSON.stringify([
        { id: "u1", role: "user", text: "Help me outline Biology Lab #4" },
        { id: "a1", role: "assistant", text: "Start with your hypothesis and variables." },
        { id: "u2", role: "user", text: "Give me the 3 steps" },
        { id: "a2", role: "assistant", text: "Great, here are the three steps." },
      ]),
      messageCount: 4,
      updatedAtMillis: Date.now() - 500,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject mismatched chatId on create
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("gemini_chats")
      .doc("chat_mismatch_1")
      .set({
        ...validChat,
        chatId: "chat_different",
      })
  );

  // Reject immutable createdAtMillis mutation
  await assertFails(
    chatRef.update({
      createdAtMillis: Date.now(),
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject oversized title (> 160 chars)
  await assertFails(
    chatRef.update({
      title: "a".repeat(161),
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject ghost key
  await assertFails(
    chatRef.update({
      extraField: true,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject cross-user list, get, update, delete
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("gemini_chats").get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("gemini_chats").doc(chatId).get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("gemini_chats").doc(chatId).update({
      title: "Hijacked",
      updatedAt: new Date(Date.now() - 300),
    })
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("gemini_chats").doc(chatId).delete()
  );

  // Owner delete succeeds
  await assertSucceeds(chatRef.delete());
});

// --- CANVAS ANNOUNCEMENTS ---

test("Announcements: owner sync, read toggle, and delete succeed; immutables, bounds, and cross-user denied", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);
  const postedMs = Date.now() - 3600000;

  const annDocId = "ann_abcdef1234567890abcdef1234567890";
  const annRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("announcements")
    .doc(annDocId);

  const validAnnouncement = {
    userId: ALICE_UID,
    announcementId: "ann_987654",
    courseId: "101",
    courseName: "Biology B",
    courseColorIndex: 2,
    title: "Chapter 5 Quiz Moved to Friday",
    messagePlain: "Hi everyone, please note the Chapter 5 quiz is now on Friday instead of Wednesday.",
    authorName: "Ms. Narayan",
    postedAtMillis: postedMs,
    htmlUrl: "https://hkaa.instructure.com/courses/101/discussion_topics/987654",
    read: false,
    syncedAtMillis: Date.now() - 1000,
    createdAt: created,
    updatedAt: created,
  };

  // Unauthenticated denied
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("announcements").doc(annDocId).set(validAnnouncement)
  );

  // Empty collection list succeeds for owner
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("announcements").get()
  );

  // Valid create with optional htmlUrl
  await assertSucceeds(annRef.set(validAnnouncement));
  await assertSucceeds(annRef.get());

  // Valid create omitting optional htmlUrl
  const noUrlPayload = { ...validAnnouncement, announcementId: "ann_987655" };
  delete noUrlPayload.htmlUrl;
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("announcements").doc("ann_nourl12345").set(noUrlPayload)
  );

  // Action 1: Mark announcement as read
  await assertSucceeds(
    annRef.update({
      read: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Action 2: Refresh metadata from Canvas sync
  await assertSucceeds(
    annRef.update({
      title: "Chapter 5 Quiz Moved to Friday (Updated)",
      messagePlain: "Updated: Study guide is now posted in Modules.",
      syncedAtMillis: Date.now() - 400,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Reject mutating immutable announcementId
  await assertFails(
    annRef.update({
      announcementId: "ann_changed",
      updatedAt: new Date(Date.now() - 300),
    })
  );

  // Reject ghost/shadow field
  await assertFails(
    annRef.update({
      isRead: true,
      updatedAt: new Date(Date.now() - 300),
    })
  );

  // Reject oversized title (> 400 chars)
  await assertFails(
    annRef.update({
      title: "x".repeat(401),
      updatedAt: new Date(Date.now() - 300),
    })
  );

  // Reject cross-user list, get, update, delete
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("announcements").get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("announcements").doc(annDocId).get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("announcements").doc(annDocId).update({
      read: true,
      updatedAt: new Date(Date.now() - 200),
    })
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("announcements").doc(annDocId).delete()
  );

  // Owner delete succeeds
  await assertSucceeds(annRef.delete());
});

// --- AI SUBSCRIPTIONS & ALIPAYHK PAYMENT REQUESTS ---

const ADMIN_UID = "admin_jeffrey_uid";

function adminDbCtx() {
  return testEnv
    .authenticatedContext(ADMIN_UID, {
      email: "jeffreythepie@gmail.com",
      email_verified: true,
    })
    .firestore();
}

function secondaryAdminDbCtx() {
  return testEnv
    .authenticatedContext("admin_hkaa_uid", {
      email: "jeffrey.ho@hkaa.edu.hk",
      email_verified: true,
    })
    .firestore();
}

test("AiSubscription: only admin can grant/revoke/reset; student can only increment requestsUsed +1 or roll over month", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, { email: "alice@gmail.com", email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID, { email: "bob@gmail.com", email_verified: true }).firestore();
  const fakeAdminDb = testEnv.authenticatedContext("fake_admin", { email: "jeffreythepie@gmail.com", email_verified: false }).firestore();
  const adminDb = adminDbCtx();
  const created = new Date(Date.now() - 10000);
  const expires = Date.now() + 30 * 86400000;

  const currentCycle = new Date().toISOString().slice(0, 7);

  const validSub = {
    userId: ALICE_UID,
    email: "alice@gmail.com",
    displayName: "Alice Student",
    plan: "HYDROGEN",
    monthlyLimit: 100,
    requestsUsed: 0,
    cycleKey: "2025-01",
    expiresAtMillis: expires,
    approvedBy: "jeffreythepie@gmail.com",
    createdAt: created,
    updatedAt: created,
  };

  // Unauthenticated, student, and unverified fake admin cannot self-grant
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set(validSub)
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set(validSub)
  );
  await assertFails(
    fakeAdminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set(validSub)
  );

  // Verified primary and secondary (@hkaa.edu.hk) admins can create and read Alice's subscription; Bob cannot read
  const hkaaAdminDb = secondaryAdminDbCtx();
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set(validSub)
  );
  await assertSucceeds(
    hkaaAdminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").get()
  );

  // Owner and admin can read; Bob cannot read
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").get()
  );
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").get()
  );
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").get()
  );

  // Student cannot jump directly into an arbitrary future cycleKey (M7)
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 1,
      cycleKey: "2099-01",
      updatedAt: new Date(Date.now() - 550),
    })
  );

  // Student CAN roll over from an older cycle ("2025-01") strictly to server current UTC cycle with requestsUsed == 1
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 1,
      cycleKey: currentCycle,
      updatedAt: new Date(Date.now() - 520),
    })
  );

  // Student can increment requestsUsed by +1 within currentCycle & monthlyLimit
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 2,
      cycleKey: currentCycle,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Student CANNOT jump +2, decrement to 0, extend expiry, or change plan/limit
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 4,
      cycleKey: currentCycle,
      updatedAt: new Date(Date.now() - 400),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 0,
      cycleKey: currentCycle,
      updatedAt: new Date(Date.now() - 400),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      monthlyLimit: 500,
      updatedAt: new Date(Date.now() - 400),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      expiresAtMillis: expires + 86400000 * 365,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Student CANNOT roll backwards to an older month
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 1,
      cycleKey: "2025-01",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Admin can downgrade to FLASH_38, reset usage, or revoke to NONE
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      plan: "FLASH_38",
      requestsUsed: 0,
      updatedAt: new Date(Date.now() - 100),
    })
  );

  // Student cannot delete their own subscription doc; admin can
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
});

test("AiPaymentRequests: student submits PENDING request; only admin lists and approves; mismatched price denied", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, { email: "alice@gmail.com", email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID, { email: "bob@gmail.com", email_verified: true }).firestore();
  const adminDb = adminDbCtx();
  const created = new Date(Date.now() - 10000);
  const nowMs = Date.now() - 10000;

  const validRequest = {
    userId: ALICE_UID,
    email: "alice@gmail.com",
    displayName: "Alice Student",
    requestedPlan: "HYDROGEN",
    amountHkd: 15,
    alipayNote: "Alice W. paid 15 HKD",
    status: "PENDING",
    adminNote: "",
    createdAtMillis: nowMs,
    updatedAtMillis: nowMs,
    createdAt: created,
    updatedAt: created,
  };

  // Student cannot submit self-approved request or mismatched HKD price
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...validRequest,
      status: "APPROVED",
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...validRequest,
      requestedPlan: "HYDROGEN",
      amountHkd: 8,
    })
  );

  // Student cannot submit without entering their AlipayHK name
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...validRequest,
      alipayNote: "",
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...validRequest,
      alipayNote: "   ",
    })
  );

  // Valid student submit succeeds
  await assertSucceeds(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set(validRequest)
  );

  // Owner and admin can read; Bob cannot read or list
  await assertSucceeds(aliceDb.collection("ai_payment_requests").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("ai_payment_requests").doc(ALICE_UID).get());
  await assertFails(aliceDb.collection("ai_payment_requests").get());
  await assertSucceeds(adminDb.collection("ai_payment_requests").get());

  // Student cannot self-approve via update
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      status: "APPROVED",
      updatedAtMillis: Date.now() - 500,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Student cannot clear AlipayHK name via update
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "FLASH_38",
      amountHkd: 8,
      alipayNote: "   ",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 450,
      updatedAt: new Date(Date.now() - 450),
    })
  );

  // Student can switch plan and resubmit PENDING
  await assertSucceeds(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "FLASH_38",
      amountHkd: 8,
      alipayNote: "Switched to HK$8 Flash 3.8",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 400,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Admin approves request
  await assertSucceeds(
    adminDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      status: "APPROVED",
      adminNote: "Verified AlipayHK HK$8",
      updatedAtMillis: Date.now() - 200,
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Student cannot submit TOPUP_100 with mismatched HKD price
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "TOPUP_100",
      amountHkd: 1,
      alipayNote: "Alice W.",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 150,
      updatedAt: new Date(Date.now() - 150),
    })
  );

  // Student submits valid HK$5 +100 requests top-up
  await assertSucceeds(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "TOPUP_100",
      amountHkd: 5,
      alipayNote: "Alice W. top-up HK$5",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 100,
      updatedAt: new Date(Date.now() - 100),
    })
  );

  // Admin grants +100 requests top-up (monthlyLimit 100 -> 200, 30-day window) and marks approved
  const cycle = new Date().toISOString().slice(0, 7);
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set({
      userId: ALICE_UID,
      email: "alice@gmail.com",
      displayName: "Alice Student",
      plan: "FLASH_38",
      monthlyLimit: 200,
      requestsUsed: 100,
      cycleKey: cycle,
      expiresAtMillis: Date.now() + 30 * 86400 * 1000,
      approvedBy: "jeffreythepie@gmail.com",
      createdAt: created,
      updatedAt: new Date(Date.now() - 50),
    })
  );
  await assertSucceeds(
    adminDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      status: "APPROVED",
      requestedPlan: "TOPUP_100",
      amountHkd: 5,
      adminNote: "Approved +100 requests (HK$5 · resets in 30 days)",
      updatedAtMillis: Date.now() - 50,
      updatedAt: new Date(Date.now() - 50),
    })
  );

  // Student can now consume request #101 under the new 200 limit
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 101,
      cycleKey: cycle,
      updatedAt: new Date(Date.now() - 10),
    })
  );

  // Student cannot submit NEON or BUNDLE_ALL with mismatched HKD price
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "NEON",
      amountHkd: 10,
      alipayNote: "Alice W.",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 8,
      updatedAt: new Date(Date.now() - 8),
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "BUNDLE_ALL",
      amountHkd: 30,
      alipayNote: "Alice W.",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 7,
      updatedAt: new Date(Date.now() - 7),
    })
  );

  // Student submits valid HK$20 NEON add-on and HK$50 BUNDLE_ALL request
  await assertSucceeds(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "NEON",
      amountHkd: 20,
      alipayNote: "Alice W. Neon HK$20",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 6,
      updatedAt: new Date(Date.now() - 6),
    })
  );
  await assertSucceeds(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "BUNDLE_ALL",
      amountHkd: 50,
      alipayNote: "Alice W. Bundle HK$50",
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 5,
      updatedAt: new Date(Date.now() - 5),
    })
  );

  // Admin grants All-in-One Bundle (80 Neon + 100 Hydrogen + 100 Flash 3.8 = 280 total, 30 days)
  const exp30 = Date.now() + 30 * 86400 * 1000;
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set({
      userId: ALICE_UID,
      email: "alice@gmail.com",
      displayName: "Alice Student",
      plan: "BUNDLE_ALL",
      monthlyLimit: 280,
      requestsUsed: 0,
      cycleKey: cycle,
      expiresAtMillis: exp30,
      neonLimit: 80,
      neonUsed: 0,
      neonExpiresAtMillis: exp30,
      hydrogenLimit: 100,
      hydrogenUsed: 0,
      hydrogenExpiresAtMillis: exp30,
      flashLimit: 100,
      flashUsed: 0,
      flashExpiresAtMillis: exp30,
      approvedBy: "jeffreythepie@gmail.com",
      createdAt: created,
      updatedAt: new Date(Date.now() - 4),
    })
  );

  // Student consumes 1 Neon request independently without touching Hydrogen/Flash
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      neonUsed: 1,
      requestsUsed: 1,
      updatedAt: new Date(Date.now() - 3),
    })
  );

  // Student consumes 1 Hydrogen request independently
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      hydrogenUsed: 1,
      requestsUsed: 2,
      updatedAt: new Date(Date.now() - 2),
    })
  );

  // Student CANNOT tamper with neonLimit or increment two buckets at once
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      neonLimit: 500,
      updatedAt: new Date(Date.now() - 1),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      neonUsed: 2,
      hydrogenUsed: 2,
      requestsUsed: 3,
      updatedAt: new Date(Date.now() - 1),
    })
  );

  // Admin rejects Alice's payment request, then deletes the rejected request document
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const fakeAdminDb = testEnv.authenticatedContext("fake_admin", { email: "jeffreythepie@gmail.com", email_verified: false }).firestore();
  await assertSucceeds(
    adminDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      status: "REJECTED",
      adminNote: "Receipt could not be matched",
      needsAdminReview: false,
      updatedAtMillis: Date.now() - 1,
      updatedAt: new Date(Date.now() - 1),
    })
  );
  // Bob, unauthenticated user, and unverified admin cannot delete Alice's rejected request
  await assertFails(unauthDb.collection("ai_payment_requests").doc(ALICE_UID).delete());
  await assertFails(bobDb.collection("ai_payment_requests").doc(ALICE_UID).delete());
  await assertFails(fakeAdminDb.collection("ai_payment_requests").doc(ALICE_UID).delete());
  // Verified admin can delete the rejected request document
  await assertSucceeds(adminDb.collection("ai_payment_requests").doc(ALICE_UID).delete());
});

// --- EVENT-DRIVEN USER PRESENCE (ADMIN ONLINE MONITOR) ---

test("UserPresence: owner toggles online/offline; only verified admins can list; cross-user & invalid payloads denied", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, { email: "alice@gmail.com", email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID, { email: "bob@gmail.com", email_verified: true }).firestore();
  const fakeAdminDb = testEnv.authenticatedContext("fake_admin", { email: "jeffreythepie@gmail.com", email_verified: false }).firestore();
  const adminDb = adminDbCtx();
  const hkaaAdminDb = secondaryAdminDbCtx();
  const created = new Date(Date.now() - 10000);
  const nowMs = Date.now() - 10000;

  const validPresence = {
    userId: ALICE_UID,
    email: "alice@gmail.com",
    displayName: "Alice Student",
    online: true,
    platform: "ANDROID",
    lastChangedAtMillis: nowMs,
    createdAt: created,
    updatedAt: created,
  };

  // Unauthenticated denied
  await assertFails(unauthDb.collection("user_presence").doc(ALICE_UID).set(validPresence));
  await assertFails(unauthDb.collection("user_presence").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("user_presence").get());

  // Reject invalid platform enum or ghost field on create
  await assertFails(
    aliceDb.collection("user_presence").doc(ALICE_UID).set({
      ...validPresence,
      platform: "DESKTOP_UNKNOWN",
    })
  );
  await assertFails(
    aliceDb.collection("user_presence").doc(ALICE_UID).set({
      ...validPresence,
      isOnline: true,
    })
  );

  // Owner creates online presence doc
  await assertSucceeds(aliceDb.collection("user_presence").doc(ALICE_UID).set(validPresence));
  await assertSucceeds(aliceDb.collection("user_presence").doc(ALICE_UID).get());

  // Non-admins (Alice, Bob, unverified admin) cannot list /user_presence; Bob cannot read Alice
  await assertFails(aliceDb.collection("user_presence").get());
  await assertFails(bobDb.collection("user_presence").get());
  await assertFails(fakeAdminDb.collection("user_presence").get());
  await assertFails(bobDb.collection("user_presence").doc(ALICE_UID).get());

  // Verified admins (primary & secondary) can list and read /user_presence
  await assertSucceeds(adminDb.collection("user_presence").get());
  await assertSucceeds(hkaaAdminDb.collection("user_presence").get());
  await assertSucceeds(adminDb.collection("user_presence").doc(ALICE_UID).get());

  // Owner flips offline on close/background (single lightweight update)
  await assertSucceeds(
    aliceDb.collection("user_presence").doc(ALICE_UID).update({
      online: false,
      platform: "WEB",
      lastChangedAtMillis: Date.now() - 500,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Owner flips back online on IOS_PWA
  await assertSucceeds(
    aliceDb.collection("user_presence").doc(ALICE_UID).update({
      online: true,
      platform: "IOS_PWA",
      lastChangedAtMillis: Date.now() - 200,
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Reject mutating immutable createdAt or userId
  await assertFails(
    aliceDb.collection("user_presence").doc(ALICE_UID).update({
      createdAt: new Date(Date.now() - 100),
      updatedAt: new Date(Date.now() - 100),
    })
  );
  await assertFails(
    aliceDb.collection("user_presence").doc(ALICE_UID).update({
      userId: BOB_UID,
      updatedAt: new Date(Date.now() - 100),
    })
  );

  // Bob cannot update or delete Alice's presence
  await assertFails(
    bobDb.collection("user_presence").doc(ALICE_UID).update({
      online: false,
      updatedAt: new Date(Date.now() - 100),
    })
  );
  await assertFails(bobDb.collection("user_presence").doc(ALICE_UID).delete());

  // Owner or admin can delete
  await assertSucceeds(aliceDb.collection("user_presence").doc(ALICE_UID).delete());
});

test("Self-serve account deletion: owner deletes user_presence and profile, while ai_access/subscription and ai_payment_requests remain protected (M8)", async () => {
  const ts = new Date(Date.now() - 2000);
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.collection("users").doc(ALICE_UID).set(validProfile(ALICE_UID, ts));
    await db
      .collection("users")
      .doc(ALICE_UID)
      .collection("ai_access")
      .doc("subscription")
      .set({
        userId: ALICE_UID,
        email: "alice@gmail.com",
        displayName: "Alice Student",
        plan: "FREE",
        monthlyLimit: 0,
        requestsUsed: 0,
        freeLiteUsed: 100,
        circleTrialClaimed: true,
        circleTrialUsed: 5,
        cycleKey: new Date().toISOString().slice(0, 7),
        expiresAtMillis: 0,
        approvedBy: "system",
        createdAt: ts,
        updatedAt: ts,
      });
    await db.collection("ai_payment_requests").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "alice@gmail.com",
      displayName: "Alice Student",
      requestedPlan: "STANDARD",
      amountHkd: 25,
      alipayNote: "Alice",
      alipayPhone: "+852 9123 4567",
      status: "PENDING",
      adminNote: "",
      createdAtMillis: Date.now() - 2000,
      updatedAtMillis: Date.now() - 2000,
      createdAt: ts,
      updatedAt: ts,
    });
    await db.collection("user_presence").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "alice@gmail.com",
      displayName: "Alice Student",
      online: true,
      platform: "WEB",
      lastChangedAtMillis: Date.now() - 2000,
      createdAt: ts,
      updatedAt: ts,
    });
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = adminDbCtx();

  // Active account CANNOT delete ai_access/subscription or ai_payment_requests
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).delete()
  );

  // Cross-user and unauthenticated callers can NEVER delete Alice's records
  await assertFails(bobDb.collection("user_presence").doc(ALICE_UID).delete());
  await assertFails(bobDb.collection("ai_payment_requests").doc(ALICE_UID).delete());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );

  // Alice CAN delete her user_presence and profile document users/{uid}
  await assertSucceeds(aliceDb.collection("user_presence").doc(ALICE_UID).delete());
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).delete());

  // Even AFTER deleting users/{uid}, Alice CANNOT delete ai_access/subscription or ai_payment_requests to reset lifetime allowances or receipt history (M8)
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).delete()
  );

  // Verified admin CAN clean up both documents
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").delete()
  );
  await assertSucceeds(
    adminDb.collection("ai_payment_requests").doc(ALICE_UID).delete()
  );
});

test("Hardened AI billing security (M1, M5, M6, M7): receipt claim replay blocked, self-approval blocked, expired buckets & expired legacy blocked", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, { email: "alice@gmail.com", email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID, { email: "bob@gmail.com", email_verified: true }).firestore();
  const adminDb = adminDbCtx();
  const ts = new Date(Date.now() - 10000);
  const nowMs = Date.now() - 10000;
  const receiptHash = "abcdef0123456789abcdef0123456789";

  // M5: Student cannot submit AUTO_APPROVED, aiVerified=true, or needsAdminReview=false payment requests
  const basePay = {
    userId: ALICE_UID,
    email: "alice@gmail.com",
    displayName: "Alice Student",
    requestedPlan: "FLASH_38",
    amountHkd: 8,
    alipayNote: "Alice W.",
    receiptHash,
    status: "PENDING",
    adminNote: "",
    createdAtMillis: nowMs,
    updatedAtMillis: nowMs,
    createdAt: ts,
    updatedAt: ts,
  };
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...basePay,
      status: "AUTO_APPROVED",
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...basePay,
      aiVerified: true,
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set({
      ...basePay,
      needsAdminReview: false,
    })
  );

  // M1: Payment request referencing an unclaimed receiptHash without creating ai_receipt_claims fails
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).set(basePay)
  );

  // M1: Atomic batch creating ai_receipt_claims/{hash} + ai_payment_requests/{uid} succeeds once
  const batch = aliceDb.batch();
  batch.set(aliceDb.collection("ai_receipt_claims").doc(receiptHash), {
    userId: ALICE_UID,
    receiptHash,
    requestedPlan: "FLASH_38",
    amountHkd: 8,
    createdAtMillis: nowMs,
    createdAt: ts,
  });
  batch.set(aliceDb.collection("ai_payment_requests").doc(ALICE_UID), {
    ...basePay,
    aiVerified: false,
    needsAdminReview: true,
  });
  await assertSucceeds(batch.commit());

  // M1: Cross-user or same-user replay with same receiptHash fails
  await assertFails(
    bobDb.collection("ai_receipt_claims").doc(receiptHash).set({
      userId: BOB_UID,
      receiptHash,
      requestedPlan: "FLASH_38",
      amountHkd: 8,
      createdAtMillis: nowMs,
      createdAt: ts,
    })
  );
  await assertFails(
    aliceDb.collection("ai_payment_requests").doc(ALICE_UID).update({
      requestedPlan: "HYDROGEN",
      amountHkd: 15,
      alipayNote: "Replay",
      receiptHash,
      status: "PENDING",
      adminNote: "",
      updatedAtMillis: Date.now() - 100,
      updatedAt: new Date(Date.now() - 100),
    })
  );

  // M1: ai_receipt_claims is strictly immutable (update/delete denied even for admin)
  await assertFails(
    adminDb.collection("ai_receipt_claims").doc(receiptHash).update({ amountHkd: 99 })
  );
  await assertFails(
    adminDb.collection("ai_receipt_claims").doc(receiptHash).delete()
  );

  // M6: Expired Neon bucket CANNOT be consumed even with valid monthlyLimit and active Flash bucket
  const pastExp = Date.now() - 60_000;
  const futureExp = Date.now() + 86_400_000;
  const cycle = new Date().toISOString().slice(0, 7);
  await assertSucceeds(
    adminDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").set({
      userId: ALICE_UID,
      email: "alice@gmail.com",
      displayName: "Alice Student",
      plan: "BUNDLE_ALL",
      monthlyLimit: 150,
      requestsUsed: 0,
      cycleKey: cycle,
      expiresAtMillis: futureExp,
      neonLimit: 50,
      neonUsed: 0,
      neonExpiresAtMillis: pastExp,
      flashLimit: 100,
      flashUsed: 0,
      flashExpiresAtMillis: futureExp,
      approvedBy: "jeffreythepie@gmail.com",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      neonUsed: 1,
      requestsUsed: 1,
      updatedAt: new Date(Date.now() - 50),
    })
  );
  // Active unexpired Flash bucket still succeeds
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("ai_access").doc("subscription").update({
      flashUsed: 1,
      requestsUsed: 1,
      updatedAt: new Date(Date.now() - 40),
    })
  );

  // M7: Expired legacy subscription CANNOT be consumed
  await assertSucceeds(
    adminDb.collection("users").doc(BOB_UID).collection("ai_access").doc("subscription").set({
      userId: BOB_UID,
      email: "bob@gmail.com",
      displayName: "Bob Student",
      plan: "HYDROGEN",
      monthlyLimit: 100,
      requestsUsed: 0,
      cycleKey: cycle,
      expiresAtMillis: pastExp,
      approvedBy: "jeffreythepie@gmail.com",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertFails(
    bobDb.collection("users").doc(BOB_UID).collection("ai_access").doc("subscription").update({
      requestsUsed: 1,
      cycleKey: cycle,
      updatedAt: new Date(Date.now() - 20),
    })
  );
});
