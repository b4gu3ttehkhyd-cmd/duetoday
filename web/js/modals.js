import { el, icon, isSafeExternalUrl } from './dom.js?v=85';
import {
  COURSE_PALETTE,
  alignEndDateWithStartTime,
  computeNextNoteTriggerMillis,
  courseColor,
  formatAssignmentGrade,
  formatCountdownBadge,
  formatFullDueDateTime,
  formatNoteDateRange,
  formatNoteReminderBadge,
  formatNoteTimeOfDay,
  formatPoints,
  formatShortDateTime,
  formatTimeRange,
  inputTimeToMinute,
  isDailyRangeNote,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  minuteToInputTime,
  parseTeacherComments,
  remainingNoteAlertsCount,
  shortDayLabel,
  totalDaysInNoteRange
} from './formatters.js?v=31';
import { resizeImageFileToAttachment } from './ai.js?v=88';

function createModalShell(title, onClose, bodyChildren, footerChildren = []) {
  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => {
        if (e.target === backdrop) onClose();
      }
    },
    el(
      'div',
      { className: 'modal-sheet' },
      el(
        'div',
        { className: 'row-between' },
        el('h2', { className: 'heading-md' }, title),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'aria-label': 'Close dialog',
            onClick: onClose
          },
          icon('close', 20)
        )
      ),
      ...bodyChildren,
      footerChildren.length ? el('div', { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } }, ...footerChildren) : null
    )
  );
  return backdrop;
}

export function renderIosInstallModal({ platform, onClose, onCopyLink }) {
  const body = [];

  if (platform.isStandalone) {
    body.push(
      el(
        'div',
        { className: 'info-callout' },
        el('strong', {}, 'Already installed on your Home Screen'),
        el('span', { className: 'muted' }, 'You are currently running DueToday in full-screen app mode.')
      )
    );
  } else if (platform.isIOS && !platform.isIOSSafari) {
    body.push(
      el(
        'div',
        { className: 'info-callout warn' },
        el('strong', {}, 'Open this page in Safari to install'),
        el('span', {}, 'Apple requires Safari to add Home Screen apps on iPhone and iPad. Copy the link below and open it in Safari.'),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            style: { alignSelf: 'flex-start', marginTop: '4px' },
            onClick: onCopyLink
          },
          'Copy Link for Safari'
        )
      )
    );
  }

  body.push(
    el(
      'p',
      { className: 'muted', style: { margin: '0' } },
      'Install DueToday directly to your iPhone or iPad Home Screen for a full-screen app experience with real-time cloud sync — no App Store required.'
    ),
    el(
      'div',
      { className: 'stack-sm' },
      iosStepCard(1, 'Open in Safari & tap Share', 'Tap the Share icon at the bottom of Safari (or top-right on iPad).', icon('shareIos', 18)),
      iosStepCard(2, 'Tap "Add to Home Screen"', 'Scroll down the share sheet until you see "Add to Home Screen" and tap it.', icon('plus', 18)),
      iosStepCard(3, 'Tap "Add" to finish', 'DueToday will appear on your Home Screen with its app icon and open full-screen.', icon('check', 18))
    ),
    el(
      'div',
      { className: 'info-callout' },
      el('strong', {}, 'Why Safari Home Screen?'),
      el('span', { className: 'muted' }, 'Apple restricts direct app file downloads outside the App Store. Installing DueToday via Safari gives iPhone & iPad users the full synced planner with offline shell support.')
    )
  );

  return createModalShell(
    'Install on iPhone & iPad',
    onClose,
    body,
    [
      el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onCopyLink }, 'Copy Page Link'),
      el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onClose }, 'Got It')
    ]
  );
}

function iosStepCard(stepNumber, heading, description, iconEl) {
  return el(
    'div',
    { className: 'card-subtle row-gap', style: { alignItems: 'flex-start' } },
    el(
      'div',
      {
        className: 'badge badge-primary',
        style: { width: '32px', height: '32px', justifyContent: 'center', borderRadius: '10px', flexShrink: '0' }
      },
      String(stepNumber)
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '2px', flex: '1' } },
      el('div', { className: 'row-gap', style: { gap: '6px' } }, el('strong', { className: 'heading-sm' }, heading), iconEl),
      el('span', { className: 'muted', style: { fontSize: '13.5px' } }, description)
    )
  );
}

export function renderAssignmentDetailModal({
  item,
  course,
  isRefreshingSubmission = false,
  canRefreshSubmission = false,
  proxyNeedsCommentsUpdate = false,
  onRefreshSubmission,
  onClose,
  onToggleComplete,
  onAskGemini,
  onStartFocus
}) {
  const done = isItemDone(item);
  const color = courseColor(course?.colorIndex ?? item.courseColorIndex ?? 0);
  const points = formatPoints(item.pointsPossible);
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const countdown = formatCountdownBadge(item.dueAtMillis, isAllDay, done);
  const overdue = isItemOverdue(item);
  const externalUrl = item.htmlUrl || item.canvasUrl || '';
  const hasValidUrl = isSafeExternalUrl(externalUrl);

  const missingOnly = isItemMissingOnly(item);
  const gradedMissing = isItemGradedMissing(item);
  const late = isItemLate(item);
  const gradeDisplay = formatAssignmentGrade(item);
  const teacherComments = parseTeacherComments(item.teacherCommentsJson);

  const statusChips = [];
  if (gradedMissing) {
    const label = gradeDisplay
      ? `Graded · Missing (${gradeDisplay.compactBadge})`
      : 'Graded · Missing';
    statusChips.push(el('span', { className: 'badge badge-error' }, label));
  } else if (missingOnly) {
    statusChips.push(el('span', { className: 'badge badge-error' }, 'Missing'));
  } else if (done && item.canvasLate && item.canvasGraded) {
    const scoreText = gradeDisplay
      ? `Graded · Late (${gradeDisplay.compactBadge})`
      : 'Graded · Late';
    statusChips.push(el('span', { className: 'badge badge-secondary' }, scoreText));
  } else if (done && item.canvasLate) {
    statusChips.push(el('span', { className: 'badge badge-secondary' }, 'Submitted · Late'));
  } else if (item.canvasGraded) {
    const scoreText = gradeDisplay
      ? `Graded • ${gradeDisplay.compactBadge}`
      : 'Graded';
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, scoreText));
  } else if (item.canvasSubmitted) {
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, 'Submitted in Canvas'));
  } else if (item.localCompleted) {
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, 'Marked Done'));
  } else if (late || overdue) {
    statusChips.push(el('span', { className: 'badge badge-secondary' }, 'Late'));
  } else {
    statusChips.push(el('span', { className: 'badge badge-primary' }, countdown));
  }

  if (points) {
    statusChips.push(el('span', { className: 'badge badge-neutral' }, points));
  }
  if (item.itemType) {
    statusChips.push(el('span', { className: 'badge badge-neutral' }, formatItemTypeLabel(item.itemType)));
  }

  const body = [
    el(
      'div',
      { className: 'row-gap' },
      el('span', { className: 'course-dot', style: { backgroundColor: color } }),
      el('span', { className: 'muted', style: { fontWeight: '600', fontSize: '13.5px' } }, course?.name || item.courseName || 'Course')
    ),
    el('h3', { className: 'heading-md', style: { fontSize: '20px' } }, item.title || 'Untitled item'),
    el('div', { className: 'row-wrap' }, ...statusChips)
  ];

  // Prominent Your Grade card when graded or score/grade is posted
  if (gradeDisplay || item.canvasGraded) {
    const gradeTone = gradedMissing
      ? 'is-error'
      : late
        ? 'is-late'
        : 'is-graded';
    const gradedOnStr = formatShortDateTime(item.gradedAtMillis);
    body.push(
      el(
        'div',
        { className: `detail-grade-card ${gradeTone}` },
        el('span', { className: 'detail-grade-label' }, 'Your Grade'),
        gradeDisplay
          ? el(
              'div',
              { className: 'detail-grade-main' },
              el('span', { className: 'detail-grade-score' }, gradeDisplay.primaryText),
              gradeDisplay.secondaryText
                ? el('span', { className: 'detail-grade-secondary' }, gradeDisplay.secondaryText)
                : null
            )
          : el('strong', { style: { fontSize: '15px' } }, 'Graded — score not posted yet'),
        gradedOnStr
          ? el('span', { className: 'detail-grade-sub' }, `Graded ${gradedOnStr}`)
          : null
      )
    );
  }

  body.push(
    el(
      'div',
      { className: 'card-subtle stack-sm', style: { gap: '4px' } },
      el('span', { className: 'field-label' }, 'Due Date'),
      el('strong', { style: { fontSize: '14.5px' } }, formatFullDueDateTime(item.dueAtMillis, isAllDay))
    )
  );

  // Teacher Comments section
  const showCommentsSection = Boolean(
    teacherComments.length > 0 ||
    item.canvasGraded ||
    item.canvasSubmitted ||
    isRefreshingSubmission ||
    canRefreshSubmission
  );
  if (showCommentsSection) {
    const commentNodes = [];
    if (teacherComments.length > 0) {
      commentNodes.push(
        el(
          'div',
          { className: 'detail-comments-list' },
          ...teacherComments.map((c) => {
            const initial = (c.authorName || 'I').trim().charAt(0).toUpperCase() || 'I';
            const timeLabel = formatShortDateTime(c.createdAtMillis);
            return el(
              'article',
              { className: 'detail-comment-card' },
              el(
                'div',
                { className: 'detail-comment-head' },
                el('span', { className: 'detail-comment-avatar', 'aria-hidden': 'true' }, initial),
                el(
                  'div',
                  { className: 'detail-comment-meta' },
                  el('span', { className: 'detail-comment-author' }, c.authorName),
                  timeLabel ? el('span', { className: 'detail-comment-time' }, timeLabel) : null
                )
              ),
              el('p', { className: 'detail-comment-body' }, c.comment)
            );
          })
        )
      );
    } else if (isRefreshingSubmission) {
      commentNodes.push(
        el('div', { className: 'detail-comments-empty' }, 'Checking Canvas for grade and teacher comments…')
      );
    } else {
      commentNodes.push(
        el(
          'div',
          { className: 'detail-comments-empty' },
          el('span', {}, 'No teacher comments on this assignment yet.'),
          proxyNeedsCommentsUpdate
            ? el(
                'span',
                { className: 'detail-comments-hint' },
                'Tip: Update your Cloudflare Worker with the latest worker.js (or sync on Android) to load teacher comments directly on Web.'
              )
            : null
        )
      );
    }

    body.push(
      el(
        'section',
        { className: 'detail-comments-section' },
        el(
          'div',
          { className: 'detail-comments-header' },
          el(
            'div',
            { className: 'detail-comments-title-wrap' },
            icon('chat', 16),
            el('span', { className: 'field-label', style: { margin: '0' } }, 'Teacher Comments'),
            teacherComments.length > 0
              ? el('span', { className: 'detail-comments-count' }, String(teacherComments.length))
              : null
          ),
          canRefreshSubmission && onRefreshSubmission
            ? el(
                'button',
                {
                  type: 'button',
                  className: `icon-btn${isRefreshingSubmission ? ' is-spinning' : ''}`,
                  'aria-label': 'Refresh grade and teacher comments',
                  title: 'Refresh grade & comments',
                  disabled: isRefreshingSubmission,
                  onClick: () => onRefreshSubmission(item)
                },
                icon('refresh', 18)
              )
            : null
        ),
        ...commentNodes
      )
    );
  }

  if (item.descriptionPlain && item.descriptionPlain.trim()) {
    body.push(
      el(
        'div',
        { className: 'stack-sm', style: { gap: '6px' } },
        el('span', { className: 'field-label' }, 'Details'),
        el('div', { className: 'detail-description' }, item.descriptionPlain.trim())
      )
    );
  }

  const footer = [];
  if (onStartFocus) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: () => {
            onClose();
            onStartFocus(item, course);
          }
        },
        icon('timer', 16),
        'Focus (25m)'
      )
    );
  }
  if (onAskGemini) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          onClick: () => {
            onClose();
            onAskGemini(item, course);
          }
        },
        icon('sparkle', 16),
        'Ask Gemini'
      )
    );
  }
  if (hasValidUrl) {
    footer.push(
      el(
        'a',
        {
          href: externalUrl.trim(),
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-outline btn-sm'
        },
        icon('external', 16),
        'Open in Canvas'
      )
    );
  }
  footer.push(
    el(
      'button',
      {
        type: 'button',
        className: done ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
        onClick: async () => {
          onClose();
          await onToggleComplete(item);
        }
      },
      done ? icon('refresh', 16) : icon('check', 16),
      done ? 'Mark as Due' : 'Mark Done'
    )
  );

  return createModalShell('Assignment Details', onClose, body, footer);
}

