/**
 * Local-First Persistent Workspace Store for DueToday Web.
 *
 * Allows launching the full 6-tab DueToday Android-faithful workspace with full
 * persistence in `localStorage` across page reloads — even without Firebase sign-in.
 * Also supports JSON Backup Export & Restore and "Reset Sample Data" / "Start Empty".
 */

export const LOCAL_WORKSPACE_UID = 'local_workspace';
const STORAGE_KEY = 'duetoday_local_workspace_v1';
const ACTIVE_SESSION_KEY = 'duetoday_local_workspace_active_v1';

function todayIsoDay(nowMs = Date.now()) {
  const d = new Date(nowMs).getDay();
  return d === 0 ? 7 : d;
}

function atOffsetFromToday(dayOffset, hour, minute = 0, nowMs = Date.now()) {
  const d = new Date(nowMs);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/**
 * Generates realistic, non-trivial initial academic data matching Android DueToday's
 * full feature surface (courses with live grades, weekly timetable, overdue/today/upcoming/done
 * assignments with teacher comments, unread/read announcements, pinned & daily-recurring notes).
 */
export function buildDefaultLocalSeed(nowMs = Date.now()) {
  const todayIso = todayIsoDay(nowMs);
  const tomorrowIso = (todayIso % 7) + 1;
  const thirdIso = ((todayIso + 1) % 7) + 1;
  const fourthIso = ((todayIso + 2) % 7) + 1;

  const courses = [
    {
      docId: 'local_crs_math',
      courseId: 'local_crs_math',
      name: 'IB Mathematics AA SL',
      courseCode: 'MATH 11',
      colorIndex: 0,
      currentScore: 94.2,
      currentGrade: 'A',
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_crs_phys',
      courseId: 'local_crs_phys',
      name: 'Physics Higher Level',
      courseCode: 'PHYS 11',
      colorIndex: 2,
      currentScore: 91.5,
      currentGrade: 'A-',
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_crs_eng',
      courseId: 'local_crs_eng',
      name: 'English Literature',
      courseCode: 'ENG 11',
      colorIndex: 3,
      currentScore: 88.6,
      currentGrade: 'B+',
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_crs_hist',
      courseId: 'local_crs_hist',
      name: 'Modern World History',
      courseCode: 'HIST 11',
      colorIndex: 4,
      currentScore: 95.8,
      currentGrade: 'A',
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_crs_cs',
      courseId: 'local_crs_cs',
      name: 'Computer Science',
      courseCode: 'CS 11',
      colorIndex: 1,
      currentScore: 97.4,
      currentGrade: 'A+',
      syncedAtMillis: nowMs - 12 * 60_000
    }
  ];

  const classes = [
    {
      docId: 'local_cls_1',
      className: 'IB Mathematics AA SL',
      courseCode: 'MATH 11',
      location: 'Room 302 · North Wing',
      instructor: 'Mr. Chen',
      dayOfWeek: todayIso,
      startMinuteOfDay: 8 * 60 + 15,
      endMinuteOfDay: 9 * 60 + 25,
      colorIndex: 0,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_2',
      className: 'Physics Higher Level',
      courseCode: 'PHYS 11',
      location: 'Science Lab 2B',
      instructor: 'Dr. Patel',
      dayOfWeek: todayIso,
      startMinuteOfDay: 10 * 60,
      endMinuteOfDay: 11 * 60 + 15,
      colorIndex: 2,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_3',
      className: 'English Literature',
      courseCode: 'ENG 11',
      location: 'Humanities 204',
      instructor: 'Ms. Morales',
      dayOfWeek: todayIso,
      startMinuteOfDay: 13 * 60 + 15,
      endMinuteOfDay: 14 * 60 + 30,
      colorIndex: 3,
      reminderEnabled: true,
      reminderMinutesBefore: 10,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_4',
      className: 'Computer Science',
      courseCode: 'CS 11',
      location: 'Innovation Lab 108',
      instructor: 'Mr. Tan',
      dayOfWeek: tomorrowIso,
      startMinuteOfDay: 9 * 60,
      endMinuteOfDay: 10 * 60 + 15,
      colorIndex: 1,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_5',
      className: 'Modern World History',
      courseCode: 'HIST 11',
      location: 'Room 214',
      instructor: 'Mrs. Evans',
      dayOfWeek: tomorrowIso,
      startMinuteOfDay: 11 * 60,
      endMinuteOfDay: 12 * 60 + 15,
      colorIndex: 4,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_6',
      className: 'IB Mathematics AA SL',
      courseCode: 'MATH 11',
      location: 'Room 302 · North Wing',
      instructor: 'Mr. Chen',
      dayOfWeek: thirdIso,
      startMinuteOfDay: 8 * 60 + 15,
      endMinuteOfDay: 9 * 60 + 25,
      colorIndex: 0,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    },
    {
      docId: 'local_cls_7',
      className: 'Physics Higher Level',
      courseCode: 'PHYS 11',
      location: 'Science Lab 2B',
      instructor: 'Dr. Patel',
      dayOfWeek: fourthIso,
      startMinuteOfDay: 10 * 60,
      endMinuteOfDay: 11 * 60 + 15,
      colorIndex: 2,
      reminderEnabled: true,
      reminderMinutesBefore: 15,
      updatedAtMillis: nowMs
    }
  ];

  const items = [
    {
      docId: 'local_item_1',
      itemId: 'local_item_1',
      courseId: 'local_crs_math',
      courseName: 'IB Mathematics AA SL',
      courseColorIndex: 0,
      title: 'Problem Set 6: Integration by Substitution',
      itemType: 'ASSIGNMENT',
      dueAtMillis: atOffsetFromToday(0, 23, 59, nowMs),
      isAllDay: false,
      pointsPossible: 25,
      descriptionPlain:
        'Complete exercises 1–14 from Section 6.3. Show all u-substitution steps and upload a clear PDF scan to Canvas before 11:59 PM.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_2',
      itemId: 'local_item_2',
      courseId: 'local_crs_phys',
      courseName: 'Physics Higher Level',
      courseColorIndex: 2,
      title: 'Simple Harmonic Motion Lab Report',
      itemType: 'ASSIGNMENT',
      dueAtMillis: atOffsetFromToday(0, 22, 0, nowMs),
      isAllDay: false,
      pointsPossible: 40,
      descriptionPlain:
        'Include raw pendulum timing table, uncertainty propagation bars, linearised T^2 vs L graph, and evaluation of systematic errors.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      teacherCommentsJson: JSON.stringify([
        {
          authorName: 'Dr. Patel',
          comment: 'Remember to include the percentage uncertainty for your stopwatch readings in Table 2.',
          createdAtMillis: nowMs - 4 * 3600_000
        }
      ]),
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_3',
      itemId: 'local_item_3',
      courseId: 'local_crs_eng',
      courseName: 'English Literature',
      courseColorIndex: 3,
      title: 'Macbeth Act III Close Reading Reflection',
      itemType: 'DISCUSSION',
      dueAtMillis: atOffsetFromToday(-1, 21, 0, nowMs),
      isAllDay: false,
      pointsPossible: 15,
      descriptionPlain:
        'Write a 300-word analysis of imagery in Act III Scene 4 and reply thoughtfully to one classmate.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: true,
      canvasLate: false,
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_4',
      itemId: 'local_item_4',
      courseId: 'local_crs_cs',
      courseName: 'Computer Science',
      courseColorIndex: 1,
      title: 'Unit 4 Quiz: Recursion & Complexity',
      itemType: 'QUIZ',
      dueAtMillis: atOffsetFromToday(1, 15, 30, nowMs),
      isAllDay: false,
      pointsPossible: 30,
      descriptionPlain:
        'Timed 35-minute assessment covering recursive trace trees, base cases, and Big-O time complexity analysis.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_5',
      itemId: 'local_item_5',
      courseId: 'local_crs_hist',
      courseName: 'Modern World History',
      courseColorIndex: 4,
      title: 'Primary Source Essay Outline',
      itemType: 'ASSIGNMENT',
      dueAtMillis: atOffsetFromToday(2, 23, 59, nowMs),
      isAllDay: false,
      pointsPossible: 20,
      descriptionPlain:
        'Submit your thesis statement plus three annotated primary sources with OPVL evaluations.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_6',
      itemId: 'local_item_6',
      courseId: 'local_crs_math',
      courseName: 'IB Mathematics AA SL',
      courseColorIndex: 0,
      title: 'Chapter 5 Calculus Checkpoint',
      itemType: 'QUIZ',
      dueAtMillis: atOffsetFromToday(0, 11, 30, nowMs),
      isAllDay: false,
      pointsPossible: 20,
      score: 19,
      grade: '95%',
      descriptionPlain: 'In-class differentiation & tangent-normal quiz.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: true,
      canvasSubmitted: true,
      canvasGraded: true,
      canvasMissing: false,
      canvasLate: false,
      teacherCommentsJson: JSON.stringify([
        {
          authorName: 'Mr. Chen',
          comment: 'Very clean chain-rule work on Q4! Watch the sign on the final constant in Q5b.',
          createdAtMillis: nowMs - 2 * 3600_000
        }
      ]),
      syncedAtMillis: nowMs - 12 * 60_000
    },
    {
      docId: 'local_item_7',
      itemId: 'local_item_7',
      courseId: 'local_crs_phys',
      courseName: 'Physics Higher Level',
      courseColorIndex: 2,
      title: 'Midterm Waves & Optics Mock Exam',
      itemType: 'QUIZ',
      dueAtMillis: atOffsetFromToday(5, 10, 0, nowMs),
      isAllDay: false,
      pointsPossible: 60,
      descriptionPlain: 'Paper 1 & Paper 2 practice covering interference, diffraction gratings, and Doppler effect.',
      htmlUrl: 'https://hkaa.instructure.com',
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      syncedAtMillis: nowMs - 12 * 60_000
    }
  ];

  const announcements = [
    {
      docId: 'local_ann_1',
      announcementId: 'local_ann_1',
      courseId: 'local_crs_phys',
      courseName: 'Physics Higher Level',
      courseColorIndex: 2,
      title: 'Lab 2B open for extra pendulum measurements after school',
      messagePlain:
        'Hi everyone — Lab 2B will stay open today from 3:30 PM to 4:45 PM if you want to re-check any pendulum timing trials before tonight’s report deadline.',
      authorName: 'Dr. Patel',
      postedAtMillis: nowMs - 2 * 3600_000,
      read: false,
      htmlUrl: 'https://hkaa.instructure.com'
    },
    {
      docId: 'local_ann_2',
      announcementId: 'local_ann_2',
      courseId: 'local_crs_math',
      courseName: 'IB Mathematics AA SL',
      courseColorIndex: 0,
      title: 'Worked examples for Section 6.3 posted in Modules',
      messagePlain:
        'I uploaded three extra worked u-substitution solutions to Week 11 Modules. Review example #3 before attempting Problem Set 6 question 12.',
      authorName: 'Mr. Chen',
      postedAtMillis: nowMs - 18 * 3600_000,
      read: true,
      htmlUrl: 'https://hkaa.instructure.com'
    }
  ];

  const notes = [
    {
      docId: 'local_note_1',
      title: 'Bring graphing calculator & formula booklet to Math',
      body: 'Check battery level tonight and pack the IB AA formula booklet for Problem Set 6 review.',
      pinned: true,
      completed: false,
      colorIndex: 0,
      remindAtMillis: atOffsetFromToday(0, 20, 0, nowMs),
      reminderRecurrence: null,
      reminderStartMillis: null,
      reminderEndMillis: null,
      reminderMinuteOfDay: null,
      updatedAtMillis: nowMs - 3600_000
    },
    {
      docId: 'local_note_2',
      title: 'Daily 15-min Physics flashcards',
      body: 'Review SHM equations, wave superposition formulas, and uncertainty rules every morning.',
      pinned: false,
      completed: false,
      colorIndex: 2,
      remindAtMillis: atOffsetFromToday(0, 7, 30, nowMs),
      reminderRecurrence: 'DAILY',
      reminderStartMillis: atOffsetFromToday(0, 7, 30, nowMs),
      reminderEndMillis: atOffsetFromToday(14, 7, 30, nowMs),
      reminderMinuteOfDay: 7 * 60 + 30,
      updatedAtMillis: nowMs - 7200_000
    },
    {
      docId: 'local_note_3',
      title: 'Print Macbeth Act III quotes sheet',
      body: 'Highlight banquet scene motifs for Friday seminar discussion.',
      pinned: false,
      completed: false,
      colorIndex: 3,
      remindAtMillis: null,
      reminderRecurrence: null,
      reminderStartMillis: null,
      reminderEndMillis: null,
      reminderMinuteOfDay: null,
      updatedAtMillis: nowMs - 10800_000
    }
  ];

  return {
    version: 1,
    seededAtMillis: nowMs,
    profile: {
      userId: LOCAL_WORKSPACE_UID,
      displayName: 'Alex Student',
      email: 'Local Workspace (Saved on this device)',
      showCompletedInToday: true,
      morningSummaryEnabled: true,
      morningSummaryHour: 7,
      morningSummaryMinute: 30,
      assignmentRemindersEnabled: true,
      assignmentReminderLeadHours: 12,
      classRemindersEnabled: true
    },
    courses,
    classes,
    items,
    announcements,
    notes,
    hiddenDueCourseIds: [],
    excludedGradeCourseIds: []
  };
}

