/**
 * Faithful JavaScript port of Android DueToday Widget Studio:
 * - WidgetStyleConfig.kt
 * - WidgetLivePreview.kt
 * - WidgetCustomizerPanel.kt
 * - WidgetStudioScreen.kt
 *
 * Includes all 6 interactive widgets, 5 wallpaper backdrops, 4 grid sizes,
 * 6 Samsung One UI presets, 7 surface theme modes, 10 accents, 0-100% opacity slider,
 * corner radii, border styles, density, text scales, bidirectional grade-exclusion sync,
 * Sync Style to All, localStorage persistence, and an honest note regarding OS Home Screen pinning.
 */
import { el, icon } from './dom.js?v=86';
import {
  courseColor,
  currentIsoDayOfWeek,
  evaluateClassStatusToday,
  formatCountdownBadge,
  formatCourseGrade,
  formatTimeRange,
  fullDayLabel,
  isDueTodayCalendarDay,
  isItemDone,
  isItemOverdue,
  isWithinThisWeek
} from './formatters.js?v=33';
import { formatFocusCountdown } from './focus-tab.js?v=6';

const WIDGET_CONFIG_STORAGE_PREFIX = 'duetoday_widget_studio_v1_';

export const WIDGET_KINDS = [
  {
    id: 'today_overview',
    label: 'Today Pulse',
    sizeLabel: '4×2',
    defaultGrid: '4x2',
    description: 'At-a-glance classes, due today, overdue, and daily progress.'
  },
  {
    id: 'class_schedule',
    label: 'Class Timetable',
    sizeLabel: '4×2',
    defaultGrid: '4x2',
    description: 'Today’s live class periods with rooms and status chips.'
  },
  {
    id: 'deadlines_list',
    label: 'Deadlines Checklist',
    sizeLabel: '4×3',
    defaultGrid: '4x3',
    description: 'Interactive assignments & quizzes checklist right on your screen.'
  },
  {
    id: 'focus_timer',
    label: 'Focus Timer',
    sizeLabel: '4×1',
    defaultGrid: '4x1',
    description: 'Pomodoro countdown with play, pause, reset, and session count.'
  },
  {
    id: 'pinned_notes',
    label: 'Notes & To-Dos',
    sizeLabel: '2×2',
    defaultGrid: '2x2',
    description: 'Pinned study reminders and personal checklist items.'
  },
  {
    id: 'grades_pulse',
    label: 'Grades Pulse',
    sizeLabel: '4×2',
    defaultGrid: '4x2',
    description: 'Overall average and per-course Canvas grades with exclusion toggles.'
  }
];

export const WIDGET_WALLPAPERS = [
  { id: 'obsidian', label: 'Obsidian', bg: 'linear-gradient(135deg, #0D111C 0%, #172136 52%, #1D2B45 100%)', isDark: true },
  { id: 'amoled', label: 'AMOLED', bg: 'linear-gradient(160deg, #000000 0%, #090C12 100%)', isDark: true },
  { id: 'daylight', label: 'Daylight', bg: 'linear-gradient(135deg, #DCEBFF 0%, #EEF4FF 48%, #FCE9DF 100%)', isDark: false },
  { id: 'galaxy', label: 'Galaxy', bg: 'linear-gradient(135deg, #1B1145 0%, #2D2A78 48%, #0E6E8A 100%)', isDark: true },
  { id: 'dusk', label: 'Dusk', bg: 'linear-gradient(135deg, #311B3D 0%, #7C3650 52%, #D47A53 100%)', isDark: true }
];

export const WIDGET_GRID_SIZES = [
  { id: '4x1', label: '4×1', maxWidth: '340px', minHeight: '94px' },
  { id: '2x2', label: '2×2', maxWidth: '214px', minHeight: '188px' },
  { id: '4x2', label: '4×2', maxWidth: '340px', minHeight: '188px' },
  { id: '4x3', label: '4×3', maxWidth: '340px', minHeight: '264px' }
];

export const WIDGET_THEME_MODES = [
  { id: 'samsung_glass', label: 'Samsung Glass' },
  { id: 'liquid_frost', label: 'Liquid Frost' },
  { id: 'amoled_black', label: 'AMOLED Pure' },
  { id: 'soft_light', label: 'Soft Light' },
  { id: 'midnight_ink', label: 'Midnight Ink' },
  { id: 'tinted_surface', label: 'Tinted Glass' },
  { id: 'clear_minimal', label: 'Clear Minimal' }
];

export const WIDGET_ACCENT_SWATCHES = [
  { id: 'ocean', label: 'Ocean', hex: '#2B5CE6' },
  { id: 'violet', label: 'Violet', hex: '#7C3AED' },
  { id: 'emerald', label: 'Emerald', hex: '#0F9D7A' },
  { id: 'coral', label: 'Coral', hex: '#E15A3A' },
  { id: 'amber', label: 'Amber', hex: '#D97706' },
  { id: 'rose', label: 'Rose', hex: '#DB2777' },
  { id: 'cyan', label: 'Cyan', hex: '#0891B2' },
  { id: 'indigo', label: 'Indigo', hex: '#4F46E5' },
  { id: 'teal', label: 'Teal', hex: '#0D9488' },
  { id: 'slate', label: 'Slate', hex: '#475569' }
];

