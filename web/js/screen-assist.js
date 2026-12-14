import {
  AI_MODEL_OPTIONS,
  aiModelChoiceShortLabel,
  effectiveAiModelChoice,
  isModelChoiceAllowed,
  recommendCircleToSearchModel,
  renderFormattedAiText
} from './ai.js?v=87';

const MAX_CAPTURE_WIDTH = 1600;
const PIP_WIDTH = 450;
const PIP_HEIGHT = 600;
const PIP_CIRCLE_WIDTH = 740;
const PIP_CIRCLE_HEIGHT = 560;
const PIP_MIN_WIDTH = 380;
const PIP_MIN_HEIGHT = 82;
const PIP_CIRCLING_MINI_WIDTH = 240;
const PIP_CIRCLING_MINI_HEIGHT = 56;
const MIN_REGION_FRACTION = 0.02;

export function isScreenShareSupported() {
  return Boolean(
    typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === 'function'
  );
}

export function isDocumentPipSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      'documentPictureInPicture' in window &&
      typeof window.documentPictureInPicture?.requestWindow === 'function'
  );
}

export function isVideoPipSupported() {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return false;
  }
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
    return false;
  }
  const probe = document.createElement('video');
  return Boolean(
    (document.pictureInPictureEnabled && typeof probe.requestPictureInPicture === 'function') ||
      typeof probe.webkitSetPresentationMode === 'function'
  );
}

