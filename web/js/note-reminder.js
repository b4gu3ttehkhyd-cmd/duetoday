import {
  formatFullDueDateTime,
  formatMinuteOfDay,
  startOfDayMillis
} from './formatters.js?v=33';

export const RECURRENCE_NONE = 'NONE';
export const RECURRENCE_DAILY = 'DAILY';

const MONTH_MAP = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export function isDailyRecurrence(recurrence) {
  return typeof recurrence === 'string' && recurrence.trim().toUpperCase() === RECURRENCE_DAILY;
}

export function normalizeRecurrenceOrNull(recurrence) {
  return isDailyRecurrence(recurrence) ? RECURRENCE_DAILY : null;
}

export function isDailyRecurringNote(note) {
  if (!note) return false;
  return isDailyRecurrence(note.reminderRecurrence) &&
    (note.reminderMinuteOfDay != null || note.remindAtMillis != null || note.reminderStartMillis != null);
}

export function resolveMinuteOfDay(remindAtMillis, startMillis, minuteOfDay) {
  if (minuteOfDay != null && !Number.isNaN(Number(minuteOfDay))) {
    return Math.max(0, Math.min(1439, Math.round(Number(minuteOfDay))));
  }
  const anchor = startMillis ?? remindAtMillis;
  if (anchor == null || Number.isNaN(Number(anchor))) return null;
  const d = new Date(Number(anchor));
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}

export function combineDateAndMinute(dateMillis, minuteOfDay) {
  const safeMinute = Math.max(0, Math.min(1439, Math.round(Number(minuteOfDay) || 0)));
  const d = new Date(dateMillis);
  d.setHours(Math.floor(safeMinute / 60), safeMinute % 60, 0, 0);
  return d.getTime();
}

export function computeNextTriggerMillis(
  { remindAtMillis = null, recurrence = null, startMillis = null, endMillis = null, minuteOfDay = null, completed = false } = {},
  nowMillis = Date.now()
) {
  if (completed) return null;
  if (!isDailyRecurrence(recurrence)) {
    if (remindAtMillis == null) return null;
    const ms = Number(remindAtMillis);
    return !Number.isNaN(ms) && ms > nowMillis + 5000 ? ms : null;
  }

  const resolvedMinute = resolveMinuteOfDay(remindAtMillis, startMillis, minuteOfDay);
  if (resolvedMinute == null) return null;

  const firstAnchor = startMillis ?? remindAtMillis ?? nowMillis;
  const firstTrigger = combineDateAndMinute(firstAnchor, resolvedMinute);
  const lastTrigger = endMillis != null && !Number.isNaN(Number(endMillis))
    ? combineDateAndMinute(Number(endMillis), resolvedMinute)
    : null;

  if (lastTrigger != null && lastTrigger < firstTrigger) {
    return null;
  }

  const threshold = nowMillis + 5000;
  if (firstTrigger > threshold) {
    return lastTrigger != null && firstTrigger > lastTrigger ? null : firstTrigger;
  }

  const candidateDate = new Date(combineDateAndMinute(nowMillis, resolvedMinute));
  if (candidateDate.getTime() <= threshold) {
    candidateDate.setDate(candidateDate.getDate() + 1);
  }
  const candidateMillis = candidateDate.getTime();
  if (candidateMillis < firstTrigger) {
    return lastTrigger != null && firstTrigger > lastTrigger ? null : firstTrigger;
  }
  return lastTrigger != null && candidateMillis > lastTrigger ? null : candidateMillis;
}

export function isNoteReminderPast(note, nowMillis = Date.now()) {
  if (!note || note.completed) return false;
  if (isDailyRecurringNote(note)) {
    const resolvedMinute = resolveMinuteOfDay(
      note.remindAtMillis,
      note.reminderStartMillis,
      note.reminderMinuteOfDay
    );
    if (resolvedMinute == null) return false;
    if (note.reminderEndMillis == null) return false;
    const finalTrigger = combineDateAndMinute(Number(note.reminderEndMillis), resolvedMinute);
    return finalTrigger < nowMillis;
  }
  if (note.remindAtMillis == null) return false;
  return Number(note.remindAtMillis) < nowMillis;
}

