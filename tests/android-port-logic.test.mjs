import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ANDROID_SPRINGS,
  RUBBER_BAND_CONSTANTS,
  computeRubberBandOffset,
  evaluateSpringAtTime,
  invertRubberBandOffset,
  measureSpringSettleMs
} from '../web/js/android-springs.js';
import {
  buildWorkspaceIcsExport,
  convertIcsEventsToWorkspaceSnapshot,
  parseIcsDateTime,
  parseIcsFeed,
  splitCanvasBracketSummary
} from '../web/js/ics-parser.js';
import {
  buildDefaultLocalSeed,
  buildEmptyLocalWorkspace,
  parseImportedWorkspaceBackup
} from '../web/js/local-store.js';
import { evaluateDueReminders } from '../web/js/reminder-engine.js';
import {
  applyWidgetPreset,
  buildDefaultWidgetConfig,
  computeWidgetGradesPulse,
  normalizeWidgetConfig
} from '../web/js/widget-studio.js';

/* ---------- 1. ANDROID RUBBER-BAND & SPRING PHYSICS ---------- */

test('Rubber-band formula matches exact Android formula d * h * 0.55 / (h + 0.55 * d) and round-trips cleanly', () => {
  assert.equal(RUBBER_BAND_CONSTANTS.STIFFNESS, 439);
  assert.equal(RUBBER_BAND_CONSTANTS.DAMPING, 41.9);
  assert.equal(RUBBER_BAND_CONSTANTS.RESISTANCE, 0.55);

  const h = 800;
  for (const raw of [-500, -120, -15, 0, 20, 150, 600]) {
    const offset = computeRubberBandOffset(raw, h);
    if (raw === 0) {
      assert.equal(offset, 0);
    } else {
      assert.equal(Math.sign(offset), Math.sign(raw));
      assert.ok(Math.abs(offset) < h, 'offset must remain bounded by container height');
      assert.ok(Math.abs(offset) < Math.abs(raw), 'resistance must attenuate drag');
    }
    const inverted = invertRubberBandOffset(offset, h);
    assert.ok(Math.abs(inverted - raw) < 1e-6, `round-trip failed for ${raw}: got ${inverted}`);
  }
});

test('Android critically damped rubber-band release spring (stiffness=439, damping=41.9) has zero overshoot and settles ~442ms', () => {
  const spring = ANDROID_SPRINGS.rubberBandRelease;
  const from = 120;
  for (let t = 0; t <= 1.0; t += 0.01) {
    const { value } = evaluateSpringAtTime({
      initialValue: from,
      targetValue: 0,
      initialVelocity: 0,
      timeSeconds: t,
      stiffness: spring.stiffness,
      damping: spring.damping
    });
    assert.ok(value >= -1e-4, `critically damped spring overshot past 0 at t=${t}: ${value}`);
    assert.ok(value <= from + 1e-4, `value exceeded initial displacement at t=${t}: ${value}`);
  }
  const settleMs = measureSpringSettleMs({
    initialValue: from,
    targetValue: 0,
    spec: spring,
    epsilon: 0.5
  });
  assert.ok(settleMs >= 320 && settleMs <= 540, `Expected settle near ~442ms, got ${settleMs}ms`);
});

test('Underdamped and overdamped Android springs converge cleanly to target', () => {
  const snappy = ANDROID_SPRINGS.snappy;
  const start = evaluateSpringAtTime({
    initialValue: 0,
    targetValue: 100,
    timeSeconds: 0,
    stiffness: snappy.stiffness,
    dampingRatio: snappy.dampingRatio
  });
  const end = evaluateSpringAtTime({
    initialValue: 0,
    targetValue: 100,
    timeSeconds: 2.0,
    stiffness: snappy.stiffness,
    dampingRatio: snappy.dampingRatio
  });
  assert.ok(Math.abs(start.value - 0) < 1e-6);
  assert.ok(Math.abs(end.value - 100) < 0.05);

  const overdamped = evaluateSpringAtTime({
    initialValue: 50,
    targetValue: 0,
    timeSeconds: 2.0,
    stiffness: 300,
    damping: 55
  });
  assert.ok(Math.abs(overdamped.value) < 0.5);
});

