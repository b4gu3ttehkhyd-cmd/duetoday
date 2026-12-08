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

  // Action 2: Full Canvas metadata refresh
  await assertSucceeds(
    itemRef.update({
      title: "Lab Report #4 (Updated)",
      canvasSubmitted: true,
      syncedAtMillis: Date.now() - 400,
      updatedAt: new Date(Date.now() - 400),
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
    accessToken: "sample_token_value",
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