function formatItemTypeLabel(raw) {
  const map = {
    ASSIGNMENT: 'Assignment',
    QUIZ: 'Quiz',
    DISCUSSION: 'Discussion',
    CALENDAR_EVENT: 'Event',
    PLANNER_NOTE: 'Planner Note',
    ANNOUNCEMENT: 'Announcement'
  };
  return map[raw] || String(raw).replace(/_/g, ' ');
}

export function renderClassModal({ session, defaultDay, onClose, onSave, onDelete }) {
  const isEdit = Boolean(session?.docId);
  const draft = {
    className: session?.className || '',
    courseCode: session?.courseCode || '',
    location: session?.location || '',
    instructor: session?.instructor || '',
    days: new Set(isEdit ? [session.dayOfWeek || 1] : [defaultDay || 1]),
    startTime: minuteToInputTime(session?.startMinuteOfDay ?? 540),
    endTime: minuteToInputTime(session?.endMinuteOfDay ?? 590),
    colorIndex: session?.colorIndex ?? 0,
    reminderEnabled: session ? Boolean(session.reminderEnabled) : true,
    reminderMinutesBefore: session?.reminderMinutesBefore ?? 15
  };

  let busy = false;
  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });

  const nameInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'e.g., Calculus II',
    maxlength: '160',
    value: draft.className,
    onInput: (e) => { draft.className = e.target.value; }
  });
  const codeInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'e.g., MATH 201',
    maxlength: '80',
    value: draft.courseCode,
    onInput: (e) => { draft.courseCode = e.target.value; }
  });
  const roomInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'e.g., Science Hall 304',
    maxlength: '160',
    value: draft.location,
    onInput: (e) => { draft.location = e.target.value; }
  });
  const instructorInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'e.g., Prof. Rivera',
    maxlength: '120',
    value: draft.instructor,
    onInput: (e) => { draft.instructor = e.target.value; }
  });
  const startInput = el('input', {
    className: 'input',
    type: 'time',
    value: draft.startTime,
    onInput: (e) => { draft.startTime = e.target.value; }
  });
  const endInput = el('input', {
    className: 'input',
    type: 'time',
    value: draft.endTime,
    onInput: (e) => { draft.endTime = e.target.value; }
  });

  const dayButtons = [];
  const dayRow = el('div', { className: 'day-strip' });
  for (let d = 1; d <= 7; d++) {
    const btn = el(
      'button',
      {
        type: 'button',
        className: `day-pill${draft.days.has(d) ? ' selected' : ''}`,
        onClick: () => {
          if (draft.days.has(d)) {
            if (draft.days.size > 1) draft.days.delete(d);
          } else {
            draft.days.add(d);
          }
          dayButtons.forEach((b, idx) => {
            b.classList.toggle('selected', draft.days.has(idx + 1));
          });
        }
      },
      shortDayLabel(d)
    );
    dayButtons.push(btn);
    dayRow.appendChild(btn);
  }

  const swatchBtns = [];
  const swatchRow = el('div', { className: 'swatch-row' });
  COURSE_PALETTE.forEach((hex, idx) => {
    const btn = el('button', {
      type: 'button',
      className: `swatch-btn${draft.colorIndex === idx ? ' selected' : ''}`,
      style: { backgroundColor: hex },
      'aria-label': `Color ${idx + 1}`,
      onClick: () => {
        draft.colorIndex = idx;
        swatchBtns.forEach((b, i) => b.classList.toggle('selected', i === idx));
      }
    });
    swatchBtns.push(btn);
    swatchRow.appendChild(btn);
  });

  const leadSelect = el(
    'select',
    {
      className: 'select',
      onChange: (e) => { draft.reminderMinutesBefore = Number(e.target.value); }
    },
    ...[5, 10, 15, 30, 60].map((m) => {
      const opt = el('option', { value: String(m) }, `${m} minutes before`);
      if (m === draft.reminderMinutesBefore) opt.selected = true;
      return opt;
    })
  );

  const reminderSwitch = el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(draft.reminderEnabled),
    'aria-label': 'Enable class reminder',
    className: `switch${draft.reminderEnabled ? ' on' : ''}`,
    onClick: () => {
      draft.reminderEnabled = !draft.reminderEnabled;
      reminderSwitch.classList.toggle('on', draft.reminderEnabled);
      reminderSwitch.setAttribute('aria-checked', String(draft.reminderEnabled));
      leadWrap.style.display = draft.reminderEnabled ? 'flex' : 'none';
    }
  });

  const leadWrap = el(
    'div',
    { className: 'field', style: { display: draft.reminderEnabled ? 'flex' : 'none' } },
    el('label', { className: 'field-label' }, 'Reminder Lead Time (Android app)'),
    leadSelect
  );

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        const startMin = inputTimeToMinute(draft.startTime, 540);
        const endMin = inputTimeToMinute(draft.endTime, 590);
        if (!draft.className.trim()) {
          showError('Please enter a class name.');
          return;
        }
        if (endMin <= startMin) {
          showError('End time must be after start time.');
          return;
        }
        busy = true;
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving…';
        try {
          await onSave({
            editingDocId: session?.docId || null,
            editingLocalId: session?.localId || null,
            className: draft.className,
            courseCode: draft.courseCode,
            location: draft.location,
            instructor: draft.instructor,
            daysOfWeek: Array.from(draft.days),
            startMinuteOfDay: startMin,
            endMinuteOfDay: endMin,
            colorIndex: draft.colorIndex,
            reminderEnabled: draft.reminderEnabled,
            reminderMinutesBefore: draft.reminderMinutesBefore
          });
          onClose();
        } catch (err) {
          showError(err?.message || 'Could not save class.');
          busy = false;
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? 'Save Changes' : 'Add Class';
        }
      }
    },
    isEdit ? 'Save Changes' : 'Add Class'
  );

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.style.display = 'flex';
  }

  const body = [
    errorBox,
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Class Name *'), nameInput),
    el(
      'div',
      { className: 'grid-2' },
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Course Code'), codeInput),
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Room / Location'), roomInput)
    ),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Instructor'), instructorInput),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, isEdit ? 'Meeting Day(s)' : 'Days of Week'), dayRow),
    el(
      'div',
      { className: 'grid-2' },
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Start Time'), startInput),
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'End Time'), endInput)
    ),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Accent Color'), swatchRow),
    el(
      'div',
      { className: 'switch-row' },
      el('span', { style: { fontWeight: '600', fontSize: '14px' } }, 'Class reminder'),
      reminderSwitch
    ),
    leadWrap
  ];

  const footer = [];
  if (isEdit) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger-outline btn-sm',
          style: { marginRight: 'auto' },
          onClick: async () => {
            if (busy) return;
            busy = true;
            try {
              await onDelete(session.docId);
              onClose();
            } catch (err) {
              showError(err?.message || 'Could not delete class.');
              busy = false;
            }
          }
        },
        'Delete'
      )
    );
  }
  footer.push(
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
    saveBtn
  );

  return createModalShell(isEdit ? 'Edit Class' : 'Add Class', onClose, body, footer);
}

