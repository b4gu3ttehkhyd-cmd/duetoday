import { el, icon } from './dom.js?v=87';
import {
  findCourseForClassSession,
  formatAnnouncementsHeaderMeta
} from './formatters.js?v=34';
import {
  enhanceLiquidGlassSliders,
  getLiquidGlassBottomNav,
  notifyLiquidGlassLayout,
  wakeLiquidGlassStage
} from './liquid-glass-nav.js?v=121';
import {
  markScrollReveal,
  markStaggerItem,
  observeScrollReveals,
  resetAllScrollRevealScopes
} from './scroll-reveal.js?v=2';
import { attachRubberBandOverscroll } from './rubber-band.js?v=2';
import { playPageSwarmTransition } from './swarm-intro.js?v=9';

/**
 * Interactive Sample Workspace Demo — 100% local, clearly labelled example data.
 * Mirrors the real signed-in DueToday workspace shell, Today layout, Liquid Glass
 * navigation, scroll animations, and responsive behavior across desktop/tablet/phone.
 * Makes zero network requests, touches zero Firestore data, and uses zero Canvas tokens.
 */

const DEMO_TABS = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'classes', label: 'Classes', icon: 'classes' },
  { id: 'due', label: 'Due', icon: 'due' },
  { id: 'focus', label: 'Focus', icon: 'timer' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
  { id: 'account', label: 'Account', icon: 'account' }
];

const DEMO_DAY_NAMES = [
  { day: 1, short: 'Mon', full: 'Monday' },
  { day: 2, short: 'Tue', full: 'Tuesday' },
  { day: 3, short: 'Wed', full: 'Wednesday' },
  { day: 4, short: 'Thu', full: 'Thursday' },
  { day: 5, short: 'Fri', full: 'Friday' }
];

const DEMO_COURSES = [
  { id: 'c1', name: 'AP Chemistry', code: 'SCI-10C', color: '#2E8B73', score: 94.2, grade: 'A' },
  { id: 'c2', name: 'Algebra II', code: 'MATH-10A', color: '#D96B43', score: 91.5, grade: 'A-' },
  { id: 'c3', name: 'English Literature', code: 'ENG-10', color: '#4A7BD0', score: 95.8, grade: 'A' },
  { id: 'c4', name: 'World History', code: 'HIST-10', color: '#8A63D2', score: 89.4, grade: 'B+' },
  { id: 'c5', name: 'Biology', code: 'BIO-10', color: '#3B9E8A', score: 93.0, grade: 'A' }
];

const DEMO_CLASSES_BY_DAY = {
  1: [
    { id: 's1', name: 'English Literature', code: 'ENG-10', room: 'Room B201', teacher: 'Ms. Chan', time: '08:25 AM – 09:15 AM', color: '#4A7BD0', status: 'done', statusLabel: 'Done' },
    { id: 's2', name: 'AP Chemistry · Period 3', code: 'SCI-10C', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '10:15 AM – 11:05 AM', color: '#2E8B73', status: 'soon', statusLabel: 'Starting in 20m' },
    { id: 's3', name: 'Algebra II', code: 'MATH-10A', room: 'Room M104', teacher: 'Mr. Wong', time: '11:15 AM – 12:05 PM', color: '#D96B43', status: 'upcoming', statusLabel: 'Later today' },
    { id: 's4', name: 'World History', code: 'HIST-10', room: 'Room H302', teacher: 'Ms. Lam', time: '01:30 PM – 02:20 PM', color: '#8A63D2', status: 'upcoming', statusLabel: 'Later today' }
  ],
  2: [
    { id: 's5', name: 'Biology · Lab Period', code: 'BIO-10', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '08:25 AM – 09:55 AM', color: '#3B9E8A', status: 'upcoming', statusLabel: 'Tuesday' },
    { id: 's6', name: 'Algebra II', code: 'MATH-10A', room: 'Room M104', teacher: 'Mr. Wong', time: '10:15 AM – 11:05 AM', color: '#D96B43', status: 'upcoming', statusLabel: 'Tuesday' },
    { id: 's7', name: 'English Literature', code: 'ENG-10', room: 'Room B201', teacher: 'Ms. Chan', time: '01:30 PM – 02:20 PM', color: '#4A7BD0', status: 'upcoming', statusLabel: 'Tuesday' }
  ],
  3: [
    { id: 's8', name: 'AP Chemistry', code: 'SCI-10C', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '09:20 AM – 10:10 AM', color: '#2E8B73', status: 'upcoming', statusLabel: 'Wednesday' },
    { id: 's9', name: 'World History', code: 'HIST-10', room: 'Room H302', teacher: 'Ms. Lam', time: '11:15 AM – 12:05 PM', color: '#8A63D2', status: 'upcoming', statusLabel: 'Wednesday' },
    { id: 's10', name: 'Biology', code: 'BIO-10', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '02:25 PM – 03:15 PM', color: '#3B9E8A', status: 'upcoming', statusLabel: 'Wednesday' }
  ],
  4: [
    { id: 's11', name: 'Algebra II', code: 'MATH-10A', room: 'Room M104', teacher: 'Mr. Wong', time: '08:25 AM – 09:15 AM', color: '#D96B43', status: 'upcoming', statusLabel: 'Thursday' },
    { id: 's12', name: 'English Literature', code: 'ENG-10', room: 'Room B201', teacher: 'Ms. Chan', time: '10:15 AM – 11:05 AM', color: '#4A7BD0', status: 'upcoming', statusLabel: 'Thursday' },
    { id: 's13', name: 'AP Chemistry · Lab', code: 'SCI-10C', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '01:30 PM – 03:00 PM', color: '#2E8B73', status: 'upcoming', statusLabel: 'Thursday' }
  ],
  5: [
    { id: 's14', name: 'World History', code: 'HIST-10', room: 'Room H302', teacher: 'Ms. Lam', time: '08:25 AM – 09:15 AM', color: '#8A63D2', status: 'upcoming', statusLabel: 'Friday' },
    { id: 's15', name: 'Biology', code: 'BIO-10', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '10:15 AM – 11:05 AM', color: '#3B9E8A', status: 'upcoming', statusLabel: 'Friday' },
    { id: 's16', name: 'Algebra II · Problem Lab', code: 'MATH-10A', room: 'Room M104', teacher: 'Mr. Wong', time: '11:15 AM – 12:05 PM', color: '#D96B43', status: 'upcoming', statusLabel: 'Friday' }
  ]
};

const DEMO_FOCUS_PRESETS = [
  { id: 'focus', label: 'Focus', minutes: 25 },
  { id: 'short', label: 'Short Break', minutes: 5 },
  { id: 'long', label: 'Long Break', minutes: 15 }
];

const DEMO_ANNOUNCEMENTS_COLLAPSED_KEY = 'duetoday_demo_announcements_collapsed_v1';