export function effectiveDisplayTriggerMillis(note, nowMillis = Date.now()) {
  if (!note) return null;
  if (!isDailyRecurringNote(note)) {
    return note.remindAtMillis != null ? Number(note.remindAtMillis) : null;
  }
  const next = computeNextTriggerMillis(
    {
      remindAtMillis: note.remindAtMillis,
      recurrence: note.reminderRecurrence,
      startMillis: note.reminderStartMillis,
      endMillis: note.reminderEndMillis,
      minuteOfDay: note.reminderMinuteOfDay,
      completed: false
    },
    nowMillis
  );
  if (next != null) return next;
  const resolvedMinute = resolveMinuteOfDay(note.remindAtMillis, note.reminderStartMillis, note.reminderMinuteOfDay);
  if (resolvedMinute != null && note.reminderEndMillis != null) {
    return combineDateAndMinute(Number(note.reminderEndMillis), resolvedMinute);
  }
  return note.remindAtMillis ?? note.reminderStartMillis ?? null;
}

export function formatDateShort(millis, nowMillis = Date.now()) {
  const target = new Date(millis);
  const now = new Date(nowMillis);
  if (Number.isNaN(target.getTime())) return '';
  const base = `${MONTH_SHORT_NAMES[target.getMonth()]} ${target.getDate()}`;
  return target.getFullYear() === now.getFullYear() ? base : `${base}, ${target.getFullYear()}`;
}

export function formatScheduleSummary(
  { remindAtMillis = null, recurrence = null, startMillis = null, endMillis = null, minuteOfDay = null } = {},
  nowMillis = Date.now()
) {
  if (isDailyRecurrence(recurrence)) {
    const resolvedMinute = resolveMinuteOfDay(remindAtMillis, startMillis, minuteOfDay);
    if (resolvedMinute == null) return null;
    const timeText = formatMinuteOfDay(resolvedMinute);
    const startAnchor = startMillis ?? remindAtMillis;
    const endAnchor = endMillis;
    if (startAnchor != null && endAnchor != null) {
      const startDay = startOfDayMillis(startAnchor);
      const endDay = startOfDayMillis(endAnchor);
      const startLabel = formatDateShort(startAnchor, nowMillis);
      const endLabel = formatDateShort(endAnchor, nowMillis);
      return startDay === endDay
        ? `Daily ${timeText} • ${startLabel}`
        : `Every day ${timeText} • ${startLabel} – ${endLabel}`;
    }
    if (startAnchor != null) {
      const todayStart = startOfDayMillis(nowMillis);
      const startDay = startOfDayMillis(startAnchor);
      return startDay > todayStart
        ? `Every day ${timeText} • From ${formatDateShort(startAnchor, nowMillis)}`
        : `Every day at ${timeText}`;
    }
    return `Every day at ${timeText}`;
  }
  if (remindAtMillis == null) return null;
  return formatFullDueDateTime(Number(remindAtMillis), false);
}

export function formatNoteScheduleSummary(note, nowMillis = Date.now()) {
  if (!note) return null;
  return formatScheduleSummary(
    {
      remindAtMillis: note.remindAtMillis,
      recurrence: note.reminderRecurrence,
      startMillis: note.reminderStartMillis,
      endMillis: note.reminderEndMillis,
      minuteOfDay: note.reminderMinuteOfDay
    },
    nowMillis
  );
}

/**
 * Parses natural-language reminder phrases such as:
 * - "remind me at jan 1 to jan 12 every 7am"
 * - "jan 1 - jan 12 every day 7:30 am"
 * - "dec 20 through jan 5 at 8pm"
 * - "every day at 7am"
 * - "tomorrow 8:30am"
 * - "in 2 hours"
 */
