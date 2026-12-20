import React, { useEffect, useRef, useState } from 'react';

export interface SwarmIntroProps {
  /** CSS selector or element ref for the root content container to scan & temporarily hide */
  targetSelector?: string;
  /** Total animation duration in ms (recommended 2500–3500ms) */
  durationMs?: number;
  /** Number of concurrent cursors (clamped to 6–10) */
  cursorCount?: number;
  /** sessionStorage key used to ensure once-per-session playback */
  storageKey?: string;
  /** Force playback even if already seen in this session (useful for previews) */
  forceReplay?: boolean;
  /** Optional callback invoked once the real page is revealed and interactive */
  onComplete?: (info: { skipped: boolean }) => void;
}

type ColorScheme = 'light' | 'dark';
type TargetKind = 'box' | 'media' | 'text';
type CursorMode = 'pointer' | 'crosshair' | 'ibeam';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface CapturedTarget {
  id: string;
  kind: TargetKind;
  priority: number;
  rect: RectBox;
  borderRadius: string;
  backgroundColor: string;
  borderWidth: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  lineHeight: string;
  letterSpacing: string;
  textAlign: string;
  text?: string;
  src?: string;
}

interface ScheduledTask {
  id: string;
  cursorId: number;
  kind: TargetKind;
  target: CapturedTarget;
  moveStartMs: number;
  actionStartMs: number;
  actionEndMs: number;
  fadeInMs: number;
}

interface CursorPlan {
  id: number;
  name: string;
  startX: number;
  startY: number;
  tasks: ScheduledTask[];
}

interface GuidePlan {
  id: string;
  axis: 'x' | 'y';
  pos: number;
  startMs: number;
  endMs: number;
}

interface MonochromePalette {
  scheme: ColorScheme;
  fallbackBg: string;
  cursorFill: string;
  cursorOutline: string;
  pillBg: string;
  pillText: string;
  pillShadow: string;
  boxStroke: string;
  boxFill: string;
  handleFill: string;
  handleStroke: string;
  sizeBadgeBg: string;
  sizeBadgeText: string;
  guideLine: string;
  mediaFrameBg: string;
  mediaScanLine: string;
  caretColor: string;
  textColor: string;
  skipBg: string;
  skipBorder: string;
  skipText: string;
}

const BUILDER_NAMES = ['Sora', 'Lin', 'Mika', 'Theo', 'Nadia', 'Jules', 'Kai', 'Hana', 'Remi', 'Sato'];
const FADE_OUT_MS = 380;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutExpo = (t: number): number => {
  const u = clamp01(t);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
};

