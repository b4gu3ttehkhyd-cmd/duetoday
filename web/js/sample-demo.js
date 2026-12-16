import { el, icon } from './dom.js?v=86';

/**
 * Interactive Sample Workspace Demo — 100% local, clearly marked example data.
 * Makes zero network requests, touches zero Firestore data, and uses zero Canvas tokens.
 */

const DEMO_COURSES = [
  { id: 'c1', name: 'AP Chemistry', code: 'SCI-10C', color: '#2E8B73', score: 94.2, grade: 'A' },
  { id: 'c2', name: 'Algebra II', code: 'MATH-10A', color: '#D96B43', score: 91.5, grade: 'A-' },
  { id: 'c3', name: 'English Literature', code: 'ENG-10', color: '#4A7BD0', score: 95.8, grade: 'A' },
  { id: 'c4', name: 'World History', code: 'HIST-10', color: '#8A63D2', score: 89.4, grade: 'B+' },
  { id: 'c5', name: 'Biology', code: 'BIO-10', color: '#3B9E8A', score: 93.0, grade: 'A' }
];

const DEMO_CLASSES_BY_DAY = {
  1: [
    { id: 's1', name: 'English Literature', room: 'Room B201', teacher: 'Ms. Chan', time: '08:25 AM – 09:15 AM', color: '#4A7BD0', status: 'Done' },
    { id: 's2', name: 'AP Chemistry · Period 3', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '10:15 AM – 11:05 AM', color: '#2E8B73', status: 'Starting in 20m' },
    { id: 's3', name: 'Algebra II', room: 'Room M104', teacher: 'Mr. Wong', time: '11:15 AM – 12:05 PM', color: '#D96B43', status: 'Later today' },
    { id: 's4', name: 'World History', room: 'Room H302', teacher: 'Ms. Lam', time: '01:30 PM – 02:20 PM', color: '#8A63D2', status: 'Later today' }
  ],
  2: [
    { id: 's5', name: 'Biology · Lab Period', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '08:25 AM – 09:55 AM', color: '#3B9E8A', status: 'Tuesday' },
    { id: 's6', name: 'Algebra II', room: 'Room M104', teacher: 'Mr. Wong', time: '10:15 AM – 11:05 AM', color: '#D96B43', status: 'Tuesday' },
    { id: 's7', name: 'English Literature', room: 'Room B201', teacher: 'Ms. Chan', time: '01:30 PM – 02:20 PM', color: '#4A7BD0', status: 'Tuesday' }
  ],
  3: [
    { id: 's8', name: 'AP Chemistry', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '09:20 AM – 10:10 AM', color: '#2E8B73', status: 'Wednesday' },
    { id: 's9', name: 'World History', room: 'Room H302', teacher: 'Ms. Lam', time: '11:15 AM – 12:05 PM', color: '#8A63D2', status: 'Wednesday' },
    { id: 's10', name: 'Biology', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '02:25 PM – 03:15 PM', color: '#3B9E8A', status: 'Wednesday' }
  ],
  4: [
    { id: 's11', name: 'Algebra II', room: 'Room M104', teacher: 'Mr. Wong', time: '08:25 AM – 09:15 AM', color: '#D96B43', status: 'Thursday' },
    { id: 's12', name: 'English Literature', room: 'Room B201', teacher: 'Ms. Chan', time: '10:15 AM – 11:05 AM', color: '#4A7BD0', status: 'Thursday' },
    { id: 's13', name: 'AP Chemistry · Lab', room: 'Science Lab 2', teacher: 'Mr. Leung', time: '01:30 PM – 03:00 PM', color: '#2E8B73', status: 'Thursday' }
  ],
  5: [
    { id: 's14', name: 'World History', room: 'Room H302', teacher: 'Ms. Lam', time: '08:25 AM – 09:15 AM', color: '#8A63D2', status: 'Friday' },
    { id: 's15', name: 'Biology', room: 'Science Lab 1', teacher: 'Dr. Ho', time: '10:15 AM – 11:05 AM', color: '#3B9E8A', status: 'Friday' },
    { id: 's16', name: 'Algebra II · Problem Lab', room: 'Room M104', teacher: 'Mr. Wong', time: '11:15 AM – 12:05 PM', color: '#D96B43', status: 'Friday' }
  ]
};

