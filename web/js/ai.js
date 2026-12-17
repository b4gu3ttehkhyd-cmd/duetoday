import {
  currentIsoDayOfWeek,
  currentMinuteOfDay,
  evaluateClassStatusToday,
  formatCourseGrade,
  formatFullDueDateTime,
  formatPoints,
  formatTimeRange,
  fullDayLabel,
  isDueTodayCalendarDay,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  shortDayLabel
} from './formatters.js?v=32';
import { formatNoteScheduleSummary } from './note-reminder.js?v=2';

export function buildStudyDigest(state, nowMs = Date.now()) {
  const todayIso = currentIsoDayOfWeek(nowMs);
  const overdueItems = state.items.filter((it) => isItemOverdue(it, nowMs));
  const dueTodayPending = state.items.filter(
    (it) => !isItemDone(it) && !isItemOverdue(it, nowMs) && isDueTodayCalendarDay(it.dueAtMillis, nowMs)
  );
  const todayClasses = state.classes.filter((c) => Number(c.dayOfWeek) === todayIso);
  const activeNotes = state.notes.filter((n) => !n.completed);
  const upcomingPending = state.items.filter((it) => !isItemDone(it)).length;

  return {
    courseCount: state.courses.length,
    dueTodayCount: dueTodayPending.length,
    overdueCount: overdueItems.length,
    upcomingCount: upcomingPending,
    classesTodayCount: todayClasses.length,
    activeNotesCount: activeNotes.length,
    overdueItems,
    dueTodayPending,
    todayClasses,
    activeNotes
  };
}

export function buildSuggestedPrompts(state, nowMs = Date.now()) {
  const digest = buildStudyDigest(state, nowMs);
  const prompts = [];
  const topUrgent = digest.overdueItems[0] || digest.dueTodayPending[0];
  if (topUrgent?.title) {
    prompts.push(`Help me finish "${topUrgent.title.slice(0, 36)}"`);
  }
  if (digest.overdueCount > 0 || digest.dueTodayCount > 0) {
    prompts.push('Build my study plan for today');
    prompts.push('What should I prioritize first?');
  } else if (digest.upcomingCount > 0) {
    prompts.push("What's coming up this week?");
    prompts.push('Help me get ahead on assignments');
  } else {
    prompts.push('Plan my study routine for today');
  }

  const excludedGrades = state.excludedGradeCourseIds instanceof Set ? state.excludedGradeCourseIds : new Set();
  const graded = state.courses
    .filter((c) => {
      const cid = String(c.courseId ?? c.docId ?? '').trim();
      return !excludedGrades.has(cid) && typeof c.currentScore === 'number' && !Number.isNaN(c.currentScore);
    })
    .sort((a, b) => a.currentScore - b.currentScore);
  if (graded.length) {
    const label = (graded[0].courseCode || graded[0].name || 'my lowest class').slice(0, 24);
    prompts.push(`How can I raise my grade in ${label}?`);
  } else if (digest.classesTodayCount > 0) {
    prompts.push("Prep me for today's classes");
  }

  if (digest.activeNotesCount > 0) {
    prompts.push('Turn my notes & tasks into an action list');
  }
  return Array.from(new Set(prompts)).slice(0, 4);
}

export function buildAssignmentHelpPrompt(item, course, nowMs = Date.now(), { isGradeExcluded = false } = {}) {
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const dueText = formatFullDueDateTime(item.dueAtMillis, isAllDay);
  const status = isItemGradedMissing(item)
    ? 'Graded · Missing'
    : isItemMissingOnly(item)
      ? 'Missing'
      : isItemDone(item) && item.canvasLate
        ? (item.canvasGraded ? 'Graded · Late' : 'Submitted · Late')
        : item.canvasSubmitted
          ? 'Submitted'
          : item.canvasGraded
            ? 'Graded'
            : item.localCompleted
              ? 'Checked off'
              : isItemLate(item, nowMs)
                ? 'Late'
                : 'To Do';
  const pointsText = formatPoints(item.pointsPossible) || 'Not specified';
  const gradeText = isGradeExcluded ? null : (course ? formatCourseGrade(course) : null);
  const courseName = course?.name || item.courseName || 'Course';
  const desc = (item.descriptionPlain || '').trim().slice(0, 1800);

  const lines = [
    'Help me with this specific assignment:',
    `- Title: ${item.title || 'Untitled item'}`,
    `- Course: ${courseName}${gradeText ? ` (Current grade: ${gradeText})` : ''}`,
    `- Type: ${item.itemType || 'Assignment'}`,
    `- Due: ${dueText} (${status})`,
    `- Points: ${pointsText}`
  ];
  if (desc) {
    lines.push('- Instructions/Details:', desc);
  }
  lines.push(
    '',
    'Break down what I need to do, give me a step-by-step plan or outline to get started, and ask if I want you to explain any concept or check my draft.'
  );
  return lines.join('\n');
}

