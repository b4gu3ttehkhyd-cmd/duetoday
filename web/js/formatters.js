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
    if (cid && !cid.startsWith('ctx_')) {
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
  if (dueAtMillis == null) return canvasMissing && !done ? 'OVERDUE' : 'LATER';
  const startToday = startOfDayMillis(nowMs);
  const startTomorrow = addDaysMillis(startToday, 1);
  const startDayAfter = addDaysMillis(startToday, 2);
  const endThisWeek = addDaysMillis(startToday, 7);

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
  return 'LATER';
}

export const BUCKET_LABELS = {
  OVERDUE: 'Overdue',
  TODAY: 'Today',
  TOMORROW: 'Tomorrow',
  THIS_WEEK: 'This week',
  LATER: 'Later'
};

export const BUCKET_ORDER = ['OVERDUE', 'TODAY', 'TOMORROW', 'THIS_WEEK', 'LATER'];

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

export function formatRelativeDueTime(dueAtMillis, isAllDay = false, done = false, nowMs = Date.now()) {
  const validDue = toValidEpochMillis(dueAtMillis);
  if (validDue == null) return '';
  if (done) return '';
  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const startToday = startOfDayMillis(safeNow);
  const startTomorrow = addDaysMillis(startToday, 1);
  const startDayAfter = addDaysMillis(startToday, 2);
  const dueDate = new Date(validDue);
  const timeStr = isAllDay
    ? ''
    : dueDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  const diff = validDue - safeNow;
  if (isAllDay && validDue >= startToday && validDue < startTomorrow) {
    return 'due today';
  }
  if (diff < 0) {
    const absMins = Math.max(1, Math.floor(Math.abs(diff) / 60000));
    if (absMins < 60) return `overdue by ${absMins} min`;
    const absHours = Math.floor(absMins / 60);
    if (absHours < 24) return `overdue by ${absHours} ${absHours === 1 ? 'hour' : 'hours'}`;
    const absDays = Math.floor(absHours / 24);
    return `overdue by ${absDays} ${absDays === 1 ? 'day' : 'days'}`;
  }
  if (validDue >= startTomorrow && validDue < startDayAfter) {
    return timeStr ? `due tomorrow ${timeStr}` : 'due tomorrow';
  }
  const mins = Math.max(1, Math.floor(diff / 60000));
  if (mins < 60) return `due in ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `due in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.max(1, Math.round((startOfDayMillis(validDue) - startToday) / 86400000));
  if (days < 7) return timeStr ? `due in ${days} days · ${timeStr}` : `due in ${days} days`;
  const weeks = Math.round(days / 7);
  if (days < 28) return `due in ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  return `due in ${days} days`;
}

export function formatDueDateWithRelative(dueAtMillis, isAllDay = false, done = false, nowMs = Date.now()) {
  const validDue = toValidEpochMillis(dueAtMillis);
  if (validDue == null) return 'No due date';
  const d = new Date(validDue);
  const datePart = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const timePart = isAllDay
    ? 'All day'
    : d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const rel = formatRelativeDueTime(validDue, isAllDay, done, nowMs);
  if (!rel) return `${datePart}, ${timePart}`;
  if (rel.startsWith('due tomorrow')) return `${datePart} · ${rel}`;
  return `${datePart}, ${timePart} · ${rel}`;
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
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

const PLACEHOLDER_GREETING_NAMES = new Set([
  'student',
  'duetoday',
  'duetoday student',
  'user',
  'guest',
  'unknown',
  'anonymous',
  'account',
  'admin',
  'support',
  'info',
  'test',
  'mail',
  'noreply',
  'no-reply'
]);

const NON_NAME_PAREN_RE = /^(student|hkaa|grade\s*\d+|g\d+|\d+|canvas|guest|web|android|ios)$/i;

function cleanNameToken(token) {
  return String(token || '')
    .trim()
    .replace(/^[,.;:\-'"`()]+|[,.;:\-'"`()]+$/g, '');
}

function isPlaceholderName(name) {
  const normalized = cleanNameToken(name).toLowerCase();
  if (!normalized || !/[a-z\u4e00-\u9fff]/i.test(normalized)) return true;
  return PLACEHOLDER_GREETING_NAMES.has(normalized);
}

