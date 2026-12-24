import { el, icon } from './dom.js?v=87';
import { courseColor, isItemDone } from './formatters.js?v=34';
import { markScrollReveal } from './scroll-reveal.js?v=2';

export const FOCUS_MODES = {
  focus: {
    id: 'focus',
    label: 'Focus Session',
    shortLabel: 'Focus',
    defaultMinutes: 25,
    presets: [15, 25, 45, 60],
    min: 5,
    max: 120
  },
  short: {
    id: 'short',
    label: 'Short Break',
    shortLabel: 'Short Break',
    defaultMinutes: 5,
    presets: [5, 10],
    min: 1,
    max: 30
  },
  long: {
    id: 'long',
    label: 'Long Break',
    shortLabel: 'Long Break',
    defaultMinutes: 15,
    presets: [15, 20, 30],
    min: 5,
    max: 60
  }
};

const STORAGE_PREFIX = 'duetoday_focus_v1';
const RING_RADIUS = 92;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function storageKey(uid) {
  return uid ? `${STORAGE_PREFIX}_${uid}` : STORAGE_PREFIX;
}

function todayDateKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getConfiguredMinutes(focusState) {
  if (focusState.mode === 'short') return focusState.shortBreakMinutes;
  if (focusState.mode === 'long') return focusState.longBreakMinutes;
  return focusState.focusMinutes;
}

export function defaultFocusState(nowMs = Date.now()) {
  return {
    dateKey: todayDateKey(nowMs),
    mode: 'focus',
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    totalDurationMs: 25 * 60_000,
    remainingMs: 25 * 60_000,
    endAtMs: null,
    isRunning: false,
    linkedTaskId: null,
    linkedTaskTitle: '',
    linkedCourseName: '',
    completedFocusSessionsToday: 0,
    focusedMinutesToday: 0,
    cyclePosition: 0,
    recentSessions: [],
    soundEnabled: true,
    autoStartBreak: false,
    lastCompletedEndMs: 0
  };
}

function normalizeFocusState(raw, nowMs = Date.now()) {
  const base = defaultFocusState(nowMs);
  if (!raw || typeof raw !== 'object') return base;

  const mode = FOCUS_MODES[raw.mode] ? raw.mode : 'focus';
  const focusMinutes = clampInt(raw.focusMinutes, 5, 120, 25);
  const shortBreakMinutes = clampInt(raw.shortBreakMinutes, 1, 30, 5);
  const longBreakMinutes = clampInt(raw.longBreakMinutes, 5, 60, 15);
  const configured = mode === 'short' ? shortBreakMinutes : mode === 'long' ? longBreakMinutes : focusMinutes;
  const totalDurationMs = Math.max(60_000, Number(raw.totalDurationMs) || configured * 60_000);
  const isRunning = Boolean(raw.isRunning) && Number(raw.endAtMs) > 0;
  const endAtMs = Number(raw.endAtMs) > 0 ? Number(raw.endAtMs) : null;
  const storedRemaining = Math.max(0, Math.min(totalDurationMs, Number(raw.remainingMs) ?? totalDurationMs));
  const remainingMs = isRunning && endAtMs ? Math.max(0, endAtMs - nowMs) : storedRemaining;

  const todayKey = todayDateKey(nowMs);
  const sameDay = raw.dateKey === todayKey;

  return {
    dateKey: todayKey,
    mode,
    focusMinutes,
    shortBreakMinutes,
    longBreakMinutes,
    totalDurationMs,
    remainingMs,
    endAtMs,
    isRunning,
    linkedTaskId: typeof raw.linkedTaskId === 'string' && raw.linkedTaskId ? raw.linkedTaskId : null,
    linkedTaskTitle: typeof raw.linkedTaskTitle === 'string' ? raw.linkedTaskTitle : '',
    linkedCourseName: typeof raw.linkedCourseName === 'string' ? raw.linkedCourseName : '',
    completedFocusSessionsToday: sameDay ? Math.max(0, Number(raw.completedFocusSessionsToday) || 0) : 0,
    focusedMinutesToday: sameDay ? Math.max(0, Number(raw.focusedMinutesToday) || 0) : 0,
    cyclePosition: sameDay ? clampInt(raw.cyclePosition, 0, 3, 0) : 0,
    recentSessions: sameDay && Array.isArray(raw.recentSessions) ? raw.recentSessions.slice(0, 12) : [],
    soundEnabled: raw.soundEnabled !== false,
    autoStartBreak: Boolean(raw.autoStartBreak),
    lastCompletedEndMs: Number(raw.lastCompletedEndMs) || 0
  };
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function loadFocusState(uid, nowMs = Date.now()) {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return defaultFocusState(nowMs);
    return normalizeFocusState(JSON.parse(raw), nowMs);
  } catch {
    return defaultFocusState(nowMs);
  }
}