function toDateTimeLocalValue(epochMillis) {
  if (epochMillis == null) return '';
  const d = new Date(epochMillis);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toInputDateValue(epochMillis) {
  if (epochMillis == null) return '';
  const d = new Date(epochMillis);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toInputTimeValue(epochMillis) {
  if (epochMillis == null) return '07:00';
  const d = new Date(epochMillis);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addDaysToInputDate(dateStr, daysOffset) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + daysOffset, 12, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function parseDateAndTimeToMillis(dateStr, timeStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr && timeStr.includes(':') ? timeStr : '07:00').split(':').map(Number);
  if ([y, m, d, hh, mm].some((n) => Number.isNaN(n))) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export function renderNoteDetailModal({
  note,
  onClose,
  onEdit,
  onToggleComplete,
  onTogglePin,
  onDelete,
  onCopy
}) {
  const color = courseColor(note?.colorIndex ?? 0);
  const done = Boolean(note?.completed);
  const pinned = Boolean(note?.pinned);
  const nowMs = Date.now();
  const hasReminder = note?.remindAtMillis != null;
  const isDailyRange = isDailyRangeNote(note);
  const nextTrigger = computeNextNoteTriggerMillis(note, nowMs);
  const remainingAlerts = remainingNoteAlertsCount(note, nowMs);
  const totalDays = isDailyRange ? totalDaysInNoteRange(note.remindAtMillis, note.remindEndAtMillis) : 1;

  let confirmDeleteStep = false;
  let busy = false;

  const createdText = note?.createdAtMillis ? formatShortDateTime(note.createdAtMillis) : '';
  const updatedText = note?.updatedAtMillis && note.updatedAtMillis !== note.createdAtMillis
    ? formatShortDateTime(note.updatedAtMillis)
    : '';
  const metaParts = [];
  if (createdText) metaParts.push(`Created ${createdText}`);
  if (updatedText) metaParts.push(`Updated ${updatedText}`);

  const body = [
    el(
      'div',
      { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el(
          'span',
          { className: done ? 'badge badge-tertiary' : 'badge badge-primary' },
          done ? 'Completed' : 'Active'
        ),
        pinned ? el('span', { className: 'badge badge-secondary' }, icon('pin', 12), 'Pinned') : null
      ),
      el(
        'div',
        { className: 'row-gap', style: { gap: '6px' } },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            style: { minHeight: '36px' },
            onClick: async () => {
              if (busy) return;
              await onTogglePin?.(note);
            }
          },
          icon('pin', 14),
          pinned ? 'Unpin' : 'Pin'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            style: { minHeight: '36px' },
            onClick: () => onCopy?.(note)
          },
          icon('copy', 14),
          'Copy'
        )
      )
    ),
    el(
      'div',
      { className: 'note-detail-hero' },
      el('h3', { className: `note-detail-title${done ? ' is-done' : ''}` }, note?.title || 'Untitled Note'),
      metaParts.length
        ? el('div', { className: 'note-detail-meta' }, metaParts.join(' • '))
        : null
    )
  ];

  if (hasReminder) {
    const scheduleHeadline = isDailyRange
      ? `${formatNoteDateRange(note.remindAtMillis, note.remindEndAtMillis)} · Daily at ${formatNoteTimeOfDay(note.remindAtMillis)}`
      : formatFullDueDateTime(note.remindAtMillis, false);
    const nextAlertText = done
      ? 'Completed (paused)'
      : nextTrigger
        ? formatFullDueDateTime(nextTrigger, false)
        : 'Schedule finished';
    const alertsLeftText = isDailyRange
      ? `${remainingAlerts} of ${totalDays} ${totalDays === 1 ? 'day' : 'days'} left`
      : (nextTrigger ? '1 alert scheduled' : 'Past due');

    body.push(
      el(
        'div',
        { className: 'note-detail-schedule-card' },
        el(
          'div',
          { className: 'row-between', style: { gap: '8px' } },
          el(
            'div',
            { className: 'row-gap', style: { gap: '6px' } },
            icon(isDailyRange ? 'repeat' : 'due', 16),
            el(
              'span',
              { className: 'field-label', style: { color: 'var(--ink)' } },
              isDailyRange ? 'Daily Repeating Reminder' : 'One-Time Reminder'
            )
          ),
          isDailyRange
            ? el('span', { className: 'badge badge-primary' }, `${totalDays} days`)
            : null
        ),
        el('strong', { style: { fontSize: '15px', lineHeight: '1.35' } }, scheduleHeadline),
        el(
          'div',
          { className: 'note-detail-schedule-stats' },
          el(
            'div',
            { className: 'note-detail-stat-box' },
            el('span', { className: 'field-label' }, 'Next Alert'),
            el('strong', { style: { fontSize: '13.5px' } }, nextAlertText)
          ),
          el(
            'div',
            { className: 'note-detail-stat-box' },
            el('span', { className: 'field-label' }, isDailyRange ? 'Remaining Alerts' : 'Status'),
            el('strong', { style: { fontSize: '13.5px' } }, alertsLeftText)
          )
        )
      )
    );
  } else {
    body.push(
      el(
        'div',
        { className: 'card-subtle row-between', style: { gap: '8px' } },
        el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'No reminder scheduled for this note.'),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              onClose();
              onEdit?.(note);
            }
          },
          'Add Reminder'
        )
      )
    );
  }

  body.push(
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('span', { className: 'field-label' }, 'Details'),
      el(
        'div',
        { className: 'detail-description' },
        note?.body && String(note.body).trim()
          ? String(note.body).trim()
          : 'No details written yet. Tap Edit Note to add study steps, checklists, or links.'
      )
    )
  );

  const deleteBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-danger-outline btn-sm',
      style: { marginRight: 'auto' },
      onClick: async () => {
        if (busy) return;
        if (!confirmDeleteStep) {
          confirmDeleteStep = true;
          deleteBtn.textContent = 'Confirm Delete';
          return;
        }
        busy = true;
        deleteBtn.disabled = true;
        deleteBtn.textContent = 'Deleting…';
        try {
          await onDelete?.(note.docId);
          onClose();
        } catch {
          busy = false;
          confirmDeleteStep = false;
          deleteBtn.disabled = false;
          deleteBtn.textContent = 'Delete';
        }
      }
    },
    icon('trash', 15),
    'Delete'
  );

  const footer = [
    deleteBtn,
    el(
      'button',
      {
        type: 'button',
        className: done ? 'btn btn-outline btn-sm' : 'btn btn-tonal btn-sm',
        onClick: async () => {
          if (busy) return;
          await onToggleComplete?.(note);
        }
      },
      done ? icon('refresh', 16) : icon('check', 16),
      done ? 'Mark Active' : 'Mark Done'
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        onClick: () => {
          onClose();
          onEdit?.(note);
        }
      },
      icon('edit', 15),
      'Edit Note'
    )
  ];

  return createModalShell('Note Details', onClose, body, footer);
}

export function renderNoteModal({ note, onClose, onSave, onDelete }) {
  const isEdit = Boolean(note?.docId);
  const nowMs = Date.now();
  const defaultTomorrowMs = nowMs + 86400000;
  const existingDaily = isDailyRangeNote(note);
  const existingHasReminder = note?.remindAtMillis != null;

  const initialStartDate = toInputDateValue(note?.remindAtMillis ?? nowMs);
  const initialEndDate = toInputDateValue(
    note?.remindEndAtMillis ?? (note?.remindAtMillis ? note.remindAtMillis + 6 * 86400000 : nowMs + 6 * 86400000)
  );
  const initialTime = note?.remindAtMillis != null ? toInputTimeValue(note.remindAtMillis) : '07:00';

  const draft = {
    title: note?.title || '',
    body: note?.body || '',
    reminderMode: existingDaily ? 'daily' : (existingHasReminder ? 'once' : 'off'),
    onceValue: toDateTimeLocalValue(note?.remindAtMillis ?? defaultTomorrowMs),
    startDate: initialStartDate,
    endDate: initialEndDate,
    dailyTime: initialTime,
    pinned: Boolean(note?.pinned),
    completed: Boolean(note?.completed),
    colorIndex: note?.colorIndex ?? 0
  };

  let busy = false;
  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });

  const titleInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'e.g., Bring lab goggles to Chem 101',
    maxlength: '300',
    value: draft.title,
    onInput: (e) => { draft.title = e.target.value; }
  });

  const bodyInput = el('textarea', {
    className: 'textarea',
    placeholder: 'Add notes, checklist steps, or links…',
    maxlength: '5000',
    value: draft.body,
    onInput: (e) => { draft.body = e.target.value; }
  });

  const onceInput = el('input', {
    className: 'input',
    type: 'datetime-local',
    value: draft.onceValue,
    onInput: (e) => { draft.onceValue = e.target.value; }
  });

  const startDateInput = el('input', {
    className: 'input',
    type: 'date',
    value: draft.startDate,
    onInput: (e) => {
      draft.startDate = e.target.value;
      if (draft.startDate && (!draft.endDate || draft.endDate < draft.startDate)) {
        draft.endDate = draft.startDate;
        endDateInput.value = draft.endDate;
      }
      refreshReminderSummary();
    }
  });

  const endDateInput = el('input', {
    className: 'input',
    type: 'date',
    value: draft.endDate,
    onInput: (e) => {
      draft.endDate = e.target.value;
      if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
        draft.endDate = draft.startDate;
        endDateInput.value = draft.endDate;
      }
      refreshReminderSummary();
    }
  });

  const dailyTimeInput = el('input', {
    className: 'input',
    type: 'time',
    value: draft.dailyTime,
    onInput: (e) => {
      draft.dailyTime = e.target.value;
      refreshReminderSummary();
    }
  });

  const rangePreviewBox = el('div', { className: 'info-callout', style: { fontSize: '12.5px' } });
  const presetBtns = [];
  const PRESET_DAYS = [3, 7, 10, 14];

  function refreshReminderSummary() {
    const startMs = parseDateAndTimeToMillis(draft.startDate, draft.dailyTime);
    const endMs = parseDateAndTimeToMillis(draft.endDate, draft.dailyTime);
    const daysCount = startMs && endMs && endMs >= startMs ? totalDaysInNoteRange(startMs, endMs) : 0;

    presetBtns.forEach(({ days, btn }) => {
      btn.classList.toggle('is-active', days === daysCount);
    });

    if (startMs && endMs && endMs >= startMs) {
      const timeLabel = formatNoteTimeOfDay(startMs);
      const rangeLabel = formatNoteDateRange(startMs, endMs);
      rangePreviewBox.replaceChildren(
        el('strong', {}, `Daily at ${timeLabel}`),
        el(
          'span',
          { className: 'muted' },
          `${rangeLabel} (${daysCount} ${daysCount === 1 ? 'day' : 'days'}) — syncs daily alerts across your Android & Apple devices.`
        )
      );
    } else {
      rangePreviewBox.replaceChildren(
        el('span', { className: 'muted' }, 'Choose a valid start date, end date, and daily time.')
      );
    }
  }

  const presetRow = el(
    'div',
    { className: 'note-preset-row' },
    ...PRESET_DAYS.map((days) => {
      const btn = el(
        'button',
        {
          type: 'button',
          className: 'note-preset-chip',
          onClick: () => {
            if (!draft.startDate) {
              draft.startDate = toInputDateValue(Date.now());
              startDateInput.value = draft.startDate;
            }
            draft.endDate = addDaysToInputDate(draft.startDate, days - 1);
            endDateInput.value = draft.endDate;
            refreshReminderSummary();
          }
        },
        `${days} days`
      );
      presetBtns.push({ days, btn });
      return btn;
    })
  );

  const oncePanel = el(
    'div',
    { className: 'note-reminder-panel' },
    el('label', { className: 'field-label' }, 'Date & Time'),
    onceInput
  );

  const dailyPanel = el(
    'div',
    { className: 'note-reminder-panel' },
    el(
      'div',
      { className: 'row-between', style: { gap: '8px' } },
      el('span', { className: 'field-label' }, 'Repeat Range Duration'),
      el('span', { className: 'muted', style: { fontSize: '11.5px' } }, 'Inclusive dates')
    ),
    presetRow,
    el(
      'div',
      { className: 'note-range-grid' },
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'From Date'), startDateInput),
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'To Date'), endDateInput)
    ),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Remind Every Day At'), dailyTimeInput),
    rangePreviewBox
  );

  const modeTabs = [
    { id: 'off', label: 'Off' },
    { id: 'once', label: 'One Time' },
    { id: 'daily', label: 'Daily Range' }
  ];
  const modeButtons = [];
  const modeTabsEl = el(
    'div',
    { className: 'note-reminder-tabs', role: 'tablist', 'aria-label': 'Reminder schedule mode' },
    ...modeTabs.map((t) => {
      const btn = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          className: `note-reminder-tab${draft.reminderMode === t.id ? ' is-active' : ''}`,
          'aria-selected': String(draft.reminderMode === t.id),
          onClick: () => {
            draft.reminderMode = t.id;
            syncReminderModeUi();
          }
        },
        t.label
      );
      modeButtons.push({ id: t.id, btn });
      return btn;
    })
  );

  function syncReminderModeUi() {
    modeButtons.forEach(({ id, btn }) => {
      const active = draft.reminderMode === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    oncePanel.style.display = draft.reminderMode === 'once' ? 'flex' : 'none';
    dailyPanel.style.display = draft.reminderMode === 'daily' ? 'flex' : 'none';
    if (draft.reminderMode === 'daily') {
      refreshReminderSummary();
    }
  }
  syncReminderModeUi();

  const pinSwitch = el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(draft.pinned),
    'aria-label': 'Pin note to top',
    className: `switch${draft.pinned ? ' on' : ''}`,
    onClick: () => {
      draft.pinned = !draft.pinned;
      pinSwitch.classList.toggle('on', draft.pinned);
      pinSwitch.setAttribute('aria-checked', String(draft.pinned));
    }
  });

  const swatchBtns = [];
  const swatchRow = el('div', { className: 'swatch-row' });
  COURSE_PALETTE.forEach((hex, idx) => {
    const btn = el('button', {
      type: 'button',
      className: `swatch-btn${draft.colorIndex === idx ? ' selected' : ''}`,
      style: { backgroundColor: hex },
      'aria-label': `Color ${idx + 1}`,
      onClick: () => {
        draft.colorIndex = idx;
        swatchBtns.forEach((b, i) => b.classList.toggle('selected', i === idx));
      }
    });
    swatchBtns.push(btn);
    swatchRow.appendChild(btn);
  });

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.style.display = 'flex';
  }

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        if (!draft.title.trim()) {
          showError('Please enter a title for your note.');
          return;
        }
        let remindAtMillis = null;
        let remindEndAtMillis = null;
        let remindRepeatDaily = false;

        if (draft.reminderMode === 'once') {
          if (!draft.onceValue) {
            showError('Please pick a reminder date and time.');
            return;
          }
          const parsed = new Date(draft.onceValue).getTime();
          if (Number.isNaN(parsed) || parsed <= 0) {
            showError('Please enter a valid reminder date and time.');
            return;
          }
          remindAtMillis = parsed;
        } else if (draft.reminderMode === 'daily') {
          const startMs = parseDateAndTimeToMillis(draft.startDate, draft.dailyTime);
          const rawEndMs = parseDateAndTimeToMillis(draft.endDate, draft.dailyTime);
          const alignedEnd = alignEndDateWithStartTime(startMs, rawEndMs);
          if (startMs == null || alignedEnd == null) {
            showError('Please choose valid start and end dates plus a daily reminder time.');
            return;
          }
          if (alignedEnd < startMs) {
            showError('End date must be on or after the start date.');
            return;
          }
          if (totalDaysInNoteRange(startMs, alignedEnd) > 365) {
            showError('Daily reminder range can span up to 365 days.');
            return;
          }
          remindAtMillis = startMs;
          remindEndAtMillis = alignedEnd;
          remindRepeatDaily = true;
        }

        busy = true;
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving…';
        try {
          await onSave({
            editingDocId: note?.docId || null,
            title: draft.title,
            body: draft.body,
            remindAtMillis,
            remindEndAtMillis,
            remindRepeatDaily,
            pinned: draft.pinned,
            completed: draft.completed,
            colorIndex: draft.colorIndex
          });
          onClose();
        } catch (err) {
          showError(err?.message || 'Could not save note.');
          busy = false;
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? 'Save Changes' : 'Add Note';
        }
      }
    },
    isEdit ? 'Save Changes' : 'Add Note'
  );

  const body = [
    errorBox,
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Title *'), titleInput),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Details'), bodyInput),
    el(
      'div',
      { className: 'field' },
      el('label', { className: 'field-label' }, 'Reminder Schedule'),
      modeTabsEl,
      oncePanel,
      dailyPanel
    ),
    el(
      'div',
      { className: 'switch-row' },
      el('span', { style: { fontWeight: '600', fontSize: '14px' } }, 'Pin to top'),
      pinSwitch
    ),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Color Tag'), swatchRow)
  ];

  const footer = [];
  if (isEdit) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-danger-outline btn-sm',
          style: { marginRight: 'auto' },
          onClick: async () => {
            if (busy) return;
            busy = true;
            try {
              await onDelete(note.docId);
              onClose();
            } catch (err) {
              showError(err?.message || 'Could not delete note.');
              busy = false;
            }
          }
        },
        'Delete'
      )
    );
  }
  footer.push(
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
    saveBtn
  );

  return createModalShell(isEdit ? 'Edit Note' : 'New Note / Reminder', onClose, body, footer);
}

