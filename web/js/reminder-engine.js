/**
 * Browser-Native Reminder Scheduler for DueToday Web.
 *
 * Mirrors Android's ClassReminderScheduler & NoteReminderReceiver using the Web Notifications API
 * while the app tab is open, with a graceful in-app toast callback when notifications are
 * unavailable or blocked.
 */
import { isDailyRecurringNote, resolveMinuteOfDay } from './note-reminder.js?v=2';
import { currentIsoDayOfWeek, formatMinuteOfDay, isItemDone } from './formatters.js?v=34';

const FIRED_STORAGE_KEY = 'duetoday_fired_reminders_v1';

function loadFiredSet() {
  try {
    const raw = sessionStorage.getItem(FIRED_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveFiredSet(set) {
  try {
    sessionStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-120)));
  } catch {
    // Ignore storage issues
  }
}

export function fireBrowserNotification({ title, body, tag, onFallbackToast }) {
  const safeTitle = String(title || 'DueToday Reminder');
  const safeBody = String(body || '');
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(safeTitle, {
        body: safeBody,
        tag: tag || `duetoday_${Date.now()}`,
        icon: './icons/icon-192.png'
      });
      return { delivered: true, channel: 'notification' };
    } catch {
      // Fall through to in-app toast
    }
  }
  if (typeof onFallbackToast === 'function') {
    onFallbackToast(`${safeTitle}${safeBody ? ` — ${safeBody}` : ''}`);
  }
  return { delivered: true, channel: 'toast' };
}

/**
 * Evaluates due class, assignment, morning summary, and note reminders at `nowMs`.
 * Pure evaluation helper (returns list of reminders ready to fire) so it can be unit-tested.
 */
export function evaluateDueReminders({
  profile = {},
  classes = [],
  items = [],
  notes = [],
  firedKeys = new Set(),
  nowMs = Date.now()
}) {
  const due = [];
  const d = new Date(nowMs);
  const dateKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const todayIso = currentIsoDayOfWeek(nowMs);
  const nowMin = d.getHours() * 60 + d.getMinutes();

  // 1. Class reminders
  if (profile.classRemindersEnabled) {
    for (const cls of classes || []) {
      if (!cls.reminderEnabled) continue;
      if (Number(cls.dayOfWeek) !== todayIso) continue;
      const startMin = Number(cls.startMinuteOfDay);
      const lead = Math.max(1, Number(cls.reminderMinutesBefore) || 15);
      const triggerMin = startMin - lead;
      const key = `cls:${cls.docId || cls.className}:${dateKey}:${triggerMin}`;
      if (!firedKeys.has(key) && nowMin >= triggerMin && nowMin < startMin && nowMin - triggerMin <= 2) {
        due.push({
          key,
          kind: 'class',
          title: `${cls.className || 'Class'} starts in ${Math.max(1, startMin - nowMin)}m`,
          body: `${formatMinuteOfDay(startMin)}${cls.location ? ` · ${cls.location}` : ''}`
        });
      }
    }
  }

  // 2. Morning summary
  if (profile.morningSummaryEnabled) {
    const mHour = Number.isFinite(Number(profile.morningSummaryHour)) ? Number(profile.morningSummaryHour) : 7;
    const mMin = Number.isFinite(Number(profile.morningSummaryMinute)) ? Number(profile.morningSummaryMinute) : 30;
    const summaryMin = mHour * 60 + mMin;
    const key = `morning:${dateKey}:${summaryMin}`;
    if (!firedKeys.has(key) && nowMin >= summaryMin && nowMin - summaryMin <= 1) {
      const todayClassCount = (classes || []).filter((c) => Number(c.dayOfWeek) === todayIso).length;
      const openCount = (items || []).filter((it) => !isItemDone(it)).length;
      due.push({
        key,
        kind: 'morning',
        title: 'Good morning from DueToday',
        body: `${todayClassCount} ${todayClassCount === 1 ? 'class' : 'classes'} today · ${openCount} open ${openCount === 1 ? 'deadline' : 'deadlines'}.`
      });
    }
  }

  // 3. Assignment deadline lead reminders
  if (profile.assignmentRemindersEnabled !== false) {
    const leadHours = Math.max(1, Number(profile.assignmentReminderLeadHours) || 12);
    const leadMs = leadHours * 3600_000;
    for (const it of items || []) {
      if (isItemDone(it) || !it.dueAtMillis) continue;
      const diff = Number(it.dueAtMillis) - nowMs;
      const key = `item:${it.docId || it.itemId}:${leadHours}h`;
      if (!firedKeys.has(key) && diff > 0 && diff <= leadMs && diff >= leadMs - 120_000) {
        due.push({
          key,
          kind: 'assignment',
          title: `Due in ${leadHours}h: ${it.title || 'Assignment'}`,
          body: it.courseName || 'Canvas Deadline'
        });
      }
    }
  }

  // 4. Personal note reminders (one-time & daily recurring)
  for (const n of notes || []) {
    if (n.completed) continue;
    if (isDailyRecurringNote(n)) {
      const minuteOfDay = resolveMinuteOfDay(n.remindAtMillis, n.reminderStartMillis, n.reminderMinuteOfDay);
      if (minuteOfDay == null) continue;
      if (n.reminderStartMillis && nowMs < Number(n.reminderStartMillis) - 86400_000) continue;
      if (n.reminderEndMillis && nowMs > Number(n.reminderEndMillis) + 86400_000) continue;
      const key = `note_daily:${n.docId}:${dateKey}:${minuteOfDay}`;
      if (!firedKeys.has(key) && nowMin >= minuteOfDay && nowMin - minuteOfDay <= 1) {
        due.push({
          key,
          kind: 'note',
          title: `Daily Reminder: ${n.title || 'Note'}`,
          body: (n.body || '').slice(0, 120)
        });
      }
    } else if (n.remindAtMillis) {
      const diff = nowMs - Number(n.remindAtMillis);
      const key = `note_once:${n.docId}:${n.remindAtMillis}`;
      if (!firedKeys.has(key) && diff >= 0 && diff <= 120_000) {
        due.push({
          key,
          kind: 'note',
          title: `Note Reminder: ${n.title || 'Note'}`,
          body: (n.body || '').slice(0, 120)
        });
      }
    }
  }

  return due;
}

export function createBrowserReminderScheduler({ getSnapshot, onFallbackToast }) {
  let timerId = null;
  const firedKeys = loadFiredSet();

  const checkNow = () => {
    const snap = typeof getSnapshot === 'function' ? getSnapshot() : null;
    if (!snap) return;
    const due = evaluateDueReminders({
      profile: snap.profile || {},
      classes: snap.classes || [],
      items: snap.items || [],
      notes: snap.notes || [],
      firedKeys,
      nowMs: Date.now()
    });
    if (!due.length) return;
    for (const r of due) {
      firedKeys.add(r.key);
      fireBrowserNotification({
        title: r.title,
        body: r.body,
        tag: r.key,
        onFallbackToast
      });
    }
    saveFiredSet(firedKeys);
  };

  return {
    start() {
      if (timerId) return;
      checkNow();
      timerId = setInterval(checkNow, 30_000);
    },
    stop() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    },
    checkNow
  };
}