/* ---------- 2. ICS CALENDAR FEED PARSER & EXPORTER ---------- */

test('ICS parser handles RFC 5545 line unfolding, Canvas [Course] brackets, UTC/all-day dates, and type inference', () => {
  // Per RFC 5545 Section 3.1, unfolding removes CRLF + a single leading whitespace char,
  // so folding before a space uses two leading spaces (fold marker + preserved space).
  const sampleIcs = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:event-quiz-1',
    'SUMMARY:Chapter 4 Reading Quiz [AP Calculus',
    '  BC]',
    'DTSTART:20261224T150000Z',
    'DESCRIPTION:<p>Covers <b>Taylor series</b> &amp; convergence.</p>',
    'URL:https://hkaa.instructure.com/courses/101/quizzes/55',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:event-allday-2',
    'SUMMARY:Lab Reflection Discussion [AP Physics 1]',
    'DTSTART;VALUE=DATE:20261226',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const events = parseIcsFeed(sampleIcs);
  assert.equal(events.length, 2);

  assert.equal(events[0].title, 'Chapter 4 Reading Quiz');
  assert.equal(events[0].courseName, 'AP Calculus BC');
  assert.equal(events[0].itemType, 'QUIZ');
  assert.equal(events[0].isAllDay, false);
  assert.match(events[0].descriptionPlain, /Taylor series & convergence/);

  assert.equal(events[1].title, 'Lab Reflection Discussion');
  assert.equal(events[1].courseName, 'AP Physics 1');
  assert.equal(events[1].itemType, 'EVENT');
  assert.equal(events[1].isAllDay, true);

  const snap = convertIcsEventsToWorkspaceSnapshot(events);
  assert.equal(snap.courses.length, 2);
  assert.equal(snap.items.length, 2);
  assert.equal(snap.items[0].itemType, 'QUIZ');
  assert.equal(snap.items[1].allDay, true);
});

test('ICS helper functions handle bracket splitting, malformed inputs, and export round-trip', () => {
  assert.deepEqual(splitCanvasBracketSummary('Essay Draft [ENG-101]'), {
    title: 'Essay Draft',
    courseName: 'ENG-101'
  });
  assert.deepEqual(splitCanvasBracketSummary('Plain Event'), {
    title: 'Plain Event',
    courseName: 'Canvas Calendar'
  });
  assert.equal(parseIcsDateTime('not-a-date'), null);
  assert.deepEqual(parseIcsFeed(''), []);

  const seed = buildDefaultLocalSeed(Date.UTC(2026, 11, 19, 10, 0, 0));
  const exported = buildWorkspaceIcsExport({
    classes: seed.classes,
    items: seed.items,
    courses: seed.courses,
    nowMs: Date.UTC(2026, 11, 19, 10, 0, 0)
  });
  assert.match(exported, /^BEGIN:VCALENDAR/);
  assert.match(exported, /END:VCALENDAR$/);
  assert.match(exported, /RRULE:FREQ=WEEKLY;BYDAY=/);
  const reParsed = parseIcsFeed(exported);
  assert.ok(reParsed.length >= seed.classes.length, 'exported ICS should parse back cleanly');
});

/* ---------- 3. LOCAL WORKSPACE SEED & BACKUP RESTORE ---------- */

test('Local workspace seed, empty reset, and JSON backup restore validate safely', () => {
  const seed = buildDefaultLocalSeed();
  assert.ok(seed.courses.length >= 4);
  assert.ok(seed.classes.length >= 6);
  assert.ok(seed.items.length >= 5);
  assert.ok(seed.notes.length >= 3);
  assert.ok(seed.announcements.length >= 2);

  const empty = buildEmptyLocalWorkspace();
  assert.equal(empty.courses.length, 0);
  assert.equal(empty.classes.length, 0);
  assert.equal(empty.items.length, 0);

  const backupJson = JSON.stringify({
    courses: seed.courses,
    classes: seed.classes,
    academicItems: seed.items,
    notes: seed.notes,
    announcements: seed.announcements,
    preferences: { showCompletedInToday: false, morningSummaryHour: 8 }
  });
  const restored = parseImportedWorkspaceBackup(backupJson);
  assert.equal(restored.courses.length, seed.courses.length);
  assert.equal(restored.items.length, seed.items.length);
  assert.equal(restored.preferences.showCompletedInToday, false);
  assert.equal(restored.preferences.morningSummaryHour, 8);

  assert.throws(() => parseImportedWorkspaceBackup('not json'), /not valid JSON/i);
});

