import { el, icon } from './dom.js?v=86';
import {
  courseColor,
  formatCountdownBadge,
  formatDueDateWithRelative,
  formatMinuteRange,
  fullDayLabel,
  isItemDone
} from './formatters.js?v=33';

/**
 * Queries assignments, classes, announcements, and notes together, grouped by type.
 */
export function searchWorkspaceEverything(query, { items = [], classes = [], announcements = [], notes = [], courses = [] } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const courseMap = new Map();
  for (const c of courses || []) {
    if (c?.courseId != null) courseMap.set(String(c.courseId), c);
    if (c?.docId != null) courseMap.set(String(c.docId), c);
  }

  const matchesAll = (haystack) => {
    if (!terms.length) return true;
    const lower = String(haystack || '').toLowerCase();
    return terms.every((t) => lower.includes(t));
  };

  const assignmentHits = [];
  for (const it of items || []) {
    const course = courseMap.get(String(it.courseId ?? '')) || null;
    const courseName = course?.name || it.courseName || '';
    const courseCode = course?.courseCode || '';
    const hay = `${it.title || ''} ${courseName} ${courseCode} ${it.descriptionPlain || ''}`;
    if (!matchesAll(hay)) continue;
    assignmentHits.push({ type: 'assignment', item: it, course });
    if (assignmentHits.length >= (terms.length ? 12 : 4)) break;
  }

  const classHits = [];
  for (const cls of classes || []) {
    const dayName = fullDayLabel(cls.dayOfWeek);
    const hay = `${cls.className || ''} ${cls.courseName || ''} ${cls.room || ''} ${cls.teacher || ''} ${dayName}`;
    if (!matchesAll(hay)) continue;
    classHits.push({ type: 'class', session: cls });
    if (classHits.length >= (terms.length ? 10 : 3)) break;
  }

  const announcementHits = [];
  for (const ann of announcements || []) {
    const hay = `${ann.title || ''} ${ann.courseName || ''} ${ann.messagePlain || ''} ${ann.authorName || ''}`;
    if (!matchesAll(hay)) continue;
    announcementHits.push({ type: 'announcement', announcement: ann });
    if (announcementHits.length >= (terms.length ? 10 : 3)) break;
  }

  const noteHits = [];
  for (const note of notes || []) {
    const hay = `${note.title || ''} ${note.body || ''}`;
    if (!matchesAll(hay)) continue;
    noteHits.push({ type: 'note', note });
    if (noteHits.length >= (terms.length ? 10 : 3)) break;
  }

  const groups = [];
  if (assignmentHits.length) groups.push({ key: 'assignments', label: 'Assignments', iconName: 'due', results: assignmentHits });
  if (classHits.length) groups.push({ key: 'classes', label: 'Classes', iconName: 'classes', results: classHits });
  if (announcementHits.length) groups.push({ key: 'announcements', label: 'Announcements', iconName: 'campaign', results: announcementHits });
  if (noteHits.length) groups.push({ key: 'notes', label: 'Notes', iconName: 'notes', results: noteHits });

  const totalCount = assignmentHits.length + classHits.length + announcementHits.length + noteHits.length;
  return { query: q, groups, totalCount };
}

/**
 * Renders the unified Search Everything popup/sheet using existing liquid-glass buttons and cards.
 */