export function isFloatingWindowSupported() {
  return isDocumentPipSupported() || isVideoPipSupported();
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function normalizeCropRect(rect) {
  if (!rect) return null;
  const x = clamp01(Number(rect.x) || 0);
  const y = clamp01(Number(rect.y) || 0);
  const w = clamp01(Number(rect.w) || 0);
  const h = clamp01(Number(rect.h) || 0);
  if (w < MIN_REGION_FRACTION || h < MIN_REGION_FRACTION) return null;
  const clampedW = Math.min(w, 1 - x);
  const clampedH = Math.min(h, 1 - y);
  if (clampedW < MIN_REGION_FRACTION || clampedH < MIN_REGION_FRACTION) return null;
  return { x, y, w: clampedW, h: clampedH };
}

/**
 * Computes the rendered rectangle of a video inside an object-fit: contain box
 * so pointer coordinates map accurately onto the actual shared screen pixels.
 */
function computeContainedRect(containerW, containerH, mediaW, mediaH) {
  if (!containerW || !containerH || !mediaW || !mediaH) {
    return { x: 0, y: 0, w: containerW, h: containerH };
  }
  const containerRatio = containerW / containerH;
  const mediaRatio = mediaW / mediaH;
  let w = containerW;
  let h = containerH;
  let x = 0;
  let y = 0;
  if (mediaRatio > containerRatio) {
    w = containerW;
    h = containerW / mediaRatio;
    y = (containerH - h) / 2;
  } else {
    h = containerH;
    w = containerH * mediaRatio;
    x = (containerW - w) / 2;
  }
  return { x, y, w, h };
}

function normalizeThemeHex(hex, fallback) {
  const cleaned = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned.split('').map((c) => c + c).join('').toUpperCase()}`;
  }
  return fallback;
}

function themeHexToRgb(hex) {
  const clean = normalizeThemeHex(hex, '#FFFFFF').slice(1);
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function themeRgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[c(r), c(g), c(b)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function themeMixHex(hexA, hexB, weightB) {
  const [r1, g1, b1] = themeHexToRgb(hexA);
  const [r2, g2, b2] = themeHexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return themeRgbToHex(r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w);
}

function themeLuminance(hex) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = themeHexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function themeHexRgba(hex, alpha) {
  const [r, g, b] = themeHexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveScreenAssistTheme(rawPalette) {
  const rootStyle = typeof document !== 'undefined' && document.documentElement
    ? getComputedStyle(document.documentElement)
    : null;
  const fallbackBg = normalizeThemeHex(rootStyle?.getPropertyValue('--bg'), '#030305');
  const fallbackAccent = normalizeThemeHex(rootStyle?.getPropertyValue('--primary'), '#FFFFFF');
  const fallbackSecondary = normalizeThemeHex(rootStyle?.getPropertyValue('--secondary'), '#D4D4DF');

  const bgHex = normalizeThemeHex(rawPalette?.bgHex, fallbackBg);
  const accentHex = normalizeThemeHex(rawPalette?.accentHex, fallbackAccent);
  const secondaryHex = normalizeThemeHex(rawPalette?.secondaryHex, fallbackSecondary);
  const tintHex = normalizeThemeHex(rawPalette?.tintHex, '#FFFFFF');
  const tintDensity = Math.max(0, Math.min(1, Number(rawPalette?.tintDensity) || 0));

  const isLight = themeLuminance(bgHex) > 0.45;
  const isDefaultMono =
    bgHex === '#030305' && accentHex === '#FFFFFF' && tintDensity <= 0.005;

  const ink = isLight ? '#0E0E12' : '#FFFFFF';
  const muted = isLight ? '#5A5A66' : 'rgba(255, 255, 255, 0.66)';
  const onAccent = themeLuminance(accentHex) > 0.44 ? '#0E0E12' : '#FFFFFF';

  const surface = isLight ? themeMixHex(bgHex, '#FFFFFF', 0.74) : themeMixHex(bgHex, '#FFFFFF', 0.072);
  const surfaceVariant = isLight ? themeMixHex(bgHex, '#0E0E12', 0.06) : themeMixHex(bgHex, '#FFFFFF', 0.12);
  const glassBg = themeHexRgba(
    tintDensity > 0.02 ? themeMixHex(surface, tintHex, tintDensity * 0.18) : surface,
    isLight ? 0.78 : 0.66
  );
  const glassBgHover = themeHexRgba(
    tintDensity > 0.02 ? themeMixHex(surfaceVariant, tintHex, tintDensity * 0.2) : surfaceVariant,
    isLight ? 0.9 : 0.82
  );
  const rimBase = tintDensity > 0.05 ? tintHex : isLight ? '#0E0E12' : '#FFFFFF';
  const glassBorder = themeHexRgba(rimBase, isLight ? 0.15 : 0.18);
  const glassRimStrong = themeHexRgba(rimBase, isLight ? 0.28 : 0.36);

  const glowBase = tintDensity > 0.01
    ? tintHex
    : accentHex !== '#FFFFFF' && accentHex !== '#111116'
      ? accentHex
      : isLight
        ? '#B4B8C4'
        : '#DCE0EE';
  const glowColor = themeHexRgba(glowBase, isLight ? 0.16 + tintDensity * 0.1 : 0.08 + tintDensity * 0.14);
  const gridLine = isLight ? 'rgba(14, 14, 18, 0.055)' : 'rgba(255, 255, 255, 0.04)';

  const accentSoft = themeHexRgba(accentHex, isLight ? 0.12 : 0.15);
  const accentSoftHover = themeHexRgba(accentHex, isLight ? 0.2 : 0.24);
  const accentBorder = themeHexRgba(accentHex, isLight ? 0.34 : 0.42);
  const accentShadow = themeHexRgba(accentHex, isLight ? 0.22 : 0.26);

  const auraMid = isDefaultMono ? '#B8B8C6' : secondaryHex;
  const auraEnd = tintDensity > 0.04 ? tintHex : accentHex;
  const lassoStops = [accentHex, auraMid, auraEnd];

  const answerHighlightBase = isDefaultMono
    ? isLight
      ? '#1F7A63'
      : '#FFFFFF'
    : accentHex;

  return {
    bgHex,
    accentHex,
    secondaryHex,
    tintHex,
    tintDensity,
    isLight,
    ink,
    muted,
    onAccent,
    surface,
    surfaceVariant,
    glassBg,
    glassBgHover,
    glassBorder,
    glassRimStrong,
    glowColor,
    gridLine,
    accentSoft,
    accentSoftHover,
    accentBorder,
    accentShadow,
    auraMid,
    auraEnd,
    lassoStops,
    scrim: themeHexRgba(bgHex, isLight ? 0.46 : 0.58),
    inputBg: themeHexRgba(surface, isLight ? 0.88 : 0.78),
    bodyBg: themeHexRgba(surface, isLight ? 0.74 : 0.56),
    headingColor: isLight ? themeMixHex(accentHex, '#0E0E12', 0.22) : themeMixHex(accentHex, '#FFFFFF', 0.22),
    codeBg: isLight ? 'rgba(14, 14, 18, 0.08)' : 'rgba(255, 255, 255, 0.11)',
    answerBg: themeHexRgba(answerHighlightBase, isLight ? 0.13 : 0.14),
    answerBorder: themeHexRgba(answerHighlightBase, isLight ? 0.34 : 0.38),
    answerInk: ink,
    shimmerMid: themeHexRgba(accentHex, isLight ? 0.18 : 0.22),
    shimmerEdge: isLight ? 'rgba(14, 14, 18, 0.06)' : 'rgba(255, 255, 255, 0.06)',
    dangerBg: isLight ? 'rgba(200, 43, 82, 0.12)' : 'rgba(200, 43, 82, 0.22)',
    dangerBgHover: isLight ? 'rgba(200, 43, 82, 0.2)' : 'rgba(200, 43, 82, 0.34)',
    dangerBorder: isLight ? 'rgba(200, 43, 82, 0.36)' : 'rgba(244, 114, 142, 0.44)',
    dangerFg: isLight ? '#9E1B3B' : '#FFD6DE',
    dangerStrong: isLight ? '#B81D42' : '#D63054'
  };
}

function createSparkleSvg(doc, size = 20, idSuffix = 'pip', stopsColors = ['#FFFFFF', '#D4D4DF', '#FFFFFF']) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');

  const defs = doc.createElementNS(ns, 'defs');
  const grad = doc.createElementNS(ns, 'linearGradient');
  grad.setAttribute('id', `gem-grad-${idSuffix}`);
  grad.setAttribute('data-gem-sparkle-grad', '1');
  grad.setAttribute('x1', '0%');
  grad.setAttribute('y1', '0%');
  grad.setAttribute('x2', '100%');
  grad.setAttribute('y2', '100%');

  const stops = [
    ['0%', stopsColors[0] || '#FFFFFF'],
    ['50%', stopsColors[1] || '#D4D4DF'],
    ['100%', stopsColors[2] || '#FFFFFF']
  ];
  for (const [offset, color] of stops) {
    const s = doc.createElementNS(ns, 'stop');
    s.setAttribute('offset', offset);
    s.setAttribute('stop-color', color);
    grad.appendChild(s);
  }
  defs.appendChild(grad);
  svg.appendChild(defs);

  const path = doc.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M12 2C12.8 7.2 16.8 11.2 22 12C16.8 12.8 12.8 16.8 12 22C11.2 16.8 7.2 12.8 2 12C7.2 11.2 11.2 7.2 12 2Z'
  );
  path.setAttribute('fill', `url(#gem-grad-${idSuffix})`);
  svg.appendChild(path);
  return svg;
}

/**
 * Manages live browser screen sharing via getDisplayMedia() with true full-screen
 * Circle-to-Search on-screen circling, manual/on-demand solving (no auto-scan),
 * instant Stop Solving, and an optional always-on-top floating answer window.
 */
export function createScreenAssistController({
  onStateChange,
  onAnalyzeFrame,
  onSaveAnswerToChat,
  onBeforeShowAnswer,
  getModelState,
  getThemePalette,
  onSelectModel,
  onToast
}) {
  let activeTheme = resolveScreenAssistTheme(getThemePalette?.());
  let stream = null;
  let videoEl = null;
  let captureCanvas = null;
  let captureCtx = null;
  let lastCapturedFrame = null;
  let stagedCropFrame = null;
  let lastCircledFrame = null;
  let solveGeneration = 0;

  // Anti-hall-of-mirrors external screen snapshot cache (used when sharing Entire Screen)
  let lastExternalScreenFrame = null;
  let externalCaptureTimer = null;
  let externalBlurTimeout = null;
  let externalWatcherAttached = false;

  // 3-second delayed screen capture state
  let countdownTimer = null;
  let savedDocTitle = null;

  // Full-screen on-screen Circle-to-Search overlay state
  let overlayRoot = null;
  let overlayWindow = null;
  let overlayCleanupFns = [];
  let overlaySyncModelFn = null;
  let overlaySyncThemeFn = null;
  let overlayRefreshFn = null;
  let overlayLockTimer = null;

  // Optional Document PiP floating pop-up state (Chrome / Edge / Windows / Chromebook / Brave / Arc)
  let pipWindow = null;
  let pipVideoEl = null;
  let pipLiveVideoEl = null;
  let pipCircleMode = false;
  let pipMinimized = true;
  let pipClearLassoFn = null;
  let pipResizeLassoFn = null;
  let lastPipBodySignature = '';
  let lastPipTargetSize = { w: 0, h: 0 };
  let restorePipAfterCircle = false;
  let pendingPipReopen = false;
  let restorePillRoot = null;
  let pendingPipPromoteHandler = null;
  let pendingPipKeyHandler = null;
  let capturingCleanFrame = false;
  let mainTabRecentlyActive = typeof document !== 'undefined' ? !document.hidden : true;
  let mainBlurCheckTimer = null;

  // In-page minimized / expandable floating pop-up fallback (when Document PiP is unavailable)
  let miniPopupRoot = null;
  let miniPopupExpanded = false;
  let miniPopupPos = null; // { left, top } once dragged
  let lastMiniBodySignature = '';

  // Canvas-to-Video PiP fallback state (Safari / Firefox)
  let videoPipCanvas = null;
  let videoPipCtx = null;
  let videoPipEl = null;
  let videoPipStream = null;

  const current = {
    active: false,
    analyzing: false,
    overlayOpen: false,
    displaySurface: '', // '' | 'browser' | 'window' | 'monitor'
    countdownSec: 0,
    pipOpen: false,
    pipMode: 'none', // 'none' | 'document' | 'video'
    pipMinimized: true,
    cropRect: null, // null (full screen) | { x, y, w, h } normalized 0..1
    pendingAsk: false,
    status: 'Idle',
    answer: '',
    error: '',
    previewDataUrl: '',
    fullFrameDataUrl: '',
    lastUsedModel: '',
    updatedAt: 0
  };

  function emit() {
    current.pipMinimized = pipMinimized;
    onStateChange({ ...current });
    syncPipWindow();
    syncMiniPopup();
  }

  function isCanvasBlankBlack(ctx, width, height) {
    if (!ctx || width < 4 || height < 4) return false;
    try {
      const cols = 6;
      const rows = 6;
      for (let r = 0; r < rows; r += 1) {
        const y = Math.min(height - 1, Math.floor(((r + 0.5) / rows) * height));
        for (let c = 0; c < cols; c += 1) {
          const x = Math.min(width - 1, Math.floor(((c + 0.5) / cols) * width));
          const px = ctx.getImageData(x, y, 1, 1).data;
          if (px[0] > 4 || px[1] > 4 || px[2] > 4) {
            return false;
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function captureFromSourceElement(
    sourceEl,
    { cropRect = null, maxWidth = MAX_CAPTURE_WIDTH, rejectBlack = false } = {}
  ) {
    if (!sourceEl) return null;
    const isVideo = String(sourceEl.tagName || '').toUpperCase() === 'VIDEO';
    if (isVideo && (sourceEl.readyState < 2 || !sourceEl.videoWidth || !sourceEl.videoHeight)) {
      return null;
    }
    const vw = isVideo
      ? sourceEl.videoWidth
      : sourceEl.displayWidth || sourceEl.codedWidth || sourceEl.naturalWidth || sourceEl.width || 0;
    const vh = isVideo
      ? sourceEl.videoHeight
      : sourceEl.displayHeight || sourceEl.codedHeight || sourceEl.naturalHeight || sourceEl.height || 0;
    if (!vw || !vh) return null;

    const norm = normalizeCropRect(cropRect);
    const sx = norm ? Math.round(vw * norm.x) : 0;
    const sy = norm ? Math.round(vh * norm.y) : 0;
    const sw = norm ? Math.max(8, Math.round(vw * norm.w)) : vw;
    const sh = norm ? Math.max(8, Math.round(vh * norm.h)) : vh;

    const scale = Math.min(1, maxWidth / Math.max(sw, sh));
    const targetW = Math.max(1, Math.round(sw * scale));
    const targetH = Math.max(1, Math.round(sh * scale));

    if (!captureCanvas) {
      captureCanvas = document.createElement('canvas');
      captureCtx = captureCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!captureCtx) return null;
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
    captureCtx.drawImage(sourceEl, sx, sy, sw, sh, 0, 0, targetW, targetH);

    if (rejectBlack && isCanvasBlankBlack(captureCtx, targetW, targetH)) {
      return null;
    }

    const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.9);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    return {
      dataUrl,
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg',
      hasCustomRegion: Boolean(norm),
      width: targetW,
      height: targetH,
      capturedAt: Date.now()
    };
  }

  function captureJpegFrame({
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH,
    preferredVideo = null,
    rejectBlack = !cropRect
  } = {}) {
    const candidates = [preferredVideo, pipLiveVideoEl, pipVideoEl, videoEl].filter(Boolean);
    for (const src of candidates) {
      const frame = captureFromSourceElement(src, { cropRect, maxWidth, rejectBlack });
      if (frame) return frame;
    }
    return null;
  }

  async function grabTrackVideoFrameAsync({
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH,
    minWaitMs = 0,
    discardInitialCount = 0,
    timeoutMs = 700
  } = {}) {
    const track = stream?.getVideoTracks?.()[0];
    if (
      !track ||
      track.readyState !== 'live' ||
      typeof window.MediaStreamTrackProcessor !== 'function'
    ) {
      return null;
    }

    const startedAt = performance.now();
    let processor = null;
    let reader = null;
    let fallbackFrame = null;
    let lastGoodFrame = null;
    let lastGoodAt = 0;

    try {
      processor = new window.MediaStreamTrackProcessor({ track });
      reader = processor.readable.getReader();
      let seen = 0;

      while (performance.now() - startedAt < timeoutMs) {
        const elapsedBeforeRead = performance.now() - startedAt;
        const maxRemaining = Math.max(30, timeoutMs - elapsedBeforeRead);
        const waitCap = lastGoodFrame
          ? Math.min(maxRemaining, Math.max(40, 180 - (performance.now() - lastGoodAt)))
          : maxRemaining;

        const readResult = await Promise.race([
          reader.read(),
          new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), waitCap))
        ]);

        if (!readResult || readResult.timeout || readResult.done || !readResult.value) {
          break;
        }

        const vFrame = readResult.value;
        seen += 1;
        try {
          const elapsed = performance.now() - startedAt;
          const frame = captureFromSourceElement(vFrame, {
            cropRect,
            maxWidth,
            rejectBlack: !cropRect
          });
          if (!frame) continue;
          frame.cleanNoPopup = true;
          if (!fallbackFrame) {
            fallbackFrame = frame;
          }
          if (seen <= discardInitialCount && elapsed < minWaitMs) {
            continue;
          }
          lastGoodFrame = frame;
          lastGoodAt = performance.now();
          if (elapsed >= minWaitMs && seen > discardInitialCount) {
            return frame;
          }
        } finally {
          try {
            vFrame.close();
          } catch {
            // Ignore frame close error
          }
        }
      }
    } catch {
      // Fall through to ImageCapture / video element capture
    } finally {
      try {
        await reader?.cancel?.();
      } catch {
        // Ignore reader cancel error
      }
      try {
        reader?.releaseLock?.();
      } catch {
        // Ignore lock release error
      }
    }

    return lastGoodFrame || fallbackFrame;
  }

  async function grabTrackFrameAsync({
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH,
    preferredVideo = null
  } = {}) {
    const webCodecsFrame = await grabTrackVideoFrameAsync({
      cropRect,
      maxWidth,
      minWaitMs: 0,
      discardInitialCount: 0,
      timeoutMs: 360
    });
    if (webCodecsFrame) return webCodecsFrame;

    const track = stream?.getVideoTracks?.()[0];
    if (track && track.readyState === 'live' && typeof window.ImageCapture === 'function') {
      try {
        const ic = new window.ImageCapture(track);
        const bitmap = await ic.grabFrame();
        try {
          const frame = captureFromSourceElement(bitmap, {
            cropRect,
            maxWidth,
            rejectBlack: !cropRect
          });
          if (frame) return frame;
        } finally {
          bitmap?.close?.();
        }
      } catch {
        // Fall through to video element capture
      }
    }
    return captureJpegFrame({ cropRect, maxWidth, preferredVideo, rejectBlack: !cropRect });
  }

  function waitForVideoReady(video, timeoutMs = 1800) {
    return new Promise((resolve) => {
      if (!video) {
        resolve(false);
        return;
      }
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        resolve(true);
        return;
      }
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('canplay', onReady);
        resolve(ok);
      };
      const onReady = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          done(true);
        }
      };
      const timer = setTimeout(() => done(video.videoWidth > 0 && video.videoHeight > 0), timeoutMs);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('canplay', onReady);
    });
  }

  function playSubtleSnapChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
      setTimeout(() => ctx.close().catch(() => {}), 260);
    } catch {
      // Ignore if audio context is restricted
    }
  }

  function refreshFullFrameSnapshot() {
    const full = captureJpegFrame({ cropRect: null });
    if (full?.dataUrl) {
      current.fullFrameDataUrl = full.dataUrl;
      emit();
      return full.dataUrl;
    }
    return current.fullFrameDataUrl || '';
  }

  function cancelSolving() {
    if (!current.analyzing) return;
    solveGeneration += 1;
    current.analyzing = false;
    current.error = '';
    current.status = 'Solving stopped — circle an area or solve full screen';
    emit();
  }

  function selectCropRegion(cropRect, { preferredVideo = null } = {}) {
    if (!current.active) return false;
    const norm = normalizeCropRect(cropRect);
    if (!norm) return false;
    const frame = captureJpegFrame({
      cropRect: norm,
      preferredVideo,
      rejectBlack: false
    });
    const fullSnap = captureJpegFrame({
      cropRect: null,
      preferredVideo,
      rejectBlack: true
    });
    if (fullSnap?.dataUrl) {
      current.fullFrameDataUrl = fullSnap.dataUrl;
    }
    stagedCropFrame = frame || null;
    lastCircledFrame = frame || null;
    if (frame?.dataUrl) {
      current.previewDataUrl = frame.dataUrl;
    }
    current.cropRect = norm;
    current.pendingAsk = true;
    current.error = '';
    current.status = 'Area circled — type a question (optional), press Enter or Ask';
    emit();
    return true;
  }

  async function scanNow({
    silentIfBusy = false,
    customQuestion = '',
    cropRect = undefined,
    fullScreen = false,
    preCapturedFrame = null,
    keepCroppedContext = false
  } = {}) {
    if (!current.active) return;

    // If a new explicit circle/solve request arrives while busy, supersede previous solve cleanly
    if (current.analyzing) {
      if (silentIfBusy) return;
      solveGeneration += 1;
    }

    if (fullScreen) {
      current.cropRect = null;
      stagedCropFrame = null;
      lastCircledFrame = null;
    } else if (cropRect !== undefined) {
      const nextNorm = normalizeCropRect(cropRect);
      if (
        !current.cropRect ||
        !nextNorm ||
        Math.abs(current.cropRect.x - nextNorm.x) > 0.002 ||
        Math.abs(current.cropRect.y - nextNorm.y) > 0.002 ||
        Math.abs(current.cropRect.w - nextNorm.w) > 0.002 ||
        Math.abs(current.cropRect.h - nextNorm.h) > 0.002
      ) {
        stagedCropFrame = null;
      }
      current.cropRect = nextNorm;
    }

    const activeCrop = current.cropRect;
    let frame =
      preCapturedFrame ||
      (activeCrop && (stagedCropFrame || lastCircledFrame)) ||
      (fullScreen &&
        current.displaySurface === 'monitor' &&
        lastExternalScreenFrame?.cleanNoPopup &&
        !(pipWindow && !pipWindow.closed) &&
        lastExternalScreenFrame) ||
      null;

    if (!frame) {
      // Hide in-page mini pop-up and dock cleanly before snapshotting so fresh captures never include them
      const hideMiniDuringSnap = Boolean(miniPopupRoot && miniPopupRoot.isConnected);
      if (hideMiniDuringSnap) {
        setCapturingCleanUiHidden(true);
        miniPopupRoot.style.visibility = 'hidden';
      }
      try {
        if (hideMiniDuringSnap) {
          frame =
            (await captureCleanScreenFrame({
              hadOsPopup: false,
              hadInPagePopup: true,
              cropRect: activeCrop
            })) || lastCapturedFrame;
        } else {
          frame = captureJpegFrame({ cropRect: activeCrop }) || lastCapturedFrame;
        }
        if (frame?.dataUrl && !activeCrop) {
          current.fullFrameDataUrl = frame.dataUrl;
        }
      } finally {
        if (hideMiniDuringSnap) {
          if (miniPopupRoot && miniPopupRoot.isConnected) {
            miniPopupRoot.style.visibility = '';
          }
          setCapturingCleanUiHidden(false);
        }
      }
    }
    if (!frame) {
      if (!silentIfBusy) onToast?.('Waiting for screen video to be ready…');
      return;
    }

    if (!preCapturedFrame && !activeCrop && !(miniPopupRoot && miniPopupRoot.isConnected) && !(pipWindow && !pipWindow.closed)) {
      const fullSnap = captureJpegFrame({ cropRect: null });
      if (fullSnap?.dataUrl) {
        current.fullFrameDataUrl = fullSnap.dataUrl;
      }
    }
    lastCapturedFrame = frame;
    if (activeCrop && (keepCroppedContext || preCapturedFrame || lastCircledFrame)) {
      lastCircledFrame = preCapturedFrame || stagedCropFrame || lastCircledFrame || frame;
    } else if (!activeCrop) {
      lastCircledFrame = null;
    }
    stagedCropFrame = null;
    current.pendingAsk = false;
    pipClearLassoFn?.();

    const myGen = ++solveGeneration;
    const question = String(customQuestion || '').trim();
    current.analyzing = true;
    current.error = '';
    current.previewDataUrl = frame.dataUrl;
    current.status = question
      ? 'Answering your question…'
      : activeCrop
        ? 'Solving circled area…'
        : 'Solving full screen…';

    // Expand the floating pop-up cleanly to show the live answer right away
    pipCircleMode = false;
    if (pipWindow && !pipWindow.closed) {
      setPipMinimized(false, { skipEmit: true });
      try {
        pipWindow.focus();
      } catch {
        // Ignore focus restriction
      }
    } else {
      miniPopupExpanded = true;
    }
    emit();

    try {
      const result = await onAnalyzeFrame({
        base64: frame.base64,
        mimeType: frame.mimeType,
        customQuestion: question,
        hasCustomRegion: Boolean(activeCrop)
      });
      if (!current.active || myGen !== solveGeneration) return;
      const answerText = typeof result === 'string' ? result : result?.text || result?.answer || '';
      const usedModel = typeof result === 'object' && result?.usedModel ? result.usedModel : '';
      const usedLabel = usedModel ? ` · ${aiModelChoiceShortLabel(usedModel)}` : '';
      current.answer = answerText;
      current.lastUsedModel = usedModel;
      current.error = '';
      current.updatedAt = Date.now();
      current.status = activeCrop
        ? `Solved circled area${usedLabel}`
        : `Solved full screen${usedLabel}`;
    } catch (err) {
      if (!current.active || myGen !== solveGeneration) return;
      current.error = err?.message || 'Could not analyze screen right now.';
      current.status = 'Could not solve — try circling again';
    } finally {
      if (myGen === solveGeneration) {
        current.analyzing = false;
        emit();
      }
    }
  }

  function attachPipModelSliderBehavior(doc, slider) {
    if (!slider || slider.dataset.sliderBound === '1') return;
    slider.dataset.sliderBound = '1';

    let pointerDown = false;
    let dragging = false;
    let pointerId = null;
    let startClientX = 0;
    let lastClientX = 0;
    let startThumbX = 0;
    let dragVelocity = 0;
    let suppressClickUntil = 0;

    let x = 3;
    let w = 60;
    let tx = 3;
    let tw = 60;
    let vx = 0;
    let vw = 0;
    let activeIdx = 0;
    let initialized = false;
    let raf = 0;
    let lastTs = performance.now();

    const getButtons = () => Array.from(slider.querySelectorAll(':scope > button.gem-model-seg'));
    const getThumb = () => slider.querySelector(':scope > .gem-model-thumb');
    const getLensTrack = () => slider.querySelector(':scope > .gem-model-thumb .gem-model-lens-track');

    function getGeom(idx) {
      const btns = getButtons();
      const btn = btns[idx];
      if (!btn || btn.offsetWidth < 4) return null;
      return { left: btn.offsetLeft, width: btn.offsetWidth };
    }

    function getBounds() {
      const btns = getButtons();
      if (btns.length < 2) return null;
      const first = getGeom(0);
      const last = getGeom(btns.length - 1);
      if (!first || !last) return null;
      return { minX: first.left, maxX: last.left + last.width };
    }

    function syncLensItems() {
      const btns = getButtons();
      const lensTrack = getLensTrack();
      const bounds = getBounds();
      if (!lensTrack || !bounds) return false;
      const lensItems = Array.from(lensTrack.children);
      lensTrack.style.width = `${Math.max(20, bounds.maxX - bounds.minX).toFixed(2)}px`;
      for (let i = 0; i < btns.length; i += 1) {
        const g = getGeom(i);
        if (!g) continue;
        btns[i].style.setProperty('--btn-l', `${g.left.toFixed(2)}px`);
        if (lensItems[i]) {
          lensItems[i].style.left = `${(g.left - bounds.minX).toFixed(2)}px`;
          lensItems[i].style.width = `${g.width.toFixed(2)}px`;
        }
      }
      return true;
    }

    function applyTransform() {
      const thumb = getThumb();
      const lensTrack = getLensTrack();
      if (!thumb) return;
      const bounds = getBounds();
      const trackH = slider.clientHeight || 36;
      const baseH = Math.max(24, trackH - 6);
      const speed = dragging ? Math.abs(dragVelocity) : Math.abs(vx);
      const stretchGain = Math.min(speed * 0.00028, 0.2);
      const sxF = 1 + stretchGain;
      const syF = 1 / Math.sqrt(sxF);

      const minX = bounds ? bounds.minX : 3;
      const maxX = bounds ? bounds.maxX : minX + Math.max(24, w);
      const maxSpan = Math.max(24, maxX - minX);

      const cw = Math.min(maxSpan, Math.max(24, w * sxF));
      const bx = Math.max(minX, Math.min(maxX - cw, x + (w - cw) * 0.5));
      const ch = baseH * syF;
      const dy = (baseH - ch) * 0.5;

      thumb.style.width = `${cw.toFixed(2)}px`;
      thumb.style.height = `${ch.toFixed(2)}px`;
      thumb.style.transform = `translate3d(${bx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;

      slider.style.setProperty('--lg-lens-l0', `${(bx - 3).toFixed(2)}px`);
      slider.style.setProperty('--lg-lens-l1', `${(bx + 2).toFixed(2)}px`);
      slider.style.setProperty('--lg-lens-r1', `${(bx + cw - 2).toFixed(2)}px`);
      slider.style.setProperty('--lg-lens-r0', `${(bx + cw + 3).toFixed(2)}px`);

      if (lensTrack) {
        const localLeft = bx - minX;
        const zoom = dragging ? 1.13 : 1.09;
        lensTrack.style.transformOrigin = `${(localLeft + cw * 0.5).toFixed(2)}px center`;
        lensTrack.style.transform = `translate3d(${(-localLeft).toFixed(2)}px, 0, 0) scale(${zoom.toFixed(3)})`;
      }
    }

    function tick(now) {
      raf = 0;
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      if (!dragging) {
        const k = 340;
        const d = 26.5;
        vx += (k * (tx - x) - d * vx) * dt;
        x += vx * dt;
        vw += (k * (tw - w) - d * vw) * dt;
        w += vw * dt;
      }
      applyTransform();
      if (dragging || Math.abs(tx - x) > 0.25 || Math.abs(vx) > 0.5 || Math.abs(tw - w) > 0.25) {
        raf = doc.defaultView.requestAnimationFrame(tick);
      } else {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        applyTransform();
      }
    }

    function startLoop() {
      if (raf || !doc.defaultView) return;
      lastTs = performance.now();
      raf = doc.defaultView.requestAnimationFrame(tick);
    }

    function findClosest(centerX) {
      const btns = getButtons();
      let best = activeIdx;
      let bestDist = Infinity;
      for (let i = 0; i < btns.length; i += 1) {
        const g = getGeom(i);
        if (!g) continue;
        const dist = Math.abs(g.left + g.width * 0.5 - centerX);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
      return best;
    }

    slider._syncSliderTarget = (nextIdx, animate = true) => {
      activeIdx = nextIdx;
      syncLensItems();
      const g = getGeom(activeIdx);
      const thumb = getThumb();
      if (!g || !thumb) return;
      tx = g.left;
      tw = g.width;
      if (!initialized || !animate) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        initialized = true;
        thumb.classList.add('is-ready');
        slider.classList.add('has-lens');
        applyTransform();
      } else {
        thumb.classList.add('is-ready');
        slider.classList.add('has-lens');
        startLoop();
      }
    };

    slider.addEventListener(
      'click',
      (e) => {
        if (performance.now() < suppressClickUntil && e.isTrusted) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    slider.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!initialized) slider._syncSliderTarget(activeIdx, false);
      pointerDown = true;
      dragging = false;
      pointerId = e.pointerId;
      startClientX = e.clientX;
      lastClientX = e.clientX;
      dragVelocity = 0;
      const rect = slider.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      if (localX >= x && localX <= x + w) {
        startThumbX = x;
      } else {
        const bounds = getBounds();
        startThumbX = bounds
          ? Math.max(bounds.minX, Math.min(bounds.maxX - w, localX - w * 0.5))
          : x;
      }
    });

    slider.addEventListener('pointermove', (e) => {
      if (!pointerDown || e.pointerId !== pointerId) return;
      const dx = e.clientX - startClientX;
      if (!dragging) {
        if (Math.abs(dx) < 5) return;
        dragging = true;
        slider.classList.add('is-dragging');
        try {
          slider.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        vx = 0;
        vw = 0;
        x = startThumbX;
      }
      const bounds = getBounds();
      if (!bounds) return;
      const frameDx = e.clientX - lastClientX;
      lastClientX = e.clientX;
      dragVelocity = frameDx * 56;
      x = Math.max(bounds.minX, Math.min(bounds.maxX - w, startThumbX + dx));
      const nearest = findClosest(x + w * 0.5);
      const ng = getGeom(nearest);
      if (ng) {
        w += (ng.width - w) * 0.35;
        x = Math.max(bounds.minX, Math.min(bounds.maxX - w, x));
      }
      applyTransform();
      startLoop();

      // Switch model live as soon as the sliding lens crosses into another unlocked segment
      const btns = getButtons();
      const targetBtn = btns[nearest];
      if (nearest !== activeIdx && targetBtn && targetBtn.dataset.locked !== '1') {
        activeIdx = nearest;
        targetBtn.click();
      }
    });

    function finishDrag(cancelled) {
      if (!pointerDown) return;
      const wasDragging = dragging;
      const pid = pointerId;
      pointerDown = false;
      dragging = false;
      pointerId = null;
      slider.classList.remove('is-dragging');
      if (pid !== null) {
        try {
          if (slider.hasPointerCapture?.(pid)) slider.releasePointerCapture(pid);
        } catch {
          // Ignore
        }
      }
      if (!wasDragging) return;
      suppressClickUntil = performance.now() + 260;

      const btns = getButtons();
      if (cancelled) {
        const g = getGeom(activeIdx);
        if (g) {
          tx = g.left;
          tw = g.width;
        }
        startLoop();
        return;
      }

      const snapped = findClosest(x + w * 0.5);
      const targetBtn = btns[snapped];
      const isLocked = Boolean(targetBtn && targetBtn.dataset.locked === '1');
      const settleIdx = isLocked ? activeIdx : snapped;
      const g = getGeom(settleIdx);
      if (g) {
        tx = g.left;
        tw = g.width;
      }
      vx = dragVelocity * 0.3;
      if (snapped !== activeIdx && targetBtn) {
        if (!isLocked) activeIdx = snapped;
        targetBtn.click();
      }
      startLoop();
    }

    slider.addEventListener('pointerup', (e) => {
      if (e.pointerId === pointerId) finishDrag(false);
    });
    slider.addEventListener('pointercancel', (e) => {
      if (e.pointerId === pointerId) finishDrag(true);
    });

    if (doc.defaultView && typeof doc.defaultView.ResizeObserver !== 'undefined') {
      const ro = new doc.defaultView.ResizeObserver(() => {
        if (!dragging) slider._syncSliderTarget(activeIdx, false);
      });
      ro.observe(slider);
    }
  }

  function syncPipModelStrip(doc) {
    if (!doc || !getModelState) return;
    const modelWrap = doc.getElementById('gem-model-strip');
    const sliderRow = doc.getElementById('gem-model-pills');
    const tipRow = doc.getElementById('gem-model-tip');
    const tipText = doc.getElementById('gem-model-tip-text');
    const tipBtn = doc.getElementById('gem-model-tip-btn');
    const askInput = doc.getElementById('gem-ask-input');
    if (!modelWrap || !sliderRow) return;

    attachPipModelSliderBehavior(doc, sliderRow);

    const modelState = getModelState() || {};
    const aiAccess = modelState.aiAccess || null;
    const activeChoice = effectiveAiModelChoice(modelState.selectedModel || 'AUTO', aiAccess);
    const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];
    const bucketByModel = new Map(activeBuckets.map((b) => [b.model, b]));
    const rec = recommendCircleToSearchModel(activeChoice, aiAccess, askInput?.value || '');

    const compactLabels = {
      AUTO: 'Auto',
      NEON: '4 Neon',
      HYDROGEN: '4 Hydro',
      FLASH_38: '3.8 Flash'
    };

    let existingThumb = sliderRow.querySelector(':scope > .gem-model-thumb');
    let lensTrack = existingThumb?.querySelector('.gem-model-lens-track');
    if (!existingThumb) {
      existingThumb = doc.createElement('div');
      existingThumb.className = 'gem-model-thumb';
      existingThumb.setAttribute('aria-hidden', 'true');
      const lensViewport = doc.createElement('div');
      lensViewport.className = 'gem-model-lens';
      lensTrack = doc.createElement('div');
      lensTrack.className = 'gem-model-lens-track';
      lensViewport.appendChild(lensTrack);
      existingThumb.appendChild(lensViewport);
    }

    const existingButtons = Array.from(sliderRow.querySelectorAll(':scope > button.gem-model-seg'));
    const existingLensItems = Array.from(lensTrack.querySelectorAll(':scope > .gem-model-lens-item'));
    const isActivelyDragging = sliderRow.classList.contains('is-dragging');
    const canUpdateInPlace =
      isActivelyDragging &&
      existingButtons.length === AI_MODEL_OPTIONS.length &&
      existingLensItems.length === AI_MODEL_OPTIONS.length;

    if (!canUpdateInPlace) {
      existingButtons.forEach((b) => b.remove());
      lensTrack.replaceChildren();
    }

    let activeIdx = 0;
    AI_MODEL_OPTIONS.forEach((opt, idx) => {
      const allowed = isModelChoiceAllowed(opt.id, aiAccess);
      const isSelected = activeChoice === opt.id;
      if (isSelected) activeIdx = idx;
      const isRecommended = Boolean(rec.isUpgradeTip && rec.recommendedChoice === opt.id && !isSelected);
      const bucket = !aiAccess?.isAdmin ? bucketByModel.get(opt.id) : null;
      const prefix = !allowed ? '🔒 ' : isRecommended ? '★ ' : opt.id === 'AUTO' && isSelected ? '✦ ' : '';
      const shortName = compactLabels[opt.id] || opt.label;
      const quotaSuffix = bucket ? ` · ${bucket.remaining}` : '';
      const text = `${prefix}${shortName}${quotaSuffix}`;

      if (canUpdateInPlace) {
        const btn = existingButtons[idx];
        btn.setAttribute('aria-selected', String(isSelected));
        btn.dataset.locked = allowed ? '0' : '1';
        btn.className = `gem-model-seg${isSelected ? ' is-selected' : ''}${!allowed ? ' is-locked' : ''}${isRecommended ? ' is-recommended' : ''}`;
        btn.textContent = text;
        btn.title = allowed
          ? `${opt.fullLabel} — ${opt.description}`
          : `Add ${opt.fullLabel} (HK$${opt.priceHkd}/30d) in DueToday`;
        const lensItem = existingLensItems[idx];
        lensItem.className = `gem-model-lens-item${!allowed ? ' is-locked' : ''}`;
        lensItem.textContent = text;
      } else {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(isSelected));
        btn.dataset.locked = allowed ? '0' : '1';
        btn.className = `gem-model-seg${isSelected ? ' is-selected' : ''}${!allowed ? ' is-locked' : ''}${isRecommended ? ' is-recommended' : ''}`;
        btn.textContent = text;
        btn.title = allowed
          ? `${opt.fullLabel} — ${opt.description}`
          : `Add ${opt.fullLabel} (HK$${opt.priceHkd}/30d) in DueToday`;
        btn.addEventListener('click', () => {
          onSelectModel?.(opt.id);
          syncPipModelStrip(doc);
        });
        sliderRow.insertBefore(btn, existingThumb.parentNode === sliderRow ? existingThumb : null);

        const lensItem = doc.createElement('div');
        lensItem.className = `gem-model-lens-item${!allowed ? ' is-locked' : ''}`;
        lensItem.textContent = text;
        lensTrack.appendChild(lensItem);
      }
    });

    if (existingThumb.parentNode !== sliderRow) {
      sliderRow.appendChild(existingThumb);
    }

    if (!isActivelyDragging) {
      doc.defaultView?.requestAnimationFrame(() => {
        sliderRow._syncSliderTarget?.(activeIdx, true);
      });
    }

    if (tipRow && tipText) {
      tipRow.classList.toggle('is-upgrade', Boolean(rec.isUpgradeTip));
      tipText.textContent = `✦ ${rec.message}`;
      if (tipBtn) {
        if (rec.actionLabel && rec.targetChoice && isModelChoiceAllowed(rec.targetChoice, aiAccess)) {
          tipBtn.textContent = rec.actionLabel;
          tipBtn.style.display = 'inline-flex';
          tipBtn.onclick = () => {
            onSelectModel?.(rec.targetChoice);
            syncPipModelStrip(doc);
          };
        } else {
          tipBtn.style.display = 'none';
          tipBtn.onclick = null;
        }
      }
    }
  }

  function clearCropRect() {
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
    lastCircledFrame = null;
    pipClearLassoFn?.();
    if (current.active && !current.analyzing) {
      current.status = 'Full screen selected — tap ◯ Circle or Ask';
    }
    emit();
  }

  function registerAutoPipActionHandler(enabled) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (enabled && isFloatingWindowSupported()) {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', () => {
          if (current.active && !current.pipOpen) {
            openFloatingWindow();
          }
        });
      } else {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', null);
      }
    } catch {
      // enterpictureinpicture not supported in all browsers
    }
  }

  function shouldCacheExternalMonitorFrame() {
    if (!current.active || current.overlayOpen || capturingCleanFrame) return false;
    // Never cache a monitor frame while the floating PiP pop-up is visible on screen,
    // otherwise the mini pop-up gets baked into cached snapshots.
    if (current.displaySurface === 'monitor' && pipWindow && !pipWindow.closed) {
      return false;
    }
    return document.hidden || !document.hasFocus();
  }

  function handleMainFocus() {
    clearTimeout(mainBlurCheckTimer);
    mainBlurCheckTimer = null;
    if (typeof document === 'undefined' || !document.hidden) {
      mainTabRecentlyActive = true;
    }
  }

  function handleExternalBlur() {
    clearTimeout(mainBlurCheckTimer);
    mainBlurCheckTimer = setTimeout(() => {
      mainBlurCheckTimer = null;
      const pipFocused = Boolean(pipWindow && !pipWindow.closed && pipWindow.document?.hasFocus?.());
      if (document.hidden || (!document.hasFocus() && !pipFocused)) {
        mainTabRecentlyActive = false;
      }
    }, 90);
    clearTimeout(externalBlurTimeout);
    externalBlurTimeout = setTimeout(() => {
      if (!shouldCacheExternalMonitorFrame()) return;
      const snap = captureJpegFrame({ cropRect: null, maxWidth: 1920 });
      if (snap?.dataUrl) {
        lastExternalScreenFrame = snap;
        current.fullFrameDataUrl = snap.dataUrl;
      }
    }, 260);
  }

  function handleExternalVisibility() {
    if (document.hidden) {
      mainTabRecentlyActive = false;
    } else if (document.hasFocus()) {
      mainTabRecentlyActive = true;
    }
    if (!current.active || current.overlayOpen) return;
    if (document.hidden) {
      setTimeout(() => {
        if (!document.hidden || !shouldCacheExternalMonitorFrame()) return;
        const snap = captureJpegFrame({ cropRect: null, maxWidth: 1920 });
        if (snap?.dataUrl) {
          lastExternalScreenFrame = snap;
          current.fullFrameDataUrl = snap.dataUrl;
        }
      }, 180);
    }
  }

  function startExternalFrameWatcher() {
    stopExternalFrameWatcher();
    if (!current.active) return;
    mainTabRecentlyActive = typeof document !== 'undefined' ? !document.hidden : true;
    externalCaptureTimer = setInterval(() => {
      if (!shouldCacheExternalMonitorFrame()) return;
      const snap = captureJpegFrame({ cropRect: null, maxWidth: 1920 });
      if (snap?.dataUrl) {
        lastExternalScreenFrame = snap;
        current.fullFrameDataUrl = snap.dataUrl;
      }
    }, 950);
    if (!externalWatcherAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.addEventListener('focus', handleMainFocus);
      window.addEventListener('blur', handleExternalBlur);
      document.addEventListener('visibilitychange', handleExternalVisibility);
      externalWatcherAttached = true;
    }
  }

  function stopExternalFrameWatcher() {
    if (externalCaptureTimer) {
      clearInterval(externalCaptureTimer);
      externalCaptureTimer = null;
    }
    if (externalBlurTimeout) {
      clearTimeout(externalBlurTimeout);
      externalBlurTimeout = null;
    }
    if (mainBlurCheckTimer) {
      clearTimeout(mainBlurCheckTimer);
      mainBlurCheckTimer = null;
    }
    if (externalWatcherAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.removeEventListener('focus', handleMainFocus);
      window.removeEventListener('blur', handleExternalBlur);
      document.removeEventListener('visibilitychange', handleExternalVisibility);
      externalWatcherAttached = false;
    }
  }

  function cancelDelayedSnap() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (savedDocTitle !== null && typeof document !== 'undefined') {
      document.title = savedDocTitle;
      savedDocTitle = null;
    }
    if (current.countdownSec > 0) {
      current.countdownSec = 0;
      if (current.active && !current.analyzing) {
        current.status = 'Circle any question on screen, then press Ask';
      }
      emit();
    }
  }

  function startDelayedSnap(seconds = 3) {
    if (!current.active) return;
    cancelDelayedSnap();
    closeCircleOverlay();

    let remaining = Math.max(1, Math.round(seconds));
    if (typeof document !== 'undefined') {
      savedDocTitle = document.title;
      document.title = `(${remaining}s) Capturing screen — DueToday`;
    }
    current.countdownSec = remaining;
    current.status = `Switch to the app you want to circle — snapping in ${remaining}s…`;
    emit();

    onToast?.(`Switch to your app or tab — capturing screen in ${remaining}s…`, {
      actionLabel: 'Cancel',
      onAction: () => cancelDelayedSnap(),
      durationMs: (remaining + 1) * 1000
    });

    countdownTimer = setInterval(() => {
      if (!current.active) {
        cancelDelayedSnap();
        return;
      }
      remaining -= 1;
      if (remaining > 0) {
        current.countdownSec = remaining;
        current.status = `Switch to the app you want to circle — snapping in ${remaining}s…`;
        if (typeof document !== 'undefined') {
          document.title = `(${remaining}s) Capturing screen — DueToday`;
        }
        emit();
        return;
      }

      clearInterval(countdownTimer);
      countdownTimer = null;
      if (savedDocTitle !== null && typeof document !== 'undefined') {
        document.title = savedDocTitle;
        savedDocTitle = null;
      }
      current.countdownSec = 0;

      (async () => {
        const hadPip = Boolean(pipWindow && !pipWindow.closed);
        const hadMini = Boolean(miniPopupRoot && miniPopupRoot.isConnected);
        const wasPipExpanded = hadPip && !pipMinimized;
        capturingCleanFrame = true;
        setCapturingCleanUiHidden(true);
        try {
          if (hadPip) {
            setPipMinimized(true, { skipEmit: true });
          }
          if (hadMini) {
            destroyMiniPopup();
          }
          const snap = await captureCleanScreenFrame({
            hadOsPopup: false,
            hadInPagePopup: hadMini,
            waitMs: wasPipExpanded ? 110 : 0,
            maxWidth: 1920
          });
          if (snap?.dataUrl) {
            snap.cleanNoPopup = true;
            lastExternalScreenFrame = snap;
            current.fullFrameDataUrl = snap.dataUrl;
          }
          capturingCleanFrame = false;
          setCapturingCleanUiHidden(false);
          playSubtleSnapChime();
          try {
            window.focus();
          } catch {
            // Ignore focus restriction
          }
          openCircleOverlay({
            tryFullscreen: false,
            forceFrozenFrame: snap || (lastExternalScreenFrame?.cleanNoPopup ? lastExternalScreenFrame : null)
          });
        } catch {
          capturingCleanFrame = false;
          setCapturingCleanUiHidden(false);
          emit();
        }
      })();
    }, 1000);
  }

  function applyThemeToOverlayRoot(rootEl, themeObj = activeTheme) {
    if (!rootEl || !themeObj) return;
    const t = themeObj;
    rootEl.dataset.theme = t.isLight ? 'light' : 'dark';
    const vars = {
      '--cts-bg': t.bgHex,
      '--cts-ink': t.ink,
      '--cts-muted': t.muted,
      '--cts-accent': t.accentHex,
      '--cts-on-accent': t.onAccent,
      '--cts-accent-soft': t.accentSoft,
      '--cts-accent-soft-hover': t.accentSoftHover,
      '--cts-accent-border': t.accentBorder,
      '--cts-accent-shadow': t.accentShadow,
      '--cts-glass-bg': t.glassBg,
      '--cts-glass-bg-hover': t.glassBgHover,
      '--cts-glass-border': t.glassBorder,
      '--cts-rim-strong': t.glassRimStrong,
      '--cts-aura-0': t.lassoStops[0],
      '--cts-aura-1': t.lassoStops[1],
      '--cts-aura-2': t.lassoStops[2],
      '--cts-input-bg': t.inputBg,
      '--cts-scrim': t.scrim,
      '--cts-danger-bg': t.dangerBg,
      '--cts-danger-border': t.dangerBorder,
      '--cts-danger-fg': t.dangerFg,
      '--cts-caustic': t.isLight ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.16)',
      '--cts-shadow': t.isLight ? 'rgba(14, 14, 18, 0.2)' : 'rgba(0, 0, 0, 0.62)'
    };
    for (const [k, v] of Object.entries(vars)) {
      rootEl.style.setProperty(k, v);
    }
  }

  function resizePipForCurrentMode({ force = false } = {}) {
    if (!pipWindow || pipWindow.closed) return;
    let targetW = PIP_WIDTH;
    let targetH = PIP_HEIGHT;
    if (pipMinimized) {
      // Keep the minimized PiP window at its full pill dimensions even while the overlay is open,
      // because Escape has no browser user activation to resize it back up later.
      targetW = PIP_MIN_WIDTH;
      targetH = PIP_MIN_HEIGHT;
    } else if (pipCircleMode) {
      const availW = window.screen?.availWidth || 1280;
      const availH = window.screen?.availHeight || 800;
      targetW = Math.min(PIP_CIRCLE_WIDTH, Math.max(520, Math.round(availW * 0.62)));
      targetH = Math.min(PIP_CIRCLE_HEIGHT, Math.max(440, Math.round(availH * 0.66)));
    }
    const alreadyTarget =
      !force &&
      lastPipTargetSize.w === targetW &&
      lastPipTargetSize.h === targetH &&
      Math.abs((pipWindow.innerWidth || targetW) - targetW) <= 18 &&
      Math.abs((pipWindow.innerHeight || targetH) - targetH) <= 18;
    if (alreadyTarget) return;

    lastPipTargetSize = { w: targetW, h: targetH };
    try {
      pipWindow.resizeTo(targetW, targetH);
    } catch {
      // Some browsers restrict programmatic PiP resize; CSS layout still adapts cleanly
    }
  }

  function setPipMinimized(nextMinimized, { skipEmit = false, skipResize = false } = {}) {
    pipMinimized = Boolean(nextMinimized);
    current.pipMinimized = pipMinimized;
    if (pipWindow && !pipWindow.closed) {
      const shell = pipWindow.document.getElementById('gem-shell');
      if (shell) {
        shell.classList.toggle('is-minimized', pipMinimized);
        shell.classList.toggle('is-overlay-open', Boolean(current.overlayOpen && pipMinimized));
        shell.classList.toggle('is-circling', Boolean(current.active && pipCircleMode && !pipMinimized));
      }
      if (!skipResize) {
        resizePipForCurrentMode();
      }
    }
    if (!skipEmit) {
      emit();
    }
  }

  function enterPipCircleMode() {
    if (!pipWindow || pipWindow.closed || !current.active) return false;
    pipCircleMode = true;
    pipMinimized = false;
    current.pipMinimized = false;
    current.pendingAsk = false;
    current.error = '';
    current.status = 'Circle any area, then type a question, press Enter, or click Ask (Esc exits)';
    pipClearLassoFn?.();
    attachStreamToPipVideo();
    resizePipForCurrentMode();
    try {
      pipWindow.focus();
    } catch {
      // Ignore focus restriction
    }
    emit();
    setTimeout(() => pipResizeLassoFn?.(), 60);
    setTimeout(() => pipResizeLassoFn?.(), 220);
    return true;
  }

  function setCapturingCleanUiHidden(hidden) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.classList.toggle('cts-capturing-clean', Boolean(hidden));
  }

  function waitForAnimationFrames(count = 2) {
    if (typeof document === 'undefined' || document.hidden || typeof requestAnimationFrame !== 'function') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let remaining = Math.max(1, count);
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safety);
        resolve();
      };
      const safety = setTimeout(done, remaining * 36 + 30);
      const step = () => {
        if (settled) return;
        remaining -= 1;
        if (remaining <= 0) {
          done();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  function waitForNextVideoFrame(video, timeoutMs = 170) {
    if (
      !video ||
      typeof video.requestVideoFrameCallback !== 'function' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return new Promise((resolve) => setTimeout(resolve, Math.min(timeoutMs, 80)));
    }
    return new Promise((resolve) => {
      let settled = false;
      let cbId = null;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (cbId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          try {
            video.cancelVideoFrameCallback(cbId);
          } catch {
            // Ignore
          }
        }
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      try {
        cbId = video.requestVideoFrameCallback(() => {
          cbId = null;
          done();
        });
      } catch {
        done();
      }
    });
  }

  function waitForCleanVideoFrame(delayMs = 140) {
    if (delayMs <= 0) return Promise.resolve();
    // Never block on window.requestAnimationFrame when the tab is backgrounded,
    // because browsers pause rAF in hidden tabs!
    if (typeof document !== 'undefined' && document.hidden) {
      return new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        setTimeout(resolve, delayMs);
      };
      const safety = setTimeout(done, 45);
      requestAnimationFrame(() => {
        clearTimeout(safety);
        done();
      });
    });
  }

  /**
   * Waits for an OS PiP window close animation or in-page DOM removal to fully clear
   * the compositor and capture pipeline, then grabs a fresh post-hide frame.
   */
  async function waitForFreshVideoFrameAfterHide({
    hadOsPopup = false,
    hadInPagePopup = false
  } = {}) {
    if (hadInPagePopup) {
      await waitForAnimationFrames(2);
    }
    const minDelayMs = hadOsPopup ? 260 : hadInPagePopup ? 150 : 0;
    if (minDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, minDelayMs));
    }
    if (hadOsPopup || hadInPagePopup) {
      await waitForNextVideoFrame(videoEl, 150);
    }
  }

  function triggerScreenRepaintPulse() {
    if (typeof document === 'undefined' || document.hidden || !document.body) return;
    try {
      const pulse = document.createElement('div');
      pulse.setAttribute('aria-hidden', 'true');
      pulse.style.cssText =
        'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:0.02;background:#fff;pointer-events:none;z-index:2147483645;';
      document.body.appendChild(pulse);
      requestAnimationFrame(() => {
        pulse.style.background = '#000';
        requestAnimationFrame(() => pulse.remove());
      });
    } catch {
      // Ignore DOM pulse errors
    }
  }

  /**
   * Subscribes to live VideoFrames from the MediaStreamTrack BEFORE hiding/closing the OS
   * pop-up so we NEVER sleep past Windows WGC's final post-close frame! Drains every frame
   * emitted while Windows DWM fades out the PiP window and returns ONLY the final clean frame.
   */
  async function captureCleanFrameWhileHiding(
    hideFn,
    {
      hadOsPopup = false,
      hadInPagePopup = false,
      cropRect = null,
      maxWidth = MAX_CAPTURE_WIDTH
    } = {}
  ) {
    const track = stream?.getVideoTracks?.()[0];
    const minHideMs = hadOsPopup ? 340 : hadInPagePopup ? 140 : 0;
    const maxWaitMs = hadOsPopup ? 720 : 380;
    const quietAfterLastMs = 95;

    if (
      track &&
      track.readyState === 'live' &&
      typeof window.MediaStreamTrackProcessor === 'function'
    ) {
      let reader = null;
      let latestVFrame = null;
      let latestAfterMinVFrame = null;
      let pulseTimer = null;
      try {
        const processor = new window.MediaStreamTrackProcessor({ track });
        reader = processor.readable.getReader();

        const startedAt = performance.now();
        // Close/hide the pop-up AFTER subscribing so every DWM close frame streams right into reader!
        try {
          hideFn?.();
        } catch {
          // Ignore hide error
        }

        if (hadOsPopup || hadInPagePopup) {
          pulseTimer = setTimeout(() => triggerScreenRepaintPulse(), Math.max(80, minHideMs - 40));
        }

        let lastFrameAt = startedAt;
        while (true) {
          const now = performance.now();
          const elapsed = now - startedAt;
          if (elapsed >= maxWaitMs) break;
          if (elapsed >= minHideMs && latestAfterMinVFrame) break;
          if (elapsed >= minHideMs && latestVFrame && now - lastFrameAt >= quietAfterLastMs) break;

          const remainingTotal = Math.max(20, maxWaitMs - elapsed);
          const waitBudget =
            elapsed < minHideMs
              ? Math.min(remainingTotal, Math.max(30, minHideMs - elapsed + 40))
              : Math.min(remainingTotal, quietAfterLastMs);

          const res = await Promise.race([
            reader.read(),
            new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), waitBudget))
          ]);

          if (!res || res.done) break;
          if (res.timeout || !res.value) {
            if (performance.now() - startedAt >= minHideMs && latestVFrame) break;
            continue;
          }

          const incoming = res.value;
          const frameElapsed = performance.now() - startedAt;
          lastFrameAt = performance.now();

          if (latestVFrame) {
            try {
              latestVFrame.close();
            } catch {
              // Ignore
            }
          }
          latestVFrame = incoming;
          if (frameElapsed >= minHideMs - 30) {
            latestAfterMinVFrame = incoming;
          }
        }

        const chosen = latestAfterMinVFrame || latestVFrame;
        if (chosen) {
          const captured = captureFromSourceElement(chosen, {
            cropRect,
            maxWidth,
            rejectBlack: !cropRect
          });
          if (captured) {
            captured.cleanNoPopup = true;
            return captured;
          }
        }
      } catch {
        // Fall through to captureCleanScreenFrame below
      } finally {
        clearTimeout(pulseTimer);
        if (latestVFrame) {
          try {
            latestVFrame.close();
          } catch {
            // Ignore
          }
        }
        try {
          await reader?.cancel?.();
        } catch {
          // Ignore
        }
        try {
          reader?.releaseLock?.();
        } catch {
          // Ignore
        }
      }
    } else {
      try {
        hideFn?.();
      } catch {
        // Ignore hide error
      }
    }

    triggerScreenRepaintPulse();
    return captureCleanScreenFrame({
      hadOsPopup,
      hadInPagePopup,
      waitMs: minHideMs,
      cropRect,
      maxWidth
    });
  }

  async function captureCleanScreenFrame({
    hadOsPopup = false,
    hadInPagePopup = false,
    waitMs = 0,
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH
  } = {}) {
    if (hadInPagePopup) {
      await waitForAnimationFrames(2);
    }

    const settleDelayMs = Math.max(
      Number(waitMs) || 0,
      hadOsPopup ? 320 : hadInPagePopup ? 120 : 0
    );

    if (settleDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, settleDelayMs));
    }

    // 1. Primary fast path: ImageCapture.grabFrame() reads the live MediaStreamTrack directly
    // in ~15-40ms — works reliably on 100% static webpages AND when DueToday is backgrounded!
    const track = stream?.getVideoTracks?.()[0];
    if (track && track.readyState === 'live' && typeof window.ImageCapture === 'function') {
      const grabBitmapWithTimeout = (ic, ms = 420) =>
        Promise.race([
          ic.grabFrame(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('grabFrame timeout')), ms))
        ]);
      try {
        const ic = new window.ImageCapture(track);
        let firstGood = null;
        const bitmap1 = await grabBitmapWithTimeout(ic, 420);
        try {
          firstGood = captureFromSourceElement(bitmap1, {
            cropRect,
            maxWidth,
            rejectBlack: !cropRect
          });
        } finally {
          bitmap1?.close?.();
        }
        if (hadOsPopup || hadInPagePopup) {
          await new Promise((resolve) => setTimeout(resolve, 45));
          try {
            const bitmap2 = await grabBitmapWithTimeout(ic, 320);
            try {
              const secondGood = captureFromSourceElement(bitmap2, {
                cropRect,
                maxWidth,
                rejectBlack: !cropRect
              });
              if (secondGood) {
                secondGood.cleanNoPopup = true;
                return secondGood;
              }
            } finally {
              bitmap2?.close?.();
            }
          } catch {
            // Keep firstGood if second grab fails
          }
        }
        if (firstGood) {
          firstGood.cleanNoPopup = true;
          return firstGood;
        }
      } catch {
        // Fall through to MediaStreamTrackProcessor / video element capture
      }
    }

    // 2. Second path: read live VideoFrames directly from the MediaStreamTrack via
    // MediaStreamTrackProcessor (also works when DueToday is backgrounded).
    const directFrame = await grabTrackVideoFrameAsync({
      cropRect,
      maxWidth,
      minWaitMs: 0,
      discardInitialCount: hadOsPopup || hadInPagePopup ? 1 : 0,
      timeoutMs: 360
    });
    if (directFrame) {
      return directFrame;
    }

    // 3. Final fallback (Safari / Firefox / older browsers): read from active <video> elements.
    if (hadOsPopup || hadInPagePopup) {
      await waitForNextVideoFrame(videoEl, 120);
    }

    let frame = captureJpegFrame({ cropRect, maxWidth, rejectBlack: !cropRect });
    if (!frame) {
      await new Promise((resolve) => setTimeout(resolve, 90));
      frame = captureJpegFrame({ cropRect, maxWidth, rejectBlack: !cropRect });
    }
    if (frame) {
      frame.cleanNoPopup = true;
    }
    return frame;
  }

  function destroyRestorePill() {
    if (pendingPipPromoteHandler) {
      window.removeEventListener('pointerdown', pendingPipPromoteHandler, true);
      pendingPipPromoteHandler = null;
    }
    if (pendingPipKeyHandler) {
      window.removeEventListener('keydown', pendingPipKeyHandler, true);
      pendingPipKeyHandler = null;
    }
    if (restorePillRoot) {
      restorePillRoot.remove();
      restorePillRoot = null;
    }
    pendingPipReopen = false;
  }

  function showMatchingRestorePill() {
    if (typeof document === 'undefined' || !current.active || current.overlayOpen || (pipWindow && !pipWindow.closed)) {
      return;
    }
    if (restorePillRoot && restorePillRoot.isConnected) return;

    activeTheme = resolveScreenAssistTheme(getThemePalette?.());
    const root = document.createElement('div');
    root.id = 'cts-restore-pill';
    root.className = 'cts-restore-pill';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Circle Search floating bar');
    applyThemeToOverlayRoot(root, activeTheme);

    const sparkleWrap = document.createElement('div');
    sparkleWrap.className = 'cts-restore-sparkle';
    sparkleWrap.appendChild(createSparkleSvg(document, 16, 'restore-mini', activeTheme.lassoStops));

    const labelEl = document.createElement('span');
    labelEl.className = 'cts-restore-label';
    labelEl.textContent = current.analyzing ? 'Solving…' : 'Circle Search';

    const circleBtn = document.createElement('button');
    circleBtn.type = 'button';
    circleBtn.className = 'cts-restore-circle-btn';
    circleBtn.textContent = '◯ Circle';
    circleBtn.title = 'Circle anything on your screen';
    circleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      destroyRestorePill();
      restorePipAfterCircle = true;
      triggerCircleFromPopup({ fromPip: false });
    });

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'cts-restore-icon-btn';
    expandBtn.textContent = '⌄';
    expandBtn.title = 'Expand pop-up';
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      destroyRestorePill();
      openDocumentPipWindow({ startMinimized: false });
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cts-restore-icon-btn danger';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close Circle to Search pop-up';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      destroyRestorePill();
      stop();
    });

    root.append(sparkleWrap, labelEl, circleBtn, expandBtn, closeBtn);
    document.body.appendChild(root);
    restorePillRoot = root;
  }

  function armPendingPipReopen() {
    if (!current.active || !isDocumentPipSupported() || (pipWindow && !pipWindow.closed)) return;
    pendingPipReopen = true;
    showMatchingRestorePill();

    // Promote seamlessly back to the real always-on-top Document PiP window on the very next
    // click or non-Escape keypress anywhere on the page (so Chrome's Escape activation rule
    // is completely invisible to the user!).
    if (!pendingPipPromoteHandler) {
      pendingPipPromoteHandler = (e) => {
        if (!pendingPipReopen || !current.active || current.overlayOpen) {
          destroyRestorePill();
          return;
        }
        // Let buttons inside the restore pill handle their own click actions directly
        if (restorePillRoot && restorePillRoot.contains(e.target)) return;
        destroyRestorePill();
        openDocumentPipWindow({ startMinimized: true, silent: true });
      };
      window.addEventListener('pointerdown', pendingPipPromoteHandler, true);
    }
    if (!pendingPipKeyHandler) {
      pendingPipKeyHandler = (e) => {
        if (e.key === 'Escape') return;
        if (!pendingPipReopen || !current.active || current.overlayOpen) {
          destroyRestorePill();
          return;
        }
        destroyRestorePill();
        openDocumentPipWindow({ startMinimized: true, silent: true });
      };
      window.addEventListener('keydown', pendingPipKeyHandler, true);
    }
  }

  async function restorePopupAfterCircle({ expanded = false, fromStandaloneWindow = null } = {}) {
    const shouldReopenPip =
      restorePipAfterCircle &&
      current.active &&
      isDocumentPipSupported() &&
      (!pipWindow || pipWindow.closed);
    restorePipAfterCircle = false;

    if (shouldReopenPip) {
      const reopened = await openDocumentPipWindow({
        startMinimized: !expanded,
        silent: true
      });
      if (reopened) {
        destroyRestorePill();
        return true;
      }
      // Chromium excludes the physical Escape key from transient user activation, so when
      // the user pressed Escape without first clicking/drawing, immediately show the exact
      // matching bottom-right mini pill and auto-promote it back to always-on-top Document PiP
      // on the next interaction (or tab switch via Auto-PiP)!
      if (expanded) {
        miniPopupExpanded = true;
        try {
          (fromStandaloneWindow?.opener || window).focus();
        } catch {
          // Ignore focus restriction
        }
      } else {
        miniPopupExpanded = false;
        armPendingPipReopen();
      }
      emit();
      return false;
    }

    if (pipWindow && !pipWindow.closed) {
      destroyRestorePill();
      setPipMinimized(!expanded, { skipEmit: true });
      try {
        pipWindow.focus();
      } catch {
        // Ignore focus restriction
      }
    } else if (current.active) {
      miniPopupExpanded = Boolean(expanded);
    }
    emit();
    return Boolean(pipWindow && !pipWindow.closed);
  }

  function exitCircleToSearchOnly() {
    const stageRef = overlayWindow && overlayWindow !== window ? overlayWindow : null;
    pipCircleMode = false;
    current.pendingAsk = false;
    pipClearLassoFn?.();
    if (current.active && !current.analyzing) {
      current.status = 'Circle to Search off — tap ◯ Circle anytime';
    }
    // Attempt to restore Document PiP BEFORE closing the standalone stage window so any
    // active user activation (from clicking the Esc button or drawing a circle within 5s)
    // is still hot when requestWindow() runs!
    const restorePromise = restorePopupAfterCircle({ expanded: false, fromStandaloneWindow: stageRef });
    closeCircleOverlay();
    return restorePromise;
  }

  function openCircleStagePopupWindow(openerWin = window, onStageReady = null) {
    const baseWin = openerWin && !openerWin.closed ? openerWin : window;
    const scr = baseWin.screen || window.screen || {};
    const availLeft = Number.isFinite(scr.availLeft) ? scr.availLeft : 0;
    const availTop = Number.isFinite(scr.availTop) ? scr.availTop : 0;
    const availW = Math.max(800, Number(scr.availWidth || scr.width || 1280));
    const availH = Math.max(600, Number(scr.availHeight || scr.height || 800));
    const features = [
      'popup=yes',
      `left=${Math.round(availLeft)}`,
      `top=${Math.round(availTop)}`,
      `width=${Math.round(availW)}`,
      `height=${Math.round(availH)}`,
      'resizable=yes',
      'scrollbars=no'
    ].join(',');

    let mounted = false;
    const stageUrl = new URL('./circle-stage.html', window.location.href).href;

    const clearReadyHooks = () => {
      try {
        if (typeof window !== 'undefined' && window.__duetodayCircleStageReady === completeMount) {
          delete window.__duetodayCircleStageReady;
        }
      } catch {
        // Ignore cleanup error
      }
      try {
        if (baseWin && baseWin !== window && !baseWin.closed && baseWin.__duetodayCircleStageReady === completeMount) {
          delete baseWin.__duetodayCircleStageReady;
        }
      } catch {
        // Ignore cleanup error
      }
    };

    const completeMount = (win) => {
      if (mounted || !win || win.closed) return;
      mounted = true;
      clearReadyHooks();
      try {
        const boot = win.document?.getElementById?.('cts-stage-boot');
        boot?.remove();
      } catch {
        // Ignore boot cleanup error
      }
      onStageReady?.(win);
    };

    // Register on BOTH main window and PiP opener window so circle-stage.html
    // finds the callback regardless of which window opened it.
    if (typeof window !== 'undefined') {
      window.__duetodayCircleStageReady = completeMount;
    }
    if (baseWin && baseWin !== window && !baseWin.closed) {
      try {
        baseWin.__duetodayCircleStageReady = completeMount;
      } catch {
        // Ignore cross-window assignment error
      }
    }

    // Prefer opening from the main opener window when it has propagated transient activation
    // (guarantees a true standalone TYPE_POPUP window in Chrome over any other tab or app),
    // and fall back immediately to baseWin (pipWindow) if needed.
    const openerActive = Boolean(window.navigator?.userActivation?.isActive);
    const openOrder =
      openerActive && baseWin !== window ? [window, baseWin] : [baseWin, window];
    let stageWin = null;
    for (const candidateWin of openOrder) {
      if (!candidateWin || candidateWin.closed) continue;
      try {
        stageWin = candidateWin.open(stageUrl, 'duetoday_circle_stage', features);
      } catch {
        stageWin = null;
      }
      if (stageWin && !stageWin.closed) break;
    }
    if (!stageWin || stageWin.closed) {
      clearReadyHooks();
      return null;
    }

    try {
      stageWin.moveTo(Math.round(availLeft), Math.round(availTop));
      stageWin.resizeTo(Math.round(availW), Math.round(availH));
      stageWin.focus();
    } catch {
      // Ignore browser move/resize/focus limits
    }

    stageWin.addEventListener(
      'pagehide',
      () => {
        if (!mounted) {
          clearReadyHooks();
          if (current.overlayOpen) {
            current.overlayOpen = false;
            emit();
          }
        }
      },
      { once: true }
    );
    // Fallback hooks in case the cached stage page finished parsing before opener listener attached
    stageWin.addEventListener(
      'DOMContentLoaded',
      () => {
        completeMount(stageWin);
      },
      { once: true }
    );
    stageWin.addEventListener(
      'load',
      () => {
        completeMount(stageWin);
      },
      { once: true }
    );
    setTimeout(() => {
      if (
        !mounted &&
        stageWin &&
        !stageWin.closed &&
        stageWin.document?.readyState === 'complete' &&
        String(stageWin.location?.href || '').includes('circle-stage')
      ) {
        completeMount(stageWin);
      }
    }, 180);

    return stageWin;
  }

  async function triggerCircleFromPopup({ fromPip = false } = {}) {
    if (capturingCleanFrame) return;
    if (!current.active) {
      beginScreenCapture({
        fromPip,
        keepFocusOnApp: true,
        openOverlayAfterStart: false
      });
      return;
    }

    const isMonitor = current.displaySurface === 'monitor';
    const isWindow = current.displaySurface === 'window';
    const isBrowserTab = current.displaySurface === 'browser';
    const shouldSnapshotBeforeStage = isMonitor || isWindow || !current.displaySurface;
    const hadPipWindow = Boolean(pipWindow && !pipWindow.closed);
    const hadMiniPopup = Boolean(miniPopupRoot && miniPopupRoot.isConnected);

    // Triggered from the always-on-top Document PiP mini pop-up:
    // Close the floating pop-up COMPLETELY BEFORE taking the screenshot and starting full
    // screen so it NEVER gets baked into the screenshot or blocks any part of the screen!
    if (fromPip && hadPipWindow) {
      if (overlayRoot && overlayWindow && !overlayWindow.closed) {
        try {
          overlayWindow.focus();
        } catch {
          // Ignore focus restriction
        }
        return;
      }

      pipCircleMode = false;
      destroyRestorePill();
      restorePipAfterCircle = true;

      const useStandaloneStage = Boolean(
        (typeof document !== 'undefined' && document.hidden) || !mainTabRecentlyActive
      );
      const openerHasActivation = Boolean(window.navigator?.userActivation?.isActive);

      // Rare fallback: if another tab/app is active AND the browser did not propagate
      // pipWindow's click activation to the backgrounded opener window, grab a sync snap
      // and open the standalone stage from pipWindow first, then immediately close pipWindow
      // so the live pop-up still disappears during circling.
      if (useStandaloneStage && !openerHasActivation) {
        let syncSnap =
          (shouldSnapshotBeforeStage
            ? captureFromSourceElement(pipLiveVideoEl, {
                cropRect: null,
                maxWidth: 1920,
                rejectBlack: true
              }) ||
              captureJpegFrame({
                cropRect: null,
                maxWidth: 1920,
                rejectBlack: true
              })
            : null) || null;
        if (!syncSnap && shouldSnapshotBeforeStage) {
          syncSnap =
            (lastExternalScreenFrame?.dataUrl ? lastExternalScreenFrame : null) ||
            (current.fullFrameDataUrl
              ? { dataUrl: current.fullFrameDataUrl, width: 0, height: 0 }
              : null);
        }
        if (isMonitor && !syncSnap?.dataUrl) {
          onToast?.('Screen capture is still warming up — tap ◯ Circle again.');
          return;
        }
        const stageWin = openCircleStagePopupWindow(pipWindow, (win) => {
          openCircleOverlay({
            tryFullscreen: true,
            targetWindow: win,
            forceFrozenFrame: isBrowserTab ? null : syncSnap || null
          });
        });
        if (!stageWin) {
          restorePipAfterCircle = false;
          current.status = 'Pop-up blocked — allow pop-ups in address bar for full-screen Circle';
          enterPipCircleMode();
          onToast?.('Allow pop-ups for DueToday to open full-screen Circle to Search over other tabs.');
          return;
        }
        closeDocumentPipWindow();
        emit();
        return;
      }

      // Primary path (both DueToday tab AND other tabs/apps when opener has activation):
      // 1. Subscribe to live VideoFrames BEFORE closing Document PiP so we catch every
      //    Windows DWM close-animation frame and keep ONLY the final pop-up-free frame!
      // 2. Open the full-screen overlay (standalone stage over other tabs/apps, or direct
      //    fullscreen in DueToday) with ZERO pop-up blocking or baked into the screen!
      capturingCleanFrame = true;
      setCapturingCleanUiHidden(true);

      let cleanSnap = null;
      try {
        if (shouldSnapshotBeforeStage) {
          cleanSnap = await captureCleanFrameWhileHiding(
            () => {
              closeDocumentPipWindow();
              if (hadMiniPopup) {
                destroyMiniPopup();
              }
            },
            {
              hadOsPopup: true,
              hadInPagePopup: hadMiniPopup,
              maxWidth: 1920
            }
          );
        } else {
          closeDocumentPipWindow();
          if (hadMiniPopup) {
            destroyMiniPopup();
          }
          await new Promise((resolve) => setTimeout(resolve, 140));
        }
      } finally {
        capturingCleanFrame = false;
        setCapturingCleanUiHidden(false);
      }

      if (!cleanSnap && shouldSnapshotBeforeStage) {
        cleanSnap =
          (lastExternalScreenFrame?.dataUrl ? lastExternalScreenFrame : null) ||
          (current.fullFrameDataUrl
            ? { dataUrl: current.fullFrameDataUrl, width: 0, height: 0 }
            : null);
      }

      if (cleanSnap?.dataUrl) {
        cleanSnap.cleanNoPopup = true;
        lastExternalScreenFrame = cleanSnap;
        current.fullFrameDataUrl = cleanSnap.dataUrl;
      }

      if (useStandaloneStage) {
        if (isMonitor && !cleanSnap?.dataUrl) {
          await restorePopupAfterCircle({ expanded: false });
          onToast?.('Screen capture is still warming up — tap ◯ Circle again.');
          return;
        }
        const stageWin = openCircleStagePopupWindow(window, (win) => {
          openCircleOverlay({
            tryFullscreen: true,
            targetWindow: win,
            forceFrozenFrame: isBrowserTab ? null : cleanSnap || null
          });
        });
        if (!stageWin) {
          await restorePopupAfterCircle({ expanded: false });
          onToast?.('Allow pop-ups for DueToday to open full-screen Circle to Search over other tabs.');
        }
        return;
      }

      try {
        window.focus();
      } catch {
        // Ignore focus restriction
      }
      await openCircleOverlay({
        tryFullscreen: true,
        forceFrozenFrame: isMonitor || !current.displaySurface ? cleanSnap : null
      });
      return;
    }

    capturingCleanFrame = true;
    setCapturingCleanUiHidden(true);

    try {
      const hadRestorePill = Boolean(restorePillRoot && restorePillRoot.isConnected);
      const hidePopups = () => {
        destroyRestorePill();
        if (hadPipWindow) {
          restorePipAfterCircle = true;
          closeDocumentPipWindow();
        }
        if (hadMiniPopup) {
          destroyMiniPopup();
        }
      };

      let instantSnap = null;
      if (isMonitor || !current.displaySurface) {
        instantSnap = await captureCleanFrameWhileHiding(hidePopups, {
          hadOsPopup: hadPipWindow,
          hadInPagePopup: hadMiniPopup || hadRestorePill,
          maxWidth: 1920
        });
        if (instantSnap?.dataUrl) {
          instantSnap.cleanNoPopup = true;
          lastExternalScreenFrame = instantSnap;
          current.fullFrameDataUrl = instantSnap.dataUrl;
        }
      } else {
        hidePopups();
        if (hadMiniPopup || hadRestorePill) {
          await waitForFreshVideoFrameAfterHide({
            hadOsPopup: hadPipWindow,
            hadInPagePopup: hadMiniPopup || hadRestorePill
          });
        }
      }

      capturingCleanFrame = false;
      setCapturingCleanUiHidden(false);

      // For shared tabs/windows, keep forceFrozenFrame null so the live <video> renders
      // immediately with zero chance of a black snapshot.
      openCircleOverlay({
        tryFullscreen: true,
        forceFrozenFrame: isMonitor
          ? instantSnap || (lastExternalScreenFrame?.cleanNoPopup ? lastExternalScreenFrame : null)
          : null
      });
    } catch {
      capturingCleanFrame = false;
      setCapturingCleanUiHidden(false);
      emit();
    }
  }

  function closeCircleOverlay() {
    if (overlayLockTimer) {
      clearTimeout(overlayLockTimer);
      overlayLockTimer = null;
    }
    const winToClose = overlayWindow;
    const targetDoc =
      winToClose && !winToClose.closed
        ? winToClose.document
        : typeof document !== 'undefined'
          ? document
          : null;
    const wasOpen = Boolean(overlayRoot || (winToClose && winToClose !== window));

    for (const fn of overlayCleanupFns) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
    overlayCleanupFns = [];
    overlaySyncModelFn = null;
    overlaySyncThemeFn = null;
    overlayRefreshFn = null;

    if (targetDoc) {
      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      if (fsEl && overlayRoot && (fsEl === overlayRoot || overlayRoot.contains(fsEl))) {
        try {
          if (typeof targetDoc.exitFullscreen === 'function') {
            targetDoc.exitFullscreen().catch(() => {});
          } else if (typeof targetDoc.webkitExitFullscreen === 'function') {
            targetDoc.webkitExitFullscreen();
          }
        } catch {
          // Ignore fullscreen exit errors
        }
      }
    }

    if (overlayRoot) {
      try {
        overlayRoot.remove();
      } catch {
        // Ignore detached window remove errors
      }
      overlayRoot = null;
    }

    overlayWindow = null;
    if (winToClose && winToClose !== window && !winToClose.closed) {
      try {
        winToClose.close();
      } catch {
        // Ignore popup close errors
      }
    }

    if (current.overlayOpen || wasOpen) {
      current.overlayOpen = false;
      emit();
    }
  }

  function requestOverlayFullscreen(rootEl, targetDoc = typeof document !== 'undefined' ? document : null) {
    if (!rootEl || !targetDoc) return Promise.resolve(false);
    const activeFsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
    if (activeFsEl === rootEl || activeFsEl === targetDoc.documentElement) {
      return Promise.resolve(true);
    }
    const candidates = [rootEl, targetDoc.documentElement].filter(Boolean);
    for (const elCandidate of candidates) {
      try {
        if (typeof elCandidate.requestFullscreen === 'function') {
          return elCandidate
            .requestFullscreen({ navigationUI: 'hide' })
            .then(() => true)
            .catch(() =>
              elCandidate
                .requestFullscreen()
                .then(() => true)
                .catch(() => false)
            );
        }
        if (typeof elCandidate.webkitRequestFullscreen === 'function') {
          elCandidate.webkitRequestFullscreen();
          return Promise.resolve(true);
        }
      } catch {
        // Try next candidate
      }
    }
    return Promise.resolve(false);
  }

  async function openCircleOverlay({
    tryFullscreen = true,
    preferLive = false,
    forceFrozenFrame = null,
    targetWindow = null
  } = {}) {
    if (!current.active) {
      await beginScreenCapture({
        fromPip: false,
        keepFocusOnApp: true,
        openOverlayAfterStart: true
      });
      return;
    }

    const targetWin = targetWindow && !targetWindow.closed ? targetWindow : window;
    const targetDoc = targetWin.document;
    const isStandalonePopup = targetWin !== window;
    const scheduleFrame = (cb) =>
      typeof targetWin.requestAnimationFrame === 'function'
        ? targetWin.requestAnimationFrame(cb)
        : setTimeout(cb, 16);

    if (overlayRoot) {
      if (overlayWindow && overlayWindow !== targetWin) {
        closeCircleOverlay();
      } else {
        if (forceFrozenFrame) {
          overlayRefreshFn?.(forceFrozenFrame);
        }
        if (tryFullscreen) {
          requestOverlayFullscreen(overlayRoot, targetDoc);
        }
        if (isStandalonePopup) {
          try {
            targetWin.focus();
          } catch {
            // Ignore focus error
          }
        }
        return;
      }
    }

    cancelDelayedSnap();
    activeTheme = resolveScreenAssistTheme(getThemePalette?.());

    // Decide initial media mode BEFORE mounting overlay so monitor capture never sees
    // either our overlay or any floating mini pop-up.
    const isMonitorShare = current.displaySurface === 'monitor';
    let initialFrozenFrame = forceFrozenFrame || null;
    if (!initialFrozenFrame && isMonitorShare && !preferLive) {
      if (isStandalonePopup) {
        // Standalone full-screen stage is already open on top of the monitor; never snapshot
        // the monitor now (it would capture the dark stage window itself).
        initialFrozenFrame =
          (lastExternalScreenFrame?.dataUrl ? lastExternalScreenFrame : null) ||
          (current.fullFrameDataUrl
            ? { dataUrl: current.fullFrameDataUrl, width: 0, height: 0 }
            : null);
      } else {
        const hadPip = Boolean(pipWindow && !pipWindow.closed);
        const hadMini = Boolean(miniPopupRoot && miniPopupRoot.isConnected);
        const wasPipExpanded = hadPip && !pipMinimized;
        if (hadPip || hadMini) {
          capturingCleanFrame = true;
          setCapturingCleanUiHidden(true);
          try {
            if (hadPip) {
              setPipMinimized(true, { skipEmit: true });
            }
            if (hadMini) {
              destroyMiniPopup();
            }
            initialFrozenFrame = await captureCleanScreenFrame({
              hadOsPopup: false,
              hadInPagePopup: hadMini,
              waitMs: wasPipExpanded ? 110 : 0,
              maxWidth: 1920
            });
            if (initialFrozenFrame?.dataUrl) {
              lastExternalScreenFrame = initialFrozenFrame;
              current.fullFrameDataUrl = initialFrozenFrame.dataUrl;
            }
          } finally {
            capturingCleanFrame = false;
            setCapturingCleanUiHidden(false);
          }
        }
        if (!initialFrozenFrame?.dataUrl) {
          initialFrozenFrame =
            (lastExternalScreenFrame?.dataUrl ? lastExternalScreenFrame : null) ||
            captureJpegFrame({ cropRect: null, maxWidth: 1920, rejectBlack: true }) ||
            (current.fullFrameDataUrl
              ? { dataUrl: current.fullFrameDataUrl, width: 0, height: 0 }
              : null);
        }
      }
    } else if (miniPopupRoot && miniPopupRoot.isConnected) {
      destroyMiniPopup();
    }

    // NEVER display a live monitor stream on a full-screen overlay covering the monitor
    // (that causes an infinite hall-of-mirrors tunnel) and never open a blank black screen!
    if (isMonitorShare && !preferLive && !initialFrozenFrame?.dataUrl) {
      if (isStandalonePopup && !targetWin.closed) {
        try {
          targetWin.close();
        } catch {
          // Ignore close error
        }
      }
      onToast?.('Waiting for screen frame — tap ◯ Circle again in a moment.');
      return;
    }

    const root = targetDoc.createElement('div');
    root.id = 'cts-fullscreen-overlay';
    root.className = 'cts-overlay';
    root.tabIndex = -1;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Circle to Search full-screen overlay');
    applyThemeToOverlayRoot(root, activeTheme);

    // Subtle Liquid Optics glowing screen perimeter aura
    const edgeAura = targetDoc.createElement('div');
    edgeAura.className = 'cts-edge-aura';
    edgeAura.setAttribute('aria-hidden', 'true');

    // Full-screen interactive media + lasso stage
    const stage = targetDoc.createElement('div');
    stage.className = 'cts-stage';

    const allowLiveStageVideo = !(isMonitorShare && !preferLive);
    const stageVideo = targetDoc.createElement('video');
    stageVideo.className = 'cts-media-video';
    stageVideo.muted = true;
    stageVideo.playsInline = true;
    stageVideo.autoplay = true;
    if (!allowLiveStageVideo) {
      stageVideo.style.display = 'none';
    } else if (stream) {
      stageVideo.srcObject = stream;
      stageVideo.play().catch(() => {});
    }

    const stageImg = targetDoc.createElement('img');
    stageImg.className = 'cts-media-img';
    stageImg.alt = 'Shared screen capture for Circle to Search';
    stageImg.draggable = false;

    const lassoCanvas = targetDoc.createElement('canvas');
    lassoCanvas.className = 'cts-lasso-canvas';

    stage.append(stageVideo, stageImg, lassoCanvas);

    // Minimal Floating Top Pill Bar (matches Android Circle to Search 1:1)
    const topBar = targetDoc.createElement('div');
    topBar.className = 'cts-topbar';

    const topMeta = targetDoc.createElement('div');
    topMeta.className = 'cts-topbar-meta';
    const sparkleHolder = targetDoc.createElement('span');
    sparkleHolder.className = 'cts-sparkle-badge';
    sparkleHolder.appendChild(createSparkleSvg(targetDoc, 16, 'cts-top', activeTheme.lassoStops));
    const topHint = targetDoc.createElement('span');
    topHint.className = 'cts-topbar-hint';
    topHint.textContent = 'Circle anything to get the answer';
    topMeta.append(sparkleHolder, topHint);

    const topActions = targetDoc.createElement('div');
    topActions.className = 'cts-topbar-actions';

    const cancelBtn = targetDoc.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'cts-pill-btn';
    cancelBtn.textContent = 'Esc';
    cancelBtn.setAttribute('aria-label', 'Close Circle to Search');
    cancelBtn.title = 'Exit Circle to Search (Esc)';

    topActions.append(cancelBtn);
    topBar.append(topMeta, topActions);

    // Floating Ask Dock inside the full-screen overlay — appears right after circling
    // so the user sees exactly what they circled on the full screen before pressing Ask.
    const askDock = targetDoc.createElement('form');
    askDock.className = 'cts-ask-dock';
    askDock.style.display = 'none';

    const askThumb = targetDoc.createElement('img');
    askThumb.className = 'cts-ask-thumb';
    askThumb.alt = 'Circled screen area';

    const askInput = targetDoc.createElement('input');
    askInput.type = 'text';
    askInput.className = 'cts-ask-input';
    askInput.placeholder = 'Ask about circled area (or press Enter / Ask)…';
    askInput.setAttribute('aria-label', 'Ask about circled area');

    const askSubmitBtn = targetDoc.createElement('button');
    askSubmitBtn.type = 'submit';
    askSubmitBtn.className = 'cts-ask-submit';
    askSubmitBtn.textContent = 'Ask';

    askDock.append(askThumb, askInput, askSubmitBtn);

    root.append(stage, edgeAura, topBar, askDock);

    // State inside this overlay session
    let isFrozen = false;
    let frozenFrameObj = null;
    let drawing = false;
    let trailPoints = [];
    let stagedSelection = null; // { norm, frame }
    let didEnterFullscreen = false;

    const updateFullscreenBtn = () => {
      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      const inFs = Boolean(fsEl && (fsEl === root || fsEl === targetDoc.documentElement || root.contains(fsEl)));
      if (inFs) didEnterFullscreen = true;
      root.classList.toggle('is-fullscreen', inFs);
    };

    const setFrozenFrame = (frameObj) => {
      if (frameObj?.dataUrl) {
        frozenFrameObj = frameObj;
        isFrozen = true;
        stageImg.style.display = 'block';
        stageImg.onload = () => {
          if (isFrozen && stageImg.naturalWidth > 0) {
            stageVideo.style.visibility = 'hidden';
          }
          redrawCurrentOverlay();
        };
        stageImg.onerror = () => {
          frozenFrameObj = null;
          isFrozen = false;
          stageImg.style.display = 'none';
          stageVideo.style.visibility = 'visible';
        };
        stageImg.src = frameObj.dataUrl;
        if (stageImg.complete && stageImg.naturalWidth > 0) {
          stageVideo.style.visibility = 'hidden';
        }
      } else {
        frozenFrameObj = null;
        isFrozen = false;
        stageImg.onload = null;
        stageImg.onerror = null;
        stageImg.removeAttribute('src');
        stageImg.style.display = 'none';
        stageVideo.style.visibility = 'visible';
      }
    };

    if (initialFrozenFrame?.dataUrl) {
      setFrozenFrame(initialFrozenFrame);
    } else {
      setFrozenFrame(null);
    }

    overlaySyncModelFn = null;
    overlaySyncThemeFn = () => {
      applyThemeToOverlayRoot(root, activeTheme);
      const grads = root.querySelectorAll('linearGradient[data-gem-sparkle-grad="1"]');
      grads.forEach((g) => {
        const stops = g.querySelectorAll('stop');
        if (stops[0]) stops[0].setAttribute('stop-color', activeTheme.lassoStops[0]);
        if (stops[1]) stops[1].setAttribute('stop-color', activeTheme.lassoStops[1]);
        if (stops[2]) stops[2].setAttribute('stop-color', activeTheme.lassoStops[2]);
      });
      redrawCurrentOverlay();
    };

    const getSourceMediaDimensions = () => {
      if (isFrozen) {
        return {
          w: stageImg.naturalWidth || frozenFrameObj?.width || stage.clientWidth || 1,
          h: stageImg.naturalHeight || frozenFrameObj?.height || stage.clientHeight || 1
        };
      }
      return {
        w: stageVideo.videoWidth || videoEl?.videoWidth || stage.clientWidth || 1,
        h: stageVideo.videoHeight || videoEl?.videoHeight || stage.clientHeight || 1
      };
    };

    const resizeCanvas = () => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(2, targetWin.devicePixelRatio || window.devicePixelRatio || 1);
      lassoCanvas.width = Math.round(rect.width * dpr);
      lassoCanvas.height = Math.round(rect.height * dpr);
      const ctx = lassoCanvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const drawOverlayCanvas = (points, normBox = null) => {
      const rect = stage.getBoundingClientRect();
      const ctx = lassoCanvas.getContext('2d');
      if (!ctx || !rect.width || !rect.height) return;
      const t = activeTheme;
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (normBox) {
        const dims = getSourceMediaDimensions();
        const fitted = computeContainedRect(rect.width, rect.height, dims.w, dims.h);
        const bx = fitted.x + normBox.x * fitted.w;
        const by = fitted.y + normBox.y * fitted.h;
        const bw = normBox.w * fitted.w;
        const bh = normBox.h * fitted.h;
        const radius = Math.min(18, Math.max(8, Math.min(bw, bh) * 0.14));

        // Translucent scrim outside the rounded cutout using even-odd clip
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, rect.width, rect.height);
        ctx.roundRect(bx, by, bw, bh, radius);
        ctx.clip('evenodd');
        ctx.fillStyle = t.scrim;
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.restore();

        // Glowing Liquid Optics outline around the circled region
        const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        grad.addColorStop(0, t.lassoStops[0]);
        grad.addColorStop(0.5, t.lassoStops[1]);
        grad.addColorStop(1, t.lassoStops[2]);

        ctx.save();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = themeHexRgba(t.accentHex, 0.78);
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, radius);
        ctx.stroke();

        // Crisp luminous corner reticle brackets (authentic Circle to Search lock-in feel)
        const arm = Math.min(22, Math.max(10, Math.min(bw, bh) * 0.2));
        ctx.shadowBlur = 10;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        // Top-left
        ctx.moveTo(bx + arm, by);
        ctx.lineTo(bx + radius, by);
        ctx.quadraticCurveTo(bx, by, bx, by + radius);
        ctx.lineTo(bx, by + arm);
        // Top-right
        ctx.moveTo(bx + bw - arm, by);
        ctx.lineTo(bx + bw - radius, by);
        ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + radius);
        ctx.lineTo(bx + bw, by + arm);
        // Bottom-right
        ctx.moveTo(bx + bw, by + bh - arm);
        ctx.lineTo(bx + bw, by + bh - radius);
        ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - radius, by + bh);
        ctx.lineTo(bx + bw - arm, by + bh);
        // Bottom-left
        ctx.moveTo(bx + arm, by + bh);
        ctx.lineTo(bx + radius, by + bh);
        ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - radius);
        ctx.lineTo(bx, by + bh - arm);
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (points.length < 2) return;
      const dims = getSourceMediaDimensions();
      const fitted = computeContainedRect(rect.width, rect.height, dims.w, dims.h);
      const canvasPoints = points.map((pt) =>
        typeof pt.mx === 'number' && typeof pt.my === 'number'
          ? { x: fitted.x + pt.mx * fitted.w, y: fitted.y + pt.my * fitted.h }
          : pt
      );

      const grad = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      grad.addColorStop(0, t.lassoStops[0]);
      grad.addColorStop(0.5, t.lassoStops[1]);
      grad.addColorStop(1, t.lassoStops[2]);

      const traceSmoothPath = () => {
        ctx.beginPath();
        ctx.moveTo(canvasPoints[0].x, canvasPoints[0].y);
        for (let i = 1; i < canvasPoints.length - 1; i += 1) {
          const midX = (canvasPoints[i].x + canvasPoints[i + 1].x) * 0.5;
          const midY = (canvasPoints[i].y + canvasPoints[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(canvasPoints[i].x, canvasPoints[i].y, midX, midY);
        }
        const last = canvasPoints[canvasPoints.length - 1];
        ctx.lineTo(last.x, last.y);
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 9;
      ctx.shadowColor = themeHexRgba(t.accentHex, 0.85);
      ctx.shadowBlur = 22;
      traceSmoothPath();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = 3;
      traceSmoothPath();
      ctx.stroke();
      ctx.restore();
    };

    const redrawCurrentOverlay = () => {
      resizeCanvas();
      if (stagedSelection?.norm) {
        drawOverlayCanvas([], stagedSelection.norm);
      } else if (drawing && trailPoints.length > 1) {
        drawOverlayCanvas(trailPoints);
      } else {
        drawOverlayCanvas([]);
      }
    };

    stageImg.addEventListener('load', redrawCurrentOverlay);
    stageVideo.addEventListener('loadedmetadata', redrawCurrentOverlay);

    const clearStagedSelection = ({ unfreezeIfLiveCapable = true } = {}) => {
      stagedSelection = null;
      askDock.style.display = 'none';
      askDock.classList.remove('is-top');
      askInput.value = '';
      topHint.textContent = 'Circle anything to get the answer';
      if (unfreezeIfLiveCapable && !isMonitorShare && !forceFrozenFrame) {
        setFrozenFrame(null);
      }
      drawOverlayCanvas([]);
    };

    overlayRefreshFn = (nextFrame) => {
      clearStagedSelection({ unfreezeIfLiveCapable: false });
      if (nextFrame?.dataUrl) {
        setFrozenFrame(nextFrame);
      }
      scheduleFrame(redrawCurrentOverlay);
    };

    const clientPointToMediaNorm = (clientX, clientY) => {
      const rect = stage.getBoundingClientRect();
      const px = Math.max(0, Math.min(rect.width || 1, clientX - rect.left));
      const py = Math.max(0, Math.min(rect.height || 1, clientY - rect.top));
      const dims = getSourceMediaDimensions();
      const fitted = computeContainedRect(rect.width || 1, rect.height || 1, dims.w, dims.h);
      const mx = fitted.w > 0 ? Math.max(0, Math.min(1, (px - fitted.x) / fitted.w)) : 0;
      const my = fitted.h > 0 ? Math.max(0, Math.min(1, (py - fitted.y) / fitted.h)) : 0;
      return { x: px, y: py, mx, my };
    };

    // Pointer handlers for circling directly across the full screen
    const onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      if (!current.active) return;

      // If browser blocked pre-gesture fullscreen on the in-tab overlay, enter true
      // edge-to-edge fullscreen on first interaction (skip for standalone popup windows
      // which already fill the screen, so dragging a circle never jumps mid-stroke).
      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      if (tryFullscreen && !isStandalonePopup && !fsEl) {
        requestOverlayFullscreen(root, targetDoc);
      }

      // Freeze live video at the exact moment circling starts using the visible stageVideo
      // so nothing shifts under the lasso (and never replace with a blank black frame).
      if (!isFrozen) {
        const snap = captureJpegFrame({
          cropRect: null,
          maxWidth: 1920,
          preferredVideo: stageVideo,
          rejectBlack: true
        });
        if (snap?.dataUrl) {
          setFrozenFrame(snap);
        }
      }

      resizeCanvas();
      drawing = true;
      stagedSelection = null;
      askDock.style.display = 'none';
      askDock.classList.remove('is-top');
      topHint.textContent = 'Circle anything to get the answer';
      root.classList.add('is-drawing');
      trailPoints = [clientPointToMediaNorm(e.clientX, e.clientY)];
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors
      }
    };

    const onPointerMove = (e) => {
      if (!drawing) return;
      const pt = clientPointToMediaNorm(e.clientX, e.clientY);
      const prev = trailPoints[trailPoints.length - 1];
      const rect = stage.getBoundingClientRect();
      const dx = prev ? Math.abs(pt.mx - prev.mx) * (rect.width || 1) : 99;
      const dy = prev ? Math.abs(pt.my - prev.my) * (rect.height || 1) : 99;
      if (!prev || Math.hypot(dx, dy) >= 2.5) {
        trailPoints.push(pt);
        drawOverlayCanvas(trailPoints);
      }
    };

    let closingForAction = false;

    const finishOverlayLasso = () => {
      if (!drawing || closingForAction) return;
      drawing = false;
      root.classList.remove('is-drawing');
      const rect = stage.getBoundingClientRect();
      if (trailPoints.length < 3 || !rect.width || !rect.height) {
        clearStagedSelection({ unfreezeIfLiveCapable: true });
        return;
      }

      let minMx = Infinity;
      let minMy = Infinity;
      let maxMx = -Infinity;
      let maxMy = -Infinity;
      for (const p of trailPoints) {
        if (p.mx < minMx) minMx = p.mx;
        if (p.my < minMy) minMy = p.my;
        if (p.mx > maxMx) maxMx = p.mx;
        if (p.my > maxMy) maxMy = p.my;
      }

      const padM = 0.016;
      const mx1 = Math.max(0, minMx - padM);
      const my1 = Math.max(0, minMy - padM);
      const mx2 = Math.min(1, maxMx + padM);
      const my2 = Math.min(1, maxMy + padM);

      const norm = normalizeCropRect({
        x: mx1,
        y: my1,
        w: mx2 - mx1,
        h: my2 - my1
      });

      if (!norm) {
        clearStagedSelection({ unfreezeIfLiveCapable: true });
        return;
      }

      // Crop pixel-accurately from the exact frozen frame or visible stageVideo on screen
      const croppedFrame =
        (isFrozen && stageImg.complete && stageImg.naturalWidth > 0
          ? captureFromSourceElement(stageImg, { cropRect: norm, rejectBlack: false })
          : null) ||
        captureFromSourceElement(stageVideo, { cropRect: norm, rejectBlack: false }) ||
        captureJpegFrame({ cropRect: norm, preferredVideo: stageVideo, rejectBlack: false });

      if (!croppedFrame?.dataUrl) {
        clearStagedSelection({ unfreezeIfLiveCapable: true });
        onToast?.('Waiting for screen frame — try circling again.');
        return;
      }

      // Keep the full-screen overlay open with the glowing cutout & corner brackets
      // right over the circled area so the user can see exactly what they circled,
      // re-circle if needed, or type a question / press Enter / Ask right here!
      stagedSelection = { norm, frame: croppedFrame };
      stagedCropFrame = croppedFrame;
      lastCircledFrame = croppedFrame;
      current.cropRect = norm;
      current.previewDataUrl = croppedFrame.dataUrl;
      current.pendingAsk = true;
      current.error = '';
      current.status = 'Area circled — ask a question (optional) or tap Ask';

      drawOverlayCanvas([], norm);
      topHint.textContent = 'Area circled — ask below, drag again to re-circle, or Esc';
      askThumb.src = croppedFrame.dataUrl;
      // Place the Ask bar at the top only if the user circled near the bottom quarter
      // so the bar never covers the highlighted circled area.
      askDock.classList.toggle('is-top', norm.y + norm.h > 0.72 && norm.y > 0.24);
      askDock.style.display = 'flex';
      emit();

      scheduleFrame(() => {
        try {
          askInput.focus({ preventScroll: true });
        } catch {
          // Ignore focus restriction
        }
      });
    };

    const submitCircledOverlayAsk = (e) => {
      if (e) e.preventDefault();
      if (!stagedSelection?.frame || closingForAction) return;
      closingForAction = true;

      const question = askInput.value.trim();
      const { norm, frame: croppedFrame } = stagedSelection;
      const stageRef = isStandalonePopup ? targetWin : null;

      // Reopen & expand the always-on-top floating Gemini answer pop-up immediately
      // (Ask click / Enter grants fresh transient user activation!) and close full screen.
      if (pipWindow && !pipWindow.closed) {
        setPipMinimized(false, { skipEmit: true });
        try {
          pipWindow.focus();
        } catch {
          // Ignore focus restriction
        }
        closeCircleOverlay();
        scanNow({
          customQuestion: question,
          cropRect: norm,
          preCapturedFrame: croppedFrame,
          keepCroppedContext: true
        });
      } else {
        restorePipAfterCircle = true;
        restorePopupAfterCircle({ expanded: true, fromStandaloneWindow: stageRef });
        closeCircleOverlay();
        scanNow({
          customQuestion: question,
          cropRect: norm,
          preCapturedFrame: croppedFrame,
          keepCroppedContext: true
        });
      }
    };

    askDock.addEventListener('submit', submitCircledOverlayAsk);

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', finishOverlayLasso);
    stage.addEventListener('pointercancel', () => {
      if (!drawing) return;
      drawing = false;
      root.classList.remove('is-drawing');
      clearStagedSelection({ unfreezeIfLiveCapable: true });
    });

    cancelBtn.addEventListener('click', () => {
      exitCircleToSearchOnly();
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        exitCircleToSearchOnly();
      } else if (
        e.key === 'Enter' &&
        stagedSelection?.frame &&
        !closingForAction &&
        targetDoc.activeElement !== askInput
      ) {
        e.preventDefault();
        submitCircledOverlayAsk();
      }
    };

    const onFullscreenChange = () => {
      updateFullscreenBtn();
      scheduleFrame(redrawCurrentOverlay);
      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      const inFs = Boolean(
        fsEl && (fsEl === root || fsEl === targetDoc.documentElement || root.contains(fsEl))
      );
      if (didEnterFullscreen && !inFs && !overlayLockTimer && !closingForAction) {
        // User pressed Esc while in browser fullscreen -> ONLY turn off Circle to Search, keep the pop-up open!
        exitCircleToSearchOnly();
      }
    };

    const onResize = () => {
      scheduleFrame(redrawCurrentOverlay);
    };

    const onPopupClosed = () => {
      if (overlayWindow === targetWin && !closingForAction) {
        exitCircleToSearchOnly();
      }
    };

    targetDoc.addEventListener('keydown', onKeyDown, true);
    targetDoc.addEventListener('fullscreenchange', onFullscreenChange);
    targetDoc.addEventListener('webkitfullscreenchange', onFullscreenChange);
    targetWin.addEventListener('resize', onResize);
    if (isStandalonePopup) {
      targetWin.addEventListener('pagehide', onPopupClosed);
      targetWin.addEventListener('beforeunload', onPopupClosed);
    }

    let ro = null;
    const RO = targetWin.ResizeObserver || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (RO) {
      ro = new RO(() => redrawCurrentOverlay());
      ro.observe(stage);
    }

    overlayCleanupFns = [
      () => targetDoc.removeEventListener('keydown', onKeyDown, true),
      () => targetDoc.removeEventListener('fullscreenchange', onFullscreenChange),
      () => targetDoc.removeEventListener('webkitfullscreenchange', onFullscreenChange),
      () => targetWin.removeEventListener('resize', onResize),
      () => {
        if (isStandalonePopup) {
          targetWin.removeEventListener('pagehide', onPopupClosed);
          targetWin.removeEventListener('beforeunload', onPopupClosed);
        }
      },
      () => ro?.disconnect(),
      () => {
        stageVideo.srcObject = null;
      }
    ];

    overlayWindow = targetWin;
    overlayRoot = root;
    targetDoc.body.appendChild(root);
    current.overlayOpen = true;
    emit();

    // Start video playback AFTER attaching to the live DOM (only for non-monitor shares
    // so monitor shares can NEVER produce a hall-of-mirrors feedback tunnel).
    if (allowLiveStageVideo) {
      if (stream && stageVideo.srcObject !== stream) {
        stageVideo.srcObject = stream;
      }
      if (stream) {
        stageVideo.play().catch(() => {});
      }
    }

    try {
      if (isStandalonePopup) {
        targetWin.focus();
      }
      root.focus({ preventScroll: true });
    } catch {
      // Ignore focus restriction
    }

    updateFullscreenBtn();
    const revealOverlay = () => {
      redrawCurrentOverlay();
      root.classList.add('is-visible');
    };
    scheduleFrame(revealOverlay);
    const revealSafetyTimer = setTimeout(revealOverlay, 35);
    overlayCleanupFns.push(() => clearTimeout(revealSafetyTimer));

    if (isStandalonePopup) {
      setTimeout(redrawCurrentOverlay, 120);
    }

    if (tryFullscreen) {
      const attemptAutoFullscreen = async () => {
        if (overlayRoot !== root) return false;
        const ok = await requestOverlayFullscreen(root, targetDoc);
        updateFullscreenBtn();
        scheduleFrame(redrawCurrentOverlay);
        return ok;
      };

      const enteredNow = await attemptAutoFullscreen();
      if (!enteredNow && overlayRoot === root) {
        // When switching back from a background tab via window.focus(), Chrome may take
        // ~15-60ms to flip document.hidden to false before allowing requestFullscreen().
        // Retry automatically as soon as the tab becomes visible/focused (still within the
        // 5s transient user activation window!).
        let retryDone = false;
        let retryTimer1 = null;
        let retryTimer2 = null;
        const stopFsRetries = () => {
          if (retryDone) return;
          retryDone = true;
          clearTimeout(retryTimer1);
          clearTimeout(retryTimer2);
          targetDoc.removeEventListener('visibilitychange', onTabVisibleRetry);
          targetWin.removeEventListener('focus', onTabVisibleRetry);
        };
        const onTabVisibleRetry = () => {
          if (retryDone || overlayRoot !== root) {
            stopFsRetries();
            return;
          }
          if (targetDoc.hidden) return;
          attemptAutoFullscreen().then((ok) => {
            if (ok) stopFsRetries();
          });
        };
        targetDoc.addEventListener('visibilitychange', onTabVisibleRetry);
        targetWin.addEventListener('focus', onTabVisibleRetry);
        retryTimer1 = setTimeout(onTabVisibleRetry, 45);
        retryTimer2 = setTimeout(() => {
          onTabVisibleRetry();
          setTimeout(stopFsRetries, 600);
        }, 160);
        overlayCleanupFns.push(stopFsRetries);
      }
    }
  }

  function teardownStreamOnly() {
    solveGeneration += 1;
    stopExternalFrameWatcher();
    cancelDelayedSnap();
    closeCircleOverlay();
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
      if (videoEl.parentNode) videoEl.remove();
      videoEl = null;
    }
    if (pipVideoEl) {
      pipVideoEl.srcObject = null;
    }
    if (pipLiveVideoEl) {
      pipLiveVideoEl.srcObject = null;
    }
    lastCapturedFrame = null;
    lastExternalScreenFrame = null;
    stagedCropFrame = null;
    lastCircledFrame = null;
    current.displaySurface = '';
  }

  async function beginScreenCapture({
    fromPip = false,
    keepFocusOnApp = true,
    openOverlayAfterStart = false
  } = {}) {
    if (!isScreenShareSupported()) {
      onToast?.('Live screen sharing works on desktop browsers (Chrome, Chromebook, Edge, Safari, Firefox) and the Android app.');
      return false;
    }

    const openerHasActivation = Boolean(window.navigator?.userActivation?.isActive);
    const mediaDevices =
      (!fromPip || openerHasActivation) && window.navigator?.mediaDevices?.getDisplayMedia
        ? window.navigator.mediaDevices
        : pipWindow?.navigator?.mediaDevices?.getDisplayMedia
          ? pipWindow.navigator.mediaDevices
          : window.navigator.mediaDevices;

    let controller = null;
    const displayOptions = {
      video: {
        frameRate: { ideal: 12, max: 20 }
      },
      audio: false,
      selfBrowserSurface: 'exclude'
    };

    if (keepFocusOnApp && typeof window.CaptureController === 'function') {
      try {
        controller = new window.CaptureController();
        displayOptions.controller = controller;
      } catch {
        controller = null;
      }
    }

    let nextStream = null;
    try {
      nextStream = await mediaDevices.getDisplayMedia(displayOptions);
    } catch (err) {
      if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
        onToast?.(err?.message || 'Could not start screen sharing.');
      }
      return false;
    }

    const nextVideoTrack = nextStream.getVideoTracks()[0];
    const detectedSurface = nextVideoTrack?.getSettings?.()?.displaySurface || '';
    if (controller && nextVideoTrack) {
      try {
        if (detectedSurface === 'browser' || detectedSurface === 'window') {
          controller.setFocusBehavior('no-focus-change');
        }
      } catch {
        // Ignore if browser rejects conditional focus
      }
    }

    teardownStreamOnly();
    stream = nextStream;

    // Attach un-occluded 16px <video> to document.body (opacity 0.015, high z-index) so
    // Chromium's compositor NEVER culls frame decoding on static Windows WGC screen shares.
    videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;
    videoEl.setAttribute('aria-hidden', 'true');
    videoEl.style.position = 'fixed';
    videoEl.style.width = '16px';
    videoEl.style.height = '16px';
    videoEl.style.opacity = '0.015';
    videoEl.style.pointerEvents = 'none';
    videoEl.style.bottom = '0';
    videoEl.style.right = '0';
    videoEl.style.zIndex = '2147483640';
    videoEl.srcObject = stream;
    document.body.appendChild(videoEl);

    if (nextVideoTrack) {
      nextVideoTrack.addEventListener('ended', () => {
        if (stream === nextStream) {
          stop();
        }
      });
    }

    current.active = true;
    current.analyzing = false;
    current.displaySurface = detectedSurface;
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
    lastCircledFrame = null;
    current.error = '';
    current.answer = '';
    current.previewDataUrl = '';
    current.fullFrameDataUrl = '';
    current.status = 'Ready — tap ◯ Circle on the pop-up';
    pipCircleMode = false;
    miniPopupExpanded = false;
    registerAutoPipActionHandler(true);

    try {
      await videoEl.play();
    } catch {
      // Some browsers resolve frames even without explicit play promise
    }
    await waitForVideoReady(videoEl, 1800);

    // Reset tab active flag right after the OS screen picker closes (the picker dialog
    // temporarily blurs window, which shouldn't make DueToday look backgrounded!).
    mainTabRecentlyActive = typeof document !== 'undefined' ? !document.hidden : true;
    startExternalFrameWatcher();
    attachStreamToPipVideo();
    let seedUrl = refreshFullFrameSnapshot();
    if (!seedUrl) {
      const seedSnap = await captureCleanScreenFrame({ waitMs: 0, maxWidth: 1920 });
      if (seedSnap?.dataUrl) {
        // Only mark cleanNoPopup if no floating PiP window was visible during seed capture
        seedSnap.cleanNoPopup = !(pipWindow && !pipWindow.closed);
        lastExternalScreenFrame = seedSnap;
        current.fullFrameDataUrl = seedSnap.dataUrl;
      }
    }
    if (pipWindow && !pipWindow.closed && !openOverlayAfterStart) {
      setPipMinimized(true, { skipEmit: true });
    }
    emit();

    if (openOverlayAfterStart) {
      await openCircleOverlay({ tryFullscreen: true });
    }

    return true;
  }

  function attachStreamToPipVideo() {
    if (!stream) return;
    if (pipLiveVideoEl) {
      if (pipLiveVideoEl.srcObject !== stream) {
        pipLiveVideoEl.srcObject = stream;
      }
      if (pipLiveVideoEl.paused) {
        pipLiveVideoEl.play().catch(() => {});
      }
    }
    if (pipVideoEl) {
      if (pipVideoEl.srcObject !== stream) {
        pipVideoEl.srcObject = stream;
      }
      if (pipVideoEl.paused) {
        pipVideoEl.play().catch(() => {});
      }
    }
  }

  async function start() {
    if (current.active) {
      stop();
      return;
    }
    if (!isScreenShareSupported()) {
      onToast?.('Live screen sharing works on desktop browsers (Chrome, Chromebook, Edge, Safari, Firefox) and the Android app.');
      return;
    }

    // Google App on Windows style: open the compact minimized floating pop-up BEFORE circling,
    // so the user starts with the sleek little pop-up and taps ◯ Circle whenever ready.
    if (isDocumentPipSupported() && (!pipWindow || pipWindow.closed)) {
      await openDocumentPipWindow({ startMinimized: true });
    }

    await beginScreenCapture({
      fromPip: Boolean(pipWindow && !pipWindow.closed),
      keepFocusOnApp: true,
      openOverlayAfterStart: false
    });
  }

  function closeDocumentPipWindow() {
    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.close();
      } catch {
        // Ignore close errors
      }
    }
    pipWindow = null;
    pipVideoEl = null;
    pipLiveVideoEl = null;
    pipCircleMode = false;
    pipMinimized = true;
    lastPipBodySignature = '';
    lastPipTargetSize = { w: 0, h: 0 };
    if (current.pipMode === 'document') {
      current.pipOpen = false;
      current.pipMode = 'none';
    }
  }

  function closeVideoPipWindow() {
    if (typeof document !== 'undefined' && document.pictureInPictureElement && document.pictureInPictureElement === videoPipEl) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (videoPipEl && typeof videoPipEl.webkitSetPresentationMode === 'function') {
      try {
        if (videoPipEl.webkitPresentationMode === 'picture-in-picture') {
          videoPipEl.webkitSetPresentationMode('inline');
        }
      } catch {
        // Ignore
      }
    }
    if (videoPipStream) {
      for (const track of videoPipStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      videoPipStream = null;
    }
    if (videoPipEl) {
      videoPipEl.srcObject = null;
      if (videoPipEl.parentNode) videoPipEl.remove();
      videoPipEl = null;
    }
    videoPipCanvas = null;
    videoPipCtx = null;
    if (current.pipMode === 'video') {
      current.pipOpen = false;
      current.pipMode = 'none';
    }
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const lines = [];
    for (const para of paragraphs) {
      const clean = para.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim();
      if (!clean) {
        lines.push({ text: '', blank: true });
        continue;
      }
      const isAnswer = clean.startsWith('✅');
      const isHeading = /^#{1,4}\s+/.test(clean);
      const display = clean.replace(/^#{1,4}\s+/, '');
      const words = display.split(/\s+/);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push({ text: line, isAnswer, isHeading });
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        lines.push({ text: line, isAnswer, isHeading });
      }
    }
    return lines;
  }

  function applyThemeToPipDoc(doc, themeObj = activeTheme) {
    if (!doc?.documentElement || !themeObj) return;
    const t = themeObj;
    const root = doc.documentElement;
    root.setAttribute('data-theme', t.isLight ? 'light' : 'dark');
    const vars = {
      '--gem-bg': t.bgHex,
      '--gem-surface': t.surface,
      '--gem-surface-variant': t.surfaceVariant,
      '--gem-ink': t.ink,
      '--gem-muted': t.muted,
      '--gem-accent': t.accentHex,
      '--gem-on-accent': t.onAccent,
      '--gem-accent-soft': t.accentSoft,
      '--gem-accent-soft-hover': t.accentSoftHover,
      '--gem-accent-border': t.accentBorder,
      '--gem-accent-shadow': t.accentShadow,
      '--gem-glass-bg': t.glassBg,
      '--gem-glass-bg-hover': t.glassBgHover,
      '--gem-glass-border': t.glassBorder,
      '--gem-rim-strong': t.glassRimStrong,
      '--gem-glow': t.glowColor,
      '--gem-grid': t.gridLine,
      '--gem-aura-0': t.lassoStops[0],
      '--gem-aura-1': t.lassoStops[1],
      '--gem-aura-2': t.lassoStops[2],
      '--gem-input-bg': t.inputBg,
      '--gem-body-bg': t.bodyBg,
      '--gem-heading': t.headingColor,
      '--gem-code-bg': t.codeBg,
      '--gem-answer-bg': t.answerBg,
      '--gem-answer-border': t.answerBorder,
      '--gem-answer-ink': t.answerInk,
      '--gem-shimmer-mid': t.shimmerMid,
      '--gem-shimmer-edge': t.shimmerEdge,
      '--gem-danger-bg': t.dangerBg,
      '--gem-danger-bg-hover': t.dangerBgHover,
      '--gem-danger-border': t.dangerBorder,
      '--gem-danger-fg': t.dangerFg,
      '--gem-danger-strong': t.dangerStrong,
      '--gem-shadow-drop': t.isLight ? 'rgba(14, 14, 18, 0.14)' : 'rgba(0, 0, 0, 0.48)',
      '--gem-caustic': t.isLight ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.14)'
    };
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    const grads = doc.querySelectorAll('linearGradient[data-gem-sparkle-grad="1"]');
    grads.forEach((g) => {
      const stops = g.querySelectorAll('stop');
      if (stops[0]) stops[0].setAttribute('stop-color', t.lassoStops[0]);
      if (stops[1]) stops[1].setAttribute('stop-color', t.lassoStops[1]);
      if (stops[2]) stops[2].setAttribute('stop-color', t.lassoStops[2]);
    });
  }

  function syncTheme(nextPalette) {
    activeTheme = resolveScreenAssistTheme(nextPalette || getThemePalette?.());
    if (overlayRoot) {
      overlaySyncThemeFn?.();
    }
    if (miniPopupRoot) {
      applyThemeToOverlayRoot(miniPopupRoot, activeTheme);
      const grads = miniPopupRoot.querySelectorAll('linearGradient');
      grads.forEach((g) => {
        const stops = g.querySelectorAll('stop');
        if (stops[0]) stops[0].setAttribute('stop-color', activeTheme.lassoStops[0]);
        if (stops[1]) stops[1].setAttribute('stop-color', activeTheme.lassoStops[1]);
        if (stops[2]) stops[2].setAttribute('stop-color', activeTheme.lassoStops[2]);
      });
    }
    if (pipWindow && !pipWindow.closed) {
      applyThemeToPipDoc(pipWindow.document, activeTheme);
    }
    if (current.pipMode === 'video') {
      renderVideoPipCanvas();
    }
  }

  function renderVideoPipCanvas() {
    if (!videoPipCanvas || !videoPipCtx) return;
    const t = resolveScreenAssistTheme(getThemePalette?.());
    activeTheme = t;
    const ctx = videoPipCtx;
    const W = videoPipCanvas.width;
    const H = videoPipCanvas.height;

    // Liquid Glass canvas background + subtle optical grid + depth glow
    ctx.fillStyle = t.bgHex;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.38, H * 0.18, 20, W * 0.38, H * 0.18, W * 0.72);
    glow.addColorStop(0, t.glowColor);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = t.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (W % 48) * 0.5; x < W; x += 48) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = (H % 48) * 0.5; y < H; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Top optical prism strip
    const topGrad = ctx.createLinearGradient(0, 0, W, 0);
    topGrad.addColorStop(0, t.lassoStops[0]);
    topGrad.addColorStop(0.5, t.lassoStops[1]);
    topGrad.addColorStop(1, t.lassoStops[2]);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 5);

    // Header
    ctx.fillStyle = t.glassBorder;
    ctx.fillRect(0, 96, W, 1);

    ctx.fillStyle = t.accentHex;
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillText('✦', 30, 56);

    ctx.fillStyle = t.ink;
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('Gemini Live', 66, 54);

    ctx.fillStyle = t.muted;
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(current.status || 'Ready to solve', 66, 82);

    const padX = 32;
    const maxW = W - padX * 2;
    let y = 142;

    const bodyText = current.error
      ? `Error: ${current.error}`
      : current.answer
        ? current.answer
        : current.analyzing
          ? 'Thinking and solving…'
          : 'Circle an area or tap Solve Screen in DueToday — answers appear here on top of every tab.';

    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    const lines = wrapCanvasText(ctx, bodyText, maxW);
    for (const item of lines) {
      if (y > H - 46) break;
      if (item.blank) {
        y += 14;
        continue;
      }
      if (current.error) {
        ctx.fillStyle = t.dangerFg;
        ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      } else if (item.isAnswer) {
        ctx.fillStyle = t.ink;
        ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      } else if (item.isHeading) {
        ctx.fillStyle = t.headingColor;
        ctx.font = '700 25px system-ui, -apple-system, sans-serif';
      } else if (!current.answer) {
        ctx.fillStyle = t.muted;
        ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      } else {
        ctx.fillStyle = t.ink;
        ctx.font = '500 23px system-ui, -apple-system, sans-serif';
      }
      ctx.fillText(item.text, padX, y);
      y += item.isAnswer ? 38 : 34;
    }

    ctx.fillStyle = t.glassBorder;
    ctx.fillRect(0, H - 46, W, 1);
    ctx.fillStyle = t.muted;
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('Always on top • Circle to Search & Gemini Live', padX, H - 17);
  }

  async function openVideoPipWindow() {
    if (!isVideoPipSupported()) return false;
    if (current.pipMode === 'video' && current.pipOpen) return true;

    try {
      if (!videoPipCanvas) {
        videoPipCanvas = document.createElement('canvas');
        videoPipCanvas.width = 760;
        videoPipCanvas.height = 920;
        videoPipCtx = videoPipCanvas.getContext('2d');
      }
      renderVideoPipCanvas();

      if (!videoPipStream) {
        videoPipStream = videoPipCanvas.captureStream(4);
      }
      if (!videoPipEl) {
        videoPipEl = document.createElement('video');
        videoPipEl.muted = true;
        videoPipEl.playsInline = true;
        videoPipEl.autoplay = true;
        videoPipEl.style.position = 'fixed';
        videoPipEl.style.width = '1px';
        videoPipEl.style.height = '1px';
        videoPipEl.style.opacity = '0.001';
        videoPipEl.style.pointerEvents = 'none';
        videoPipEl.style.bottom = '0';
        videoPipEl.style.right = '0';
        videoPipEl.srcObject = videoPipStream;
        document.body.appendChild(videoPipEl);

        videoPipEl.addEventListener('leavepictureinpicture', () => {
          closeVideoPipWindow();
          emit();
        });
        videoPipEl.addEventListener('webkitpresentationmodechanged', () => {
          if (videoPipEl && videoPipEl.webkitPresentationMode !== 'picture-in-picture') {
            closeVideoPipWindow();
            emit();
          }
        });
      }

      await videoPipEl.play();
      if (typeof videoPipEl.requestPictureInPicture === 'function') {
        await videoPipEl.requestPictureInPicture();
      } else if (typeof videoPipEl.webkitSetPresentationMode === 'function') {
        videoPipEl.webkitSetPresentationMode('picture-in-picture');
      } else {
        return false;
      }

      current.pipOpen = true;
      current.pipMode = 'video';
      emit();
      return true;
    } catch (err) {
      closeVideoPipWindow();
      onToast?.(err?.message || 'Could not open floating Picture-in-Picture window.');
      return false;
    }
  }

  function toCleanPlainText(rawText) {
    return String(rawText || '')
      .replace(/^\s*✅\s*/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function enhanceAnswerFragment(doc, rawAnswer) {
    const frag = renderFormattedAiText(rawAnswer);
    const imported = doc.importNode(frag, true);
    const wrapper = doc.createElement('div');
    wrapper.className = 'gem-answer-content';
    wrapper.appendChild(imported);

    // Highlight ONLY actual answer lines starting with ✅ (never question lines).
    // Render the ✅ badge as user-select: none so manually copying the answer gives clean text.
    const blocks = Array.from(wrapper.querySelectorAll('p, li'));
    for (const node of blocks) {
      const fullText = (node.textContent || '').trim();
      if (!fullText.startsWith('✅')) continue;

      // Guard: if a line still accidentally puts a question before the answer ("✅ Question? Answer"),
      // strip the ✅ from the question part and highlight only the answer text cleanly.
      const stripLeadingCheck = (el) => {
        const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
        const firstText = walker.nextNode();
        if (firstText && /^\s*✅\s*/.test(firstText.nodeValue || '')) {
          firstText.nodeValue = (firstText.nodeValue || '').replace(/^\s*✅\s*/, '');
        }
      };

      stripLeadingCheck(node);

      const cleanedText = (node.textContent || '').trim();
      // If the block is strictly a question with no answer after "?", keep it unhighlighted
      if (cleanedText.endsWith('?') && cleanedText.length < 180) {
        node.classList.add('gem-question-line');
        continue;
      }

      node.classList.add('gem-answer-highlight');
      const badge = doc.createElement('span');
      badge.className = 'gem-check-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = '✅ ';
      node.insertBefore(badge, node.firstChild);
    }
    return wrapper;
  }

  function syncPipWindow() {
    if (current.pipMode === 'video') {
      renderVideoPipCanvas();
      return;
    }
    if (!pipWindow || pipWindow.closed) {
      if (current.pipOpen && current.pipMode === 'document') {
        pipWindow = null;
        pipVideoEl = null;
        pipLiveVideoEl = null;
        current.pipOpen = false;
        current.pipMode = 'none';
      }
      return;
    }

    attachStreamToPipVideo();

    const doc = pipWindow.document;
    const shell = doc.getElementById('gem-shell');
    const setupView = doc.getElementById('gem-setup-view');
    const liveView = doc.getElementById('gem-live-view');
    const stageWrap = doc.getElementById('gem-stage-wrap');
    const quickRow = doc.getElementById('gem-quick-row');
    const cropChipBar = doc.getElementById('gem-crop-chip-bar');
    const cropThumb = doc.getElementById('gem-crop-thumb');
    const cropLabel = doc.getElementById('gem-crop-label');
    const endBtn = doc.getElementById('gem-end-btn');
    const statusText = doc.getElementById('gem-status-text');
    const stopSolveBanner = doc.getElementById('gem-solving-banner');
    const bodyEl = doc.getElementById('gem-body');
    const resultActions = doc.getElementById('gem-result-actions');
    const saveBtn = doc.getElementById('gem-save-btn');
    const askBar = doc.getElementById('gem-ask-bar');
    const askInput = doc.getElementById('gem-ask-input');
    const primaryActionBtn = doc.getElementById('gem-primary-action-btn');
    const miniCircleBtn = doc.getElementById('gem-mini-circle-btn');
    const miniLabelEl = doc.getElementById('gem-mini-label');
    const miniExpandBtn = doc.getElementById('gem-mini-expand-btn');
    const miniDot = doc.getElementById('gem-mini-dot');

    const showFullStage = current.active && pipCircleMode;
    const isOverlayMini = Boolean(current.overlayOpen && pipMinimized);
    if (shell) {
      shell.classList.toggle('is-solving', Boolean(current.analyzing));
      shell.classList.toggle('is-minimized', Boolean(pipMinimized));
      shell.classList.toggle('is-overlay-open', isOverlayMini);
      shell.classList.toggle('is-circling', Boolean(showFullStage && !pipMinimized));
    }
    resizePipForCurrentMode();
    if (miniLabelEl) {
      miniLabelEl.textContent = isOverlayMini
        ? 'Circling…'
        : current.analyzing
          ? 'Solving…'
          : 'Circle Search';
    }
    if (miniCircleBtn) {
      miniCircleBtn.textContent = isOverlayMini
        ? '✦ Circling…'
        : current.active
          ? '◯ Circle'
          : 'Choose Screen';
      miniCircleBtn.title = isOverlayMini
        ? 'Bring Circle to Search overlay to front (Esc exits Circle)'
        : current.active
          ? 'Circle anything on your screen'
          : 'Choose a screen, window, or tab to share';
    }
    if (miniDot) {
      miniDot.style.display =
        current.analyzing || current.answer || current.error || current.pendingAsk
          ? 'inline-block'
          : 'none';
      miniDot.classList.toggle('is-solving', Boolean(current.analyzing));
    }
    if (miniExpandBtn) {
      miniExpandBtn.title = current.answer
        ? 'Expand answer pop-up'
        : 'Expand Circle to Search pop-up';
    }

    if (endBtn) endBtn.style.display = current.active ? 'inline-flex' : 'none';
    if (quickRow) quickRow.style.display = current.active && !showFullStage ? 'flex' : 'none';
    if (setupView) setupView.style.display = current.active ? 'none' : 'flex';
    if (liveView) liveView.style.display = current.active ? 'flex' : 'none';
    if (askBar) askBar.style.display = current.active ? 'flex' : 'none';

    syncPipModelStrip(doc);

    const hasCircledCrop = Boolean(current.cropRect);
    const isPendingCircle = Boolean(current.pendingAsk && current.cropRect);

    if (stageWrap) {
      stageWrap.style.display = showFullStage ? 'flex' : 'none';
    }
    if (cropChipBar) {
      cropChipBar.style.display = current.active && !showFullStage && hasCircledCrop ? 'flex' : 'none';
    }
    if (cropThumb) {
      if (current.previewDataUrl && hasCircledCrop) {
        cropThumb.src = current.previewDataUrl;
        cropThumb.style.display = 'block';
      } else {
        cropThumb.style.display = 'none';
      }
    }
    if (cropLabel) {
      cropLabel.textContent = 'Circled area ready';
    }
    const stageHintEl = doc.getElementById('gem-stage-hint');
    const clearCropBtn = doc.getElementById('gem-clear-crop-btn');

    if (stageHintEl) {
      stageHintEl.textContent = isPendingCircle
        ? '✦ Area circled — type a question below (optional), press Enter or Ask'
        : '✦ Circle anything to get the answer';
    }
    if (clearCropBtn) {
      clearCropBtn.style.display = hasCircledCrop ? 'inline-flex' : 'none';
    }
    if (askInput) {
      askInput.placeholder = hasCircledCrop
        ? 'Ask about circled area (or press Ask)…'
        : 'Ask anything about this screen…';
    }
    if (statusText) {
      statusText.textContent = current.status || 'Tap ◯ Circle to search screen';
    }
    if (stopSolveBanner) {
      stopSolveBanner.style.display = current.analyzing ? 'flex' : 'none';
    }

    if (primaryActionBtn) {
      if (current.analyzing) {
        primaryActionBtn.textContent = 'Stop';
        primaryActionBtn.className = 'gem-pill-send is-stop';
        primaryActionBtn.title = 'Stop solving';
      } else {
        const hasText = Boolean(askInput && askInput.value.trim());
        const showAsk = hasText || hasCircledCrop;
        primaryActionBtn.textContent = showAsk ? 'Ask' : 'Solve';
        primaryActionBtn.className = showAsk ? 'gem-pill-send is-ready' : 'gem-pill-send';
        primaryActionBtn.title = hasCircledCrop
          ? 'Ask Gemini about your circled area'
          : hasText
            ? 'Ask Gemini about this screen'
            : 'Solve full screen now';
      }
    }

    if (resultActions) {
      resultActions.style.display = current.active && !current.analyzing && current.answer ? 'flex' : 'none';
    }
    if (saveBtn) {
      saveBtn.style.display = onSaveAnswerToChat ? 'inline-flex' : 'none';
    }

    if (bodyEl) {
      bodyEl.style.display = showFullStage && !current.answer && !current.error && !current.analyzing ? 'none' : 'block';
      const sig = `${current.active}|${current.analyzing}|${current.error}|${current.answer}`;
      if (sig !== lastPipBodySignature) {
        lastPipBodySignature = sig;
        bodyEl.replaceChildren();
        if (current.error) {
          const errBox = doc.createElement('div');
          errBox.className = 'gem-error-card';
          errBox.textContent = current.error;
          bodyEl.appendChild(errBox);
        } else if (current.analyzing) {
          const skel = doc.createElement('div');
          skel.className = 'gem-shimmer-stack';
          for (const cls of ['w-90', 'w-72', 'w-84', 'w-56']) {
            const bar = doc.createElement('div');
            bar.className = `gem-shimmer-line ${cls}`;
            skel.appendChild(bar);
          }
          bodyEl.appendChild(skel);
        } else if (current.answer) {
          bodyEl.appendChild(enhanceAnswerFragment(doc, current.answer));
        } else {
          const emptyHint = doc.createElement('div');
          emptyHint.className = 'gem-empty-hint';
          emptyHint.textContent =
            'Tap ◯ Circle to circle any question on screen (math, English, multiple choice, code, diagrams, or anything else), or tap Solve Screen.';
          bodyEl.appendChild(emptyHint);
        }
      }
    }
  }

  async function openDocumentPipWindow({ startMinimized = true, silent = false } = {}) {
    if (!isDocumentPipSupported()) return false;
    destroyRestorePill();
    if (pipWindow && !pipWindow.closed) {
      setPipMinimized(startMinimized);
      pipWindow.focus();
      return true;
    }
    pipMinimized = Boolean(startMinimized);
    current.pipMinimized = pipMinimized;
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({
        width: pipMinimized ? PIP_MIN_WIDTH : PIP_WIDTH,
        height: pipMinimized ? PIP_MIN_HEIGHT : PIP_HEIGHT,
        preferInitialWindowPlacement: true
      });
    } catch (err) {
      if (!silent) {
        onToast?.(err?.message || 'Could not open floating Gemini Live window.');
      } else {
        emit();
      }
      return false;
    }

    pipCircleMode = false;
    lastPipBodySignature = '';
    lastPipTargetSize = {
      w: pipMinimized ? PIP_MIN_WIDTH : PIP_WIDTH,
      h: pipMinimized ? PIP_MIN_HEIGHT : PIP_HEIGHT
    };

    activeTheme = resolveScreenAssistTheme(getThemePalette?.());
    const doc = pipWindow.document;
    doc.title = 'Gemini Live — Circle to Search';
    applyThemeToPipDoc(doc, activeTheme);
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      html, body { height: 100%; margin: 0; padding: 0; }
      body {
        font-family: "Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: var(--gem-bg, #030305);
        color: var(--gem-ink, #FFFFFF);
        overflow: hidden;
        user-select: none;
      }
      .gem-shell {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100vh;
        width: 100%;
        background-color: var(--gem-bg, #030305);
        background-image:
          radial-gradient(96% 48% at 38% 12%, var(--gem-glow, rgba(220,224,238,0.09)), transparent 72%),
          linear-gradient(to right, var(--gem-grid, rgba(255,255,255,0.04)) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gem-grid, rgba(255,255,255,0.04)) 1px, transparent 1px);
        background-size: 100% 100%, 48px 48px, 48px 48px;
        overflow: hidden;
      }
      .gem-shell::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, var(--gem-aura-0, #FFFFFF), var(--gem-aura-1, #D4D4DF), var(--gem-aura-2, #FFFFFF), var(--gem-aura-0, #FFFFFF));
        background-size: 220% 100%;
        opacity: 0;
        transition: opacity 0.2s ease;
        z-index: 4;
      }
      .gem-shell.is-solving::before {
        height: 3.5px;
        opacity: 0.92;
        animation: gemAuraSlide 1.6s linear infinite;
      }
      @keyframes gemAuraSlide {
        0% { background-position: 0% 50%; }
        100% { background-position: 220% 50%; }
      }
      @keyframes gemPulse {
        0%, 100% { transform: scale(1); opacity: 0.95; }
        50% { transform: scale(1.14); opacity: 1; }
      }
      @keyframes gemShimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
      .gem-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 14px 16px 10px;
        flex-shrink: 0;
      }
      .gem-brand {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
      }
      .gem-sparkle-wrap {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background: var(--gem-accent-soft);
        border: 1px solid var(--gem-accent-border);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .gem-shell.is-solving .gem-sparkle-wrap svg {
        animation: gemPulse 1.1s ease-in-out infinite;
      }
      .gem-title-col {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
      }
      .gem-title-row {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .gem-title {
        font-size: 16px;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: var(--gem-ink);
      }
      .gem-tag {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.02em;
        color: var(--gem-ink);
        background: var(--gem-accent-soft);
        border: 1px solid var(--gem-accent-border);
        border-radius: 999px;
        padding: 2px 9px;
      }
      .gem-status {
        font-size: 12px;
        color: var(--gem-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .gem-header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .gem-ghost-btn {
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-glass-bg);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        color: var(--gem-ink);
        border-radius: 999px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
      }
      .gem-ghost-btn:hover { background: var(--gem-glass-bg-hover); border-color: var(--gem-rim-strong); }
      .gem-ghost-btn.danger {
        color: var(--gem-danger-fg);
        border-color: var(--gem-danger-border);
        background: var(--gem-danger-bg);
      }
      .gem-ghost-btn.danger:hover { background: var(--gem-danger-bg-hover); }

      /* Draggable Liquid Glass Model Slider + Smart Recommendation inside Circle to Search */
      .gem-model-strip {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 0 14px 8px;
        flex-shrink: 0;
      }
      .gem-model-slider {
        position: relative;
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        align-items: center;
        gap: 2px;
        padding: 3px;
        min-height: 36px;
        border-radius: 999px;
        background: var(--gem-glass-bg);
        backdrop-filter: blur(14px) saturate(165%);
        -webkit-backdrop-filter: blur(14px) saturate(165%);
        border: 1px solid var(--gem-glass-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        user-select: none;
        -webkit-user-select: none;
        touch-action: pan-y;
        cursor: grab;
        overflow: hidden;
      }
      .gem-model-slider.is-dragging {
        cursor: grabbing;
      }
      .gem-model-seg {
        position: relative;
        z-index: 1;
        border: none;
        background: transparent;
        color: var(--gem-muted);
        border-radius: 999px;
        padding: 6px 4px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        transition: color 0.14s ease;
      }
      .gem-model-seg:hover {
        color: var(--gem-ink);
      }
      .gem-model-seg.is-recommended {
        color: var(--gem-readable-accent);
      }
      .gem-model-seg.is-locked {
        opacity: 0.56;
      }
      .gem-model-slider.has-lens > .gem-model-seg {
        -webkit-mask-image: linear-gradient(
          to right,
          #000 0px,
          #000 calc(var(--lg-lens-l0, -100px) - var(--btn-l, 0px)),
          transparent calc(var(--lg-lens-l1, -100px) - var(--btn-l, 0px)),
          transparent calc(var(--lg-lens-r1, -100px) - var(--btn-l, 0px)),
          #000 calc(var(--lg-lens-r0, -100px) - var(--btn-l, 0px)),
          #000 100%
        );
        mask-image: linear-gradient(
          to right,
          #000 0px,
          #000 calc(var(--lg-lens-l0, -100px) - var(--btn-l, 0px)),
          transparent calc(var(--lg-lens-l1, -100px) - var(--btn-l, 0px)),
          transparent calc(var(--lg-lens-r1, -100px) - var(--btn-l, 0px)),
          #000 calc(var(--lg-lens-r0, -100px) - var(--btn-l, 0px)),
          #000 100%
        );
      }
      .gem-model-thumb {
        position: absolute;
        top: 3px;
        left: 0;
        z-index: 2;
        border-radius: 999px;
        pointer-events: none;
        overflow: hidden;
        opacity: 0;
        will-change: transform, width, height;
        background: var(--gem-accent-soft);
        backdrop-filter: blur(12px) saturate(180%);
        -webkit-backdrop-filter: blur(12px) saturate(180%);
        border: 1px solid var(--gem-accent-border);
        box-shadow:
          0 6px 16px -6px rgba(0, 0, 0, 0.44),
          inset 0 1px 1px var(--gem-caustic);
        transition: opacity 0.14s ease, border-color 0.16s ease;
      }
      .gem-model-thumb.is-ready {
        opacity: 1;
      }
      .gem-model-lens {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        border-radius: inherit;
        pointer-events: none;
      }
      .gem-model-lens-track {
        position: relative;
        height: 100%;
        will-change: transform;
        pointer-events: none;
      }
      .gem-model-lens-item {
        position: absolute;
        top: 0;
        bottom: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 4px;
        color: var(--gem-readable-accent);
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
      }
      .gem-model-lens-item.is-locked {
        color: var(--gem-muted);
      }
      .gem-model-tip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 11px;
        border-radius: 14px;
        background: var(--gem-glass-bg);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        border: 1px solid var(--gem-glass-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        font-size: 11.5px;
        line-height: 1.35;
        color: var(--gem-muted);
      }
      .gem-model-tip.is-upgrade {
        background: var(--gem-accent-soft);
        border-color: var(--gem-accent-border);
        color: var(--gem-ink);
      }
      .gem-model-tip-btn {
        border: none;
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .gem-model-tip-btn:hover { filter: brightness(1.06); }

      /* Setup Hero */
      .gem-setup {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 16px;
        padding: 28px 26px 40px;
      }
      .gem-hero-orb {
        width: 74px;
        height: 74px;
        border-radius: 24px;
        background: var(--gem-glass-bg);
        backdrop-filter: blur(14px) saturate(165%);
        -webkit-backdrop-filter: blur(14px) saturate(165%);
        border: 1px solid var(--gem-rim-strong);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 14px 36px var(--gem-shadow-drop);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .gem-setup h2 {
        margin: 0;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--gem-ink);
      }
      .gem-setup p {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.55;
        color: var(--gem-muted);
        max-width: 340px;
      }
      .gem-setup-cta {
        border: 1px solid var(--gem-rim-strong);
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        border-radius: 999px;
        padding: 13px 26px;
        font-size: 14.5px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 10px 28px var(--gem-accent-shadow);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .gem-setup-cta:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* Live Workspace */
      .gem-live {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 0 14px 10px;
      }

      /* Circle-to-Search Interactive Stage */
      .gem-stage-wrap {
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex: 1;
        min-height: 230px;
      }
      .gem-stage {
        position: relative;
        flex: 1;
        min-height: 200px;
        border-radius: 22px;
        overflow: hidden;
        background: var(--gem-bg);
        border: 1.5px solid var(--gem-accent-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 14px 34px var(--gem-shadow-drop);
        cursor: crosshair;
        touch-action: none;
      }
      .gem-stage-video {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
      }
      .gem-stage-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 2;
      }
      .gem-stage-hint {
        position: absolute;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        z-index: 3;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 14px;
        border-radius: 999px;
        background: var(--gem-glass-bg);
        backdrop-filter: blur(14px) saturate(165%);
        -webkit-backdrop-filter: blur(14px) saturate(165%);
        border: 1px solid var(--gem-rim-strong);
        color: var(--gem-ink);
        font-size: 12.5px;
        font-weight: 600;
        white-space: nowrap;
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 6px 20px var(--gem-shadow-drop);
      }
      .gem-stage-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .gem-stage-tip {
        font-size: 12px;
        color: var(--gem-muted);
      }
      .gem-solve-full-btn {
        border: 1px solid var(--gem-accent-border);
        background: var(--gem-accent-soft);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        color: var(--gem-ink);
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .gem-solve-full-btn:hover { background: var(--gem-accent-soft-hover); }

      /* Compact Circled Area Chip (shown once answer sheet is visible) */
      .gem-crop-chip-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 18px;
        background: var(--gem-glass-bg);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        border: 1px solid var(--gem-glass-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        flex-shrink: 0;
      }
      .gem-crop-meta {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .gem-crop-thumb {
        width: 58px;
        height: 38px;
        object-fit: cover;
        border-radius: 10px;
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-bg);
        flex-shrink: 0;
      }
      .gem-crop-label {
        font-size: 12.5px;
        font-weight: 700;
        color: var(--gem-ink);
      }
      .gem-crop-btns {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      /* Solving Banner with unmistakable Stop Solving button */
      .gem-solving-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 18px;
        background: var(--gem-accent-soft);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        border: 1px solid var(--gem-accent-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        flex-shrink: 0;
      }
      .gem-solving-label {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
        color: var(--gem-ink);
      }
      .gem-stop-solve-btn {
        border: 1px solid var(--gem-danger-border);
        background: var(--gem-danger-bg);
        color: var(--gem-danger-fg);
        border-radius: 999px;
        padding: 6px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .gem-stop-solve-btn:hover { background: var(--gem-danger-bg-hover); }

      /* Answer Sheet */
      .gem-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 14px 16px;
        border-radius: 22px;
        background: var(--gem-body-bg);
        backdrop-filter: blur(12px) saturate(160%);
        -webkit-backdrop-filter: blur(12px) saturate(160%);
        border: 1px solid var(--gem-glass-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        font-size: 14.5px;
        line-height: 1.62;
        color: var(--gem-ink);
        user-select: text;
      }
      .gem-body p { margin: 0 0 10px; }
      .gem-body ul, .gem-body ol { margin: 4px 0 10px; padding-left: 20px; }
      .gem-body li { margin-bottom: 5px; }
      .gem-answer-highlight {
        background: var(--gem-answer-bg);
        border: 1px solid var(--gem-answer-border);
        border-radius: 14px;
        padding: 9px 12px;
        font-weight: 600;
        color: var(--gem-answer-ink);
        list-style-position: inside;
      }
      .gem-check-badge {
        user-select: none;
        -webkit-user-select: none;
      }
      .gem-question-line {
        color: var(--gem-muted);
        font-weight: 600;
        margin-bottom: 4px;
      }
      .ai-md-heading { font-weight: 700; margin: 12px 0 6px; color: var(--gem-heading); font-size: 14.5px; }
      .ai-md-code { background: var(--gem-code-bg); padding: 2px 6px; border-radius: 6px; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 13px; }
      .gem-error-card {
        padding: 12px 14px;
        border-radius: 14px;
        background: var(--gem-danger-bg);
        border: 1px solid var(--gem-danger-border);
        color: var(--gem-danger-fg);
        font-size: 13.5px;
      }
      .gem-shimmer-stack {
        display: flex;
        flex-direction: column;
        gap: 11px;
        padding: 4px 0;
      }
      .gem-shimmer-line {
        height: 14px;
        border-radius: 999px;
        background: linear-gradient(90deg, var(--gem-shimmer-edge), var(--gem-shimmer-mid), var(--gem-shimmer-edge));
        background-size: 200% 100%;
        animation: gemShimmer 1.4s ease-in-out infinite;
      }
      .w-90 { width: 92%; }
      .w-84 { width: 84%; }
      .w-72 { width: 72%; }
      .w-56 { width: 56%; }

      .gem-result-actions {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }

      /* Floating Liquid Glass Bottom Ask Pill Bar */
      .gem-ask-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 14px 14px;
        padding: 7px 8px 7px 9px;
        border-radius: 999px;
        background: var(--gem-input-bg);
        backdrop-filter: blur(14px) saturate(165%);
        -webkit-backdrop-filter: blur(14px) saturate(165%);
        border: 1px solid var(--gem-rim-strong);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 8px 26px var(--gem-shadow-drop);
        flex-shrink: 0;
      }
      .gem-ask-bar:focus-within {
        border-color: var(--gem-accent);
        box-shadow: 0 0 0 3px var(--gem-accent-soft), 0 8px 26px var(--gem-shadow-drop);
      }
      .gem-circle-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border: 1px solid var(--gem-accent-border);
        background: var(--gem-accent-soft);
        color: var(--gem-ink);
        border-radius: 999px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gem-circle-pill.is-active, .gem-circle-pill:hover {
        background: var(--gem-accent-soft-hover);
        border-color: var(--gem-accent);
      }
      .gem-ask-input {
        flex: 1;
        min-width: 0;
        border: none;
        background: transparent;
        color: var(--gem-ink);
        font-size: 13.5px;
        outline: none;
        padding: 4px 4px;
      }
      .gem-ask-input::placeholder { color: var(--gem-muted); }
      .gem-pill-send {
        border: none;
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        border-radius: 999px;
        padding: 8px 16px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gem-pill-send.is-ready {
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        box-shadow: 0 0 0 3px var(--gem-accent-soft), 0 6px 18px var(--gem-accent-shadow);
      }
      .gem-pill-send.is-stop {
        background: var(--gem-danger-strong);
        color: #ffffff;
      }
      .gem-pill-send:hover { filter: brightness(1.06); }
      .gem-empty-hint {
        color: var(--gem-muted);
        font-size: 13px;
        line-height: 1.55;
        padding: 6px 2px;
      }

      /* Google-App-on-Windows Minimized Floating Pop-Up Pill Bar */
      .gem-mini-bar {
        display: none;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 100%;
        padding: 10px 12px;
      }
      .gem-shell.is-minimized .gem-mini-bar {
        display: flex;
      }
      .gem-shell.is-minimized .gem-header,
      .gem-shell.is-minimized .gem-quick-row,
      .gem-shell.is-minimized .gem-model-strip,
      .gem-shell.is-minimized .gem-setup,
      .gem-shell.is-minimized .gem-live,
      .gem-shell.is-minimized .gem-ask-bar {
        display: none !important;
      }
      .gem-shell.is-overlay-open .gem-mini-pill {
        justify-content: space-between;
      }
      .gem-shell.is-overlay-open #gem-mini-expand-btn {
        display: none !important;
      }
      .gem-quick-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 16px 10px;
        flex-shrink: 0;
      }
      .gem-quick-circle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: none;
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        border-radius: 999px;
        padding: 8px 16px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 4px 14px var(--gem-accent-shadow);
        transition: filter 0.14s ease, transform 0.12s ease;
      }
      .gem-quick-circle-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
      .gem-quick-solve-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-glass-bg);
        color: var(--gem-ink);
        border-radius: 999px;
        padding: 8px 15px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .gem-quick-solve-btn:hover { background: var(--gem-glass-bg-hover); border-color: var(--gem-rim-strong); }
      .gem-mini-label {
        flex: 1 1 auto;
        min-width: 0;
        font-size: 13.5px;
        font-weight: 700;
        color: var(--gem-ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        padding-left: 2px;
      }
      .gem-crop-copy {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .gem-crop-sub {
        font-size: 11px;
        color: var(--gem-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      /* Give the interactive Circle-to-Search stage full breathing room right inside the floating pop-up */
      .gem-shell.is-circling .gem-quick-row,
      .gem-shell.is-circling .gem-model-strip,
      .gem-shell.is-circling .gem-body,
      .gem-shell.is-circling .gem-result-actions {
        display: none !important;
      }
      .gem-shell.is-circling .gem-header {
        padding: 10px 14px 6px;
      }
      .gem-shell.is-circling .gem-stage-wrap {
        min-height: 0;
        flex: 1 1 auto;
      }
      .gem-mini-pill {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 7px 8px 7px 10px;
        border-radius: 999px;
        background: var(--gem-input-bg);
        backdrop-filter: blur(18px) saturate(180%);
        -webkit-backdrop-filter: blur(18px) saturate(180%);
        border: 1px solid var(--gem-rim-strong);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 10px 28px var(--gem-shadow-drop);
      }
      .gem-mini-circle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        border: none;
        background: var(--gem-accent);
        color: var(--gem-on-accent);
        border-radius: 999px;
        padding: 8px 15px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 4px 14px var(--gem-accent-shadow);
        transition: filter 0.14s ease, transform 0.12s ease;
      }
      .gem-mini-circle-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
      .gem-mini-icon-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border-radius: 999px;
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-glass-bg);
        color: var(--gem-ink);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .gem-mini-icon-btn:hover { background: var(--gem-glass-bg-hover); border-color: var(--gem-rim-strong); }
      .gem-mini-icon-btn.danger {
        color: var(--gem-danger-fg);
        border-color: var(--gem-danger-border);
        background: var(--gem-danger-bg);
      }
      .gem-mini-dot {
        position: absolute;
        top: 3px;
        right: 3px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--gem-accent);
        box-shadow: 0 0 8px var(--gem-accent);
        display: none;
      }
      .gem-mini-dot.is-solving {
        animation: gemPulse 1s ease-in-out infinite;
      }
    `;
    doc.head.appendChild(style);

    // Always-visible, un-occluded 16px live video inside the always-on-top PiP window
    // (opacity 0.015 + top z-index prevents Blink compositor culling so 0ms synchronous
    // frame capture works even when DueToday is backgrounded on another tab/app!).
    const liveDecoderVideo = doc.createElement('video');
    liveDecoderVideo.muted = true;
    liveDecoderVideo.playsInline = true;
    liveDecoderVideo.autoplay = true;
    liveDecoderVideo.setAttribute('aria-hidden', 'true');
    liveDecoderVideo.style.position = 'fixed';
    liveDecoderVideo.style.width = '16px';
    liveDecoderVideo.style.height = '16px';
    liveDecoderVideo.style.opacity = '0.015';
    liveDecoderVideo.style.pointerEvents = 'none';
    liveDecoderVideo.style.bottom = '0';
    liveDecoderVideo.style.right = '0';
    liveDecoderVideo.style.zIndex = '2147483640';
    doc.body.appendChild(liveDecoderVideo);
    pipLiveVideoEl = liveDecoderVideo;

    const shell = doc.createElement('div');
    shell.id = 'gem-shell';
    shell.className = pipMinimized ? 'gem-shell is-minimized' : 'gem-shell';

    // Sleek Android-style Minimized Floating Pill: [✦] Circle Search  [◯ Circle] [⌄] [✕]
    const miniBar = doc.createElement('div');
    miniBar.id = 'gem-mini-bar';
    miniBar.className = 'gem-mini-bar';

    const miniPill = doc.createElement('div');
    miniPill.className = 'gem-mini-pill';

    const miniSparkle = doc.createElement('div');
    miniSparkle.className = 'gem-sparkle-wrap';
    miniSparkle.appendChild(createSparkleSvg(doc, 16, 'mini', activeTheme.lassoStops));

    const miniLabel = doc.createElement('span');
    miniLabel.id = 'gem-mini-label';
    miniLabel.className = 'gem-mini-label';
    miniLabel.textContent = 'Circle Search';

    const miniCircleBtn = doc.createElement('button');
    miniCircleBtn.id = 'gem-mini-circle-btn';
    miniCircleBtn.type = 'button';
    miniCircleBtn.className = 'gem-mini-circle-btn';
    miniCircleBtn.textContent = current.active ? '◯ Circle' : 'Choose Screen';
    miniCircleBtn.addEventListener('click', () => {
      if (!current.active) {
        beginScreenCapture({ fromPip: true, keepFocusOnApp: true, openOverlayAfterStart: false });
        return;
      }
      triggerCircleFromPopup({ fromPip: true });
    });

    const miniExpandBtn = doc.createElement('button');
    miniExpandBtn.id = 'gem-mini-expand-btn';
    miniExpandBtn.type = 'button';
    miniExpandBtn.className = 'gem-mini-icon-btn';
    miniExpandBtn.textContent = '⌄';
    miniExpandBtn.title = 'Expand pop-up';
    const miniDot = doc.createElement('span');
    miniDot.id = 'gem-mini-dot';
    miniDot.className = 'gem-mini-dot';
    miniExpandBtn.appendChild(miniDot);
    miniExpandBtn.addEventListener('click', () => {
      setPipMinimized(false);
    });

    const miniCloseBtn = doc.createElement('button');
    miniCloseBtn.id = 'gem-mini-close-btn';
    miniCloseBtn.type = 'button';
    miniCloseBtn.className = 'gem-mini-icon-btn danger';
    miniCloseBtn.textContent = '✕';
    miniCloseBtn.title = 'Close Circle to Search pop-up';
    miniCloseBtn.addEventListener('click', () => {
      if (current.overlayOpen) {
        exitCircleToSearchOnly();
        return;
      }
      stop();
    });

    miniPill.append(miniSparkle, miniLabel, miniCircleBtn, miniExpandBtn, miniCloseBtn);
    miniBar.appendChild(miniPill);

    // Header (matches Android: Gemini · Circle to Search | Mini | ✕)
    const header = doc.createElement('div');
    header.className = 'gem-header';

    const brand = doc.createElement('div');
    brand.className = 'gem-brand';

    const sparkleWrap = doc.createElement('div');
    sparkleWrap.className = 'gem-sparkle-wrap';
    sparkleWrap.appendChild(createSparkleSvg(doc, 18, 'hdr', activeTheme.lassoStops));

    const titleCol = doc.createElement('div');
    titleCol.className = 'gem-title-col';

    const titleRow = doc.createElement('div');
    titleRow.className = 'gem-title-row';
    const titleEl = doc.createElement('span');
    titleEl.className = 'gem-title';
    titleEl.textContent = 'Gemini · Circle to Search';
    titleRow.append(titleEl);

    const statusText = doc.createElement('div');
    statusText.id = 'gem-status-text';
    statusText.className = 'gem-status';
    statusText.textContent = 'Tap ◯ Circle to search screen';

    titleCol.append(titleRow, statusText);
    brand.append(sparkleWrap, titleCol);

    const headerActions = doc.createElement('div');
    headerActions.className = 'gem-header-actions';

    const miniToggleBtn = doc.createElement('button');
    miniToggleBtn.id = 'gem-mini-btn';
    miniToggleBtn.type = 'button';
    miniToggleBtn.className = 'gem-ghost-btn';
    miniToggleBtn.textContent = 'Mini';
    miniToggleBtn.title = 'Collapse to mini pill (Esc)';
    miniToggleBtn.addEventListener('click', () => {
      pipCircleMode = false;
      setPipMinimized(true);
    });

    const endBtn = doc.createElement('button');
    endBtn.id = 'gem-end-btn';
    endBtn.type = 'button';
    endBtn.className = 'gem-ghost-btn danger';
    endBtn.textContent = '✕';
    endBtn.title = 'Close pop-up and stop screen sharing';
    endBtn.addEventListener('click', () => stop());

    headerActions.append(miniToggleBtn, endBtn);
    header.append(brand, headerActions);

    // Quick Action Row (matches Android: [◯ Circle] [Solve Screen])
    const quickRow = doc.createElement('div');
    quickRow.id = 'gem-quick-row';
    quickRow.className = 'gem-quick-row';

    const quickCircleBtn = doc.createElement('button');
    quickCircleBtn.type = 'button';
    quickCircleBtn.className = 'gem-quick-circle-btn';
    quickCircleBtn.textContent = '◯ Circle';
    quickCircleBtn.addEventListener('click', () => {
      triggerCircleFromPopup({ fromPip: true });
    });

    const quickSolveBtn = doc.createElement('button');
    quickSolveBtn.type = 'button';
    quickSolveBtn.className = 'gem-quick-solve-btn';
    quickSolveBtn.textContent = 'Solve Screen';
    quickSolveBtn.addEventListener('click', () => {
      scanNow({ fullScreen: true });
    });

    quickRow.append(quickCircleBtn, quickSolveBtn);

    // Compact Model Selector + Smart Recommendation Strip (always visible in Circle to Search)
    const modelStrip = doc.createElement('div');
    modelStrip.id = 'gem-model-strip';
    modelStrip.className = 'gem-model-strip';

    const modelPillsRow = doc.createElement('div');
    modelPillsRow.id = 'gem-model-pills';
    modelPillsRow.className = 'gem-model-slider';
    modelPillsRow.setAttribute('role', 'tablist');
    modelPillsRow.setAttribute('aria-label', 'Gemini model selection');

    const modelTipRow = doc.createElement('div');
    modelTipRow.id = 'gem-model-tip';
    modelTipRow.className = 'gem-model-tip';

    const modelTipText = doc.createElement('span');
    modelTipText.id = 'gem-model-tip-text';
    modelTipText.textContent = '✦ Auto picks 4 Hydrogen for math & 4 Neon for hard proofs';

    const modelTipBtn = doc.createElement('button');
    modelTipBtn.id = 'gem-model-tip-btn';
    modelTipBtn.type = 'button';
    modelTipBtn.className = 'gem-model-tip-btn';
    modelTipBtn.style.display = 'none';

    modelTipRow.append(modelTipText, modelTipBtn);
    modelStrip.append(modelPillsRow, modelTipRow);

    // Setup View
    const setupView = doc.createElement('div');
    setupView.id = 'gem-setup-view';
    setupView.className = 'gem-setup';

    const heroOrb = doc.createElement('div');
    heroOrb.className = 'gem-hero-orb';
    heroOrb.appendChild(createSparkleSvg(doc, 38, 'hero', activeTheme.lassoStops));

    const setupH2 = doc.createElement('h2');
    setupH2.textContent = 'Circle anything on your screen';

    const setupP = doc.createElement('p');
    setupP.textContent =
      'Pick a tab, window, or screen to share. This floating Gemini window stays on top of everything so you can circle any question or ask anything without switching back.';

    const setupCta = doc.createElement('button');
    setupCta.type = 'button';
    setupCta.className = 'gem-setup-cta';
    setupCta.textContent = 'Choose Screen or Tab';
    setupCta.addEventListener('click', () => {
      beginScreenCapture({ fromPip: true, keepFocusOnApp: true, openOverlayAfterStart: false });
    });

    setupView.append(heroOrb, setupH2, setupP, setupCta);

    // Live Workspace
    const liveView = doc.createElement('div');
    liveView.id = 'gem-live-view';
    liveView.className = 'gem-live';

    // Circle-to-Search Stage
    const stageWrap = doc.createElement('div');
    stageWrap.id = 'gem-stage-wrap';
    stageWrap.className = 'gem-stage-wrap';

    const stage = doc.createElement('div');
    stage.className = 'gem-stage';

    const stageVideo = doc.createElement('video');
    stageVideo.className = 'gem-stage-video';
    stageVideo.muted = true;
    stageVideo.playsInline = true;
    stageVideo.autoplay = true;
    pipVideoEl = stageVideo;

    const lassoCanvas = doc.createElement('canvas');
    lassoCanvas.className = 'gem-stage-canvas';

    const stageHint = doc.createElement('div');
    stageHint.id = 'gem-stage-hint';
    stageHint.className = 'gem-stage-hint';
    stageHint.textContent = '✦ Circle or drag over any question, then press Ask';

    stage.append(stageVideo, lassoCanvas, stageHint);

    const stageBar = doc.createElement('div');
    stageBar.className = 'gem-stage-bar';

    const stageTip = doc.createElement('span');
    stageTip.className = 'gem-stage-tip';
    stageTip.textContent = 'Circle an area, add an optional question, then press Ask';

    const stageBarBtns = doc.createElement('div');
    stageBarBtns.className = 'gem-crop-btns';

    const exitCircleBtn = doc.createElement('button');
    exitCircleBtn.id = 'gem-exit-circle-btn';
    exitCircleBtn.type = 'button';
    exitCircleBtn.className = 'gem-ghost-btn';
    exitCircleBtn.textContent = 'Esc · Exit Circle';
    exitCircleBtn.title = 'Turn off Circle to Search and keep the minimized pop-up open (Esc)';
    exitCircleBtn.addEventListener('click', () => {
      exitCircleToSearchOnly();
    });

    const clearCropBtn = doc.createElement('button');
    clearCropBtn.id = 'gem-clear-crop-btn';
    clearCropBtn.type = 'button';
    clearCropBtn.className = 'gem-ghost-btn';
    clearCropBtn.textContent = 'Clear';
    clearCropBtn.style.display = 'none';
    clearCropBtn.addEventListener('click', () => {
      clearCropRect();
    });

    const solveFullBtn = doc.createElement('button');
    solveFullBtn.type = 'button';
    solveFullBtn.className = 'gem-solve-full-btn';
    solveFullBtn.textContent = 'Solve Full';
    solveFullBtn.addEventListener('click', () => {
      scanNow({ fullScreen: true });
    });

    stageBarBtns.append(clearCropBtn, exitCircleBtn, solveFullBtn);
    stageBar.append(stageTip, stageBarBtns);
    stageWrap.append(stage, stageBar);

    // Wire Circle-to-Search freehand lasso drawing right on the live video stage
    let drawing = false;
    let trailPoints = [];

    const resizeLassoCanvas = () => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(2, pipWindow?.devicePixelRatio || 1);
      lassoCanvas.width = Math.round(rect.width * dpr);
      lassoCanvas.height = Math.round(rect.height * dpr);
      const ctx = lassoCanvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const drawLassoOverlay = (points, finalBox = null) => {
      const rect = stage.getBoundingClientRect();
      const ctx = lassoCanvas.getContext('2d');
      if (!ctx || !rect.width || !rect.height) return;
      const t = activeTheme;
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (finalBox) {
        ctx.fillStyle = t.scrim;
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.clearRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h);

        const grad = ctx.createLinearGradient(
          finalBox.x,
          finalBox.y,
          finalBox.x + finalBox.w,
          finalBox.y + finalBox.h
        );
        grad.addColorStop(0, t.lassoStops[0]);
        grad.addColorStop(0.5, t.lassoStops[1]);
        grad.addColorStop(1, t.lassoStops[2]);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = themeHexRgba(t.accentHex, 0.72);
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.roundRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h, 12);
        ctx.stroke();
        ctx.shadowBlur = 0;
        return;
      }

      if (points.length < 2) return;
      const grad = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      grad.addColorStop(0, t.lassoStops[0]);
      grad.addColorStop(0.5, t.lassoStops[1]);
      grad.addColorStop(1, t.lassoStops[2]);

      // Outer Liquid Optics prism glow
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7;
      ctx.shadowColor = themeHexRgba(t.accentHex, 0.78);
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();

      // Bright luminous inner core
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    };

    stage.addEventListener('pointerdown', (e) => {
      if (!current.active) return;
      resizeLassoCanvas();
      const rect = stage.getBoundingClientRect();
      drawing = true;
      trailPoints = [{ x: e.clientX - rect.left, y: e.clientY - rect.top }];
      stageHint.style.opacity = '0';
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors
      }
    });

    stage.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const rect = stage.getBoundingClientRect();
      const px = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const py = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      trailPoints.push({ x: px, y: py });
      drawLassoOverlay(trailPoints);
    });

    const finishLasso = () => {
      if (!drawing) return;
      drawing = false;
      stageHint.style.opacity = '1';
      const rect = stage.getBoundingClientRect();
      if (trailPoints.length < 3 || !rect.width || !rect.height) {
        drawLassoOverlay([]);
        return;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of trailPoints) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }

      const vw = stageVideo.videoWidth || videoEl?.videoWidth || rect.width;
      const vh = stageVideo.videoHeight || videoEl?.videoHeight || rect.height;
      const fitted = computeContainedRect(rect.width, rect.height, vw, vh);

      // Map drawn bounding box onto the actual contained video area with a slight breathing margin
      const padX = fitted.w * 0.02;
      const padY = fitted.h * 0.02;
      const bx1 = Math.max(fitted.x, minX - padX);
      const by1 = Math.max(fitted.y, minY - padY);
      const bx2 = Math.min(fitted.x + fitted.w, maxX + padX);
      const by2 = Math.min(fitted.y + fitted.h, maxY + padY);

      const norm = normalizeCropRect({
        x: (bx1 - fitted.x) / fitted.w,
        y: (by1 - fitted.y) / fitted.h,
        w: (bx2 - bx1) / fitted.w,
        h: (by2 - by1) / fitted.h
      });

      if (!norm) {
        drawLassoOverlay([]);
        return;
      }

      // Keep the glowing Gemini lock-in frame highlighted and wait until the user
      // types a question, presses Enter, or clicks Ask before calling Gemini.
      drawLassoOverlay([], { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 });
      selectCropRegion(norm, { preferredVideo: stageVideo });
      requestAnimationFrame(() => {
        try {
          askInput.focus();
        } catch {
          // Ignore focus errors
        }
      });
    };

    pipClearLassoFn = () => drawLassoOverlay([]);
    pipResizeLassoFn = resizeLassoCanvas;

    stage.addEventListener('pointerup', finishLasso);
    stage.addEventListener('pointercancel', () => {
      drawing = false;
      stageHint.style.opacity = '1';
      drawLassoOverlay([]);
    });

    // Circled Area Preview Card (matches Android: Thumbnail | Circled area ready | Clear)
    const cropChipBar = doc.createElement('div');
    cropChipBar.id = 'gem-crop-chip-bar';
    cropChipBar.className = 'gem-crop-chip-bar';

    const cropMeta = doc.createElement('div');
    cropMeta.className = 'gem-crop-meta';
    const cropThumb = doc.createElement('img');
    cropThumb.id = 'gem-crop-thumb';
    cropThumb.className = 'gem-crop-thumb';
    cropThumb.alt = 'Captured screen area';
    const cropCopy = doc.createElement('div');
    cropCopy.className = 'gem-crop-copy';
    const cropLabel = doc.createElement('span');
    cropLabel.id = 'gem-crop-label';
    cropLabel.className = 'gem-crop-label';
    cropLabel.textContent = 'Circled area ready';
    const cropSub = doc.createElement('span');
    cropSub.className = 'gem-crop-sub';
    cropSub.textContent = 'Type a question (optional) & press Enter or Ask';
    cropCopy.append(cropLabel, cropSub);
    cropMeta.append(cropThumb, cropCopy);

    const cropBtns = doc.createElement('div');
    cropBtns.className = 'gem-crop-btns';

    const clearCropCardBtn = doc.createElement('button');
    clearCropCardBtn.type = 'button';
    clearCropCardBtn.className = 'gem-ghost-btn';
    clearCropCardBtn.textContent = 'Clear';
    clearCropCardBtn.addEventListener('click', () => {
      lastCircledFrame = null;
      clearCropRect();
    });

    cropBtns.append(clearCropCardBtn);
    cropChipBar.append(cropMeta, cropBtns);

    // Solving Banner with Stop Solving button
    const solvingBanner = doc.createElement('div');
    solvingBanner.id = 'gem-solving-banner';
    solvingBanner.className = 'gem-solving-banner';

    const solvingLabel = doc.createElement('div');
    solvingLabel.className = 'gem-solving-label';
    solvingLabel.appendChild(createSparkleSvg(doc, 16, 'solve', activeTheme.lassoStops));
    const solvingSpan = doc.createElement('span');
    solvingSpan.textContent = 'Gemini is solving…';
    solvingLabel.appendChild(solvingSpan);

    const stopSolveBtn = doc.createElement('button');
    stopSolveBtn.type = 'button';
    stopSolveBtn.className = 'gem-stop-solve-btn';
    stopSolveBtn.textContent = '■ Stop Solving';
    stopSolveBtn.addEventListener('click', () => cancelSolving());

    solvingBanner.append(solvingLabel, stopSolveBtn);

    // Answer Sheet Body — intercept copy so pasting into Docs/Canvas is pure unstyled plain text
    const body = doc.createElement('div');
    body.id = 'gem-body';
    body.className = 'gem-body';
    body.addEventListener('copy', (e) => {
      const sel = pipWindow?.getSelection?.();
      const rawSelected = sel ? sel.toString() : '';
      if (!rawSelected || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', toCleanPlainText(rawSelected));
    });

    // Result Actions Bar
    const resultActions = doc.createElement('div');
    resultActions.id = 'gem-result-actions';
    resultActions.className = 'gem-result-actions';

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'gem-ghost-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      if (!current.answer) return;
      try {
        const plain = toCleanPlainText(current.answer);
        await (pipWindow.navigator?.clipboard || navigator.clipboard).writeText(plain);
        copyBtn.textContent = 'Copied ✓';
        setTimeout(() => {
          if (copyBtn.isConnected) copyBtn.textContent = 'Copy';
        }, 1500);
      } catch {
        // Ignore clipboard errors
      }
    });

    const saveBtn = doc.createElement('button');
    saveBtn.id = 'gem-save-btn';
    saveBtn.type = 'button';
    saveBtn.className = 'gem-ghost-btn';
    saveBtn.textContent = 'Save to Chat';
    saveBtn.addEventListener('click', () => {
      onSaveAnswerToChat?.();
      saveBtn.textContent = 'Saved ✓';
      setTimeout(() => {
        if (saveBtn.isConnected) saveBtn.textContent = 'Save to Chat';
      }, 1500);
    });

    resultActions.append(copyBtn, saveBtn);
    liveView.append(stageWrap, cropChipBar, solvingBanner, body, resultActions);

    // Bottom Ask Bar (matches Android: [Ask about circled area (or press Ask)…] [Ask])
    const askBar = doc.createElement('form');
    askBar.id = 'gem-ask-bar';
    askBar.className = 'gem-ask-bar';

    const askInput = doc.createElement('input');
    askInput.id = 'gem-ask-input';
    askInput.type = 'text';
    askInput.className = 'gem-ask-input';
    askInput.placeholder = 'Ask anything about this screen…';
    askInput.setAttribute('aria-label', 'Ask about circled area');
    askInput.addEventListener('input', () => {
      if (!current.analyzing) {
        const showAsk = Boolean(askInput.value.trim()) || Boolean(current.cropRect);
        primaryActionBtn.textContent = showAsk ? 'Ask' : 'Solve';
      }
      syncPipModelStrip(doc);
    });

    const primaryActionBtn = doc.createElement('button');
    primaryActionBtn.id = 'gem-primary-action-btn';
    primaryActionBtn.type = 'submit';
    primaryActionBtn.className = 'gem-pill-send';
    primaryActionBtn.textContent = 'Ask';

    askBar.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!current.active) return;
      if (current.analyzing) {
        cancelSolving();
        return;
      }
      const q = askInput.value.trim();
      askInput.value = '';
      scanNow({
        customQuestion: q,
        fullScreen: !current.cropRect,
        keepCroppedContext: Boolean(current.cropRect)
      });
    });

    askBar.append(askInput, primaryActionBtn);

    shell.append(miniBar, header, quickRow, modelStrip, setupView, liveView, askBar);
    doc.body.appendChild(shell);

    // Escape inside the floating pop-up NEVER closes or removes the pop-up:
    // it only exits Circle to Search (or collapses back to the minimized pill bar).
    // Enter submits a circled region immediately if focus isn't already in the input.
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (current.overlayOpen) {
          exitCircleToSearchOnly();
          return;
        }
        if (pipCircleMode) {
          exitCircleToSearchOnly();
          return;
        }
        if (!pipMinimized) {
          setPipMinimized(true);
        }
      } else if (
        e.key === 'Enter' &&
        !pipMinimized &&
        current.pendingAsk &&
        current.cropRect &&
        doc.activeElement !== askInput
      ) {
        e.preventDefault();
        askBar.requestSubmit();
      }
    });

    pipWindow.addEventListener('resize', resizeLassoCanvas);
    pipWindow.addEventListener('blur', () => {
      // Detect when user switches from the floating PiP bar to another desktop app or browser window
      setTimeout(() => {
        if (document.hidden || !document.hasFocus()) {
          mainTabRecentlyActive = false;
        }
      }, 80);
    });
    pipWindow.addEventListener('pagehide', () => {
      pipWindow = null;
      pipVideoEl = null;
      pipLiveVideoEl = null;
      pipCircleMode = false;
      pipMinimized = true;
      current.pipMinimized = true;
      pipClearLassoFn = null;
      pipResizeLassoFn = null;
      lastPipBodySignature = '';
      lastPipTargetSize = { w: 0, h: 0 };
      if (current.pipOpen && current.pipMode === 'document') {
        current.pipOpen = false;
        current.pipMode = 'none';
        emit();
      }
    });

    current.pipOpen = true;
    current.pipMode = 'document';
    attachStreamToPipVideo();
    emit();
    setTimeout(resizeLassoCanvas, 60);
    return true;
  }

  let miniPopupEscHandler = null;
  let miniPopupResizeHandler = null;

  function clampMiniPopupPosition(el) {
    if (!el || !miniPopupPos) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    const maxLeft = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxTop = Math.max(pad, window.innerHeight - rect.height - pad);
    miniPopupPos.left = Math.max(pad, Math.min(maxLeft, miniPopupPos.left));
    miniPopupPos.top = Math.max(pad, Math.min(maxTop, miniPopupPos.top));
    el.style.left = `${miniPopupPos.left}px`;
    el.style.top = `${miniPopupPos.top}px`;
    el.style.transform = 'none';
  }

  function destroyMiniPopup() {
    if (miniPopupEscHandler) {
      document.removeEventListener('keydown', miniPopupEscHandler, true);
      miniPopupEscHandler = null;
    }
    if (miniPopupResizeHandler) {
      window.removeEventListener('resize', miniPopupResizeHandler);
      miniPopupResizeHandler = null;
    }
    if (miniPopupRoot) {
      miniPopupRoot.remove();
      miniPopupRoot = null;
    }
    lastMiniBodySignature = '';
  }

  function ensureMiniPopupElement() {
    if (miniPopupRoot && miniPopupRoot.isConnected) return miniPopupRoot;

    activeTheme = resolveScreenAssistTheme(getThemePalette?.());
    const root = document.createElement('aside');
    root.id = 'cts-mini-popup';
    root.className = 'cts-mini-popup';
    root.setAttribute('aria-label', 'Circle to Search floating pop-up');
    applyThemeToOverlayRoot(root, activeTheme);

    // Drag helper for both minimized pill and expanded card header
    const attachDrag = (handleEl) => {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origLeft = 0;
      let origTop = 0;
      handleEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, form, a')) return;
        const rect = root.getBoundingClientRect();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        origLeft = rect.left;
        origTop = rect.top;
        miniPopupPos = { left: origLeft, top: origTop };
        root.style.left = `${origLeft}px`;
        root.style.top = `${origTop}px`;
        root.style.transform = 'none';
        try {
          handleEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      });
      handleEl.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        miniPopupPos = {
          left: origLeft + (e.clientX - startX),
          top: origTop + (e.clientY - startY)
        };
        clampMiniPopupPosition(root);
      });
      const endDrag = () => {
        dragging = false;
      };
      handleEl.addEventListener('pointerup', endDrag);
      handleEl.addEventListener('pointercancel', endDrag);
    };

    // 1. Minimized Google-App-on-Windows floating pill bar
    const pillBar = document.createElement('div');
    pillBar.className = 'cts-mini-pill';
    attachDrag(pillBar);

    const dragGrip = document.createElement('span');
    dragGrip.className = 'cts-mini-grip';
    dragGrip.setAttribute('aria-hidden', 'true');
    dragGrip.textContent = '⋮⋮';

    const miniSparkle = document.createElement('div');
    miniSparkle.className = 'cts-mini-sparkle';
    miniSparkle.appendChild(createSparkleSvg(document, 16, 'inpage-mini', activeTheme.lassoStops));

    const miniCircleBtn = document.createElement('button');
    miniCircleBtn.type = 'button';
    miniCircleBtn.className = 'cts-mini-circle-btn';
    miniCircleBtn.dataset.role = 'mini-circle';
    miniCircleBtn.textContent = '◯ Circle';
    miniCircleBtn.title = 'Activate Circle to Search';
    miniCircleBtn.addEventListener('click', () => {
      triggerCircleFromPopup({ fromPip: false });
    });

    const miniForm = document.createElement('form');
    miniForm.className = 'cts-mini-form';
    const miniInput = document.createElement('input');
    miniInput.type = 'text';
    miniInput.className = 'cts-mini-input';
    miniInput.dataset.role = 'mini-input';
    miniInput.placeholder = 'Ask anything…';
    miniInput.setAttribute('aria-label', 'Ask Gemini anything');
    miniForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!current.active) return;
      const q = miniInput.value.trim();
      miniInput.value = '';
      miniPopupExpanded = true;
      scanNow({
        customQuestion: q,
        fullScreen: !current.cropRect,
        keepCroppedContext: Boolean(current.cropRect)
      });
    });
    miniForm.appendChild(miniInput);

    const miniExpandBtn = document.createElement('button');
    miniExpandBtn.type = 'button';
    miniExpandBtn.className = 'cts-mini-icon-btn';
    miniExpandBtn.dataset.role = 'mini-expand';
    miniExpandBtn.textContent = '⌄';
    miniExpandBtn.title = 'Expand answer pop-up';
    const miniDot = document.createElement('span');
    miniDot.className = 'cts-mini-dot';
    miniDot.dataset.role = 'mini-dot';
    miniExpandBtn.appendChild(miniDot);
    miniExpandBtn.addEventListener('click', () => {
      miniPopupExpanded = true;
      syncMiniPopup();
    });

    const miniFloatBtn = document.createElement('button');
    miniFloatBtn.type = 'button';
    miniFloatBtn.className = 'cts-mini-icon-btn';
    miniFloatBtn.textContent = '↗';
    miniFloatBtn.title = 'Pop out floating mini bar on top of all tabs & apps';
    miniFloatBtn.style.display = isFloatingWindowSupported() ? 'inline-flex' : 'none';
    miniFloatBtn.addEventListener('click', () => openFloatingWindow());

    const miniCloseBtn = document.createElement('button');
    miniCloseBtn.type = 'button';
    miniCloseBtn.className = 'cts-mini-icon-btn is-danger';
    miniCloseBtn.textContent = '✕';
    miniCloseBtn.title = 'Close pop-up and stop sharing';
    miniCloseBtn.addEventListener('click', () => stop());

    pillBar.append(dragGrip, miniSparkle, miniCircleBtn, miniForm, miniFloatBtn, miniExpandBtn, miniCloseBtn);

    // 2. Expanded floating answer card
    const card = document.createElement('div');
    card.className = 'cts-mini-card';

    const cardHeader = document.createElement('div');
    cardHeader.className = 'cts-mini-card-header';
    attachDrag(cardHeader);

    const cardBrand = document.createElement('div');
    cardBrand.className = 'cts-mini-card-brand';
    const cardSparkle = document.createElement('div');
    cardSparkle.className = 'cts-mini-sparkle';
    cardSparkle.appendChild(createSparkleSvg(document, 16, 'inpage-card', activeTheme.lassoStops));
    const cardTitles = document.createElement('div');
    cardTitles.className = 'cts-mini-card-titles';
    const cardTitle = document.createElement('div');
    cardTitle.className = 'cts-mini-card-title';
    cardTitle.textContent = 'Circle to Search';
    const cardStatus = document.createElement('div');
    cardStatus.className = 'cts-mini-card-status';
    cardStatus.dataset.role = 'card-status';
    cardStatus.textContent = 'Tap ◯ Circle anytime — Esc exits Circle';
    cardTitles.append(cardTitle, cardStatus);
    cardBrand.append(cardSparkle, cardTitles);

    const cardActions = document.createElement('div');
    cardActions.className = 'cts-mini-card-actions';

    const cardCircleBtn = document.createElement('button');
    cardCircleBtn.type = 'button';
    cardCircleBtn.className = 'cts-mini-circle-btn is-sm';
    cardCircleBtn.textContent = '◯ Circle';
    cardCircleBtn.title = 'Circle another area on your screen';
    cardCircleBtn.addEventListener('click', () => {
      triggerCircleFromPopup({ fromPip: false });
    });

    const cardCollapseBtn = document.createElement('button');
    cardCollapseBtn.type = 'button';
    cardCollapseBtn.className = 'cts-mini-ghost-btn';
    cardCollapseBtn.textContent = '—';
    cardCollapseBtn.title = 'Minimize pop-up (Esc)';
    cardCollapseBtn.addEventListener('click', () => {
      miniPopupExpanded = false;
      syncMiniPopup();
    });

    const cardFloatBtn = document.createElement('button');
    cardFloatBtn.type = 'button';
    cardFloatBtn.className = 'cts-mini-ghost-btn';
    cardFloatBtn.dataset.role = 'card-float';
    cardFloatBtn.textContent = 'Float';
    cardFloatBtn.title = 'Pop out on top of all tabs & apps';
    cardFloatBtn.style.display = isFloatingWindowSupported() ? 'inline-flex' : 'none';
    cardFloatBtn.addEventListener('click', () => openFloatingWindow());

    const cardCloseBtn = document.createElement('button');
    cardCloseBtn.type = 'button';
    cardCloseBtn.className = 'cts-mini-icon-btn is-danger';
    cardCloseBtn.textContent = '✕';
    cardCloseBtn.title = 'Close pop-up and stop sharing';
    cardCloseBtn.addEventListener('click', () => stop());

    cardActions.append(cardCircleBtn, cardCollapseBtn, cardFloatBtn, cardCloseBtn);
    cardHeader.append(cardBrand, cardActions);

    // Circled preview chip
    const cropRow = document.createElement('div');
    cropRow.className = 'cts-mini-crop-row';
    cropRow.dataset.role = 'crop-row';

    const cropMeta = document.createElement('div');
    cropMeta.className = 'cts-mini-crop-meta';
    const cropThumb = document.createElement('img');
    cropThumb.className = 'cts-mini-crop-thumb';
    cropThumb.dataset.role = 'crop-thumb';
    cropThumb.alt = 'Circled screen area';
    const cropLabel = document.createElement('span');
    cropLabel.className = 'cts-mini-crop-label';
    cropLabel.dataset.role = 'crop-label';
    cropMeta.append(cropThumb, cropLabel);

    const cropBtns = document.createElement('div');
    cropBtns.className = 'cts-mini-crop-btns';
    const clearCropBtn = document.createElement('button');
    clearCropBtn.type = 'button';
    clearCropBtn.className = 'cts-mini-ghost-btn';
    clearCropBtn.dataset.role = 'crop-clear';
    clearCropBtn.textContent = 'Clear';
    clearCropBtn.addEventListener('click', () => {
      lastCircledFrame = null;
      clearCropRect();
    });
    const fullSolveBtn = document.createElement('button');
    fullSolveBtn.type = 'button';
    fullSolveBtn.className = 'cts-mini-ghost-btn';
    fullSolveBtn.textContent = 'Full Screen';
    fullSolveBtn.addEventListener('click', () => scanNow({ fullScreen: true }));
    cropBtns.append(clearCropBtn, fullSolveBtn);
    cropRow.append(cropMeta, cropBtns);

    // Solving banner
    const solvingRow = document.createElement('div');
    solvingRow.className = 'cts-mini-solving';
    solvingRow.dataset.role = 'solving-row';
    const solvingTxt = document.createElement('span');
    solvingTxt.textContent = '✦ Solving circled area…';
    const stopSolveBtn = document.createElement('button');
    stopSolveBtn.type = 'button';
    stopSolveBtn.className = 'cts-mini-stop-btn';
    stopSolveBtn.textContent = '■ Stop';
    stopSolveBtn.addEventListener('click', () => cancelSolving());
    solvingRow.append(solvingTxt, stopSolveBtn);

    // Answer body
    const bodyEl = document.createElement('div');
    bodyEl.className = 'cts-mini-body';
    bodyEl.dataset.role = 'card-body';
    bodyEl.addEventListener('copy', (e) => {
      const sel = window.getSelection?.();
      const rawSelected = sel ? sel.toString() : '';
      if (!rawSelected || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', toCleanPlainText(rawSelected));
    });

    // Result actions
    const resultRow = document.createElement('div');
    resultRow.className = 'cts-mini-result-actions';
    resultRow.dataset.role = 'result-actions';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'cts-mini-ghost-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      if (!current.answer) return;
      try {
        await navigator.clipboard.writeText(toCleanPlainText(current.answer));
        copyBtn.textContent = 'Copied ✓';
        setTimeout(() => {
          if (copyBtn.isConnected) copyBtn.textContent = 'Copy';
        }, 1400);
      } catch {
        // Ignore clipboard errors
      }
    });
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'cts-mini-ghost-btn';
    saveBtn.dataset.role = 'save-btn';
    saveBtn.textContent = 'Save to Chat';
    saveBtn.addEventListener('click', () => {
      onSaveAnswerToChat?.();
      saveBtn.textContent = 'Saved ✓';
      setTimeout(() => {
        if (saveBtn.isConnected) saveBtn.textContent = 'Save to Chat';
      }, 1400);
    });
    resultRow.append(copyBtn, saveBtn);

    // Follow-up ask bar
    const askForm = document.createElement('form');
    askForm.className = 'cts-mini-ask-form';
    const askInput = document.createElement('input');
    askInput.type = 'text';
    askInput.className = 'cts-mini-input';
    askInput.dataset.role = 'card-input';
    askInput.placeholder = 'Ask a follow-up…';
    askInput.setAttribute('aria-label', 'Ask a follow-up about this screen');
    const askSendBtn = document.createElement('button');
    askSendBtn.type = 'submit';
    askSendBtn.className = 'cts-mini-circle-btn is-sm';
    askSendBtn.dataset.role = 'card-send';
    askSendBtn.textContent = 'Ask';
    askForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!current.active) return;
      if (current.analyzing) {
        cancelSolving();
        return;
      }
      const q = askInput.value.trim();
      askInput.value = '';
      scanNow({
        customQuestion: q,
        fullScreen: !current.cropRect,
        keepCroppedContext: Boolean(current.cropRect)
      });
    });
    askForm.append(askInput, askSendBtn);

    card.append(cardHeader, cropRow, solvingRow, bodyEl, resultRow, askForm);
    root.append(pillBar, card);
    document.body.appendChild(root);
    miniPopupRoot = root;

    if (miniPopupPos) {
      clampMiniPopupPosition(root);
    }

    // Escape collapses expanded pop-up to minimized bar, NEVER removes the pop-up.
    miniPopupEscHandler = (e) => {
      if (e.key !== 'Escape') return;
      if (current.overlayOpen) return;
      if (miniPopupRoot && miniPopupExpanded) {
        e.preventDefault();
        miniPopupExpanded = false;
        syncMiniPopup();
      }
    };
    document.addEventListener('keydown', miniPopupEscHandler, true);

    miniPopupResizeHandler = () => clampMiniPopupPosition(miniPopupRoot);
    window.addEventListener('resize', miniPopupResizeHandler);

    return root;
  }

  function syncMiniPopup() {
    // Only show the in-page top fallback bar on browsers that do NOT support Document PiP
    // (Safari / Firefox). On Chrome/Edge, the user has the always-on-top Document PiP pill
    // and the Study AI card's "Pop-up Window" button — never clutter the top of DueToday!
    const shouldShow =
      current.active &&
      !current.overlayOpen &&
      !current.pipOpen &&
      !capturingCleanFrame &&
      !isDocumentPipSupported();
    if (!shouldShow) {
      if (miniPopupRoot) {
        destroyMiniPopup();
      }
      return;
    }

    const root = ensureMiniPopupElement();
    root.classList.toggle('is-expanded', Boolean(miniPopupExpanded));
    root.classList.toggle('is-solving', Boolean(current.analyzing));

    const miniInput = root.querySelector('[data-role="mini-input"]');
    const miniDot = root.querySelector('[data-role="mini-dot"]');
    const cardStatus = root.querySelector('[data-role="card-status"]');
    const cropThumb = root.querySelector('[data-role="crop-thumb"]');
    const cropLabel = root.querySelector('[data-role="crop-label"]');
    const cropClear = root.querySelector('[data-role="crop-clear"]');
    const solvingRow = root.querySelector('[data-role="solving-row"]');
    const bodyEl = root.querySelector('[data-role="card-body"]');
    const resultRow = root.querySelector('[data-role="result-actions"]');
    const saveBtn = root.querySelector('[data-role="save-btn"]');
    const cardInput = root.querySelector('[data-role="card-input"]');
    const cardSend = root.querySelector('[data-role="card-send"]');

    if (miniDot) {
      miniDot.style.display =
        current.analyzing || current.answer || current.error ? 'inline-block' : 'none';
      miniDot.classList.toggle('is-solving', Boolean(current.analyzing));
    }
    if (miniInput) {
      miniInput.placeholder = current.cropRect ? 'Follow up on circled area…' : 'Ask anything…';
    }
    if (cardStatus) {
      cardStatus.textContent = current.status || 'Tap ◯ Circle anytime — Esc exits Circle';
    }
    if (cropThumb) {
      if (current.previewDataUrl) {
        cropThumb.src = current.previewDataUrl;
        cropThumb.style.display = 'block';
      } else {
        cropThumb.style.display = 'none';
      }
    }
    if (cropLabel) {
      cropLabel.textContent = current.cropRect ? 'Circled area' : 'Full screen';
    }
    if (cropClear) {
      cropClear.style.display = current.cropRect ? 'inline-flex' : 'none';
    }
    if (solvingRow) {
      solvingRow.style.display = current.analyzing ? 'flex' : 'none';
    }
    if (resultRow) {
      resultRow.style.display = !current.analyzing && current.answer ? 'flex' : 'none';
    }
    if (saveBtn) {
      saveBtn.style.display = onSaveAnswerToChat ? 'inline-flex' : 'none';
    }
    if (cardInput) {
      cardInput.placeholder = current.cropRect
        ? 'Ask a follow-up about the circled area…'
        : 'Ask anything about this screen…';
    }
    if (cardSend) {
      cardSend.textContent = current.analyzing ? 'Stop' : 'Ask';
      cardSend.classList.toggle('is-stop', Boolean(current.analyzing));
    }

    if (bodyEl) {
      const sig = `${current.active}|${current.analyzing}|${current.error}|${current.answer}`;
      if (sig !== lastMiniBodySignature) {
        lastMiniBodySignature = sig;
        bodyEl.replaceChildren();
        if (current.error) {
          const errBox = document.createElement('div');
          errBox.className = 'cts-mini-error';
          errBox.textContent = current.error;
          bodyEl.appendChild(errBox);
        } else if (current.analyzing) {
          const skel = document.createElement('div');
          skel.className = 'cts-mini-shimmer-stack';
          for (const cls of ['w-90', 'w-72', 'w-84', 'w-56']) {
            const bar = document.createElement('div');
            bar.className = `cts-mini-shimmer-line ${cls}`;
            skel.appendChild(bar);
          }
          bodyEl.appendChild(skel);
        } else if (current.answer) {
          bodyEl.appendChild(enhanceAnswerFragment(document, current.answer));
        } else {
          const hint = document.createElement('div');
          hint.className = 'cts-mini-empty';
          hint.textContent =
            'Tap ◯ Circle to draw around anything on your screen — the answer appears right here. Press Esc anytime to turn off Circle to Search while keeping this pop-up open.';
          bodyEl.appendChild(hint);
        }
      }
    }

    if (miniPopupPos) {
      requestAnimationFrame(() => clampMiniPopupPosition(root));
    }
  }

  async function openFloatingWindow() {
    if (isDocumentPipSupported()) {
      const shouldStartMinimized = !current.answer && !current.analyzing && !current.error;
      await openDocumentPipWindow({ startMinimized: shouldStartMinimized });
      return;
    }
    if (!current.active) {
      onToast?.('Start Live Screen first, then click Float on Top.');
      return;
    }
    if (isVideoPipSupported()) {
      await openVideoPipWindow();
      return;
    }
    onToast?.('Your browser does not support always-on-top Picture-in-Picture windows. Try Chrome, Chromebook, Edge, or Safari desktop.');
  }

  function stop() {
    registerAutoPipActionHandler(false);
    destroyRestorePill();
    teardownStreamOnly();
    destroyMiniPopup();
    current.active = false;
    current.analyzing = false;
    current.overlayOpen = false;
    current.countdownSec = 0;
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
    lastCircledFrame = null;
    restorePipAfterCircle = false;
    capturingCleanFrame = false;
    setCapturingCleanUiHidden(false);
    pipMinimized = true;
    current.pipMinimized = true;
    miniPopupExpanded = false;
    current.status = 'Idle';
    closeDocumentPipWindow();
    closeVideoPipWindow();
    emit();
  }

  return {
    getState: () => ({ ...current }),
    start,
    stop,
    scanNow,
    selectCropRegion,
    cancelSolving,
    clearCropRect,
    refreshFullFrameSnapshot,
    openCircleOverlay,
    closeCircleOverlay,
    exitCircleToSearchOnly,
    triggerCircleFromPopup,
    setPipMinimized,
    startDelayedSnap,
    cancelDelayedSnap,
    switchScreen: () =>
      beginScreenCapture({
        fromPip: false,
        keepFocusOnApp: true,
        openOverlayAfterStart: false
      }),
    openFloatingWindow,
    syncModelState: () => {
      syncPipWindow();
      overlaySyncModelFn?.();
    },
    syncTheme,
    isSupported: isScreenShareSupported,
    isPipSupported: isFloatingWindowSupported
  };
}