export function renderScheduleScanModal({ onClose, onExtract, onSaveDrafts }) {
  let attachments = [];
  let drafts = [];
  let metaNote = '';
  let sourceHint = '';
  let scanning = false;
  let saving = false;

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const previewHost = el('div', { className: 'ai-attach-strip' });
  const resultsHost = el('div', { className: 'stack-sm' });
  const statusEl = el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, 'Upload 1–5 screenshots of your Alma or school timetable.');

  const showError = (msg) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
  };
  const clearError = () => {
    errorBox.style.display = 'none';
  };

  const fileInput = el('input', {
    type: 'file',
    accept: 'image/*',
    multiple: true,
    style: { display: 'none' },
    onChange: async (e) => {
      clearError();
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      const slots = Math.max(0, 5 - attachments.length);
      for (const file of files.slice(0, slots)) {
        try {
          attachments.push(await resizeImageFileToAttachment(file, 1536, 0.82));
        } catch (err) {
          showError(err?.message || 'Could not read image.');
        }
      }
      renderPreviews();
      syncButtons();
    }
  });

  const scanBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      disabled: true,
      onClick: async () => {
        if (!attachments.length || scanning || saving) return;
        clearError();
        scanning = true;
        drafts = [];
        renderResults();
        syncButtons();
        statusEl.textContent = 'Scanning schedule screenshots with Gemini…';
        try {
          const result = await onExtract(attachments);
          sourceHint = result.sourceHint || '';
          metaNote = result.notes || '';
          drafts = result.classes || [];
          if (!drafts.length) {
            showError(metaNote || 'No classes were detected. Try a clearer or closer screenshot of your timetable.');
            statusEl.textContent = 'Try another screenshot or adjust the crop.';
          } else {
            statusEl.textContent = `Found ${drafts.length} class ${drafts.length === 1 ? 'slot' : 'slots'}${sourceHint ? ` (${sourceHint})` : ''}. Uncheck any you don't want to import.`;
          }
        } catch (err) {
          showError(err?.message || 'Schedule scan failed. Please try again.');
          statusEl.textContent = 'Scan failed.';
        } finally {
          scanning = false;
          renderResults();
          syncButtons();
        }
      }
    },
    icon('sparkle', 16),
    'Scan with Gemini'
  );

  const importBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      disabled: true,
      onClick: async () => {
        const selected = drafts.filter((d) => d.selected);
        if (!selected.length || saving || scanning) return;
        clearError();
        saving = true;
        syncButtons();
        try {
          await onSaveDrafts(selected);
          onClose();
        } catch (err) {
          showError(err?.message || 'Could not save imported classes.');
          saving = false;
          syncButtons();
        }
      }
    },
    icon('check', 16),
    'Import Classes'
  );

  function syncButtons() {
    scanBtn.disabled = scanning || saving || !attachments.length;
    scanBtn.textContent = scanning ? 'Scanning…' : 'Scan with Gemini';
    const selectedCount = drafts.filter((d) => d.selected).length;
    importBtn.disabled = saving || scanning || selectedCount === 0;
    importBtn.textContent = saving ? 'Importing…' : selectedCount > 0 ? `Import (${selectedCount})` : 'Import Classes';
  }

  function renderPreviews() {
    previewHost.replaceChildren();
    for (const att of attachments) {
      previewHost.appendChild(
        el(
          'div',
          { className: 'ai-attach-thumb' },
          el('img', { src: att.previewUrl, alt: att.name }),
          el(
            'button',
            {
              type: 'button',
              className: 'ai-attach-remove',
              'aria-label': `Remove ${att.name}`,
              onClick: () => {
                attachments = attachments.filter((a) => a.id !== att.id);
                renderPreviews();
                syncButtons();
              }
            },
            icon('close', 13)
          )
        )
      );
    }
  }

  function renderResults() {
    resultsHost.replaceChildren();
    if (metaNote && drafts.length) {
      resultsHost.appendChild(el('div', { className: 'info-callout' }, el('span', { className: 'muted' }, metaNote)));
    }
    if (!drafts.length) return;
    const list = el('div', { className: 'scan-draft-list' });
    for (const draft of drafts) {
      const daysLabel = draft.daysOfWeek.map((d) => shortDayLabel(d)).join(', ');
      const meta = [daysLabel, formatTimeRange(draft.startMinuteOfDay, draft.endMinuteOfDay)];
      if (draft.location) meta.push(draft.location);
      if (draft.instructor) meta.push(draft.instructor);

      list.appendChild(
        el(
          'div',
          {
            className: 'item-card',
            onClick: () => {
              draft.selected = !draft.selected;
              renderResults();
              syncButtons();
            }
          },
          el('div', { className: 'accent-bar', style: { backgroundColor: courseColor(draft.colorIndex) } }),
          el(
            'button',
            {
              type: 'button',
              className: `check-btn${draft.selected ? ' checked' : ''}`,
              'aria-label': draft.selected ? `Deselect ${draft.className}` : `Select ${draft.className}`
            },
            draft.selected ? icon('check', 15) : null
          ),
          el(
            'div',
            { className: 'item-body' },
            el('strong', { className: 'item-title' }, draft.className),
            draft.courseCode ? el('span', { className: 'muted mono', style: { fontSize: '12px' } }, draft.courseCode) : null,
            el('div', { className: 'item-meta' }, meta.join(' • '))
          )
        )
      );
    }
    resultsHost.appendChild(list);
  }

  const body = [
    errorBox,
    statusEl,
    fileInput,
    el(
      'div',
      { className: 'row-wrap' },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: () => fileInput.click()
        },
        icon('image', 16),
        'Choose Screenshots (up to 5)'
      ),
      scanBtn
    ),
    previewHost,
    resultsHost
  ];

  return createModalShell('Scan Schedule with Gemini', onClose, body, [
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
    importBtn
  ]);
}

export function renderConfirmDialogModal({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onClose
}) {
  let busy = false;
  const confirmBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: async () => {
        if (busy) return;
        busy = true;
        confirmBtn.disabled = true;
        onClose();
        await onConfirm();
      }
    },
    icon('check', 16),
    confirmLabel
  );

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop modal-backdrop-center',
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => {
        if (e.target === backdrop) onClose();
      }
    },
    el(
      'div',
      { className: 'modal-sheet modal-confirm' },
      el('h2', { className: 'heading-md' }, title),
      el('p', { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.5' } }, message),
      el(
        'div',
        { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
        el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, cancelLabel),
        confirmBtn
      )
    )
  );
  return backdrop;
}