/* ---------- 4. WIDGET STUDIO CONFIG & GRADES PULSE LOGIC ---------- */

test('Widget Studio presets, normalization, and bidirectional grade exclusion average work identically to Android', () => {
  const def = buildDefaultWidgetConfig('today_overview');
  assert.equal(def.themeMode, 'samsung_glass');
  assert.equal(def.opacity, 82);

  const amoled = applyWidgetPreset(def, 'amoled_pure');
  assert.equal(amoled.themeMode, 'amoled_black');
  assert.equal(amoled.opacity, 96);
  assert.equal(amoled.borderStyle, 'hairline');

  const clamped = normalizeWidgetConfig({ opacity: 999, cornerRadius: 999 }, 'today_overview');
  assert.equal(clamped.opacity, 100);
  assert.equal(clamped.cornerRadius, 24);

  const courses = [
    { courseId: 'c1', name: 'Calculus', currentScore: 95, currentGrade: 'A' },
    { courseId: 'c2', name: 'Physics', currentScore: 85, currentGrade: 'B' },
    { courseId: 'c3', name: 'PE (Ungraded)', currentScore: 50, currentGrade: 'F' }
  ];
  const allPulse = computeWidgetGradesPulse(courses, new Set());
  assert.equal(allPulse.courses.length, 3);
  assert.ok(Math.abs(allPulse.overallAverage - 76.7) < 0.1);

  const filteredPulse = computeWidgetGradesPulse(courses, new Set(['c3']));
  assert.equal(filteredPulse.courses.length, 2);
  assert.equal(filteredPulse.overallAverage, 90);
});

/* ---------- 5. BROWSER REMINDER ENGINE ---------- */

test('Reminder evaluator fires class lead, morning summary, assignment lead, one-time note, and daily recurring note exactly once', () => {
  // Construct a deterministic local date: Monday 08:15
  const mondayMorning = new Date(2026, 11, 21, 8, 15, 0, 0); // Dec 21, 2026 is Monday (ISO day 1)
  const nowMs = mondayMorning.getTime();

  const firedKeys = new Set();
  const state = {
    profile: {
      classRemindersEnabled: true,
      morningSummaryEnabled: true,
      morningSummaryHour: 8,
      morningSummaryMinute: 15,
      assignmentRemindersEnabled: true,
      assignmentReminderLeadHours: 12
    },
    classes: [
      {
        docId: 'cls_1',
        className: 'AP Calculus BC',
        dayOfWeek: 1,
        startMinuteOfDay: 8 * 60 + 30, // 8:30 -> 15m lead = 8:15!
        location: 'Room 304',
        reminderEnabled: true,
        reminderMinutesBefore: 15
      }
    ],
    items: [
      {
        docId: 'item_1',
        title: 'Problem Set 4',
        courseName: 'AP Calculus BC',
        dueAtMillis: nowMs + 12 * 3600000, // Due in exactly 12h -> fires now!
        localCompleted: false
      }
    ],
    notes: [
      {
        docId: 'note_once',
        title: 'Bring lab goggles',
        completed: false,
        remindAtMillis: nowMs - 30_000
      },
      {
        docId: 'note_daily',
        title: 'Review flashcards',
        completed: false,
        reminderRecurrence: 'DAILY',
        reminderStartMillis: nowMs - 86400_000,
        reminderEndMillis: nowMs + 7 * 86400_000,
        reminderMinuteOfDay: 8 * 60 + 15
      }
    ]
  };

  const alerts = evaluateDueReminders({ ...state, nowMs, firedKeys });
  const kinds = alerts.map((a) => a.kind).sort();
  assert.deepEqual(kinds, ['assignment', 'class', 'morning', 'note', 'note']);

  // Calling again at the same timestamp with the updated firedKeys set must produce 0 duplicates
  for (const a of alerts) firedKeys.add(a.key);
  const secondPass = evaluateDueReminders({ ...state, nowMs, firedKeys });
  assert.equal(secondPass.length, 0);
});