function extractParenPreferredName(rawDisplayName) {
  const cleaned = String(rawDisplayName || '').trim();
  if (!cleaned) return '';
  const parenMatches = cleaned.matchAll(/\(([^()]+)\)/g);
  for (const m of parenMatches) {
    const candidate = cleanNameToken(m[1]);
    if (
      candidate &&
      /[A-Za-z\u4e00-\u9fff]/.test(candidate) &&
      !NON_NAME_PAREN_RE.test(candidate)
    ) {
      const firstWord = cleanNameToken(candidate.split(/\s+/)[0]);
      if (firstWord && !isPlaceholderName(firstWord)) {
        return firstWord;
      }
    }
  }
  return '';
}

function capitalizeWord(word) {
  const s = String(word || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Extracts `{ first, last }` from structured human emails like `jeffrey.ho@hkaa.edu.hk`.
 * Ignores numeric student IDs, handles with digits (e.g. `student1234@...`), and generic role addresses.
 */
function extractNamePartsFromEmail(emailHint) {
  const raw = String(emailHint || '').trim().toLowerCase();
  const atIdx = raw.indexOf('@');
  if (atIdx <= 0) return null;
  const local = raw.slice(0, atIdx).split('+')[0];
  if (!local || /\d/.test(local)) return null;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const firstRaw = parts[0];
  const lastRaw = parts[parts.length - 1];
  if (!/^[a-z]{2,24}$/.test(firstRaw) || !/^[a-z]{2,24}$/.test(lastRaw)) return null;
  if (isPlaceholderName(firstRaw)) return null;
  return {
    first: capitalizeWord(firstRaw),
    last: capitalizeWord(lastRaw)
  };
}

/**
 * Extracts a friendly greeting name from a verified school/Google display name.
 * Returns '' (never a placeholder like 'Student' or a surname/romanized middle syllable when a preferred name exists)
 * when no reliable name can be extracted.
 *
 * Examples:
 * - 'Ho, Yue Dung (Jeffrey)'                                -> 'Jeffrey'
 * - 'Ho, Yue Dung' + 'jeffrey.ho@hkaa.edu.hk'               -> 'Jeffrey'
 * - 'Ho Yue Dung'  + 'jeffrey.ho@hkaa.edu.hk'               -> 'Jeffrey'
 * - 'Ho, Yue Dung Jeffrey'                                  -> 'Jeffrey'
 * - 'Jeffrey Ho'                                            -> 'Jeffrey'
 * - '' or 'Student'                                         -> ''
 */
export function extractGreetingName(rawDisplayName, emailHint = '') {
  const cleaned = String(rawDisplayName || '').trim();
  const emailParts = extractNamePartsFromEmail(emailHint);

  if (!cleaned || isPlaceholderName(cleaned)) {
    return emailParts?.first || '';
  }

  // 1. Explicit preferred name in parentheses (e.g. "Ho, Yue Dung (Jeffrey)" -> "Jeffrey").
  const parenName = extractParenPreferredName(cleaned);
  if (parenName) return parenName;

  // Strip parenthetical groups before inspecting comma/space structure.
  const withoutParens = cleaned.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!withoutParens || isPlaceholderName(withoutParens)) {
    return emailParts?.first || '';
  }

  // 2. Legal "Surname, Given Name(s)" format (common in HKAA school Google/Canvas records).
  if (withoutParens.includes(',')) {
    const [rawSurname, ...restParts] = withoutParens.split(',');
    const surname = cleanNameToken(rawSurname);
    const givenTokens = restParts
      .join(' ')
      .trim()
      .split(/\s+/)
      .map(cleanNameToken)
      .filter((t) => t && !isPlaceholderName(t));

    if (emailParts) {
      // If a given token matches the user's own email first name, use it directly.
      const matchedGiven = givenTokens.find((t) => t.toLowerCase() === emailParts.first.toLowerCase());
      if (matchedGiven) return matchedGiven;
      // If the legal surname matches the user's own email surname (e.g. "Ho, Yue Dung" + jeffrey.ho@hkaa.edu.hk),
      // prefer the user's chosen English first name from their email rather than the romanized Chinese syllable.
      if (surname && surname.toLowerCase() === emailParts.last.toLowerCase()) {
        return emailParts.first;
      }
    }

    // Handle "Ho, Yue Dung Jeffrey" where a Western preferred name follows two short romanized syllables.
    if (givenTokens.length >= 3) {
      const lastToken = givenTokens[givenTokens.length - 1];
      const leadingShort = givenTokens.slice(0, -1).every((t) => /^[A-Za-z]{1,4}$/.test(t));
      if (
        leadingShort &&
        /^[A-Za-z]{4,24}$/.test(lastToken) &&
        (!surname || lastToken.toLowerCase() !== surname.toLowerCase())
      ) {
        return lastToken;
      }
    }

    if (givenTokens.length > 0) {
      return givenTokens[0];
    }
    return emailParts?.first || '';
  }

  // 3. Space-separated format: "Jeffrey Ho", "Ho Yue Dung", or "Ho Yue Dung Jeffrey".
  const tokens = withoutParens
    .split(/\s+/)
    .map(cleanNameToken)
    .filter((t) => t && !isPlaceholderName(t));
  if (!tokens.length) {
    return emailParts?.first || '';
  }

  if (emailParts) {
    const matchedToken = tokens.find((t) => t.toLowerCase() === emailParts.first.toLowerCase());
    if (matchedToken) return matchedToken;
    // Detect surname-first legal order without comma (e.g. "Ho Yue Dung" with jeffrey.ho@hkaa.edu.hk).
    if (tokens[0].toLowerCase() === emailParts.last.toLowerCase()) {
      return emailParts.first;
    }
  }

  // Handle "Ho Yue Dung Jeffrey" without comma: leading short surname + romanized syllables followed by English name.
  if (tokens.length >= 3) {
    const lastToken = tokens[tokens.length - 1];
    const leadingShort = tokens.slice(0, -1).every((t) => /^[A-Za-z]{1,4}$/.test(t));
    if (leadingShort && /^[A-Za-z]{4,24}$/.test(lastToken)) {
      return lastToken;
    }
  }

  return tokens[0] || '';
}

/**
 * Resolves the signed-in user's greeting name strictly from their own verified account/profile records.
 * - Rejects any `profile` record whose `userId` or `email` does not match the signed-in `user`
 *   so another user's name can never bleed into the greeting.
 * - Prefers explicit preferred names (parenthetical or non-comma Google/Canvas short_name) over
 *   comma-formatted legal names ("Ho, Yue Dung").
 * - Returns '' when no reliable name is available (never falls back to 'Student' or another user's name).
 */
export function resolveGreetingName({ user = null, profile = null, canvasStudentName = '' } = {}) {
  const userUid = String(user?.uid || '').trim();
  const userEmail = String(user?.email || '').trim().toLowerCase();

  let verifiedProfile = null;
  if (profile && typeof profile === 'object') {
    const profileUid = String(profile.userId || profile.uid || '').trim();
    const profileEmail = String(profile.email || '').trim().toLowerCase();
    const uidMatches = !userUid || !profileUid || profileUid === userUid;
    const emailMatches = !userEmail || !profileEmail || profileEmail === userEmail;
    if (uidMatches && emailMatches) {
      verifiedProfile = profile;
    }
  }

  const rawCandidates = [
    user?.displayName,
    verifiedProfile?.displayName,
    canvasStudentName
  ]
    .map((v) => String(v || '').trim())
    .filter((v) => v && !isPlaceholderName(v));

  // 1. Any candidate carrying an explicit parenthetical preferred name wins immediately.
  for (const candidate of rawCandidates) {
    const paren = extractParenPreferredName(candidate);
    if (paren) return paren;
  }

  // 2. If the verified email encodes `first.last@...`, prefer any candidate matching it.
  const emailParts = extractNamePartsFromEmail(userEmail);
  if (emailParts) {
    for (const candidate of rawCandidates) {
      const extracted = extractGreetingName(candidate, userEmail);
      if (extracted && extracted.toLowerCase() === emailParts.first.toLowerCase()) {
        return extracted;
      }
    }
  }

  // 3. Prefer a standard non-comma display name (e.g. "Jeffrey Ho") over a comma-formatted legal record ("Ho, Yue Dung").
  const nonCommaCandidate = rawCandidates.find((c) => !c.includes(','));
  if (nonCommaCandidate) {
    const extracted = extractGreetingName(nonCommaCandidate, userEmail);
    if (extracted) return extracted;
  }

  // 4. Fall back through remaining verified candidates.
  for (const candidate of rawCandidates) {
    const extracted = extractGreetingName(candidate, userEmail);
    if (extracted) return extracted;
  }

  // 5. Final graceful fallback to structured `first.last@` email name, or '' (never 'Student').
  return emailParts?.first || '';
}

/**
 * Presence / "Online" status expires after 1 day (24 hours) so stale sessions from
 * closed tabs, lost networks, or crashed devices never display as falsely "Online".
 */
export const PRESENCE_EXPIRY_MS = 24 * 60 * 60 * 1000;
const PRESENCE_MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function isPresenceRecordOnline(record, nowMs = Date.now()) {
  if (!record || !record.online) return false;
  const ts = Number(record.lastChangedAtMillis || 0);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  const current = Number(nowMs);
  if (!Number.isFinite(current) || current <= 0) return false;
  const ageMs = current - ts;
  if (ageMs < -PRESENCE_MAX_FUTURE_SKEW_MS) return false;
  return ageMs < PRESENCE_EXPIRY_MS;
}

export function normalizePresenceRecord(raw, nowMs = Date.now()) {
  const lastChangedAtMillis = Number(raw?.lastChangedAtMillis) || 0;
  const rawOnline = Boolean(raw?.online);
  const online = isPresenceRecordOnline({ online: rawOnline, lastChangedAtMillis }, nowMs);
  return {
    userId: String(raw?.userId || raw?.docId || raw?.id || ''),
    email: String(raw?.email || ''),
    displayName: String(raw?.displayName || ''),
    online,
    rawOnline,
    expired: rawOnline && !online,
    platform: String(raw?.platform || 'WEB').toUpperCase(),
    lastChangedAtMillis
  };
}

function normalizeCourseMatchKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\b(period|block|section|sec|room|rm|lab)\s*[a-z0-9-]+\b/gi, ' ')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim();
}

