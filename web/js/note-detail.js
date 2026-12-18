import { el, icon } from './dom.js?v=86';
import { COURSE_PALETTE, courseColor, formatFullDueDateTime } from './formatters.js?v=34';
import { flashButtonCopied } from './motion-effects.js?v=10';
import {
  computeNextTriggerMillis,
  formatNoteScheduleSummary,
  isDailyRecurringNote,
  isNoteReminderPast
} from './note-reminder.js?v=2';

const NOTE_COLOR_NAMES = [
  'Cobalt',
  'Terracotta',
  'Forest Sage',
  'Academic Plum',
  'Ochre Gold',
  'Deep Teal',
  'Berry Rose',
  'Oxford Slate'
];

function resolveTimestampMillis(value, fallback = null) {
  if (typeof value === 'number' && !Number.isNaN(value) && value > 0) {
    return value;
  }
  if (value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  if (value && typeof value.seconds === 'number') {
    return value.seconds * 1000;
  }
  return fallback;
}

function formatDateTimeWithYear(epochMillis) {
  if (epochMillis == null) return 'Not available';
  const d = new Date(epochMillis);
  if (Number.isNaN(d.getTime())) return 'Not available';
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  });
  return `${datePart} at ${timePart}`;
}

export function renderNoteDetailScreen({
  note,
  onBack,
  onEdit,
  onToggleComplete,
  onTogglePin,
  onDelete,
  onStartFocus,
  onAskGemini,
  onCopy
}) {
  const done = Boolean(note.completed);
  const pinned = Boolean(note.pinned);
  const nowMs = Date.now();
  const isRecurring = isDailyRecurringNote(note);
  const remindAt = note.remindAtMillis != null ? Number(note.remindAtMillis) : null;
  const hasReminder = isRecurring || remindAt != null;
  const isReminderPast = isNoteReminderPast(note, nowMs);
  const scheduleSummary = formatNoteScheduleSummary(note, nowMs);
  const nextDailyTrigger = isRecurring && !done
    ? computeNextTriggerMillis(
        {
          remindAtMillis: note.remindAtMillis,
          recurrence: note.reminderRecurrence,
          startMillis: note.reminderStartMillis,
          endMillis: note.reminderEndMillis,
          minuteOfDay: note.reminderMinuteOfDay,
          completed: done
        },
        nowMs
      )
    : null;
  const safeColorIndex =
    ((Number(note.colorIndex) || 0) % COURSE_PALETTE.length + COURSE_PALETTE.length) %
    COURSE_PALETTE.length;
  const accentHex = courseColor(safeColorIndex);
  const colorLabel = NOTE_COLOR_NAMES[safeColorIndex] || 'Accent';

  const createdMs = resolveTimestampMillis(note.createdAtMillis ?? note.createdAt, null);
  const updatedMs = resolveTimestampMillis(note.updatedAtMillis ?? note.updatedAt, createdMs);
  const bodyText = String(note.body || '').trim();

  const statusBadges = [
    el(
      'span',
      { className: `badge ${done ? 'badge-tertiary' : 'badge-primary'}` },
      done ? 'Done' : 'To Do'
    )
  ];
  if (pinned) {
    statusBadges.push(
      el(
        'span',
        { className: 'badge badge-secondary', style: { gap: '4px' } },
        icon('pin', 12),
        'Pinned'
      )
    );
  }
  if (hasReminder) {
    const badgeLabel = isRecurring
      ? (isReminderPast ? 'Reminder Ended' : 'Daily Reminder')
      : (isReminderPast ? 'Reminder Overdue' : 'Reminder Set');
    statusBadges.push(
      el(
        'span',
        {
          className: `badge ${
            done ? 'badge-neutral' : isReminderPast ? 'badge-error' : 'badge-secondary'
          }`,
          style: { gap: '4px' }
        },
        icon(isRecurring ? 'repeat' : 'bell', 12),
        badgeLabel
      )
    );
  }

  const copyBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      onClick: async () => {
        const textToCopy = bodyText ? `${note.title || ''}\n\n${bodyText}`.trim() : String(note.title || '').trim();
        const copied = await onCopy?.(textToCopy);
        if (copied !== false) {
          flashButtonCopied(copyBtn, { copiedLabel: 'Copied', iconSize: 15 });
        }
      }
    },
    icon('copy', 15),
    'Copy'
  );

  const headerBar = el(
    'header',
    { className: 'note-detail-header row-between detail-anim-stagger', style: { '--stagger-i': '0' } },
    el(
      'div',
      { className: 'row-gap', style: { minWidth: '0', flex: '1' } },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          'aria-label': 'Back from note details',
          title: 'Back',
          onClick: onBack
        },
        icon('back', 20)
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
        el('span', { className: 'eyebrow' }, 'PERSONAL NOTE'),
        el('h1', { className: 'heading-md', style: { margin: '0' } }, 'Note Details')
      )
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '6px', flexShrink: '0' } },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          style: { color: pinned ? 'var(--secondary)' : 'var(--muted)' },
          'aria-label': pinned ? 'Unpin note' : 'Pin note',
          title: pinned ? 'Unpin note' : 'Pin note',
          onClick: () => onTogglePin(note)
        },
        icon('pin', 18)
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn',
          style: { color: 'var(--error)' },
          'aria-label': 'Delete note',
          title: 'Delete note',
          onClick: () => onDelete(note)
        },
        icon('trash', 18)
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal btn-sm',
          onClick: () => onEdit(note)
        },
        icon('edit', 15),
        'Edit'
      )
    )
  );

  const heroCard = el(
    'section',
    { className: 'card note-detail-hero-card detail-anim-stagger', style: { '--stagger-i': '1' } },
    el('div', {
      className: 'note-detail-accent-bar',
      style: { backgroundColor: accentHex, opacity: done ? '0.45' : '1' }
    }),
    el(
      'div',
      { className: 'note-detail-hero-body stack-sm', style: { gap: '12px' } },
      el('div', { className: 'row-wrap', style: { gap: '8px' } }, ...statusBadges),
      el(
        'h2',
        {
          className: `note-detail-title${done ? ' is-done' : ''}`
        },
        note.title || 'Untitled Note'
      )
    )
  );

  const detailsCard = el(
    'section',
    { className: 'card stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': '2' } },
    el(
      'div',
      { className: 'row-between' },
      el('span', { className: 'field-label', style: { margin: '0' } }, 'Details'),
      copyBtn
    ),
    bodyText
      ? el('div', { className: 'note-detail-body-text' }, bodyText)
      : el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
          'No extra details added yet. Tap Edit to add notes, checklist items, or links.'
        )
  );

  const infoRows = [
    metadataRow(
      'Reminder',
      scheduleSummary || 'No reminder set',
      { tone: isReminderPast ? 'error' : hasReminder ? 'strong' : 'muted' }
    ),
    ...(nextDailyTrigger != null
      ? [metadataRow('Next Alert', formatFullDueDateTime(nextDailyTrigger, false), { tone: 'strong' })]
      : []),
    metadataRow('Pinned', pinned ? 'Pinned to top & Today' : 'Not pinned', {
      tone: pinned ? 'strong' : 'muted'
    }),
    el(
      'div',
      { className: 'note-detail-meta-row' },
      el('span', { className: 'note-detail-meta-label' }, 'Color Tag'),
      el(
        'span',
        { className: 'note-detail-meta-value row-gap', style: { gap: '8px' } },
        el('span', { className: 'course-dot', style: { backgroundColor: accentHex } }),
        el('span', {}, colorLabel)
      )
    ),
    metadataRow('Created', formatDateTimeWithYear(createdMs)),
    metadataRow('Last Updated', formatDateTimeWithYear(updatedMs))
  ];

  const infoCard = el(
    'section',
    { className: 'card-subtle stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': '3' } },
    el('span', { className: 'field-label', style: { margin: '0' } }, 'Note Info'),
    el('div', { className: 'note-detail-meta-list' }, ...infoRows)
  );

  const actionsSection = el(
    'section',
    { className: 'note-detail-actions stack-sm', style: { gap: '10px' } },
    el(
      'div',
      { className: 'grid-2 detail-anim-stagger', style: { '--stagger-i': '4' } },
      el(
        'button',
        {
          type: 'button',
          className: done ? 'btn btn-tonal' : 'btn btn-primary',
          ...(!done ? { dataset: { magnetic: 'primary' } } : {}),
          onClick: () => onToggleComplete(note)
        },
        done ? icon('refresh', 17) : icon('check', 17),
        done ? 'Mark as Due' : 'Mark Done'
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-outline',
          onClick: () => onEdit(note)
        },
        icon('edit', 17),
        'Edit Note'
      )
    ),
    el(
      'div',
      { className: 'stack-sm detail-anim-stagger', style: { '--stagger-i': '5' } },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal',
          onClick: () => onStartFocus(note)
        },
        icon('timer', 17),
        'Focus (25m)'
      )
    )
  );

  return el(
    'div',
    { className: 'note-detail-inner' },
    headerBar,
    el(
      'div',
      { className: 'note-detail-scroll' },
      el(
        'div',
        { className: 'note-detail-content stack-md' },
        heroCard,
        detailsCard,
        infoCard,
        actionsSection
      )
    )
  );
}

function metadataRow(label, value, { tone = 'strong' } = {}) {
  return el(
    'div',
    { className: 'note-detail-meta-row' },
    el('span', { className: 'note-detail-meta-label' }, label),
    el(
      'span',
      {
        className: `note-detail-meta-value${
          tone === 'error' ? ' is-error' : tone === 'muted' ? ' is-muted' : ''
        }`
      },
      value
    )
  );
}
