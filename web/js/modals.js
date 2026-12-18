import { el, icon, isSafeExternalUrl } from './dom.js?v=86';
import { handlePrivacyLinkClick } from './privacy-modal.js?v=7';
import { handleTermsLinkClick } from './terms-modal.js?v=4';
import {
  COURSE_PALETTE,
  courseColor,
  formatFullDueDateTime,
  formatTimeRange,
  inputTimeToMinute,
  minuteToInputTime,
  shortDayLabel
} from './formatters.js?v=34';
import {
  attachHoldToConfirm,
  createButtonCheckNode,
  createButtonSpinnerNode,
  createSkeletonList,
  flashButtonCopied,
  markSkeletonHandoffArrival,
  setButtonAsyncFeedback,
  triggerErrorShake
} from './motion-effects.js?v=10';
import { resizeImageFileToAttachment } from './ai.js?v=94';
import {
  buildReminderPayloadFromDraft,
  formatScheduleSummary,
  isDailyRecurringNote,
  parseNaturalReminderPhrase,
  resolveMinuteOfDay,
  toDateInputValue,
  toTimeInputValue,
  validateNoteReminderDraft
} from './note-reminder.js?v=2';
import {
  formatPresenceStatusLabel,
  partitionAndSortPresenceUsers
} from './presence-utils.js?v=1';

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

  const handleCopyClick = async (btn) => {
    const res = await onCopyLink?.();
    if (res !== false) {
      flashButtonCopied(btn, { copiedLabel: 'Copied', iconSize: 15 });
    } else {
      triggerErrorShake(btn);
    }
  };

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
    const safariCopyBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        style: { alignSelf: 'flex-start', marginTop: '4px' },
        onClick: () => handleCopyClick(safariCopyBtn)
      },
      icon('copy', 15),
      'Copy Link for Safari'
    );
    body.push(
      el(
        'div',
        { className: 'info-callout warn' },
        el('strong', {}, 'Open this page in Safari to install'),
        el('span', {}, 'Apple requires Safari to add Home Screen apps on iPhone and iPad. Copy the link below and open it in Safari.'),
        safariCopyBtn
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

  const footerCopyBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      onClick: () => handleCopyClick(footerCopyBtn)
    },
    icon('copy', 15),
    'Copy Page Link'
  );

  return createModalShell(
    'Install on iPhone & iPad',
    onClose,
    body,
    [
      footerCopyBtn,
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

function classSessionFingerprint(s) {
  if (!s) return '';
  return JSON.stringify([
    s.className || '',
    s.courseCode || '',
    s.location || '',
    s.instructor || '',
    Number(s.dayOfWeek) || 1,
    Number(s.startMinuteOfDay) || 0,
    Number(s.endMinuteOfDay) || 0,
    Number(s.colorIndex) || 0,
    Boolean(s.reminderEnabled),
    Number(s.reminderMinutesBefore) || 15,
    Number(s.updatedAtMillis) || 0
  ]);
}

function personalNoteFingerprint(n) {
  if (!n) return '';
  return JSON.stringify([
    n.title || '',
    n.body || '',
    n.remindAtMillis ?? null,
    n.reminderRecurrence ?? null,
    n.reminderStartMillis ?? null,
    n.reminderEndMillis ?? null,
    n.reminderMinuteOfDay ?? null,
    Boolean(n.pinned),
    Boolean(n.completed),
    Number(n.colorIndex) || 0,
    Number(n.updatedAtMillis) || 0
  ]);
}

export function renderClassModal({ session, defaultDay, getLatestSession, onReloadLatest, onClose, onSave, onDelete }) {
  const isEdit = Boolean(session?.docId);
  const baseFingerprint = isEdit ? classSessionFingerprint(session) : '';
  let conflictState = null; // null | 'updated' | 'deleted'
  let allowOverwriteAfterConflict = false;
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
  const conflictBox = el('div', { className: 'info-callout warn', role: 'alert', style: { display: 'none' } });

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

  let deleteBtn = null;
  let deleteHoldCtrl = null;
  const deleteHint = el(
    'span',
    {
      id: 'class-delete-hold-hint',
      className: 'dt-hold-hint',
      role: 'status',
      'aria-live': 'polite',
      style: { display: isEdit ? 'block' : 'none' }
    },
    'Press and hold Delete (or hold Space/Enter) for 1s to remove this class.'
  );

  const getIdleSaveLabel = () =>
    conflictState === 'deleted'
      ? 'Save as New Class'
      : conflictState === 'updated'
        ? 'Save Anyway'
        : isEdit
          ? 'Save Changes'
          : 'Add Class';

  function setButtonsBusy(isBusy, label) {
    if (isBusy) {
      setButtonAsyncFeedback(saveBtn, 'busy', { busyLabel: label || 'Saving…' });
    } else {
      setButtonAsyncFeedback(saveBtn, 'idle', { idleNodes: [document.createTextNode(label || getIdleSaveLabel())] });
    }
    if (deleteBtn) deleteBtn.disabled = isBusy;
  }

  function showConflict(kind, latest) {
    conflictState = kind;
    allowOverwriteAfterConflict = true;
    conflictBox.textContent = '';
    conflictBox.style.display = 'flex';
    const msg =
      kind === 'deleted'
        ? 'This class was deleted in another tab or device. Cancel to discard, or tap Save as New Class to recreate it.'
        : 'This class was updated in another tab or device while you were editing. Load the latest version to avoid overwriting newer changes, or tap Save Anyway.';
    conflictBox.appendChild(
      el(
        'div',
        { className: 'stack-sm', style: { gap: '8px', width: '100%' } },
        el('strong', {}, kind === 'deleted' ? 'Removed on another device' : 'Updated on another device'),
        el('span', {}, msg),
        kind === 'updated' && latest && typeof onReloadLatest === 'function'
          ? el(
              'div',
              { className: 'row-wrap', style: { gap: '8px' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-tonal btn-sm',
                  onClick: () => onReloadLatest(latest)
                },
                'Load Latest Version'
              )
            )
          : null
      )
    );
    saveBtn.textContent = kind === 'deleted' ? 'Save as New Class' : 'Save Anyway';
  }

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' },
      onClick: async () => {
        if (busy) return;
        errorBox.style.display = 'none';
        const startMin = inputTimeToMinute(draft.startTime, -1);
        const endMin = inputTimeToMinute(draft.endTime, -1);
        if (!draft.className.trim()) {
          showError('Please enter a class name.', nameInput);
          nameInput.focus();
          return;
        }
        if (!draft.days.size) {
          showError('Please select at least one meeting day.', dayRow);
          return;
        }
        if (startMin < 0 || endMin < 0) {
          showError('Please enter valid start and end times.', startInput);
          return;
        }
        if (endMin <= startMin) {
          showError('End time must be after start time.', endInput);
          endInput.focus();
          return;
        }
        if (isEdit && typeof getLatestSession === 'function' && !allowOverwriteAfterConflict) {
          const latest = getLatestSession(session.docId);
          if (!latest) {
            showConflict('deleted', null);
            return;
          }
          if (classSessionFingerprint(latest) !== baseFingerprint) {
            showConflict('updated', latest);
            return;
          }
        }
        busy = true;
        setButtonsBusy(true, 'Saving…');
        try {
          const recreateDeleted = conflictState === 'deleted';
          await onSave({
            editingDocId: recreateDeleted ? null : session?.docId || null,
            editingLocalId: recreateDeleted ? null : session?.localId || null,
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
          setButtonAsyncFeedback(saveBtn, 'success', { successLabel: 'Saved', successDurationMs: 0 });
          setTimeout(() => onClose(), 320);
        } catch (err) {
          busy = false;
          setButtonsBusy(false, getIdleSaveLabel());
          showError(err?.message || 'Could not save class.', saveBtn);
        }
      }
    },
    isEdit ? 'Save Changes' : 'Add Class'
  );

  function showError(msg, shakeTarget = null) {
    errorBox.textContent = msg;
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (shakeTarget) triggerErrorShake(shakeTarget);
  }

  const body = [
    conflictBox,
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
    leadWrap,
    isEdit ? deleteHint : null
  ];

  const footer = [];
  if (isEdit) {
    deleteBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-danger-outline btn-sm',
        style: { marginRight: 'auto' },
        'aria-describedby': 'class-delete-hold-hint'
      },
      'Hold to Delete'
    );
    deleteHoldCtrl = attachHoldToConfirm(deleteBtn, {
      holdMs: 1000,
      idleLabel: 'Hold to Delete',
      holdingLabel: 'Keep holding…',
      busyLabel: 'Deleting…',
      successLabel: 'Deleted',
      isDisabled: () => busy,
      onAnnounce: (msg) => {
        deleteHint.textContent = msg;
      },
      onCancel: () => {
        deleteHint.textContent = 'Hold cancelled — class was kept. Hold for 1s to delete.';
      },
      onConfirm: async () => {
        busy = true;
        saveBtn.disabled = true;
        try {
          await onDelete(session.docId);
          setTimeout(() => onClose(), 280);
        } catch (err) {
          busy = false;
          saveBtn.disabled = false;
          deleteHint.textContent = 'Could not delete class. Hold for 1s to try again.';
          showError(err?.message || 'Could not delete class.');
          throw err;
        }
      }
    });
    footer.push(deleteBtn);
  }
  footer.push(
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: () => { deleteHoldCtrl?.cancel(); onClose(); } }, 'Cancel'),
    saveBtn
  );

  const shell = createModalShell(isEdit ? 'Edit Class' : 'Add Class', onClose, body, footer);
  shell._duetodayCheckRemoteSync = (latest) => {
    if (!isEdit || busy) return;
    if (!latest) {
      if (conflictState !== 'deleted') showConflict('deleted', null);
      return;
    }
    if (classSessionFingerprint(latest) !== baseFingerprint && conflictState !== 'updated') {
      showConflict('updated', latest);
    }
  };
  return shell;
}