export function renderEmailAuthModal({
  onClose,
  onEmailSignIn,
  onEmailSignUp,
  onSendSignInLink,
  onSendPasswordReset,
  onGoogleFallback,
  initialMode = 'signin',
  initialError = ''
}) {
  let mode = initialMode === 'emaillink' || initialMode === 'signup' ? initialMode : 'signin';
  let busy = false;

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const successBox = el('div', { className: 'info-callout', style: { display: 'none' } });

  const showError = (msg) => {
    successBox.style.display = 'none';
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
  };
  const showSuccess = (msg) => {
    errorBox.style.display = 'none';
    successBox.replaceChildren(el('span', {}, msg));
    successBox.style.display = 'flex';
  };
  const clearBanners = () => {
    errorBox.style.display = 'none';
    successBox.style.display = 'none';
  };

  const nameInput = el('input', {
    type: 'text',
    className: 'input',
    placeholder: 'Your name (optional)',
    autocomplete: 'name',
    maxlength: '120'
  });
  const nameField = el(
    'label',
    { className: 'field', style: { display: 'none' } },
    el('span', { className: 'field-label' }, 'Display Name'),
    nameInput
  );

  const emailInput = el('input', {
    type: 'email',
    className: 'input',
    placeholder: 'you@gmail.com',
    autocomplete: 'email',
    inputmode: 'email',
    autocapitalize: 'none',
    spellcheck: 'false'
  });

  const passwordInput = el('input', {
    type: 'password',
    className: 'input',
    placeholder: 'At least 6 characters',
    autocomplete: 'current-password'
  });
  const passwordField = el(
    'label',
    { className: 'field' },
    el('span', { className: 'field-label' }, 'Password'),
    passwordInput
  );

  const calloutTitle = el('strong', {}, 'Works on school Chromebooks without Google popups');
  const calloutDesc = el('span', { className: 'muted' }, '');
  const infoCallout = el('div', { className: 'info-callout' }, calloutTitle, calloutDesc);

  const signInTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'chip active',
      onClick: () => setMode('signin')
    },
    'Sign In'
  );
  const emailLinkTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'chip',
      onClick: () => setMode('emaillink')
    },
    'Email Link'
  );
  const signUpTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'chip',
      onClick: () => setMode('signup')
    },
    'Create Account'
  );

  const submitBtn = el(
    'button',
    {
      type: 'submit',
      className: 'btn btn-primary btn-sm'
    },
    icon('mail', 16),
    'Sign In'
  );

  const resetBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { paddingLeft: '0', alignSelf: 'flex-start' },
      onClick: async () => {
        if (busy) return;
        clearBanners();
        const email = emailInput.value.trim();
        if (!email || !email.includes('@')) {
          showError('Enter your Gmail or email address above first.');
          emailInput.focus();
          return;
        }
        busy = true;
        syncDisabled();
        try {
          await onSendPasswordReset(email);
          showSuccess(
            `If a password is already set on ${email}, a reset link was sent (check inbox & spam). If you only ever signed in with Google, switch to the Email Link tab to sign straight in without a password.`
          );
        } catch (err) {
          showError(err?.message || 'Could not send password reset email.');
        } finally {
          busy = false;
          syncDisabled();
        }
      }
    },
    'Forgot Password? Send Reset Email'
  );

  function syncModeUi() {
    signInTabBtn.classList.toggle('active', mode === 'signin');
    emailLinkTabBtn.classList.toggle('active', mode === 'emaillink');
    signUpTabBtn.classList.toggle('active', mode === 'signup');
    nameField.style.display = mode === 'signup' ? 'flex' : 'none';
    passwordField.style.display = mode === 'emaillink' ? 'none' : 'flex';
    resetBtn.style.display = mode === 'signin' ? 'inline-flex' : 'none';
    passwordInput.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');

    if (mode === 'emaillink') {
      calloutTitle.textContent = 'One-time Email Sign-In Link (no Google popup)';
      calloutDesc.textContent =
        'Enter your Gmail — even if you previously used Sign in with Google. We’ll send a one-time sign-in link to your inbox. Click it on this Chromebook to prove you own the Gmail and log straight into your synced DueToday account.';
    } else if (mode === 'signup') {
      calloutTitle.textContent = 'Create a new DueToday email & password account';
      calloutDesc.textContent =
        'Already signed in with Google before? Use the Email Link tab instead so all your existing classes, Canvas grades, and notes stay in the same account.';
    } else {
      calloutTitle.textContent = 'Works on school Chromebooks without Google popups';
      calloutDesc.textContent =
        'Used Sign in with Google before and don’t have a DueToday password yet? Switch to the Email Link tab to sign straight in through your Gmail inbox — no Google popup required.';
    }
    syncDisabled();
  }

  function setMode(nextMode) {
    mode = nextMode;
    clearBanners();
    syncModeUi();
  }

  function syncDisabled() {
    submitBtn.disabled = busy;
    resetBtn.disabled = busy;
    const label = busy
      ? mode === 'emaillink'
        ? 'Sending link…'
        : mode === 'signup'
          ? 'Creating…'
          : 'Signing in…'
      : mode === 'emaillink'
        ? 'Send Sign-In Link'
        : mode === 'signup'
          ? 'Create Account'
          : 'Sign In';
    submitBtn.replaceChildren(icon('mail', 16), label);
  }

  const form = el(
    'form',
    {
      className: 'stack-md',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        clearBanners();
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const displayName = nameInput.value.trim();
        if (!email || !email.includes('@')) {
          showError('Please enter a valid Gmail or email address.');
          emailInput.focus();
          return;
        }
        if (mode !== 'emaillink' && password.length < 6) {
          showError('Password must be at least 6 characters.');
          passwordInput.focus();
          return;
        }
        busy = true;
        syncDisabled();
        try {
          if (mode === 'emaillink') {
            if (!onSendSignInLink) {
              throw new Error('Email link sign-in is unavailable in this preview.');
            }
            await onSendSignInLink(email);
            showSuccess(
              `Sign-in link sent to ${email}! Open your Gmail (check Inbox and Spam) and click the link on this device to sign straight into DueToday.`
            );
          } else if (mode === 'signup') {
            await onEmailSignUp({ email, password, displayName });
            onClose();
          } else {
            await onEmailSignIn({ email, password });
            onClose();
          }
        } catch (err) {
          showError(err?.message || 'Sign-in failed. Please try again.');
        } finally {
          busy = false;
          syncDisabled();
        }
      }
    },
    el('div', { className: 'chip-row' }, signInTabBtn, emailLinkTabBtn, signUpTabBtn),
    errorBox,
    successBox,
    infoCallout,
    nameField,
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Gmail / Email Address'),
      emailInput
    ),
    passwordField,
    resetBtn,
    el(
      'div',
      { className: 'row-between', style: { marginTop: '4px', flexWrap: 'wrap', gap: '8px' } },
      onGoogleFallback
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              onClick: () => {
                onGoogleFallback();
                onClose();
              }
            },
            'Use Google Popup Instead'
          )
        : el('span', {}),
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
        submitBtn
      )
    )
  );

  syncModeUi();
  if (initialError) {
    showError(initialError);
  }
  requestAnimationFrame(() => emailInput.focus());

  return createModalShell('Sign In with Gmail / Email', onClose, [form], []);
}

export function renderCompleteEmailLinkModal({ onClose, onComplete }) {
  let busy = false;
  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const showError = (msg) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
  };

  const emailInput = el('input', {
    type: 'email',
    className: 'input',
    placeholder: 'you@gmail.com',
    autocomplete: 'email',
    inputmode: 'email',
    autocapitalize: 'none',
    spellcheck: 'false'
  });

  const confirmBtn = el(
    'button',
    { type: 'submit', className: 'btn btn-primary btn-sm' },
    icon('mail', 16),
    'Finish Sign-In'
  );

  const form = el(
    'form',
    {
      className: 'stack-md',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        errorBox.style.display = 'none';
        const email = emailInput.value.trim();
        if (!email || !email.includes('@')) {
          showError('Please enter the Gmail or email address that received this sign-in link.');
          emailInput.focus();
          return;
        }
        busy = true;
        confirmBtn.disabled = true;
        confirmBtn.replaceChildren(icon('mail', 16), 'Signing in…');
        try {
          await onComplete(email);
          onClose();
        } catch (err) {
          showError(err?.message || 'Could not complete sign-in with that link.');
        } finally {
          busy = false;
          confirmBtn.disabled = false;
          confirmBtn.replaceChildren(icon('mail', 16), 'Finish Sign-In');
        }
      }
    },
    errorBox,
    el(
      'div',
      { className: 'info-callout' },
      el('strong', {}, 'Confirm your email to finish signing in'),
      el(
        'span',
        { className: 'muted' },
        'Because this link was opened in a different browser or window, enter the Gmail address you sent the link to.'
      )
    ),
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Gmail / Email Address'),
      emailInput
    ),
    el(
      'div',
      { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
      el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
      confirmBtn
    )
  );

  requestAnimationFrame(() => emailInput.focus());
  return createModalShell('Finish Email Link Sign-In', onClose, [form], []);
}

export function renderLinkPasswordModal({ email, onClose, onLinkPassword }) {
  let busy = false;

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });

  const showError = (msg) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
  };

  const pass1 = el('input', {
    type: 'password',
    className: 'input',
    placeholder: 'At least 6 characters',
    autocomplete: 'new-password'
  });
  const pass2 = el('input', {
    type: 'password',
    className: 'input',
    placeholder: 'Re-enter password',
    autocomplete: 'new-password'
  });

  const saveBtn = el(
    'button',
    { type: 'submit', className: 'btn btn-primary btn-sm' },
    icon('lock', 16),
    'Save Password'
  );

  const form = el(
    'form',
    {
      className: 'stack-md',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        errorBox.style.display = 'none';
        if (pass1.value.length < 6) {
          showError('Password must be at least 6 characters.');
          pass1.focus();
          return;
        }
        if (pass1.value !== pass2.value) {
          showError('Passwords do not match.');
          pass2.focus();
          return;
        }
        busy = true;
        saveBtn.disabled = true;
        saveBtn.replaceChildren(icon('lock', 16), 'Saving…');
        try {
          await onLinkPassword(pass1.value);
          onClose();
        } catch (err) {
          showError(err?.message || 'Could not save password.');
        } finally {
          busy = false;
          saveBtn.disabled = false;
          saveBtn.replaceChildren(icon('lock', 16), 'Save Password');
        }
      }
    },
    errorBox,
    el(
      'div',
      { className: 'info-callout' },
      el('strong', {}, 'Sign in at school without Google popups'),
      el(
        'span',
        { className: 'muted' },
        `Save a password directly onto ${email || 'your account'} so you can log in with Gmail + password on school networks that block Sign in with Google. All your classes, Canvas data, and notes stay in this exact account.`
      )
    ),
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Account Email'),
      el('input', { type: 'email', className: 'input', value: email || '', disabled: true })
    ),
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'New Password'),
      pass1
    ),
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Confirm Password'),
      pass2
    ),
    el(
      'div',
      { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
      el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
      saveBtn
    )
  );

  requestAnimationFrame(() => pass1.focus());

  return createModalShell('Set School Login Password', onClose, [form], []);
}