export const WIDGET_PRESETS = [
  {
    id: 'samsung_glass',
    label: 'Samsung Glass',
    patch: { themeMode: 'samsung_glass', opacity: 82, cornerRadius: 24, borderStyle: 'glass_glow', density: 'balanced', textScale: 'normal' }
  },
  {
    id: 'liquid_frost',
    label: 'Liquid Frost',
    patch: { themeMode: 'liquid_frost', opacity: 64, cornerRadius: 30, borderStyle: 'glass_glow', density: 'comfy', textScale: 'normal' }
  },
  {
    id: 'amoled_pure',
    label: 'AMOLED Pure',
    patch: { themeMode: 'amoled_black', opacity: 96, cornerRadius: 24, borderStyle: 'hairline', density: 'balanced', textScale: 'normal', matchDarkMode: true }
  },
  {
    id: 'soft_daylight',
    label: 'Soft Daylight',
    patch: { themeMode: 'soft_light', opacity: 92, cornerRadius: 24, borderStyle: 'hairline', density: 'balanced', textScale: 'normal', matchDarkMode: false }
  },
  {
    id: 'obsidian_pro',
    label: 'Obsidian Pro',
    patch: { themeMode: 'midnight_ink', opacity: 88, cornerRadius: 18, borderStyle: 'hairline', density: 'compact', textScale: 'small' }
  },
  {
    id: 'minimal_clear',
    label: 'Minimal Clear',
    patch: { themeMode: 'clear_minimal', opacity: 24, cornerRadius: 24, borderStyle: 'none', density: 'balanced', textScale: 'normal' }
  }
];

export function buildDefaultWidgetConfig(kindId = 'today_overview') {
  return {
    kind: kindId,
    themeMode: 'samsung_glass',
    accentHex: '#2B5CE6',
    opacity: 82,
    matchDarkMode: true,
    cornerRadius: 24,
    borderStyle: 'glass_glow', // none | hairline | glass_glow
    density: 'balanced', // compact | balanced | comfy
    textScale: 'normal', // small | normal | large
    showHeader: true,
    showQuickActions: true,
    showBadges: true,
    // Widget-specific options
    deadlinesFilter: 'open', // open | today | overdue | all
    deadlinesCourseId: '',
    showFinishedClasses: true,
    showTomorrowWhenEmpty: true,
    notesFilter: 'pinned_first', // pinned_first | reminders | open
    showOverallAverage: true,
    showPercentage: true
  };
}

export function normalizeWidgetConfig(raw, kindId = 'today_overview') {
  const base = buildDefaultWidgetConfig(kindId);
  if (!raw || typeof raw !== 'object') return base;
  const opacity = Math.max(0, Math.min(100, Math.round(Number(raw.opacity ?? base.opacity))));
  const cornerRadius = [12, 18, 24, 30].includes(Number(raw.cornerRadius)) ? Number(raw.cornerRadius) : base.cornerRadius;
  return {
    ...base,
    ...raw,
    kind: kindId,
    opacity,
    cornerRadius
  };
}

export function applyWidgetPreset(config, presetId) {
  const preset = WIDGET_PRESETS.find((p) => p.id === presetId);
  if (!preset) return config;
  return normalizeWidgetConfig({ ...config, ...preset.patch }, config.kind);
}