function toDateTimeLocalValue(epochMillis) {
  if (epochMillis == null) return '';
  const d = new Date(epochMillis);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function renderNoteModal({ note, getLatestNote, onReloadLatest, onClose, onSave, onDelete }) {
  const isEdit = Boolean(note?.docId);
  const baseFingerprint = isEdit ? personalNoteFingerprint(note) : '';
  let conflictState = null; // null | 'updated' | 'deleted'
  let allowOverwriteAfterConflict = false;
  const nowMs = Date.now();
  const initialDaily = isDailyRecurringNote(note);
  const hasInitialReminder = note?.remindAtMillis != null || initialDaily;
  const initialMinute = resolveMinuteOfDay(
    note?.remindAtMillis,
    note?.reminderStartMillis,
    note?.reminderMinuteOfDay
  ) ?? (9 * 60);
  const initialStartAnchor = note?.reminderStartMillis ?? note?.remindAtMillis ?? nowMs;

  const draft = {
    title: note?.title || '',
    body: note?.body || '',
    reminderEnabled: hasInitialReminder,
    repeatDaily: initialDaily,
    startDateStr: toDateInputValue(initialStartAnchor),
    endDateStr: note?.reminderEndMillis != null ? toDateInputValue(note.reminderEndMillis) : '',
    timeStr: toTimeInputValue(initialMinute),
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

  const reminderSwitch = el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(draft.reminderEnabled),
    'aria-label': 'Enable reminder',
    className: `switch${draft.reminderEnabled ? ' on' : ''}`,
    onClick: () => {
      draft.reminderEnabled = !draft.reminderEnabled;
      if (draft.reminderEnabled && !draft.startDateStr) {
        draft.startDateStr = toDateInputValue(Date.now());
      }
      refreshReminderUi();
    }
  });

  const repeatSwitch = el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(draft.repeatDaily),
    'aria-label': 'Repeat reminder every day',
    className: `switch${draft.repeatDaily ? ' on' : ''}`,
    onClick: () => {
      draft.repeatDaily = !draft.repeatDaily;
      if (draft.repeatDaily && !draft.startDateStr) {
        draft.startDateStr = toDateInputValue(Date.now());
      }
      refreshReminderUi();
    }
  });

  const startDateLabel = el('label', { className: 'field-label' }, draft.repeatDaily ? 'Start Date' : 'Date');
  const startDateInput = el('input', {
    className: 'input',
    type: 'date',
    value: draft.startDateStr,
    onInput: (e) => {
      draft.startDateStr = e.target.value;
      refreshReminderUi();
    }
  });

  const timeInput = el('input', {
    className: 'input',
    type: 'time',
    value: draft.timeStr,
    onInput: (e) => {
      draft.timeStr = e.target.value;
      refreshReminderUi();
    }
  });

  const endDateInput = el('input', {
    className: 'input',
    type: 'date',
    value: draft.endDateStr,
    onInput: (e) => {
      draft.endDateStr = e.target.value;
      refreshReminderUi();
    }
  });

  const clearEndBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-xs',
      onClick: () => {
        draft.endDateStr = '';
        endDateInput.value = '';
        refreshReminderUi();
      }
    },
    'Ongoing'
  );

  const endDateWrap = el(
    'div',
    { className: 'field', style: { display: draft.repeatDaily ? 'flex' : 'none' } },
    el(
      'div',
      { className: 'row-between' },
      el('label', { className: 'field-label' }, 'End Date (Optional)'),
      clearEndBtn
    ),
    endDateInput
  );

  const summaryPill = el('div', {
    className: 'badge badge-secondary',
    style: { alignSelf: 'flex-start', whiteSpace: 'normal', lineHeight: '1.35' }
  });

  const scheduleDetailsBox = el(
    'div',
    { className: 'stack-sm', style: { gap: '10px' } },
    el(
      'div',
      { className: 'switch-row' },
      el(
        'div',
        { className: 'stack-sm', style: { gap: '2px' } },
        el('span', { style: { fontWeight: '600', fontSize: '14px' } }, 'Repeat every day'),
        el('span', { className: 'muted', style: { fontSize: '12px' } }, 'Runs daily across an optional date range')
      ),
      repeatSwitch
    ),
    el(
      'div',
      { className: 'grid-2' },
      el('div', { className: 'field' }, startDateLabel, startDateInput),
      el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Time'), timeInput)
    ),
    endDateWrap,
    summaryPill
  );

  function refreshReminderUi() {
    reminderSwitch.classList.toggle('on', draft.reminderEnabled);
    reminderSwitch.setAttribute('aria-checked', String(draft.reminderEnabled));

    repeatSwitch.classList.toggle('on', draft.repeatDaily);
    repeatSwitch.setAttribute('aria-checked', String(draft.repeatDaily));

    startDateLabel.textContent = draft.repeatDaily ? 'Start Date' : 'Date';
    endDateWrap.style.display = draft.repeatDaily ? 'flex' : 'none';
    clearEndBtn.style.visibility = draft.endDateStr ? 'visible' : 'hidden';
    scheduleDetailsBox.style.display = draft.reminderEnabled ? 'flex' : 'none';

    if (draft.reminderEnabled) {
      const built = buildReminderPayloadFromDraft({
        enabled: true,
        repeatDaily: draft.repeatDaily,
        startDateStr: draft.startDateStr,
        endDateStr: draft.endDateStr,
        timeStr: draft.timeStr
      });
      const label = formatScheduleSummary({
        remindAtMillis: built.remindAtMillis,
        recurrence: built.reminderRecurrence,
        startMillis: built.reminderStartMillis,
        endMillis: built.reminderEndMillis,
        minuteOfDay: built.reminderMinuteOfDay
      });
      summaryPill.textContent = '';
      summaryPill.appendChild(icon(draft.repeatDaily ? 'repeat' : 'bell', 13));
      summaryPill.appendChild(document.createTextNode(label || 'Reminder active'));
    }
  }

  const presetRow = el(
    'div',
    { className: 'row-wrap', style: { gap: '6px' } },
    el(
      'button',
      {
        type: 'button',
        className: 'chip',
        onClick: () => {
          const target = new Date(Date.now() + 60 * 60 * 1000);
          target.setSeconds(0, 0);
          draft.reminderEnabled = true;
          draft.repeatDaily = false;
          draft.startDateStr = toDateInputValue(target.getTime());
          draft.endDateStr = '';
          draft.timeStr = toTimeInputValue(target.getHours() * 60 + target.getMinutes());
          startDateInput.value = draft.startDateStr;
          endDateInput.value = '';
          timeInput.value = draft.timeStr;
          refreshReminderUi();
        }
      },
      'In 1 hour'
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'chip',
        onClick: () => {
          const now = new Date();
          const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 0, 0, 0);
          if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
          draft.reminderEnabled = true;
          draft.repeatDaily = false;
          draft.startDateStr = toDateInputValue(target.getTime());
          draft.endDateStr = '';
          draft.timeStr = '19:00';
          startDateInput.value = draft.startDateStr;
          endDateInput.value = '';
          timeInput.value = draft.timeStr;
          refreshReminderUi();
        }
      },
      'Tonight 7 PM'
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'chip',
        onClick: () => {
          const tmr = new Date();
          tmr.setDate(tmr.getDate() + 1);
          draft.reminderEnabled = true;
          draft.repeatDaily = false;
          draft.startDateStr = toDateInputValue(tmr.getTime());
          draft.endDateStr = '';
          draft.timeStr = '08:00';
          startDateInput.value = draft.startDateStr;
          endDateInput.value = '';
          timeInput.value = draft.timeStr;
          refreshReminderUi();
        }
      },
      'Tomorrow 8 AM'
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'chip',
        onClick: () => {
          draft.reminderEnabled = true;
          draft.repeatDaily = true;
          if (!draft.startDateStr) {
            draft.startDateStr = toDateInputValue(Date.now());
            startDateInput.value = draft.startDateStr;
          }
          draft.timeStr = '07:00';
          timeInput.value = draft.timeStr;
          refreshReminderUi();
        }
      },
      icon('repeat', 13),
      'Daily 7 AM'
    )
  );

  refreshReminderUi();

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

  const conflictBox = el('div', { className: 'info-callout warn', role: 'alert', style: { display: 'none' } });
  let deleteBtn = null;
  let deleteHoldCtrl = null;
  const deleteHint = el(
    'span',
    {
      id: 'note-delete-hold-hint',
      className: 'dt-hold-hint',
      role: 'status',
      'aria-live': 'polite',
      style: { display: isEdit ? 'block' : 'none' }
    },
    'Press and hold Delete (or hold Space/Enter) for 1s to permanently delete this note.'
  );

  const getIdleSaveLabel = () =>
    conflictState === 'deleted'
      ? 'Save as New Note'
      : conflictState === 'updated'
        ? 'Save Anyway'
        : isEdit
          ? 'Save Changes'
          : 'Add Note';

  function setButtonsBusy(isBusy, label) {
    if (isBusy) {
      setButtonAsyncFeedback(saveBtn, 'busy', { busyLabel: label || 'Saving…' });
    } else {
      setButtonAsyncFeedback(saveBtn, 'idle', { idleNodes: [document.createTextNode(label || getIdleSaveLabel())] });
    }
    if (deleteBtn) deleteBtn.disabled = isBusy;
  }

  function showConflict(kind, latest) {
    conflictState = kind;
    allowOverwriteAfterConflict = true;
    conflictBox.textContent = '';
    conflictBox.style.display = 'flex';
    const msg =
      kind === 'deleted'
        ? 'This note was deleted in another tab or device. Cancel to discard, or tap Save as New Note to keep a copy.'
        : 'This note was updated in another tab or device while you were editing. Load the latest version to avoid overwriting newer changes, or tap Save Anyway.';
    conflictBox.appendChild(
      el(
        'div',
        { className: 'stack-sm', style: { gap: '8px', width: '100%' } },
        el('strong', {}, kind === 'deleted' ? 'Removed on another device' : 'Updated on another device'),
        el('span', {}, msg),
        kind === 'updated' && latest && typeof onReloadLatest === 'function'
          ? el(
              'div',
              { className: 'row-wrap', style: { gap: '8px' } },
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-tonal btn-sm',
                  onClick: () => onReloadLatest(latest)
                },
                'Load Latest Version'
              )
            )
          : null
      )
    );
    saveBtn.textContent = kind === 'deleted' ? 'Save as New Note' : 'Save Anyway';
  }

  function showError(msg, shakeTarget = null) {
    errorBox.textContent = msg;
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (shakeTarget) triggerErrorShake(shakeTarget);
  }

  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' },
      onClick: async () => {
        if (busy) return;
        errorBox.style.display = 'none';
        if (!draft.title.trim()) {
          showError('Please enter a title for your note.', titleInput);
          titleInput.focus();
          return;
        }
        const reminderErr = validateNoteReminderDraft({
          enabled: draft.reminderEnabled,
          repeatDaily: draft.repeatDaily,
          startDateStr: draft.startDateStr,
          endDateStr: draft.endDateStr,
          timeStr: draft.timeStr
        });
        if (reminderErr) {
          showError(reminderErr, scheduleDetailsBox);
          return;
        }
        if (isEdit && typeof getLatestNote === 'function' && !allowOverwriteAfterConflict) {
          const latest = getLatestNote(note.docId);
          if (!latest) {
            showConflict('deleted', null);
            return;
          }
          if (personalNoteFingerprint(latest) !== baseFingerprint) {
            showConflict('updated', latest);
            return;
          }
        }
        const reminderPayload = buildReminderPayloadFromDraft({
          enabled: draft.reminderEnabled,
          repeatDaily: draft.repeatDaily,
          startDateStr: draft.startDateStr,
          endDateStr: draft.endDateStr,
          timeStr: draft.timeStr
        });
        busy = true;
        setButtonsBusy(true, 'Saving…');
        try {
          const recreateDeleted = conflictState === 'deleted';
          await onSave({
            editingDocId: recreateDeleted ? null : note?.docId || null,
            title: draft.title,
            body: draft.body,
            remindAtMillis: reminderPayload.remindAtMillis,
            reminderRecurrence: reminderPayload.reminderRecurrence,
            reminderStartMillis: reminderPayload.reminderStartMillis,
            reminderEndMillis: reminderPayload.reminderEndMillis,
            reminderMinuteOfDay: reminderPayload.reminderMinuteOfDay,
            pinned: draft.pinned,
            completed: draft.completed,
            colorIndex: draft.colorIndex
          });
          setButtonAsyncFeedback(saveBtn, 'success', { successLabel: 'Saved', successDurationMs: 0 });
          setTimeout(() => onClose(), 320);
        } catch (err) {
          busy = false;
          setButtonsBusy(false, getIdleSaveLabel());
          showError(err?.message || 'Could not save note.', saveBtn);
        }
      }
    },
    isEdit ? 'Save Changes' : 'Add Note'
  );

  const reminderCard = el(
    'div',
    { className: 'card-subtle stack-sm', style: { gap: '10px', padding: '14px' } },
    el(
      'div',
      { className: 'switch-row' },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px' } },
        icon('bell', 17),
        el('span', { style: { fontWeight: '700', fontSize: '14.5px' } }, 'Reminder')
      ),
      reminderSwitch
    ),
    presetRow,
    scheduleDetailsBox
  );

  const body = [
    conflictBox,
    errorBox,
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Title *'), titleInput),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Details'), bodyInput),
    reminderCard,
    el(
      'div',
      { className: 'switch-row' },
      el('span', { style: { fontWeight: '600', fontSize: '14px' } }, 'Pin to top'),
      pinSwitch
    ),
    el('div', { className: 'field' }, el('label', { className: 'field-label' }, 'Color Tag'), swatchRow),
    isEdit ? deleteHint : null
  ];

  const footer = [];
  if (isEdit) {
    deleteBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-danger-outline btn-sm',
        style: { marginRight: 'auto' },
        'aria-describedby': 'note-delete-hold-hint'
      },
      'Hold to Delete'
    );
    deleteHoldCtrl = attachHoldToConfirm(deleteBtn, {
      holdMs: 1000,
      idleLabel: 'Hold to Delete',
      holdingLabel: 'Keep holding…',
      busyLabel: 'Deleting…',
      successLabel: 'Deleted',
      isDisabled: () => busy,
      onAnnounce: (msg) => {
        deleteHint.textContent = msg;
      },
      onCancel: () => {
        deleteHint.textContent = 'Hold cancelled — note was kept. Hold for 1s to delete.';
      },
      onConfirm: async () => {
        busy = true;
        saveBtn.disabled = true;
        try {
          await onDelete(note.docId);
          setTimeout(() => onClose(), 280);
        } catch (err) {
          busy = false;
          saveBtn.disabled = false;
          deleteHint.textContent = 'Could not delete note. Hold for 1s to try again.';
          showError(err?.message || 'Could not delete note.');
          throw err;
        }
      }
    });
    footer.push(deleteBtn);
  }
  footer.push(
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: () => { deleteHoldCtrl?.cancel(); onClose(); } }, 'Cancel'),
    saveBtn
  );

  const shell = createModalShell(isEdit ? 'Edit Note' : 'New Note / Reminder', onClose, body, footer);
  shell._duetodayCheckRemoteSync = (latest) => {
    if (!isEdit || busy) return;
    if (!latest) {
      if (conflictState !== 'deleted') showConflict('deleted', null);
      return;
    }
    if (personalNoteFingerprint(latest) !== baseFingerprint && conflictState !== 'updated') {
      showConflict('updated', latest);
    }
  };
  return shell;
}