export function buildEmptyLocalWorkspace(nowMs = Date.now()) {
  return {
    version: 1,
    seededAtMillis: nowMs,
    profile: {
      userId: LOCAL_WORKSPACE_UID,
      displayName: 'DueToday Student',
      email: 'Local Workspace (Saved on this device)',
      showCompletedInToday: true,
      morningSummaryEnabled: false,
      morningSummaryHour: 7,
      morningSummaryMinute: 30,
      assignmentRemindersEnabled: true,
      assignmentReminderLeadHours: 12,
      classRemindersEnabled: false
    },
    courses: [],
    classes: [],
    items: [],
    announcements: [],
    notes: [],
    hiddenDueCourseIds: [],
    excludedGradeCourseIds: []
  };
}

export function isLocalWorkspaceSessionActive() {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalWorkspaceSessionActive(active) {
  try {
    if (active) {
      localStorage.setItem(ACTIVE_SESSION_KEY, '1');
    } else {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalWorkspaceData(nowMs = Date.now()) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.classes) && Array.isArray(parsed.notes)) {
        return {
          ...buildEmptyLocalWorkspace(nowMs),
          ...parsed,
          profile: {
            ...buildEmptyLocalWorkspace(nowMs).profile,
            ...(parsed.profile || {}),
            userId: LOCAL_WORKSPACE_UID
          }
        };
      }
    }
  } catch {
    // Fall back to fresh seed
  }
  const seeded = buildDefaultLocalSeed(nowMs);
  saveLocalWorkspaceData(seeded);
  return seeded;
}