export function buildAnnouncementHelpPrompt(announcement) {
  const postedText = announcement?.postedAtMillis
    ? formatFullDueDateTime(announcement.postedAtMillis, false)
    : 'Recently';
  const body = String(announcement?.messagePlain || '').trim().slice(0, 2400);
  const lines = [
    'Summarize this Canvas course announcement and tell me if there are any deadlines, schedule changes, or action items I need to handle:',
    `- Title: ${announcement?.title || 'Untitled announcement'}`,
    `- Course: ${announcement?.courseName || 'Course'}`,
    `- Posted: ${postedText}`
  ];
  if (announcement?.authorName && String(announcement.authorName).trim()) {
    lines.push(`- Posted by: ${String(announcement.authorName).trim()}`);
  }
  if (body) {
    lines.push('- Message:', body);
  } else {
    lines.push('- Message: (No message body synced yet.)');
  }
  return lines.join('\n');
}

export function buildNoteHelpPrompt(note) {
  const reminderText = formatNoteScheduleSummary(note) || 'No reminder set';
  const status = note?.completed ? 'Done' : 'To Do';
  const body = String(note?.body || '').trim().slice(0, 2400);
  const lines = [
    'Help me with this personal note / task:',
    `- Title: ${note?.title || 'Untitled note'}`,
    `- Status: ${status}${note?.pinned ? ' (Pinned)' : ''}`,
    `- Reminder: ${reminderText}`
  ];
  if (body) {
    lines.push('- Details:', body);
  }
  lines.push(
    '',
    'Help me organize this into clear next steps, answer any questions in it, or suggest how to tackle it efficiently.'
  );
  return lines.join('\n');
}