export function renderScheduleScanModal({
  onClose,
  onExtract,
  onParseText,
  onSaveDrafts
}) {
  let mode = 'screenshot'; // 'screenshot' | 'exact'
  let attachments = [];
  let drafts = [];
  let metaNote = '';
  let sourceHint = '';
  let scanning = false;
  let saving = false;
  let editingDraftId = null;

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const previewHost = el('div', { className: 'ai-attach-strip' });
  const resultsHost = el('div', { className: 'stack-sm' });
  const statusEl = el(
    'p',
    { className: 'muted', style: { margin: '0', fontSize: '13.5px' } },
    'Upload 1–5 screenshots of your school timetable for free on-device scanning, or switch to Paste Text for 100% exact import.'
  );

  const showError = (msg, shakeTarget = null) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (shakeTarget) triggerErrorShake(shakeTarget);
  };
  const clearError = () => {
    errorBox.style.display = 'none';
  };

  const scanDisabledHint = el(
    'span',
    { id: 'scan-disabled-reason', className: 'dt-disabled-reason', role: 'status', 'aria-live': 'polite' },
    'Choose 1–5 screenshots first to enable scanning.'
  );
  const importDisabledHint = el(
    'span',
    { id: 'import-disabled-reason', className: 'dt-disabled-reason', role: 'status', 'aria-live': 'polite' },
    'Scan or paste your schedule and select at least 1 class to import.'
  );

  const fileInput = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp,.png,.jpg,.jpeg,.webp,.gif,.bmp',
    multiple: true,
    style: { display: 'none' },
    onChange: async (e) => {
      clearError();
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      const slots = Math.max(0, 5 - attachments.length);
      if (slots === 0) {
        showError('You can attach up to 5 timetable screenshots per scan. Remove one to add another.');
        return;
      }
      const errors = [];
      for (const file of files.slice(0, slots)) {
        try {
          attachments.push(await resizeImageFileToAttachment(file, 2048, 0.92));
        } catch (err) {
          errors.push(err?.message || 'Could not read image.');
        }
      }
      if (files.length > slots) {
        errors.push(`Only up to 5 screenshots can be scanned at once (${files.length - slots} skipped).`);
      }
      if (errors.length) {
        showError(errors[0]);
      }
      renderPreviews();
      syncButtons();
    }
  });

  const pasteArea = el('textarea', {
    className: 'textarea',
    rows: 6,
    placeholder:
      'Open Alma or your school timetable, press Ctrl+A then Ctrl+C, and paste here — or paste lines like:\nMon, Wed, Fri 9:05 - 9:50am AP Biology C209\nTue, Thu 1:30 - 2:15pm English II Room 204'
  });

  const parseTextBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      onClick: () => {
        clearError();
        const raw = pasteArea.value.trim();
        if (!raw) {
          showError('Paste your schedule text from Alma, a webpage, or spreadsheet first.', pasteArea);
          pasteArea.focus();
          return;
        }
        const result = onParseText ? onParseText(raw) : { classes: [] };
        sourceHint = result.sourceHint || 'Exact Import';
        metaNote = result.notes || '';
        drafts = result.classes || [];
        editingDraftId = null;
        if (!drafts.length) {
          showError(
            metaNote ||
              'No class time ranges were detected. Include times like "8:15 - 9am" or "13:30 - 14:15" alongside each class.',
            pasteArea
          );
          statusEl.textContent = 'Could not detect classes in pasted text.';
        } else {
          statusEl.textContent = `Parsed ${drafts.length} exact class ${drafts.length === 1 ? 'slot' : 'slots'} (${sourceHint}). Tap Edit to tweak any slot.`;
        }
        renderResults();
        syncButtons();
      }
    },
    icon('check', 16),
    'Parse Pasted Schedule'
  );

  const scanBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      disabled: true,
      title: 'Choose 1–5 screenshots first to scan',
      'aria-describedby': 'scan-disabled-reason',
      onClick: async () => {
        if (!attachments.length || scanning || saving) return;
        clearError();
        scanning = true;
        drafts = [];
        editingDraftId = null;
        renderResults();
        syncButtons();
        statusEl.textContent = 'Scanning schedule screenshots locally on your device…';
        let scanSucceeded = false;
        try {
          const result = await onExtract(attachments, {
            onProgress: (msg) => {
              if (msg) statusEl.textContent = msg;
            }
          });
          sourceHint = result.sourceHint || 'On-Device OCR';
          metaNote = result.notes || '';
          drafts = result.classes || [];
          if (!drafts.length) {
            showError(
              metaNote ||
                'No classes were detected in this screenshot. Try a sharper crop or use the "Paste Text (100% Exact)" tab.',
              scanBtn
            );
            statusEl.textContent = 'Try a closer screenshot or switch to Paste Text.';
          } else {
            scanSucceeded = true;
            statusEl.textContent = `Found ${drafts.length} class ${drafts.length === 1 ? 'slot' : 'slots'} (${sourceHint}). Tap Edit on any class to fine-tune before importing.`;
          }
        } catch (err) {
          showError(err?.message || 'Schedule scan failed. Try the "Paste Text (100% Exact)" tab.', scanBtn);
          statusEl.textContent = 'Scan failed.';
        } finally {
          scanning = false;
          renderResults();
          if (scanSucceeded) {
            setButtonAsyncFeedback(scanBtn, 'success', {
              successLabel: `Found ${drafts.length}`,
              successDurationMs: 950,
              onReturnIdle: () => syncButtons()
            });
            const selectedCount = drafts.filter((d) => d.selected).length;
            importBtn.disabled = saving || selectedCount === 0;
            importBtn.replaceChildren(icon('check', 16), selectedCount > 0 ? `Import (${selectedCount})` : 'Import Classes');
            updateDisabledReasons(selectedCount);
          } else {
            syncButtons();
          }
        }
      }
    },
    icon('scan', 16),
    'Scan Screenshots (Free)'
  );

  const importBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' },
      disabled: true,
      title: 'Select at least 1 detected class to import',
      'aria-describedby': 'import-disabled-reason',
      onClick: async () => {
        const selected = drafts.filter((d) => d.selected);
        if (!selected.length || saving || scanning) return;
        clearError();
        saving = true;
        syncButtons();
        try {
          await onSaveDrafts(selected);
          setButtonAsyncFeedback(importBtn, 'success', { successLabel: 'Imported', successDurationMs: 0 });
          setTimeout(() => onClose(), 320);
        } catch (err) {
          saving = false;
          syncButtons();
          showError(err?.message || 'Could not save imported classes.', importBtn);
        }
      }
    },
    icon('check', 16),
    'Import Classes'
  );

  const screenshotPanel = el(
    'div',
    { className: 'stack-sm' },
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
    scanDisabledHint,
    previewHost
  );

  const exactPanel = el(
    'div',
    { className: 'stack-sm', style: { display: 'none' } },
    el(
      'div',
      { className: 'row-wrap' },
      parseTextBtn
    ),
    pasteArea
  );

  const screenshotTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'admin-seg-btn active',
      onClick: () => switchMode('screenshot')
    },
    icon('scan', 15),
    'Screenshot Scan (Free)'
  );

  const exactTabBtn = el(
    'button',
    {
      type: 'button',
      className: 'admin-seg-btn',
      onClick: () => switchMode('exact')
    },
    icon('copy', 15),
    'Paste Text (100% Exact)'
  );

  function switchMode(nextMode) {
    mode = nextMode;
    clearError();
    screenshotPanel.style.display = mode === 'screenshot' ? '' : 'none';
    exactPanel.style.display = mode === 'exact' ? '' : 'none';
    screenshotTabBtn.classList.toggle('active', mode === 'screenshot');
    exactTabBtn.classList.toggle('active', mode === 'exact');
    if (!drafts.length) {
      statusEl.textContent =
        mode === 'screenshot'
          ? 'Upload 1–5 timetable screenshots for free on-device OCR scanning (no AI billing).'
          : 'Copy your timetable directly from Alma or your school portal and paste it below for 100% zero-typo accuracy.';
    }
  }

  function updateDisabledReasons(selectedCount) {
    const scanNeedsFiles = !scanning && !saving && !attachments.length;
    scanDisabledHint.style.display = scanNeedsFiles ? 'flex' : 'none';
    scanBtn.title = scanNeedsFiles
      ? 'Choose 1–5 screenshots first to enable scanning'
      : scanning
        ? 'Scanning screenshots…'
        : '';

    const importNeedsSelection = !saving && !scanning && selectedCount === 0;
    importDisabledHint.style.display = importNeedsSelection ? 'flex' : 'none';
    importDisabledHint.textContent = drafts.length > 0
      ? 'Select at least 1 class above to enable import.'
      : 'Scan or paste your schedule first to import classes.';
    importBtn.title = importNeedsSelection ? importDisabledHint.textContent : '';
  }

  function syncButtons() {
    scanBtn.disabled = scanning || saving || !attachments.length;
    if (scanning) {
      setButtonAsyncFeedback(scanBtn, 'busy', { busyLabel: 'Scanning…' });
    } else {
      scanBtn.classList.remove('dt-btn-busy', 'dt-btn-success');
      scanBtn.removeAttribute('aria-busy');
      scanBtn.replaceChildren(icon('scan', 16), 'Scan Screenshots (Free)');
    }
    const selectedCount = drafts.filter((d) => d.selected).length;
    importBtn.disabled = saving || scanning || selectedCount === 0;
    if (saving) {
      setButtonAsyncFeedback(importBtn, 'busy', { busyLabel: 'Importing…' });
    } else {
      importBtn.classList.remove('dt-btn-busy', 'dt-btn-success');
      importBtn.removeAttribute('aria-busy');
      importBtn.replaceChildren(icon('check', 16), selectedCount > 0 ? `Import (${selectedCount})` : 'Import Classes');
    }
    updateDisabledReasons(selectedCount);
  }
  syncButtons();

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
      const isEditing = editingDraftId === draft.id;
      const daysLabel = draft.daysOfWeek.map((d) => shortDayLabel(d)).join(', ');
      const meta = [daysLabel, formatTimeRange(draft.startMinuteOfDay, draft.endMinuteOfDay)];
      if (draft.location) meta.push(draft.location);
      if (draft.instructor) meta.push(draft.instructor);

      if (isEditing) {
        const nameInput = el('input', {
          className: 'input',
          type: 'text',
          value: draft.className,
          placeholder: 'Class name',
          onInput: (e) => {
            draft.className = e.target.value;
          }
        });
        const locInput = el('input', {
          className: 'input',
          type: 'text',
          value: draft.location || '',
          placeholder: 'Room / location',
          onInput: (e) => {
            draft.location = e.target.value;
          }
        });
        const startInput = el('input', {
          className: 'input',
          type: 'time',
          value: minuteToInputTime(draft.startMinuteOfDay),
          onChange: (e) => {
            const parsed = inputTimeToMinute(e.target.value);
            if (parsed != null) draft.startMinuteOfDay = parsed;
          }
        });
        const endInput = el('input', {
          className: 'input',
          type: 'time',
          value: minuteToInputTime(draft.endMinuteOfDay),
          onChange: (e) => {
            const parsed = inputTimeToMinute(e.target.value);
            if (parsed != null) draft.endMinuteOfDay = parsed;
          }
        });
        const dayChipRow = el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
            const active = draft.daysOfWeek.includes(dayNum);
            return el(
              'button',
              {
                type: 'button',
                className: `chip${active ? ' active' : ''}`,
                onClick: () => {
                  const set = new Set(draft.daysOfWeek);
                  if (set.has(dayNum)) {
                    if (set.size > 1) set.delete(dayNum);
                  } else {
                    set.add(dayNum);
                  }
                  draft.daysOfWeek = Array.from(set).sort((a, b) => a - b);
                  renderResults();
                }
              },
              shortDayLabel(dayNum)
            );
          })
        );
        list.appendChild(
          el(
            'div',
            { className: 'card-subtle stack-sm' },
            el(
              'div',
              { className: 'row-between' },
              el('strong', { style: { fontSize: '13.5px' } }, 'Edit Class'),
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-primary btn-sm',
                  onClick: () => {
                    draft.className = (draft.className || '').trim() || 'Untitled Class';
                    draft.location = (draft.location || '').trim();
                    if (draft.endMinuteOfDay <= draft.startMinuteOfDay) {
                      draft.endMinuteOfDay = Math.min(1439, draft.startMinuteOfDay + 45);
                    }
                    editingDraftId = null;
                    renderResults();
                  }
                },
                'Done'
              )
            ),
            el('div', { className: 'form-grid-2' }, nameInput, locInput),
            el('div', { className: 'form-grid-2' }, startInput, endInput),
            dayChipRow
          )
        );
        continue;
      }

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
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              'aria-label': `Edit ${draft.className}`,
              onClick: (e) => {
                e.stopPropagation();
                editingDraftId = draft.id;
                renderResults();
              }
            },
            icon('edit', 14),
            'Edit'
          )
        )
      );
    }
    resultsHost.appendChild(list);
  }

  const segmentedBar = el('div', { className: 'admin-seg-tabs', role: 'tablist' }, screenshotTabBtn, exactTabBtn);

  const body = [
    segmentedBar,
    errorBox,
    statusEl,
    screenshotPanel,
    exactPanel,
    resultsHost,
    importDisabledHint
  ];

  return createModalShell('Scan & Import Schedule', onClose, body, [
    el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
    importBtn
  ]);
}