function loadDemoAnnouncementsCollapsed() {
  try {
    return localStorage.getItem(DEMO_ANNOUNCEMENTS_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveDemoAnnouncementsCollapsed(collapsed) {
  const next = Boolean(collapsed);
  try {
    localStorage.setItem(DEMO_ANNOUNCEMENTS_COLLAPSED_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  return next;
}

function createInitialDemoState() {
  return {
    tab: 'today',
    day: 1,
    dueStatus: 'todo',
    dueCourseId: 'all',
    dueSearch: '',
    noteFilter: 'todo',
    selectedItemId: null,
    selectedAnnouncementId: null,
    editingClassSession: null,
    announcementsCollapsed: loadDemoAnnouncementsCollapsed(),
    syncSimStep: 0,
    syncBannerMsg: '',
    scanSimDone: false,
    focus: {
      mode: 'focus',
      totalSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      isRunning: false,
      linkedItemId: 'a2',
      completedSessions: 2
    },
    items: [
      {
        id: 'a1',
        courseId: 'c1',
        title: 'Lab Safety Pre-Check Worksheet',
        course: 'AP Chemistry',
        courseCode: 'SCI-10C',
        color: '#2E8B73',
        bucket: 'overdue',
        badgeText: 'Missing',
        dueLabel: 'Overdue · Yesterday 5:00 PM',
        points: '10 pts',
        itemType: 'Assignment',
        isExam: false,
        done: false,
        missing: true,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Complete the 5 safety checklist questions before entering Science Lab 2 for the titration experiment.'
      },
      {
        id: 'a2',
        courseId: 'c2',
        title: 'Chapter 6 Worksheet: Quadratics',
        course: 'Algebra II',
        courseCode: 'MATH-10A',
        color: '#D96B43',
        bucket: 'today',
        badgeText: 'Due 11:59 PM',
        dueLabel: 'Due Today · 11:59 PM',
        points: '25 pts',
        itemType: 'Assignment',
        isExam: false,
        done: false,
        missing: false,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Solve problems 1–14 showing vertex form, factoring, and discriminant steps clearly.'
      },
      {
        id: 'a7',
        courseId: 'c4',
        title: 'Primary Source Annotation Check',
        course: 'World History',
        courseCode: 'HIST-10',
        color: '#8A63D2',
        bucket: 'today',
        badgeText: 'Due 6:00 PM',
        dueLabel: 'Due Today · 6:00 PM',
        points: '15 pts',
        itemType: 'Discussion',
        isExam: false,
        done: false,
        missing: false,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Post two short analytical notes comparing factory reports from 1832 and 1844.'
      },
      {
        id: 'a3',
        courseId: 'c3',
        title: 'Macbeth Act III Reading Response',
        course: 'English Literature',
        courseCode: 'ENG-10',
        color: '#4A7BD0',
        bucket: 'today',
        badgeText: 'Submitted',
        dueLabel: 'Due Today · 9:00 PM',
        points: '20 pts',
        itemType: 'Assignment',
        isExam: false,
        done: true,
        missing: false,
        graded: true,
        score: '19 / 20',
        commentCount: 1,
        feedback: 'Strong textual evidence on Banquo’s soliloquy — great pacing in your conclusion.'
      },
      {
        id: 'a4',
        courseId: 'c5',
        title: 'Unit 4 Quiz: Cell Respiration',
        course: 'Biology',
        courseCode: 'BIO-10',
        color: '#3B9E8A',
        bucket: 'upnext',
        badgeText: 'In 2d',
        dueLabel: 'In 2 days · Thu 10:15 AM',
        daysAway: 2,
        points: '30 pts',
        itemType: 'Quiz',
        isExam: true,
        done: false,
        missing: false,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Covers glycolysis, Krebs cycle, and electron transport chain diagrams.'
      },
      {
        id: 'a5',
        courseId: 'c4',
        title: 'Industrial Revolution Source Essay',
        course: 'World History',
        courseCode: 'HIST-10',
        color: '#8A63D2',
        bucket: 'upnext',
        badgeText: 'In 3d',
        dueLabel: 'In 3 days · Fri 11:59 PM',
        daysAway: 3,
        points: '40 pts',
        itemType: 'Assignment',
        isExam: false,
        done: false,
        missing: false,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Compare two primary sources from 1830s Britain in 600–800 words with Chicago citations.'
      },
      {
        id: 'a6',
        courseId: 'c1',
        title: 'Stoichiometry Unit Test',
        course: 'AP Chemistry',
        courseCode: 'SCI-10C',
        color: '#2E8B73',
        bucket: 'upcoming',
        badgeText: 'In 6d',
        dueLabel: 'In 6 days · Next Wed 10:15 AM',
        daysAway: 6,
        points: '50 pts',
        itemType: 'Quiz',
        isExam: true,
        done: false,
        missing: false,
        graded: false,
        score: null,
        commentCount: 0,
        feedback: null,
        desc: 'Limiting reactants, percent yield, empirical formulas, and molarity calculations.'
      }
    ],
    announcements: [
      {
        id: 'ann1',
        courseName: 'AP Chemistry',
        color: '#2E8B73',
        postedLabel: '2h ago',
        title: 'Bring lab goggles for Thursday titration',
        snippet: 'Please double-check that your Lab Safety Pre-Check is submitted before Period 3 so lab groups can start on time.',
        authorName: 'Mr. Leung',
        read: false,
        dismissed: false
      },
      {
        id: 'ann2',
        courseName: 'Biology',
        color: '#3B9E8A',
        postedLabel: 'Yesterday',
        title: 'Unit 4 Quiz review guide posted',
        snippet: 'Focus on the ATP yield summary table and label the mitochondrial inner membrane folds. Practice problems are optional.',
        authorName: 'Dr. Ho',
        read: false,
        dismissed: false
      },
      {
        id: 'ann3',
        courseName: 'English Literature',
        color: '#4A7BD0',
        postedLabel: '2d ago',
        title: 'Act III essay feedback is now visible',
        snippet: 'Rubric scores and inline comments are up in Canvas. Bring one revision goal to Thursday seminar.',
        authorName: 'Ms. Chan',
        read: true,
        dismissed: false
      }
    ],
    notes: [
      {
        id: 'n1',
        title: 'Biology Quiz Revision Checklist',
        body: 'Review ATP yield table & draw mitochondria diagram once from memory before Thursday.',
        color: '#3B9E8A',
        pinned: true,
        done: false,
        reminderLabel: 'Today · 7:30 PM'
      },
      {
        id: 'n2',
        title: 'Bring lab coat & goggles for Period 3',
        body: 'Science Lab 2 titration experiment — locker #214.',
        color: '#2E8B73',
        pinned: true,
        done: false,
        reminderLabel: 'Daily · 7:45 AM',
        recurring: true
      },
      {
        id: 'n3',
        title: 'Ask Mr. Wong about Question 12',
        body: 'Double-check completing-the-square step before homeroom.',
        color: '#D96B43',
        pinned: false,
        done: true,
        reminderLabel: null
      }
    ]
  };
}

function formatDemoHeaderDate() {
  try {
    return new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
  } catch {
    return 'Monday · Example School Day';
  }
}

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function renderInteractiveDemoShell({ theme, onToggleTheme, onExitDemo, onCreateAccount }) {
  let demo = createInitialDemoState();
  let currentTheme = theme;
  let focusInterval = null;
  let navAnim = '';
  let draftNoteTitle = '';
  let draftNoteBody = '';
  let activeDemoRubberBandDetach = null;

  const root = el('div', { className: 'demo-root-host' });

  function detachDemoRubberBand() {
    if (activeDemoRubberBandDetach) {
      activeDemoRubberBandDetach();
      activeDemoRubberBandDetach = null;
    }
  }

  function clearFocusTimer() {
    if (focusInterval) {
      window.clearInterval(focusInterval);
      focusInterval = null;
    }
  }

  function onDemoKeyDown(e) {
    if (!document.body.contains(root)) {
      window.removeEventListener('keydown', onDemoKeyDown);
      clearFocusTimer();
      detachDemoRubberBand();
      return;
    }
    if (e.key === 'Escape' && (demo.selectedItemId || demo.selectedAnnouncementId)) {
      e.preventDefault();
      demo.selectedItemId = null;
      demo.selectedAnnouncementId = null;
      render();
    }
  }
  window.addEventListener('keydown', onDemoKeyDown);

  function exitDemoSafely(callback, triggerEvent) {
    window.removeEventListener('keydown', onDemoKeyDown);
    clearFocusTimer();
    detachDemoRubberBand();
    resetAllScrollRevealScopes();
    if (typeof callback === 'function') callback(triggerEvent);
  }

  function selectTab(nextTabId) {
    if (!DEMO_TABS.some((t) => t.id === nextTabId)) return;
    if (demo.tab === nextTabId) return;
    const prevIdx = DEMO_TABS.findIndex((t) => t.id === demo.tab);
    const nextIdx = DEMO_TABS.findIndex((t) => t.id === nextTabId);
    navAnim = nextIdx > prevIdx ? 'tab-next' : 'tab-prev';
    demo.tab = nextTabId;
    render({ resetScroll: true });
    navAnim = '';
  }

  function startFocusTick() {
    clearFocusTimer();
    focusInterval = window.setInterval(() => {
      if (!document.body.contains(root)) {
        clearFocusTimer();
        return;
      }
      if (!demo.focus.isRunning) {
        clearFocusTimer();
        return;
      }
      if (demo.focus.remainingSeconds > 1) {
        demo.focus.remainingSeconds -= 1;
        const clockEl = root.querySelector('[data-demo-focus-clock]');
        if (clockEl) {
          clockEl.textContent = formatClock(demo.focus.remainingSeconds);
        }
        const barEl = root.querySelector('[data-demo-focus-progress]');
        if (barEl && demo.focus.totalSeconds > 0) {
          const elapsedPct = Math.min(
            100,
            Math.round(((demo.focus.totalSeconds - demo.focus.remainingSeconds) / demo.focus.totalSeconds) * 100)
          );
          barEl.style.width = `${elapsedPct}%`;
        }
      } else {
        demo.focus.remainingSeconds = 0;
        demo.focus.isRunning = false;
        if (demo.focus.mode === 'focus') demo.focus.completedSessions += 1;
        clearFocusTimer();
        render();
      }
    }, 1000);
  }

  function sectionHeader(title, actionLabel, onAction) {
    return el(
      'div',
      { className: 'section-header' },
      el('h2', { className: 'heading-md' }, title),
      actionLabel && onAction
        ? el('button', { type: 'button', className: 'btn btn-ghost btn-sm', onClick: onAction }, actionLabel)
        : null
    );
  }

  function pulseMetric(value, label, { isAlert = false } = {}) {
    return el(
      'div',
      { className: `pulse-metric${isAlert ? ' is-alert' : ''}` },
      el('span', { className: 'pulse-metric-value' }, String(value)),
      el('span', { className: 'pulse-metric-label' }, label)
    );
  }

  function renderDemoItemCard(item) {
    const done = Boolean(item.done);
    const badgeClass = item.missing && !done
      ? 'badge-error'
      : done
        ? 'badge-tertiary'
        : item.bucket === 'overdue'
          ? 'badge-error'
          : 'badge-primary';
    const badgeLabel = done ? 'Completed' : item.badgeText;

    const cardClasses = ['item-card'];
    if (done) cardClasses.push('done');
    else if (item.missing) cardClasses.push('is-missing');

    return el(
      'div',
      {
        className: cardClasses.join(' '),
        onClick: () => {
          demo.selectedItemId = item.id;
          render();
        }
      },
      el('div', { className: 'accent-bar', style: { backgroundColor: item.color } }),
      el(
        'button',
        {
          type: 'button',
          className: `check-btn${done ? ' checked' : ''}`,
          'aria-label': done ? `Mark ${item.title} as due` : `Mark ${item.title} as done`,
          onClick: (e) => {
            e.stopPropagation();
            item.done = !item.done;
            render();
          }
        },
        done ? icon('check', 16) : null
      ),
      el(
        'div',
        { className: 'item-body' },
        el(
          'div',
          { className: 'row-between', style: { alignItems: 'center', gap: '8px' } },
          el(
            'div',
            { className: 'row-gap', style: { gap: '6px', minWidth: '0', flex: '1' } },
            el('span', { className: 'course-dot', style: { backgroundColor: item.color } }),
            el('span', { className: 'muted item-course-label' }, `${item.courseCode} · ${item.course}`)
          ),
          el('span', { className: `badge ${badgeClass}` }, badgeLabel)
        ),
        el('h3', { className: 'item-title' }, item.title),
        el(
          'div',
          { className: 'item-meta' },
          el('span', { className: 'item-meta-text' }, `${item.itemType} • ${item.points} • ${item.dueLabel}`),
          item.missing && !done
            ? el('span', { className: 'item-meta-status is-error' }, icon('error', 13), el('span', {}, 'Missing'))
            : null,
          item.graded
            ? el('span', { className: 'item-meta-status is-graded' }, icon('check', 13), el('span', {}, 'Graded'))
            : null,
          item.score
            ? el('span', { className: 'item-grade-pill is-graded' }, item.score)
            : null,
          item.commentCount > 0
            ? el('span', { className: 'item-comments-pill', title: '1 teacher comment' }, icon('chat', 13), el('span', {}, String(item.commentCount)))
            : null
        )
      )
    );
  }

  function openDemoAssignmentsForClass(session) {
    if (!session) return;
    const matched = findCourseForClassSession(
      { className: session.name, courseCode: session.code },
      DEMO_COURSES.map((c) => ({ courseId: c.id, name: c.name, courseCode: c.code }))
    );
    demo.dueStatus = 'todo';
    if (matched) {
      demo.dueCourseId = matched.courseId;
      demo.dueSearch = '';
    } else {
      demo.dueCourseId = 'all';
      demo.dueSearch = String(session.code || session.name || '').trim();
    }
    selectTab('due');
  }

  function renderDemoClassCard(session, showStatus) {
    const badgeClass = session.status === 'soon'
      ? 'badge-primary'
      : session.status === 'now'
        ? 'badge-secondary'
        : 'badge-neutral';
    const classLabel = String(session.name || 'Class').trim() || 'Class';
    return el(
      'div',
      { className: 'item-card class-card-row' },
      el('div', { className: 'accent-bar', style: { backgroundColor: session.color } }),
      el(
        'button',
        {
          type: 'button',
          className: 'class-card-main-btn',
          'aria-label': `View assignments for ${classLabel}`,
          onClick: () => openDemoAssignmentsForClass(session)
        },
        el(
          'div',
          { className: 'item-body' },
          el(
            'div',
            { className: 'row-between class-card-head', style: { alignItems: 'flex-start', gap: '8px' } },
            el('h3', { className: 'item-title' }, classLabel),
            showStatus
              ? el(
                  'div',
                  { className: 'row-gap class-card-badges', style: { gap: '6px', flexShrink: '0' } },
                  el('span', { className: `badge ${badgeClass}` }, session.statusLabel)
                )
              : null
          ),
          session.code ? el('span', { className: 'muted mono class-card-code', style: { fontSize: '12px' } }, session.code) : null,
          el('div', { className: 'item-meta' }, `${session.time} • ${session.room} • ${session.teacher}`)
        )
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm class-card-edit-btn',
          'aria-label': `Edit ${classLabel}`,
          onClick: () => {
            demo.editingClassSession = session;
            render();
          }
        },
        icon('edit', 16),
        el('span', { className: 'class-card-edit-label' }, 'Edit')
      )
    );
  }

  function renderDemoAnnouncementCard(ann) {
    return el(
      'div',
      { className: `announcement-card announcement-card-shell${ann.read ? '' : ' unread'}` },
      el('div', { className: 'accent-bar', style: { backgroundColor: ann.color } }),
      el(
        'div',
        { className: 'item-body' },
        el(
          'button',
          {
            type: 'button',
            className: 'announcement-card-open',
            onClick: () => {
              ann.read = true;
              demo.selectedAnnouncementId = ann.id;
              render();
            }
          },
          el(
            'div',
            { className: 'row-between', style: { gap: '8px', width: '100%' } },
            el(
              'div',
              { className: 'row-gap', style: { gap: '6px', minWidth: '0' } },
              !ann.read ? el('span', { className: 'announcement-unread-dot', 'aria-label': 'Unread' }) : null,
              el(
                'span',
                {
                  className: 'muted',
                  style: {
                    fontSize: '12px',
                    fontWeight: '600',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }
                },
                ann.courseName
              )
            ),
            el('span', { className: 'muted', style: { fontSize: '11.5px', flexShrink: '0' } }, ann.postedLabel)
          ),
          el('strong', { className: 'item-title' }, ann.title),
          el('div', { className: 'announcement-snippet' }, ann.snippet),
          el('div', { className: 'item-meta' }, `Posted by ${ann.authorName}`)
        ),
        el(
          'div',
          { className: 'announcement-inline-actions' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-xs',
              onClick: () => {
                ann.read = !ann.read;
                render();
              }
            },
            icon('check', 13),
            ann.read ? 'Mark unread' : 'Mark read'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-xs',
              onClick: () => {
                ann.dismissed = true;
                render();
              }
            },
            icon('close', 13),
            'Dismiss'
          )
        )
      )
    );
  }

  function renderDemoNoteCard(note) {
    const done = Boolean(note.done);
    return el(
      'div',
      { className: `item-card${done ? ' done' : ''}` },
      el('div', { className: 'accent-bar', style: { backgroundColor: note.color || '#2E8B73' } }),
      el(
        'button',
        {
          type: 'button',
          className: `check-btn${done ? ' checked' : ''}`,
          'aria-label': done ? `Mark ${note.title} as active` : `Mark ${note.title} as done`,
          onClick: () => {
            note.done = !note.done;
            render();
          }
        },
        done ? icon('check', 16) : null
      ),
      el(
        'div',
        { className: 'item-body' },
        el(
          'div',
          { className: 'row-between', style: { alignItems: 'flex-start' } },
          el('h3', { className: 'item-title' }, note.title),
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn',
              style: { width: '34px', height: '34px', color: note.pinned ? 'var(--secondary)' : 'var(--muted)' },
              'aria-label': note.pinned ? 'Unpin note' : 'Pin note',
              onClick: () => {
                note.pinned = !note.pinned;
                render();
              }
            },
            icon('pin', 17)
          )
        ),
        note.body ? el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px', whiteSpace: 'pre-wrap' } }, note.body) : null,
        note.reminderLabel
          ? el(
              'span',
              {
                className: `badge ${done ? 'badge-neutral' : 'badge-secondary'}`,
                style: { alignSelf: 'flex-start', marginTop: '4px', gap: '5px', whiteSpace: 'normal' }
              },
              icon(note.recurring ? 'repeat' : 'bell', 12),
              note.recurring ? note.reminderLabel : `Reminder • ${note.reminderLabel}`
            )
          : null
      )
    );
  }

  function renderTodayTab(container) {
    const todayClasses = DEMO_CLASSES_BY_DAY[1] || [];
    const overdueItems = demo.items.filter((i) => i.bucket === 'overdue' && !i.done);
    const dueTodayOpen = demo.items.filter((i) => i.bucket === 'today' && !i.done);
    const upNextItems = demo.items.filter((i) => i.bucket === 'upnext' && !i.done);
    const completedToday = demo.items.filter((i) => i.done);
    const todayTotal = dueTodayOpen.length + demo.items.filter((i) => i.bucket === 'today' && i.done).length;
    const todayDoneCount = demo.items.filter((i) => i.bucket === 'today' && i.done).length;
    const progressPct = todayTotal > 0 ? Math.round((todayDoneCount / todayTotal) * 100) : 100;
    const thisWeekOpen = demo.items.filter((i) => !i.done).length;
    const thisWeekDone = completedToday.length;
    const upcomingExams = demo.items.filter((i) => i.isExam && !i.done);

    // 1. Greeting Header
    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between', style: { alignItems: 'center', flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px', minWidth: '0' } },
            el('span', { className: 'eyebrow' }, formatDemoHeaderDate()),
            el('h1', { className: 'heading-lg' }, 'Hi, Alex'),
            el(
              'span',
              { className: 'sync-status-pill' },
              el('span', { className: 'sync-status-dot', 'aria-hidden': 'true' }),
              demo.syncBannerMsg || 'Example Canvas workspace · Read-only preview'
            )
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => {
                demo.syncBannerMsg = 'Simulated read-only Canvas check · 5 courses up to date (example data)';
                render();
              }
            },
            icon('refresh', 16),
            'Sync Preview'
          )
        ),
        'demo:today:header'
      )
    );

    // 2. Pulse Summary Card
    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'pulse-card', 'aria-label': 'Today summary' },
          el(
            'div',
            { className: 'pulse-metrics' },
            pulseMetric(todayClasses.length, 'Classes'),
            pulseMetric(dueTodayOpen.length, 'Due Today'),
            pulseMetric(overdueItems.length, 'Overdue', { isAlert: overdueItems.length > 0 }),
            pulseMetric(thisWeekOpen, 'This Week')
          ),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '6px' } },
            el(
              'div',
              { className: 'row-between', style: { fontSize: '12.5px', color: 'rgba(255,255,255,0.85)' } },
              el('span', {}, todayTotal > 0 ? `${todayDoneCount} of ${todayTotal} done today` : 'All clear for today'),
              el('span', { className: 'mono' }, `${progressPct}%`)
            ),
            el(
              'div',
              { className: 'progress-track' },
              el('div', { className: 'progress-fill', style: { width: `${progressPct}%` } })
            )
          )
        ),
        'demo:today:pulse'
      )
    );

    // 3. Weekly Summary & Upcoming Exam Countdowns
    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'today-weekly-strip card-subtle stack-sm', 'aria-label': 'Weekly summary and exam countdowns' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el(
              'span',
              { className: 'row-gap', style: { gap: '6px', fontSize: '13px', fontWeight: '600' } },
              icon('today', 15),
              `This Week: ${thisWeekDone} done · ${thisWeekOpen} remaining`
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                onClick: () => selectTab('due')
              },
              'Weekly View'
            )
          ),
          upcomingExams.length
            ? el(
                'div',
                { className: 'exam-countdown-grid' },
                ...upcomingExams.map((ex) =>
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'exam-countdown-chip',
                      onClick: () => {
                        demo.selectedItemId = ex.id;
                        render();
                      }
                    },
                    el('span', { className: 'badge badge-secondary mono' }, icon('timer', 11), `${ex.daysAway}d left`),
                    el(
                      'span',
                      { className: 'exam-countdown-copy' },
                      el('strong', {}, ex.title),
                      el('span', { className: 'muted' }, ex.course)
                    )
                  )
                )
              )
            : null
        ),
        'demo:today:weekly'
      )
    );

    // 4. Balanced Responsive Today Grid (Exact same layout & order as real signed-in Today tab)
    const todayGrid = el('div', { className: 'today-layout-grid' });
    const tasksBand = el('section', { className: 'today-band today-band-tasks stack-md', 'aria-label': 'Tasks and deadlines' });
    const classesBand = el('section', { className: 'today-band today-band-classes stack-md', 'aria-label': "Today's classes" });

    // 4a. Needs Attention
    if (overdueItems.length) {
      tasksBand.appendChild(
        markScrollReveal(
          sectionHeader(`Needs Attention (${overdueItems.length})`, 'See All', () => {
            demo.dueStatus = 'todo';
            demo.dueCourseId = 'all';
            selectTab('due');
          }),
          'demo:today:overdue-header'
        )
      );
      tasksBand.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...overdueItems.map((it) => markStaggerItem(renderDemoItemCard(it), `demo:today:overdue:${it.id}`, { group: 'demo-today-overdue' }))
        )
      );
    }

    // 4b. Due Today
    tasksBand.appendChild(
      markScrollReveal(
        sectionHeader('Due Today', 'All Deadlines', () => selectTab('due')),
        'demo:today:due-header'
      )
    );
    if (dueTodayOpen.length) {
      tasksBand.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...dueTodayOpen.map((it) => markStaggerItem(renderDemoItemCard(it), `demo:today:due:${it.id}`, { group: 'demo-today-due' }))
        )
      );
    } else {
      tasksBand.appendChild(
        markScrollReveal(
          el(
            'div',
            { className: 'empty-state' },
            el('strong', { className: 'heading-sm' }, 'Nothing else due today'),
            el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'All example tasks for today are checked off — nice work!')
          ),
          'demo:today:due-empty'
        )
      );
    }

    // 4c. Up Next (3 Days)
    if (upNextItems.length) {
      tasksBand.appendChild(markScrollReveal(sectionHeader('Up Next (3 Days)'), 'demo:today:upnext-header'));
      tasksBand.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...upNextItems.map((it) => markStaggerItem(renderDemoItemCard(it), `demo:today:upnext:${it.id}`, { group: 'demo-today-upnext' }))
        )
      );
    }

    // 4d. Completed Today
    if (completedToday.length) {
      tasksBand.appendChild(markScrollReveal(sectionHeader(`Completed Today (${completedToday.length})`), 'demo:today:done-header'));
      tasksBand.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...completedToday.map((it) => markStaggerItem(renderDemoItemCard(it), `demo:today:done:${it.id}`, { group: 'demo-today-done' }))
        )
      );
    }

    // 4e. Today's Classes
    classesBand.appendChild(
      markScrollReveal(
        sectionHeader("Today's Classes (Monday)", 'Manage', () => {
          demo.day = 1;
          selectTab('classes');
        }),
        'demo:today:classes-header'
      )
    );
    classesBand.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...todayClasses.map((s) => markStaggerItem(renderDemoClassCard(s, true), `demo:today:class:${s.id}`, { group: 'demo-today-classes' }))
      )
    );

    todayGrid.appendChild(tasksBand);
    todayGrid.appendChild(classesBand);

    // 4f. Announcements (Collapsible full-width band with persisted preference and count)
    const visibleAnns = demo.announcements.filter((a) => !a.dismissed);
    const unreadAnnCount = visibleAnns.filter((a) => !a.read).length;
    const isCollapsed = Boolean(demo.announcementsCollapsed);
    const headerMeta = formatAnnouncementsHeaderMeta({
      totalCount: demo.announcements.length,
      visibleCount: visibleAnns.length,
      unreadCount: unreadAnnCount,
      collapsed: isCollapsed
    });
    const announcementsBand = el('section', {
      className: `today-band today-band-announcements today-band-full stack-md${isCollapsed ? ' is-collapsed' : ''}`,
      'aria-label': 'Course announcements'
    });
    announcementsBand.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'section-header' },
          el(
            'button',
            {
              type: 'button',
              className: 'announcements-collapse-btn',
              'aria-expanded': String(!isCollapsed),
              'aria-controls': 'demo-announcements-panel',
              onClick: () => {
                demo.announcementsCollapsed = saveDemoAnnouncementsCollapsed(!isCollapsed);
                render();
              }
            },
            el('h2', { className: 'heading-md' }, headerMeta.heading),
            el(
              'span',
              { className: unreadAnnCount > 0 ? 'badge badge-primary' : 'badge badge-neutral' },
              headerMeta.countBadge
            ),
            el('span', { className: 'announcements-collapse-label muted' }, headerMeta.toggleLabel)
          ),
          !isCollapsed && visibleAnns.length < demo.announcements.length
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm',
                  onClick: () => {
                    demo.announcements.forEach((a) => {
                      a.dismissed = false;
                    });
                    render();
                  }
                },
                'Restore All'
              )
            : null
        ),
        'demo:today:ann-header'
      )
    );
    const demoPanelChildren = [];
    if (!isCollapsed) {
      if (visibleAnns.length) {
        demoPanelChildren.push(
          el(
            'div',
            { className: 'announcements-grid' },
            ...visibleAnns.map((ann) => markStaggerItem(renderDemoAnnouncementCard(ann), `demo:today:ann:${ann.id}`, { group: 'demo-today-ann' }))
          )
        );
      } else {
        demoPanelChildren.push(
          markScrollReveal(
            el(
              'div',
              { className: 'card-subtle row-between', style: { flexWrap: 'wrap', gap: '8px' } },
              el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'All example announcements dismissed.'),
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  onClick: () => {
                    demo.announcements.forEach((a) => {
                      a.dismissed = false;
                    });
                    render();
                  }
                },
                'Restore Example Announcements'
              )
            ),
            'demo:today:ann-empty'
          )
        );
      }
    }
    announcementsBand.appendChild(
      el(
        'div',
        {
          id: 'demo-announcements-panel',
          hidden: isCollapsed
        },
        ...demoPanelChildren
      )
    );
    todayGrid.appendChild(announcementsBand);

    // 4g. Class Grades (Full-width adaptive strip)
    const gradesBand = el('section', {
      className: 'today-band today-band-grades today-band-full stack-md',
      'aria-label': 'Class grades'
    });
    gradesBand.appendChild(
      markScrollReveal(
        sectionHeader('Class Grades', 'View Due by Course', () => selectTab('due')),
        'demo:today:grades-header'
      )
    );
    gradesBand.appendChild(
      el(
        'div',
        { className: 'grade-strip' },
        ...DEMO_COURSES.map((c) =>
          markScrollReveal(
            el(
              'button',
              {
                type: 'button',
                className: 'grade-card',
                onClick: () => {
                  demo.dueCourseId = c.id;
                  demo.dueStatus = 'all';
                  selectTab('due');
                }
              },
              el(
                'div',
                { className: 'row-gap' },
                el('span', { className: 'course-dot', style: { backgroundColor: c.color } }),
                el('span', { className: 'muted', style: { fontSize: '12px', fontWeight: '600' } }, c.code)
              ),
              el('strong', { className: 'heading-sm', style: { fontSize: '14px' } }, c.name),
              el('span', { className: 'badge badge-primary', style: { alignSelf: 'flex-start' } }, `${c.grade} · ${c.score.toFixed(1)}%`)
            ),
            `demo:today:grade:${c.id}`
          )
        )
      )
    );
    todayGrid.appendChild(gradesBand);

    // 4h. Notes & Reminders (Full-width responsive grid)
    const activeNotes = demo.notes.filter((n) => !n.done).slice(0, 3);
    const notesBand = el('section', {
      className: 'today-band today-band-notes today-band-full stack-md',
      'aria-label': 'Notes and reminders'
    });
    notesBand.appendChild(
      markScrollReveal(
        sectionHeader('Notes & Reminders', 'View All', () => selectTab('notes')),
        'demo:today:notes-header'
      )
    );
    if (activeNotes.length) {
      notesBand.appendChild(
        el(
          'div',
          { className: 'notes-preview-grid' },
          ...activeNotes.map((n) => markStaggerItem(renderDemoNoteCard(n), `demo:today:note:${n.id}`, { group: 'demo-today-notes' }))
        )
      );
    } else {
      notesBand.appendChild(
        markScrollReveal(
          el(
            'div',
            { className: 'card-subtle row-between' },
            el('span', { className: 'muted', style: { fontSize: '14px' } }, 'All example notes checked off.'),
            el(
              'button',
              { type: 'button', className: 'btn btn-tonal btn-sm', onClick: () => selectTab('notes') },
              icon('plus', 16),
              'Add Sample Note'
            )
          ),
          'demo:today:notes-empty'
        )
      );
    }
    todayGrid.appendChild(notesBand);

    container.appendChild(todayGrid);
  }

  function renderClassesTab(container) {
    const selectedDayMeta = DEMO_DAY_NAMES.find((d) => d.day === demo.day) || DEMO_DAY_NAMES[0];
    const daySessions = DEMO_CLASSES_BY_DAY[demo.day] || [];

    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between page-header-row', style: { flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'eyebrow' }, 'WEEKLY TIMETABLE · EXAMPLE DATA'),
            el('h1', { className: 'heading-lg' }, 'Classes')
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => {
                demo.scanSimDone = true;
                render();
              }
            },
            icon('scan', 16),
            demo.scanSimDone ? 'Sample Timetable Scanned' : 'Try Free Timetable Scan'
          )
        ),
        'demo:classes:header'
      )
    );

    if (demo.scanSimDone) {
      container.appendChild(
        markScrollReveal(
          el(
            'div',
            { className: 'info-callout' },
            el('strong', {}, 'Local browser timetable scan preview'),
            el(
              'span',
              { className: 'muted' },
              'Extracted 16 weekly periods with rooms and teachers directly in the browser — in your real workspace you can upload a timetable screenshot or paste schedule text and review every row before saving.'
            )
          ),
          'demo:classes:scan-result'
        )
      );
    }

    const demoDayHeaderHost = el('div', { className: 'stack-sm' });
    const demoDayListHost = el('div', { className: 'stack-sm' });
    const demoDayButtons = [];

    const updateDemoClassDay = (prevDay = demo.day) => {
      const nextSessions = DEMO_CLASSES_BY_DAY[demo.day] || [];
      const nextDayMeta = DEMO_DAY_NAMES.find((d) => d.day === demo.day) || DEMO_DAY_NAMES[0];
      demoDayButtons.forEach(({ btn, day }) => {
        const isActive = demo.day === day;
        btn.classList.toggle('active', isActive);
        btn.classList.toggle('selected', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      demoDayHeaderHost.replaceChildren(
        sectionHeader(`${nextDayMeta.full} Schedule (${nextSessions.length})`)
      );
      const dayAnimClass =
        demo.day > prevDay ? ' slide-next' : demo.day < prevDay ? ' slide-prev' : '';
      demoDayListHost.replaceChildren(
        el(
          'div',
          { className: `stack-sm day-list-anim${dayAnimClass}` },
          ...nextSessions.map((s) =>
            markStaggerItem(
              renderDemoClassCard(s, demo.day === 1),
              `demo:classes:item:${s.id}`,
              { group: `demo-classes-day-${demo.day}` }
            )
          )
        )
      );
    };

    const demoDayStrip = el(
      'div',
      {
        className: 'day-strip',
        role: 'tablist',
        'aria-label': 'Select day of week',
        dataset: { lgSliderId: 'demo-class-day-strip' }
      },
      ...DEMO_DAY_NAMES.map((d) => {
        const count = (DEMO_CLASSES_BY_DAY[d.day] || []).length;
        const active = demo.day === d.day;
        const btn = el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': active ? 'true' : 'false',
            className: `day-pill${active ? ' active selected' : ''}`,
            onClick: () => {
              const prevDay = demo.day;
              if (prevDay === d.day) return;
              demo.day = d.day;
              updateDemoClassDay(prevDay);
            }
          },
          el('span', { className: 'day-pill-name' }, d.short),
          el('span', { className: 'day-pill-count mono' }, `${count} classes`)
        );
        demoDayButtons.push({ btn, day: d.day });
        return btn;
      })
    );

    container.appendChild(markScrollReveal(demoDayStrip, 'demo:classes:days'));
    container.appendChild(markScrollReveal(demoDayHeaderHost, 'demo:classes:list-header'));
    container.appendChild(demoDayListHost);
    updateDemoClassDay(demo.day);
  }

  function renderDueTab(container) {
    const q = demo.dueSearch.trim().toLowerCase();
    const filtered = demo.items.filter((item) => {
      if (demo.dueStatus === 'todo' && item.done) return false;
      if (demo.dueStatus === 'done' && !item.done) return false;
      if (demo.dueCourseId !== 'all' && item.courseId !== demo.dueCourseId) return false;
      if (q && !(`${item.title} ${item.course} ${item.courseCode} ${item.itemType}`).toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'eyebrow' }, 'CANVAS ASSIGNMENTS · EXAMPLE DATA'),
            el('h1', { className: 'heading-lg' }, 'Due Dates')
          ),
          el('span', { className: 'badge badge-neutral mono' }, `${filtered.length} shown`)
        ),
        'demo:due:header'
      )
    );

    const searchInput = el('input', {
      className: 'input',
      type: 'search',
      placeholder: 'Search example assignments, quizzes, courses…',
      'aria-label': 'Search example assignments',
      value: demo.dueSearch,
      onInput: (e) => {
        demo.dueSearch = e.target.value;
        render({ preserveSearchFocus: true });
      }
    });

    const statusTabs = el(
      'div',
      {
        className: 'segmented-control',
        role: 'tablist',
        'aria-label': 'Filter example assignments by status',
        dataset: { lgSliderId: 'demo-due-status-filter' }
      },
      ...[
        { id: 'todo', label: `To Do (${demo.items.filter((i) => !i.done).length})` },
        { id: 'done', label: `Completed (${demo.items.filter((i) => i.done).length})` },
        { id: 'all', label: `All (${demo.items.length})` }
      ].map((opt) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': demo.dueStatus === opt.id ? 'true' : 'false',
            className: `segment-btn${demo.dueStatus === opt.id ? ' active' : ''}`,
            onClick: () => {
              demo.dueStatus = opt.id;
              render();
            }
          },
          opt.label
        )
      )
    );

    const courseChips = el(
      'div',
      { className: 'chip-scroll', role: 'group', 'aria-label': 'Filter by example course' },
      el(
        'button',
        {
          type: 'button',
          className: `chip${demo.dueCourseId === 'all' ? ' selected' : ''}`,
          onClick: () => {
            demo.dueCourseId = 'all';
            render();
          }
        },
        'All Courses'
      ),
      ...DEMO_COURSES.map((c) =>
        el(
          'button',
          {
            type: 'button',
            className: `chip${demo.dueCourseId === c.id ? ' selected' : ''}`,
            onClick: () => {
              demo.dueCourseId = c.id;
              render();
            }
          },
          el('span', { className: 'course-dot', style: { backgroundColor: c.color } }),
          c.name
        )
      )
    );

    const courseChipsWrap = el('div', { className: 'chip-scroll-wrap' }, el('div', { className: 'chip-scroll-clip' }, courseChips));

    container.appendChild(markScrollReveal(el('div', { className: 'stack-sm' }, searchInput, statusTabs, courseChipsWrap), 'demo:due:controls'));

    if (filtered.length) {
      container.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...filtered.map((it) => markStaggerItem(renderDemoItemCard(it), `demo:due:item:${it.id}`, { group: 'demo-due-list' }))
        )
      );
    } else {
      container.appendChild(
        markScrollReveal(
          el(
            'div',
            { className: 'empty-state' },
            el('strong', { className: 'heading-sm' }, 'No matching example items'),
            el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Try clearing the search box or switching to All Courses.')
          ),
          'demo:due:empty'
        )
      );
    }
  }

  function renderFocusTab(container) {
    const linkedItem = demo.items.find((i) => i.id === demo.focus.linkedItemId) || null;
    const elapsedPct = demo.focus.totalSeconds > 0
      ? Math.min(100, Math.round(((demo.focus.totalSeconds - demo.focus.remainingSeconds) / demo.focus.totalSeconds) * 100))
      : 0;

    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'eyebrow' }, 'STUDY TIMER · EXAMPLE SESSION'),
            el('h1', { className: 'heading-lg' }, 'Focus')
          ),
          el('span', { className: 'badge badge-primary mono' }, `${demo.focus.completedSessions} sessions today`)
        ),
        'demo:focus:header'
      )
    );

    const modeSwitcher = el(
      'div',
      {
        className: 'segmented-control',
        role: 'tablist',
        'aria-label': 'Focus timer mode',
        dataset: { lgSliderId: 'demo-focus-mode' }
      },
      ...DEMO_FOCUS_PRESETS.map((preset) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': demo.focus.mode === preset.id ? 'true' : 'false',
            className: `segment-btn${demo.focus.mode === preset.id ? ' active' : ''}`,
            onClick: () => {
              clearFocusTimer();
              demo.focus.mode = preset.id;
              demo.focus.isRunning = false;
              demo.focus.totalSeconds = preset.minutes * 60;
              demo.focus.remainingSeconds = preset.minutes * 60;
              render();
            }
          },
          `${preset.label} · ${preset.minutes}m`
        )
      )
    );

    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'card stack-md', style: { textAlign: 'center', padding: '26px 22px' } },
          modeSwitcher,
          el(
            'div',
            {
              className: 'mono',
              dataset: { demoFocusClock: 'true' },
              style: {
                fontSize: 'clamp(48px, 10vw, 72px)',
                fontWeight: '800',
                letterSpacing: '-0.04em',
                lineHeight: '1.05',
                margin: '10px 0 4px'
              }
            },
            formatClock(demo.focus.remainingSeconds)
          ),
          linkedItem
            ? el('span', { className: 'muted', style: { fontSize: '13.5px' } }, `Working on: ${linkedItem.title} (${linkedItem.course})`)
            : el('span', { className: 'muted', style: { fontSize: '13.5px' } }, 'Select an example assignment below to link your session.'),
          el(
            'div',
            { className: 'progress-track', style: { maxWidth: '420px', width: '100%', margin: '4px auto' } },
            el('div', {
              className: 'progress-fill',
              dataset: { demoFocusProgress: 'true' },
              style: { width: `${elapsedPct}%` }
            })
          ),
          el(
            'div',
            { className: 'row-wrap', style: { justifyContent: 'center', gap: '10px', marginTop: '6px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => {
                  demo.focus.isRunning = !demo.focus.isRunning;
                  if (demo.focus.isRunning) {
                    if (demo.focus.remainingSeconds <= 0) {
                      demo.focus.remainingSeconds = demo.focus.totalSeconds;
                    }
                    startFocusTick();
                  } else {
                    clearFocusTimer();
                  }
                  render();
                }
              },
              icon(demo.focus.isRunning ? 'pause' : 'play', 17),
              demo.focus.isRunning ? 'Pause' : 'Start Focus'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline',
                onClick: () => {
                  clearFocusTimer();
                  demo.focus.isRunning = false;
                  demo.focus.remainingSeconds = demo.focus.totalSeconds;
                  render();
                }
              },
              icon('refresh', 16),
              'Reset'
            )
          )
        ),
        'demo:focus:hero'
      )
    );

    const openItems = demo.items.filter((i) => !i.done);
    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'card stack-sm' },
          el('h2', { className: 'heading-sm' }, 'Link an example assignment'),
          (() => {
            const strip = el(
              'div',
              { className: 'chip-scroll' },
              ...openItems.map((it) =>
                el(
                  'button',
                  {
                    type: 'button',
                    className: `chip${demo.focus.linkedItemId === it.id ? ' selected' : ''}`,
                    onClick: () => {
                      demo.focus.linkedItemId = it.id;
                      render();
                    }
                  },
                  el('span', { className: 'course-dot', style: { backgroundColor: it.color } }),
                  it.title
                )
              )
            );
            const clipBox = el('div', { className: 'chip-scroll-clip' }, strip);
            const scrollHintBtn = el(
              'button',
              {
                type: 'button',
                className: 'chip-scroll-hint-btn',
                'aria-label': 'Scroll more assignments',
                title: 'More assignments',
                onClick: () => {
                  strip.scrollBy({ left: 180, behavior: 'smooth' });
                }
              },
              icon('arrowRight', 14)
            );
            const wrap = el('div', { className: 'chip-scroll-wrap in-card' }, clipBox, scrollHintBtn);
            const updateFade = () => {
              const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
              const hasLeft = strip.scrollLeft > 4;
              const hasRight = maxScroll - strip.scrollLeft > 6;
              wrap.classList.toggle('has-overflow-left', hasLeft);
              wrap.classList.toggle('has-overflow-right', hasRight);
            };
            strip.addEventListener('scroll', updateFade, { passive: true });
            if (typeof ResizeObserver !== 'undefined') {
              const ro = new ResizeObserver(updateFade);
              ro.observe(wrap);
              ro.observe(strip);
            }
            requestAnimationFrame(updateFade);
            return wrap;
          })()
        ),
        'demo:focus:link'
      )
    );
  }

  function renderNotesTab(container) {
    const filtered = demo.notes.filter((n) => {
      if (demo.noteFilter === 'todo') return !n.done;
      if (demo.noteFilter === 'pinned') return !n.done && Boolean(n.pinned);
      return Boolean(n.done);
    });

    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'eyebrow' }, 'STUDY NOTES · EXAMPLE DATA'),
            el('h1', { className: 'heading-lg' }, 'Notes & Reminders')
          ),
          el('span', { className: 'badge badge-neutral mono' }, `${demo.notes.filter((n) => !n.done).length} active`)
        ),
        'demo:notes:header'
      )
    );

    const titleInput = el('input', {
      className: 'input',
      type: 'text',
      placeholder: 'Try adding a sample note (e.g., Study Stoichiometry formulas)…',
      value: draftNoteTitle,
      onInput: (e) => {
        draftNoteTitle = e.target.value;
      }
    });
    const bodyInput = el('input', {
      className: 'input',
      type: 'text',
      placeholder: 'Optional details or reminder time…',
      value: draftNoteBody,
      onInput: (e) => {
        draftNoteBody = e.target.value;
      }
    });

    const addNoteForm = el(
      'form',
      {
        className: 'card stack-sm',
        onSubmit: (e) => {
          e.preventDefault();
          const title = draftNoteTitle.trim();
          if (!title) return;
          demo.notes.unshift({
            id: `n-${Date.now()}`,
            title,
            body: draftNoteBody.trim() || 'Added in Interactive Demo (clears on refresh).',
            color: '#4A7BD0',
            pinned: false,
            done: false,
            reminderLabel: null
          });
          draftNoteTitle = '';
          draftNoteBody = '';
          demo.noteFilter = 'todo';
          render();
        }
      },
      el('div', { className: 'field-label' }, 'Quick Add Example Note'),
      titleInput,
      el(
        'div',
        { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
        el('div', { style: { flex: '1', minWidth: '180px' } }, bodyInput),
        el('button', { type: 'submit', className: 'btn btn-primary btn-sm' }, icon('plus', 15), 'Add Note')
      )
    );

    const filterTabs = el(
      'div',
      {
        className: 'segmented-control',
        role: 'tablist',
        'aria-label': 'Filter example notes',
        dataset: { lgSliderId: 'demo-notes-filter' }
      },
      ...[
        { id: 'todo', label: 'Active' },
        { id: 'pinned', label: 'Pinned' },
        { id: 'done', label: 'Completed' }
      ].map((f) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': demo.noteFilter === f.id ? 'true' : 'false',
            className: `segment-btn${demo.noteFilter === f.id ? ' active' : ''}`,
            onClick: () => {
              demo.noteFilter = f.id;
              render();
            }
          },
          f.label
        )
      )
    );

    container.appendChild(markScrollReveal(addNoteForm, 'demo:notes:form'));
    container.appendChild(markScrollReveal(filterTabs, 'demo:notes:tabs'));

    if (filtered.length) {
      container.appendChild(
        el(
          'div',
          { className: 'stack-sm' },
          ...filtered.map((n) => markStaggerItem(renderDemoNoteCard(n), `demo:notes:item:${n.id}`, { group: 'demo-notes-list' }))
        )
      );
    } else {
      container.appendChild(
        markScrollReveal(
          el('div', { className: 'empty-state' }, el('strong', { className: 'heading-sm' }, 'No notes in this view')),
          'demo:notes:empty'
        )
      );
    }
  }

  function renderAccountTab(container) {
    const syncSteps = [
      { title: '1. Paste your read-only Canvas Access Token', desc: 'Paste a Canvas token on your device to sync courses, announcements, live grades, and deadlines.' },
      { title: '2. Read-only GET requests only', desc: 'The allowlisted proxy for hkaa.instructure.com enforces GET only — DueToday can never submit or alter coursework.' },
      { title: '3. Token stays on your device', desc: 'Canvas tokens are never written to cloud Firestore, and Session-Only Mode clears them when the tab closes.' },
      { title: '4. Synced across Today, Due, Grades & Focus', desc: 'Overdue items, due dates, announcements, and course grades appear in one calm dashboard.' }
    ];

    container.appendChild(
      markScrollReveal(
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'ACCOUNT & SYNC PREVIEW'),
          el('h1', { className: 'heading-lg' }, 'Account')
        ),
        'demo:account:header'
      )
    );

    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'card stack-md' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '12px' } },
            el(
              'div',
              { className: 'row-gap', style: { gap: '12px' } },
              el('div', { className: 'rail-user-avatar', style: { width: '44px', height: '44px', fontSize: '17px' } }, 'A'),
              el(
                'div',
                { className: 'stack-sm', style: { gap: '2px' } },
                el('strong', { className: 'heading-sm' }, 'Alex Chen (Example Student)'),
                el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Interactive Demo — no sign-in, no cloud writes, no Canvas token used')
              )
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => exitDemoSafely(onCreateAccount)
              },
              'Create Real Account',
              icon('arrowRight', 15)
            )
          ),
          el(
            'div',
            { className: 'row-wrap', style: { gap: '8px' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  if (typeof onToggleTheme === 'function') {
                    onToggleTheme();
                    currentTheme = document.documentElement.dataset.theme || (currentTheme === 'dark' ? 'light' : 'dark');
                    render();
                  }
                }
              },
              icon(currentTheme === 'dark' ? 'sun' : 'moon', 15),
              currentTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  playPageSwarmTransition(
                    root.parentElement || root,
                    () => {
                      clearFocusTimer();
                      demo = createInitialDemoState();
                      demo.tab = 'today';
                      render({ resetScroll: false });
                    },
                    { mode: 'short', durationMs: 1400 }
                  );
                }
              },
              icon('refresh', 15),
              'Reset Example Data'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost btn-sm back-to-main-btn',
                onClick: (e) => exitDemoSafely(onExitDemo, e)
              },
              icon('back', 15),
              'Back to Homepage'
            )
          )
        ),
        'demo:account:profile'
      )
    );

    container.appendChild(
      markScrollReveal(
        el(
          'section',
          { className: 'card stack-md' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '2px' } },
              el('span', { className: 'eyebrow' }, 'CANVAS READ-ONLY SYNC FLOW'),
              el('h2', { className: 'heading-md' }, 'Step through how Canvas sync works')
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-sm',
                onClick: () => {
                  demo.syncSimStep = (demo.syncSimStep + 1) % syncSteps.length;
                  render();
                }
              },
              icon('arrowRight', 15),
              'Next Step'
            )
          ),
          el(
            'div',
            { className: 'stack-sm' },
            ...syncSteps.map((st, idx) =>
              el(
                'button',
                {
                  type: 'button',
                  className: `demo-sim-step${demo.syncSimStep === idx ? ' is-active' : ''}`,
                  onClick: () => {
                    demo.syncSimStep = idx;
                    render();
                  }
                },
                el('strong', { style: { fontSize: '14px' } }, st.title),
                el('span', { className: 'muted', style: { fontSize: '13px', lineHeight: '1.5' } }, st.desc)
              )
            )
          )
        ),
        'demo:account:sync'
      )
    );
  }

  function renderOverlayModal() {
    const selectedItem = demo.items.find((i) => i.id === demo.selectedItemId) || null;
    if (selectedItem) {
      const backdrop = el(
        'div',
        {
          className: 'modal-backdrop',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': selectedItem.title,
          onClick: (e) => {
            if (e.target === backdrop) {
              demo.selectedItemId = null;
              render();
            }
          }
        },
        el(
          'div',
          { className: 'modal-sheet modal-sheet-structured' },
          el(
            'div',
            { className: 'row-between modal-header' },
            el('span', { className: 'badge badge-neutral' }, `${selectedItem.courseCode} · ${selectedItem.course}`),
            el(
              'button',
              {
                type: 'button',
                className: 'icon-btn',
                'aria-label': 'Close assignment preview',
                onClick: () => {
                  demo.selectedItemId = null;
                  render();
                }
              },
              icon('close', 20)
            )
          ),
          el(
            'div',
            { className: 'modal-body' },
            el('h2', { className: 'heading-md' }, selectedItem.title),
            el(
              'div',
              { className: 'demo-detail-modal-meta' },
              el('span', { className: 'badge badge-primary' }, selectedItem.done ? 'Completed' : selectedItem.badgeText),
              el('span', { className: 'badge badge-neutral mono' }, selectedItem.points),
              selectedItem.score ? el('span', { className: 'badge badge-tertiary mono' }, `Score: ${selectedItem.score}`) : null
            ),
            el('p', { className: 'muted', style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } }, selectedItem.desc),
            selectedItem.feedback
              ? el(
                  'div',
                  { className: 'info-callout' },
                  el('strong', {}, 'Teacher Feedback (Example)'),
                  el('span', {}, selectedItem.feedback)
                )
              : null
          ),
          el(
            'div',
            { className: 'modal-footer row-wrap' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  demo.selectedItemId = null;
                  render();
                }
              },
              'Close'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  selectedItem.done = !selectedItem.done;
                  demo.selectedItemId = null;
                  render();
                }
              },
              icon('check', 15),
              selectedItem.done ? 'Mark as To Do' : 'Mark Done'
            )
          )
        )
      );
      return backdrop;
    }

    const selectedAnn = demo.announcements.find((a) => a.id === demo.selectedAnnouncementId) || null;
    if (selectedAnn) {
      const backdrop = el(
        'div',
        {
          className: 'modal-backdrop',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': selectedAnn.title,
          onClick: (e) => {
            if (e.target === backdrop) {
              demo.selectedAnnouncementId = null;
              render();
            }
          }
        },
        el(
          'div',
          { className: 'modal-sheet modal-sheet-structured' },
          el(
            'div',
            { className: 'row-between modal-header' },
            el('span', { className: 'badge badge-neutral' }, `${selectedAnn.courseName} · ${selectedAnn.postedLabel}`),
            el(
              'button',
              {
                type: 'button',
                className: 'icon-btn',
                'aria-label': 'Close announcement',
                onClick: () => {
                  demo.selectedAnnouncementId = null;
                  render();
                }
              },
              icon('close', 20)
            )
          ),
          el(
            'div',
            { className: 'modal-body' },
            el('h2', { className: 'heading-md' }, selectedAnn.title),
            el('p', { style: { margin: '0', fontSize: '14px', lineHeight: '1.6' } }, selectedAnn.snippet),
            el('span', { className: 'muted', style: { fontSize: '12.5px' } }, `Posted by ${selectedAnn.authorName} (Example announcement)`)
          ),
          el(
            'div',
            { className: 'modal-footer row-wrap' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  demo.selectedAnnouncementId = null;
                  render();
                }
              },
              'Done'
            )
          )
        )
      );
      return backdrop;
    }

    const editingClass = demo.editingClassSession || null;
    if (editingClass) {
      const nameInput = el('input', {
        className: 'input',
        type: 'text',
        value: editingClass.name || '',
        'aria-label': 'Class name'
      });
      const roomInput = el('input', {
        className: 'input',
        type: 'text',
        value: editingClass.room || '',
        'aria-label': 'Room'
      });
      const teacherInput = el('input', {
        className: 'input',
        type: 'text',
        value: editingClass.teacher || '',
        'aria-label': 'Instructor'
      });
      const backdrop = el(
        'div',
        {
          className: 'modal-backdrop',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': `Edit ${editingClass.name}`,
          onClick: (e) => {
            if (e.target === backdrop) {
              demo.editingClassSession = null;
              render();
            }
          }
        },
        el(
          'div',
          { className: 'modal-sheet modal-sheet-structured' },
          el(
            'div',
            { className: 'row-between modal-header' },
            el('h2', { className: 'heading-md' }, 'Edit Class (Demo)'),
            el(
              'button',
              {
                type: 'button',
                className: 'icon-btn',
                'aria-label': 'Close edit class modal',
                onClick: () => {
                  demo.editingClassSession = null;
                  render();
                }
              },
              icon('close', 20)
            )
          ),
          el(
            'div',
            { className: 'modal-body' },
            el('label', { className: 'field-label' }, 'Class Name', nameInput),
            el('label', { className: 'field-label' }, 'Room / Location', roomInput),
            el('label', { className: 'field-label' }, 'Instructor', teacherInput)
          ),
          el(
            'div',
            { className: 'modal-footer row-wrap' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => {
                  demo.editingClassSession = null;
                  render();
                }
              },
              'Cancel'
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  const nextName = nameInput.value.trim();
                  if (nextName) editingClass.name = nextName;
                  editingClass.room = roomInput.value.trim() || editingClass.room;
                  editingClass.teacher = teacherInput.value.trim() || editingClass.teacher;
                  demo.editingClassSession = null;
                  render();
                }
              },
              'Save Changes'
            )
          )
        )
      );
      return backdrop;
    }
    return null;
  }

  function render({ resetScroll = false, preserveSearchFocus = false } = {}) {
    currentTheme = document.documentElement.dataset.theme || currentTheme || 'light';
    const prevMain = root.querySelector('.workspace-main');
    const prevScrollTop = !resetScroll && prevMain ? prevMain.scrollTop : 0;
    detachDemoRubberBand();
    const prevSearch = preserveSearchFocus ? root.querySelector('input[type="search"]') : null;
    const selStart = prevSearch?.selectionStart ?? null;
    const selEnd = prevSearch?.selectionEnd ?? null;

    const railTrack = el(
      'div',
      {
        className: 'rail-slider-track',
        role: 'tablist',
        'aria-orientation': 'vertical',
        'aria-label': 'Interactive Demo navigation',
        dataset: {
          lgSliderId: 'demo-desktop-rail-nav',
          lgSliderAxis: 'y'
        }
      },
      ...DEMO_TABS.map((tab) => {
        const isActive = demo.tab === tab.id;
        return el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': isActive ? 'true' : 'false',
            className: `rail-btn${isActive ? ' active' : ''}`,
            onClick: () => selectTab(tab.id)
          },
          icon(tab.icon, 19),
          el('span', { className: 'rail-btn-label' }, tab.label),
          tab.id === 'focus' && demo.focus.isRunning
            ? el('span', { className: 'rail-dot', 'aria-label': 'Timer running' })
            : null
        );
      })
    );

    if (!root._demoBrandBtn) {
      const ns = 'http://www.w3.org/2000/svg';
      const brandSvg = document.createElementNS(ns, 'svg');
      brandSvg.setAttribute('viewBox', '0 0 512 512');
      brandSvg.setAttribute('width', '36');
      brandSvg.setAttribute('height', '36');
      brandSvg.setAttribute('class', 'brand-icon');
      brandSvg.setAttribute('aria-hidden', 'true');
      brandSvg.style.display = 'block';
      brandSvg.innerHTML = `<defs>
        <linearGradient id="dtDemoGlassCore" x1="15%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stop-color="#4A4A58" stop-opacity="0.92"/>
          <stop offset="42%" stop-color="#14141C" stop-opacity="0.96"/>
          <stop offset="82%" stop-color="#282834" stop-opacity="0.94"/>
          <stop offset="100%" stop-color="#EAEAF4" stop-opacity="0.95"/>
        </linearGradient>
        <linearGradient id="dtDemoCrystalRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
          <stop offset="40%" stop-color="#B8B8C8" stop-opacity="0.72"/>
          <stop offset="72%" stop-color="#FFFFFF" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="1"/>
        </linearGradient>
        <linearGradient id="dtDemoTopSpec" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
          <stop offset="65%" stop-color="#FFFFFF" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="dtDemoCausticGlow" cx="43%" cy="76%" r="36%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85"/>
          <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </radialGradient>
        <filter id="dtDemoOpticBloom" x="-24%" y="-24%" width="148%" height="148%">
          <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#FFFFFF" flood-opacity="0.34"/>
        </filter>
      </defs>
      <ellipse cx="220" cy="396" rx="112" ry="38" fill="url(#dtDemoCausticGlow)"/>
      <path d="M114 274 L214 374 L402 152" fill="none" stroke="#08080C" stroke-opacity="0.55" stroke-width="112" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M114 274 L214 374 L402 152" fill="none" stroke="url(#dtDemoCrystalRim)" stroke-width="102" stroke-linecap="round" stroke-linejoin="round" filter="url(#dtDemoOpticBloom)"/>
      <path d="M114 274 L214 374 L402 152" fill="none" stroke="url(#dtDemoGlassCore)" stroke-width="80" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M106 258 L214 358 L392 142" fill="none" stroke="url(#dtDemoTopSpec)" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M138 308 L214 384 L388 182" fill="none" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
      root._demoBrandBtn = el(
        'button',
        {
          type: 'button',
          className: 'brand-lockup brand-link brand-btn',
          'aria-label': 'DueToday — Back to landing page',
          title: 'Back to landing page',
          style: { padding: '2px 6px' },
          onClick: (e) => exitDemoSafely(onExitDemo, e)
        },
        brandSvg,
        el(
          'div',
          { className: 'brand-text' },
          el('span', { className: 'brand-name' }, 'DueToday'),
          el('span', { className: 'brand-tagline' }, 'Interactive Demo')
        )
      );
    }

    const desktopRail = el(
      'aside',
      { className: 'desktop-rail', 'aria-label': 'Primary navigation' },
      el(
        'div',
        {},
        root._demoBrandBtn,
        el(
          'nav',
          { className: 'rail-nav-list' },
          el('span', { className: 'rail-section-label' }, 'Example Workspace'),
          railTrack
        )
      ),
      el(
        'div',
        { className: 'rail-footer' },
        el(
          'button',
          {
            type: 'button',
            className: 'rail-user-card',
            title: 'Open Example Account & Sync Preview',
            onClick: () => selectTab('account')
          },
          el('div', { className: 'rail-user-avatar' }, 'A'),
          el(
            'div',
            { className: 'rail-user-meta' },
            el('span', { className: 'rail-user-name' }, 'Alex Chen'),
            el('span', { className: 'rail-user-email' }, 'Example data · No login')
          )
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'rail-btn',
            onClick: () => {
              if (typeof onToggleTheme === 'function') {
                onToggleTheme();
                currentTheme = document.documentElement.dataset.theme || (currentTheme === 'dark' ? 'light' : 'dark');
                render();
              }
            }
          },
          icon(currentTheme === 'dark' ? 'sun' : 'moon', 18),
          currentTheme === 'dark' ? 'Light Mode' : 'Dark Mode'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'rail-btn back-to-main-btn',
            onClick: (e) => exitDemoSafely(onExitDemo, e)
          },
          icon('back', 18),
          'Back to Homepage'
        )
      )
    );

    desktopRail.addEventListener(
      'wheel',
      (e) => {
        if (e.defaultPrevented || e.ctrlKey) return;
        const target = e.target instanceof Element ? e.target : null;
        if (target && target.closest('[data-lg-slider-id]')) return;
        if (typeof railTrack._lgHandleWheel === 'function') {
          railTrack._lgHandleWheel(e);
        }
      },
      { passive: false }
    );

    const stackAnimClass = navAnim === 'tab-next' ? ' anim-tab-next' : navAnim === 'tab-prev' ? ' anim-tab-prev' : '';
    const mainStack = el('div', { className: `workspace-stack${stackAnimClass}` });

    // Clearly labelled Interactive Demo context ribbon matching the real Liquid Glass aesthetic
    mainStack.appendChild(
      el(
        'div',
        { className: 'demo-context-ribbon', role: 'region', 'aria-label': 'Interactive Demo banner' },
        el(
          'div',
          { className: 'demo-context-copy' },
          el('span', { className: 'badge badge-primary' }, 'Interactive Demo'),
          el(
            'span',
            { className: 'muted', style: { fontSize: '12.5px' } },
            'Example data only — no account or Canvas token needed. Try checking items off.'
          )
        ),
        el(
          'div',
          { className: 'demo-context-actions' },
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn',
              'aria-label': currentTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
              title: currentTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
              onClick: () => {
                if (typeof onToggleTheme === 'function') {
                  onToggleTheme();
                  currentTheme = document.documentElement.dataset.theme || (currentTheme === 'dark' ? 'light' : 'dark');
                  render();
                }
              }
            },
            icon(currentTheme === 'dark' ? 'sun' : 'moon', 18)
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm back-to-main-btn',
              onClick: (e) => exitDemoSafely(onExitDemo, e)
            },
            icon('back', 15),
            'Back to Homepage'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              onClick: () => exitDemoSafely(onCreateAccount)
            },
            'Create Real Account',
            icon('arrowRight', 15)
          )
        )
      )
    );

    if (demo.tab === 'today') {
      renderTodayTab(mainStack);
    } else if (demo.tab === 'classes') {
      renderClassesTab(mainStack);
    } else if (demo.tab === 'due') {
      renderDueTab(mainStack);
    } else if (demo.tab === 'focus') {
      renderFocusTab(mainStack);
    } else if (demo.tab === 'notes') {
      renderNotesTab(mainStack);
    } else {
      renderAccountTab(mainStack);
    }

    const main = el('main', { className: 'workspace-main' }, mainStack);

    const mobileNav = getLiquidGlassBottomNav({
      tabs: DEMO_TABS,
      activeTab: demo.tab,
      focusRunning: Boolean(demo.focus.isRunning),
      theme: currentTheme,
      onSelectTab: selectTab,
      scrollContainer: main
    });

    const overlayModal = renderOverlayModal();

    const existingShell =
      root.firstElementChild && root.firstElementChild.matches('.demo-workspace-shell')
        ? root.firstElementChild
        : null;
    if (existingShell) {
      Array.from(existingShell.childNodes).forEach((node) => {
        if (node !== mobileNav) node.remove();
      });
      if (mobileNav && mobileNav.parentElement === existingShell) {
        existingShell.insertBefore(desktopRail, mobileNav);
        existingShell.insertBefore(main, mobileNav);
        if (overlayModal) existingShell.appendChild(overlayModal);
      } else {
        existingShell.appendChild(desktopRail);
        existingShell.appendChild(main);
        existingShell.appendChild(mobileNav);
        if (overlayModal) existingShell.appendChild(overlayModal);
      }
    } else {
      const workspaceShell = el(
        'div',
        { className: 'workspace-shell demo-workspace-shell' },
        desktopRail,
        main,
        mobileNav,
        overlayModal
      );
      root.replaceChildren(workspaceShell);
    }
    main.scrollTop = prevScrollTop;
    activeDemoRubberBandDetach = attachRubberBandOverscroll(main, mainStack);

    if (preserveSearchFocus) {
      const nextSearch = root.querySelector('input[type="search"]');
      if (nextSearch) {
        nextSearch.focus();
        if (selStart != null && selEnd != null) {
          try {
            nextSearch.setSelectionRange(selStart, selEnd);
          } catch {
            // Ignore unsupported selection APIs
          }
        }
      }
    }

    observeScrollReveals(main, {
      scope: `demo:${demo.tab}`,
      controllerId: 'demo-workspace-main',
      scrollRoot: main,
      onReveal: wakeLiquidGlassStage
    });
    enhanceLiquidGlassSliders(root);
    notifyLiquidGlassLayout(currentTheme);
  }

  render({ resetScroll: true });
  return root;
}