export function buildWorkspaceSnapshot(state, nowMs = Date.now()) {
  const todayIso = currentIsoDayOfWeek(nowMs);
  const nowMin = currentMinuteOfDay(nowMs);
  const digest = buildStudyDigest(state, nowMs);
  const studentName = state.profile?.displayName || state.user?.displayName || 'Student';
  const courseById = new Map();
  for (const c of state.courses) {
    const id = c.courseId ?? c.docId;
    if (id != null && id !== '') courseById.set(String(id), c);
  }

  const lines = [
    `CURRENT TIME: ${new Date(nowMs).toLocaleString()}`,
    `STUDENT: ${studentName}`,
    ''
  ];

  lines.push(`=== COURSES & LIVE GRADES (${state.courses.length}) ===`);
  if (!state.courses.length) {
    lines.push('No Canvas courses synced yet.');
  } else {
    const excludedGrades = state.excludedGradeCourseIds instanceof Set ? state.excludedGradeCourseIds : new Set();
    for (const c of state.courses) {
      const cid = String(c.courseId ?? c.docId ?? '');
      const grade = excludedGrades.has(cid)
        ? 'Grades turned off (non-graded class)'
        : (formatCourseGrade(c) || 'No grade posted');
      const pending = state.items.filter((it) => !isItemDone(it) && String(it.courseId ?? '') === cid).length;
      const code = c.courseCode && c.courseCode !== c.name ? ` [${c.courseCode}]` : '';
      lines.push(`- ${c.name}${code} | Grade: ${grade} | Pending items: ${pending}`);
    }
  }
  lines.push('');

  const formatItemLine = (it) => {
    const cName = courseById.get(String(it.courseId ?? ''))?.name || it.courseName || 'Course';
    const dueLabel = formatFullDueDateTime(it.dueAtMillis, Boolean(it.allDay ?? it.isAllDay));
    const pts = formatPoints(it.pointsPossible);
    const statusFlag = isItemGradedMissing(it)
      ? ' [GRADED · MISSING]'
      : isItemMissingOnly(it)
        ? ' [MISSING]'
        : isItemLate(it, nowMs)
          ? (isItemDone(it) && it.canvasGraded ? ' [GRADED · LATE]' : ' [LATE]')
          : '';
    const out = [`- [${cName}] ${it.title || 'Untitled'} (${it.itemType || 'ITEM'})${statusFlag} | Due: ${dueLabel}${pts ? ` | ${pts}` : ''}`];
    if (it.descriptionPlain && it.descriptionPlain.trim()) {
      out.push(`  Details: ${it.descriptionPlain.replace(/\s+/g, ' ').trim().slice(0, 260)}`);
    }
    return out;
  };

  lines.push(`=== OVERDUE / MISSING WORK (${digest.overdueItems.length}) ===`);
  if (!digest.overdueItems.length) {
    lines.push('None.');
  } else {
    for (const it of digest.overdueItems.slice(0, 15)) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  lines.push(`=== DUE TODAY PENDING (${digest.dueTodayPending.length}) ===`);
  if (!digest.dueTodayPending.length) {
    lines.push('None pending for today.');
  } else {
    for (const it of digest.dueTodayPending) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  const urgentIds = new Set([...digest.overdueItems, ...digest.dueTodayPending].map((it) => it.docId));
  const upcoming = state.items.filter((it) => !isItemDone(it) && !urgentIds.has(it.docId));
  lines.push(`=== UPCOMING & OTHER PENDING WORK (${upcoming.length}) ===`);
  if (!upcoming.length) {
    lines.push('No other pending assignments.');
  } else {
    for (const it of upcoming.slice(0, 25)) {
      lines.push(...formatItemLine(it));
    }
  }
  lines.push('');

  lines.push(`=== TODAY'S CLASSES (${fullDayLabel(todayIso)}, ${digest.todayClasses.length}) ===`);
  if (!digest.todayClasses.length) {
    lines.push('No classes scheduled today.');
  } else {
    for (const s of digest.todayClasses) {
      const status = evaluateClassStatusToday(s.startMinuteOfDay, s.endMinuteOfDay, nowMin);
      const room = s.location ? ` | Room: ${s.location}` : '';
      const teacher = s.instructor ? ` | Teacher: ${s.instructor}` : '';
      lines.push(`- ${formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)}: ${s.className} [${status.label}]${room}${teacher}`);
    }
  }
  if (state.classes.length) {
    lines.push('Weekly Schedule Summary:');
    for (let d = 1; d <= 7; d += 1) {
      const dayList = state.classes
        .filter((s) => Number(s.dayOfWeek) === d)
        .sort((a, b) => a.startMinuteOfDay - b.startMinuteOfDay);
      if (dayList.length) {
        lines.push(
          `  ${shortDayLabel(d)}: ${dayList.map((s) => `${s.className} (${formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)})`).join(', ')}`
        );
      }
    }
  }
  lines.push('');

  lines.push(`=== PERSONAL NOTES & TO-DOS (${digest.activeNotes.length} active) ===`);
  if (!digest.activeNotes.length) {
    lines.push('No active personal notes.');
  } else {
    for (const n of digest.activeNotes.slice(0, 15)) {
      const pin = n.pinned ? '[PINNED] ' : '';
      const remLabel = formatNoteScheduleSummary(n, nowMs);
      const rem = remLabel ? ` | Reminder: ${remLabel}` : '';
      const body = n.body ? ` — ${n.body.replace(/\s+/g, ' ').trim().slice(0, 180)}` : '';
      lines.push(`- ${pin}${n.title}${rem}${body}`);
    }
  }
  lines.push('');

  const recentAnnouncements = Array.isArray(state.announcements) ? state.announcements : [];
  lines.push(`=== RECENT CANVAS ANNOUNCEMENTS (${recentAnnouncements.length}) ===`);
  if (!recentAnnouncements.length) {
    lines.push('No Canvas announcements synced yet.');
  } else {
    for (const ann of recentAnnouncements.slice(0, 8)) {
      const posted = ann.postedAtMillis ? formatFullDueDateTime(ann.postedAtMillis, false) : 'Recent';
      const author = ann.authorName ? ` by ${ann.authorName}` : '';
      const unreadTag = ann.read ? '' : ' [UNREAD]';
      lines.push(`- [${ann.courseName || 'Canvas'}] ${ann.title || 'Announcement'}${unreadTag} (${posted}${author})`);
      if (ann.messagePlain && ann.messagePlain.trim()) {
        lines.push(`  Message: ${ann.messagePlain.replace(/\s+/g, ' ').trim().slice(0, 260)}`);
      }
    }
  }

  return lines.join('\n').trim();
}

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per image
export const MAX_ICS_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB per .ics file
const MAX_IMAGE_DIMENSION_INPUT_PX = 12000;
const IMAGE_DECODE_TIMEOUT_MS = 15000;

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp'
]);
const SUPPORTED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
]);