export function renderConfirmDialogModal({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  holdToConfirm = false,
  holdMs = 1100,
  onConfirm,
  onClose
}) {
  let busy = false;
  const holdHint = holdToConfirm
    ? el(
        'span',
        {
          id: 'confirm-hold-hint',
          className: 'dt-hold-hint',
          role: 'status',
          'aria-live': 'polite'
        },
        `Press and hold (or hold Space/Enter) for ${(holdMs / 1000).toFixed(1).replace(/\.0$/, '')}s to confirm. Release early to cancel.`
      )
    : null;

  let holdCtrl = null;
  const confirmBtn = el(
    'button',
    {
      type: 'button',
      className: destructive ? 'btn btn-danger-outline btn-sm' : 'btn btn-primary btn-sm',
      ...(!destructive ? { dataset: { magnetic: 'primary' } } : {}),
      ...(holdToConfirm ? { 'aria-describedby': 'confirm-hold-hint' } : {}),
      onClick: holdToConfirm
        ? undefined
        : async () => {
            if (busy) return;
            busy = true;
            setButtonAsyncFeedback(confirmBtn, 'busy', { busyLabel: 'Working…' });
            try {
              await onConfirm();
              setButtonAsyncFeedback(confirmBtn, 'success', { successLabel: 'Done', successDurationMs: 0 });
              setTimeout(() => onClose(), 220);
            } catch (err) {
              busy = false;
              setButtonAsyncFeedback(confirmBtn, 'idle', { idleNodes: [icon('check', 16), document.createTextNode(confirmLabel)] });
              triggerErrorShake(confirmBtn);
            }
          }
    },
    ...(holdToConfirm ? [confirmLabel] : [icon('check', 16), confirmLabel])
  );

  if (holdToConfirm) {
    holdCtrl = attachHoldToConfirm(confirmBtn, {
      holdMs,
      idleLabel: confirmLabel,
      holdingLabel: 'Keep holding…',
      busyLabel: 'Working…',
      successLabel: 'Done',
      onAnnounce: (msg) => {
        if (holdHint) holdHint.textContent = msg;
      },
      onCancel: () => {
        if (holdHint) holdHint.textContent = 'Hold cancelled — nothing was deleted.';
      },
      onConfirm: async () => {
        await onConfirm();
        setTimeout(() => onClose(), 260);
      }
    });
  }

  const safeClose = () => {
    holdCtrl?.cancel();
    onClose();
  };

  const backdrop = el(
    'div',
    {
      className: `modal-backdrop modal-backdrop-center${destructive ? ' modal-backdrop--critical' : ''}`,
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => {
        if (e.target === backdrop) safeClose();
      }
    },
    el(
      'div',
      { className: 'modal-sheet modal-confirm' },
      el('h2', { className: 'heading-md' }, title),
      el('p', { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.5' } }, message),
      holdHint,
      el(
        'div',
        { className: 'row-wrap', style: { justifyContent: 'flex-end', marginTop: '4px' } },
        el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: safeClose }, cancelLabel),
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
  onCancelGoogle,
  onOpenDemo,
  onOpenPrivacy,
  onOpenTerms,
  initialMode = 'chooser',
  intent = 'signin',
  initialError = '',
  googleBusy = false
}) {
  const validModes = ['chooser', 'signin', 'emaillink', 'signup'];
  let mode = validModes.includes(initialMode) ? initialMode : 'chooser';
  let busy = false;
  let googleLoading = Boolean(googleBusy);
  let showPassword = false;
  let dialogBackdrop = null;
  let titleHeading = null;
  let googleAttemptLocal = 0;

  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' }, role: 'alert' });
  const successBox = el('div', { className: 'info-callout', style: { display: 'none' }, role: 'status' });
  const googleStatusBox = el('div', { className: 'info-callout', style: { display: 'none' }, role: 'status' });

  const showError = (msg, { showRetryGoogle = false, invalidEl = null } = {}) => {
    successBox.style.display = 'none';
    const children = [
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', alignItems: 'flex-start' } },
        el('span', { 'aria-hidden': 'true', style: { flexShrink: '0', marginTop: '1px' } }, icon('error', 16)),
        el('span', {}, msg)
      )
    ];
    if (showRetryGoogle && onGoogleFallback) {
      children.push(
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              dataset: { magnetic: 'primary' },
              onClick: () => startGoogleFlow()
            },
            'Retry Google'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => setMode(intent === 'getstarted' ? 'signup' : 'signin')
            },
            'Use Email Instead'
          )
        )
      );
    }
    errorBox.replaceChildren(...children);
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (invalidEl && invalidEl instanceof HTMLElement) {
      invalidEl.setAttribute('aria-invalid', 'true');
      triggerErrorShake(invalidEl);
    } else if (mode !== 'chooser') {
      triggerErrorShake(submitBtn);
    }
  };
  const showSuccess = (msg) => {
    errorBox.style.display = 'none';
    successBox.replaceChildren(
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', alignItems: 'flex-start' } },
        el('span', { 'aria-hidden': 'true', style: { flexShrink: '0', marginTop: '1px' } }, icon('check', 16)),
        el('span', {}, msg)
      )
    );
    successBox.style.display = 'flex';
  };
  const clearBanners = () => {
    errorBox.style.display = 'none';
    successBox.style.display = 'none';
    emailInput?.removeAttribute?.('aria-invalid');
    passwordInput?.removeAttribute?.('aria-invalid');
  };

  function cancelGoogleFlow() {
    googleAttemptLocal += 1;
    googleLoading = false;
    googleStatusBox.style.display = 'none';
    onCancelGoogle?.();
    syncDisabled();
  }

  function showGoogleWaitingBanner() {
    googleStatusBox.replaceChildren(
      el('strong', {}, 'Waiting for Google sign-in…'),
      el(
        'span',
        { className: 'muted' },
        'Finish signing in inside the Google popup window. If your school network blocks Google popups, cancel and use Email or Email Link.'
      ),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '8px', marginTop: '4px' } },
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            onClick: () => cancelGoogleFlow()
          },
          'Cancel'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              cancelGoogleFlow();
              setMode('emaillink');
            }
          },
          'Switch to Email Link'
        )
      )
    );
    googleStatusBox.style.display = 'flex';
  }

  async function startGoogleFlow() {
    if (!onGoogleFallback || busy || googleLoading) return;
    clearBanners();
    googleAttemptLocal += 1;
    const thisAttempt = googleAttemptLocal;
    googleLoading = true;
    syncDisabled();
    showGoogleWaitingBanner();

    try {
      const result = await onGoogleFallback();
      if (thisAttempt !== googleAttemptLocal) return;
      googleLoading = false;
      googleStatusBox.style.display = 'none';
      if (result?.cancelled) {
        syncDisabled();
        return;
      }
      if (result?.error) {
        showError(result.error, { showRetryGoogle: true });
        syncDisabled();
        return;
      }
      setButtonAsyncFeedback(chooserGoogleBtn, 'success', {
        successLabel: 'Signed In',
        spinnerSize: 16,
        successDurationMs: 0
      });
      await new Promise((r) => setTimeout(r, 240));
      onClose();
    } catch (err) {
      if (thisAttempt !== googleAttemptLocal) return;
      googleLoading = false;
      googleStatusBox.style.display = 'none';
      showError(err?.message || 'Google sign-in could not be completed. Try again or use Email.', {
        showRetryGoogle: true
      });
      syncDisabled();
    }
  }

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
    id: 'auth-email-field',
    type: 'email',
    className: 'input',
    placeholder: 'you@gmail.com',
    autocomplete: 'email',
    inputmode: 'email',
    autocapitalize: 'none',
    spellcheck: 'false',
    required: true
  });
  emailInput.addEventListener('input', () => emailInput.removeAttribute('aria-invalid'));

  const passwordInput = el('input', {
    type: 'password',
    className: 'input auth-password-input',
    placeholder: 'Enter your password',
    autocomplete: 'current-password',
    'aria-describedby': 'auth-password-rules'
  });
  passwordInput.addEventListener('input', () => passwordInput.removeAttribute('aria-invalid'));

  const togglePasswordBtn = el(
    'button',
    {
      type: 'button',
      className: 'auth-password-toggle',
      'aria-label': 'Show password',
      'aria-pressed': 'false',
      onClick: () => {
        showPassword = !showPassword;
        passwordInput.type = showPassword ? 'text' : 'password';
        togglePasswordBtn.textContent = showPassword ? 'Hide' : 'Show';
        togglePasswordBtn.setAttribute('aria-label', showPassword ? 'Hide password' : 'Show password');
        togglePasswordBtn.setAttribute('aria-pressed', String(showPassword));
      }
    },
    'Show'
  );

  const passwordRuleHint = el(
    'span',
    { id: 'auth-password-rules', className: 'auth-field-hint' },
    'Password rule: at least 6 characters.'
  );

  const passwordField = el(
    'div',
    { className: 'field' },
    el('label', { className: 'field-label', for: 'auth-password-field' }, 'Password'),
    el('div', { className: 'auth-password-wrap' }, passwordInput, togglePasswordBtn),
    passwordRuleHint
  );
  passwordInput.id = 'auth-password-field';

  const modeHelperText = el('p', { className: 'auth-mode-helper' }, '');

  const signInTabBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      'aria-selected': 'false',
      className: 'chip',
      onClick: () => setMode('signin')
    },
    'Sign In'
  );
  const signUpTabBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      'aria-selected': 'false',
      className: 'chip',
      onClick: () => setMode('signup')
    },
    'Create Account'
  );
  const emailLinkTabBtn = el(
    'button',
    {
      type: 'button',
      role: 'tab',
      'aria-selected': 'false',
      className: 'chip',
      onClick: () => setMode('emaillink')
    },
    'One-Time Link'
  );
  const authModeTabsRow = el(
    'div',
    {
      className: 'chip-row',
      role: 'tablist',
      'aria-label': 'Sign in method',
      dataset: { tabGlideId: 'auth-mode-tabs' }
    },
    signInTabBtn,
    signUpTabBtn,
    emailLinkTabBtn
  );

  const chooserGoogleBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-block auth-chooser-btn',
      dataset: { magnetic: 'primary' },
      onClick: () => startGoogleFlow()
    },
    icon('globe', 18),
    'Continue with Google'
  );

  const chooserEmailBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-block auth-chooser-btn',
      onClick: () => setMode(intent === 'getstarted' ? 'signup' : 'signin')
    },
    icon('mail', 18),
    intent === 'getstarted' ? 'Continue with Email & Password' : 'Sign In with Email or One-Time Link'
  );

  const chooserView = el(
    'div',
    { className: 'stack-sm auth-chooser-view' },
    el(
      'p',
      { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
      intent === 'getstarted'
        ? 'Free for Hong Kong Adventist Academy students. Pick how you want to sign in — after creating your account, you can connect Canvas with a strictly read-only, device-only Access Token.'
        : 'Choose how you want to sign in. If school Wi-Fi blocks Google popups, use Email or a One-Time Email Link.'
    ),
    el('div', { className: 'stack-sm', style: { gap: '9px' } }, onGoogleFallback ? chooserGoogleBtn : null, chooserEmailBtn),
    intent === 'getstarted'
      ? el(
          'div',
          { className: 'auth-chooser-note' },
          el('strong', { style: { fontSize: '12.5px' } }, 'Canvas sync (set up right after sign-in):'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '12.5px', lineHeight: '1.45' } },
            'Read-only Canvas Access Token (full sync: assignments, live grades, announcements & feedback; stays on your device with optional Session-Only Mode).'
          )
        )
      : null,
    onOpenDemo
      ? el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            style: { alignSelf: 'center' },
            onClick: () => {
              onClose();
              onOpenDemo();
            }
          },
          icon('today', 15),
          'Explore Interactive Demo first (no account needed)'
        )
      : null
  );

  const submitBtn = el(
    'button',
    {
      type: 'submit',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' }
    },
    icon('mail', 16),
    'Sign In'
  );

  const resetBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { paddingLeft: '0', alignSelf: 'flex-start', minHeight: '34px' },
      onClick: async () => {
        if (busy) return;
        clearBanners();
        const email = emailInput.value.trim();
        if (!email || !email.includes('@')) {
          showError('Enter your Gmail or email address above first.', { invalidEl: emailInput });
          emailInput.focus();
          return;
        }
        busy = true;
        syncDisabled();
        setButtonAsyncFeedback(resetBtn, 'busy', { busyLabel: 'Sending reset…', spinnerSize: 14 });
        let sentOk = false;
        try {
          await onSendPasswordReset(email);
          sentOk = true;
          showSuccess(
            `If a password is already set on ${email}, a reset link was sent (check inbox & spam). If you previously used Google sign-in without a password, switch to "One-Time Link".`
          );
        } catch (err) {
          showError(err?.message || 'Could not send password reset email.');
        } finally {
          busy = false;
          syncDisabled();
          if (sentOk) {
            setButtonAsyncFeedback(resetBtn, 'success', {
              successLabel: 'Reset email sent',
              spinnerSize: 14,
              successDurationMs: 1400,
              idleNodes: [document.createTextNode('Forgot Password? Send Reset Email')]
            });
          } else {
            setButtonAsyncFeedback(resetBtn, 'error', {
              idleNodes: [document.createTextNode('Forgot Password? Send Reset Email')]
            });
          }
        }
      }
    },
    'Forgot Password? Send Reset Email'
  );

  const backToChooserBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      style: { paddingLeft: '0', minHeight: '34px' },
      onClick: () => setMode('chooser')
    },
    icon('back', 15),
    'All sign-in options'
  );

  const emailFormView = el(
    'form',
    {
      className: 'stack-sm auth-modal-form',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy || googleLoading) return;
        clearBanners();
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const displayName = nameInput.value.trim();
        if (!email || !email.includes('@')) {
          showError('Please enter a valid Gmail or email address.', { invalidEl: emailInput });
          emailInput.focus();
          return;
        }
        if (mode !== 'emaillink' && password.length < 6) {
          showError('Password must be at least 6 characters.', { invalidEl: passwordInput });
          passwordInput.focus();
          return;
        }
        busy = true;
        syncDisabled();
        let succeeded = false;
        let closeAfter = false;
        try {
          if (mode === 'emaillink') {
            if (!onSendSignInLink) {
              throw new Error('Email link sign-in is unavailable in this preview.');
            }
            await onSendSignInLink(email);
            succeeded = true;
            showSuccess(
              `Sign-in link sent to ${email}! Open your inbox (and spam folder) and click the link on this device to sign straight in.`
            );
          } else if (mode === 'signup') {
            await onEmailSignUp({ email, password, displayName });
            succeeded = true;
            closeAfter = true;
          } else {
            await onEmailSignIn({ email, password });
            succeeded = true;
            closeAfter = true;
          }
        } catch (err) {
          showError(err?.message || 'Sign-in failed. Please try again.');
        } finally {
          if (succeeded) {
            setButtonAsyncFeedback(submitBtn, 'success', {
              successLabel: mode === 'emaillink' ? 'Link Sent' : mode === 'signup' ? 'Account Created' : 'Signed In',
              successDurationMs: closeAfter ? 0 : 1200,
              onReturnIdle: () => {
                busy = false;
                syncDisabled();
              }
            });
            if (closeAfter) {
              setTimeout(() => onClose(), 300);
            } else {
              busy = false;
              resetBtn.disabled = false;
              chooserGoogleBtn.disabled = false;
              chooserEmailBtn.disabled = false;
            }
          } else {
            busy = false;
            syncDisabled();
          }
        }
      }
    },
    el('div', { className: 'row-between', style: { gap: '8px', flexWrap: 'wrap' } }, backToChooserBtn),
    authModeTabsRow,
    modeHelperText,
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
      { className: 'row-between auth-modal-actions', style: { marginTop: '4px', flexWrap: 'wrap', gap: '8px' } },
      onGoogleFallback
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              onClick: () => startGoogleFlow()
            },
            icon('globe', 15),
            'Use Google'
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

  const legalFooter = el(
    'div',
    { className: 'auth-modal-legal' },
    el('span', { className: 'muted' }, 'By continuing, you agree to the '),
    el(
      'a',
      {
        href: './privacy.html',
        className: 'auth-modal-privacy-link',
        onClick: (e) => handlePrivacyLinkClick(e, onOpenPrivacy)
      },
      'Privacy Policy'
    ),
    el('span', { className: 'muted' }, ' and '),
    el(
      'a',
      {
        href: './terms.html',
        className: 'auth-modal-privacy-link',
        onClick: (e) => handleTermsLinkClick(e, onOpenTerms)
      },
      'Terms of Use'
    ),
    el('span', { className: 'muted' }, '.')
  );

  function syncModeUi() {
    const isChooser = mode === 'chooser';
    chooserView.style.display = isChooser ? 'flex' : 'none';
    emailFormView.style.display = isChooser ? 'none' : 'flex';

    signInTabBtn.classList.toggle('active', mode === 'signin');
    signInTabBtn.setAttribute('aria-selected', String(mode === 'signin'));
    emailLinkTabBtn.classList.toggle('active', mode === 'emaillink');
    emailLinkTabBtn.setAttribute('aria-selected', String(mode === 'emaillink'));
    signUpTabBtn.classList.toggle('active', mode === 'signup');
    signUpTabBtn.setAttribute('aria-selected', String(mode === 'signup'));
    if (!isChooser) {
      requestAnimationFrame(() => authModeTabsRow._dtTabGlideSync?.(true));
    }
    nameField.style.display = mode === 'signup' ? 'flex' : 'none';
    passwordField.style.display = mode === 'emaillink' ? 'none' : 'flex';
    passwordRuleHint.style.display = mode === 'emaillink' ? 'none' : 'block';
    resetBtn.style.display = mode === 'signin' ? 'inline-flex' : 'none';
    passwordInput.setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');

    if (mode === 'emaillink') {
      modeHelperText.textContent =
        'No password or Google popup needed — we email a one-time link to your inbox. Also works if you previously signed in with Google on another device.';
    } else if (mode === 'signup') {
      modeHelperText.textContent =
        'New to DueToday? Create an email & password account below. Already used Google sign-in before? Use "One-Time Link" so your existing synced data stays in the same account.';
    } else if (mode === 'signin') {
      modeHelperText.textContent =
        'Sign in with your DueToday email & password. Works on school Chromebooks even when Google popups are blocked.';
    }

    if (titleHeading) {
      const nextTitle =
        mode === 'chooser'
          ? intent === 'getstarted'
            ? 'Get Started with DueToday'
            : 'Sign In to DueToday'
          : mode === 'signup'
            ? 'Create Account'
            : mode === 'emaillink'
              ? 'Sign In with One-Time Link'
              : 'Sign In with Email';
      titleHeading.textContent = nextTitle;
      if (dialogBackdrop) {
        dialogBackdrop.setAttribute('aria-label', nextTitle);
      }
    }
    syncDisabled();
  }

  function setMode(nextMode) {
    mode = nextMode;
    clearBanners();
    syncModeUi();
    if (nextMode !== 'chooser') {
      requestAnimationFrame(() => emailInput.focus());
    }
  }

  function syncDisabled() {
    const disabled = busy || googleLoading;
    submitBtn.disabled = disabled;
    resetBtn.disabled = disabled;
    chooserGoogleBtn.disabled = disabled;
    chooserEmailBtn.disabled = busy;
    chooserGoogleBtn.classList.toggle('dt-btn-busy', googleLoading);
    chooserGoogleBtn.setAttribute('aria-busy', String(googleLoading));
    chooserGoogleBtn.replaceChildren(
      googleLoading ? createButtonSpinnerNode(16) : icon('globe', 18),
      googleLoading ? 'Waiting for Google…' : 'Continue with Google'
    );

    const label = busy
      ? mode === 'emaillink'
        ? 'Sending link…'
        : mode === 'signup'
          ? 'Creating…'
          : 'Signing in…'
      : mode === 'emaillink'
        ? 'Send One-Time Link'
        : mode === 'signup'
          ? 'Create Account'
          : 'Sign In';
    submitBtn.classList.toggle('dt-btn-busy', busy);
    submitBtn.classList.remove('dt-btn-success');
    submitBtn.setAttribute('aria-busy', String(busy));
    submitBtn.replaceChildren(busy ? createButtonSpinnerNode(15) : icon('mail', 16), label);
  }

  const shell = createModalShell(
    mode === 'chooser'
      ? intent === 'getstarted'
        ? 'Get Started with DueToday'
        : 'Sign In to DueToday'
      : mode === 'signup'
        ? 'Create Account'
        : 'Sign In with Email',
    () => {
      if (googleLoading) cancelGoogleFlow();
      onClose();
    },
    [errorBox, successBox, googleStatusBox, chooserView, emailFormView, legalFooter],
    []
  );
  dialogBackdrop = shell;
  const sheet = shell.querySelector('.modal-sheet');
  if (sheet) sheet.classList.add('modal-sheet-auth');
  titleHeading = shell.querySelector('.modal-sheet > .row-between > h2');

  syncModeUi();
  if (googleLoading) {
    showGoogleWaitingBanner();
  }
  if (initialError) {
    showError(initialError, { showRetryGoogle: Boolean(onGoogleFallback) });
  }
  if (mode !== 'chooser') {
    requestAnimationFrame(() => emailInput.focus());
  }

  return shell;
}