function createInitialDemoState() {
  return {
    tab: 'today',
    day: 1,
    dueFilter: 'all',
    selectedItemId: null,
    syncSimStep: 0,
    scanSimDone: false,
    items: [
      {
        id: 'a1',
        title: 'Lab Safety Pre-Check Worksheet',
        course: 'AP Chemistry',
        color: '#2E8B73',
        bucket: 'overdue',
        dueLabel: 'Overdue · Yesterday 5:00 PM',
        points: '10 pts',
        type: 'ASSIGNMENT',
        done: false,
        graded: false,
        feedback: null,
        desc: 'Complete the 5 safety checklist questions before entering Science Lab 2.'
      },
      {
        id: 'a2',
        title: 'Chapter 6 Worksheet: Quadratics',
        course: 'Algebra II',
        color: '#D96B43',
        bucket: 'today',
        dueLabel: 'Due Today · 11:59 PM',
        points: '25 pts',
        type: 'ASSIGNMENT',
        done: false,
        graded: false,
        feedback: null,
        desc: 'Solve problems 1–14 showing vertex form and discriminant steps.'
      },
      {
        id: 'a3',
        title: 'Macbeth Act III Reading Response',
        course: 'English Literature',
        color: '#4A7BD0',
        bucket: 'today',
        dueLabel: 'Due Today · 9:00 PM',
        points: '20 pts',
        type: 'ASSIGNMENT',
        done: true,
        graded: true,
        score: '19 / 20',
        feedback: 'Strong textual evidence on Banquo’s soliloquy — great pacing in your conclusion.'
      },
      {
        id: 'a4',
        title: 'Unit 4 Quiz: Cell Respiration',
        course: 'Biology',
        color: '#3B9E8A',
        bucket: 'upcoming',
        dueLabel: 'In 2 days · Thu 10:15 AM',
        daysAway: 2,
        points: '30 pts',
        type: 'QUIZ',
        done: false,
        graded: false,
        feedback: null,
        desc: 'Covers glycolysis, Krebs cycle, and electron transport chain diagrams.'
      },
      {
        id: 'a5',
        title: 'Industrial Revolution Source Essay',
        course: 'World History',
        color: '#8A63D2',
        bucket: 'upcoming',
        dueLabel: 'In 4 days · Mon 11:59 PM',
        daysAway: 4,
        points: '40 pts',
        type: 'ASSIGNMENT',
        done: false,
        graded: false,
        feedback: null,
        desc: 'Compare two primary sources from 1830s Britain in 600–800 words.'
      },
      {
        id: 'a6',
        title: 'Stoichiometry Unit Test',
        course: 'AP Chemistry',
        color: '#2E8B73',
        bucket: 'upcoming',
        dueLabel: 'In 6 days · Wed 10:15 AM',
        daysAway: 6,
        points: '50 pts',
        type: 'QUIZ',
        done: false,
        graded: false,
        feedback: null,
        desc: 'Limiting reactants, percent yield, and molarity calculations.'
      }
    ],
    notes: [
      { id: 'n1', title: 'Biology Quiz Revision Checklist', body: 'Review ATP yield table & draw mitochondria diagram once from memory.', pinned: true, done: false },
      { id: 'n2', title: 'Bring lab coat & goggles for Period 3', body: 'Science Lab 2 titration experiment.', pinned: true, done: false },
      { id: 'n3', title: 'Ask Mr. Wong about Question 12', body: 'Check completing-the-square step before homeroom.', pinned: false, done: true }
    ]
  };
}

