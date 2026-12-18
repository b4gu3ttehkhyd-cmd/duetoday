export const COURSE_PALETTE = [
  '#2B59C3', // Cobalt
  '#C85A32', // Terracotta
  '#2E6F5E', // Forest Sage
  '#7B4B94', // Academic Plum
  '#C48A1E', // Ochre Gold
  '#1D7A8A', // Deep Teal
  '#B8446C', // Berry Rose
  '#4F5D75'  // Oxford Slate
];

export function courseColor(colorIndex = 0) {
  const idx = ((Number(colorIndex) || 0) % COURSE_PALETTE.length + COURSE_PALETTE.length) % COURSE_PALETTE.length;
  return COURSE_PALETTE[idx];
}

export function currentIsoDayOfWeek(nowMs = Date.now()) {
  const day = new Date(nowMs).getDay(); // 0 = Sun .. 6 = Sat
  return day === 0 ? 7 : day;
}

export function currentMinuteOfDay(nowMs = Date.now()) {
  const d = new Date(nowMs);
  return d.getHours() * 60 + d.getMinutes();
}

export function shortDayLabel(isoDay) {
  const n = Number(isoDay);
  if (!Number.isFinite(n)) return 'Mon';
  const idx = (((Math.floor(n) - 1) % 7) + 7) % 7;
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][idx] || 'Mon';
}

export function fullDayLabel(isoDay) {
  const n = Number(isoDay);
  if (!Number.isFinite(n)) return 'Monday';
  const idx = (((Math.floor(n) - 1) % 7) + 7) % 7;
  return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][idx] || 'Monday';
}

export function formatMinuteOfDay(minuteOfDay) {
  const clamped = Math.max(0, Math.min(1439, Number(minuteOfDay) || 0));
  const hour24 = Math.floor(clamped / 60);
  const minute = clamped % 60;
  const amPm = hour24 < 12 ? 'AM' : 'PM';
  const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
  return `${hour12}:${String(minute).padStart(2, '0')} ${amPm}`;
}

export function formatTimeRange(startMin, endMin) {
  return `${formatMinuteOfDay(startMin)} – ${formatMinuteOfDay(endMin)}`;
}

export function minuteToInputTime(minuteOfDay) {
  const clamped = Math.max(0, Math.min(1439, Number(minuteOfDay) || 0));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function inputTimeToMinute(value, fallback = 540) {
  if (typeof value !== 'string' || !value.includes(':')) return fallback;
  const [hStr, mStr] = value.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function evaluateClassStatusToday(startMin, endMin, nowMin = currentMinuteOfDay()) {
  const start = Number(startMin);
  const end = Number(endMin);
  const now = Number(nowMin);
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(now) || end <= start) {
    return { status: 'upcoming', label: 'Scheduled' };
  }
  if (now >= start && now < end) {
    return { status: 'now', label: `Now • ${formatMinutesShort(end - now)} left` };
  }
  if (now < start) {
    const mins = start - now;
    return { status: mins <= 45 ? 'soon' : 'upcoming', label: `In ${formatMinutesShort(mins)}` };
  }
  return { status: 'done', label: 'Done' };
}

function formatMinutesShort(totalMinutes) {
  const raw = Number(totalMinutes);
  const safe = Number.isFinite(raw) ? Math.max(1, Math.round(raw)) : 1;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatHeaderDate(nowMs = Date.now()) {
  return new Date(nowMs).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });
}