export function renderCompleteEmailLinkModal({ onClose, onComplete }) {
  let busy = false;
  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' } });
  const showError = (msg, shakeTarget = null) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (shakeTarget) triggerErrorShake(shakeTarget);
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
    { type: 'submit', className: 'btn btn-primary btn-sm', dataset: { magnetic: 'primary' } },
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
          showError('Please enter the Gmail or email address that received this sign-in link.', emailInput);
          emailInput.focus();
          return;
        }
        busy = true;
        setButtonAsyncFeedback(confirmBtn, 'busy', { busyLabel: 'Signing in…' });
        try {
          await onComplete(email);
          setButtonAsyncFeedback(confirmBtn, 'success', { successLabel: 'Signed In', successDurationMs: 0 });
          setTimeout(() => onClose(), 300);
        } catch (err) {
          busy = false;
          setButtonAsyncFeedback(confirmBtn, 'idle', { idleNodes: [icon('mail', 16), document.createTextNode('Finish Sign-In')] });
          showError(err?.message || 'Could not complete sign-in with that link.', confirmBtn);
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

  const showError = (msg, shakeTarget = null) => {
    errorBox.replaceChildren(el('span', {}, msg));
    errorBox.style.display = 'flex';
    triggerErrorShake(errorBox);
    if (shakeTarget) triggerErrorShake(shakeTarget);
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
    { type: 'submit', className: 'btn btn-primary btn-sm', dataset: { magnetic: 'primary' } },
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
          showError('Password must be at least 6 characters.', pass1);
          pass1.focus();
          return;
        }
        if (pass1.value !== pass2.value) {
          showError('Passwords do not match.', pass2);
          pass2.focus();
          return;
        }
        busy = true;
        setButtonAsyncFeedback(saveBtn, 'busy', { busyLabel: 'Saving…' });
        try {
          await onLinkPassword(pass1.value);
          setButtonAsyncFeedback(saveBtn, 'success', { successLabel: 'Saved', successDurationMs: 0 });
          setTimeout(() => onClose(), 320);
        } catch (err) {
          busy = false;
          setButtonAsyncFeedback(saveBtn, 'idle', { idleNodes: [icon('lock', 16), document.createTextNode('Save Password')] });
          showError(err?.message || 'Could not save password.', saveBtn);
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
          ...(!isRead ? { dataset: { magnetic: 'primary' } } : {}),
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
  dismissedIds = new Set(),
  onClose,
  onSelectAnnouncement,
  onToggleRead,
  onDismiss,
  onRestoreDismissed,
  onMarkAllRead
}) {
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();
  let selectedCourseId = null;
  let showOlder = false;
  let showDismissed = false;

  const annKey = (a) => String(a.docId || a.announcementId || `${a.courseId || ''}:${a.title || ''}`);
  const localReadMap = new Map(announcements.map((a) => [annKey(a), Boolean(a.read)]));
  const localDismissed = new Set(dismissedIds instanceof Set ? dismissedIds : []);
  const isOlderThan30Days = (a) => Boolean(a.postedAtMillis && nowMs - Number(a.postedAtMillis) > THIRTY_DAYS_MS);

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
  const unreadCount = announcements.filter((a) => !localReadMap.get(annKey(a)) && !localDismissed.has(annKey(a))).length;

  const chipHost = el('div', { className: 'chip-row', style: { flexWrap: 'wrap' } });
  const filterMetaHost = el('div', { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } });
  const listHost = el('div', { className: 'stack-sm', style: { maxHeight: '52vh', overflowY: 'auto' } });

  function renderChips() {
    chipHost.replaceChildren();
    chipHost.appendChild(
      el(
        'button',
        {
          type: 'button',
          className: `chip${selectedCourseId === null ? ' selected' : ''}`,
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
            className: `chip${selectedCourseId === c.courseId ? ' selected' : ''}`,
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
    const byCourse = selectedCourseId
      ? announcements.filter((a) => String(a.courseId || 'canvas_general') === selectedCourseId)
      : announcements;
    const nonDismissed = showDismissed ? byCourse : byCourse.filter((a) => !localDismissed.has(annKey(a)));
    const olderHiddenCount = nonDismissed.filter((a) => isOlderThan30Days(a)).length;
    const dismissedCount = byCourse.filter((a) => localDismissed.has(annKey(a))).length;
    const filtered = showOlder ? nonDismissed : nonDismissed.filter((a) => !isOlderThan30Days(a));

    filterMetaHost.replaceChildren(
      el(
        'span',
        { className: 'muted', style: { fontSize: '12.5px' } },
        showOlder
          ? `Showing ${filtered.length} announcement${filtered.length === 1 ? '' : 's'}`
          : `Showing last 30 days (${filtered.length})${olderHiddenCount ? ` · ${olderHiddenCount} older hidden` : ''}`
      ),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        olderHiddenCount > 0
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => {
                  showOlder = !showOlder;
                  renderList();
                }
              },
              showOlder ? 'Hide older (>30d)' : `Show older (${olderHiddenCount})`
            )
          : null,
        dismissedCount > 0
          ? el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => {
                  showDismissed = !showDismissed;
                  renderList();
                }
              },
              showDismissed ? 'Hide dismissed' : `Show dismissed (${dismissedCount})`
            )
          : null
      )
    );

    if (!filtered.length) {
      listHost.appendChild(
        el(
          'div',
          { className: 'empty-state' },
          el('strong', { className: 'heading-sm' }, olderHiddenCount > 0 ? 'No announcements from the last 30 days' : 'No announcements'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13.5px' } },
            olderHiddenCount > 0
              ? `There are ${olderHiddenCount} older announcements hidden by default.`
              : 'Announcements from your Canvas courses will appear here after syncing.'
          ),
          olderHiddenCount > 0
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  onClick: () => {
                    showOlder = true;
                    renderList();
                  }
                },
                `Show older (${olderHiddenCount})`
              )
            : null
        )
      );
      return;
    }

    for (const ann of filtered) {
      const key = annKey(ann);
      const isRead = Boolean(localReadMap.get(key));
      const isDismissed = localDismissed.has(key);
      const color = courseColor(ann.courseColorIndex ?? 0);
      const snippet = String(ann.messagePlain || '').replace(/\s+/g, ' ').trim();
      listHost.appendChild(
        el(
          'div',
          { className: `announcement-card announcement-card-shell${isRead ? '' : ' unread'}` },
          el('div', { className: 'accent-bar', style: { backgroundColor: color } }),
          el(
            'div',
            { className: 'item-body' },
            el(
              'button',
              {
                type: 'button',
                className: 'announcement-card-open',
                onClick: () => {
                  onClose();
                  onSelectAnnouncement({ ...ann, read: isRead });
                }
              },
              el(
                'div',
                { className: 'row-between', style: { gap: '8px', width: '100%' } },
                el(
                  'div',
                  { className: 'row-gap', style: { gap: '6px', minWidth: '0' } },
                  !isRead ? el('span', { className: 'announcement-unread-dot', 'aria-label': 'Unread' }) : null,
                  el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, ann.courseName || 'Canvas')
                ),
                el('span', { className: 'muted', style: { fontSize: '11.5px', flexShrink: '0' } }, formatRelativePostedTime(ann.postedAtMillis))
              ),
              el('strong', { className: 'item-title' }, ann.title || 'Announcement'),
              snippet ? el('div', { className: 'announcement-snippet' }, snippet) : null,
              ann.authorName ? el('div', { className: 'item-meta' }, `Posted by ${ann.authorName}`) : null
            ),
            el(
              'div',
              { className: 'announcement-inline-actions' },
              onToggleRead
                ? el(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-ghost btn-xs',
                      onClick: async () => {
                        const next = !isRead;
                        localReadMap.set(key, next);
                        renderList();
                        await onToggleRead({ ...ann, read: isRead });
                      }
                    },
                    icon('check', 13),
                    isRead ? 'Mark unread' : 'Mark read'
                  )
                : null,
              onDismiss && !isDismissed
                ? el(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-ghost btn-xs',
                      onClick: async () => {
                        localDismissed.add(key);
                        localReadMap.set(key, true);
                        renderList();
                        await onDismiss(ann);
                      }
                    },
                    icon('close', 13),
                    'Dismiss'
                  )
                : onRestoreDismissed && isDismissed
                  ? el(
                      'button',
                      {
                        type: 'button',
                        className: 'btn btn-ghost btn-xs',
                        onClick: () => {
                          localDismissed.delete(key);
                          renderList();
                          onRestoreDismissed(ann);
                        }
                      },
                      'Restore'
                    )
                  : null
            )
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
  body.push(filterMetaHost);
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

export function renderAdminPresenceModal({
  presenceUsers = [],
  presenceLoading = false,
  presenceSuccess = false,
  presenceError = '',
  needsEmailVerification = false,
  verificationEmailSent = false,
  onSendVerificationEmail,
  onRefresh,
  onClose
}) {
  const nowMs = Date.now();
  const { onlineUsers, offlineUsers } = partitionAndSortPresenceUsers(presenceUsers, nowMs);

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
        className: `btn btn-outline btn-sm${presenceLoading ? ' dt-btn-busy' : presenceSuccess ? ' dt-btn-success' : ''}`,
        disabled: presenceLoading,
        'aria-busy': String(presenceLoading),
        onClick: () => onRefresh?.()
      },
      presenceLoading ? createButtonSpinnerNode(15) : presenceSuccess ? createButtonCheckNode(15) : icon('refresh', 15),
      presenceLoading ? 'Refreshing…' : presenceSuccess ? 'Updated' : 'Refresh'
    )
  );

  presenceHost.appendChild(
    el(
      'p',
      { className: 'muted', style: { margin: '0 0 4px 0', fontSize: '12.5px', lineHeight: '1.45' } },
      'Online Now only includes users active within the last 5 minutes. Stale or abruptly closed sessions automatically move to Recently Offline.'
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
  } else if (needsEmailVerification) {
    let sendingVerification = false;
    const sendVerifyBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        dataset: { magnetic: 'primary' },
        onClick: async () => {
          if (sendingVerification) return;
          sendingVerification = true;
          setButtonAsyncFeedback(sendVerifyBtn, 'busy', { busyLabel: 'Sending…', spinnerSize: 14 });
          try {
            await onSendVerificationEmail?.();
            setButtonAsyncFeedback(sendVerifyBtn, 'success', {
              successLabel: 'Email Sent',
              spinnerSize: 14,
              successDurationMs: 1400,
              idleNodes: [document.createTextNode('Send Verification Email')],
              onReturnIdle: () => {
                sendingVerification = false;
              }
            });
          } catch {
            sendingVerification = false;
            setButtonAsyncFeedback(sendVerifyBtn, 'error', {
              idleNodes: [document.createTextNode('Send Verification Email')]
            });
          }
        }
      },
      'Send Verification Email'
    );
    presenceHost.appendChild(
      el(
        'div',
        { className: 'info-callout error', style: { flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } },
        el(
          'span',
          {},
          presenceError ||
            'Admin access requires a verified email. Sign in with Google, or click Send Verification Email below and open the link in your inbox.'
        ),
        verificationEmailSent
          ? el('span', { style: { fontSize: '12px', fontWeight: '600' } }, 'Verification email sent — check your inbox, then click I Verified.')
          : null,
        el(
          'div',
          { className: 'row-wrap', style: { gap: '8px' } },
          sendVerifyBtn,
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              disabled: presenceLoading,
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
    const statusLabel = formatPresenceStatusLabel(
      { online: u.rawOnline ?? u.online, lastChangedAtMillis: u.lastChangedAtMillis },
      nowMs
    );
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
        el('div', { className: 'admin-presence-sub' }, statusLabel)
      ),
      el('span', { className: 'badge badge-neutral' }, formatPlatformLabel(u.platform))
    );
  };

  if (presenceLoading && !presenceUsers.length && !presenceError && !needsEmailVerification) {
    presenceHost.appendChild(
      createSkeletonList({ count: 3, variant: 'presence', label: 'Checking active users…' })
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
    const arrivalList = el('div', { className: 'stack-sm' });
    if (onlineUsers.length > 0) {
      arrivalList.appendChild(
        el('div', { className: 'admin-presence-section-label' }, `Online Now (${onlineUsers.length})`)
      );
      onlineUsers.forEach((u) => arrivalList.appendChild(buildPresenceCard(u)));
    }
    if (offlineUsers.length > 0) {
      arrivalList.appendChild(
        el('div', { className: 'admin-presence-section-label' }, `Recently Offline (${offlineUsers.length})`)
      );
      offlineUsers.forEach((u) => arrivalList.appendChild(buildPresenceCard(u)));
    }
    markSkeletonHandoffArrival(arrivalList);
    presenceHost.appendChild(arrivalList);
  }

  const presenceSection = el('div', { className: 'stack-sm' }, presenceSummaryRow, presenceHost);

  return createModalShell(
    'Admin Console — Active Users',
    onClose,
    [presenceSection],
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

    const bulkBtnDisabled = isGrades ? !hasExcludedGrades : !hasHiddenDue;
    const bulkDisabledReason = isGrades
      ? 'All classes are already counted in grades'
      : 'All classes are already shown in All Courses';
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
          disabled: bulkBtnDisabled,
          title: bulkBtnDisabled ? bulkDisabledReason : '',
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

export function renderDeleteAccountModal({ email = '', onClose, onConfirmDelete }) {
  let busy = false;
  const errorBox = el('div', { className: 'info-callout error', style: { display: 'none' }, role: 'alert' });
  const confirmInput = el('input', {
    type: 'text',
    className: 'input mono',
    placeholder: 'Type DELETE to confirm',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false'
  });

  const statusHint = el(
    'span',
    {
      id: 'delete-account-status-hint',
      className: 'dt-disabled-reason',
      role: 'status',
      'aria-live': 'polite'
    },
    'Type DELETE above to unlock permanent deletion.'
  );

  const isConfirmedText = () => confirmInput.value.trim().toUpperCase() === 'DELETE';

  const deleteBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-danger-outline btn-sm',
      disabled: true,
      title: 'Type DELETE above to unlock permanent deletion',
      'aria-describedby': 'delete-account-status-hint'
    },
    'Hold to Permanently Delete'
  );

  const holdCtrl = attachHoldToConfirm(deleteBtn, {
    holdMs: 1400,
    idleLabel: 'Hold to Permanently Delete',
    holdingLabel: 'Keep holding…',
    busyLabel: 'Deleting data…',
    successLabel: 'Deleted',
    isDisabled: () => busy || !isConfirmedText(),
    onAnnounce: (msg) => {
      statusHint.className = 'dt-hold-hint';
      statusHint.textContent = msg;
    },
    onCancel: () => {
      statusHint.className = 'dt-hold-hint';
      statusHint.textContent = 'Hold cancelled — your data was not deleted.';
    },
    onConfirm: async () => {
      if (busy || !isConfirmedText()) return;
      busy = true;
      confirmInput.disabled = true;
      errorBox.style.display = 'none';
      try {
        await onConfirmDelete();
        setTimeout(() => onClose(), 320);
      } catch (err) {
        busy = false;
        confirmInput.disabled = false;
        errorBox.replaceChildren(el('span', {}, err?.message || 'Could not complete deletion. Please try again.'));
        errorBox.style.display = 'flex';
        triggerErrorShake(errorBox);
        statusHint.className = 'dt-hold-hint';
        statusHint.textContent = 'Deletion failed — your account was not removed.';
        throw err;
      }
    }
  });

  const syncUnlockState = () => {
    const unlocked = !busy && isConfirmedText();
    deleteBtn.disabled = !unlocked;
    if (!unlocked) {
      holdCtrl?.cancel();
      deleteBtn.title = 'Type DELETE above to unlock permanent deletion';
      statusHint.className = 'dt-disabled-reason';
      statusHint.textContent = 'Type DELETE above to unlock permanent deletion.';
    } else {
      deleteBtn.title = 'Press and hold for 1.4 seconds to permanently delete';
      statusHint.className = 'dt-hold-hint';
      statusHint.textContent = 'Press and hold (or hold Space/Enter) for 1.4s to permanently delete. Release early to cancel.';
    }
  };

  confirmInput.addEventListener('input', syncUnlockState);

  const safeClose = () => {
    holdCtrl?.cancel();
    onClose();
  };

  const deleteShell = createModalShell(
    'Delete My Data & Account',
    safeClose,
    [
      el(
        'div',
        { className: 'info-callout error' },
        el('strong', {}, 'This permanently removes your DueToday workspace'),
        el(
          'span',
          {},
          'Deleting clears your saved courses, assignments, timetable sessions, personal notes, announcements, profile preferences, and any local Canvas tokens stored in this browser.'
        )
      ),
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.5' } },
        'Your actual Canvas LMS courses, grades, and submissions are never modified. Remember to also delete your "DueToday" token in Canvas (Profile → Settings → Approved Integrations) if you created one.'
      ),
      email
        ? el('span', { className: 'muted mono', style: { fontSize: '12px' } }, `Signed in as: ${email}`)
        : null,
      errorBox,
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'Type DELETE to confirm'),
        confirmInput
      ),
      statusHint
    ],
    [
      el('button', { type: 'button', className: 'btn btn-outline btn-sm', onClick: safeClose }, 'Cancel'),
      deleteBtn
    ]
  );
  deleteShell.classList.add('modal-backdrop--critical');
  return deleteShell;
}

