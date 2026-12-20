/**
 * DueToday — Minimal Monochrome "Swarm Rebuild" Landing Page Intro Overlay
 *
 * Plays once per browser session when a visitor first lands on the landing page,
 * walking visible above-the-fold DOM elements, rebuilding them in parallel with
 * 6–10 theme-adaptive monochrome cursors (crosshair box drags + W × H badges,
 * top-to-bottom media sweeps, I-beam rapid character typing + blinking caret,
 * hairline gray alignment guides), and smoothly fading out to reveal the live
 * interactive page.
 */

import {
  DEFAULT_TOTAL_DURATION_MS,
  SWARM_SESSION_KEY,
  buildSwarmPlan,
  clamp01,
  detectColorScheme,
  easeOutCubic,
  evaluateCursorPose,
  getMonochromePalette,
  selectSwarmTargets,
  shouldPlaySwarmIntro,
  stepSpring2D
} from './swarm-intro-core.js?v=1';

const SVG_NS = 'http://www.w3.org/2000/svg';

let activeCleanup = null;

function isDarkModeActive() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return true;
  const html = document.documentElement;
  const body = document.body;
  let prefersDark = false;
  try {
    prefersDark = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false;
  } catch {
    prefersDark = false;
  }
  return (
    detectColorScheme({
      htmlClassList: html?.classList,
      bodyClassList: body?.classList,
      htmlDataTheme: html?.getAttribute?.('data-theme') || '',
      bodyDataTheme: body?.getAttribute?.('data-theme') || '',
      prefersDark
    }) === 'dark'
  );
}

function prefersReducedMotionNow() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function readSessionSeen(storageKey) {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

function writeSessionSeen(storageKey) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(storageKey, '1');
    }
  } catch {
    // Ignore storage restriction
  }
}

function resolvePageBackground(palette) {
  try {
    const bodyBg = window.getComputedStyle(document.body).backgroundColor;
    if (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent') {
      return bodyBg;
    }
    const htmlBg = window.getComputedStyle(document.documentElement).backgroundColor;
    if (htmlBg && htmlBg !== 'rgba(0, 0, 0, 0)' && htmlBg !== 'transparent') {
      return htmlBg;
    }
  } catch {
    // Fall back to palette background
  }
  return palette.fallbackBg;
}

function isElementVisible(node, cs) {
  if (!node || !cs) return false;
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  const opacity = parseFloat(cs.opacity);
  if (Number.isFinite(opacity) && opacity < 0.05) return false;
  return true;
}