export function parseNaturalReminderPhrase(input, nowMillis = Date.now()) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  const hasRecurringWord = /\b(every|daily|everyday|each\s+day|each\s+morning|each\s+evening|each\s+night)\b/.test(lower);

  // 1. Relative offset like "in 2 hours", "in 45 mins"
  const relMatch = lower.match(/\bin\s+(\d{1,3})\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b/);
  if (relMatch && !hasRecurringWord) {
    const amount = Math.max(1, Number(relMatch[1]) || 1);
    const unit = relMatch[2];
    const target = new Date(nowMillis);
    if (unit.startsWith('m')) {
      target.setMinutes(target.getMinutes() + amount);
    } else if (unit.startsWith('h')) {
      target.setHours(target.getHours() + amount);
    } else {
      target.setDate(target.getDate() + amount);
    }
    target.setSeconds(0, 0);
    const targetMillis = target.getTime();
    const minute = target.getHours() * 60 + target.getMinutes();
    return {
      remindAtMillis: targetMillis,
      recurrence: null,
      startMillis: null,
      endMillis: null,
      minuteOfDay: minute,
      previewLabel: formatFullDueDateTime(targetMillis, false)
    };
  }

  // 2. Extract time expression and strip it before scanning for dates
  let hour = null;
  let minute = null;
  let textWithoutTime = lower;

  const amPmMatch = textWithoutTime.match(/\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b/);
  if (amPmMatch && amPmMatch.index != null) {
    const rawHour = Number(amPmMatch[1]);
    const rawMin = amPmMatch[2] != null ? Number(amPmMatch[2]) : 0;
    const amPm = amPmMatch[3].replace(/\./g, '');
    if (rawHour >= 1 && rawHour <= 12) {
      hour = amPm.startsWith('a')
        ? (rawHour === 12 ? 0 : rawHour)
        : (rawHour === 12 ? 12 : rawHour + 12);
      minute = rawMin;
      textWithoutTime =
        textWithoutTime.slice(0, amPmMatch.index) +
        ' ' +
        textWithoutTime.slice(amPmMatch.index + amPmMatch[0].length);
    }
  }

  if (hour == null) {
    const cMatch = textWithoutTime.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (cMatch && cMatch.index != null) {
      hour = Number(cMatch[1]);
      minute = Number(cMatch[2]);
      textWithoutTime =
        textWithoutTime.slice(0, cMatch.index) +
        ' ' +
        textWithoutTime.slice(cMatch.index + cMatch[0].length);
    }
  }

  if (hour == null) {
    if (/\bnoon\b/.test(textWithoutTime)) {
      hour = 12; minute = 0;
    } else if (/\bmidnight\b/.test(textWithoutTime)) {
      hour = 0; minute = 0;
    } else if (/\bmorning\b/.test(textWithoutTime)) {
      hour = 8; minute = 0;
    } else if (/\bafternoon\b/.test(textWithoutTime)) {
      hour = 14; minute = 0;
    } else if (/\b(tonight|evening)\b/.test(textWithoutTime)) {
      hour = 19; minute = 0;
    } else if (/\bnight\b/.test(textWithoutTime)) {
      hour = 21; minute = 0;
    }
  }

  const explicitTimeFound = hour != null;
  const nowDate = new Date(nowMillis);
  const dateTokens = extractDateTokens(textWithoutTime, nowDate);
  if (!explicitTimeFound && dateTokens.length === 0 && !hasRecurringWord) {
    return null;
  }

  const resolvedHour = Math.max(0, Math.min(23, hour ?? 9));
  const resolvedMin = Math.max(0, Math.min(59, minute ?? 0));
  const minuteOfDay = resolvedHour * 60 + resolvedMin;
  const isDaily = hasRecurringWord || dateTokens.length >= 2;

  if (isDaily) {
    const startToken = dateTokens[0] || null;
    const endToken = dateTokens[1] || null;

    const startMillis = startToken
      ? resolveStartDateMillis(startToken, resolvedHour, resolvedMin, nowMillis)
      : combineDateAndMinute(nowMillis, minuteOfDay);

    const endMillis = endToken
      ? resolveEndDateMillis(endToken, startMillis, resolvedHour, resolvedMin)
      : null;

    const nextTrigger = computeNextTriggerMillis(
      {
        remindAtMillis: startMillis,
        recurrence: RECURRENCE_DAILY,
        startMillis,
        endMillis,
        minuteOfDay
      },
      nowMillis
    ) ?? startMillis;

    const preview = formatScheduleSummary(
      {
        remindAtMillis: nextTrigger,
        recurrence: RECURRENCE_DAILY,
        startMillis,
        endMillis,
        minuteOfDay
      },
      nowMillis
    ) || formatMinuteOfDay(minuteOfDay);

    return {
      remindAtMillis: nextTrigger,
      recurrence: RECURRENCE_DAILY,
      startMillis,
      endMillis,
      minuteOfDay,
      previewLabel: preview
    };
  }

  const singleDate = dateTokens[0] || null;
  let triggerMillis;
  if (singleDate) {
    triggerMillis = singleDate.fromRelativeDay
      ? buildLocalDateMillis(singleDate.year, singleDate.monthZeroBased, singleDate.dayOfMonth, resolvedHour, resolvedMin)
      : resolveStartDateMillis(singleDate, resolvedHour, resolvedMin, nowMillis);
  } else {
    const candidate = combineDateAndMinute(nowMillis, minuteOfDay);
    if (candidate <= nowMillis + 60000) {
      const nextDay = new Date(candidate);
      nextDay.setDate(nextDay.getDate() + 1);
      triggerMillis = nextDay.getTime();
    } else {
      triggerMillis = candidate;
    }
  }

  return {
    remindAtMillis: triggerMillis,
    recurrence: null,
    startMillis: null,
    endMillis: null,
    minuteOfDay,
    previewLabel: formatFullDueDateTime(triggerMillis, false)
  };
}