export function renderWorkspaceSearchModal({
  initialQuery = '',
  getData,
  onClose,
  onSelectAssignment,
  onSelectClass,
  onSelectAnnouncement,
  onSelectNote
}) {
  let query = String(initialQuery || '');
  let activeFlatIndex = 0;
  let flatEntries = [];

  const searchInput = el('input', {
    id: 'global-search-input',
    className: 'input global-search-input',
    type: 'search',
    placeholder: 'Search assignments, classes, announcements, and notes…',
    'aria-label': 'Search everything in DueToday',
    autocomplete: 'off',
    value: query
  });

  const clearBtn = el(
    'button',
    {
      type: 'button',
      className: 'icon-btn global-search-clear-btn',
      'aria-label': 'Clear search',
      style: { display: query ? 'inline-flex' : 'none' },
      onClick: () => {
        query = '';
        searchInput.value = '';
        clearBtn.style.display = 'none';
        activeFlatIndex = 0;
        renderResults();
        searchInput.focus();
      }
    },
    icon('close', 17)
  );

  const resultsHost = el('div', { className: 'global-search-results stack-md', role: 'listbox', 'aria-label': 'Search results' });

  function activateResult(entry) {
    if (!entry) return;
    onClose?.();
    if (entry.type === 'assignment') {
      onSelectAssignment?.(entry.item, entry.course);
    } else if (entry.type === 'class') {
      onSelectClass?.(entry.session);
    } else if (entry.type === 'announcement') {
      onSelectAnnouncement?.(entry.announcement);
    } else if (entry.type === 'note') {
      onSelectNote?.(entry.note);
    }
  }

  function syncActiveHighlight() {
    const btns = resultsHost.querySelectorAll('.global-search-result-btn');
    btns.forEach((btn, idx) => {
      const selected = idx === activeFlatIndex;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
      if (selected && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function renderResults() {
    const snapshot = typeof getData === 'function' ? getData() : {};
    const { groups, totalCount } = searchWorkspaceEverything(query, snapshot);
    flatEntries = [];
    const nowMs = Date.now();

    if (!totalCount) {
      resultsHost.replaceChildren(
        el(
          'div',
          { className: 'empty-state global-search-empty search-results-fade' },
          el('span', { className: 'empty-state-icon', 'aria-hidden': 'true' }, icon('search', 22)),
          el('strong', { className: 'heading-sm' }, query.trim() ? `No matches for "${query.trim()}"` : 'Nothing to search yet'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '13.5px' } },
            query.trim()
              ? 'Try another keyword, class name, or clear your search.'
              : 'Connect Canvas, add a class, or write a note and you can search them all from here.'
          ),
          query.trim()
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-tonal btn-sm',
                  onClick: () => {
                    query = '';
                    searchInput.value = '';
                    clearBtn.style.display = 'none';
                    renderResults();
                    searchInput.focus();
                  }
                },
                'Clear search'
              )
            : null
        )
      );
      return;
    }

    const fragmentNodes = [];
    if (!query.trim()) {
      fragmentNodes.push(
        el(
          'span',
          { className: 'muted', style: { fontSize: '12px', padding: '0 2px' } },
          'Quick jump across your workspace · Use ↑ ↓ and Enter, or Esc to close'
        )
      );
    }

    for (const group of groups) {
      const itemNodes = [];
      for (const entry of group.results) {
        const flatIdx = flatEntries.length;
        flatEntries.push(entry);

        let title = '';
        let subtitle = '';
        let badge = '';
        let dotColor = '';

        if (entry.type === 'assignment') {
          const it = entry.item;
          const done = isItemDone(it);
          title = it.title || 'Untitled assignment';
          const courseLabel = entry.course?.courseCode || entry.course?.name || it.courseName || 'Canvas';
          const dueLine = it.dueAtMillis
            ? formatDueDateWithRelative(it.dueAtMillis, Boolean(it.allDay ?? it.isAllDay), done, nowMs)
            : 'No due date';
          subtitle = `${courseLabel} · ${dueLine}`;
          badge = done ? 'Done' : formatCountdownBadge(it.dueAtMillis, Boolean(it.allDay ?? it.isAllDay), done, nowMs);
          dotColor = courseColor(entry.course?.colorIndex ?? it.courseColorIndex ?? 0);
        } else if (entry.type === 'class') {
          const s = entry.session;
          title = s.className || 'Class session';
          const day = fullDayLabel(s.dayOfWeek);
          const time = formatMinuteRange(s.startMinuteOfDay, s.endMinuteOfDay);
          subtitle = [day, time, s.room].filter(Boolean).join(' · ');
          badge = s.room || day.slice(0, 3);
          dotColor = courseColor(s.colorIndex ?? 0);
        } else if (entry.type === 'announcement') {
          const ann = entry.announcement;
          title = ann.title || 'Course announcement';
          subtitle = `${ann.courseName || 'Canvas'}${ann.messagePlain ? ` · ${String(ann.messagePlain).replace(/\s+/g, ' ').trim().slice(0, 80)}` : ''}`;
          badge = ann.read ? 'Read' : 'New';
          dotColor = courseColor(ann.courseColorIndex ?? 0);
        } else if (entry.type === 'note') {
          const note = entry.note;
          title = note.title || 'Untitled note';
          subtitle = note.body ? String(note.body).replace(/\s+/g, ' ').trim().slice(0, 90) : 'Personal note';
          badge = note.completed ? 'Done' : note.pinned ? 'Pinned' : 'Note';
          dotColor = courseColor(note.colorIndex ?? 0);
        }

        const btn = el(
          'button',
          {
            type: 'button',
            role: 'option',
            'aria-selected': String(flatIdx === activeFlatIndex),
            className: `btn btn-outline global-search-result-btn${flatIdx === activeFlatIndex ? ' is-active' : ''}`,
            onMouseEnter: () => {
              activeFlatIndex = flatIdx;
              syncActiveHighlight();
            },
            onClick: () => activateResult(entry)
          },
          el('span', { className: 'course-dot', style: { backgroundColor: dotColor, flexShrink: '0' } }),
          el(
            'span',
            { className: 'global-search-result-copy' },
            el('strong', { className: 'global-search-result-title' }, title),
            subtitle ? el('span', { className: 'muted global-search-result-sub' }, subtitle) : null
          ),
          badge ? el('span', { className: 'badge badge-neutral global-search-result-badge' }, badge) : null
        );
        itemNodes.push(btn);
      }

      fragmentNodes.push(
        el(
          'section',
          { className: 'global-search-group search-results-fade stack-sm' },
          el(
            'div',
            { className: 'row-between global-search-group-head' },
            el(
              'span',
              { className: 'row-gap', style: { gap: '6px' } },
              icon(group.iconName, 14),
              el('span', { className: 'eyebrow' }, group.label)
            ),
            el('span', { className: 'muted mono', style: { fontSize: '11.5px' } }, String(group.results.length))
          ),
          el('div', { className: 'stack-sm', style: { gap: '6px' } }, ...itemNodes)
        )
      );
    }

    if (activeFlatIndex >= flatEntries.length) activeFlatIndex = 0;
    resultsHost.replaceChildren(...fragmentNodes);
    syncActiveHighlight();
  }

  searchInput.addEventListener('input', (e) => {
    query = e.target.value;
    clearBtn.style.display = query ? 'inline-flex' : 'none';
    activeFlatIndex = 0;
    renderResults();
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      if (!flatEntries.length) return;
      e.preventDefault();
      activeFlatIndex = (activeFlatIndex + 1) % flatEntries.length;
      syncActiveHighlight();
    } else if (e.key === 'ArrowUp') {
      if (!flatEntries.length) return;
      e.preventDefault();
      activeFlatIndex = (activeFlatIndex - 1 + flatEntries.length) % flatEntries.length;
      syncActiveHighlight();
    } else if (e.key === 'Enter') {
      if (flatEntries[activeFlatIndex]) {
        e.preventDefault();
        activateResult(flatEntries[activeFlatIndex]);
      }
    }
  });

  renderResults();

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop global-search-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Search everything in DueToday',
      onClick: (e) => {
        if (e.target === backdrop) onClose?.();
      }
    },
    el(
      'div',
      { className: 'modal-sheet global-search-sheet' },
      el(
        'div',
        { className: 'global-search-bar' },
        el('span', { className: 'global-search-icon', 'aria-hidden': 'true' }, icon('search', 18)),
        searchInput,
        clearBtn,
        el(
          'button',
          { type: 'button', className: 'icon-btn', 'aria-label': 'Close search', onClick: onClose },
          icon('close', 19)
        )
      ),
      resultsHost
    )
  );

  requestAnimationFrame(() => searchInput.focus());
  return backdrop;
}