export function validateImageUploadFile(file) {
  if (!file) {
    return 'Please select an image file (PNG, JPG, WebP, GIF, or BMP, up to 10 MB).';
  }
  const name = String(file.name || '').trim();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase().trim();

  if (HEIC_MIME_TYPES.has(mime) || ext === 'heic' || ext === 'heif') {
    return 'HEIC/HEIF photos aren’t supported directly in this browser. Take a screenshot or export as PNG, JPG, or WebP, or use the Paste / .ics tab.';
  }
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      return `“${name || 'Selected file'}” is empty or unreadable.`;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `“${name || 'Image'}” is ${mb} MB. Images must be 10 MB or smaller.`;
    }
  }
  const hasSupportedMime = mime && SUPPORTED_IMAGE_MIME_TYPES.has(mime);
  const hasSupportedExt = ext && SUPPORTED_IMAGE_EXTS.has(ext);
  if (!hasSupportedMime && !hasSupportedExt) {
    return 'Unsupported image format. Please choose a PNG, JPG, WebP, GIF, or BMP file (up to 10 MB).';
  }
  return null;
}

export function validateIcsUploadFile(file) {
  if (!file) {
    return 'Please select a .ics calendar file (up to 5 MB).';
  }
  const name = String(file.name || '').trim();
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase().trim();
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      return `“${name || 'Calendar file'}” is empty.`;
    }
    if (file.size > MAX_ICS_UPLOAD_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `“${name || 'Calendar file'}” is ${mb} MB. Calendar (.ics) files must be 5 MB or smaller.`;
    }
  }
  const isCalendarType =
    ext === 'ics' ||
    ext === 'ical' ||
    mime === 'text/calendar' ||
    mime === 'application/ics';
  if (!isCalendarType) {
    return 'Unsupported file format. Please choose an iCalendar (.ics) file (up to 5 MB).';
  }
  return null;
}

export async function readValidatedIcsFileText(file) {
  const err = validateIcsUploadFile(file);
  if (err) throw new Error(err);
  const text = await file.text();
  if (!text || !text.trim()) {
    throw new Error('This .ics file is empty.');
  }
  if (!/BEGIN:V(?:CALENDAR|EVENT)/i.test(text)) {
    throw new Error('This file does not look like a valid .ics calendar (missing VCALENDAR data).');
  }
  return text;
}

export function resizeImageFileToAttachment(file, maxPx = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const validationErr = validateImageUploadFile(file);
    if (validationErr) {
      reject(new Error(validationErr));
      return;
    }

    let settled = false;
    const reader = new FileReader();
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        reader.abort();
      } catch {
        // Ignore abort errors
      }
      reject(new Error('Reading this image timed out. Try a smaller PNG or JPG screenshot (under 10 MB).'));
    }, IMAGE_DECODE_TIMEOUT_MS);

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };

    reader.onerror = () => finish(new Error('Could not read the selected image. The file may be corrupted.'));
    reader.onload = () => {
      if (settled) return;
      const img = new Image();
      img.onerror = () =>
        finish(new Error('Could not decode this image. It may be corrupted or an unsupported format (try PNG, JPG, or WebP).'));
      img.onload = () => {
        if (settled) return;
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
            finish(new Error('This image appears corrupted or has empty dimensions.'));
            return;
          }
          if (w > MAX_IMAGE_DIMENSION_INPUT_PX || h > MAX_IMAGE_DIMENSION_INPUT_PX) {
            finish(new Error('Image resolution is too large to process safely (max 12,000 px per side).'));
            return;
          }
          const longest = Math.max(w, h);
          if (longest > maxPx && longest > 0) {
            const scale = maxPx / longest;
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(new Error('Your browser could not allocate an image canvas for this file.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1] || '';
          if (!base64) {
            finish(new Error('Could not encode the selected image. Try a standard PNG or JPG screenshot.'));
            return;
          }
          finish(null, {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'image',
            name: file.name || 'image.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: file.size || 0,
            base64,
            previewUrl: dataUrl
          });
        } catch (err) {
          finish(new Error(err?.message || 'Could not process the selected image.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