export function loadAllWidgetConfigs(uid) {
  const key = `${WIDGET_CONFIG_STORAGE_PREFIX}${uid || 'local'}`;
  const out = {};
  let parsed = null;
  try {
    const raw = localStorage.getItem(key);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  for (const k of WIDGET_KINDS) {
    out[k.id] = normalizeWidgetConfig(parsed?.[k.id], k.id);
  }
  return out;
}

export function saveAllWidgetConfigs(uid, configsByKind) {
  const key = `${WIDGET_CONFIG_STORAGE_PREFIX}${uid || 'local'}`;
  try {
    localStorage.setItem(key, JSON.stringify(configsByKind));
  } catch {
    // Ignore quota issues
  }
  return configsByKind;
}

/**
 * Pure computation matching Android `WidgetDataSnapshot` / `GradeExclusionTest.kt`:
 * filters excluded grade course IDs and computes overall GPA/average percentage.
 */
export function computeWidgetGradesPulse(courses = [], excludedGradeCourseIds = new Set()) {
  const excludedSet = excludedGradeCourseIds instanceof Set
    ? excludedGradeCourseIds
    : new Set(Array.from(excludedGradeCourseIds || []).map(String));

  const included = [];
  let sum = 0;
  let scoreCount = 0;

  for (const c of courses || []) {
    const cid = String(c.courseId ?? c.docId ?? '').trim();
    if (!cid || excludedSet.has(cid)) continue;
    const score = Number(c.currentScore);
    const hasScore = Number.isFinite(score) && score >= 0;
    const gradeText = formatCourseGrade(c);
    if (!gradeText && !hasScore) continue;
    if (hasScore) {
      sum += score;
      scoreCount += 1;
    }
    included.push({
      courseId: cid,
      name: c.name || c.courseCode || 'Course',
      courseCode: c.courseCode || '',
      colorIndex: c.colorIndex ?? 0,
      currentScore: hasScore ? score : null,
      currentGrade: c.currentGrade || '',
      gradeLabel: gradeText || `${score.toFixed(1)}%`
    });
  }

  return {
    courses: included,
    overallAverage: scoreCount > 0 ? Math.round((sum / scoreCount) * 10) / 10 : null,
    countedCount: included.length
  };
}

function hexToRgb(hex) {
  const clean = String(hex || '#2B5CE6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function resolveWidgetSurfaceStyle(cfg, previewDark) {
  const alpha = Math.max(0, Math.min(1, cfg.opacity / 100));
  const useDark = cfg.themeMode === 'soft_light'
    ? false
    : cfg.themeMode === 'amoled_black' || cfg.themeMode === 'midnight_ink'
      ? true
      : cfg.matchDarkMode
        ? previewDark
        : false;
  const rgb = hexToRgb(cfg.accentHex);

  let bg = '';
  if (cfg.themeMode === 'amoled_black') {
    bg = `rgba(4, 6, 10, ${Math.max(0.1, alpha).toFixed(2)})`;
  } else if (cfg.themeMode === 'midnight_ink') {
    bg = `rgba(17, 24, 39, ${alpha.toFixed(2)})`;
  } else if (cfg.themeMode === 'soft_light') {
    bg = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  } else if (cfg.themeMode === 'tinted_surface') {
    bg = useDark
      ? `linear-gradient(145deg, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha * 0.34).toFixed(2)}), rgba(14, 18, 28, ${(alpha * 0.92).toFixed(2)}))`
      : `linear-gradient(145deg, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha * 0.16).toFixed(2)}), rgba(255, 255, 255, ${(alpha * 0.92).toFixed(2)}))`;
  } else if (cfg.themeMode === 'clear_minimal') {
    bg = useDark
      ? `rgba(12, 16, 26, ${(alpha * 0.6).toFixed(2)})`
      : `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(2)})`;
  } else {
    // samsung_glass & liquid_frost
    bg = useDark
      ? `rgba(20, 26, 40, ${alpha.toFixed(2)})`
      : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
  }

  const text = useDark ? '#F3F6FD' : '#111827';
  const muted = useDark ? 'rgba(226, 232, 240, 0.74)' : 'rgba(55, 65, 81, 0.78)';
  const pillBg = useDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.06)';
  let border = 'none';
  if (cfg.borderStyle === 'hairline') {
    border = useDark ? '1px solid rgba(255,255,255,0.16)' : '1px solid rgba(15,23,42,0.12)';
  } else if (cfg.borderStyle === 'glass_glow') {
    border = `1px solid rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${useDark ? '0.46' : '0.32'})`;
  }

  const pad = cfg.density === 'compact' ? '11px' : cfg.density === 'comfy' ? '17px' : '14px';
  const fontScale = cfg.textScale === 'small' ? '0.91' : cfg.textScale === 'large' ? '1.08' : '1';
  const shadow = cfg.borderStyle === 'glass_glow'
    ? `0 12px 32px rgba(0,0,0,${useDark ? '0.38' : '0.16'}), inset 0 1px 0 rgba(255,255,255,${useDark ? '0.18' : '0.68'})`
    : `0 10px 26px rgba(0,0,0,${useDark ? '0.30' : '0.12'})`;

  return { bg, text, muted, pillBg, border, pad, fontScale, shadow, useDark, accent: cfg.accentHex, rgb };
}

let lastWidgetStudioState = {
  selectedKind: WIDGET_KINDS[0].id,
  wallpaperId: null,
  previewDark: null,
  gridSizeId: WIDGET_KINDS[0].defaultGrid
};

/**
 * Renders the full-screen Android-faithful Widget Studio overlay.
 */
export function renderWidgetStudioScreen({
  uid,
  courses = [],
  classes = [],
  items = [],
  notes = [],
  focusState,
  excludedGradeCourseIds = new Set(),
  appTheme = 'light',
  onBack,
  onToggleItemDone,
  onToggleNoteDone,
  onToggleFocusRun,
  onResetFocus,
  onToggleCourseGradeExcluded,
  onToast
}) {
  let configs = loadAllWidgetConfigs(uid);
  let selectedKind = lastWidgetStudioState.selectedKind || WIDGET_KINDS[0].id;
  let wallpaperId = lastWidgetStudioState.wallpaperId || (appTheme === 'dark' ? 'obsidian' : 'daylight');
  let previewDark = lastWidgetStudioState.previewDark != null ? lastWidgetStudioState.previewDark : appTheme === 'dark';
  let gridSizeId = lastWidgetStudioState.gridSizeId || WIDGET_KINDS[0].defaultGrid;

  const syncStudioSession = () => {
    lastWidgetStudioState = { selectedKind, wallpaperId, previewDark, gridSizeId };
  };

  const root = el('div', {
    className: 'widget-studio-overlay',
    role: 'dialog',
    'aria-label': 'Samsung & Home Widget Studio'
  });

  const scrollWrap = el('div', { className: 'widget-studio-scroll' });
  const contentWrap = el('div', { className: 'widget-studio-inner stack-lg' });
  scrollWrap.appendChild(contentWrap);
  root.appendChild(scrollWrap);

  const persistAndRender = () => {
    saveAllWidgetConfigs(uid, configs);
    draw();
  };

  const updateCurrent = (patch) => {
    configs[selectedKind] = normalizeWidgetConfig({ ...configs[selectedKind], ...patch }, selectedKind);
    persistAndRender();
  };

  const renderWidgetPreviewCard = (cfg, gridMeta) => {
    const s = resolveWidgetSurfaceStyle(cfg, previewDark);
    const nowMs = Date.now();
    const todayIso = currentIsoDayOfWeek(nowMs);
    const card = el('div', {
      className: 'ws-widget-card',
      style: {
        width: '100%',
        maxWidth: gridMeta.maxWidth,
        minHeight: gridMeta.minHeight,
        borderRadius: `${cfg.cornerRadius}px`,
        background: s.bg,
        border: s.border,
        padding: s.pad,
        color: s.text,
        boxShadow: s.shadow,
        backdropFilter: 'blur(20px) saturate(165%)',
        webkitBackdropFilter: 'blur(20px) saturate(165%)',
        fontSize: `calc(13px * ${s.fontScale})`
      }
    });

    const kindMeta = WIDGET_KINDS.find((k) => k.id === cfg.kind) || WIDGET_KINDS[0];

    if (cfg.showHeader && cfg.kind !== 'focus_timer') {
      card.appendChild(
        el(
          'div',
          { className: 'ws-w-header' },
          el(
            'div',
            { className: 'row-gap', style: { gap: '6px' } },
            el('span', { className: 'ws-w-dot', style: { backgroundColor: s.accent } }),
            el('strong', { style: { fontSize: '0.96em', letterSpacing: '-0.01em' } }, kindMeta.label)
          ),
          cfg.showQuickActions
            ? el('span', { className: 'ws-w-pill mono', style: { background: s.pillBg, color: s.muted } }, gridMeta.label)
            : null
        )
      );
    }

    if (cfg.kind === 'today_overview') {
      const todayClasses = classes.filter((c) => Number(c.dayOfWeek) === todayIso);
      const overdue = items.filter((it) => isItemOverdue(it, nowMs));
      const dueToday = items.filter((it) => !isItemDone(it) && !isItemOverdue(it, nowMs) && isDueTodayCalendarDay(it.dueAtMillis, nowMs));
      const doneToday = items.filter((it) => isItemDone(it) && isDueTodayCalendarDay(it.dueAtMillis, nowMs));
      const thisWeek = items.filter((it) => !isItemDone(it) && isWithinThisWeek(it.dueAtMillis, nowMs));
      const totalToday = dueToday.length + doneToday.length;
      const pct = totalToday > 0 ? Math.round((doneToday.length / totalToday) * 100) : 100;

      const metric = (val, lbl, alert = false) =>
        el(
          'div',
          { className: 'ws-w-metric', style: { background: s.pillBg } },
          el('strong', { className: 'mono', style: { fontSize: '1.35em', color: alert ? '#F87171' : s.text } }, String(val)),
          el('span', { style: { fontSize: '0.78em', color: s.muted } }, lbl)
        );

      card.appendChild(
        el(
          'div',
          { className: 'ws-w-metrics-grid' },
          metric(todayClasses.length, 'Classes'),
          metric(dueToday.length, 'Due'),
          metric(overdue.length, 'Overdue', overdue.length > 0),
          metric(thisWeek.length, 'Week')
        )
      );
      card.appendChild(
        el(
          'div',
          { className: 'ws-w-progress-wrap' },
          el(
            'div',
            { className: 'row-between', style: { fontSize: '0.8em', color: s.muted } },
            el('span', {}, totalToday > 0 ? `${doneToday.length}/${totalToday} completed today` : 'All clear today'),
            el('span', { className: 'mono' }, `${pct}%`)
          ),
          el(
            'div',
            { className: 'ws-w-progress-track', style: { background: s.pillBg } },
            el('div', { className: 'ws-w-progress-fill', style: { width: `${pct}%`, backgroundColor: s.accent } })
          )
        )
      );
    } else if (cfg.kind === 'class_schedule') {
      let dayIso = todayIso;
      let list = classes.filter((c) => Number(c.dayOfWeek) === dayIso);
      if (!cfg.showFinishedClasses) {
        const nowMin = new Date(nowMs).getHours() * 60 + new Date(nowMs).getMinutes();
        list = list.filter((c) => Number(c.endMinuteOfDay) >= nowMin);
      }
      let showingTomorrow = false;
      if (!list.length && cfg.showTomorrowWhenEmpty) {
        dayIso = (todayIso % 7) + 1;
        list = classes.filter((c) => Number(c.dayOfWeek) === dayIso);
        showingTomorrow = true;
      }
      if (showingTomorrow) {
        card.appendChild(
          el('div', { style: { fontSize: '0.78em', color: s.muted, marginBottom: '4px' } }, `Tomorrow · ${fullDayLabel(dayIso)}`)
        );
      }
      if (!list.length) {
        card.appendChild(el('div', { className: 'ws-w-empty', style: { color: s.muted } }, 'No classes scheduled.'));
      } else {
        const rows = el('div', { className: 'ws-w-list' });
        for (const cls of list.slice(0, 4)) {
          const st = !showingTomorrow ? evaluateClassStatusToday(cls.startMinuteOfDay, cls.endMinuteOfDay) : null;
          rows.appendChild(
            el(
              'div',
              { className: 'ws-w-row', style: { background: s.pillBg } },
              el('span', { className: 'ws-w-bar', style: { backgroundColor: courseColor(cls.colorIndex) } }),
              el(
                'div',
                { className: 'ws-w-row-body' },
                el('strong', { className: 'ws-w-row-title' }, cls.className),
                el('span', { style: { fontSize: '0.8em', color: s.muted } }, `${formatTimeRange(cls.startMinuteOfDay, cls.endMinuteOfDay)}${cls.location ? ` · ${cls.location}` : ''}`)
              ),
              cfg.showBadges && st
                ? el('span', { className: 'ws-w-pill mono', style: { background: `rgba(${s.rgb.r},${s.rgb.g},${s.rgb.b},0.22)`, color: s.text } }, st.label)
                : null
            )
          );
        }
        card.appendChild(rows);
      }
    } else if (cfg.kind === 'deadlines_list') {
      let list = (items || []).filter((it) => {
        if (cfg.deadlinesCourseId && String(it.courseId ?? '') !== String(cfg.deadlinesCourseId)) return false;
        const done = isItemDone(it);
        if (cfg.deadlinesFilter === 'open') return !done;
        if (cfg.deadlinesFilter === 'today') return !done && isDueTodayCalendarDay(it.dueAtMillis, nowMs);
        if (cfg.deadlinesFilter === 'overdue') return isItemOverdue(it, nowMs);
        return true;
      });
      if (!list.length) {
        card.appendChild(el('div', { className: 'ws-w-empty', style: { color: s.muted } }, 'No matching deadlines right now.'));
      } else {
        const rows = el('div', { className: 'ws-w-list' });
        for (const it of list.slice(0, 5)) {
          const done = isItemDone(it);
          const badge = formatCountdownBadge(it.dueAtMillis, Boolean(it.isAllDay), done, nowMs);
          rows.appendChild(
            el(
              'button',
              {
                type: 'button',
                className: `ws-w-row ws-w-row-btn${done ? ' is-done' : ''}`,
                style: { background: s.pillBg, color: s.text },
                onClick: () => {
                  if (typeof onToggleItemDone === 'function') {
                    onToggleItemDone(it);
                  }
                }
              },
              el('span', { className: 'ws-w-check', style: { borderColor: done ? s.accent : s.muted, background: done ? s.accent : 'transparent' } }, done ? icon('check', 11) : null),
              el(
                'div',
                { className: 'ws-w-row-body' },
                el('strong', { className: 'ws-w-row-title' }, it.title),
                el('span', { style: { fontSize: '0.78em', color: s.muted } }, it.courseName || 'Canvas')
              ),
              cfg.showBadges
                ? el('span', { className: 'ws-w-pill mono', style: { background: 'rgba(0,0,0,0.16)', color: s.text } }, badge)
                : null
            )
          );
        }
        card.appendChild(rows);
      }
    } else if (cfg.kind === 'focus_timer') {
      const f = focusState || { mode: 'focus', remainingMs: 25 * 60_000, isRunning: false, completedFocusSessionsToday: 0, linkedTaskTitle: '' };
      card.appendChild(
        el(
          'div',
          { className: 'ws-w-focus-row' },
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px', minWidth: '0', flex: '1' } },
            el('span', { style: { fontSize: '0.76em', color: s.muted, textTransform: 'uppercase', letterSpacing: '0.06em' } }, f.mode === 'short' ? 'Short Break' : f.mode === 'long' ? 'Long Break' : 'Focus Timer'),
            el('strong', { className: 'mono', style: { fontSize: '1.9em', lineHeight: '1.1' } }, formatFocusCountdown(f.remainingMs)),
            el('span', { style: { fontSize: '0.78em', color: s.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, f.linkedTaskTitle || `${f.completedFocusSessionsToday || 0} sessions today`)
          ),
          cfg.showQuickActions
            ? el(
                'div',
                { className: 'row-gap', style: { gap: '6px' } },
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'ws-w-icon-btn',
                    'aria-label': 'Reset focus timer',
                    style: { background: s.pillBg, color: s.text },
                    onClick: () => onResetFocus && onResetFocus()
                  },
                  icon('refresh', 16)
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'ws-w-icon-btn',
                    'aria-label': f.isRunning ? 'Pause focus timer' : 'Start focus timer',
                    style: { background: s.accent, color: '#fff' },
                    onClick: () => onToggleFocusRun && onToggleFocusRun()
                  },
                  icon(f.isRunning ? 'pause' : 'play', 16)
                )
              )
            : null
        )
      );
    } else if (cfg.kind === 'pinned_notes') {
      let list = (notes || []).filter((n) => !n.completed);
      if (cfg.notesFilter === 'reminders') {
        list = list.filter((n) => n.remindAtMillis != null || n.reminderRecurrence === 'DAILY');
      } else if (cfg.notesFilter === 'pinned_first') {
        list = [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
      }
      if (!list.length) {
        card.appendChild(el('div', { className: 'ws-w-empty', style: { color: s.muted } }, 'No active notes to show.'));
      } else {
        const rows = el('div', { className: 'ws-w-list' });
        for (const n of list.slice(0, 4)) {
          rows.appendChild(
            el(
              'button',
              {
                type: 'button',
                className: 'ws-w-row ws-w-row-btn',
                style: { background: s.pillBg, color: s.text },
                onClick: () => onToggleNoteDone && onToggleNoteDone(n)
              },
              el('span', { className: 'ws-w-dot', style: { backgroundColor: courseColor(n.colorIndex) } }),
              el(
                'div',
                { className: 'ws-w-row-body' },
                el('strong', { className: 'ws-w-row-title' }, n.title),
                n.pinned && cfg.showBadges
                  ? el('span', { style: { fontSize: '0.74em', color: s.accent } }, 'Pinned')
                  : null
              )
            )
          );
        }
        card.appendChild(rows);
      }
    } else if (cfg.kind === 'grades_pulse') {
      const pulse = computeWidgetGradesPulse(courses, excludedGradeCourseIds);
      if (cfg.showOverallAverage) {
        card.appendChild(
          el(
            'div',
            { className: 'ws-w-grade-hero', style: { background: s.pillBg } },
            el('span', { style: { fontSize: '0.8em', color: s.muted } }, `Overall Average (${pulse.countedCount} ${pulse.countedCount === 1 ? 'class' : 'classes'})`),
            el('strong', { className: 'mono', style: { fontSize: '1.35em', color: s.accent } }, pulse.overallAverage != null ? `${pulse.overallAverage.toFixed(1)}%` : '—')
          )
        );
      }
      if (!pulse.courses.length) {
        card.appendChild(el('div', { className: 'ws-w-empty', style: { color: s.muted } }, 'No graded classes included.'));
      } else {
        const rows = el('div', { className: 'ws-w-list' });
        for (const c of pulse.courses.slice(0, 4)) {
          const val = cfg.showPercentage && c.currentScore != null
            ? `${c.currentScore.toFixed(1)}%`
            : c.currentGrade || c.gradeLabel;
          rows.appendChild(
            el(
              'div',
              { className: 'ws-w-row', style: { background: s.pillBg } },
              el('span', { className: 'ws-w-dot', style: { backgroundColor: courseColor(c.colorIndex) } }),
              el('strong', { className: 'ws-w-row-title', style: { flex: '1' } }, c.name),
              el('span', { className: 'ws-w-pill mono', style: { background: `rgba(${s.rgb.r},${s.rgb.g},${s.rgb.b},0.22)`, color: s.text } }, val)
            )
          );
        }
        card.appendChild(rows);
      }
    }

    return card;
  };

  function draw() {
    syncStudioSession();
    contentWrap.replaceChildren();
    const cfg = configs[selectedKind] || buildDefaultWidgetConfig(selectedKind);
    const kindMeta = WIDGET_KINDS.find((k) => k.id === selectedKind) || WIDGET_KINDS[0];
    const wp = WIDGET_WALLPAPERS.find((w) => w.id === wallpaperId) || WIDGET_WALLPAPERS[0];
    const gridMeta = WIDGET_GRID_SIZES.find((g) => g.id === gridSizeId) || WIDGET_GRID_SIZES[2];

    // Header
    contentWrap.appendChild(
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
        el(
          'div',
          { className: 'row-gap', style: { gap: '10px' } },
          el(
            'button',
            { type: 'button', className: 'icon-btn', 'aria-label': 'Back from Widget Studio', onClick: onBack },
            icon('back', 20)
          ),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '2px' } },
            el('span', { className: 'eyebrow' }, 'WIDGET STUDIO'),
            el('h1', { className: 'heading-lg' }, 'Samsung & Home Widgets')
          )
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '8px', flexWrap: 'wrap' } },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-tonal btn-sm',
              onClick: () => {
                persistAndRender();
                if (onToast) onToast('All 6 live widget previews refreshed');
              }
            },
            icon('refresh', 15),
            'Refresh All'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                const styleKeys = ['themeMode', 'accentHex', 'opacity', 'matchDarkMode', 'cornerRadius', 'borderStyle', 'density', 'textScale', 'showHeader', 'showQuickActions', 'showBadges'];
                const next = { ...configs };
                for (const k of WIDGET_KINDS) {
                  const patched = { ...next[k.id] };
                  for (const sk of styleKeys) patched[sk] = cfg[sk];
                  next[k.id] = normalizeWidgetConfig(patched, k.id);
                }
                configs = next;
                persistAndRender();
                if (onToast) onToast('Synced this style to all 6 widgets');
              }
            },
            'Sync Style to All'
          )
        )
      )
    );

    // 6-Widget selector strip
    contentWrap.appendChild(
      el(
        'div',
        { className: 'chip-scroll', role: 'tablist', 'aria-label': 'Choose widget type' },
        ...WIDGET_KINDS.map((k) =>
          el(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(k.id === selectedKind),
              className: `chip${k.id === selectedKind ? ' selected' : ''}`,
              onClick: () => {
                selectedKind = k.id;
                gridSizeId = k.defaultGrid;
                draw();
              }
            },
            el('span', {}, k.label),
            el('span', { className: 'muted mono', style: { fontSize: '11px' } }, k.sizeLabel)
          )
        )
      )
    );

    // Responsive 2-column studio grid (Preview Canvas + Customizer Panel)
    const studioGrid = el('div', { className: 'ws-studio-grid' });

    // Left: Interactive Live Preview Canvas
    const previewCard = el(
      'section',
      { className: 'card stack-md ws-preview-panel', 'aria-label': 'Live widget preview' },
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '8px' } },
        el(
          'div',
          { className: 'stack-sm', style: { gap: '2px' } },
          el('h2', { className: 'heading-md' }, kindMeta.label),
          el('span', { className: 'muted', style: { fontSize: '13px' } }, kindMeta.description)
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            onClick: () => {
              previewDark = !previewDark;
              draw();
            }
          },
          icon(previewDark ? 'sun' : 'moon', 15),
          previewDark ? 'Dark Preview' : 'Light Preview'
        )
      ),
      el(
        'div',
        {
          className: 'ws-wallpaper-stage',
          style: { background: wp.bg }
        },
        renderWidgetPreviewCard(cfg, gridMeta)
      ),
      el(
        'div',
        { className: 'row-between', style: { flexWrap: 'wrap', gap: '10px' } },
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...WIDGET_WALLPAPERS.map((w) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip${w.id === wallpaperId ? ' selected' : ''}`,
                onClick: () => {
                  wallpaperId = w.id;
                  previewDark = w.isDark;
                  draw();
                }
              },
              w.label
            )
          )
        ),
        el(
          'div',
          { className: 'row-gap', style: { gap: '4px' } },
          ...WIDGET_GRID_SIZES.map((g) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip mono${g.id === gridSizeId ? ' selected' : ''}`,
                onClick: () => {
                  gridSizeId = g.id;
                  draw();
                }
              },
              g.label
            )
          )
        )
      ),
      el(
        'div',
        { className: 'info-callout' },
        el('strong', {}, 'Web & Android Home Screen Note'),
        el(
          'span',
          { className: 'muted' },
          'Pinning live widgets to the OS Home Screen is an Android-native capability (Glance/AppWidget). Here on the web, you can customize all 6 widget styles, interact with live previews backed by your real planner data, and save your configuration across reloads.'
        )
      )
    );

    // Right: Customizer Panel
    const opacityInput = el('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '1',
      value: String(cfg.opacity),
      className: 'ws-opacity-slider',
      'aria-label': 'Widget background opacity',
      onInput: (e) => {
        updateCurrent({ opacity: Number(e.target.value) });
      }
    });

    const toggleRow = (label, checked, onChange) =>
      el(
        'div',
        { className: 'switch-row' },
        el('span', { style: { fontSize: '13.5px', fontWeight: '600' } }, label),
        el('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': String(Boolean(checked)),
          'aria-label': label,
          className: `switch${checked ? ' on' : ''}`,
          onClick: () => onChange(!checked)
        })
      );

    // Widget-specific options block
    const specificNodes = [];
    if (cfg.kind === 'deadlines_list') {
      specificNodes.push(
        el('span', { className: 'field-label' }, 'Deadlines Filter'),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...[
            ['open', 'Open'],
            ['today', 'Due Today'],
            ['overdue', 'Overdue'],
            ['all', 'All']
          ].map(([val, lbl]) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip${cfg.deadlinesFilter === val ? ' selected' : ''}`,
                onClick: () => updateCurrent({ deadlinesFilter: val })
              },
              lbl
            )
          )
        )
      );
      if (courses.length) {
        specificNodes.push(
          el('span', { className: 'field-label' }, 'Course Scope'),
          el(
            'select',
            {
              className: 'select',
              'aria-label': 'Filter deadlines widget by course',
              onChange: (e) => updateCurrent({ deadlinesCourseId: e.target.value })
            },
            el('option', { value: '', selected: !cfg.deadlinesCourseId }, 'All Courses'),
            ...courses.map((c) => {
              const cid = String(c.courseId ?? c.docId ?? '');
              return el('option', { value: cid, selected: cfg.deadlinesCourseId === cid }, c.name || c.courseCode);
            })
          )
        );
      }
    } else if (cfg.kind === 'class_schedule') {
      specificNodes.push(
        toggleRow('Show finished classes today', cfg.showFinishedClasses, (v) => updateCurrent({ showFinishedClasses: v })),
        toggleRow('Show tomorrow when today is clear', cfg.showTomorrowWhenEmpty, (v) => updateCurrent({ showTomorrowWhenEmpty: v }))
      );
    } else if (cfg.kind === 'pinned_notes') {
      specificNodes.push(
        el('span', { className: 'field-label' }, 'Notes Filter'),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...[
            ['pinned_first', 'Pinned First'],
            ['reminders', 'Reminders Only'],
            ['open', 'All Open']
          ].map(([val, lbl]) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip${cfg.notesFilter === val ? ' selected' : ''}`,
                onClick: () => updateCurrent({ notesFilter: val })
              },
              lbl
            )
          )
        )
      );
    } else if (cfg.kind === 'grades_pulse') {
      specificNodes.push(
        toggleRow('Show overall average', cfg.showOverallAverage, (v) => updateCurrent({ showOverallAverage: v })),
        toggleRow('Show exact percentages', cfg.showPercentage, (v) => updateCurrent({ showPercentage: v }))
      );
      if (courses.length) {
        specificNodes.push(
          el('span', { className: 'field-label' }, 'Counted Classes (synced with Grades & Avg)'),
          el(
            'div',
            { className: 'stack-sm', style: { gap: '6px' } },
            ...courses.map((c) => {
              const cid = String(c.courseId ?? c.docId ?? '');
              const counted = !excludedGradeCourseIds.has(cid);
              return toggleRow(c.name || c.courseCode, counted, () => {
                if (typeof onToggleCourseGradeExcluded === 'function') {
                  onToggleCourseGradeExcluded(cid);
                }
              });
            })
          )
        );
      }
    }

    const customizerCard = el(
      'section',
      { className: 'card stack-md ws-customizer-panel', 'aria-label': 'Widget customizer' },
      el(
        'div',
        { className: 'row-between' },
        el('h2', { className: 'heading-md' }, 'Customize Style'),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            onClick: () => {
              configs[selectedKind] = buildDefaultWidgetConfig(selectedKind);
              persistAndRender();
              if (onToast) onToast('Widget style reset to default');
            }
          },
          'Reset'
        )
      ),
      el('span', { className: 'field-label' }, 'One UI Presets'),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        ...WIDGET_PRESETS.map((p) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip${cfg.themeMode === p.patch.themeMode && cfg.opacity === p.patch.opacity ? ' selected' : ''}`,
              onClick: () => {
                configs[selectedKind] = applyWidgetPreset(cfg, p.id);
                persistAndRender();
              }
            },
            p.label
          )
        )
      ),
      el('span', { className: 'field-label' }, 'Surface Theme'),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        ...WIDGET_THEME_MODES.map((m) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip${cfg.themeMode === m.id ? ' selected' : ''}`,
              onClick: () => updateCurrent({ themeMode: m.id })
            },
            m.label
          )
        )
      ),
      el('span', { className: 'field-label' }, 'Accent Color'),
      el(
        'div',
        { className: 'swatch-row' },
        ...WIDGET_ACCENT_SWATCHES.map((sw) =>
          el('button', {
            type: 'button',
            className: `swatch-btn${cfg.accentHex.toLowerCase() === sw.hex.toLowerCase() ? ' selected' : ''}`,
            style: { backgroundColor: sw.hex },
            'aria-label': `${sw.label} accent`,
            onClick: () => updateCurrent({ accentHex: sw.hex })
          })
        )
      ),
      el(
        'div',
        { className: 'stack-sm', style: { gap: '6px' } },
        el(
          'div',
          { className: 'row-between' },
          el('span', { className: 'field-label' }, 'Background Opacity'),
          el('span', { className: 'mono', style: { fontSize: '12.5px', fontWeight: '700' } }, `${cfg.opacity}%`)
        ),
        opacityInput,
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px' } },
          ...[0, 55, 88, 100].map((v) =>
            el(
              'button',
              {
                type: 'button',
                className: `chip mono${cfg.opacity === v ? ' selected' : ''}`,
                onClick: () => updateCurrent({ opacity: v })
              },
              `${v}%`
            )
          )
        )
      ),
      toggleRow('Match Dark Mode', cfg.matchDarkMode, (v) => updateCurrent({ matchDarkMode: v })),
      el('span', { className: 'field-label' }, 'Corner Radius'),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        ...[12, 18, 24, 30].map((r) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip mono${cfg.cornerRadius === r ? ' selected' : ''}`,
              onClick: () => updateCurrent({ cornerRadius: r })
            },
            `${r}dp`
          )
        )
      ),
      el('span', { className: 'field-label' }, 'Border Style'),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        ...[
          ['none', 'None'],
          ['hairline', 'Hairline'],
          ['glass_glow', 'Glass Glow']
        ].map(([val, lbl]) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip${cfg.borderStyle === val ? ' selected' : ''}`,
              onClick: () => updateCurrent({ borderStyle: val })
            },
            lbl
          )
        )
      ),
      el('span', { className: 'field-label' }, 'Density & Text Scale'),
      el(
        'div',
        { className: 'row-wrap', style: { gap: '6px' } },
        ...[
          ['compact', 'Compact'],
          ['balanced', 'Balanced'],
          ['comfy', 'Comfy']
        ].map(([val, lbl]) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip${cfg.density === val ? ' selected' : ''}`,
              onClick: () => updateCurrent({ density: val })
            },
            lbl
          )
        ),
        ...[
          ['small', 'Text S'],
          ['normal', 'Text M'],
          ['large', 'Text L']
        ].map(([val, lbl]) =>
          el(
            'button',
            {
              type: 'button',
              className: `chip${cfg.textScale === val ? ' selected' : ''}`,
              onClick: () => updateCurrent({ textScale: val })
            },
            lbl
          )
        )
      ),
      toggleRow('Show widget header', cfg.showHeader, (v) => updateCurrent({ showHeader: v })),
      toggleRow('Show quick actions', cfg.showQuickActions, (v) => updateCurrent({ showQuickActions: v })),
      toggleRow('Show status badges', cfg.showBadges, (v) => updateCurrent({ showBadges: v })),
      ...(specificNodes.length
        ? [el('div', { className: 'focus-divider' }), ...specificNodes]
        : [])
    );

    studioGrid.appendChild(previewCard);
    studioGrid.appendChild(customizerCard);
    contentWrap.appendChild(studioGrid);
  }

  draw();
  return { root, scrollEl: scrollWrap, contentEl: contentWrap };
}