function normalizeCodeKey(code) {
  return String(code || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Finds the best matching Canvas course for a weekly timetable ClassSession
 * so clicking a class jumps directly to that class's assignments on the Due tab.
 */
export function findCourseForClassSession(session, courses = []) {
  if (!session || !Array.isArray(courses) || !courses.length) return null;

  const sessionCode = normalizeCodeKey(session.courseCode || session.code);
  const sessionName = normalizeCourseMatchKey(session.className || session.courseName || session.name);

  // 1. Exact course code match
  if (sessionCode) {
    const exactCode = courses.find((c) => {
      const code = normalizeCodeKey(c.courseCode || c.code);
      return code && code === sessionCode;
    });
    if (exactCode) return exactCode;
  }

  // 2. Exact normalized course name match
  if (sessionName) {
    const exactName = courses.find((c) => normalizeCourseMatchKey(c.name) === sessionName);
    if (exactName) return exactName;
  }

  // 3. Partial course code or name containment match
  if (sessionCode && sessionCode.length >= 3) {
    const partialCode = courses.find((c) => {
      const code = normalizeCodeKey(c.courseCode || c.code);
      return code && (code.includes(sessionCode) || sessionCode.includes(code));
    });
    if (partialCode) return partialCode;
  }

  if (sessionName && sessionName.length >= 3) {
    const partialName = courses.find((c) => {
      const name = normalizeCourseMatchKey(c.name);
      return name && name.length >= 3 && (name.includes(sessionName) || sessionName.includes(name));
    });
    if (partialName) return partialName;
  }

  return null;
}

/**
 * Formats the collapsible Announcements header title, count badge, and toggle button copy.
 * Accepts either an options object `{ totalCount, visibleCount, unreadCount, collapsed }`
 * or positional `(totalCount, unreadCount, collapsed)`.
 */
export function formatAnnouncementsHeaderMeta(totalOrOpts, unreadArg = 0, collapsedArg = false) {
  let totalRaw;
  let visibleRaw;
  let unreadRaw;
  let collapsed;
  if (totalOrOpts && typeof totalOrOpts === 'object') {
    totalRaw = totalOrOpts.totalCount;
    visibleRaw = totalOrOpts.visibleCount ?? totalOrOpts.totalCount;
    unreadRaw = totalOrOpts.unreadCount;
    collapsed = Boolean(totalOrOpts.collapsed);
  } else {
    totalRaw = totalOrOpts;
    visibleRaw = totalOrOpts;
    unreadRaw = unreadArg;
    collapsed = Boolean(collapsedArg);
  }
  const total = Math.max(0, Math.floor(Number(totalRaw) || 0));
  const visible = Math.max(0, Math.floor(Number(visibleRaw) || 0));
  const displayCount = visible > 0 ? visible : total;
  const unread = Math.max(0, Math.min(displayCount, Math.floor(Number(unreadRaw) || 0)));
  const countText = `${displayCount} ${displayCount === 1 ? 'announcement' : 'announcements'}`;
  const summary = unread > 0 ? `${countText} · ${unread} unread` : countText;
  const countBadge = collapsed
    ? (unread > 0 ? `${displayCount} · ${unread} unread` : `${displayCount}`)
    : (unread > 0 ? `${unread} unread · ${displayCount}` : `${displayCount}`);
  const heading = 'Announcements';
  const toggleLabel = collapsed ? `Show (${displayCount})` : 'Collapse';
  return { heading, countBadge, countText, summary, toggleLabel, total, visible: displayCount, unread };
}


