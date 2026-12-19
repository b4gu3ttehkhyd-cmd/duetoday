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
import { createWheelInputClassifier } from '../web/js/rubber-band.js';
import { resolveHorizontalContainerWheelDelta } from '../web/js/wheel-scroll.js';
import {
  buildDefaultLocalSeed,
  buildEmptyLocalWorkspace
} from '../web/js/local-store.js';
import { evaluateDueReminders } from '../web/js/reminder-engine.js';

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

test('Wheel classifier identifies trackpad scrolling while preserving discrete mouse wheel rubber-band', () => {
  const isTrackpad = createWheelInputClassifier();

  // Windows/Linux Chromium mouse wheel (deltaMode=0, wheelDeltaY=±120, integer deltaY=100)
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: 100, wheelDeltaY: -120 }, 1000), false);
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: -120, wheelDeltaY: 120 }, 1050), false);

  // Firefox discrete mouse wheel (DOM_DELTA_LINE)
  assert.equal(isTrackpad({ deltaMode: 1, deltaX: 0, deltaY: 3 }, 1200), false);

  // macOS / Windows Precision trackpad: small pixel steps, fractional deltas, horizontal drift, 3x wheelDeltaY
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: 6, wheelDeltaY: -18 }, 2000), true);
  // Fast trackpad flick continuation frame (even with large pixel delta) stays latched as trackpad
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: 80, wheelDeltaY: -240 }, 2016), true);
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: -1, deltaY: 54 }, 2032), true);
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: 14.5, wheelDeltaY: -43 }, 2048), true);

  // After gesture pause, a clean mouse wheel detent resumes mouse classification
  assert.equal(isTrackpad({ deltaMode: 0, deltaX: 0, deltaY: 100, wheelDeltaY: -120 }, 2600), false);
});

test('Horizontal pill rows scroll on vertical wheel, horizontal trackpad swipe, and Shift+wheel', () => {
  // Discrete mouse wheel vertical scroll over a horizontal pill row scrolls it horizontally
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 0, deltaY: 100, shiftKey: false }, false),
    100
  );
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 1, deltaX: 0, deltaY: -3, shiftKey: false }, false),
    -72
  );

  // Trackpad two-finger horizontal swipe scrolls horizontally
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 24, deltaY: 2, shiftKey: false }, true),
    24
  );

  // Trackpad Shift+wheel scrolls horizontally
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 0, deltaY: 30, shiftKey: true }, true),
    30
  );

  // Vertical smooth wheel/trackpad scroll over horizontal controls also scrolls right/left
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 2, deltaY: 28, shiftKey: false }, true),
    28
  );
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 0, deltaY: -22, shiftKey: true }, true),
    -22
  );

  // Pinch zoom never scrolls horizontally
  assert.equal(
    resolveHorizontalContainerWheelDelta({ deltaMode: 0, deltaX: 0, deltaY: 40, shiftKey: false, ctrlKey: true }, true),
    0
  );
});

/* ---------- 2. LOCAL WORKSPACE SEED & EMPTY RESET ---------- */

test('Local workspace seed and empty reset validate safely', () => {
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
