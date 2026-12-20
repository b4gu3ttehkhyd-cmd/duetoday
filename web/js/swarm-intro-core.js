/**
 * Swarm Rebuild Intro — Pure Scheduling, Theme Detection & Motion Math Engine
 *
 * Strictly monochrome, theme-adaptive, framework-agnostic core logic used by
 * the live landing page overlay and verified by deterministic unit tests.
 */

export const SWARM_SESSION_KEY = 'duetoday_swarm_intro_seen_v1';
export const DEFAULT_TOTAL_DURATION_MS = 3050;
export const DEFAULT_FADE_OUT_MS = 380;
export const MIN_CURSORS = 6;
export const MAX_CURSORS = 10;

export const BUILDER_NAMES = [
  'Sora',
  'Lin',
  'Mika',
  'Theo',
  'Nadia',
  'Jules',
  'Kai',
  'Hana',
  'Remi',
  'Sato'
];

/**
 * Resolve active color scheme ('light' | 'dark') from DOM classes, attributes,
 * and OS media query.
 * Supports:
 * - `.dark` / `.light` class on `<html>` or `<body>`
 * - `data-theme="dark"` / `data-theme="light"` on `<html>` or `<body>`
 * - `prefers-color-scheme: dark`
 */
export function detectColorScheme({
  htmlClassList = null,
  bodyClassList = null,
  htmlDataTheme = '',
  bodyDataTheme = '',
  prefersDark = false
} = {}) {
  const hasClass = (list, name) => {
    if (!list) return false;
    if (typeof list.contains === 'function') return list.contains(name);
    if (Array.isArray(list)) return list.includes(name);
    if (typeof list === 'string') return list.split(/\s+/).includes(name);
    return false;
  };

  if (hasClass(htmlClassList, 'dark') || hasClass(bodyClassList, 'dark')) {
    return 'dark';
  }
  if (hasClass(htmlClassList, 'light') || hasClass(bodyClassList, 'light')) {
    return 'light';
  }

  const attrTheme = String(htmlDataTheme || bodyDataTheme || '').trim().toLowerCase();
  if (attrTheme === 'dark') return 'dark';
  if (attrTheme === 'light') return 'light';

  return prefersDark ? 'dark' : 'light';
}

/**
 * Strictly monochrome palette tokens for light and dark modes (zero bright colors).
 */
export function getMonochromePalette(scheme) {
  const isDark = scheme === 'dark';
  if (isDark) {
    return {
      scheme: 'dark',
      fallbackBg: '#030305',
      cursorFill: '#FFFFFF',
      cursorOutline: '#000000',
      pillBg: '#FFFFFF',
      pillText: '#000000',
      pillShadow: '0 2px 8px rgba(0, 0, 0, 0.55)',
      boxStroke: 'rgba(255, 255, 255, 0.46)',
      boxFill: 'rgba(255, 255, 255, 0.045)',
      handleFill: '#050507',
      handleStroke: '#FFFFFF',
      sizeBadgeBg: '#FFFFFF',
      sizeBadgeText: '#000000',
      guideLine: 'rgba(255, 255, 255, 0.16)',
      guideAccent: 'rgba(255, 255, 255, 0.30)',
      mediaFrameBg: 'rgba(255, 255, 255, 0.05)',
      mediaScanLine: 'rgba(255, 255, 255, 0.65)',
      caretColor: '#FFFFFF',
      textFallback: '#F4F4F6',
      skipBg: 'rgba(255, 255, 255, 0.08)',
      skipBorder: 'rgba(255, 255, 255, 0.24)',
      skipText: '#FFFFFF'
    };
  }

  return {
    scheme: 'light',
    fallbackBg: '#F2F2F6',
    cursorFill: '#000000',
    cursorOutline: '#FFFFFF',
    pillBg: '#000000',
    pillText: '#FFFFFF',
    pillShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
    boxStroke: 'rgba(14, 14, 18, 0.42)',
    boxFill: 'rgba(14, 14, 18, 0.038)',
    handleFill: '#FFFFFF',
    handleStroke: '#0E0E12',
    sizeBadgeBg: '#0E0E12',
    sizeBadgeText: '#FFFFFF',
    guideLine: 'rgba(14, 14, 18, 0.14)',
    guideAccent: 'rgba(14, 14, 18, 0.28)',
    mediaFrameBg: 'rgba(14, 14, 18, 0.045)',
    mediaScanLine: 'rgba(14, 14, 18, 0.55)',
    caretColor: '#0E0E12',
    textFallback: '#0E0E12',
    skipBg: 'rgba(255, 255, 255, 0.86)',
    skipBorder: 'rgba(14, 14, 18, 0.20)',
    skipText: '#0E0E12'
  };
}