export function renderInteractiveDemoShell({ theme, onToggleTheme, onExitDemo, onCreateAccount }) {
  const demo = createInitialDemoState();
  const root = el('div', { className: 'demo-shell' });
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  let noteDraftTitle = '';

  function render() {
    const overdue = demo.items.filter((i) => i.bucket === 'overdue' && !i.done);
    const dueTodayOpen = demo.items.filter((i) => i.bucket === 'today' && !i.done);
    const doneToday = demo.items.filter((i) => i.bucket === 'today' && i.done);
    const exams = demo.items.filter((i) => i.type === 'QUIZ' && !i.done);
    const weekOpen = demo.items.filter((i) => !i.done);
    const selectedItem = demo.items.find((i) => i.id === demo.selectedItemId) || null;

    const navTabs = [
      { id: 'today', label: 'Today', iconName: 'today' },
      { id: 'classes', label: 'Classes', iconName: 'classes' },
      { id: 'due', label: 'Due & Grades', iconName: 'due' },
      { id: 'notes', label: 'Notes', iconName: 'notes' },
      { id: 'sync', label: 'Sync Preview', iconName: 'cloud' }
    ];

    let bodyNode = null;
    if (demo.tab === 'today') {
      const totalToday = dueTodayOpen.length + doneToday.length;
      const pct = totalToday > 0 ? Math.round((doneToday.length / totalToday) * 100) : 100;
      bodyNode = el(
        'div',
        { className: 'stack-lg' },
        el(
          'div',
          { className: 'pulse-card demo-pulse-card' },
          el(
            'div',
            { className: 'pulse-metrics' },
            demoMetric(String((DEMO_CLASSES_BY_DAY[1] || []).length), 'Classes'),
            demoMetric(String(dueTodayOpen.length), 'Due Today'),
            demoMetric(String(overdue.length), 'Overdue', overdue.length > 0),
            demoMetric(String(weekOpen.length), 'This Week')
          ),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '6px' } },
            el(
              'div',
              { className: 'row-between', style: { fontSize: '12.5px' } },
              el('span', {}, `${doneToday.length} of ${totalToday} done today (try checking items off below)`),
              el('span', { className: 'mono' }, `${pct}%`)
            ),
            el('div', { className: 'progress-track' }, el('div', { className: 'progress-fill', style: { width: `${pct}%` } }))
          )
        ),
        el(
          'section',
          { className: 'card stack-sm' },
          el(
            'div',
            { className: 'row-between' },
            el('h2', { className: 'heading-md' }, 'Upcoming Tests & Exam Countdown'),
            el('span', { className: 'badge badge-neutral' }, `${exams.length} upcoming`)
          ),
          el(
            'div',
            { className: 'demo-countdown-grid' },
            ...exams.map((ex) =>
              el(
                'div',
                { className: 'demo-countdown-card' },
                el('span', { className: 'badge badge-secondary mono' }, `In ${ex.daysAway} days`),
                el('strong', { style: { fontSize: '14px' } }, ex.title),
                el('span', { className: 'muted', style: { fontSize: '12.5px' } }, `${ex.course} · ${ex.dueLabel}`)
              )
            )
          )
        ),
        overdue.length
          ? el(
              'section',
              { className: 'stack-sm' },
              el('h2', { className: 'heading-md' }, `Needs Attention — Overdue Triage (${overdue.length})`),
              ...overdue.map((it) => renderDemoItemRow(it))
            )
          : el(
              'div',
              { className: 'info-callout' },
              el('strong', {}, 'Overdue queue cleared'),
              el('span', { className: 'muted' }, 'All overdue example items are checked off.')
            ),
        el(
          'section',
          { className: 'stack-sm' },
          el('h2', { className: 'heading-md' }, 'Due Today & This Week'),
          ...demo.items.filter((i) => i.bucket !== 'overdue').map((it) => renderDemoItemRow(it))
        ),
        el(
          'section',
          { className: 'card stack-sm' },
          el('h2', { className: 'heading-md' }, 'Live Course Grades (Example Data)'),
          el(
            'div',
            { className: 'demo-grades-grid' },
            ...DEMO_COURSES.map((c) =>
              el(
                'div',
                { className: 'demo-grade-pill' },
                el('span', { className: 'course-dot', style: { backgroundColor: c.color } }),
                el(
                  'div',
                  { className: 'stack-sm', style: { gap: '1px', flex: '1', minWidth: '0' } },
                  el('strong', { style: { fontSize: '13.5px' } }, c.name),
                  el('span', { className: 'muted mono', style: { fontSize: '11.5px' } }, c.code)
                ),
                el('span', { className: 'badge badge-primary mono' }, `${c.score}% (${c.grade})`)
              )
            )
          )
        )
      );
    } else if (demo.tab === 'classes') {
      const classes = DEMO_CLASSES_BY_DAY[demo.day] || [];
      bodyNode = el(
        'div',
        { className: 'stack-md' },
        el(
          'div',
          { className: 'card stack-sm' },
          el(
            'div',
            { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
            el(
              'div',
              { className: 'stack-sm', style: { gap: '3px' } },
              el('h2', { className: 'heading-md' }, 'Weekly Timetable & Free Offline Scan'),
              el('span', { className: 'muted', style: { fontSize: '13px' } }, 'Switch weekdays or simulate importing a timetable screenshot locally.')
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => {
                  demo.scanSimDone = true;
                  render();
                }
              },
              icon('scan', 16),
              demo.scanSimDone ? 'Timetable Scan Simulated' : 'Simulate Timetable Scan'
            )
          ),
          demo.scanSimDone
            ? el(
                'div',
                { className: 'info-callout' },
                el('strong', {}, '16 weekly class periods detected locally (example simulation)'),
                el('span', { className: 'muted' }, 'In the real app, timetable screenshot OCR and .ics timetable import run right in your browser with zero paid AI fees.')
              )
            : null
        ),
        el(
          'div',
          { className: 'chip-row', role: 'tablist', 'aria-label': 'Select weekday' },
          ...dayNames.map((label, idx) =>
            el(
              'button',
              {
                type: 'button',
                role: 'tab',
                'aria-selected': String(demo.day === idx + 1),
                className: `chip${demo.day === idx + 1 ? ' active' : ''}`,
                onClick: () => {
                  demo.day = idx + 1;
                  render();
                }
              },
              label
            )
          )
        ),
        el(
          'div',
          { className: 'stack-sm' },
          ...classes.map((cls) =>
            el(
              'div',
              { className: 'card demo-class-row' },
              el('span', { className: 'demo-accent-bar', style: { backgroundColor: cls.color } }),
              el(
                'div',
                { className: 'stack-sm', style: { gap: '2px', flex: '1' } },
                el('strong', { style: { fontSize: '15px' } }, cls.name),
                el('span', { className: 'muted', style: { fontSize: '13px' } }, `${cls.time} · ${cls.room} · ${cls.teacher}`)
              ),
              el('span', { className: 'badge badge-tertiary' }, icon('today', 13), cls.status)
            )
          )
        )
      );
    } else if (demo.tab === 'due') {
      const filtered = demo.items.filter((i) => {
        if (demo.dueFilter === 'overdue') return i.bucket === 'overdue' && !i.done;
        if (demo.dueFilter === 'graded') return i.graded;
        if (demo.dueFilter === 'open') return !i.done;
        return true;
      });
      bodyNode = el(
        'div',
        { className: 'stack-md' },
        el(
          'div',
          { className: 'chip-row' },
          ...[
            { id: 'all', label: 'All' },
            { id: 'open', label: 'To Do' },
            { id: 'overdue', label: `Overdue (${overdue.length})` },
            { id: 'graded', label: 'Graded & Feedback' }
          ].map((f) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip${demo.dueFilter === f.id ? ' active' : ''}`,
                onClick: () => {
                  demo.dueFilter = f.id;
                  render();
                }
              },
              f.label
            )
          )
        ),
        el('div', { className: 'stack-sm' }, ...filtered.map((it) => renderDemoItemRow(it))),
        selectedItem
          ? el(
              'div',
              { className: 'card stack-sm demo-detail-card' },
              el(
                'div',
                { className: 'row-between' },
                el('span', { className: 'eyebrow' }, `${selectedItem.course} · ${selectedItem.points}`),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-ghost btn-sm',
                    onClick: () => {
                      demo.selectedItemId = null;
                      render();
                    }
                  },
                  'Close'
                )
              ),
              el('h3', { className: 'heading-md' }, selectedItem.title),
              el('p', { className: 'muted', style: { margin: '0', fontSize: '13.5px' } }, selectedItem.desc),
              selectedItem.feedback
                ? el(
                    'div',
                    { className: 'info-callout' },
                    el('strong', {}, `Teacher Feedback (${selectedItem.score})`),
                    el('span', {}, selectedItem.feedback)
                  )
                : el('span', { className: 'muted', style: { fontSize: '12.5px' } }, `Status: ${selectedItem.done ? 'Completed' : selectedItem.dueLabel}`)
            )
          : el('p', { className: 'muted', style: { margin: '0', fontSize: '13px' } }, 'Tip: Click any assignment card above to inspect its description and teacher feedback.')
      );
    } else if (demo.tab === 'notes') {
      const noteInput = el('input', {
        type: 'text',
        className: 'input',
        placeholder: 'Try adding a sample study reminder…',
        value: noteDraftTitle,
        onInput: (e) => {
          noteDraftTitle = e.target.value;
        }
      });
      bodyNode = el(
        'div',
        { className: 'stack-md' },
        el(
          'form',
          {
            className: 'card row-gap',
            style: { gap: '10px', flexWrap: 'wrap' },
            onSubmit: (e) => {
              e.preventDefault();
              const clean = noteDraftTitle.trim();
              if (!clean) return;
              demo.notes.unshift({
                id: `n_${Date.now()}`,
                title: clean,
                body: 'Added in interactive demo (stays only in this preview).',
                pinned: false,
                done: false
              });
              noteDraftTitle = '';
              render();
            }
          },
          el('div', { style: { flex: '1', minWidth: '200px' } }, noteInput),
          el('button', { type: 'submit', className: 'btn btn-primary btn-sm' }, icon('plus', 16), 'Add Sample Note')
        ),
        el(
          'div',
          { className: 'stack-sm' },
          ...demo.notes.map((n) =>
            el(
              'div',
              { className: `card demo-note-row${n.done ? ' is-done' : ''}` },
              el(
                'button',
                {
                  type: 'button',
                  className: `demo-check-btn${n.done ? ' checked' : ''}`,
                  'aria-label': n.done ? `Mark "${n.title}" incomplete` : `Mark "${n.title}" done`,
                  onClick: () => {
                    n.done = !n.done;
                    render();
                  }
                },
                n.done ? icon('check', 14) : null
              ),
              el(
                'div',
                { className: 'stack-sm', style: { gap: '2px', flex: '1' } },
                el('strong', { style: { fontSize: '14.5px', textDecoration: n.done ? 'line-through' : 'none' } }, n.title),
                el('span', { className: 'muted', style: { fontSize: '13px' } }, n.body)
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: `btn btn-sm ${n.pinned ? 'btn-tonal' : 'btn-outline'}`,
                  onClick: () => {
                    n.pinned = !n.pinned;
                    render();
                  }
                },
                icon('pin', 14),
                n.pinned ? 'Pinned' : 'Pin'
              )
            )
          )
        )
      );
    } else {
      const steps = [
        { title: '1. Token stored on device only', detail: 'Saved in localStorage (or sessionStorage in Session-Only Mode) — never sent to Cloud Firestore.' },
        { title: '2. Read-only GET via allowlisted proxy', detail: 'Cloudflare Worker verifies your Firebase ID token and allows only read-only Canvas GET routes on hkaa.instructure.com.' },
        { title: '3. Courses, grades & deadlines synced', detail: '5 courses, 6 assignments, and teacher feedback appear cleanly in Today & Due — zero writes to Canvas.' }
      ];
      bodyNode = el(
        'div',
        { className: 'card stack-md' },
        el(
          'div',
          { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '4px' } },
            el('span', { className: 'eyebrow' }, 'INTERACTIVE SIMULATION'),
            el('h2', { className: 'heading-md' }, 'See how read-only Canvas sync works')
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              onClick: () => {
                demo.syncSimStep = demo.syncSimStep >= steps.length ? 1 : demo.syncSimStep + 1;
                render();
              }
            },
            icon('refresh', 16),
            demo.syncSimStep === 0
              ? 'Step Through Sync'
              : demo.syncSimStep >= steps.length
                ? 'Replay Simulation'
                : `Next Step (${demo.syncSimStep}/${steps.length})`
          )
        ),
        el(
          'div',
          { className: 'stack-sm' },
          ...steps.map((s, idx) => {
            const active = demo.syncSimStep >= idx + 1;
            return el(
              'div',
              { className: `card-subtle demo-sim-step${active ? ' is-active' : ''}` },
              el('span', { className: `badge ${active ? 'badge-tertiary' : 'badge-neutral'}` }, active ? icon('check', 13) : null, active ? 'Verified' : `Step ${idx + 1}`),
              el(
                'div',
                { className: 'stack-sm', style: { gap: '2px' } },
                el('strong', { style: { fontSize: '14px' } }, s.title),
                el('span', { className: 'muted', style: { fontSize: '13px' } }, s.detail)
              )
            );
          })
        )
      );
    }

    function renderDemoItemRow(it) {
      const badgeClass = it.done
        ? 'badge-tertiary'
        : it.bucket === 'overdue'
          ? 'badge-danger'
          : 'badge-secondary';
      const statusIcon = it.done ? 'check' : it.bucket === 'overdue' ? 'error' : 'due';
      const statusText = it.done ? 'Done' : it.bucket === 'overdue' ? 'Overdue' : 'Due';
      return el(
        'div',
        { className: `card demo-item-row${it.done ? ' is-done' : ''}` },
        el(
          'button',
          {
            type: 'button',
            className: `demo-check-btn${it.done ? ' checked' : ''}`,
            'aria-label': it.done ? `Mark "${it.title}" incomplete` : `Mark "${it.title}" complete`,
            onClick: () => {
              it.done = !it.done;
              render();
            }
          },
          it.done ? icon('check', 14) : null
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'demo-item-main',
            onClick: () => {
              demo.selectedItemId = it.id;
              if (demo.tab !== 'due') demo.tab = 'due';
              render();
            }
          },
          el('strong', { style: { fontSize: '14.5px', textDecoration: it.done ? 'line-through' : 'none' } }, it.title),
          el('span', { className: 'muted', style: { fontSize: '12.5px' } }, `${it.course} · ${it.dueLabel} · ${it.points}`)
        ),
        el('span', { className: `badge ${badgeClass}` }, icon(statusIcon, 13), statusText)
      );
    }

    root.replaceChildren(
      el(
        'div',
        { className: 'demo-banner', role: 'region', 'aria-label': 'Interactive demo notice' },
        el(
          'div',
          { className: 'demo-banner-inner' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
            el('span', { className: 'badge badge-tertiary' }, icon('sparkle', 13), 'Interactive Demo'),
            el('span', { style: { fontSize: '13px', fontWeight: '600' } }, 'Example secondary-school data — no account or Canvas token needed.')
          ),
          el(
            'div',
            { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
            el(
              'button',
              {
                type: 'button',
                className: 'icon-btn',
                'aria-label': 'Switch color theme',
                onClick: onToggleTheme
              },
              icon(theme === 'dark' ? 'sun' : 'moon', 18)
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-outline btn-sm', onClick: onExitDemo },
              icon('back', 15),
              'Back to Homepage'
            ),
            el(
              'button',
              { type: 'button', className: 'btn btn-primary btn-sm', onClick: onCreateAccount },
              'Create Real Account',
              icon('arrowRight', 15)
            )
          )
        )
      ),
      el(
        'main',
        { className: 'demo-main', id: 'main-content' },
        el(
          'nav',
          { className: 'demo-tab-bar', 'aria-label': 'Demo workspace tabs' },
          ...navTabs.map((t) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip${demo.tab === t.id ? ' active' : ''}`,
                'aria-current': demo.tab === t.id ? 'page' : undefined,
                onClick: () => {
                  demo.tab = t.id;
                  render();
                }
              },
              icon(t.iconName, 15),
              t.label
            )
          )
        ),
        bodyNode
      )
    );
  }

  render();
  return root;
}

function demoMetric(value, label, isAlert = false) {
  return el(
    'div',
    { className: 'pulse-metric' },
    el('strong', { style: isAlert ? { color: '#FF9EAB' } : undefined }, value),
    el('span', {}, label)
  );
}