export function saveFocusState(uid, focusState, nowMs = Date.now()) {
  const normalized = normalizeFocusState(focusState, nowMs);
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors in private browsing
  }
  return normalized;
}

export function completeFocusSessionIfDue(uid, focusState, { nowMs = Date.now(), forceComplete = false } = {}) {
  const current = normalizeFocusState(focusState, nowMs);
  if (!forceComplete) {
    if (!current.isRunning || !current.endAtMs || current.endAtMs > nowMs + 500) {
      return null;
    }
    if (current.lastCompletedEndMs === current.endAtMs) {
      return null;
    }
  }

  const completedMode = current.mode;
  const completedMinutes = Math.max(1, Math.round(current.totalDurationMs / 60_000));
  let completedCount = current.completedFocusSessionsToday;
  let focusedMinutes = current.focusedMinutesToday;
  let cyclePos = current.cyclePosition;
  let recent = current.recentSessions;

  if (completedMode === 'focus') {
    completedCount += 1;
    focusedMinutes += completedMinutes;
    cyclePos = (cyclePos + 1) % 4;
    const entry = {
      id: `f_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      durationMinutes: completedMinutes,
      taskTitle: current.linkedTaskTitle || 'Focus Session',
      courseName: current.linkedCourseName || '',
      completedAtMillis: nowMs
    };
    recent = [entry, ...recent].slice(0, 12);
  }

  const nextMode = completedMode === 'focus'
    ? (completedCount % 4 === 0 ? 'long' : 'short')
    : 'focus';

  const nextMinutes = nextMode === 'short'
    ? current.shortBreakMinutes
    : nextMode === 'long'
      ? current.longBreakMinutes
      : current.focusMinutes;

  const nextTotalMs = nextMinutes * 60_000;
  const autoStartNext = Boolean(current.autoStartBreak && nextMode !== 'focus' && !forceComplete);
  const nextEndAt = autoStartNext ? nowMs + nextTotalMs : null;

  const nextState = saveFocusState(
    uid,
    {
      ...current,
      mode: nextMode,
      totalDurationMs: nextTotalMs,
      remainingMs: nextTotalMs,
      endAtMs: nextEndAt,
      isRunning: autoStartNext,
      completedFocusSessionsToday: completedCount,
      focusedMinutesToday: focusedMinutes,
      cyclePosition: cyclePos,
      recentSessions: recent,
      lastCompletedEndMs: !forceComplete && current.endAtMs ? current.endAtMs : current.lastCompletedEndMs
    },
    nowMs
  );

  return {
    completedMode,
    completedMinutes,
    taskTitle: current.linkedTaskTitle,
    nextState
  };
}

export function formatFocusCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.ceil(Number(remainingMs || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatEndTimeClock(endAtMs) {
  if (!endAtMs) return '';
  try {
    return new Date(endAtMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function focusProgressFraction(focusState) {
  const total = Math.max(1, Number(focusState.totalDurationMs) || 1);
  const remaining = Math.max(0, Math.min(total, Number(focusState.remainingMs) || 0));
  return Math.max(0, Math.min(1, (total - remaining) / total));
}

function getStatusLineText(focusState) {
  if (focusState.isRunning && focusState.endAtMs) {
    return `Ends at ${formatEndTimeClock(focusState.endAtMs)}`;
  }
  if (focusState.remainingMs > 999 && focusState.remainingMs < focusState.totalDurationMs) {
    return 'Paused';
  }
  return 'Ready when you are';
}

export function updateFocusClockDom(focusState) {
  const clockEl = document.querySelector('[data-focus-time]');
  const endsEl = document.querySelector('[data-focus-ends]');
  const ringFgEl = document.querySelector('[data-focus-ring-fg]');
  if (!clockEl && !ringFgEl) return false;

  if (clockEl) {
    clockEl.textContent = formatFocusCountdown(focusState.remainingMs);
  }
  if (endsEl) {
    endsEl.textContent = getStatusLineText(focusState);
  }
  if (ringFgEl) {
    const offset = RING_CIRCUMFERENCE * (1 - focusProgressFraction(focusState));
    ringFgEl.setAttribute('stroke-dashoffset', offset.toFixed(2));
  }
  return true;
}

export function playFocusChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.48);
    });
    setTimeout(() => {
      try {
        ctx.close();
      } catch {
        // Ignore close failure
      }
    }, 1000);
  } catch {
    // Ignore blocked Web Audio errors on muted Safari sessions
  }
}

export function renderFocusTab(
  container,
  {
    state,
    focusState,
    shouldStagger = false,
    onSelectMode,
    onToggleRun,
    onReset,
    onSkipPhase,
    onSelectPreset,
    onAdjustMinutes,
    onLinkItem,
    onLinkNote,
    onSetCustomGoal,
    onClearGoal,
    onToggleSound,
    onToggleAutoBreak
  }
) {
  const modeMeta = FOCUS_MODES[focusState.mode] || FOCUS_MODES.focus;
  const configuredMins = getConfiguredMinutes(focusState);
  const progress = focusProgressFraction(focusState);
  const initialDashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const isMidSession = focusState.remainingMs > 999 && focusState.remainingMs < focusState.totalDurationMs;
  const toggleLabel = focusState.isRunning ? 'Pause' : isMidSession ? 'Resume' : 'Start';

  const openItems = (state.items || [])
    .filter((it) => !isItemDone(it))
    .slice(0, 10);
  const activeNotes = (state.notes || [])
    .filter((n) => !n.completed)
    .slice(0, 6);

  const ringSvg = createRingSvg(focusState.mode, initialDashOffset);

  const customInput = el('input', {
    className: 'input',
    type: 'text',
    placeholder: 'Study goal (e.g. Ch. 4 review)',
    maxlength: '120',
    'aria-label': 'Custom study goal'
  });

  const submitCustomGoal = () => {
    const val = customInput.value.trim();
    if (!val) return;
    customInput.value = '';
    onSetCustomGoal(val);
  };

  customInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCustomGoal();
    }
  });

  const reveal = (node, key) => markScrollReveal(node, key);

  const modeBadgeClass = focusState.mode === 'short'
    ? 'badge-tertiary'
    : focusState.mode === 'long'
      ? 'badge-secondary'
      : 'badge-primary';

  // Header
  container.appendChild(
    reveal(
      el(
        'div',
        { className: 'row-between', style: { alignItems: 'center' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('span', { className: 'eyebrow' }, 'DEEP WORK TIMER'),
          el('h1', { className: 'heading-lg' }, 'Focus Timer')
        ),
        el('span', { className: `badge ${modeBadgeClass}` }, modeMeta.label)
      ),
      'focus:header'
    )
  );

  // Mode segmented switcher
  container.appendChild(
    reveal(
      el(
        'div',
        {
          className: 'segmented-control',
          role: 'tablist',
          'aria-label': 'Timer mode',
          dataset: { lgSliderId: 'focus-mode-slider' }
        },
        ...Object.values(FOCUS_MODES).map((m) =>
          el(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(focusState.mode === m.id),
              className: `segment-btn${focusState.mode === m.id ? ' selected' : ''}`,
              onClick: () => onSelectMode(m.id)
            },
            m.shortLabel
          )
        )
      ),
      'focus:modes'
    )
  );

  // Hero Dial Card
  container.appendChild(
    reveal(
      el(
        'section',
        { className: `card focus-hero-card mode-${focusState.mode}`, 'aria-label': 'Countdown dial' },
        el(
          'div',
          { className: 'focus-ring-wrap' },
          ringSvg,
          el(
            'div',
            { className: 'focus-ring-center' },
            el(
              'span',
              { className: 'focus-clock mono', dataset: { focusTime: 'true' } },
              formatFocusCountdown(focusState.remainingMs)
            ),
            el(
              'span',
              {
                className: `focus-ends-label${focusState.isRunning ? ' active' : ''}`,
                dataset: { focusEnds: 'true' }
              },
              getStatusLineText(focusState)
            )
          )
        ),
        el(
          'div',
          { className: 'focus-controls' },
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn focus-side-btn',
              'aria-label': 'Reset timer',
              onClick: onReset
            },
            icon('refresh', 20)
          ),
          el(
            'button',
            {
              type: 'button',
              className: `btn focus-play-btn mode-${focusState.mode}`,
              onClick: onToggleRun
            },
            icon(focusState.isRunning ? 'pause' : 'play', 20),
            el('span', {}, toggleLabel)
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'icon-btn focus-side-btn',
              'aria-label': 'Complete and switch phase',
              onClick: onSkipPhase
            },
            icon('skip', 20)
          )
        ),
        el('div', { className: 'focus-divider' }),
        el(
          'div',
          { className: 'stack-sm', style: { width: '100%' } },
          el(
            'div',
            { className: 'row-between' },
            el('span', { className: 'muted', style: { fontSize: '12.5px', fontWeight: '600' } }, 'Duration'),
            el('span', { className: 'mono', style: { fontSize: '13px', fontWeight: '600' } }, `${configuredMins}m`)
          ),
          el(
            'div',
            { className: 'focus-duration-row' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-sm focus-step-btn mono',
                disabled: focusState.isRunning,
                'aria-label': 'Decrease duration by 5 minutes',
                onClick: () => onAdjustMinutes(-5)
              },
              '-5m'
            ),
            el(
              'div',
              { className: 'focus-preset-group' },
              ...modeMeta.presets.map((mins) =>
                el(
                  'button',
                  {
                    type: 'button',
                    className: `chip${configuredMins === mins ? ' selected' : ''}`,
                    disabled: focusState.isRunning,
                    onClick: () => onSelectPreset(mins)
                  },
                  `${mins}m`
                )
              )
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-tonal btn-sm focus-step-btn mono',
                disabled: focusState.isRunning,
                'aria-label': 'Increase duration by 5 minutes',
                onClick: () => onAdjustMinutes(5)
              },
              '+5m'
            )
          )
        )
      ),
      'focus:dial'
    )
  );

  // Focusing On (Task Linker) Card
  container.appendChild(
    reveal(
      el(
        'section',
        { className: 'card stack-md focus-goal-card', 'aria-label': 'Focus goal' },
        el(
          'div',
          { className: 'row-between' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '8px' } },
            icon('timer', 18),
            el('h2', { className: 'heading-md' }, 'Focusing On')
          ),
          focusState.linkedTaskTitle
            ? el(
                'button',
                {
                  type: 'button',
                  className: 'icon-btn',
                  'aria-label': 'Clear linked goal',
                  onClick: onClearGoal
                },
                icon('close', 18)
              )
            : null
        ),
        focusState.linkedTaskTitle
          ? el(
              'div',
              { className: 'info-callout' },
              focusState.linkedCourseName
                ? el('span', { className: 'eyebrow' }, focusState.linkedCourseName)
                : null,
              el('strong', { style: { fontSize: '15px' } }, focusState.linkedTaskTitle)
            )
          : el(
              'span',
              { className: 'muted', style: { fontSize: '13.5px' } },
              'Pick an open assignment, note, or custom study goal below (optional).'
            ),
        (openItems.length || activeNotes.length)
          ? (() => {
              const strip = el(
                'div',
                { className: 'chip-scroll', 'aria-label': 'Pick an assignment or note' },
                ...openItems.map((item) => {
                  const selected = focusState.linkedTaskId === `item:${item.docId}`;
                  return el(
                    'button',
                    {
                      type: 'button',
                      className: `chip${selected ? ' selected' : ''}`,
                      onClick: () => (selected ? onClearGoal() : onLinkItem(item))
                    },
                    el('span', {
                      className: 'course-dot',
                      style: { backgroundColor: courseColor(item.courseColorIndex ?? 0) }
                    }),
                    el('span', { className: 'focus-chip-text' }, item.title || 'Untitled assignment')
                  );
                }),
                ...activeNotes.map((note) => {
                  const selected = focusState.linkedTaskId === `note:${note.docId}`;
                  return el(
                    'button',
                    {
                      type: 'button',
                      className: `chip${selected ? ' selected' : ''}`,
                      onClick: () => (selected ? onClearGoal() : onLinkNote(note))
                    },
                    el('span', {
                      className: 'course-dot',
                      style: { backgroundColor: courseColor(note.colorIndex ?? 0) }
                    }),
                    el('span', { className: 'focus-chip-text' }, note.title || 'Note')
                  );
                })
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
          : null,
        el(
          'div',
          { className: 'row-gap focus-goal-row' },
          customInput,
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm focus-goal-set-btn',
              onClick: submitCustomGoal
            },
            'Set'
          )
        )
      ),
      'focus:goal'
    )
  );

  // Today's Focus Stats & Settings Card
  container.appendChild(
    reveal(
      el(
        'section',
        { className: 'card stack-md', 'aria-label': 'Today focus stats' },
        el('h2', { className: 'heading-md' }, "Today's Focus"),
        el(
          'div',
          { className: 'focus-stats-grid' },
          el(
            'div',
            { className: 'focus-stat-cell' },
            el('span', { className: 'focus-stat-value' }, String(focusState.completedFocusSessionsToday)),
            el('span', { className: 'focus-stat-label' }, 'Sessions')
          ),
          el(
            'div',
            { className: 'focus-stat-cell' },
            el('span', { className: 'focus-stat-value' }, `${focusState.focusedMinutesToday}m`),
            el('span', { className: 'focus-stat-label' }, 'Minutes')
          ),
          el(
            'div',
            { className: 'focus-stat-cell' },
            el(
              'div',
              { className: 'focus-cycle-dots', 'aria-label': `Cycle ${focusState.cyclePosition} of 4` },
              ...[0, 1, 2, 3].map((idx) =>
                el('span', {
                  className: `focus-cycle-dot${idx < focusState.cyclePosition ? ' filled' : ''}`
                })
              )
            ),
            el('span', { className: 'focus-stat-label' }, `Cycle (${focusState.cyclePosition}/4)`)
          )
        ),
        el('div', { className: 'focus-divider' }),
        el(
          'div',
          { className: 'switch-row' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '8px' } },
            icon('volume', 18),
            el('strong', { style: { fontSize: '14.5px' } }, 'Completion chime')
          ),
          el('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': String(focusState.soundEnabled),
            'aria-label': 'Completion chime',
            className: `switch${focusState.soundEnabled ? ' on' : ''}`,
            onClick: (e) => {
              const btn = e.currentTarget;
              const nextVal = !focusState.soundEnabled;
              const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              if (!btn || reduced) {
                onToggleSound(nextVal);
                return;
              }
              if (btn.dataset.switching === '1') return;
              btn.dataset.switching = '1';
              btn.classList.toggle('on', nextVal);
              btn.setAttribute('aria-checked', String(nextVal));
              window.setTimeout(() => {
                btn.dataset.switching = '0';
                onToggleSound(nextVal);
              }, 280);
            }
          })
        ),
        el(
          'div',
          { className: 'switch-row' },
          el('strong', { style: { fontSize: '14.5px' } }, 'Auto-start breaks'),
          el('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': String(focusState.autoStartBreak),
            'aria-label': 'Auto-start breaks',
            className: `switch${focusState.autoStartBreak ? ' on' : ''}`,
            onClick: (e) => {
              const btn = e.currentTarget;
              const nextVal = !focusState.autoStartBreak;
              const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              if (!btn || reduced) {
                onToggleAutoBreak(nextVal);
                return;
              }
              if (btn.dataset.switching === '1') return;
              btn.dataset.switching = '1';
              btn.classList.toggle('on', nextVal);
              btn.setAttribute('aria-checked', String(nextVal));
              window.setTimeout(() => {
                btn.dataset.switching = '0';
                onToggleAutoBreak(nextVal);
              }, 280);
            }
          })
        )
      ),
      'focus:stats'
    )
  );

  // Recent Completed Sessions Today
  if (focusState.recentSessions && focusState.recentSessions.length) {
    container.appendChild(
      reveal(
        el('h2', { className: 'heading-md', style: { marginTop: '4px' } }, 'Completed Today'),
        'focus:completed-header'
      )
    );
    container.appendChild(
      el(
        'div',
        { className: 'stack-sm' },
        ...focusState.recentSessions.map((entry, idx) =>
          reveal(renderCompletedEntryCard(entry), `focus:session:${entry.completedAtMillis || idx}`)
        )
      )
    );
  }
}

function renderCompletedEntryCard(entry) {
  const timeText = formatEndTimeClock(entry.completedAtMillis);
  const meta = entry.courseName ? `${entry.courseName} • ${timeText}` : timeText;
  return el(
    'div',
    { className: 'item-card', style: { cursor: 'default', alignItems: 'center' } },
    el('span', { style: { color: 'var(--tertiary)', display: 'flex' } }, icon('check', 18)),
    el(
      'div',
      { className: 'item-body' },
      el('strong', { className: 'item-title' }, entry.taskTitle || 'Focus Session'),
      el('span', { className: 'item-meta' }, meta)
    ),
    el('span', { className: 'badge badge-primary mono' }, `${entry.durationMinutes}m`)
  );
}

function createRingSvg(mode, dashOffset) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 220 220');
  svg.setAttribute('class', `focus-ring-svg mode-${mode}`);
  svg.setAttribute('aria-hidden', 'true');

  const track = document.createElementNS(SVG_NS, 'circle');
  track.setAttribute('cx', '110');
  track.setAttribute('cy', '110');
  track.setAttribute('r', String(RING_RADIUS));
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke-width', '12');
  track.setAttribute('class', 'focus-ring-track');

  const fg = document.createElementNS(SVG_NS, 'circle');
  fg.setAttribute('cx', '110');
  fg.setAttribute('cy', '110');
  fg.setAttribute('r', String(RING_RADIUS));
  fg.setAttribute('fill', 'none');
  fg.setAttribute('stroke-width', '12');
  fg.setAttribute('stroke-linecap', 'round');
  fg.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
  fg.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
  fg.setAttribute('transform', 'rotate(-90 110 110)');
  fg.setAttribute('class', 'focus-ring-fg');
  fg.dataset.focusRingFg = 'true';

  svg.appendChild(track);
  svg.appendChild(fg);
  return svg;
}