/**
 * Determine whether the intro should play given sessionStorage, reduced motion,
 * and URL parameters (`?autostart=1` skips; `?swarm=1` forces playback).
 */
export function shouldPlaySwarmIntro({
  reducedMotion = false,
  alreadySeen = false,
  search = '',
  forceReplay = false
} = {}) {
  if (reducedMotion) return false;

  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (params.get('autostart') === '1' || params.get('skipIntro') === '1') {
    return false;
  }
  if (forceReplay || params.get('swarm') === '1') {
    return true;
  }
  return !alreadySeen;
}

/**
 * Easing helpers (compositor-friendly, crisp architectural deceleration).
 */
export function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function easeOutCubic(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

export function easeOutExpo(t) {
  const u = clamp01(t);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
}

export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Critically/slightly under-damped spring step for smooth cursor locomotion.
 */
export function stepSpring2D(state, targetX, targetY, dtSec, { stiffness = 210, damping = 24 } = {}) {
  const clampedDt = Math.min(Math.max(dtSec, 0.001), 0.05);
  const ax = (targetX - state.x) * stiffness - state.vx * damping;
  const ay = (targetY - state.y) * stiffness - state.vy * damping;
  const vx = state.vx + ax * clampedDt;
  const vy = state.vy + ay * clampedDt;
  return {
    x: state.x + vx * clampedDt,
    y: state.y + vy * clampedDt,
    vx,
    vy
  };
}

/**
 * Deduplicate and prioritize captured elements into a crisp, readable set
 * ordered by build phase: structure boxes -> media frames -> typography.
 */
export function selectSwarmTargets(candidates, { viewportWidth = 1440, viewportHeight = 900 } = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const isCompact = viewportWidth < 768;
  const maxBoxes = isCompact ? 8 : 14;
  const maxMedia = isCompact ? 3 : 6;
  const maxText = isCompact ? 11 : 22;

  const visible = candidates.filter((item) => {
    if (!item || !item.rect) return false;
    const { left, top, width, height } = item.rect;
    if (width < 14 || height < 10) return false;
    if (left + width < 0 || left > viewportWidth) return false;
    if (top + height < -4 || top > viewportHeight + 16) return false;
    // Exclude giant full-viewport wrappers so we don't draw a redundant screen-sized box
    if (width >= viewportWidth * 0.98 && height >= viewportHeight * 0.94 && item.kind === 'box') {
      return false;
    }
    return true;
  });

  const dedupeByRect = (list, tolerance = 8) => {
    const out = [];
    for (const item of list) {
      const r = item.rect;
      const dup = out.some((existing) => {
        const er = existing.rect;
        return (
          Math.abs(er.left - r.left) <= tolerance &&
          Math.abs(er.top - r.top) <= tolerance &&
          Math.abs(er.width - r.width) <= tolerance &&
          Math.abs(er.height - r.height) <= tolerance
        );
      });
      if (!dup) out.push(item);
    }
    return out;
  };

  const sortReadingOrder = (a, b) => {
    const prioDiff = (b.priority || 0) - (a.priority || 0);
    if (prioDiff !== 0) return prioDiff;
    if (Math.abs(a.rect.top - b.rect.top) > 18) return a.rect.top - b.rect.top;
    return a.rect.left - b.rect.left;
  };

  const boxes = dedupeByRect(
    visible.filter((c) => c.kind === 'box').sort(sortReadingOrder),
    10
  ).slice(0, maxBoxes);

  const media = dedupeByRect(
    visible.filter((c) => c.kind === 'media').sort(sortReadingOrder),
    6
  ).slice(0, maxMedia);

  const text = dedupeByRect(
    visible.filter((c) => c.kind === 'text' && String(c.text || '').trim().length > 0).sort(sortReadingOrder),
    6
  ).slice(0, maxText);

  return [...boxes, ...media, ...text];
}

/**
 * Extract faint hairline gray alignment guides from primary structural edges.
 */
export function buildAlignmentGuides(targets, { viewportWidth = 1440, viewportHeight = 900 } = {}) {
  const xCandidates = [];
  const yCandidates = [];

  for (const t of targets) {
    if (!t || !t.rect) continue;
    if (t.kind === 'box' || (t.kind === 'text' && t.priority >= 80)) {
      xCandidates.push(Math.round(t.rect.left));
      if (t.rect.width >= 160) {
        xCandidates.push(Math.round(t.rect.left + t.rect.width));
      }
      yCandidates.push(Math.round(t.rect.top));
      if (t.rect.height >= 48) {
        yCandidates.push(Math.round(t.rect.top + t.rect.height));
      }
    }
  }

  const clusterValues = (values, maxCount, minGap, minBound, maxBound) => {
    const filtered = values
      .filter((v) => v >= minBound && v <= maxBound)
      .sort((a, b) => a - b);
    const groups = [];
    for (const val of filtered) {
      const last = groups[groups.length - 1];
      if (last && Math.abs(val - last.anchor) <= minGap) {
        last.count += 1;
      } else {
        groups.push({ anchor: val, count: 1 });
      }
    }
    return groups
      .sort((a, b) => b.count - a.count || a.anchor - b.anchor)
      .slice(0, maxCount)
      .map((g) => g.anchor)
      .sort((a, b) => a - b);
  };

  const xs = clusterValues(xCandidates, 4, 28, 16, viewportWidth - 16);
  const ys = clusterValues(yCandidates, 4, 34, 24, viewportHeight - 24);

  const guides = [];
  xs.forEach((pos, idx) => {
    guides.push({
      id: `gx-${idx}`,
      axis: 'x',
      pos,
      startMs: 60 + idx * 75,
      endMs: 2420 + idx * 45
    });
  });
  ys.forEach((pos, idx) => {
    guides.push({
      id: `gy-${idx}`,
      axis: 'y',
      pos,
      startMs: 90 + idx * 80,
      endMs: 2460 + idx * 45
    });
  });

  return guides;
}

/**
 * Determine optimal cursor count (always within 6..10).
 */
export function resolveCursorCount(targetCount, viewportWidth = 1440) {
  if (viewportWidth < 640) return MIN_CURSORS;
  if (targetCount >= 22) return 8;
  if (targetCount >= 14) return 7;
  return MIN_CURSORS;
}

/**
 * Assign captured DOM targets across 6-10 cursors with parallel overlapping waves
 * so the entire build finishes briskly within ~2.6s - 3.2s.
 */
export function buildSwarmPlan(
  targets,
  {
    viewportWidth = 1440,
    viewportHeight = 900,
    cursorCount = null,
    totalDurationMs = DEFAULT_TOTAL_DURATION_MS
  } = {}
) {
  const safeDuration = Math.max(2500, Math.min(3500, Number(totalDurationMs) || DEFAULT_TOTAL_DURATION_MS));
  const count = Math.max(
    MIN_CURSORS,
    Math.min(MAX_CURSORS, cursorCount ?? resolveCursorCount(targets.length, viewportWidth))
  );

  // Spawn cursors around the viewport perimeter so they sweep in naturally
  const cursors = Array.from({ length: count }, (_, idx) => {
    const edge = idx % 4;
    const t = ((idx + 0.5) / count);
    let startX = 0;
    let startY = 0;
    if (edge === 0) {
      startX = Math.round(viewportWidth * (0.12 + 0.76 * t));
      startY = -28;
    } else if (edge === 1) {
      startX = viewportWidth + 28;
      startY = Math.round(viewportHeight * (0.14 + 0.72 * t));
    } else if (edge === 2) {
      startX = Math.round(viewportWidth * (0.14 + 0.72 * t));
      startY = viewportHeight + 28;
    } else {
      startX = -28;
      startY = Math.round(viewportHeight * (0.14 + 0.72 * t));
    }
    return {
      id: idx,
      name: BUILDER_NAMES[idx % BUILDER_NAMES.length],
      startX,
      startY,
      lastX: startX,
      lastY: startY,
      availableAtMs: 55 + idx * 38,
      tasks: []
    };
  });

  const boxes = targets.filter((t) => t.kind === 'box');
  const media = targets.filter((t) => t.kind === 'media');
  const texts = targets.filter((t) => t.kind === 'text');

  // Build duration budget leaves ~450ms at the end for crisp settle & cross-fade
  const buildCeilingMs = safeDuration - 440;
  const scheduledTasks = [];

  const assignTask = (target, preferredMinStartMs, durationMs) => {
    const anchorX = target.rect.left;
    const anchorY = target.rect.top;

    // Pick cursor that finishes earliest + is closest spatially
    let bestCursor = cursors[0];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const c of cursors) {
      const dist = Math.hypot(c.lastX - anchorX, c.lastY - anchorY);
      const ready = Math.max(c.availableAtMs, preferredMinStartMs);
      const score = ready * 1.45 + dist * 0.22;
      if (score < bestScore) {
        bestScore = score;
        bestCursor = c;
      }
    }

    const travelMs = Math.max(120, Math.min(240, Math.round(Math.hypot(bestCursor.lastX - anchorX, bestCursor.lastY - anchorY) * 0.24)));
    let moveStartMs = Math.max(bestCursor.availableAtMs, preferredMinStartMs - travelMs);
    let actionStartMs = moveStartMs + travelMs;
    let actionEndMs = actionStartMs + durationMs;

    if (actionEndMs > buildCeilingMs) {
      const overflow = actionEndMs - buildCeilingMs;
      actionEndMs = buildCeilingMs;
      actionStartMs = Math.max(80, actionStartMs - overflow * 0.8);
      moveStartMs = Math.max(20, actionStartMs - Math.min(travelMs, 140));
    }

    const task = {
      id: target.id || `task-${scheduledTasks.length}`,
      cursorId: bestCursor.id,
      kind: target.kind,
      target,
      moveStartMs: Math.round(moveStartMs),
      actionStartMs: Math.round(actionStartMs),
      actionEndMs: Math.round(Math.max(actionStartMs + 140, actionEndMs)),
      fadeInMs: target.kind === 'box' ? 210 : target.kind === 'media' ? 160 : 120
    };

    bestCursor.tasks.push(task);
    bestCursor.availableAtMs = task.actionEndMs + 35;
    bestCursor.lastX = target.kind === 'box' || target.kind === 'media'
      ? target.rect.left + target.rect.width
      : target.rect.left + Math.min(target.rect.width, 180);
    bestCursor.lastY = target.kind === 'box' || target.kind === 'media'
      ? target.rect.top + target.rect.height
      : target.rect.top + target.rect.height * 0.55;

    scheduledTasks.push(task);
  };

  // Wave 1: Structural boxes & cards (start immediately in parallel)
  boxes.forEach((box, idx) => {
    const areaFactor = Math.min(1, (box.rect.width * box.rect.height) / 140000);
    const dur = Math.round(330 + areaFactor * 220);
    assignTask(box, 90 + idx * 55, dur);
  });

  // Wave 2: Media / image frames (overlap with boxes)
  media.forEach((item, idx) => {
    assignTask(item, 420 + idx * 120, 480);
  });

  // Wave 3: Text & headings (type quickly once containers are framed)
  texts.forEach((item, idx) => {
    const charLen = String(item.text || '').length;
    const dur = Math.round(Math.max(260, Math.min(680, 190 + charLen * 5.2)));
    assignTask(item, 680 + idx * 65, dur);
  });

  // Ensure every cursor has at least one visible hover/align gesture even on sparse pages
  const guides = buildAlignmentGuides(targets, { viewportWidth, viewportHeight });

  return {
    totalDurationMs: safeDuration,
    fadeStartMs: safeDuration - DEFAULT_FADE_OUT_MS,
    fadeOutMs: DEFAULT_FADE_OUT_MS,
    cursors: cursors.map(({ id, name, startX, startY, tasks }) => ({
      id,
      name,
      startX,
      startY,
      tasks
    })),
    tasks: scheduledTasks,
    guides
  };
}