const FEEDBACK_RECIPIENT = 'duetodaysupport@gmail.com';

export function renderFeedbackModal({ initialCategory = 'bug', onClose, onCopy }) {
  const categories = [
    {
      id: 'bug',
      label: 'Bug Report',
      iconName: 'error',
      subject: 'DueToday Bug Report',
      placeholder: 'What happened, what device/browser were you using, and what did you expect to see?'
    },
    {
      id: 'feature',
      label: 'Feature Request',
      iconName: 'sparkle',
      subject: 'DueToday Feature Request',
      placeholder: 'What feature or workflow would help during classes or exam week?'
    },
    {
      id: 'quote',
      label: 'Student Quote',
      iconName: 'chat',
      subject: 'DueToday Student Quote (With Permission)',
      placeholder: 'Share a short honest quote about how you use DueToday (e.g., Canvas deadlines, schedule, grades, or focus timer).'
    },
    {
      id: 'accessibility',
      label: 'Accessibility Issue',
      iconName: 'shield',
      subject: 'DueToday Accessibility Feedback',
      placeholder: 'Describe the screen, control, contrast, keyboard, or screen-reader issue you encountered and your device/browser.'
    }
  ];

  let activeCategory = categories.some((c) => c.id === initialCategory) ? initialCategory : 'bug';
  let quotePermission = false;

  const statusBox = el('div', {
    className: 'info-callout',
    role: 'status',
    'aria-live': 'polite',
    style: { display: 'none' }
  });
  const showStatus = (msg, tone = '') => {
    statusBox.className = tone ? `info-callout ${tone}` : 'info-callout';
    statusBox.setAttribute('role', tone === 'warn' || tone === 'error' ? 'alert' : 'status');
    statusBox.setAttribute('aria-live', tone === 'warn' || tone === 'error' ? 'assertive' : 'polite');
    statusBox.replaceChildren(
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', alignItems: 'flex-start' } },
        el('span', { 'aria-hidden': 'true', style: { flexShrink: '0', marginTop: '1px' } }, icon(tone === 'warn' || tone === 'error' ? 'error' : 'check', 16)),
        el('span', {}, msg)
      )
    );
    statusBox.style.display = 'flex';
  };
  const clearStatus = () => {
    statusBox.style.display = 'none';
    messageInput?.removeAttribute?.('aria-invalid');
  };

  const nameInput = el('input', {
    id: 'feedback-sender-input',
    className: 'input',
    type: 'text',
    maxLength: 80,
    autocomplete: 'name',
    placeholder: 'Optional — e.g., Alex C., Grade 10 (or leave blank)'
  });

  const messageInput = el('textarea', {
    id: 'feedback-message-input',
    className: 'textarea',
    rows: 4,
    maxLength: 2000,
    required: true,
    placeholder: categories.find((c) => c.id === activeCategory)?.placeholder || ''
  });
  messageInput.addEventListener('input', clearStatus);

  const permissionCheckbox = el('input', {
    type: 'checkbox',
    checked: false,
    style: { width: '16px', height: '16px', accentColor: 'var(--primary)', marginTop: '2px', flexShrink: '0' },
    onChange: (e) => {
      quotePermission = Boolean(e.target.checked);
      clearStatus();
    }
  });

  const permissionRow = el(
    'label',
    {
      className: 'row-gap',
      style: {
        display: 'none',
        alignItems: 'flex-start',
        gap: '10px',
        cursor: 'pointer',
        padding: '10px 12px',
        borderRadius: '12px',
        border: '1px solid var(--border)',
        background: 'var(--surface-variant)'
      }
    },
    permissionCheckbox,
    el(
      'span',
      { style: { fontSize: '13px', lineHeight: '1.45', color: 'var(--ink)' } },
      'Yes, DueToday has my permission to publish this quote (with the name/initials I wrote above, or anonymously if left blank) in the Student Feedback section of DueToday.'
    )
  );

  const tabsHost = el('div', {
    className: 'segmented',
    role: 'tablist',
    'aria-label': 'Feedback category',
    dataset: { tabGlideId: 'feedback-category-tabs' }
  });

  function getCategoryMeta() {
    return categories.find((c) => c.id === activeCategory) || categories[0];
  }

  function buildDraftParts() {
    const meta = getCategoryMeta();
    const message = messageInput.value.trim();
    const sender = nameInput.value.trim();
    const lines = [
      `Category: ${meta.label}`,
      sender ? `From: ${sender}` : 'From: Student (anonymous)',
      activeCategory === 'quote' ? `Permission to publish quote: ${quotePermission ? 'Yes' : 'No'}` : null,
      `Page: ${window.location.origin}${window.location.pathname}`,
      '',
      message
    ].filter((line) => line !== null);
    return {
      to: FEEDBACK_RECIPIENT,
      subject: meta.subject,
      body: lines.join('\n')
    };
  }

  function validateDraft() {
    const message = messageInput.value.trim();
    if (!message) {
      messageInput.setAttribute('aria-invalid', 'true');
      showStatus('Please write a short message first so your email draft is ready to send.', 'warn');
      triggerErrorShake(statusBox);
      triggerErrorShake(messageInput);
      messageInput.focus();
      return null;
    }
    if (activeCategory === 'quote' && !quotePermission) {
      showStatus('Tick the permission box above if you want your quote considered for the Student Feedback section, or switch to Feature Request / Bug Report.', 'warn');
      triggerErrorShake(statusBox);
      triggerErrorShake(permissionRow);
      return null;
    }
    return buildDraftParts();
  }

  function renderTabs({ focusActive = false } = {}) {
    const meta = getCategoryMeta();
    messageInput.placeholder = meta.placeholder;
    permissionRow.style.display = activeCategory === 'quote' ? 'flex' : 'none';
    const tabButtons = categories.map((cat, idx) => {
      const selected = activeCategory === cat.id;
      return el(
        'button',
        {
          type: 'button',
          role: 'tab',
          tabIndex: selected ? '0' : '-1',
          'aria-selected': selected ? 'true' : 'false',
          className: `seg-btn${selected ? ' active' : ''}`,
          onClick: () => {
            activeCategory = cat.id;
            clearStatus();
            renderTabs({ focusActive: true });
          },
          onKeydown: (e) => {
            let nextIdx = -1;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              nextIdx = (idx + 1) % categories.length;
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
              nextIdx = (idx - 1 + categories.length) % categories.length;
            } else if (e.key === 'Home') {
              nextIdx = 0;
            } else if (e.key === 'End') {
              nextIdx = categories.length - 1;
            }
            if (nextIdx >= 0) {
              e.preventDefault();
              activeCategory = categories[nextIdx].id;
              clearStatus();
              renderTabs({ focusActive: true });
            }
          }
        },
        icon(cat.iconName, 14),
        cat.label
      );
    });
    const existingPill = tabsHost.querySelector(':scope > .dt-tab-glide-pill');
    tabsHost.replaceChildren(...(existingPill ? [existingPill] : []), ...tabButtons);
    tabsHost._dtTabGlideSync?.(true);
    if (focusActive) {
      const activeIdx = Math.max(0, categories.findIndex((c) => c.id === activeCategory));
      try {
        tabButtons[activeIdx]?.focus({ preventScroll: true });
      } catch {
        tabButtons[activeIdx]?.focus();
      }
    }
  }
  renderTabs();

  let openingDraft = false;
  const openEmailBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      dataset: { magnetic: 'primary' },
      onClick: () => {
        if (openingDraft) return;
        const draft = validateDraft();
        if (!draft) return;
        openingDraft = true;
        setButtonAsyncFeedback(openEmailBtn, 'busy', { busyLabel: 'Opening draft…', spinnerSize: 15 });
        const mailtoHref = `mailto:${draft.to}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
        const link = document.createElement('a');
        link.href = mailtoHref;
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        showStatus(
          'Opened your default email app with a prefilled draft — review it and press Send there. If no email app opened, use "Copy Email & Message" below.'
        );
        window.setTimeout(() => {
          setButtonAsyncFeedback(openEmailBtn, 'success', {
            successLabel: 'Draft Opened',
            spinnerSize: 15,
            successDurationMs: 1400,
            idleNodes: [icon('mail', 15), document.createTextNode('Open Email Draft')],
            onReturnIdle: () => {
              openingDraft = false;
            }
          });
        }, 160);
      }
    },
    icon('mail', 15),
    'Open Email Draft'
  );

  const copyFallbackBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      onClick: async () => {
        const draft = validateDraft();
        if (!draft) return;
        const fullText = `To: ${draft.to}\nSubject: ${draft.subject}\n\n${draft.body}`;
        let copied = true;
        if (typeof onCopy === 'function') {
          const res = await onCopy(fullText, 'Email & message copied — paste it into Gmail or your mail app.');
          if (res === false) copied = false;
        } else if (navigator.clipboard?.writeText) {
          copied = await navigator.clipboard.writeText(fullText).then(() => true).catch(() => false);
        }
        if (copied) {
          flashButtonCopied(copyFallbackBtn, { copiedLabel: 'Copied', iconSize: 15 });
          showStatus(`Copied your draft and recipient (${draft.to}). Paste it into Gmail or any mail app whenever you're ready to send.`);
        } else {
          triggerErrorShake(copyFallbackBtn);
          showStatus('Clipboard permission blocked. Select and copy the message manually.', 'error');
        }
      }
    },
    icon('copy', 15),
    'Copy Email & Message'
  );

  const feedbackEmailChip = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-ghost btn-xs mono feedback-email-chip',
      onClick: async () => {
        let copied = true;
        if (typeof onCopy === 'function') {
          const res = await onCopy(FEEDBACK_RECIPIENT, `Copied ${FEEDBACK_RECIPIENT}`);
          if (res === false) copied = false;
        } else if (navigator.clipboard?.writeText) {
          copied = await navigator.clipboard.writeText(FEEDBACK_RECIPIENT).then(() => true).catch(() => false);
        }
        if (copied) {
          flashButtonCopied(feedbackEmailChip, { copiedLabel: 'Copied', iconSize: 13 });
          showStatus(`Copied ${FEEDBACK_RECIPIENT} to your clipboard.`);
        } else {
          triggerErrorShake(feedbackEmailChip);
        }
      }
    },
    icon('copy', 13),
    FEEDBACK_RECIPIENT
  );

  const shell = createModalShell(
    'Share Feedback with DueToday',
    onClose,
    [
      el(
        'p',
        { className: 'muted', style: { margin: '0', fontSize: '13.5px', lineHeight: '1.55' } },
        'Pick a topic, write your message, and press Open Email Draft when ready. Nothing is sent automatically — you always review and send from your own email app.'
      ),
      tabsHost,
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'Your Name or Initials (Optional)'),
        nameInput
      ),
      el(
        'label',
        { className: 'field' },
        el('span', { className: 'field-label' }, 'Message'),
        messageInput
      ),
      permissionRow,
      el(
        'div',
        { className: 'info-callout' },
        el('strong', {}, 'Privacy reminder'),
        el('span', { className: 'muted' }, 'Never paste Canvas access tokens, school passwords, or private account links in feedback messages.')
      ),
      statusBox,
      el(
        'div',
        { className: 'feedback-fallback-box' },
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
          el('span', { className: 'muted', style: { fontSize: '12.5px' } }, 'No default mail app on this Chromebook or browser? Copy and email directly:'),
          feedbackEmailChip
        )
      )
    ],
    [
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: onClose }, 'Close'),
      copyFallbackBtn,
      openEmailBtn
    ]
  );
  const sheet = shell.querySelector('.modal-sheet');
  if (sheet) sheet.classList.add('feedback-modal-sheet');
  return shell;
}



