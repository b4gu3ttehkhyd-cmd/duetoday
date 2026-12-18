import { el, icon, isSafeExternalUrl } from './dom.js?v=86';
import {
  courseColor,
  formatAssignmentGrade,
  formatCountdownBadge,
  formatFullDueDateTime,
  formatPoints,
  formatShortDateTime,
  isItemDone,
  isItemGradedMissing,
  isItemLate,
  isItemMissingOnly,
  isItemOverdue,
  parseTeacherComments
} from './formatters.js?v=34';
import { createSkeletonList, flashButtonCopied } from './motion-effects.js?v=10';

function formatItemTypeLabel(raw) {
  const map = {
    ASSIGNMENT: 'Assignment',
    QUIZ: 'Quiz',
    DISCUSSION: 'Discussion',
    CALENDAR_EVENT: 'Event',
    EVENT: 'Event',
    PLANNER_NOTE: 'Planner Note',
    ANNOUNCEMENT: 'Announcement',
    TODO: 'To-Do'
  };
  const key = String(raw || '').toUpperCase();
  return map[key] || (key ? key.replace(/_/g, ' ') : 'Assignment');
}

function formatRelativeSyncTime(syncMs, nowMs = Date.now()) {
  const n = Number(syncMs);
  if (!Number.isFinite(n) || n <= 0) return '';
  const diffMins = Math.max(0, Math.floor((nowMs - n) / 60000));
  let rel = '';
  if (diffMins < 1) rel = 'just now';
  else if (diffMins < 60) rel = `${diffMins}m ago`;
  else if (diffMins < 1440) rel = `${Math.floor(diffMins / 60)}h ago`;
  else rel = new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const shortDt = formatShortDateTime(n);
  return shortDt ? `${rel} • ${shortDt}` : rel;
}

