/**
 * Faithful JavaScript port of Android DueToday `IcsFeedParser.kt` + `.ics` Calendar Exporter.
 *
 * Parses RFC 5545 iCalendar (.ics) feeds exported from Canvas LMS Calendar Feed
 * with identical safety limits, line unfolding, bracket course extraction,
 * date parsing, and itemType inference. Also exports DueToday classes & deadlines
 * as a standards-compliant `.ics` file for importing into Google Calendar / Apple Calendar.
 */

const MAX_ICS_CHARS = 2_000_000;
const MAX_ICS_LINES = 25_000;
const MAX_RAW_LINES = 60_000;
const MAX_ICS_EVENTS = 1_000;
const MAX_FIELD_CHARS = 16_000;
const URL_IN_TEXT_REGEX = /https:\/\/[^\s<>"){}\[\]]{1,1000}/;

function isSafeHttpsUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function stripHtmlToPlainText(input) {
  if (!input) return '';
  return String(input)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function simpleHash32(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Port of Android `CanvasDateParser.parseIcsDateTime(raw, tzId)`.
 * Supports YYYYMMDD (all-day), YYYYMMDDTHHMMSSZ (UTC), and YYYYMMDDTHHMMSS (local).
 */
export function parseIcsDateTime(rawValue, tzId = null) {
  const raw = String(rawValue || '').trim();
  if (!raw) return null;

  // All-day date: YYYYMMDD
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]) - 1;
    const d = Number(dateOnly[3]);
    // Due at end of day local time (23:59) matching Android CanvasDateParser
    const dt = new Date(y, m, d, 23, 59, 0, 0);
    if (Number.isNaN(dt.getTime())) return null;
    return { millis: dt.getTime(), isAllDay: true };
  }

  // Date-time: YYYYMMDDTHHMMSS[Z]
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/i.exec(raw);
  if (dtMatch) {
    const y = Number(dtMatch[1]);
    const m = Number(dtMatch[2]) - 1;
    const d = Number(dtMatch[3]);
    const hh = Number(dtMatch[4]);
    const mm = Number(dtMatch[5]);
    const ss = Number(dtMatch[6]);
    const isUtc = dtMatch[7].toUpperCase() === 'Z' || String(tzId || '').toUpperCase() === 'UTC';
    const millis = isUtc
      ? Date.UTC(y, m, d, hh, mm, ss, 0)
      : new Date(y, m, d, hh, mm, ss, 0).getTime();
    if (!Number.isFinite(millis)) return null;
    return { millis, isAllDay: false };
  }

  // Fallback ISO parse
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    return { millis: parsed, isAllDay: false };
  }
  return null;
}

function unfoldLines(raw) {
  const len = raw.length;
  const result = [];
  let current = '';
  let hasCurrent = false;
  let rawLineCount = 0;
  let pos = 0;

  while (pos < len) {
    if (rawLineCount >= MAX_RAW_LINES) {
      throw new Error(`Calendar feed has too many lines (max ${MAX_RAW_LINES}).`);
    }
    rawLineCount++;

    let end = pos;
    while (end < len) {
      const c = raw.charCodeAt(end);
      if (c === 10 || c === 13) break;
      end++;
    }
    const lineLen = end - pos;
    let nextPos = end;
    if (nextPos < len && raw.charCodeAt(nextPos) === 13) nextPos++;
    if (nextPos < len && raw.charCodeAt(nextPos) === 10) nextPos++;

    if (lineLen > 0) {
      const first = raw.charCodeAt(pos);
      if ((first === 32 || first === 9) && hasCurrent) {
        const remaining = MAX_FIELD_CHARS - current.length;
        if (remaining > 0 && lineLen > 1) {
          current += raw.slice(pos + 1, pos + 1 + Math.min(lineLen - 1, remaining));
        }
      } else {
        if (hasCurrent) {
          result.push(current);
          current = '';
          if (result.length >= MAX_ICS_LINES) {
            hasCurrent = false;
            break;
          }
        }
        current = raw.slice(pos, pos + Math.min(lineLen, MAX_FIELD_CHARS));
        hasCurrent = true;
      }
    }
    pos = nextPos;
  }

  if (hasCurrent && result.length < MAX_ICS_LINES) {
    result.push(current);
  }
  return result;
}