function detectActiveTheme(): ColorScheme {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 'light';
  const html = document.documentElement;
  const body = document.body;

  if (html.classList.contains('dark') || body.classList.contains('dark')) return 'dark';
  if (html.classList.contains('light') || body.classList.contains('light')) return 'light';

  const dataTheme = (html.getAttribute('data-theme') || body.getAttribute('data-theme') || '').toLowerCase();
  if (dataTheme === 'dark') return 'dark';
  if (dataTheme === 'light') return 'light';

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getPalette(scheme: ColorScheme): MonochromePalette {
  if (scheme === 'dark') {
    return {
      scheme: 'dark',
      fallbackBg: '#030305',
      cursorFill: '#FFFFFF',
      cursorOutline: '#000000',
      pillBg: '#FFFFFF',
      pillText: '#000000',
      pillShadow: '0 2px 8px rgba(0, 0, 0, 0.55)',
      boxStroke: 'rgba(255, 255, 255, 0.48)',
      boxFill: 'rgba(255, 255, 255, 0.045)',
      handleFill: '#050507',
      handleStroke: '#FFFFFF',
      sizeBadgeBg: '#FFFFFF',
      sizeBadgeText: '#000000',
      guideLine: 'rgba(255, 255, 255, 0.16)',
      mediaFrameBg: 'rgba(255, 255, 255, 0.05)',
      mediaScanLine: 'rgba(255, 255, 255, 0.68)',
      caretColor: '#FFFFFF',
      textColor: '#F4F4F6',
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
    mediaFrameBg: 'rgba(14, 14, 18, 0.045)',
    mediaScanLine: 'rgba(14, 14, 18, 0.55)',
    caretColor: '#0E0E12',
    textColor: '#0E0E12',
    skipBg: 'rgba(255, 255, 255, 0.86)',
    skipBorder: 'rgba(14, 14, 18, 0.20)',
    skipText: '#0E0E12'
  };
}

function captureVisibleElements(root: HTMLElement): CapturedTarget[] {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const isCompact = vw < 768;
  const seen = new Set<Element>();
  const raw: CapturedTarget[] = [];
  let idx = 0;

  const push = (el: Element, kind: TargetKind, priority: number, extra: Partial<CapturedTarget> = {}) => {
    if (seen.has(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 14 || r.height < 10) return;
    if (r.bottom <= 0 || r.top >= vh + 12 || r.right <= 0 || r.left >= vw) return;
    if (kind === 'box' && r.width >= vw * 0.98 && r.height >= vh * 0.94) return;

    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return;

    seen.add(el);
    raw.push({
      id: `swarm-${kind}-${idx++}`,
      kind,
      priority,
      rect: {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height)
      },
      borderRadius: cs.borderRadius || '0px',
      backgroundColor: cs.backgroundColor || 'transparent',
      borderWidth: cs.borderTopWidth || '0px',
      fontFamily: cs.fontFamily || 'inherit',
      fontSize: parseFloat(cs.fontSize) || 15,
      fontWeight: cs.fontWeight || '500',
      lineHeight: cs.lineHeight || '1.35',
      letterSpacing: cs.letterSpacing || 'normal',
      textAlign: cs.textAlign || 'left',
      ...extra
    });
  };

  root.querySelectorAll('header, section, article, button, [class*="card"], [class*="hero"], [class*="preview"]').forEach((el) => {
    const tag = el.tagName.toLowerCase();
    const prio = tag === 'header' || tag === 'section' ? 95 : tag === 'button' ? 88 : 80;
    push(el, 'box', prio);
  });

  root.querySelectorAll('img, picture, figure').forEach((el) => {
    const isImg = el.tagName === 'IMG';
    push(el, 'media', 94, {
      src: isImg ? (el as HTMLImageElement).currentSrc || el.getAttribute('src') || '' : ''
    });
  });

  root.querySelectorAll('h1, h2, h3, p, nav a, nav button').forEach((el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) return;
    const tag = el.tagName.toLowerCase();
    const prio = tag === 'h1' ? 100 : tag === 'h2' ? 90 : tag === 'p' ? 80 : 84;
    push(el, 'text', prio, { text: text.length > 220 ? `${text.slice(0, 217)}…` : text });
  });

  const dedupe = (list: CapturedTarget[], tol: number) => {
    const out: CapturedTarget[] = [];
    for (const item of list) {
      const dup = out.some(
        (e) =>
          Math.abs(e.rect.left - item.rect.left) <= tol &&
          Math.abs(e.rect.top - item.rect.top) <= tol &&
          Math.abs(e.rect.width - item.rect.width) <= tol &&
          Math.abs(e.rect.height - item.rect.height) <= tol
      );
      if (!dup) out.push(item);
    }
    return out;
  };

  const order = (a: CapturedTarget, b: CapturedTarget) =>
    b.priority - a.priority || a.rect.top - b.rect.top || a.rect.left - b.rect.left;

  return [
    ...dedupe(raw.filter((t) => t.kind === 'box').sort(order), 10).slice(0, isCompact ? 8 : 14),
    ...dedupe(raw.filter((t) => t.kind === 'media').sort(order), 6).slice(0, isCompact ? 3 : 6),
    ...dedupe(raw.filter((t) => t.kind === 'text').sort(order), 6).slice(0, isCompact ? 9 : 16)
  ];
}

function buildPlan(targets: CapturedTarget[], vw: number, vh: number, durationMs: number, requestedCursors?: number) {
  const safeDuration = Math.max(2500, Math.min(3500, durationMs));
  const count = Math.max(6, Math.min(10, requestedCursors ?? (vw < 640 ? 6 : targets.length >= 20 ? 8 : 7)));
  const buildCeilingMs = safeDuration - 440;

  const cursors = Array.from({ length: count }, (_, idx) => {
    const edge = idx % 4;
    const t = (idx + 0.5) / count;
    const startX = edge === 0 || edge === 2 ? Math.round(vw * (0.12 + 0.76 * t)) : edge === 1 ? vw + 28 : -28;
    const startY = edge === 1 || edge === 3 ? Math.round(vh * (0.14 + 0.72 * t)) : edge === 0 ? -28 : vh + 28;
    return {
      id: idx,
      name: BUILDER_NAMES[idx % BUILDER_NAMES.length],
      startX,
      startY,
      lastX: startX,
      lastY: startY,
      availableAtMs: 55 + idx * 38,
      tasks: [] as ScheduledTask[]
    };
  });

  const tasks: ScheduledTask[] = [];
  const assign = (target: CapturedTarget, minStart: number, dur: number) => {
    let best = cursors[0];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const c of cursors) {
      const dist = Math.hypot(c.lastX - target.rect.left, c.lastY - target.rect.top);
      const score = Math.max(c.availableAtMs, minStart) * 1.45 + dist * 0.22;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const travel = Math.max(120, Math.min(240, Math.round(Math.hypot(best.lastX - target.rect.left, best.lastY - target.rect.top) * 0.24)));
    let moveStartMs = Math.max(best.availableAtMs, minStart - travel);
    let actionStartMs = moveStartMs + travel;
    let actionEndMs = actionStartMs + dur;
    if (actionEndMs > buildCeilingMs) {
      const over = actionEndMs - buildCeilingMs;
      actionEndMs = buildCeilingMs;
      actionStartMs = Math.max(80, actionStartMs - over * 0.8);
      moveStartMs = Math.max(20, actionStartMs - Math.min(travel, 140));
    }
    const task: ScheduledTask = {
      id: target.id,
      cursorId: best.id,
      kind: target.kind,
      target,
      moveStartMs: Math.round(moveStartMs),
      actionStartMs: Math.round(actionStartMs),
      actionEndMs: Math.round(Math.max(actionStartMs + 140, actionEndMs)),
      fadeInMs: target.kind === 'box' ? 210 : target.kind === 'media' ? 160 : 120
    };
    best.tasks.push(task);
    best.availableAtMs = task.actionEndMs + 35;
    best.lastX = target.kind === 'text' ? target.rect.left + Math.min(target.rect.width, 160) : target.rect.left + target.rect.width;
    best.lastY = target.kind === 'text' ? target.rect.top + target.rect.height * 0.55 : target.rect.top + target.rect.height;
    tasks.push(task);
  };

  targets.filter((t) => t.kind === 'box').forEach((b, i) => assign(b, 90 + i * 55, 390));
  targets.filter((t) => t.kind === 'media').forEach((m, i) => assign(m, 420 + i * 120, 480));
  targets.filter((t) => t.kind === 'text').forEach((t, i) => {
    const dur = Math.round(Math.max(260, Math.min(680, 190 + (t.text?.length || 0) * 5.2)));
    assign(t, 680 + i * 65, dur);
  });

  const guides: GuidePlan[] = [];
  const xs = Array.from(new Set(targets.filter((t) => t.kind === 'box').map((t) => Math.round(t.rect.left)))).slice(0, 4);
  const ys = Array.from(new Set(targets.filter((t) => t.kind === 'box').map((t) => Math.round(t.rect.top)))).slice(0, 4);
  xs.forEach((pos, i) => guides.push({ id: `gx-${i}`, axis: 'x', pos, startMs: 60 + i * 70, endMs: 2420 + i * 45 }));
  ys.forEach((pos, i) => guides.push({ id: `gy-${i}`, axis: 'y', pos, startMs: 90 + i * 75, endMs: 2460 + i * 45 }));

  return {
    totalDurationMs: safeDuration,
    fadeStartMs: safeDuration - FADE_OUT_MS,
    cursors: cursors.map(({ id, name, startX, startY, tasks: cTasks }): CursorPlan => ({
      id,
      name,
      startX,
      startY,
      tasks: cTasks
    })),
    tasks,
    guides
  };
}

function CursorGlyph({ mode, palette }: { mode: CursorMode; palette: MonochromePalette }) {
  if (mode === 'crosshair') {
    return (
      <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-10px, -10px)' }}>
        <line x1="12" y1="3" x2="12" y2="21" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <line x1="3" y1="12" x2="21" y2="12" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <line x1="12" y1="3" x2="12" y2="21" stroke={palette.cursorFill} strokeWidth="1.6" strokeLinecap="round" />
        <line x1="3" y1="12" x2="21" y2="12" stroke={palette.cursorFill} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (mode === 'ibeam') {
    return (
      <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-10px, -10px)' }}>
        <path d="M8 4 H16 M12 4 V20 M8 20 H16" fill="none" stroke={palette.cursorOutline} strokeWidth="3.4" strokeLinecap="round" />
        <path d="M8 4 H16 M12 4 V20 M8 20 H16" fill="none" stroke={palette.cursorFill} strokeWidth="1.55" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" style={{ display: 'block', transform: 'translate(-4px, -3px)' }}>
      <path
        d="M4.5 3.2 L4.5 18.8 L8.9 14.7 L12.2 21.1 L14.6 19.9 L11.4 13.6 L17.4 13.6 Z"
        fill={palette.cursorFill}
        stroke={palette.cursorOutline}
        strokeWidth="1.25"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

export const SwarmIntro: React.FC<SwarmIntroProps> = ({
  targetSelector = '#app-root, main, #root',
  durationMs = 3050,
  cursorCount,
  storageKey = 'duetoday_swarm_intro_seen_v1',
  forceReplay = false,
  onComplete
}) => {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'fading' | 'done'>('idle');
  const [palette, setPalette] = useState<MonochromePalette>(() => getPalette('dark'));
  const [bgColor, setBgColor] = useState<string>('#030305');
  const [plan, setPlan] = useState<ReturnType<typeof buildPlan> | null>(null);

  const guideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const taskRefs = useRef<(HTMLDivElement | null)[]>([]);
  const fillRefs = useRef<(HTMLDivElement | null)[]>([]);
  const badgeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mediaRevealRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scanRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textSpanRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const caretRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cursorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cursorGlyphWrapRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const targetRootRef = useRef<HTMLElement | null>(null);
  const completedRef = useRef(false);

  const revealLivePage = (skipped: boolean) => {
    if (completedRef.current) return;
    if (targetRootRef.current) {
      targetRootRef.current.style.visibility = '';
      targetRootRef.current.style.opacity = '';
    }
    if (skipped) {
      completedRef.current = true;
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }
    setPhase('fading');
    window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      setPhase('done');
      onComplete?.({ skipped: false });
    }, FADE_OUT_MS + 40);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const params = new URLSearchParams(window.location.search);
    const seen = !forceReplay && params.get('swarm') !== '1' && (() => {
      try {
        return sessionStorage.getItem(storageKey) === '1';
      } catch {
        return false;
      }
    })();

    if (reducedMotion || seen || params.get('autostart') === '1') {
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }

    const root = (document.querySelector(targetSelector) as HTMLElement | null) || document.body;
    targetRootRef.current = root;

    const scheme = detectActiveTheme();
    const activePalette = getPalette(scheme);
    const computedBg = window.getComputedStyle(document.body).backgroundColor;
    const resolvedBg =
      computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
        ? computedBg
        : activePalette.fallbackBg;

    const captured = captureVisibleElements(root);
    if (!captured.length) {
      setPhase('done');
      onComplete?.({ skipped: true });
      return;
    }

    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage errors
    }

    root.style.visibility = 'hidden';
    setPalette(activePalette);
    setBgColor(resolvedBg);
    setPlan(buildPlan(captured, window.innerWidth || 1280, window.innerHeight || 800, durationMs, cursorCount));
    setPhase('playing');

    return () => {
      if (targetRootRef.current) {
        targetRootRef.current.style.visibility = '';
      }
    };
  }, [targetSelector, durationMs, cursorCount, storageKey, forceReplay]);

  useEffect(() => {
    if (phase !== 'playing' || !plan) return;

    const springs = plan.cursors.map((c) => ({ x: c.startX, y: c.startY, vx: 0, vy: 0 }));
    const activeModes: CursorMode[] = plan.cursors.map(() => 'pointer');
    let rafId = 0;
    let startTs = 0;
    let lastTs = 0;
    let triggeredFade = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        revealLivePage(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const frame = (ts: number) => {
      if (completedRef.current) return;
      if (!startTs) {
        startTs = ts;
        lastTs = ts;
      }
      const elapsed = ts - startTs;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      plan.guides.forEach((g, idx) => {
        const node = guideRefs.current[idx];
        if (!node) return;
        if (elapsed < g.startMs || elapsed > g.endMs) {
          node.style.opacity = '0';
          return;
        }
        const enter = easeOutCubic((elapsed - g.startMs) / 260);
        const exit = elapsed > g.endMs - 260 ? 1 - clamp01((elapsed - (g.endMs - 260)) / 260) : 1;
        node.style.opacity = (enter * exit).toFixed(3);
        node.style.transform = g.axis === 'x' ? `scaleY(${enter.toFixed(3)})` : `scaleX(${enter.toFixed(3)})`;
      });

      plan.tasks.forEach((task, idx) => {
        const node = taskRefs.current[idx];
        if (!node) return;
        if (elapsed < task.actionStartMs) {
          node.style.opacity = '0';
          return;
        }
        const p = clamp01((elapsed - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs));
        const r = task.target.rect;

        if (task.kind === 'box') {
          const drag = easeOutCubic(p);
          const w = Math.max(2, Math.round(r.width * drag));
          const h = Math.max(2, Math.round(r.height * drag));
          node.style.opacity = '1';
          node.style.width = `${w}px`;
          node.style.height = `${h}px`;
          const badge = badgeRefs.current[idx];
          if (badge) badge.textContent = `${w} × ${h}`;
          const fill = fillRefs.current[idx];
          const doneMs = elapsed - task.actionEndMs;
          if (doneMs >= 0) {
            const fp = easeOutCubic(clamp01(doneMs / task.fadeInMs));
            if (fill) fill.style.opacity = fp.toFixed(3);
            if (badge) badge.style.opacity = Math.max(0, 1 - fp * 1.4).toFixed(3);
          } else {
            if (fill) fill.style.opacity = '0';
            if (badge) badge.style.opacity = '1';
          }
        } else if (task.kind === 'media') {
          node.style.opacity = '1';
          const badge = badgeRefs.current[idx];
          const reveal = mediaRevealRefs.current[idx];
          const scan = scanRefs.current[idx];
          if (p < 0.52) {
            const drag = easeOutCubic(p / 0.52);
            const w = Math.max(2, Math.round(r.width * drag));
            const h = Math.max(2, Math.round(r.height * drag));
            node.style.width = `${w}px`;
            node.style.height = `${h}px`;
            if (badge) {
              badge.textContent = `${w} × ${h}`;
              badge.style.opacity = '1';
            }
            if (reveal) reveal.style.clipPath = 'inset(0 0 100% 0)';
            if (scan) scan.style.opacity = '0';
          } else {
            const sweep = easeOutCubic((p - 0.52) / 0.48);
            node.style.width = `${r.width}px`;
            node.style.height = `${r.height}px`;
            if (badge) badge.style.opacity = Math.max(0, 1 - sweep * 2.2).toFixed(3);
            if (reveal) reveal.style.clipPath = `inset(0 0 ${Math.max(0, Math.round((1 - sweep) * 100))}% 0)`;
            if (scan) {
              scan.style.opacity = sweep < 0.98 ? '1' : '0';
              scan.style.transform = `translate3d(0, ${Math.round(r.height * sweep)}px, 0)`;
            }
          }
        } else {
          const text = task.target.text || '';
          const chars = Math.min(text.length, Math.max(1, Math.ceil(text.length * easeOutCubic(p))));
          node.style.opacity = '1';
          const span = textSpanRefs.current[idx];
          if (span && span.textContent?.length !== chars) {
            span.textContent = text.slice(0, chars);
          }
          const caret = caretRefs.current[idx];
          if (caret) caret.style.opacity = elapsed >= task.actionStartMs && elapsed <= task.actionEndMs + 40 ? '1' : '0';
        }
      });

      plan.cursors.forEach((cursor, idx) => {
        const node = cursorRefs.current[idx];
        if (!node) return;
        let tx = cursor.startX;
        let ty = cursor.startY;
        let mode: CursorMode = 'pointer';

        for (let i = 0; i < cursor.tasks.length; i += 1) {
          const task = cursor.tasks[i];
          const r = task.target.rect;
          const prevX = i === 0 ? cursor.startX : cursor.tasks[i - 1].target.rect.left + cursor.tasks[i - 1].target.rect.width;
          const prevY = i === 0 ? cursor.startY : cursor.tasks[i - 1].target.rect.top + cursor.tasks[i - 1].target.rect.height;
          if (elapsed < task.moveStartMs) {
            tx = prevX;
            ty = prevY;
            break;
          }
          if (elapsed < task.actionStartMs) {
            const mp = easeOutExpo((elapsed - task.moveStartMs) / Math.max(1, task.actionStartMs - task.moveStartMs));
            tx = prevX + (r.left - prevX) * mp;
            ty = prevY + (r.top - prevY) * mp;
            mode = mp > 0.72 ? (task.kind === 'text' ? 'ibeam' : 'crosshair') : 'pointer';
            break;
          }
          if (elapsed <= task.actionEndMs) {
            const ap = clamp01((elapsed - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs));
            if (task.kind === 'text') {
              tx = r.left + r.width * easeOutCubic(ap);
              ty = r.top + r.height * 0.5;
              mode = 'ibeam';
            } else {
              tx = r.left + r.width * easeOutCubic(ap);
              ty = r.top + r.height * easeOutCubic(ap);
              mode = 'crosshair';
            }
            break;
          }
          tx = r.left + r.width;
          ty = r.top + r.height;
        }

        const s = springs[idx];
        const ax = (tx - s.x) * 240 - s.vx * 25;
        const ay = (ty - s.y) * 240 - s.vy * 25;
        s.vx += ax * dt;
        s.vy += ay * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const exitStart = plan.fadeStartMs - 240;
        const opacity = elapsed < 90 ? clamp01(elapsed / 90) : elapsed > exitStart ? 1 - clamp01((elapsed - exitStart) / 240) : 1;
        node.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
        node.style.opacity = opacity.toFixed(3);

        if (activeModes[idx] !== mode) {
          activeModes[idx] = mode;
          const wrap = cursorGlyphWrapRefs.current[idx];
          if (wrap) {
            wrap.setAttribute('data-mode', mode);
            Array.from(wrap.children).forEach((child) => {
              (child as HTMLElement).style.display = child.getAttribute('data-glyph') === mode ? 'block' : 'none';
            });
          }
        }
      });

      if (elapsed >= plan.fadeStartMs && !triggeredFade) {
        triggeredFade = true;
        revealLivePage(false);
      }

      if (!completedRef.current) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    const safety = window.setTimeout(() => revealLivePage(false), plan.totalDurationMs + 250);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safety);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, plan]);

  if (phase === 'idle' || phase === 'done' || !plan) {
    return null;
  }

  return (
    <div
      data-testid="swarm-intro-overlay"
      data-swarm-theme={palette.scheme}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: bgColor,
        overflow: 'hidden',
        opacity: phase === 'fading' ? 0 : 1,
        pointerEvents: phase === 'fading' ? 'none' : 'auto',
        transition: `opacity ${FADE_OUT_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`
      }}
    >
      <style>{`
        @keyframes swarmCaretBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
      `}</style>

      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {plan.guides.map((g, idx) => (
          <div
            key={g.id}
            ref={(el) => {
              guideRefs.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              opacity: 0,
              backgroundColor: palette.guideLine,
              ...(g.axis === 'x'
                ? { left: g.pos, top: 0, width: 1, height: '100%', transformOrigin: 'top center' }
                : { top: g.pos, left: 0, height: 1, width: '100%', transformOrigin: 'left center' })
            }}
          />
        ))}

        {plan.tasks.map((task, idx) => {
          const r = task.target.rect;
          if (task.kind === 'box') {
            return (
              <div
                key={task.id}
                ref={(el) => {
                  taskRefs.current[idx] = el;
                }}
                style={{
                  position: 'absolute',
                  left: r.left,
                  top: r.top,
                  width: 0,
                  height: 0,
                  opacity: 0,
                  borderRadius: task.target.borderRadius,
                  border: `1px solid ${palette.boxStroke}`,
                  boxSizing: 'border-box'
                }}
              >
                <div
                  ref={(el) => {
                    fillRefs.current[idx] = el;
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0,
                    borderRadius: task.target.borderRadius,
                    backgroundColor:
                      task.target.backgroundColor !== 'rgba(0, 0, 0, 0)' && task.target.backgroundColor !== 'transparent'
                        ? task.target.backgroundColor
                        : palette.boxFill
                  }}
                />
                <span
                  ref={(el) => {
                    badgeRefs.current[idx] = el;
                  }}
                  style={{
                    position: 'absolute',
                    right: 0,
                    bottom: -22,
                    padding: '2px 6px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                    backgroundColor: palette.sizeBadgeBg,
                    color: palette.sizeBadgeText
                  }}
                >
                  0 × 0
                </span>
              </div>
            );
          }

          if (task.kind === 'media') {
            return (
              <div
                key={task.id}
                ref={(el) => {
                  taskRefs.current[idx] = el;
                }}
                style={{
                  position: 'absolute',
                  left: r.left,
                  top: r.top,
                  width: 0,
                  height: 0,
                  opacity: 0,
                  borderRadius: task.target.borderRadius || '6px',
                  border: `1px solid ${palette.boxStroke}`,
                  backgroundColor: palette.mediaFrameBg,
                  overflow: 'hidden'
                }}
              >
                <div
                  ref={(el) => {
                    mediaRevealRefs.current[idx] = el;
                  }}
                  style={{ position: 'absolute', inset: 0, clipPath: 'inset(0 0 100% 0)' }}
                >
                  {task.target.src ? (
                    <img
                      src={task.target.src}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'grayscale(100%)' }}
                    />
                  ) : null}
                </div>
                <div
                  ref={(el) => {
                    scanRefs.current[idx] = el;
                  }}
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 0,
                    height: 1,
                    opacity: 0,
                    backgroundColor: palette.mediaScanLine
                  }}
                />
                <span
                  ref={(el) => {
                    badgeRefs.current[idx] = el;
                  }}
                  style={{
                    position: 'absolute',
                    right: 4,
                    bottom: 4,
                    padding: '2px 6px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontVariantNumeric: 'tabular-nums',
                    backgroundColor: palette.sizeBadgeBg,
                    color: palette.sizeBadgeText
                  }}
                >
                  0 × 0
                </span>
              </div>
            );
          }

          return (
            <div
              key={task.id}
              ref={(el) => {
                taskRefs.current[idx] = el;
              }}
              style={{
                position: 'absolute',
                left: r.left,
                top: r.top,
                width: Math.max(r.width + 6, 40),
                minHeight: r.height,
                opacity: 0,
                fontFamily: task.target.fontFamily,
                fontSize: task.target.fontSize,
                fontWeight: task.target.fontWeight,
                lineHeight: task.target.lineHeight,
                letterSpacing: task.target.letterSpacing,
                textAlign: task.target.textAlign as React.CSSProperties['textAlign'],
                color: palette.textColor
              }}
            >
              <span
                ref={(el) => {
                  textSpanRefs.current[idx] = el;
                }}
              />
              <span
                ref={(el) => {
                  caretRefs.current[idx] = el;
                }}
                style={{
                  display: 'inline-block',
                  width: 1.5,
                  height: '0.92em',
                  marginLeft: 2,
                  verticalAlign: '-0.12em',
                  backgroundColor: palette.caretColor,
                  animation: 'swarmCaretBlink 0.56s steps(1, end) infinite'
                }}
              />
            </div>
          );
        })}

        {plan.cursors.map((cursor, idx) => (
          <div
            key={cursor.id}
            ref={(el) => {
              cursorRefs.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              willChange: 'transform, opacity',
              transform: `translate3d(${cursor.startX}px, ${cursor.startY}px, 0)`
            }}
          >
            <span
              ref={(el) => {
                cursorGlyphWrapRefs.current[idx] = el;
              }}
              data-mode="pointer"
              style={{ display: 'block' }}
            >
              <span data-glyph="pointer" style={{ display: 'block' }}>
                <CursorGlyph mode="pointer" palette={palette} />
              </span>
              <span data-glyph="crosshair" style={{ display: 'none' }}>
                <CursorGlyph mode="crosshair" palette={palette} />
              </span>
              <span data-glyph="ibeam" style={{ display: 'none' }}>
                <CursorGlyph mode="ibeam" palette={palette} />
              </span>
            </span>
            <span
              style={{
                position: 'absolute',
                left: 14,
                top: 14,
                padding: '2px 7px',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
                backgroundColor: palette.pillBg,
                color: palette.pillText,
                boxShadow: palette.pillShadow
              }}
            >
              {cursor.name}
            </span>
          </div>
        ))}
      </div>

      <button
        type="button"
        aria-label="Skip intro animation"
        onClick={() => revealLivePage(true)}
        style={{
          position: 'fixed',
          right: 20,
          bottom: 20,
          zIndex: 10000,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 14px',
          borderRadius: 999,
          border: `1px solid ${palette.skipBorder}`,
          backgroundColor: palette.skipBg,
          color: palette.skipText,
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          backdropFilter: 'blur(10px)'
        }}
      >
        <span>Skip</span>
        <kbd
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 10,
            opacity: 0.72
          }}
        >
          Esc
        </kbd>
      </button>
    </div>
  );
};

export default SwarmIntro;