export function formatRelativePostedTime(epochMillis, nowMs = Date.now()) {
  if (!epochMillis || epochMillis <= 0) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - epochMillis) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(epochMillis).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function renderAnnouncementDetailModal({
  announcement,
  onClose,
  onToggleRead,
  onAskGemini
}) {
  const color = courseColor(announcement?.courseColorIndex ?? 0);
  const externalUrl = announcement?.htmlUrl || '';
  const hasValidUrl = isSafeExternalUrl(externalUrl);
  const postedLabel = announcement?.postedAtMillis
    ? formatFullDueDateTime(announcement.postedAtMillis, false)
    : 'Recently';
  const authorText = String(announcement?.authorName || '').trim();
  const isRead = Boolean(announcement?.read);
  const bodyText = String(announcement?.messagePlain || '').trim();

  const body = [
    el(
      'div',
      { className: 'row-between', style: { gap: '8px' } },
      el(
        'div',
        { className: 'row-gap', style: { minWidth: '0' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el(
          'span',
          { className: 'muted', style: { fontWeight: '600', fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
          announcement?.courseName || 'Canvas'
        )
      ),
      el(
        'span',
        { className: isRead ? 'badge badge-neutral' : 'badge badge-primary' },
        isRead ? 'Read' : 'Unread'
      )
    ),
    el('h3', { className: 'heading-md', style: { fontSize: '20px' } }, announcement?.title || 'Announcement'),
    el(
      'div',
      { className: 'card-subtle stack-sm', style: { gap: '2px' } },
      el('span', { className: 'field-label' }, authorText ? `Posted by ${authorText}` : 'Posted'),
      el('strong', { style: { fontSize: '14px' } }, postedLabel)
    ),
    el(
      'div',
      { className: 'stack-sm', style: { gap: '6px' } },
      el('span', { className: 'field-label' }, 'Announcement'),
      el(
        'div',
        { className: 'detail-description announcement-body-box' },
        bodyText || 'No message body was included in this announcement.'
      )
    )
  ];

  const footer = [];
  if (onAskGemini) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          onClick: () => {
            onClose();
            onAskGemini(announcement);
          }
        },
        icon('sparkle', 16),
        'Summarize with Gemini'
      )
    );
  }
  if (hasValidUrl) {
    footer.push(
      el(
        'a',
        {
          href: externalUrl.trim(),
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-outline btn-sm'
        },
        icon('external', 16),
        'Open in Canvas'
      )
    );
  }
  if (onToggleRead) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: isRead ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
          onClick: async () => {
            onClose();
            await onToggleRead(announcement);
          }
        },
        icon('check', 16),
        isRead ? 'Mark Unread' : 'Mark Read'
      )
    );
  }

  return createModalShell('Course Announcement', onClose, body, footer);
}

export function renderAllAnnouncementsModal({
  announcements = [],
  onClose,
  onSelectAnnouncement,
  onMarkAllRead
}) {
  let selectedCourseId = null;
  const courseMap = new Map();
  for (const ann of announcements) {
    const cid = String(ann.courseId || 'canvas_general');
    if (!courseMap.has(cid)) {
      courseMap.set(cid, {
        courseId: cid,
        name: ann.courseName || 'Canvas',
        colorIndex: ann.courseColorIndex ?? 0
      });
    }
  }
  const courses = Array.from(courseMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const unreadCount = announcements.filter((a) => !a.read).length;

  const chipHost = el('div', { className: 'chip-row', style: { flexWrap: 'wrap' } });
  const listHost = el('div', { className: 'stack-sm', style: { maxHeight: '55vh', overflowY: 'auto' } });

  function renderChips() {
    chipHost.replaceChildren();
    chipHost.appendChild(
      el(
        'button',
        {
          type: 'button',
          className: `chip${selectedCourseId === null ? ' active' : ''}`,
          onClick: () => {
            selectedCourseId = null;
            renderChips();
            renderList();
          }
        },
        `All (${announcements.length})`
      )
    );
    for (const c of courses) {
      chipHost.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: `chip${selectedCourseId === c.courseId ? ' active' : ''}`,
            onClick: () => {
              selectedCourseId = c.courseId;
              renderChips();
              renderList();
            }
          },
          el('span', { className: 'course-dot', style: { backgroundColor: courseColor(c.colorIndex) } }),
          c.name
        )
      );
    }
  }

  function renderList() {
    listHost.replaceChildren();
    const filtered = selectedCourseId
      ? announcements.filter((a) => String(a.courseId || 'canvas_general') === selectedCourseId)
      : announcements;
    if (!filtered.length) {
      listHost.appendChild(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, 'No announcements'),
          el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Announcements from your Canvas courses will appear here after syncing.')
        )
      );
      return;
    }
    for (const ann of filtered) {
      const color = courseColor(ann.courseColorIndex ?? 0);
      const snippet = String(ann.messagePlain || '').replace(/\s+/g, ' ').trim();
      listHost.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: `announcement-card${ann.read ? '' : ' unread'}`,
            onClick: () => {
              onClose();
              onSelectAnnouncement(ann);
            }
          },
          el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
          el(
            'div',
            { className: 'item-body' },
            el(
              'div',
              { className: 'row-between', style: { gap: '8px' } },
              el(
                'div',
                { className: 'row-gap', style: { gap: '6px', minWidth: '0' } },
                !ann.read ? el('span', { className: 'announcement-unread-dot', 'aria-label': 'Unread' }) : null,
                el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, ann.courseName || 'Canvas')
              ),
              el('span', { className: 'muted', style: { fontSize: '11.5px', flexShrink: '0' } }, formatRelativePostedTime(ann.postedAtMillis))
            ),
            el('strong', { className: 'item-title' }, ann.title || 'Announcement'),
            snippet ? el('div', { className: 'announcement-snippet' }, snippet) : null,
            ann.authorName ? el('div', { className: 'item-meta' }, `Posted by ${ann.authorName}`) : null
          )
        )
      );
    }
  }

  renderChips();
  renderList();

  const body = [];
  if (courses.length > 1) {
    body.push(chipHost);
  }
  body.push(listHost);

  const footer = [];
  if (unreadCount > 0 && onMarkAllRead) {
    footer.push(
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: async () => {
            onClose();
            await onMarkAllRead();
          }
        },
        icon('check', 16),
        `Mark All Read (${unreadCount})`
      )
    );
  }
  footer.push(el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onClose }, 'Done'));

  return createModalShell(`Announcements (${announcements.length})`, onClose, body, footer);
}