function readDirectOrCompactText(node) {
  const raw = String(node.textContent || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  return raw.length > 220 ? `${raw.slice(0, 217)}…` : raw;
}

function walkVisibleDomTargets(rootEl) {
  if (!rootEl || typeof window === 'undefined') return [];
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const candidates = [];
  let seq = 0;

  const pushCandidate = (node, kind, priority, extra = {}) => {
    const r = node.getBoundingClientRect();
    if (r.width < 12 || r.height < 10) return;
    if (r.bottom <= 0 || r.top >= vh + 12 || r.right <= 0 || r.left >= vw) return;
    const cs = window.getComputedStyle(node);
    if (!isElementVisible(node, cs)) return;

    candidates.push({
      id: `sw-${kind}-${seq++}`,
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
      borderColor: cs.borderColor || 'transparent',
      borderWidth: cs.borderTopWidth || '0px',
      fontFamily: cs.fontFamily || 'inherit',
      fontSize: parseFloat(cs.fontSize) || 15,
      fontWeight: cs.fontWeight || '500',
      lineHeight: cs.lineHeight || '1.35',
      letterSpacing: cs.letterSpacing || 'normal',
      textAlign: cs.textAlign || 'left',
      color: cs.color || '',
      ...extra
    });
  };

  // 1. Structural boxes, cards, sections, primary buttons
  const boxSelectors = [
    '.landing-topbar',
    '.hero-card',
    '.hero-preview-window',
    '.hero-mini-pulse',
    '.hero-mini-item',
    '.hero-mini-ai',
    '.hero-trust-strip',
    '.hero-trust-item',
    '.hero-btn-primary',
    '.hero-btn-secondary',
    '.landing-nav-actions .btn',
    '.feature-card',
    '.card'
  ];
  const seenNodes = new Set();
  for (const sel of boxSelectors) {
    const nodes = rootEl.querySelectorAll(sel);
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (seenNodes.has(node)) continue;
      seenNodes.add(node);
      const prio =
        sel === '.hero-card' || sel === '.landing-topbar'
          ? 100
          : sel === '.hero-preview-window' || sel === '.hero-btn-primary'
            ? 94
            : sel === '.hero-mini-pulse' || sel === '.hero-btn-secondary'
              ? 88
              : 74;
      const isButton = node.tagName === 'BUTTON' || node.classList.contains('btn');
      const buttonLabel = isButton ? readDirectOrCompactText(node) : '';
      pushCandidate(node, 'box', prio, { buttonLabel });
    }
  }

  // 2. Images & prominent SVG visual frames
  const mediaNodes = rootEl.querySelectorAll('img, picture, .brand-icon, .hero-mini-bar, .platform-icon-box');
  for (let i = 0; i < mediaNodes.length; i += 1) {
    const node = mediaNodes[i];
    if (seenNodes.has(node)) continue;
    seenNodes.add(node);
    const isImg = node.tagName === 'IMG';
    pushCandidate(node, 'media', isImg ? 96 : 82, {
      src: isImg ? node.currentSrc || node.getAttribute('src') || '' : '',
      alt: isImg ? node.getAttribute('alt') || '' : ''
    });
  }

  // 3. Headings, paragraphs, nav links, key labels
  const textSelectors = [
    { sel: 'h1, .hero-headline', prio: 100 },
    { sel: '.hero-subtitle', prio: 95 },
    { sel: '.brand-name', prio: 93 },
    { sel: '.hero-mini-item-copy strong', prio: 91 },
    { sel: '.hero-mini-stat strong', prio: 89 },
    { sel: '.landing-nav-link-label', prio: 86 },
    { sel: 'h2, h3', prio: 84 },
    { sel: '.hero-trust-label', prio: 81 },
    { sel: '.hero-eligibility-note', prio: 76 },
    { sel: 'p', prio: 64 }
  ];

  for (const { sel, prio } of textSelectors) {
    const nodes = rootEl.querySelectorAll(sel);
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (seenNodes.has(node)) continue;
      if (node.closest('.landing-nav-panel, .skip-link, .sr-only, noscript')) continue;
      const text = readDirectOrCompactText(node);
      if (!text || text.length < 2) continue;
      seenNodes.add(node);
      pushCandidate(node, 'text', prio, { text });
    }
  }

  return selectSwarmTargets(candidates, { viewportWidth: vw, viewportHeight: vh });
}

function createSvgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

/**
 * Builds crisp monochrome SVG cursor glyphs:
 * - pointer: classic architectural arrow with 1px contrasting outline
 * - crosshair: precision CAD/design crosshair for dragging rectangles
 * - ibeam: text editing I-beam for rapid typing
 */