function extractDateTokens(text, nowDate) {
  const tokens = [];
  const usedRanges = [];
  const overlaps = (start, end) => usedRanges.some((r) => start < r[1] && end > r[0]);
  const monthNamesAlternation = Object.keys(MONTH_MAP).join('|');

  // Pattern 1: "jan 1", "january 12, 2027", "jan. 1st"
  const monthDayRegex = new RegExp(
    `\\b(${monthNamesAlternation})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`,
    'g'
  );
  for (const m of text.matchAll(monthDayRegex)) {
    const month = MONTH_MAP[m[1]];
    const day = Number(m[2]);
    if (month == null || Number.isNaN(day) || day < 1 || day > 31) continue;
    const explicitYear = m[3] ? Number(m[3]) : null;
    const s = m.index ?? 0;
    const e = s + m[0].length;
    if (!overlaps(s, e)) {
      usedRanges.push([s, e]);
      tokens.push({
        startIndex: s,
        endIndex: e,
        year: explicitYear ?? nowDate.getFullYear(),
        monthZeroBased: month,
        dayOfMonth: day,
        explicitYear: explicitYear != null,
        fromRelativeDay: false
      });
    }
  }

  // Pattern 2: "1st of jan", "12 jan 2027"
  const dayMonthRegex = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthNamesAlternation})\\.?(?:\\s*,?\\s*(\\d{4}))?\\b`,
    'g'
  );
  for (const m of text.matchAll(dayMonthRegex)) {
    const day = Number(m[1]);
    const month = MONTH_MAP[m[2]];
    if (month == null || Number.isNaN(day) || day < 1 || day > 31) continue;
    const explicitYear = m[3] ? Number(m[3]) : null;
    const s = m.index ?? 0;
    const e = s + m[0].length;
    if (!overlaps(s, e)) {
      usedRanges.push([s, e]);
      tokens.push({
        startIndex: s,
        endIndex: e,
        year: explicitYear ?? nowDate.getFullYear(),
        monthZeroBased: month,
        dayOfMonth: day,
        explicitYear: explicitYear != null,
        fromRelativeDay: false
      });
    }
  }

  // Pattern 3: Numeric "1/1", "1/12/2027", "01-12"
  const numericRegex = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/g;
  for (const m of text.matchAll(numericRegex)) {
    const monthNum = Number(m[1]);
    const day = Number(m[2]);
    if (Number.isNaN(monthNum) || Number.isNaN(day) || monthNum < 1 || monthNum > 12 || day < 1 || day > 31) continue;
    let explicitYear = m[3] ? Number(m[3]) : null;
    if (explicitYear != null && explicitYear < 100) explicitYear += 2000;
    const s = m.index ?? 0;
    const e = s + m[0].length;
    if (!overlaps(s, e)) {
      usedRanges.push([s, e]);
      tokens.push({
        startIndex: s,
        endIndex: e,
        year: explicitYear ?? nowDate.getFullYear(),
        monthZeroBased: monthNum - 1,
        dayOfMonth: day,
        explicitYear: explicitYear != null,
        fromRelativeDay: false
      });
    }
  }

  // Pattern 4: Relative day keywords ("today", "tomorrow", "tonight")
  const relDayRegex = /\b(today|tomorrow|tonight)\b/g;
  for (const m of text.matchAll(relDayRegex)) {
    const word = m[1];
    const s = m.index ?? 0;
    const e = s + m[0].length;
    if (!overlaps(s, e)) {
      usedRanges.push([s, e]);
      const d = new Date(nowDate.getTime());
      if (word === 'tomorrow') {
        d.setDate(d.getDate() + 1);
      }
      tokens.push({
        startIndex: s,
        endIndex: e,
        year: d.getFullYear(),
        monthZeroBased: d.getMonth(),
        dayOfMonth: d.getDate(),
        explicitYear: true,
        fromRelativeDay: true
      });
    }
  }

  return tokens.sort((a, b) => a.startIndex - b.startIndex);
}

function resolveStartDateMillis(token, hour, minute, nowMillis) {
  let yr = token.year;
  let candidate = buildLocalDateMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute);
  if (!token.explicitYear) {
    const oneDayAgo = startOfDayMillis(nowMillis) - 86400000;
    if (candidate < oneDayAgo) {
      yr += 1;
      candidate = buildLocalDateMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute);
    }
  }
  return candidate;
}

function resolveEndDateMillis(token, startMillis, hour, minute) {
  const startDate = new Date(startMillis);
  let yr = token.explicitYear ? token.year : startDate.getFullYear();
  let candidate = buildLocalDateMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute);
  if (!token.explicitYear && candidate < startMillis) {
    yr += 1;
    candidate = buildLocalDateMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute);
  }
  return Math.max(candidate, startMillis);
}

function buildLocalDateMillis(year, monthZeroBased, dayOfMonth, hour, minute) {
  const maxDaysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const safeDay = Math.min(dayOfMonth, maxDaysInMonth);
  const d = new Date(year, monthZeroBased, safeDay, hour, minute, 0, 0);
  return d.getTime();
}

export function toDateInputValue(epochMillis) {
  if (epochMillis == null || Number.isNaN(Number(epochMillis))) return '';
  const d = new Date(Number(epochMillis));
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTimeInputValue(minuteOfDay) {
  const safe = Math.max(0, Math.min(1439, Math.round(Number(minuteOfDay) || 0)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const MIN_REMINDER_YEAR = 2000;
export const MAX_REMINDER_YEAR = 2100;

export function parseDateInputValue(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return null;
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  if (
    !Number.isInteger(y) ||
    !Number.isInteger(m) ||
    !Number.isInteger(d) ||
    y < MIN_REMINDER_YEAR ||
    y > MAX_REMINDER_YEAR ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > 31
  ) {
    return null;
  }
  const date = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date.getTime();
}

export function parseTimeInputValue(timeStr, fallback = 540) {
  if (typeof timeStr !== 'string' || !/^\d{1,2}:\d{2}$/.test(timeStr.trim())) return fallback;
  const [hStr, mStr] = timeStr.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallback;
  }
  return h * 60 + m;
}

export function validateNoteReminderDraft({ enabled, repeatDaily, startDateStr, endDateStr, timeStr }) {
  if (!enabled) return null;
  const startDayMs = parseDateInputValue(startDateStr);
  if (startDayMs == null) {
    return `Enter a valid reminder date between ${MIN_REMINDER_YEAR} and ${MAX_REMINDER_YEAR}.`;
  }
  if (typeof timeStr !== 'string' || !/^\d{1,2}:\d{2}$/.test(timeStr.trim())) {
    return 'Enter a valid reminder time.';
  }
  const [hStr, mStr] = timeStr.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return 'Enter a valid reminder time.';
  }
  if (repeatDaily && typeof endDateStr === 'string' && endDateStr.trim()) {
    const endDayMs = parseDateInputValue(endDateStr);
    if (endDayMs == null) {
      return `Enter a valid end date between ${MIN_REMINDER_YEAR} and ${MAX_REMINDER_YEAR}, or leave it blank for Ongoing.`;
    }
    if (endDayMs < startDayMs) {
      return 'End date cannot be earlier than the start date.';
    }
  }
  return null;
}

export function buildReminderPayloadFromDraft(
  { enabled, repeatDaily, startDateStr, endDateStr, timeStr },
  nowMillis = Date.now()
) {
  if (!enabled) {
    return {
      remindAtMillis: null,
      reminderRecurrence: null,
      reminderStartMillis: null,
      reminderEndMillis: null,
      reminderMinuteOfDay: null
    };
  }
  const minuteOfDay = parseTimeInputValue(timeStr, 9 * 60);
  const startDayMs = parseDateInputValue(startDateStr) ?? startOfDayMillis(nowMillis);

  if (!repeatDaily) {
    const remindAtMillis = combineDateAndMinute(startDayMs, minuteOfDay);
    return {
      remindAtMillis,
      reminderRecurrence: null,
      reminderStartMillis: null,
      reminderEndMillis: null,
      reminderMinuteOfDay: null
    };
  }

  const reminderStartMillis = combineDateAndMinute(startDayMs, minuteOfDay);
  const endDayMs = parseDateInputValue(endDateStr);
  const reminderEndMillis = endDayMs != null
    ? Math.max(combineDateAndMinute(endDayMs, minuteOfDay), reminderStartMillis)
    : null;

  const remindAtMillis = computeNextTriggerMillis(
    {
      remindAtMillis: reminderStartMillis,
      recurrence: RECURRENCE_DAILY,
      startMillis: reminderStartMillis,
      endMillis: reminderEndMillis,
      minuteOfDay
    },
    nowMillis
  ) ?? reminderStartMillis;

  return {
    remindAtMillis,
    reminderRecurrence: RECURRENCE_DAILY,
    reminderStartMillis,
    reminderEndMillis,
    reminderMinuteOfDay: minuteOfDay
  };
}