export function renderAdminAiModal({
  requests = [],
  loading = false,
  error = '',
  presenceUsers = [],
  presenceLoading = false,
  presenceError = '',
  activeTab = 'presence',
  onTabChange,
  needsEmailVerification = false,
  verificationEmailSent = false,
  onSendVerificationEmail,
  onRefresh,
  onMarkReviewed,
  onApprove,
  onApproveTopUp,
  onResetUsage,
  onRevoke,
  onDeleteRequest,
  onClearRejected,
  onClose
}) {
  let busyUid = null;
  let currentTab = activeTab === 'requests' ? 'requests' : 'presence';
  const listHost = el('div', { className: 'stack-sm', style: { maxHeight: '56vh', overflowY: 'auto' } });

  const openReceiptLightbox = (imageSrc, caption) => {
    if (!imageSrc) return;
    const overlay = el(
      'div',
      {
        className: 'ai-receipt-lightbox',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'AlipayHK Receipt Preview',
        onClick: (e) => {
          if (e.target === overlay) overlay.remove();
        }
      },
      el(
        'div',
        { className: 'ai-receipt-lightbox-inner' },
        el(
          'div',
          { className: 'row-between', style: { gap: '10px', width: '100%' } },
          el('strong', { style: { fontSize: '14px' } }, caption || 'AlipayHK Payment Receipt'),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => overlay.remove()
            },
            'Close'
          )
        ),
        el('img', {
          src: imageSrc,
          alt: 'Full-size AlipayHK receipt screenshot',
          className: 'ai-receipt-lightbox-img'
        })
      )
    );
    document.body.appendChild(overlay);
  };

  const formatDate = (ms) => {
    const n = Number(ms) || 0;
    if (!n) return 'None';
    return new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const nowMs = Date.now();
  const hasAnyActiveBucket = (sub) => {
    if (!sub) return false;
    const explicit =
      (Number(sub.neonLimit || 0) > 0 && Number(sub.neonExpiresAtMillis || 0) > nowMs) ||
      (Number(sub.hydrogenLimit || 0) > 0 && Number(sub.hydrogenExpiresAtMillis || 0) > nowMs) ||
      (Number(sub.flashLimit || 0) > 0 && Number(sub.flashExpiresAtMillis || 0) > nowMs);
    if (explicit) return true;
    const hasBucketFields =
      Number(sub.neonLimit || 0) > 0 ||
      Number(sub.hydrogenLimit || 0) > 0 ||
      Number(sub.flashLimit || 0) > 0;
    if (hasBucketFields) return false;
    return (
      ['BUNDLE_ALL', 'NEON', 'HYDROGEN', 'FLASH_38'].includes(sub.plan) &&
      (!sub.expiresAtMillis || Number(sub.expiresAtMillis) > nowMs)
    );
  };

  const pendingCount = requests.filter((r) => String(r.status || '').toUpperCase() === 'PENDING').length;
  const autoNeedsCheckCount = requests.filter(
    (r) => String(r.status || '').toUpperCase() === 'AUTO_APPROVED' && Boolean(r.needsAdminReview)
  ).length;
  const rejectedRequests = requests.filter((r) => String(r.status || '').toUpperCase() === 'REJECTED');
  const activeCount = requests.filter((r) => hasAnyActiveBucket(r.subscription)).length;
  const onlineUsers = (presenceUsers || []).filter((u) => Boolean(u.online));
  const offlineUsers = (presenceUsers || []).filter((u) => !u.online);
  const anyLoading = loading || presenceLoading;

  const formatPresenceAgo = (ms) => {
    const n = Number(ms) || 0;
    if (!n) return 'recently';
    const diffSec = Math.max(0, Math.floor((Date.now() - n) / 1000));
    if (diffSec < 60) return 'just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  };

  const formatPlatformLabel = (plat) => {
    const p = String(plat || '').toUpperCase();
    if (p === 'ANDROID') return 'Android';
    if (p === 'IOS_PWA') return 'iPhone PWA';
    return 'Web';
  };

  const presenceHost = el('div', { className: 'stack-sm', style: { maxHeight: '56vh', overflowY: 'auto' } });
  const presenceSummaryRow = el(
    'div',
    { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
      el(
        'span',
        { className: onlineUsers.length > 0 ? 'badge badge-tertiary' : 'badge badge-neutral' },
        `${onlineUsers.length} Online`
      ),
      el('span', { className: 'badge badge-neutral' }, `${offlineUsers.length} Offline`)
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-outline btn-sm',
        disabled: anyLoading,
        onClick: () => onRefresh?.()
      },
      icon('refresh', 15),
      anyLoading ? 'Refreshing…' : 'Refresh'
    )
  );

  presenceHost.appendChild(
    el(
      'p',
      { className: 'muted', style: { margin: '0 0 4px 0', fontSize: '12.5px', lineHeight: '1.45' } },
      'Updates only when users sign in, return, hide the tab, close, or sign out — no constant syncing.'
    )
  );

  if (presenceError && !needsEmailVerification) {
    presenceHost.appendChild(
      el(
        'div',
        { className: 'info-callout error', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } },
        el('span', {}, presenceError)
      )
    );
  } else if (error && needsEmailVerification) {
    presenceHost.appendChild(
      el(
        'div',
        { className: 'info-callout error', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } },
        el('span', {}, error),
        verificationEmailSent
          ? el('span', { style: { fontSize: '12px', fontWeight: '600' } }, 'Verification email sent — check your inbox, then click I Verified.')
          : null,
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              onClick: () => onSendVerificationEmail?.()
            },
            'Send Verification Email'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              disabled: anyLoading,
              onClick: () => onRefresh?.()
            },
            'I Verified — Refresh'
          )
        )
      )
    );
  }

  const buildPresenceCard = (u) => {
    const isOn = Boolean(u.online);
    const name = u.displayName || (u.email ? u.email.split('@')[0] : 'Student');
    const ago = formatPresenceAgo(u.lastChangedAtMillis);
    return el(
      'div',
      { className: `admin-presence-card ${isOn ? 'is-online' : 'is-offline'}` },
      el('span', {
        className: `admin-presence-dot ${isOn ? 'is-online' : 'is-offline'}`,
        'aria-hidden': 'true'
      }),
      el(
        'div',
        { className: 'admin-presence-meta' },
        el('div', { className: 'admin-presence-name' }, name),
        u.email ? el('div', { className: 'admin-presence-email' }, u.email) : null,
        el(
          'div',
          { className: 'admin-presence-sub' },
          isOn ? `Online · active ${ago}` : `Offline · left ${ago}`
        )
      ),
      el('span', { className: 'badge badge-neutral' }, formatPlatformLabel(u.platform))
    );
  };

  if (presenceLoading && !presenceUsers.length) {
    presenceHost.appendChild(
      el(
        'div',
        { className: 'empty-state' },
        el('strong', { className: 'heading-sm' }, 'Checking active users…')
      )
    );
  } else if (!presenceUsers.length) {
    presenceHost.appendChild(
      el(
        'div',
        { className: 'empty-state' },
        el('strong', { className: 'heading-sm' }, 'No user sessions recorded yet'),
        el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Users will appear here as soon as they open or leave the app.')
      )
    );
  } else {
    if (onlineUsers.length > 0) {
      presenceHost.appendChild(
        el('div', { className: 'admin-presence-section-label' }, `Online Now (${onlineUsers.length})`)
      );
      onlineUsers.forEach((u) => presenceHost.appendChild(buildPresenceCard(u)));
    }
    if (offlineUsers.length > 0) {
      presenceHost.appendChild(
        el('div', { className: 'admin-presence-section-label' }, `Recently Offline (${offlineUsers.length})`)
      );
      offlineUsers.forEach((u) => presenceHost.appendChild(buildPresenceCard(u)));
    }
  }

  const summaryRow = el(
    'div',
    { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
      el('span', { className: pendingCount > 0 ? 'badge badge-warn' : 'badge badge-neutral' }, `${pendingCount} Pending`),
      autoNeedsCheckCount > 0
        ? el('span', { className: 'badge badge-primary' }, `${autoNeedsCheckCount} Auto · Needs Check`)
        : null,
      el('span', { className: 'badge badge-tertiary' }, `${activeCount} Active Plans`),
      el('span', { className: 'badge badge-neutral' }, `${requests.length} Total`)
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
      rejectedRequests.length > 0 && onClearRejected
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-danger-outline btn-sm',
              disabled: anyLoading || Boolean(busyUid),
              onClick: async () => {
                if (busyUid) return;
                busyUid = '__bulk_rejected__';
                try {
                  await onClearRejected(rejectedRequests);
                } finally {
                  busyUid = null;
                }
              }
            },
            icon('trash', 14),
            `Clear Rejected (${rejectedRequests.length})`
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          disabled: anyLoading,
          onClick: () => onRefresh?.()
        },
        icon('refresh', 15),
        anyLoading ? 'Refreshing…' : 'Refresh'
      )
    )
  );

  if (error) {
    listHost.appendChild(
      el(
        'div',
        { className: 'info-callout error', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } },
        el('span', {}, error),
        needsEmailVerification && verificationEmailSent
          ? el('span', { style: { fontSize: '12px', fontWeight: '600' } }, 'Verification email sent — check your inbox, then click I Verified.')
          : null,
        needsEmailVerification
          ? el(
              'div',
              { className: 'row-wrap', style: { gap: '8px' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  onClick: () => onSendVerificationEmail?.()
                },
                'Send Verification Email'
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  disabled: loading,
                  onClick: () => onRefresh?.()
                },
                'I Verified — Refresh'
              )
            )
          : null
      )
    );
  }

  if (loading && !requests.length) {
    listHost.appendChild(
      el(
        'div',
        { className: 'empty-state' },
        el('strong', { className: 'heading-sm' }, 'Loading student requests…')
      )
    );
  } else if (!requests.length) {
    listHost.appendChild(
      el(
        'div',
        { className: 'empty-state' },
        el('strong', { className: 'heading-sm' }, 'No AlipayHK requests yet'),
        el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'When students pay via AlipayHK and upload a receipt or request access, they will appear right here.')
      )
    );
  } else {
    const reqPlanLabels = {
      BUNDLE_ALL: 'All-in-One Bundle (HK$50 · 80N + 100H + 100F)',
      NEON: 'Neon 4 (HK$20 · 50 req / 30d)',
      HYDROGEN: 'Hydrogen 4 (HK$15 · 100 req / 30d)',
      FLASH_38: 'Flash 3.8 (HK$8 · 100 req / 30d)',
      TOPUP_100: '+100 Requests Top-Up (HK$5 · Flash / Hydrogen)'
    };

    for (const req of requests) {
      const uid = req.studentUid || req.userId || req.docId;
      const sub = req.subscription || null;
      const subPlan = sub?.plan || 'NONE';
      const subActive = hasAnyActiveBucket(sub);
      const reqPlan = String(req.requestedPlan || 'BUNDLE_ALL').toUpperCase();
      const reqStatusUpper = String(req.status || 'PENDING').toUpperCase();
      const isAutoApproved = reqStatusUpper === 'AUTO_APPROVED';
      const needsCheck = isAutoApproved && Boolean(req.needsAdminReview);
      const isTopUpReq = reqPlan === 'TOPUP_100';
      const reqPlanLabel = reqPlanLabels[reqPlan] || reqPlanLabels.BUNDLE_ALL;

      const statusBadgeClass = needsCheck
        ? 'badge badge-primary'
        : isAutoApproved
          ? 'badge badge-tertiary'
          : reqStatusUpper === 'PENDING'
            ? 'badge badge-warn'
            : reqStatusUpper === 'APPROVED'
              ? 'badge badge-tertiary'
              : 'badge badge-error';
      const statusBadgeText = needsCheck
        ? 'AUTO · NEEDS CHECK'
        : isAutoApproved
          ? 'AUTO · CHECKED'
          : reqStatusUpper;

      const runAction = async (fn) => {
        if (busyUid) return;
        busyUid = uid;
        try {
          await fn();
        } finally {
          busyUid = null;
        }
      };

      const activeBucketParts = [];
      let canTopUpStudent = false;
      if (sub) {
        const neonActive = Number(sub.neonLimit || 0) > 0 && Number(sub.neonExpiresAtMillis || 0) > nowMs;
        const hydActive = Number(sub.hydrogenLimit || 0) > 0 && Number(sub.hydrogenExpiresAtMillis || 0) > nowMs;
        const flashActive = Number(sub.flashLimit || 0) > 0 && Number(sub.flashExpiresAtMillis || 0) > nowMs;
        if (neonActive) {
          const left = Math.max(0, Number(sub.neonLimit || 0) - Number(sub.neonUsed || 0));
          activeBucketParts.push(`Neon ${left}/${Number(sub.neonLimit || 0)} left`);
        }
        if (hydActive) {
          const left = Math.max(0, Number(sub.hydrogenLimit || 0) - Number(sub.hydrogenUsed || 0));
          activeBucketParts.push(`Hydrogen ${left}/${Number(sub.hydrogenLimit || 0)} left`);
          canTopUpStudent = true;
        }
        if (flashActive) {
          const left = Math.max(0, Number(sub.flashLimit || 0) - Number(sub.flashUsed || 0));
          activeBucketParts.push(`Flash 3.8 ${left}/${Number(sub.flashLimit || 0)} left`);
          canTopUpStudent = true;
        }
        if (!activeBucketParts.length && subActive) {
          canTopUpStudent = subPlan === 'HYDROGEN' || subPlan === 'FLASH_38';
        }
      }

      const subLine = activeBucketParts.length
        ? `Active: ${activeBucketParts.join(' · ')} · Exp ${formatDate(sub.expiresAtMillis)}`
        : subActive
          ? `Active: ${subPlan === 'HYDROGEN' ? 'Hydrogen 4' : subPlan === 'NEON' ? 'Neon 4' : subPlan === 'BUNDLE_ALL' ? 'All-in-One Bundle' : 'Flash 3.8'} · ${Math.max(0, (sub.monthlyLimit || 100) - (sub.requestsUsed || 0))}/${sub.monthlyLimit || 100} left · Exp ${formatDate(sub.expiresAtMillis)}`
          : subPlan !== 'NONE'
            ? `Expired / Inactive (${subPlan})`
            : 'No active AI plan';

      const packButtons = [
        { plan: 'BUNDLE_ALL', label: 'Approve HK$50 Bundle (80N+100H+100F)' },
        { plan: 'NEON', label: 'Approve HK$20 Neon (50)' },
        { plan: 'HYDROGEN', label: 'Approve HK$15 Hydrogen' },
        { plan: 'FLASH_38', label: 'Approve HK$8 Flash 3.8' }
      ];

      const receiptPreview = String(req.receiptImageBase64 || '').trim();
      const aiSummary = String(req.aiSummary || '').trim();
      const studentTitle = req.displayName || req.email || uid;

      listHost.appendChild(
        el(
          'div',
          { className: `card-subtle stack-sm ai-admin-req-card${needsCheck ? ' is-needs-check' : ''}` },
          el(
            'div',
            { className: 'row-between', style: { gap: '8px', alignItems: 'flex-start' } },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
              el('strong', { style: { fontSize: '14.5px', wordBreak: 'break-word' } }, studentTitle),
              req.email ? el('span', { className: 'muted', style: { fontSize: '12.5px', wordBreak: 'break-all' } }, req.email) : null
            ),
            el('span', { className: statusBadgeClass }, statusBadgeText)
          ),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '6px' } },
            el('span', { className: 'badge badge-primary' }, `Requested: ${reqPlanLabel}`),
            req.updatedAtMillis
              ? el('span', { className: 'muted', style: { fontSize: '12px' } }, formatRelativePostedTime(req.updatedAtMillis))
              : null
          ),
          req.alipayNote
            ? el('div', { style: { fontSize: '13px' } }, el('strong', {}, 'AlipayHK name: '), req.alipayNote)
            : null,
          req.alipayPhone
            ? el(
                'div',
                { style: { fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                el('strong', {}, 'AlipayHK phone: '),
                el('span', { className: 'badge badge-neutral mono' }, req.alipayPhone)
              )
            : null,
          aiSummary
            ? el(
                'div',
                { className: `ai-admin-ai-summary${req.aiVerified ? ' is-verified' : ''}` },
                el('strong', {}, req.aiVerified ? 'Gemini Auto-Check Passed: ' : 'Gemini Scan Note: '),
                el('span', {}, aiSummary)
              )
            : null,
          receiptPreview
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'ai-admin-receipt-btn',
                  onClick: () => openReceiptLightbox(receiptPreview, `${studentTitle} · AlipayHK Receipt`)
                },
                el('img', {
                  src: receiptPreview,
                  alt: `AlipayHK receipt from ${studentTitle}`,
                  className: 'ai-admin-receipt-thumb'
                }),
                el(
                  'div',
                  { className: 'stack-sm', style: { gap: '2px', textAlign: 'left' } },
                  el('strong', { style: { fontSize: '13px' } }, 'AlipayHK Receipt Screenshot'),
                  el(
                    'span',
                    { className: 'muted', style: { fontSize: '12px' } },
                    Number(req.aiExtractedAmountHkd || 0) > 0
                      ? `Detected HK$${Number(req.aiExtractedAmountHkd).toFixed(2)} · Click to inspect full size`
                      : 'Click to inspect full size'
                  )
                )
              )
            : null,
          el('div', { className: 'muted', style: { fontSize: '12.5px' } }, subLine),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '6px', marginTop: '4px' } },
            needsCheck && onMarkReviewed
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onMarkReviewed(req))
                  },
                  icon('check', 14),
                  'Mark Checked'
                )
              : null,
            canTopUpStudent && isTopUpReq
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: needsCheck ? 'btn btn-tonal btn-sm' : 'btn btn-primary btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onApproveTopUp?.(req))
                  },
                  'Approve +100 Req (HK$5)'
                )
              : null,
            ...packButtons.map((btn) =>
              el(
                'button',
                {
                  type: 'button',
                  className: !needsCheck && !isTopUpReq && reqPlan === btn.plan ? 'btn btn-primary btn-sm' : 'btn btn-tonal btn-sm',
                  disabled: loading,
                  onClick: () => runAction(() => onApprove?.(req, btn.plan))
                },
                btn.label
              )
            ),
            canTopUpStudent && !isTopUpReq
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-tonal btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onApproveTopUp?.(req))
                  },
                  'Approve +100 Req (HK$5)'
                )
              : null,
            subActive
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-outline btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onResetUsage?.(req))
                  },
                  'Reset Usage'
                )
              : null,
            subActive || reqStatusUpper !== 'REJECTED'
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-danger-outline btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onRevoke?.(req))
                  },
                  subActive ? 'Revoke' : 'Reject'
                )
              : null,
            reqStatusUpper === 'REJECTED' && onDeleteRequest
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-danger-outline btn-sm',
                    disabled: loading,
                    onClick: () => runAction(() => onDeleteRequest(req))
                  },
                  icon('trash', 14),
                  'Delete Request'
                )
              : null
          )
        )
      );
    }
  }

  const presenceSection = el('div', { className: 'stack-sm' }, presenceSummaryRow, presenceHost);
  const requestsSection = el('div', { className: 'stack-sm' }, summaryRow, listHost);

  const presenceTabBtn = el(
    'button',
    {
      type: 'button',
      className: `admin-seg-btn ${currentTab === 'presence' ? 'active' : ''}`,
      onClick: () => switchTab('presence')
    },
    el('span', {
      className: `admin-presence-dot ${onlineUsers.length > 0 ? 'is-online' : 'is-offline'}`,
      style: { width: '7px', height: '7px' },
      'aria-hidden': 'true'
    }),
    `Active Users (${onlineUsers.length})`
  );

  const attentionTotal = pendingCount + autoNeedsCheckCount;
  const requestsTabBtn = el(
    'button',
    {
      type: 'button',
      className: `admin-seg-btn ${currentTab === 'requests' ? 'active' : ''}`,
      onClick: () => switchTab('requests')
    },
    attentionTotal > 0 ? `AI Requests (${attentionTotal})` : `AI Requests (${requests.length})`
  );

  const syncTabVisibility = () => {
    presenceSection.style.display = currentTab === 'presence' ? '' : 'none';
    requestsSection.style.display = currentTab === 'requests' ? '' : 'none';
    presenceTabBtn.classList.toggle('active', currentTab === 'presence');
    requestsTabBtn.classList.toggle('active', currentTab === 'requests');
  };

  const switchTab = (tab) => {
    currentTab = tab;
    onTabChange?.(tab);
    syncTabVisibility();
  };

  syncTabVisibility();

  const segmentedBar = el('div', { className: 'admin-seg-tabs', role: 'tablist' }, presenceTabBtn, requestsTabBtn);

  return createModalShell(
    'Admin Console',
    onClose,
    [segmentedBar, presenceSection, requestsSection],
    [el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onClose }, 'Close')]
  );
}