function buildCursorSvg(mode, palette) {
  const svg = createSvgNode('svg', {
    viewBox: '0 0 24 24',
    width: '20',
    height: '20',
    class: `swarm-cursor-svg swarm-cursor-svg-${mode}`,
    'aria-hidden': 'true'
  });

  if (mode === 'crosshair') {
    const outlineAttrs = {
      stroke: palette.cursorOutline,
      'stroke-width': '3.4',
      'stroke-linecap': 'round'
    };
    const fillAttrs = {
      stroke: palette.cursorFill,
      'stroke-width': '1.6',
      'stroke-linecap': 'round'
    };
    svg.appendChild(createSvgNode('line', { x1: '12', y1: '3', x2: '12', y2: '21', ...outlineAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '3', y1: '12', x2: '21', y2: '12', ...outlineAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '12', y1: '3', x2: '12', y2: '21', ...fillAttrs }));
    svg.appendChild(createSvgNode('line', { x1: '3', y1: '12', x2: '21', y2: '12', ...fillAttrs }));
    return svg;
  }

  if (mode === 'ibeam') {
    const pathD = 'M8 4 H16 M12 4 V20 M8 20 H16';
    svg.appendChild(
      createSvgNode('path', {
        d: pathD,
        fill: 'none',
        stroke: palette.cursorOutline,
        'stroke-width': '3.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    );
    svg.appendChild(
      createSvgNode('path', {
        d: pathD,
        fill: 'none',
        stroke: palette.cursorFill,
        'stroke-width': '1.55',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    );
    return svg;
  }

  // Pointer arrow (solid fill + crisp 1px contrasting outline)
  svg.appendChild(
    createSvgNode('path', {
      d: 'M4.5 3.2 L4.5 18.8 L8.9 14.7 L12.2 21.1 L14.6 19.9 L11.4 13.6 L17.4 13.6 Z',
      fill: palette.cursorFill,
      stroke: palette.cursorOutline,
      'stroke-width': '1.25',
      'stroke-linejoin': 'round',
      'paint-order': 'stroke'
    })
  );
  return svg;
}

/**
 * Starts the minimal monochrome Swarm Rebuild intro overlay over `targetRoot`.
 * Returns a cancel/cleanup function or `null` if skipped (reduced motion / already seen).
 */
export function startLandingSwarmIntro(
  targetRoot,
  {
    storageKey = SWARM_SESSION_KEY,
    durationMs = DEFAULT_TOTAL_DURATION_MS,
    forceReplay = false,
    onComplete = null
  } = {}
) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !targetRoot) {
    return null;
  }

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const reducedMotion = prefersReducedMotionNow();
  const alreadySeen = readSessionSeen(storageKey);
  const search = window.location?.search || '';

  if (!shouldPlaySwarmIntro({ reducedMotion, alreadySeen, search, forceReplay })) {
    if (typeof onComplete === 'function') onComplete({ skipped: true });
    return null;
  }

  // Capture visible DOM targets BEFORE hiding the real page underneath
  const targets = walkVisibleDomTargets(targetRoot);
  if (!targets.length) {
    writeSessionSeen(storageKey);
    if (typeof onComplete === 'function') onComplete({ skipped: true });
    return null;
  }

  const scheme = isDarkModeActive() ? 'dark' : 'light';
  const palette = getMonochromePalette(scheme);
  const bgColor = resolvePageBackground(palette);
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;

  const plan = buildSwarmPlan(targets, {
    viewportWidth: vw,
    viewportHeight: vh,
    totalDurationMs: durationMs
  });

  // Mark session seen immediately so back-navigation or reload won't replay
  writeSessionSeen(storageKey);

  // Build single fixed overlay layer
  const overlay = document.createElement('div');
  overlay.className = `swarm-intro-overlay is-${scheme}`;
  overlay.setAttribute('data-testid', 'swarm-intro-overlay');
  overlay.setAttribute('data-swarm-theme', scheme);
  overlay.setAttribute('data-swarm-state', 'playing');
  overlay.setAttribute('role', 'presentation');
  overlay.style.backgroundColor = bgColor;
  overlay.style.setProperty('--swarm-bg', bgColor);
  overlay.style.setProperty('--swarm-box-stroke', palette.boxStroke);
  overlay.style.setProperty('--swarm-box-fill', palette.boxFill);
  overlay.style.setProperty('--swarm-handle-fill', palette.handleFill);
  overlay.style.setProperty('--swarm-handle-stroke', palette.handleStroke);
  overlay.style.setProperty('--swarm-badge-bg', palette.sizeBadgeBg);
  overlay.style.setProperty('--swarm-badge-text', palette.sizeBadgeText);
  overlay.style.setProperty('--swarm-guide-line', palette.guideLine);
  overlay.style.setProperty('--swarm-media-bg', palette.mediaFrameBg);
  overlay.style.setProperty('--swarm-media-scan', palette.mediaScanLine);
  overlay.style.setProperty('--swarm-caret', palette.caretColor);
  overlay.style.setProperty('--swarm-skip-bg', palette.skipBg);
  overlay.style.setProperty('--swarm-skip-border', palette.skipBorder);
  overlay.style.setProperty('--swarm-skip-text', palette.skipText);

  const stage = document.createElement('div');
  stage.className = 'swarm-intro-stage';
  stage.setAttribute('aria-hidden', 'true');
  overlay.appendChild(stage);

  // 1. Hairline gray alignment guides
  const guideNodes = plan.guides.map((g) => {
    const el = document.createElement('div');
    el.className = `swarm-guide swarm-guide-${g.axis}`;
    if (g.axis === 'x') {
      el.style.left = `${g.pos}px`;
    } else {
      el.style.top = `${g.pos}px`;
    }
    stage.appendChild(el);
    return { guide: g, el };
  });

  // 2. Task proxy layers (boxes, media frames, typed text blocks)
  const taskViews = plan.tasks.map((task) => {
    const r = task.target.rect;

    if (task.kind === 'box') {
      const boxEl = document.createElement('div');
      boxEl.className = 'swarm-box';
      boxEl.style.left = `${r.left}px`;
      boxEl.style.top = `${r.top}px`;
      boxEl.style.width = '0px';
      boxEl.style.height = '0px';
      boxEl.style.borderRadius = task.target.borderRadius || '0px';

      const fillEl = document.createElement('div');
      fillEl.className = 'swarm-box-fill';
      fillEl.style.borderRadius = task.target.borderRadius || '0px';
      const hasRealBg =
        task.target.backgroundColor &&
        task.target.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        task.target.backgroundColor !== 'transparent';
      fillEl.style.backgroundColor = hasRealBg ? task.target.backgroundColor : palette.boxFill;
      if (task.target.borderWidth && task.target.borderWidth !== '0px') {
        fillEl.style.border = `${task.target.borderWidth} solid ${palette.boxStroke}`;
      }
      if (task.target.buttonLabel) {
        const labelEl = document.createElement('span');
        labelEl.className = 'swarm-box-btn-label';
        labelEl.textContent = task.target.buttonLabel;
        labelEl.style.fontFamily = task.target.fontFamily;
        labelEl.style.fontSize = `${task.target.fontSize}px`;
        labelEl.style.fontWeight = task.target.fontWeight;
        labelEl.style.color = task.target.color || palette.textFallback;
        fillEl.appendChild(labelEl);
      }
      boxEl.appendChild(fillEl);

      // Four monochrome corner handles
      for (const corner of ['tl', 'tr', 'bl', 'br']) {
        const h = document.createElement('span');
        h.className = `swarm-handle swarm-handle-${corner}`;
        boxEl.appendChild(h);
      }

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'swarm-size-badge';
      sizeBadge.textContent = '0 × 0';
      boxEl.appendChild(sizeBadge);

      stage.appendChild(boxEl);
      return { task, el: boxEl, fillEl, sizeBadge };
    }

    if (task.kind === 'media') {
      const frameEl = document.createElement('div');
      frameEl.className = 'swarm-media';
      frameEl.style.left = `${r.left}px`;
      frameEl.style.top = `${r.top}px`;
      frameEl.style.width = '0px';
      frameEl.style.height = '0px';
      frameEl.style.borderRadius = task.target.borderRadius || '6px';

      const contentEl = document.createElement('div');
      contentEl.className = 'swarm-media-reveal';
      contentEl.style.borderRadius = task.target.borderRadius || '6px';
      if (task.target.src) {
        const img = document.createElement('img');
        img.src = task.target.src;
        img.alt = '';
        img.className = 'swarm-media-img';
        img.referrerPolicy = 'no-referrer';
        contentEl.appendChild(img);
      } else {
        contentEl.classList.add('is-abstract');
      }
      frameEl.appendChild(contentEl);

      const scanLine = document.createElement('div');
      scanLine.className = 'swarm-media-scan';
      frameEl.appendChild(scanLine);

      const sizeBadge = document.createElement('span');
      sizeBadge.className = 'swarm-size-badge';
      sizeBadge.textContent = '0 × 0';
      frameEl.appendChild(sizeBadge);

      stage.appendChild(frameEl);
      return { task, el: frameEl, contentEl, scanLine, sizeBadge };
    }

    // Text / heading typing block
    const textWrap = document.createElement('div');
    textWrap.className = 'swarm-text-block';
    textWrap.style.left = `${r.left}px`;
    textWrap.style.top = `${r.top}px`;
    textWrap.style.width = `${Math.max(r.width + 6, 40)}px`;
    textWrap.style.minHeight = `${r.height}px`;
    textWrap.style.fontFamily = task.target.fontFamily;
    textWrap.style.fontSize = `${task.target.fontSize}px`;
    textWrap.style.fontWeight = task.target.fontWeight;
    textWrap.style.lineHeight = task.target.lineHeight;
    textWrap.style.letterSpacing = task.target.letterSpacing;
    textWrap.style.textAlign = task.target.textAlign;
    textWrap.style.color = palette.textFallback;

    const spanEl = document.createElement('span');
    spanEl.className = 'swarm-text-content';
    const caretEl = document.createElement('span');
    caretEl.className = 'swarm-text-caret';
    textWrap.appendChild(spanEl);
    textWrap.appendChild(caretEl);

    stage.appendChild(textWrap);
    return { task, el: textWrap, spanEl, caretEl, lastLen: -1 };
  });

  // 3. Spawn 6-10 monochrome cursors with name-tag pills
  const cursorViews = plan.cursors.map((cursor) => {
    const wrap = document.createElement('div');
    wrap.className = 'swarm-cursor';
    wrap.setAttribute('data-swarm-cursor', cursor.name);
    wrap.style.transform = `translate3d(${cursor.startX}px, ${cursor.startY}px, 0)`;

    const glyphHost = document.createElement('span');
    glyphHost.className = 'swarm-cursor-glyph';
    const pointerSvg = buildCursorSvg('pointer', palette);
    const crosshairSvg = buildCursorSvg('crosshair', palette);
    const ibeamSvg = buildCursorSvg('ibeam', palette);
    crosshairSvg.style.display = 'none';
    ibeamSvg.style.display = 'none';
    glyphHost.appendChild(pointerSvg);
    glyphHost.appendChild(crosshairSvg);
    glyphHost.appendChild(ibeamSvg);

    const pill = document.createElement('span');
    pill.className = 'swarm-cursor-pill';
    pill.textContent = cursor.name;
    pill.style.backgroundColor = palette.pillBg;
    pill.style.color = palette.pillText;
    pill.style.boxShadow = palette.pillShadow;

    wrap.appendChild(glyphHost);
    wrap.appendChild(pill);
    stage.appendChild(wrap);

    return {
      cursor,
      el: wrap,
      svgs: { pointer: pointerSvg, crosshair: crosshairSvg, ibeam: ibeamSvg },
      mode: 'pointer',
      spring: { x: cursor.startX, y: cursor.startY, vx: 0, vy: 0 }
    };
  });

  // 4. Subtle monochrome Skip button in bottom-right corner
  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'swarm-skip-btn';
  skipBtn.setAttribute('aria-label', 'Skip intro animation');
  skipBtn.innerHTML = '<span>Skip</span><kbd class="swarm-skip-kbd">Esc</kbd>';
  overlay.appendChild(skipBtn);

  // Hide real page underneath without affecting layout geometry
  targetRoot.classList.add('swarm-underlay-hidden');
  document.body.appendChild(overlay);

  let rafId = 0;
  let safetyTimer = 0;
  let fadeTimer = 0;
  let finished = false;
  let fading = false;
  let startTs = 0;
  let lastTs = 0;

  const revealRealPageAndTeardown = ({ immediate = false } = {}) => {
    if (finished) return;
    if (fading && !immediate) return;

    if (immediate) {
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (safetyTimer) clearTimeout(safetyTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
      window.removeEventListener('keydown', onKeyDown);
      targetRoot.classList.remove('swarm-underlay-hidden');
      overlay.setAttribute('data-swarm-state', 'done');
      overlay.style.pointerEvents = 'none';
      overlay.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
      if (typeof onComplete === 'function') onComplete({ skipped: true });
      return;
    }

    fading = true;
    targetRoot.classList.remove('swarm-underlay-hidden');
    overlay.setAttribute('data-swarm-state', 'fading');
    overlay.style.pointerEvents = 'none';
    overlay.classList.add('is-fading-out');

    fadeTimer = window.setTimeout(() => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (safetyTimer) clearTimeout(safetyTimer);
      window.removeEventListener('keydown', onKeyDown);
      overlay.setAttribute('data-swarm-state', 'done');
      overlay.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
      if (typeof onComplete === 'function') onComplete({ skipped: false });
    }, plan.fadeOutMs + 40);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      revealRealPageAndTeardown({ immediate: true });
    }
  };

  skipBtn.addEventListener('click', () => {
    revealRealPageAndTeardown({ immediate: true });
  });
  window.addEventListener('keydown', onKeyDown);

  const renderFrame = (ts) => {
    if (finished) return;
    if (!startTs) {
      startTs = ts;
      lastTs = ts;
    }
    const elapsedMs = ts - startTs;
    const dtSec = Math.max(0.001, (ts - lastTs) / 1000);
    lastTs = ts;

    // 1. Hairline alignment guides slide in & retract
    for (let i = 0; i < guideNodes.length; i += 1) {
      const { guide, el } = guideNodes[i];
      if (elapsedMs < guide.startMs) {
        el.style.opacity = '0';
      } else if (elapsedMs <= guide.endMs) {
        const enterP = easeOutCubic((elapsedMs - guide.startMs) / 260);
        const exitP = elapsedMs > guide.endMs - 260 ? 1 - clamp01((elapsedMs - (guide.endMs - 260)) / 260) : 1;
        el.style.opacity = String((enterP * exitP).toFixed(3));
        el.style.transform = guide.axis === 'x' ? `scaleY(${enterP.toFixed(3)})` : `scaleX(${enterP.toFixed(3)})`;
      } else {
        el.style.opacity = '0';
      }
    }

    // 2. Tasks (boxes, media sweeps, character-by-character typing)
    for (let i = 0; i < taskViews.length; i += 1) {
      const view = taskViews[i];
      const { task } = view;
      const r = task.target.rect;

      if (elapsedMs < task.actionStartMs) {
        view.el.style.opacity = '0';
        continue;
      }

      const rawP = clamp01(
        (elapsedMs - task.actionStartMs) / Math.max(1, task.actionEndMs - task.actionStartMs)
      );

      if (task.kind === 'box') {
        const dragP = easeOutCubic(rawP);
        const curW = Math.max(2, Math.round(r.width * dragP));
        const curH = Math.max(2, Math.round(r.height * dragP));
        view.el.style.opacity = '1';
        view.el.style.width = `${curW}px`;
        view.el.style.height = `${curH}px`;
        view.sizeBadge.textContent = `${curW} × ${curH}`;

        const doneElapsed = elapsedMs - task.actionEndMs;
        if (doneElapsed >= 0) {
          const fillP = easeOutCubic(clamp01(doneElapsed / task.fadeInMs));
          view.fillEl.style.opacity = String(fillP.toFixed(3));
          view.el.classList.add('is-settled');
          view.sizeBadge.style.opacity = String(Math.max(0, 1 - fillP * 1.4).toFixed(3));
        } else {
          view.fillEl.style.opacity = '0';
          view.sizeBadge.style.opacity = '1';
        }
      } else if (task.kind === 'media') {
        view.el.style.opacity = '1';
        if (rawP < 0.52) {
          const dragP = easeOutCubic(rawP / 0.52);
          const curW = Math.max(2, Math.round(r.width * dragP));
          const curH = Math.max(2, Math.round(r.height * dragP));
          view.el.style.width = `${curW}px`;
          view.el.style.height = `${curH}px`;
          view.sizeBadge.textContent = `${curW} × ${curH}`;
          view.sizeBadge.style.opacity = '1';
          view.contentEl.style.clipPath = 'inset(0 0 100% 0)';
          view.scanLine.style.opacity = '0';
        } else {
          const sweepP = easeOutCubic((rawP - 0.52) / 0.48);
          view.el.style.width = `${r.width}px`;
          view.el.style.height = `${r.height}px`;
          view.sizeBadge.style.opacity = String(Math.max(0, 1 - sweepP * 2.2).toFixed(3));
          const remainPct = Math.max(0, Math.round((1 - sweepP) * 100));
          view.contentEl.style.clipPath = `inset(0 0 ${remainPct}% 0)`;
          view.scanLine.style.opacity = sweepP < 0.98 ? '1' : '0';
          view.scanLine.style.transform = `translate3d(0, ${Math.round(r.height * sweepP)}px, 0)`;
          if (sweepP >= 0.98) {
            view.el.classList.add('is-settled');
          }
        }
      } else {
        // Rapid character-by-character typing with blinking caret
        const fullText = task.target.text || '';
        const typeP = easeOutCubic(rawP);
        const charCount = Math.min(fullText.length, Math.max(1, Math.ceil(fullText.length * typeP)));
        view.el.style.opacity = '1';
        if (charCount !== view.lastLen) {
          view.lastLen = charCount;
          view.spanEl.textContent = fullText.slice(0, charCount);
        }
        const isTyping = elapsedMs >= task.actionStartMs && elapsedMs <= task.actionEndMs + 40;
        view.caretEl.style.opacity = isTyping ? '1' : '0';
      }
    }

    // 3. Smooth spring-driven monochrome cursors
    for (let i = 0; i < cursorViews.length; i += 1) {
      const cv = cursorViews[i];
      const pose = evaluateCursorPose(cv.cursor, elapsedMs, plan.fadeStartMs);
      cv.spring = stepSpring2D(cv.spring, pose.x, pose.y, dtSec, {
        stiffness: 240,
        damping: 25
      });
      cv.el.style.transform = `translate3d(${cv.spring.x.toFixed(1)}px, ${cv.spring.y.toFixed(1)}px, 0)`;
      cv.el.style.opacity = String(pose.opacity.toFixed(3));
      cv.el.classList.toggle('is-flipped-x', cv.spring.x > vw - 86);

      if (cv.mode !== pose.mode) {
        cv.svgs[cv.mode].style.display = 'none';
        cv.svgs[pose.mode].style.display = 'block';
        cv.mode = pose.mode;
        cv.el.setAttribute('data-cursor-mode', pose.mode);
      }
    }

    if (elapsedMs >= plan.fadeStartMs && !fading) {
      revealRealPageAndTeardown({ immediate: false });
    }

    if (!finished) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  // Hard safety ceiling guarantees the real page is ALWAYS revealed even if rAF is throttled
  safetyTimer = window.setTimeout(() => {
    revealRealPageAndTeardown({ immediate: false });
  }, plan.totalDurationMs + 250);

  const cleanup = () => {
    revealRealPageAndTeardown({ immediate: true });
  };
  activeCleanup = cleanup;
  return cleanup;
}