/**
 * Compute live cursor pose (x, y, mode: 'pointer' | 'crosshair' | 'ibeam', activeTask, opacity)
 * at elapsed time `elapsedMs`.
 */
export function evaluateCursorPose(cursor, elapsedMs, fadeStartMs) {
  const tasks = cursor.tasks;
  if (!tasks || tasks.length === 0) {
    // Subtle idle patrol for unused cursor so all spawned cursors feel alive
    const drift = easeOutCubic(clamp01(elapsedMs / 1800));
    const fade = elapsedMs > fadeStartMs - 260 ? 1 - clamp01((elapsedMs - (fadeStartMs - 260)) / 260) : 1;
    return {
      x: cursor.startX + (cursor.startX < 0 ? 110 : cursor.startX > 1000 ? -110 : 30) * drift,
      y: cursor.startY + (cursor.startY < 0 ? 90 : cursor.startY > 700 ? -90 : 24) * drift,
      mode: 'pointer',
      opacity: fade * 0.85,
      activeTask: null
    };
  }

  let x = cursor.startX;
  let y = cursor.startY;
  let mode = 'pointer';
  let activeTask = null;

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i];
    const r = task.target.rect;
    const prevX = i === 0
      ? cursor.startX
      : tasks[i - 1].kind === 'text'
        ? tasks[i - 1].target.rect.left + Math.min(tasks[i - 1].target.rect.width, 160)
        : tasks[i - 1].target.rect.left + tasks[i - 1].target.rect.width;
    const prevY = i === 0
      ? cursor.startY
      : tasks[i - 1].kind === 'text'
        ? tasks[i - 1].target.rect.top + tasks[i - 1].target.rect.height * 0.55
        : tasks[i - 1].target.rect.top + tasks[i - 1].target.rect.height;

    const entryX = task.kind === 'text' ? r.left + 4 : r.left;
    const entryY = task.kind === 'text' ? r.top + Math.min(r.height * 0.5, 16) : r.top;

    if (elapsedMs < task.moveStartMs) {
      x = prevX;
      y = prevY;
      mode = 'pointer';
      break;
    }

    if (elapsedMs < task.actionStartMs) {
      const p = easeOutExpo(
        (elapsedMs - task.moveStartMs) / Math.max(1, task.actionStartMs - task.moveStartMs)
      );
      x = prevX + (entryX - prevX) * p;
      y = prevY + (entryY - prevY) * p;
      mode = p > 0.72
        ? task.kind === 'text'
          ? 'ibeam'
          : 'crosshair'
        : 'pointer';
      activeTask = task;
      break;
    }

    if (elapsedMs <= task.actionEndMs) {
      const p = clamp01(
        (elapsedMs - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs)
      );
      if (task.kind === 'box') {
        const dragP = easeOutCubic(p);
        x = r.left + r.width * dragP;
        y = r.top + r.height * dragP;
        mode = 'crosshair';
      } else if (task.kind === 'media') {
        if (p < 0.52) {
          const dragP = easeOutCubic(p / 0.52);
          x = r.left + r.width * dragP;
          y = r.top + r.height * dragP;
          mode = 'crosshair';
        } else {
          const sweepP = easeOutCubic((p - 0.52) / 0.48);
          x = r.left + r.width + 6;
          y = r.top + r.height * sweepP;
          mode = 'pointer';
        }
      } else {
        // Text typing: I-beam glides smoothly along the typing frontier
        const typeP = easeOutCubic(p);
        const lines = Math.max(1, Math.round(r.height / Math.max(14, (task.target.fontSize || 15) * 1.35)));
        const lineFloat = typeP * lines;
        const lineIdx = Math.min(lines - 1, Math.floor(lineFloat));
        const lineFrac = lineIdx === lines - 1 ? clamp01(lineFloat - lineIdx) * 0.78 : clamp01(lineFloat - lineIdx);
        const lineH = r.height / lines;
        x = r.left + Math.min(r.width, Math.max(12, r.width * lineFrac));
        y = r.top + lineH * (lineIdx + 0.52);
        mode = 'ibeam';
      }
      activeTask = task;
      break;
    }

    // Past this task -> carry final position forward
    x = task.kind === 'text'
      ? r.left + Math.min(r.width, 160)
      : r.left + r.width;
    y = task.kind === 'text'
      ? r.top + r.height * 0.55
      : r.top + r.height;
    mode = 'pointer';
  }

  const exitStart = fadeStartMs - 240;
  let opacity = 1;
  if (elapsedMs < 90) {
    opacity = clamp01(elapsedMs / 90);
  } else if (elapsedMs > exitStart) {
    opacity = 1 - clamp01((elapsedMs - exitStart) / 240);
  }

  return { x, y, mode, opacity, activeTask };
}