export function renderCourseVisibilityModal({
  options = [],
  initialTab = 'due',
  hiddenIds = new Set(),
  excludedGradeIds = new Set(),
  onToggleCourse,
  onShowAll,
  onToggleCourseGrade,
  onIncludeAllGrades,
  onClose
}) {
  let activeTab = initialTab === 'grades' ? 'grades' : 'due';
  const localHidden = new Set(Array.from(hiddenIds || []).map((id) => String(id)));
  const localExcludedGrades = new Set(Array.from(excludedGradeIds || []).map((id) => String(id)));

  const subtitleEl = el('p', {
    className: 'muted',
    style: { margin: '0', fontSize: '13.5px', lineHeight: '1.45' }
  });
  const summaryHost = el('div', { className: 'row-between', style: { gap: '8px' } });
  const listHost = el('div', { className: 'course-visibility-list' });

  const dueTabBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      className: `admin-seg-btn${activeTab === 'due' ? ' active' : ''}`,
      onClick: () => {
        if (activeTab === 'due') return;
        activeTab = 'due';
        renderContent();
      }
    },
    'Due Dates'
  );

  const gradesTabBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      className: `admin-seg-btn${activeTab === 'grades' ? ' active' : ''}`,
      onClick: () => {
        if (activeTab === 'grades') return;
        activeTab = 'grades';
        renderContent();
      }
    },
    'Grades & Avg'
  );

  const segmentedBar = el('div', { className: 'admin-seg-tabs', role: 'tablist' }, dueTabBtn, gradesTabBtn);
  let modalHeadingEl = null;

  function renderContent() {
    const isGrades = activeTab === 'grades';
    dueTabBtn.classList.toggle('active', !isGrades);
    dueTabBtn.setAttribute('aria-selected', String(!isGrades));
    gradesTabBtn.classList.toggle('active', isGrades);
    gradesTabBtn.setAttribute('aria-selected', String(isGrades));

    if (modalHeadingEl) {
      modalHeadingEl.textContent = isGrades ? 'Counted Class Grades' : 'Classes in All';
    }

    subtitleEl.textContent = isGrades
      ? "Turn off non-graded classes (like Chapel or Homeroom) so they aren't counted as 0% or shown in your Class Grades."
      : 'Uncheck a class (like a duplicate 9B section) to hide its assignments when viewing All Courses.';

    const shownCount = options.filter((opt) => !localHidden.has(String(opt.courseId))).length;
    const countedGradesCount = options.filter((opt) => !localExcludedGrades.has(String(opt.courseId))).length;
    const hasHiddenDue = shownCount < options.length;
    const hasExcludedGrades = countedGradesCount < options.length;

    summaryHost.replaceChildren(
      el(
        'span',
        { className: 'muted', style: { fontSize: '13px', fontWeight: '600' } },
        isGrades
          ? `${countedGradesCount} of ${options.length} classes counted in grades`
          : `${shownCount} of ${options.length} classes shown in All`
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          disabled: isGrades ? !hasExcludedGrades : !hasHiddenDue,
          onClick: () => {
            if (isGrades) {
              localExcludedGrades.clear();
              onIncludeAllGrades?.();
            } else {
              localHidden.clear();
              onShowAll?.();
            }
            renderContent();
          }
        },
        isGrades ? 'Include All' : 'Show All'
      )
    );

    if (!options.length) {
      listHost.replaceChildren(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, 'No classes synced yet'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13.5px' } },
            isGrades
              ? 'Connect Canvas to choose which classes count toward your grades.'
              : 'Connect Canvas to choose which classes show up in All.'
          )
        )
      );
      return;
    }

    listHost.replaceChildren(
      ...options.map((opt) => {
        const cid = String(opt.courseId);
        const isActive = isGrades ? !localExcludedGrades.has(cid) : !localHidden.has(cid);

        if (isGrades) {
          const gradeSub = !isActive
            ? 'Grades turned off • excluded from avg'
            : opt.gradeLabel || 'No grade posted';

          const toggleGrade = () => {
            if (localExcludedGrades.has(cid)) {
              localExcludedGrades.delete(cid);
            } else {
              localExcludedGrades.add(cid);
            }
            onToggleCourseGrade?.(cid);
            renderContent();
          };

          return el(
            'div',
            {
              className: `course-visibility-row${isActive ? '' : ' is-hidden'}`,
              role: 'button',
              tabIndex: 0,
              onClick: toggleGrade,
              onKeyDown: (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleGrade();
                }
              }
            },
            el(
              'div',
              { className: 'course-visibility-info' },
              el('span', {
                className: 'course-dot',
                style: { backgroundColor: courseColor(opt.colorIndex), width: '12px', height: '12px' }
              }),
              el(
                'div',
                { className: 'course-visibility-text' },
                el('span', { className: 'course-visibility-name' }, opt.name),
                el('span', { className: 'course-visibility-sub' }, gradeSub)
              )
            ),
            el('button', {
              type: 'button',
              role: 'switch',
              'aria-checked': String(isActive),
              'aria-label': `Count ${opt.name} in grades`,
              className: `switch${isActive ? ' on' : ''}`,
              onClick: (e) => {
                e.stopPropagation();
                toggleGrade();
              }
            })
          );
        }

        const subParts = [];
        if (opt.courseCode && opt.courseCode !== opt.name) subParts.push(opt.courseCode);
        if (opt.itemCount > 0) subParts.push(`${opt.itemCount} ${opt.itemCount === 1 ? 'item' : 'items'}`);

        const checkbox = el('input', {
          type: 'checkbox',
          className: 'course-visibility-checkbox',
          checked: isActive,
          'aria-label': `Show ${opt.name} in All Courses`,
          onChange: () => {
            if (localHidden.has(cid)) {
              localHidden.delete(cid);
            } else {
              localHidden.add(cid);
            }
            onToggleCourse?.(cid);
            renderContent();
          }
        });

        return el(
          'label',
          { className: `course-visibility-row${isActive ? '' : ' is-hidden'}` },
          el(
            'div',
            { className: 'course-visibility-info' },
            el('span', {
              className: 'course-dot',
              style: { backgroundColor: courseColor(opt.colorIndex), width: '12px', height: '12px' }
            }),
            el(
              'div',
              { className: 'course-visibility-text' },
              el('span', { className: 'course-visibility-name' }, opt.name),
              subParts.length
                ? el('span', { className: 'course-visibility-sub' }, subParts.join(' • '))
                : null
            )
          ),
          checkbox
        );
      })
    );
  }

  const shell = createModalShell(
    activeTab === 'grades' ? 'Counted Class Grades' : 'Classes in All',
    onClose,
    [
      segmentedBar,
      subtitleEl,
      options.length ? summaryHost : null,
      listHost
    ],
    [el('button', { type: 'button', className: 'btn btn-primary btn-sm', onClick: onClose }, 'Done')]
  );
  modalHeadingEl = shell.querySelector('h2.heading-md');
  renderContent();
  return shell;
}