export function startOfDayMillis(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function addDaysMillis(startMs, days) {
  const d = new Date(startMs);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function isItemDone(item) {
  return Boolean(
    item?.localCompleted ||
    item?.canvasSubmitted ||
    (item?.canvasGraded && !item?.canvasMissing)
  );
}

export function isItemPastDue(item, nowMs = Date.now()) {
  if (!item || isItemDone(item)) return false;
  if (item.itemType === 'EVENT') return false;
  if (item.dueAtMillis == null) return false;
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  if (isAllDay) {
    return item.dueAtMillis < startOfDayMillis(nowMs);
  }
  return item.dueAtMillis < nowMs;
}

export function isItemMissingOnly(item) {
  return Boolean(item && !isItemDone(item) && item.canvasMissing && !item.canvasGraded);
}

export function isItemGradedMissing(item) {
  return Boolean(item && !isItemDone(item) && item.canvasMissing && item.canvasGraded);
}

export function isItemLate(item, nowMs = Date.now()) {
  if (!item) return false;
  if (isItemDone(item)) {
    return Boolean(item.canvasLate && !item.canvasMissing);
  }
  if (item.canvasMissing) return false;
  return Boolean(item.canvasLate || isItemPastDue(item, nowMs));
}

export function isItemOverdue(item, nowMs = Date.now()) {
  if (!item || isItemDone(item)) return false;
  if (item.canvasMissing) return true;
  return isItemPastDue(item, nowMs);
}

export function canonicalAcademicKeys(item) {
  const rawId = String(item?.itemId || item?.docId || '').trim();
  const keys = [];
  const asgnMatch = rawId.match(/^(?:asgn|assign)_(.+)$/i);
  if (asgnMatch) {
    keys.push(`id:asgn:${asgnMatch[1]}`);
  }
  const planMatch = rawId.match(/^(?:plan|planner_note|calendar_event|evt)_(.+)$/i);
  if (planMatch) {
    keys.push(`id:plan:${planMatch[1]}`);
  }
  if (!asgnMatch && !planMatch && rawId) {
    keys.push(`id:raw:${rawId}`);
  }

  const normTitle = String(item?.title || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const dueMin = item?.dueAtMillis != null && !Number.isNaN(Number(item.dueAtMillis))
    ? Math.round(Number(item.dueAtMillis) / 60000)
    : 'none';
  if (normTitle) {
    const cid = String(item?.courseId || '').trim();
    if (cid && !cid.startsWith('ics_') && !cid.startsWith('ctx_')) {
      keys.push(`sig:cid:${cid}::${normTitle}::${dueMin}`);
    }
    const cname = String(item?.courseName || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (cname && cname !== 'canvas' && cname !== 'course') {
      keys.push(`sig:cname:${cname}::${normTitle}::${dueMin}`);
    }
  }
  return keys;
}

function academicItemPriority(item) {
  const rawId = String(item?.itemId || '').trim();
  let score = 0;
  if (rawId.startsWith('asgn_') || rawId.startsWith('plan_')) score += 100;
  else if (rawId.startsWith('evt_')) score += 60;
  else if (rawId.startsWith('assign_') || rawId.startsWith('planner_note_') || rawId.startsWith('calendar_event_')) score += 25;
  else if (rawId.startsWith('ics_')) score += 10;
  if (item?.descriptionPlain) score += 2;
  if (item?.htmlUrl) score += 2;
  return score;
}

export function dedupeAcademicItems(items = []) {
  const result = [];
  const keyToIndex = new Map();

  // Process canonical IDs first so merged items keep the canonical docId/itemId cleanly
  const ordered = [...(Array.isArray(items) ? items : [])].sort((a, b) => {
    const pDiff = academicItemPriority(b) - academicItemPriority(a);
    if (pDiff !== 0) return pDiff;
    return (Number(b?.syncedAtMillis) || 0) - (Number(a?.syncedAtMillis) || 0);
  });

  for (const raw of ordered) {
    if (!raw || !raw.title) continue;
    const keys = canonicalAcademicKeys(raw);
    let matchedIdx = -1;
    for (const k of keys) {
      if (keyToIndex.has(k)) {
        matchedIdx = keyToIndex.get(k);
        break;
      }
    }

    if (matchedIdx === -1) {
      const idx = result.length;
      const entry = {
        ...raw,
        _duplicateDocIds: raw.docId ? [raw.docId] : []
      };
      result.push(entry);
      for (const k of keys) {
        keyToIndex.set(k, idx);
      }
    } else {
      const existing = result[matchedIdx];
      const submitted = Boolean(existing.canvasSubmitted || raw.canvasSubmitted);
      const graded = Boolean(existing.canvasGraded || raw.canvasGraded);
      const localDone = Boolean(existing.localCompleted || raw.localCompleted);
      const missing = !submitted && Boolean(existing.canvasMissing || raw.canvasMissing);
      const late = Boolean(existing.canvasLate || raw.canvasLate);

      const mergedDocIds = new Set(existing._duplicateDocIds || []);
      if (raw.docId) mergedDocIds.add(raw.docId);

      const existingDesc = String(existing.descriptionPlain || '');
      const rawDesc = String(raw.descriptionPlain || '');
      const pickRawType =
        (raw.itemType === 'QUIZ' || raw.itemType === 'DISCUSSION') && existing.itemType === 'ASSIGNMENT'
          ? raw.itemType
          : existing.itemType;
      const pickScore = typeof existing.score === 'number' && !Number.isNaN(existing.score)
        ? existing.score
        : (typeof raw.score === 'number' && !Number.isNaN(raw.score) ? raw.score : null);
      const pickGrade = typeof existing.grade === 'string' && existing.grade.trim()
        ? existing.grade.trim()
        : (typeof raw.grade === 'string' && raw.grade.trim() ? raw.grade.trim() : null);
      const pickGradedAt = typeof existing.gradedAtMillis === 'number' && existing.gradedAtMillis >= 0
        ? existing.gradedAtMillis
        : (typeof raw.gradedAtMillis === 'number' && raw.gradedAtMillis >= 0 ? raw.gradedAtMillis : null);
      const existingComments = String(existing.teacherCommentsJson || '');
      const rawComments = String(raw.teacherCommentsJson || '');

      result[matchedIdx] = {
        ...existing,
        itemType: pickRawType || existing.itemType,
        dueAtMillis: existing.dueAtMillis ?? raw.dueAtMillis ?? null,
        pointsPossible: existing.pointsPossible ?? raw.pointsPossible ?? null,
        descriptionPlain: rawDesc.length > existingDesc.length ? rawDesc : existingDesc,
        htmlUrl: existing.htmlUrl || raw.htmlUrl || null,
        courseName: existing.courseName && existing.courseName !== 'Canvas' ? existing.courseName : (raw.courseName || existing.courseName),
        canvasSubmitted: submitted,
        canvasGraded: graded,
        canvasMissing: missing,
        canvasLate: late,
        score: pickScore,
        grade: pickGrade,
        gradedAtMillis: pickGradedAt,
        teacherCommentsJson: rawComments.length > existingComments.length ? rawComments : existingComments,
        localCompleted: localDone,
        syncedAtMillis: Math.max(Number(existing.syncedAtMillis) || 0, Number(raw.syncedAtMillis) || 0),
        _duplicateDocIds: Array.from(mergedDocIds)
      };

      for (const k of keys) {
        if (!keyToIndex.has(k)) {
          keyToIndex.set(k, matchedIdx);
        }
      }
    }
  }

  return result.sort((a, b) => {
    const aDue = a.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAtMillis ?? Number.MAX_SAFE_INTEGER;
    if (aDue !== bDue) return aDue - bDue;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
}

export function isDueTodayCalendarDay(dueAtMillis, nowMs = Date.now()) {
  if (dueAtMillis == null) return false;
  const startToday = startOfDayMillis(nowMs);
  const startTomorrow = addDaysMillis(startToday, 1);
  return dueAtMillis >= startToday && dueAtMillis < startTomorrow;
}

export function isWithinNextDays(dueAtMillis, daysAhead, nowMs = Date.now()) {
  if (dueAtMillis == null) return false;
  const startTomorrow = addDaysMillis(startOfDayMillis(nowMs), 1);
  const limit = addDaysMillis(startTomorrow, daysAhead);
  return dueAtMillis >= startTomorrow && dueAtMillis < limit;
}

export function isWithinThisWeek(dueAtMillis, nowMs = Date.now()) {
  if (dueAtMillis == null) return false;
  const endOfWeek = addDaysMillis(startOfDayMillis(nowMs), 7);
  return dueAtMillis >= nowMs && dueAtMillis < endOfWeek;
}

export function classifyBucket(dueAtMillis, done, canvasMissing, nowMs = Date.now(), itemOrType = null) {
  if (dueAtMillis == null) return canvasMissing && !done ? 'OVERDUE' : 'UNDATED';
  const startToday = startOfDayMillis(nowMs);
  const startTomorrow = addDaysMillis(startToday, 1);
  const startDayAfter = addDaysMillis(startToday, 2);
  const endThisWeek = addDaysMillis(startToday, 7);
  const endNextWeek = addDaysMillis(startToday, 14);

  const itemType = typeof itemOrType === 'string' ? itemOrType : itemOrType?.itemType;
  const isAllDay = typeof itemOrType === 'object' && itemOrType !== null
    ? Boolean(itemOrType.allDay ?? itemOrType.isAllDay)
    : false;

  if (!done && canvasMissing) return 'OVERDUE';
  if (!done && itemType !== 'EVENT') {
    if (isAllDay ? dueAtMillis < startToday : dueAtMillis < nowMs) {
      return 'OVERDUE';
    }
  }
  if (dueAtMillis < startToday) return itemType === 'EVENT' && !canvasMissing ? 'TODAY' : 'OVERDUE';
  if (dueAtMillis < startTomorrow) return 'TODAY';
  if (dueAtMillis < startDayAfter) return 'TOMORROW';
  if (dueAtMillis < endThisWeek) return 'THIS_WEEK';
  if (dueAtMillis < endNextWeek) return 'NEXT_WEEK';
  return 'LATER';
}

export const BUCKET_LABELS = {
  OVERDUE: 'Overdue',
  TODAY: 'Today',
  TOMORROW: 'Tomorrow',
  THIS_WEEK: 'Later This Week',
  NEXT_WEEK: 'Next Week',
  LATER: 'Upcoming Later',
  UNDATED: 'No Due Date'
};

export const BUCKET_ORDER = ['OVERDUE', 'TODAY', 'TOMORROW', 'THIS_WEEK', 'NEXT_WEEK', 'LATER', 'UNDATED'];

function toValidEpochMillis(value) {
  if (value == null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 8.64e15) return null;
  const d = new Date(num);
  return Number.isNaN(d.getTime()) ? null : num;
}

export function formatFullDueDateTime(epochMillis, isAllDay = false) {
  const validMs = toValidEpochMillis(epochMillis);
  if (validMs == null) return 'No due date listed';
  const d = new Date(validMs);
  const datePart = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (isAllDay) return `${datePart} • All day`;
  const timePart = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
}

export function formatCountdownBadge(dueAtMillis, isAllDay, done, nowMs = Date.now()) {
  const validDue = toValidEpochMillis(dueAtMillis);
  if (validDue == null) return 'No due date';
  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  if (done) {
    if (isAllDay) return 'All day';
    return new Date(validDue).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  if (isAllDay && isDueTodayCalendarDay(validDue, safeNow)) return 'Due today';
  const diff = validDue - safeNow;
  const absMins = Math.floor(Math.abs(diff) / 60000);
  const absHours = Math.floor(absMins / 60);
  const absDays = Math.floor(absHours / 24);
  if (diff < 0) {
    if (absMins < 60) return `Late ${Math.max(1, absMins)}m`;
    if (absHours < 24) return `Late ${absHours}h`;
    return `Late ${absDays}d`;
  }
  if (absMins < 60) return `In ${Math.max(1, absMins)}m`;
  if (absHours < 24) {
    const rem = absMins % 60;
    return rem === 0 ? `In ${absHours}h` : `In ${absHours}h ${rem}m`;
  }
  if (absDays === 1) return 'Tomorrow';
  if (absDays < 7) return `In ${absDays}d`;
  return new Date(validDue).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatPoints(pointsPossible) {
  if (pointsPossible == null || pointsPossible === '') return null;
  const num = Number(pointsPossible);
  if (!Number.isFinite(num) || num <= 0 || num > 100000) return null;
  return num % 1 === 0 ? `${Math.round(num)} pts` : `${num.toFixed(1)} pts`;
}

export function formatCourseGrade(course) {
  if (!course) return null;
  const rawScore = course.currentScore;
  const hasScore =
    typeof rawScore === 'number' &&
    Number.isFinite(rawScore) &&
    rawScore >= 0 &&
    rawScore <= 999;
  const grade = typeof course.currentGrade === 'string' ? course.currentGrade.trim() : '';
  if (!hasScore && !grade) return null;
  const scoreStr = hasScore ? `${rawScore % 1 === 0 ? rawScore.toFixed(0) : rawScore.toFixed(1)}%` : '';
  if (grade && scoreStr) return `${grade} • ${scoreStr}`;
  return grade || scoreStr;
}

function formatCleanScoreNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return Math.abs(num - Math.round(num)) < 0.005
    ? String(Math.round(num))
    : num.toFixed(1).replace(/\.0$/, '');
}

export function formatAssignmentGrade(item) {
  if (!item) return null;
  const score =
    typeof item.score === 'number' && Number.isFinite(item.score) && item.score >= 0 && item.score <= 100000
      ? item.score
      : null;
  const pointsPossible =
    typeof item.pointsPossible === 'number' &&
    Number.isFinite(item.pointsPossible) &&
    item.pointsPossible > 0 &&
    item.pointsPossible <= 100000
      ? item.pointsPossible
      : null;
  const cleanGrade = typeof item.grade === 'string' && item.grade.trim() ? item.grade.trim() : null;
  if (score === null && !cleanGrade) return null;

  const scoreText = score !== null ? formatCleanScoreNumber(score) : null;
  const pointsText = pointsPossible !== null ? formatCleanScoreNumber(pointsPossible) : null;
  const fractionText = scoreText !== null && pointsText !== null ? `${scoreText}/${pointsText}` : null;
  const percent = score !== null && pointsPossible !== null
    ? Math.round((score / pointsPossible) * 1000) / 10
    : null;
  const percentText = percent !== null
    ? (Math.abs(percent - Math.round(percent)) < 0.05 ? `${Math.round(percent)}%` : `${percent.toFixed(1)}%`)
    : null;

  const gradeIsNumeric = Boolean(
    cleanGrade && (cleanGrade === scoreText || Number.isFinite(Number(cleanGrade.replace(/%$/, ''))))
  );
  const gradeAlreadyPercent = Boolean(cleanGrade && cleanGrade.includes('%'));

  if (fractionText) {
    const parts = [];
    if (cleanGrade && !gradeIsNumeric) parts.push(cleanGrade);
    if (percentText) parts.push(percentText);
    const secondary = parts.length ? parts.join(' • ') : null;
    const compactBadge = cleanGrade && !gradeIsNumeric
      ? `${fractionText} (${cleanGrade})`
      : fractionText;
    return { primaryText: fractionText, secondaryText: secondary, compactBadge };
  }

  if (cleanGrade) {
    const secondary = scoreText && !gradeIsNumeric && !gradeAlreadyPercent ? `${scoreText} pts` : null;
    return { primaryText: cleanGrade, secondaryText: secondary, compactBadge: cleanGrade };
  }

  return { primaryText: `${scoreText} pts`, secondaryText: null, compactBadge: `${scoreText} pts` };
}

export function formatShortDateTime(epochMillis) {
  if (epochMillis == null || !Number.isFinite(Number(epochMillis)) || Number(epochMillis) <= 0) return '';
  const d = new Date(Number(epochMillis));
  if (Number.isNaN(d.getTime())) return '';
  const datePart = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
}

export function parseTeacherComments(rawJson) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry, idx) => {
        if (!entry || typeof entry !== 'object') return null;
        const comment = String(entry.comment || '').trim();
        if (!comment) return null;
        const authorName = String(entry.authorName || entry.author_name || 'Instructor').trim() || 'Instructor';
        const createdAtMillis = typeof entry.createdAtMillis === 'number' && Number.isFinite(entry.createdAtMillis) && entry.createdAtMillis > 0
          ? Math.round(entry.createdAtMillis)
          : null;
        const id = String(entry.id || `c_${idx}`).trim();
        return { id, authorName, comment, createdAtMillis };
      })
      .filter(Boolean)
      .sort((a, b) => (a.createdAtMillis ?? Number.MAX_SAFE_INTEGER) - (b.createdAtMillis ?? Number.MAX_SAFE_INTEGER));
  } catch {
    return [];
  }
}

export function countTeacherComments(rawJson) {
  return parseTeacherComments(rawJson).length;
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function detectPlatform() {
  const ua = navigator.userAgent || '';
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || isIPadOS;
  const isAndroid = /Android/i.test(ua);
  const isStandalone = Boolean(window.navigator.standalone) || window.matchMedia('(display-mode: standalone)').matches;
  const isIOSSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS|DuckDuckGo/i.test(ua);
  return { isIOS, isAndroid, isDesktop: !isIOS && !isAndroid, isStandalone, isIOSSafari };
}

const NON_NAME_PAREN_LABEL_RE =
  /^(student|hkaa|grade\s*\d+|g\d+|year\s*\d+|y\d+|class\s+of\s+\d+|teacher|staff|admin|faculty|canvas|guest|\d+)$/i;
const EDGE_NAME_PUNCT_RE = /^[,.;:\-'"\s]+|[,.;:\-'"\s]+$/g;
const PLACEHOLDER_DISPLAY_NAMES = new Set(['student', 'duetoday student']);

export function extractParenthesizedPreferredName(rawDisplayName) {
  const cleaned = String(rawDisplayName || '').trim();
  if (!cleaned) return '';
  const parenMatches = cleaned.matchAll(/[（(]([^()（）]+)[)）]/g);
  for (const m of parenMatches) {
    const candidate = String(m[1] || '').trim().replace(EDGE_NAME_PUNCT_RE, '');
    if (
      candidate &&
      /[A-Za-z\u4e00-\u9fff]/.test(candidate) &&
      !NON_NAME_PAREN_LABEL_RE.test(candidate)
    ) {
      const firstToken = candidate.split(/\s+/).find(Boolean)?.replace(EDGE_NAME_PUNCT_RE, '') || '';
      if (firstToken) return firstToken;
    }
  }
  return '';
}

/**
 * Extracts a friendly greeting name from school/Google display names:
 * - 'Ho, Yue Dung (Jeffrey)' -> 'Jeffrey' (preferred name in parentheses)
 * - 'Ho, Yue Dung'           -> 'Yue' (first given name after surname comma, never surname alone)
 * - 'Jeffrey Ho'             -> 'Jeffrey'
 */
export function extractGreetingName(rawDisplayName, fallback = 'Student') {
  const cleaned = String(rawDisplayName || '').trim();
  if (!cleaned) return fallback;

  // 1. Check for a preferred name in parentheses (ignore non-name labels like "(HKAA)", "(Grade 10)", "(Student)").
  const preferred = extractParenthesizedPreferredName(cleaned);
  if (preferred) return preferred;

  // Strip parenthetical groups before splitting given/family names.
  const withoutParens = cleaned.replace(/[（(][^()（）]*[)）]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!withoutParens) return fallback;

  // 2. If formatted as "Surname, Given Name(s)", use the first given name after the comma — never the surname alone.
  if (withoutParens.includes(',')) {
    const afterComma = withoutParens.split(',').slice(1).join(' ').trim();
    const givenToken = afterComma.split(/\s+/).find(Boolean)?.replace(EDGE_NAME_PUNCT_RE, '') || '';
    if (givenToken) return givenToken;
  }

  // 3. Standard "First Last" format.
  const firstToken = withoutParens.split(/\s+/).find(Boolean)?.replace(EDGE_NAME_PUNCT_RE, '') || '';
  return firstToken || fallback;
}

/**
 * Resolves the best greeting name across user-set preferred name, DueToday/Firebase display name,
 * and Canvas studentName — matching Android's DisplayNameParser.resolveGreetingName.
 */
export function resolveGreetingName({
  preferredName = '',
  displayName = '',
  studentName = '',
  fallback = 'Student'
} = {}) {
  const isMeaningful = (raw) => {
    const s = String(raw || '').trim();
    return Boolean(s) && !PLACEHOLDER_DISPLAY_NAMES.has(s.toLowerCase());
  };

  if (isMeaningful(preferredName)) {
    const parsed = extractGreetingName(preferredName, '');
    if (parsed) return parsed;
  }

  const cleanDisplay = isMeaningful(displayName) ? String(displayName).trim() : '';
  const cleanStudent = isMeaningful(studentName) ? String(studentName).trim() : '';

  const displayParen = extractParenthesizedPreferredName(cleanDisplay);
  if (displayParen) return displayParen;

  const studentParen = extractParenthesizedPreferredName(cleanStudent);
  if (cleanDisplay) {
    if (cleanDisplay.includes(',') && studentParen) return studentParen;
    const parsed = extractGreetingName(cleanDisplay, '');
    if (parsed) return parsed;
  }

  if (studentParen) return studentParen;
  if (cleanStudent) {
    const parsed = extractGreetingName(cleanStudent, '');
    if (parsed) return parsed;
  }

  return fallback;
}

const COURSE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'into', 'from', 'class', 'course', 'period', 'section',
  'semester', 'fall', 'spring', 'winter', 'summer', 'year', 'grade', 'honors', 'ap', 'ib', 'h'
]);

function normalizeCourseMatchText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactCourseCode(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function courseMatchTokens(raw) {
  return normalizeCourseMatchText(raw)
    .split(' ')
    .filter((tok) => tok.length >= 2 && !COURSE_STOP_WORDS.has(tok) && !/^\d{4}$/.test(tok));
}

/**
 * Matches a scheduled class session against ALL synced Canvas courses (including courses
 * without a grade yet) using course code, normalized name, substring containment, and token overlap.
 */
export function findMatchingCourseForSession(session, courses = []) {
  if (!session || !Array.isArray(courses) || !courses.length) return null;

  const sessionCode = compactCourseCode(session.courseCode);
  const sessionNameNorm = normalizeCourseMatchText(session.className);
  const sessionTokens = courseMatchTokens(`${session.courseCode || ''} ${session.className || ''}`);

  let bestCourse = null;
  let bestScore = 0;

  for (const course of courses) {
    if (!course) continue;
    const cCode = compactCourseCode(course.courseCode);
    const cNameNorm = normalizeCourseMatchText(course.name);
    const cNameCompact = compactCourseCode(course.name);

    let score = 0;
    if (sessionCode && cCode && sessionCode === cCode) {
      score = 100;
    } else if (sessionCode && sessionCode.length >= 3 && (cCode.includes(sessionCode) || sessionCode.includes(cCode) || cNameCompact.includes(sessionCode))) {
      score = 88;
    } else if (sessionNameNorm && cNameNorm && sessionNameNorm === cNameNorm) {
      score = 95;
    } else if (
      sessionNameNorm &&
      cNameNorm &&
      sessionNameNorm.length >= 3 &&
      (cNameNorm.includes(sessionNameNorm) || sessionNameNorm.includes(cNameNorm))
    ) {
      score = 78;
    } else if (sessionTokens.length) {
      const cTokens = new Set(courseMatchTokens(`${course.courseCode || ''} ${course.name || ''}`));
      let shared = 0;
      for (const tok of sessionTokens) {
        if (cTokens.has(tok)) shared += 1;
      }
      if (shared > 0) {
        const ratio = shared / Math.max(sessionTokens.length, cTokens.size || 1);
        score = Math.round(40 + shared * 16 + ratio * 20);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestCourse = course;
    }
  }

  return bestScore >= 52 ? bestCourse : null;
}



