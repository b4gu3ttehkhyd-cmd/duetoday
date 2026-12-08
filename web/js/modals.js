import { el, icon, isSafeExternalUrl } from './dom.js?v=40';
import {
  COURSE_PALETTE,
  courseColor,
  formatCountdownBadge,
  formatFullDueDateTime,
  formatPoints,
  formatTimeRange,
  inputTimeToMinute,
  isItemDone,
  isItemOverdue,
  minuteToInputTime,
  shortDayLabel
} from './formatters.js?v=27';
import { resizeImageFileToAttachment } from './ai.js?v=40';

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

export function renderAssignmentDetailModal({ item, course, onClose, onToggleComplete, onAskGemini, onStartFocus }) {
  const done = isItemDone(item);
  const color = courseColor(course?.colorIndex ?? item.courseColorIndex ?? 0);
  const points = formatPoints(item.pointsPossible);
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const countdown = formatCountdownBadge(item.dueAtMillis, isAllDay, done);
  const overdue = isItemOverdue(item);
  const externalUrl = item.htmlUrl || item.canvasUrl || '';
  const hasValidUrl = isSafeExternalUrl(externalUrl);

  const statusChips = [];
  if (item.canvasGraded) {
    const scoreText = item.score != null && item.pointsPossible != null
      ? `Graded • ${item.score}/${item.pointsPossible}`
      : item.grade ? `Graded • ${item.grade}` : 'Graded';
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, scoreText));
  } else if (item.canvasSubmitted) {
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, 'Submitted in Canvas'));
  } else if (item.localCompleted) {
    statusChips.push(el('span', { className: 'badge badge-tertiary' }, 'Marked Done'));
  } else if (overdue || item.canvasMissing) {
    statusChips.push(el('span', { className: 'badge badge-error' }, item.canvasMissing ? 'Missing' : 'Overdue'));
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
    el('div', { className: 'row-wrap' }, ...statusChips),
    el(
      'div',
      { className: 'card-subtle stack-sm', style: { gap: '4px' } },
      el('span', { className: 'field-label' }, 'Due Date'),
      el('strong', { style: { fontSize: '14.5px' } }, formatFullDueDateTime(item.dueAtMillis, isAllDay))
    )
  ];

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

export function renderNoteModal({ note, onClose, onSave, onDelete }) {
  const isEdit = Boolean(note?.docId);
  const draft = {
    title: note?.title || '',
    body: note?.body || '',
    remindValue: toDateTimeLocalValue(note?.remindAtMillis),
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

  const remindInput = el('input', {
    className: 'input',
    type: 'datetime-local',
    value: draft.remindValue,
    onInput: (e) => { draft.remindValue = e.target.value; }
  });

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
        if (draft.remindValue) {
          const parsed = new Date(draft.remindValue).getTime();
          if (!Number.isNaN(parsed) && parsed > 0) {
            remindAtMillis = parsed;
          }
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
      el(
        'div',
        { className: 'row-between' },
        el('label', { className: 'field-label' }, 'Optional Reminder'),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            style: { minHeight: '28px', padding: '0 8px' },
            onClick: () => {
              draft.remindValue = '';
              remindInput.value = '';
            }
          },
          'Clear'
        )
      ),
      remindInput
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
  const statusEl = el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, 'Upload 1–3 screenshots of your Alma or school timetable.');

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
      const slots = Math.max(0, 3 - attachments.length);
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
        'Choose Screenshots (up to 3)'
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
  onSendPasswordReset,
  onGoogleFallback
}) {
  let mode = 'signin'; // 'signin' | 'signup'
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

  const signInTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'chip active',
      onClick: () => setMode('signin')
    },
    'Sign In'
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
          showSuccess(`Password setup/reset link sent to ${email}. Check your inbox (and spam folder), set your password, then sign in here.`);
        } catch (err) {
          showError(err?.message || 'Could not send password setup link.');
        } finally {
          busy = false;
          syncDisabled();
        }
      }
    },
    'Send Password Setup / Reset Link'
  );

  function setMode(nextMode) {
    mode = nextMode;
    clearBanners();
    signInTabBtn.classList.toggle('active', mode === 'signin');
    signUpTabBtn.classList.toggle('active', mode === 'signup');
    nameField.style.display = mode === 'signup' ? 'flex' : 'none';
    passwordInput.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');
    syncDisabled();
  }

  function syncDisabled() {
    submitBtn.disabled = busy;
    resetBtn.disabled = busy;
    submitBtn.replaceChildren(
      icon('mail', 16),
      busy
        ? mode === 'signup'
          ? 'Creating…'
          : 'Signing in…'
        : mode === 'signup'
          ? 'Create Account'
          : 'Sign In'
    );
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
        if (password.length < 6) {
          showError('Password must be at least 6 characters.');
          passwordInput.focus();
          return;
        }
        busy = true;
        syncDisabled();
        try {
          if (mode === 'signup') {
            await onEmailSignUp({ email, password, displayName });
          } else {
            await onEmailSignIn({ email, password });
          }
          onClose();
        } catch (err) {
          showError(err?.message || 'Sign-in failed. Please try again.');
        } finally {
          busy = false;
          syncDisabled();
        }
      }
    },
    el('div', { className: 'chip-row' }, signInTabBtn, signUpTabBtn),
    errorBox,
    successBox,
    el(
      'div',
      { className: 'info-callout' },
      el('strong', {}, 'Works on school Wi-Fi without Google popups'),
      el(
        'span',
        { className: 'muted' },
        'Already use Sign in with Google on Android or at home? Enter your same Gmail and tap "Send Password Setup / Reset Link" below so all your classes, Canvas grades, and notes stay synced.'
      )
    ),
    nameField,
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Gmail / Email Address'),
      emailInput
    ),
    el(
      'label',
      { className: 'field' },
      el('span', { className: 'field-label' }, 'Password'),
      passwordInput
    ),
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
                onClose();
                onGoogleFallback();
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

  requestAnimationFrame(() => emailInput.focus());

  return createModalShell('Sign In with Gmail / Email', onClose, [form], []);
}

export function renderLinkPasswordModal({ email, onClose, onLinkPassword, onSendPasswordReset }) {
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

  const emailLinkBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { paddingLeft: '0', alignSelf: 'flex-start' },
      onClick: async () => {
        if (busy || !email) return;
        busy = true;
        saveBtn.disabled = true;
        emailLinkBtn.disabled = true;
        try {
          await onSendPasswordReset(email);
          showSuccess(`Sent a password setup link to ${email}. Open the email to set your school login password.`);
        } catch (err) {
          showError(err?.message || 'Could not send password setup email.');
        } finally {
          busy = false;
          saveBtn.disabled = false;
          emailLinkBtn.disabled = false;
        }
      }
    },
    'Or send password setup email instead'
  );

  const form = el(
    'form',
    {
      className: 'stack-md',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        errorBox.style.display = 'none';
        successBox.style.display = 'none';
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
    successBox,
    el(
      'div',
      { className: 'info-callout' },
      el('strong', {}, 'Sign in at school without Google popups'),
      el(
        'span',
        { className: 'muted' },
        `Set a password for ${email || 'your account'} so you can log in with Gmail + password on school networks that block Sign in with Google. All your classes, Canvas data, and notes stay in this exact account.`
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
    emailLinkBtn,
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