function unescapeIcsText(input) {
  return String(input || '')
    .replace(/\\n/g, '\n')
    .replace(/\\N/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function splitCanvasBracketSummary(summary) {
  const trimmed = String(summary || '').trim();
  if (!trimmed.endsWith(']')) return { title: trimmed, courseName: 'Canvas Calendar' };
  const openIdx = trimmed.lastIndexOf('[');
  if (openIdx <= 0 || openIdx >= trimmed.length - 2) {
    return { title: trimmed, courseName: 'Canvas Calendar' };
  }
  const title = trimmed.slice(0, openIdx).trim();
  const course = trimmed.slice(openIdx + 1, trimmed.length - 1).trim();
  if (!title || !course || course.includes(']')) {
    return { title: trimmed, courseName: 'Canvas Calendar' };
  }
  return { title, courseName: course };
}

/**
 * Parses an RFC 5545 `.ics` string into structured academic events matching `IcsFeedParser.parse()`.
 */
export function parseIcsFeed(icsContent) {
  const text = String(icsContent || '');
  if (text.length > MAX_ICS_CHARS) {
    throw new Error(
      `Calendar feed is too large (${Math.round(text.length / 1024)} KB; max ${Math.round(MAX_ICS_CHARS / 1024)} KB). Please use a smaller calendar feed.`
    );
  }
  const unfoldedLines = unfoldLines(text);
  const events = [];

  let inEvent = false;
  let uid = '';
  let summary = '';
  let dtStartRaw = '';
  let dtStartTz = null;
  let dtEndRaw = '';
  let dtEndTz = null;
  let description = '';
  let url = '';
  let location = '';

  for (let i = 0; i < unfoldedLines.length; i++) {
    const line = unfoldedLines[i];
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      if (events.length >= MAX_ICS_EVENTS) break;
      inEvent = true;
      uid = '';
      summary = '';
      dtStartRaw = '';
      dtStartTz = null;
      dtEndRaw = '';
      dtEndTz = null;
      description = '';
      url = '';
      location = '';
    } else if (upper === 'END:VEVENT' && inEvent) {
      inEvent = false;
      const built = buildParsedEvent({
        uid,
        summary,
        dtStartRaw,
        dtStartTz,
        dtEndRaw,
        dtEndTz,
        description,
        url,
        location
      });
      if (built) events.push(built);
      if (events.length >= MAX_ICS_EVENTS) break;
    } else if (inEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const keyPart = line.slice(0, colonIdx);
      const valuePart = line.slice(colonIdx + 1, colonIdx + 1 + MAX_FIELD_CHARS);
      const keySegments = keyPart.split(';');
      const propName = (keySegments[0] || '').toUpperCase();
      const tzSeg = keySegments.slice(1).find((s) => s.toUpperCase().startsWith('TZID='));
      const tzId = tzSeg ? tzSeg.slice(5).slice(0, 64) : null;

      if (propName === 'UID') uid = valuePart.trim().slice(0, 220);
      else if (propName === 'SUMMARY') summary = unescapeIcsText(valuePart).slice(0, 600);
      else if (propName === 'DTSTART') {
        dtStartRaw = valuePart.trim().slice(0, 64);
        dtStartTz = tzId;
      } else if (propName === 'DTEND') {
        dtEndRaw = valuePart.trim().slice(0, 64);
        dtEndTz = tzId;
      } else if (propName === 'DESCRIPTION') {
        description = unescapeIcsText(valuePart).slice(0, MAX_FIELD_CHARS);
      } else if (propName === 'URL') {
        url = valuePart.trim().slice(0, 1000);
      } else if (propName === 'LOCATION') {
        location = unescapeIcsText(valuePart).slice(0, 300);
      }
    }
  }

  return events;
}

function buildParsedEvent({
  uid,
  summary,
  dtStartRaw,
  dtStartTz,
  dtEndRaw,
  dtEndTz,
  description,
  url,
  location
}) {
  if (!summary || !summary.trim()) return null;

  const parsedDate =
    parseIcsDateTime(dtStartRaw, dtStartTz) || parseIcsDateTime(dtEndRaw, dtEndTz);
  const { title: rawTitle, courseName: rawCourse } = splitCanvasBracketSummary(summary);
  const title = rawTitle.slice(0, 400);
  const courseName = rawCourse.slice(0, 200);

  const urlMatch = !url ? URL_IN_TEXT_REGEX.exec(description.slice(0, 4000)) : null;
  const candidateUrl = url || (urlMatch ? urlMatch[0] : '');
  const safeUrl = isSafeHttpsUrl(candidateUrl) ? candidateUrl : null;

  const cleanDesc = stripHtmlToPlainText(description);
  const detailParts = [];
  if (cleanDesc) detailParts.push(cleanDesc);
  if (location) detailParts.push(`Location: ${location}`);
  const descriptionPlain = detailParts.join('\n\n').slice(0, 8000);

  const lowerUid = uid.toLowerCase();
  const lowerUrl = candidateUrl.toLowerCase();
  let itemType = 'EVENT';
  if (lowerUid.includes('quiz') || lowerUrl.includes('/quizzes/')) itemType = 'QUIZ';
  else if (lowerUid.includes('discussion') || lowerUrl.includes('/discussion_topics/')) itemType = 'DISCUSSION';
  else if (lowerUid.includes('assignment') || lowerUrl.includes('/assignments/')) itemType = 'ASSIGNMENT';

  const stableId =
    uid || `ics_${simpleHash32(courseName)}_${simpleHash32(title)}_${parsedDate?.millis ?? 0}`;

  return {
    uid: `ics_${stableId}`.slice(0, 256),
    title,
    courseName,
    dueAtMillis: parsedDate?.millis ?? null,
    isAllDay: Boolean(parsedDate?.isAllDay),
    descriptionPlain,
    htmlUrl: safeUrl,
    itemType
  };
}

/**
 * Converts parsed `.ics` events into DueToday workspace courses & academic items.
 */
export function convertIcsEventsToWorkspaceSnapshot(events, { schoolHost = 'Calendar Feed' } = {}) {
  const courseMap = new Map();
  const items = [];
  let colorSeq = 0;

  for (const ev of events || []) {
    const courseKey = ev.courseName || 'Canvas Calendar';
    let course = courseMap.get(courseKey);
    if (!course) {
      const cid = `ics_course_${Math.abs(simpleHash32(courseKey))}`;
      course = {
        docId: cid,
        courseId: cid,
        name: courseKey,
        courseCode: courseKey.length <= 16 ? courseKey : courseKey.split(/\s+/).slice(0, 2).join(' '),
        colorIndex: colorSeq++ % 8,
        currentScore: null,
        currentGrade: null,
        syncedAtMillis: Date.now()
      };
      courseMap.set(courseKey, course);
    }
    items.push({
      docId: ev.uid,
      itemId: ev.uid,
      courseId: course.courseId,
      courseName: course.name,
      courseColorIndex: course.colorIndex,
      title: ev.title,
      itemType: ev.itemType || 'EVENT',
      dueAtMillis: ev.dueAtMillis,
      isAllDay: ev.isAllDay,
      allDay: ev.isAllDay,
      descriptionPlain: ev.descriptionPlain || '',
      htmlUrl: ev.htmlUrl || null,
      pointsPossible: null,
      localCompleted: false,
      canvasSubmitted: false,
      canvasGraded: false,
      canvasMissing: false,
      canvasLate: false,
      syncedAtMillis: Date.now()
    });
  }

  return {
    schoolHost,
    studentName: '',
    courses: Array.from(courseMap.values()),
    items,
    announcements: [],
    syncedAtMillis: Date.now()
  };
}

function escapeIcsValue(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsUtcStamp(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

const ICS_DAY_CODES = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/**
 * Generates an RFC 5545 `.ics` calendar file containing the student's weekly classes
 * (as recurring WEEKLY VEVENTs) and upcoming open deadlines (as VEVENTs).
 * Serves as the browser-native Google Calendar / Apple Calendar sync export.
 */
export function buildWorkspaceIcsExport({ classes = [], items = [], nowMs = Date.now() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DueToday//Academic Planner Web//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:DueToday Schedule & Deadlines'
  ];

  const dtStamp = formatIcsUtcStamp(nowMs);
  const nowDate = new Date(nowMs);
  const todayIso = nowDate.getDay() === 0 ? 7 : nowDate.getDay();

  // Weekly class timetable events
  for (const cls of classes || []) {
    const dayIso = Math.max(1, Math.min(7, Number(cls.dayOfWeek) || 1));
    const dayDelta = (dayIso - todayIso + 7) % 7;
    const startMin = Number(cls.startMinuteOfDay) || 540;
    const endMin = Math.max(startMin + 15, Number(cls.endMinuteOfDay) || startMin + 50);

    const startDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + dayDelta, Math.floor(startMin / 60), startMin % 60, 0);
    const endDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + dayDelta, Math.floor(endMin / 60), endMin % 60, 0);
    const uid = `duetoday-class-${cls.docId || Math.abs(simpleHash32(`${cls.className}-${dayIso}-${startMin}`))}@duetoday`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${formatIcsUtcStamp(startDate.getTime())}`);
    lines.push(`DTEND:${formatIcsUtcStamp(endDate.getTime())}`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAY_CODES[dayIso]}`);
    lines.push(`SUMMARY:${escapeIcsValue(cls.className || 'Class')}`);
    if (cls.location) lines.push(`LOCATION:${escapeIcsValue(cls.location)}`);
    const descParts = [];
    if (cls.courseCode) descParts.push(`Course: ${cls.courseCode}`);
    if (cls.instructor) descParts.push(`Instructor: ${cls.instructor}`);
    if (descParts.length) lines.push(`DESCRIPTION:${escapeIcsValue(descParts.join('\n'))}`);
    lines.push('END:VEVENT');
  }

  // Upcoming open assignments/deadlines
  for (const it of items || []) {
    if (!it.dueAtMillis || it.localCompleted || it.canvasSubmitted) continue;
    const dueMs = Number(it.dueAtMillis);
    if (!Number.isFinite(dueMs)) continue;
    const startMs = dueMs - 30 * 60 * 1000;
    const uid = `duetoday-item-${it.docId || it.itemId || Math.abs(simpleHash32(`${it.title}-${dueMs}`))}@duetoday`;
    const summary = it.courseName ? `${it.title || 'Assignment'} [${it.courseName}]` : (it.title || 'Assignment');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${formatIcsUtcStamp(startMs)}`);
    lines.push(`DTEND:${formatIcsUtcStamp(dueMs)}`);
    lines.push(`SUMMARY:${escapeIcsValue(summary)}`);
    if (it.descriptionPlain) lines.push(`DESCRIPTION:${escapeIcsValue(it.descriptionPlain.slice(0, 1200))}`);
    if (it.htmlUrl && isSafeHttpsUrl(it.htmlUrl)) lines.push(`URL:${it.htmlUrl}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