export function renderAssignmentDetailScreen({
  item,
  course,
  isRefreshingSubmission = false,
  canRefreshSubmission = false,
  proxyNeedsCommentsUpdate = false,
  onRefreshSubmission,
  onBack,
  onToggleComplete,
  onAskGemini,
  onStartFocus,
  onCopy
}) {
  const done = isItemDone(item);
  const color = courseColor(course?.colorIndex ?? item.courseColorIndex ?? 0);
  const courseTitle = (course?.name && String(course.name).trim()) || item.courseName || 'Course';
  const rawCourseCode = course?.courseCode ? String(course.courseCode).trim() : '';
  const courseCode = rawCourseCode && rawCourseCode.toLowerCase() !== courseTitle.toLowerCase()
    ? rawCourseCode
    : '';
  const points = formatPoints(item.pointsPossible);
  const isAllDay = Boolean(item.allDay ?? item.isAllDay);
  const hasDue = item.dueAtMillis != null && !Number.isNaN(Number(item.dueAtMillis));
  const countdown = hasDue ? formatCountdownBadge(item.dueAtMillis, isAllDay, false) : '';
  const dueFormatted = formatFullDueDateTime(item.dueAtMillis, isAllDay);
  const overdue = isItemOverdue(item);
  const externalUrl = item.htmlUrl || item.canvasUrl || '';
  const hasValidUrl = isSafeExternalUrl(externalUrl);

  const missingOnly = isItemMissingOnly(item);
  const gradedMissing = isItemGradedMissing(item);
  const late = isItemLate(item);
  const gradeDisplay = formatAssignmentGrade(item);
  const teacherComments = parseTeacherComments(item.teacherCommentsJson);
  const itemTypeLabel = formatItemTypeLabel(item.itemType);
  const descText = String(item.descriptionPlain || '').trim();

  let statusLabel = 'To Do';
  let statusBadgeClass = 'badge-primary';
  if (gradedMissing) {
    statusLabel = 'Graded · Missing';
    statusBadgeClass = 'badge-error';
  } else if (missingOnly) {
    statusLabel = 'Missing';
    statusBadgeClass = 'badge-error';
  } else if (done && item.canvasLate && item.canvasGraded) {
    statusLabel = 'Graded · Late';
    statusBadgeClass = 'badge-secondary';
  } else if (done && item.canvasLate) {
    statusLabel = 'Submitted · Late';
    statusBadgeClass = 'badge-secondary';
  } else if (item.canvasGraded) {
    statusLabel = 'Graded';
    statusBadgeClass = 'badge-tertiary';
  } else if (item.canvasSubmitted) {
    statusLabel = 'Submitted in Canvas';
    statusBadgeClass = 'badge-tertiary';
  } else if (item.localCompleted) {
    statusLabel = 'Marked Done';
    statusBadgeClass = 'badge-tertiary';
  } else if (late || overdue) {
    statusLabel = 'Late';
    statusBadgeClass = 'badge-secondary';
  }

  const statusChips = [
    el('span', { className: `badge ${statusBadgeClass}` }, statusLabel)
  ];
  if (hasDue && !done && countdown) {
    statusChips.push(
      el(
        'span',
        { className: `badge ${missingOnly || late || overdue ? 'badge-error' : 'badge-neutral'}` },
        countdown
      )
    );
  }
  statusChips.push(el('span', { className: 'badge badge-neutral' }, itemTypeLabel));
  if (points) {
    statusChips.push(el('span', { className: 'badge badge-neutral' }, points));
  }

  const eyebrowText = courseCode
    ? `${itemTypeLabel.toUpperCase()} · ${courseCode}`
    : `CANVAS ${itemTypeLabel.toUpperCase()}`;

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
          'aria-label': 'Back from assignment details',
          title: 'Back',
          onClick: onBack
        },
        icon('back', 20)
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '1px', minWidth: '0' } },
        el('span', { className: 'eyebrow' }, eyebrowText),
        el('h1', { className: 'heading-md', style: { margin: '0' } }, 'Assignment Details')
      )
    ),
    el(
      'div',
      { className: 'row-gap', style: { gap: '8px', flexShrink: '0' } },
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
        : null,
      hasValidUrl
        ? el(
            'a',
            {
              href: externalUrl.trim(),
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn-tonal btn-sm'
            },
            icon('external', 15),
            'Canvas'
          )
        : null
    )
  );

  const heroCard = el(
    'section',
    { className: 'card note-detail-hero-card detail-anim-stagger', style: { '--stagger-i': '1' } },
    el('div', {
      className: 'note-detail-accent-bar',
      style: {
        backgroundColor: missingOnly || gradedMissing ? 'var(--error)' : color,
        opacity: done ? '0.55' : '1'
      }
    }),
    el(
      'div',
      { className: 'note-detail-hero-body stack-sm', style: { gap: '12px' } },
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', minWidth: '0' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el(
          'span',
          {
            style: {
              fontWeight: '600',
              fontSize: '13.5px',
              color: 'var(--primary)',
              overflowWrap: 'anywhere'
            }
          },
          courseCode ? `${courseTitle} · ${courseCode}` : courseTitle
        )
      ),
      el('div', { className: 'row-wrap', style: { gap: '8px' } }, ...statusChips),
      el('h2', { className: 'note-detail-title' }, item.title || 'Untitled item')
    )
  );

  let cardStagger = 2;
  let gradeCard = null;
  if (gradeDisplay || item.canvasGraded) {
    const gradeTone = gradedMissing
      ? 'is-error'
      : late
        ? 'is-late'
        : 'is-graded';
    const gradedOnStr = formatShortDateTime(item.gradedAtMillis);
    gradeCard = el(
      'section',
      { className: `detail-grade-card ${gradeTone} detail-anim-stagger`, style: { '--stagger-i': String(cardStagger++) } },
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
        : el(
            'strong',
            { style: { fontSize: '15px' } },
            isRefreshingSubmission ? 'Checking Canvas for score…' : 'Graded — score not posted yet'
          ),
      gradedOnStr
        ? el('span', { className: 'detail-grade-sub' }, `Graded ${gradedOnStr}`)
        : null
    );
  }

  const copyBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn-outline btn-sm',
      onClick: async () => {
        const parts = [String(item.title || '').trim(), `${courseTitle}${hasDue ? ` • Due ${dueFormatted}` : ''}`];
        if (descText) parts.push('', descText);
        const copied = await onCopy?.(parts.filter((line, idx) => idx < 2 || line !== undefined).join('\n').trim());
        if (copied !== false) {
          flashButtonCopied(copyBtn, { copiedLabel: 'Copied', iconSize: 15 });
        }
      }
    },
    icon('copy', 15),
    'Copy'
  );

  const detailsCard = el(
    'section',
    { className: 'card stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
    el(
      'div',
      { className: 'row-between' },
      el('span', { className: 'field-label', style: { margin: '0' } }, 'Instructions & Details'),
      copyBtn
    ),
    descText
      ? el('div', { className: 'note-detail-body-text' }, descText)
      : el(
          'p',
          { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.55' } },
          'No instructions or description provided on Canvas yet.'
        )
  );

  let commentsCard = null;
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
        createSkeletonList({
          count: 2,
          variant: 'comment',
          label: 'Checking Canvas for grade and teacher comments…'
        })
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

    commentsCard = el(
      'section',
      { className: 'card stack-sm detail-anim-stagger', style: { gap: '12px', '--stagger-i': String(cardStagger++) } },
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
    );
  }

  const syncedText = formatRelativeSyncTime(item.syncedAtMillis);
  const gradedFullText = item.gradedAtMillis
    ? formatFullDueDateTime(item.gradedAtMillis, false)
    : '';
  const scoreSummaryText = gradeDisplay
    ? (gradeDisplay.secondaryText
        ? `${gradeDisplay.primaryText} (${gradeDisplay.secondaryText})`
        : gradeDisplay.primaryText)
    : '';

  const infoRows = [
    el(
      'div',
      { className: 'note-detail-meta-row' },
      el('span', { className: 'note-detail-meta-label' }, 'Course'),
      el(
        'span',
        { className: 'note-detail-meta-value row-gap', style: { gap: '8px', justifyContent: 'flex-end' } },
        el('span', { className: 'course-dot', style: { backgroundColor: color } }),
        el('span', {}, courseCode ? `${courseTitle} (${courseCode})` : courseTitle)
      )
    ),
    metadataRow('Type', itemTypeLabel),
    metadataRow('Due Date', dueFormatted, { tone: hasDue ? 'strong' : 'muted' }),
    ...(hasDue
      ? [
          metadataRow('Time Left', done ? 'Completed' : countdown, {
            tone: done ? 'strong' : missingOnly || late || overdue ? 'error' : 'strong'
          })
        ]
      : []),
    metadataRow('Status', statusLabel, {
      tone: missingOnly || gradedMissing ? 'error' : 'strong'
    }),
    ...(points ? [metadataRow('Points', points)] : []),
    ...(scoreSummaryText ? [metadataRow('Score', scoreSummaryText)] : []),
    ...(gradedFullText ? [metadataRow('Graded At', gradedFullText)] : []),
    ...(syncedText ? [metadataRow('Last Synced', syncedText, { tone: 'muted' })] : [])
  ];

  const infoCard = el(
    'section',
    { className: 'card-subtle stack-sm detail-anim-stagger', style: { gap: '10px', '--stagger-i': String(cardStagger++) } },
    el('span', { className: 'field-label', style: { margin: '0' } }, 'Assignment Info'),
    el('div', { className: 'note-detail-meta-list' }, ...infoRows)
  );

  const primaryRowChildren = [
    el(
      'button',
      {
        type: 'button',
        className: done ? 'btn btn-tonal' : 'btn btn-primary',
        ...(!done ? { dataset: { magnetic: 'primary' } } : {}),
        onClick: () => onToggleComplete?.(item)
      },
      done ? icon('refresh', 17) : icon('check', 17),
      done ? 'Mark as Due' : 'Mark Done'
    )
  ];
  if (hasValidUrl) {
    primaryRowChildren.push(
      el(
        'a',
        {
          href: externalUrl.trim(),
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-outline'
        },
        icon('external', 17),
        'Open in Canvas'
      )
    );
  }

  const actionsSection = el(
    'section',
    { className: 'note-detail-actions stack-sm', style: { gap: '10px' } },
    el(
      'div',
      { className: `${hasValidUrl ? 'grid-2' : 'stack-sm'} detail-anim-stagger`, style: { '--stagger-i': String(cardStagger++) } },
      ...primaryRowChildren
    ),
    el(
      'div',
      { className: 'stack-sm detail-anim-stagger', style: { '--stagger-i': String(cardStagger++) } },
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-tonal',
          onClick: () => onStartFocus?.(item, course)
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
        gradeCard,
        detailsCard,
        commentsCard,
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