export function saveLocalWorkspaceData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
  return data;
}

export function resetLocalWorkspaceData({ empty = false, nowMs = Date.now() } = {}) {
  const next = empty ? buildEmptyLocalWorkspace(nowMs) : buildDefaultLocalSeed(nowMs);
  return saveLocalWorkspaceData(next);
}

/**
 * Validates and normalizes an imported JSON backup file created by DueToday's Export My Data.
 */
export function parseImportedWorkspaceBackup(rawJsonText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawJsonText || ''));
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must be a valid DueToday JSON object.');
  }
  const courses = Array.isArray(parsed.courses) ? parsed.courses : [];
  const classes = Array.isArray(parsed.classes)
    ? parsed.classes
    : Array.isArray(parsed.classSchedule)
      ? parsed.classSchedule
      : [];
  const items = Array.isArray(parsed.items)
    ? parsed.items
    : Array.isArray(parsed.academicItems)
      ? parsed.academicItems
      : [];
  const notes = Array.isArray(parsed.notes)
    ? parsed.notes
    : Array.isArray(parsed.personalNotes)
      ? parsed.personalNotes
      : [];
  const announcements = Array.isArray(parsed.announcements) ? parsed.announcements : [];

  if (!courses.length && !classes.length && !items.length && !notes.length && !announcements.length) {
    throw new Error('This JSON file does not contain any DueToday courses, classes, deadlines, or notes.');
  }

  const mergedPrefs =
    parsed.preferences && typeof parsed.preferences === 'object'
      ? parsed.preferences
      : parsed.profile && typeof parsed.profile === 'object'
        ? parsed.profile
        : null;

  return {
    profile: parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : mergedPrefs,
    preferences: mergedPrefs,
    courses: courses.map((c, idx) => ({
      ...c,
      docId: String(c.docId || c.courseId || `imp_crs_${idx}`),
      courseId: String(c.courseId || c.docId || `imp_crs_${idx}`),
      name: String(c.name || 'Course').slice(0, 200)
    })),
    classes: classes.map((s, idx) => ({
      ...s,
      docId: String(s.docId || `imp_cls_${idx}_${Date.now()}`),
      className: String(s.className || 'Class').slice(0, 160),
      dayOfWeek: Math.max(1, Math.min(7, Number(s.dayOfWeek) || 1)),
      startMinuteOfDay: Math.max(0, Math.min(1435, Number(s.startMinuteOfDay) || 540)),
      endMinuteOfDay: Math.max(5, Math.min(1439, Number(s.endMinuteOfDay) || 600))
    })),
    items: items.map((it, idx) => ({
      ...it,
      docId: String(it.docId || it.itemId || `imp_item_${idx}_${Date.now()}`),
      itemId: String(it.itemId || it.docId || `imp_item_${idx}_${Date.now()}`),
      title: String(it.title || 'Untitled item').slice(0, 300)
    })),
    notes: notes.map((n, idx) => ({
      ...n,
      docId: String(n.docId || `imp_note_${idx}_${Date.now()}`),
      title: String(n.title || 'Untitled note').slice(0, 300)
    })),
    announcements: announcements.map((a, idx) => ({
      ...a,
      docId: String(a.docId || a.announcementId || `imp_ann_${idx}`),
      announcementId: String(a.announcementId || a.docId || `imp_ann_${idx}`)
    }))
  };
}
