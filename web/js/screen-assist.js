import {
  AI_MODEL_OPTIONS,
  aiModelChoiceShortLabel,
  effectiveAiModelChoice,
  isModelChoiceAllowed,
  recommendCircleToSearchModel,
  renderFormattedAiText
} from './ai.js?v=94';

const MAX_CAPTURE_WIDTH = 1600;
const LIVE_BUFFER_MAX_EDGE = 1920;
const PIP_WIDTH = 450;
const PIP_HEIGHT = 600;
const PIP_CIRCLE_WIDTH = 740;
const PIP_CIRCLE_HEIGHT = 560;
const PIP_MIN_WIDTH = 380;
const PIP_MIN_HEIGHT = 80;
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
 * Computes the rendered rectangle of an image/video inside an object-fit: contain box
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
  const rootStyle =
    typeof document !== 'undefined' && document.documentElement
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
  const readableAccent = isLight
    ? themeLuminance(accentHex) > 0.55
      ? '#0E0E12'
      : accentHex
    : themeLuminance(accentHex) < 0.18
      ? '#FFFFFF'
      : accentHex;

  const surface = isLight
    ? themeMixHex(bgHex, '#FFFFFF', 0.74)
    : themeMixHex(bgHex, '#FFFFFF', 0.072);
  const surfaceVariant = isLight
    ? themeMixHex(bgHex, '#0E0E12', 0.06)
    : themeMixHex(bgHex, '#FFFFFF', 0.12);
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

  const glowBase =
    tintDensity > 0.01
      ? tintHex
      : accentHex !== '#FFFFFF' && accentHex !== '#111116'
        ? accentHex
        : isLight
          ? '#B4B8C4'
          : '#DCE0EE';
  const glowColor = themeHexRgba(
    glowBase,
    isLight ? 0.16 + tintDensity * 0.1 : 0.08 + tintDensity * 0.14
  );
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
    readableAccent,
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
    headingColor: isLight
      ? themeMixHex(accentHex, '#0E0E12', 0.22)
      : themeMixHex(accentHex, '#FFFFFF', 0.22),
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

function createSparkleSvg(
  doc,
  size = 20,
  idSuffix = 'pip',
  stopsColors = ['#FFFFFF', '#D4D4DF', '#FFFFFF']
) {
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
 * Android-parity Circle to Search & Live Screen controller for Web:
 *
 * 1. Continuous live frame buffer (MediaStreamTrackProcessor -> liveFrameCanvas)
 *    keeps an always-fresh copy of the shared screen even when DueToday is
 *    backgrounded on another tab or desktop app (GitHub, Canvas, Word, PDFs, etc.).
 * 2. Always-alive Document PiP floating assistant: NEVER destroyed when circling or
 *    pressing Escape — collapses to a sleek pill while circling and stays floating
 *    on top of every tab/app just like the Android ScreenAssistService overlay.
 * 3. Instant standalone Circle-to-Search stage over any tab/app with pixel-accurate
 *    freehand lasso, live Ask dock, instant Stop Solving, and clean plain-text copy.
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

  // Always-fresh continuous capture buffer (MediaStreamTrackProcessor -> offscreen canvas).
  // Keeps receiving every frame even when the DueToday tab is hidden/backgrounded!
  let liveFrameCanvas = null;
  let liveFrameCtx = null;
  let liveFrameSeq = 0;
  let liveFrameUpdatedAt = 0;
  let frameCaptureRunId = 0;
  let activeFrameReader = null;
  let frameWaiters = [];

  let lastCapturedFrame = null;
  let stagedCropFrame = null;
  let lastCircledFrame = null;
  let solveGeneration = 0;

  // 3-second delayed screen capture state
  let countdownTimer = null;
  let savedDocTitle = null;

  // Full-screen Circle-to-Search lasso overlay state
  let overlayRoot = null;
  let overlayWindow = null;
  let overlayCleanupFns = [];
  let overlaySyncThemeFn = null;
  let overlayRefreshFn = null;

  // Always-alive Document PiP floating window state (Chrome / Edge / Brave / Arc / Chromebook)
  let pipWindow = null;
  let pipVideoEl = null;
  let pipLiveVideoEl = null;
  let pipCircleMode = false;
  let pipMinimized = true;
  let pipClearLassoFn = null;
  let pipResizeLassoFn = null;
  let pipFitCheckTimer = null;
  let lastPipBodySignature = '';
  let lastPipTargetSize = { w: 0, h: 0 };
  let capturingCleanFrame = false;

  // In-page floating pill/card fallback (Safari / Firefox without Document PiP)
  let miniPopupRoot = null;
  let miniPopupExpanded = false;
  let miniPopupPos = null;
  let lastMiniBodySignature = '';

  // Canvas-to-Video PiP fallback (Safari / Firefox)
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

  // ---------------- CONTINUOUS REAL-TIME FRAME PIPELINE ----------------

  function flushFrameWaiters() {
    if (!frameWaiters.length) return;
    const remaining = [];
    for (const waiter of frameWaiters) {
      if (liveFrameSeq > waiter.afterSeq) {
        clearTimeout(waiter.timer);
        waiter.resolve(true);
      } else {
        remaining.push(waiter);
      }
    }
    frameWaiters = remaining;
  }

  function waitForNextLiveFrame(afterSeq, timeoutMs = 240) {
    if (liveFrameSeq > afterSeq) return Promise.resolve(true);
    return new Promise((resolve) => {
      const waiter = {
        afterSeq,
        resolve,
        timer: null
      };
      waiter.timer = setTimeout(() => {
        frameWaiters = frameWaiters.filter((w) => w !== waiter);
        resolve(liveFrameSeq > afterSeq);
      }, timeoutMs);
      frameWaiters.push(waiter);
    });
  }

  function stopContinuousFrameCapture() {
    frameCaptureRunId += 1;
    const reader = activeFrameReader;
    activeFrameReader = null;
    if (reader) {
      try {
        reader.cancel().catch(() => {});
      } catch {
        // Ignore cancel error
      }
      try {
        reader.releaseLock();
      } catch {
        // Ignore lock release error
      }
    }
    for (const waiter of frameWaiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(false);
    }
    frameWaiters = [];
    liveFrameSeq = 0;
    liveFrameUpdatedAt = 0;
    if (liveFrameCanvas) {
      liveFrameCanvas.width = 1;
      liveFrameCanvas.height = 1;
    }
  }

  function startContinuousFrameCapture(activeStream) {
    stopContinuousFrameCapture();
    const track = activeStream?.getVideoTracks?.()[0];
    if (!track || track.readyState !== 'live') return;
    if (typeof window.MediaStreamTrackProcessor !== 'function') return;

    const myRunId = ++frameCaptureRunId;
    try {
      const processor = new window.MediaStreamTrackProcessor({ track });
      const reader = processor.readable.getReader();
      activeFrameReader = reader;

      (async () => {
        while (myRunId === frameCaptureRunId) {
          const result = await reader.read();
          if (result.done || !result.value) break;
          const vFrame = result.value;
          try {
            if (myRunId !== frameCaptureRunId) continue;
            const fw = vFrame.displayWidth || vFrame.codedWidth || 0;
            const fh = vFrame.displayHeight || vFrame.codedHeight || 0;
            if (fw > 0 && fh > 0) {
              const scale = Math.min(1, LIVE_BUFFER_MAX_EDGE / Math.max(fw, fh));
              const tw = Math.max(1, Math.round(fw * scale));
              const th = Math.max(1, Math.round(fh * scale));
              if (!liveFrameCanvas) {
                liveFrameCanvas = document.createElement('canvas');
                liveFrameCtx = liveFrameCanvas.getContext('2d');
              }
              if (liveFrameCtx) {
                if (liveFrameCanvas.width !== tw || liveFrameCanvas.height !== th) {
                  liveFrameCanvas.width = tw;
                  liveFrameCanvas.height = th;
                }
                liveFrameCtx.drawImage(vFrame, 0, 0, tw, th);
                liveFrameSeq += 1;
                liveFrameUpdatedAt = Date.now();
                flushFrameWaiters();
              }
            }
          } catch {
            // Ignore transient single-frame decode error
          } finally {
            try {
              vFrame.close();
            } catch {
              // Always close VideoFrame immediately so capture buffers never stall
            }
          }
        }
      })().catch(() => {
        // Stream ended or reader cancelled
      });
    } catch {
      // Fall back to <video> / ImageCapture on browsers without MediaStreamTrackProcessor
    }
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
          if (px[0] > 3 || px[1] > 3 || px[2] > 3) {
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
    if (!vw || !vh || vw < 8 || vh < 8) return null;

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

  /**
   * Synchronously captures the freshest live screen frame available RIGHT NOW.
   * Priority:
   * 1. Continuous MediaStreamTrackProcessor buffer (liveFrameCanvas) — ALWAYS current even when
   *    DueToday is backgrounded on another tab or app!
   * 2. Explicit preferredVideo (e.g. stageVideo)
   * 3. Visible PiP decoder video (pipLiveVideoEl / pipVideoEl)
   * 4. Main tab videoEl (only when visible, or as last resort)
   */
  function captureFreshFrameSync({
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH,
    preferredVideo = null,
    rejectBlack = !cropRect
  } = {}) {
    if (liveFrameSeq > 0 && liveFrameCanvas && liveFrameCanvas.width >= 8 && liveFrameCanvas.height >= 8) {
      const fromBuffer = captureFromSourceElement(liveFrameCanvas, {
        cropRect,
        maxWidth,
        rejectBlack
      });
      if (fromBuffer) return fromBuffer;
    }

    const candidates = [preferredVideo, pipLiveVideoEl, pipVideoEl, videoEl].filter(Boolean);
    for (const src of candidates) {
      const frame = captureFromSourceElement(src, { cropRect, maxWidth, rejectBlack });
      if (frame) return frame;
    }
    return null;
  }

  /**
   * Async fallback capture used only if the continuous frame buffer has not received a frame yet
   * (e.g. Safari/Firefox or very first milliseconds after starting screen share).
   */
  async function captureFreshFrameAsync({
    cropRect = null,
    maxWidth = MAX_CAPTURE_WIDTH,
    preferredVideo = null,
    rejectBlack = !cropRect
  } = {}) {
    const syncFrame = captureFreshFrameSync({ cropRect, maxWidth, preferredVideo, rejectBlack });
    if (syncFrame) return syncFrame;

    // Wait briefly for the first continuous processor frame if supported
    if (activeFrameReader && liveFrameSeq === 0) {
      await waitForNextLiveFrame(0, 420);
      const afterWait = captureFreshFrameSync({ cropRect, maxWidth, preferredVideo, rejectBlack });
      if (afterWait) return afterWait;
    }

    // Fallback: ImageCapture.grabFrame()
    const track = stream?.getVideoTracks?.()[0];
    if (track && track.readyState === 'live' && typeof window.ImageCapture === 'function') {
      try {
        const ic = new window.ImageCapture(track);
        const bitmap = await Promise.race([
          ic.grabFrame(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 400))
        ]);
        try {
          const grabbed = captureFromSourceElement(bitmap, { cropRect, maxWidth, rejectBlack });
          if (grabbed) return grabbed;
        } finally {
          bitmap?.close?.();
        }
      } catch {
        // Fall through
      }
    }

    return captureFreshFrameSync({ cropRect, maxWidth, preferredVideo, rejectBlack: false });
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
      const timer = setTimeout(
        () => done(video.videoWidth > 0 && video.videoHeight > 0),
        timeoutMs
      );
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('canplay', onReady);
    });
  }

  function waitForAnimationFrames(count = 2) {
    if (
      typeof document === 'undefined' ||
      document.hidden ||
      typeof requestAnimationFrame !== 'function'
    ) {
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
        if (remaining <= 0) done();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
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

  function setCapturingCleanUiHidden(hidden) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.classList.toggle('cts-capturing-clean', Boolean(hidden));
  }

  function refreshFullFrameSnapshot() {
    const full = captureFreshFrameSync({ cropRect: null, maxWidth: MAX_CAPTURE_WIDTH });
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
    current.status = 'Solving stopped';
    emit();
  }

  function selectCropRegion(cropRect, { preferredVideo = null } = {}) {
    if (!current.active) return false;
    const norm = normalizeCropRect(cropRect);
    if (!norm) return false;
    const frame = captureFreshFrameSync({
      cropRect: norm,
      preferredVideo,
      rejectBlack: false
    });
    const fullSnap = captureFreshFrameSync({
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
    current.status = 'Area circled — ask a question (optional), press Enter or Ask';
    emit();
    return true;
  }

  function clearCropRect() {
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
    lastCircledFrame = null;
    pipClearLassoFn?.();
    if (current.active && !current.analyzing) {
      current.status = 'Ready — tap ◯ Circle or Solve Screen';
    }
    emit();
  }

  // ---------------- SOLVE / ANALYZE ----------------

  async function scanNow({
    silentIfBusy = false,
    customQuestion = '',
    cropRect = undefined,
    fullScreen = false,
    preCapturedFrame = null,
    keepCroppedContext = false
  } = {}) {
    if (!current.active) return;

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
    let frame = preCapturedFrame || (activeCrop && (stagedCropFrame || lastCircledFrame)) || null;

    if (!frame) {
      const hadExpandedPip = Boolean(
        pipWindow && !pipWindow.closed && !pipMinimized && current.displaySurface === 'monitor'
      );
      const hideMiniDuringSnap = Boolean(miniPopupRoot && miniPopupRoot.isConnected);

      if (hadExpandedPip) {
        const seqBefore = liveFrameSeq;
        setPipMinimized(true, { skipEmit: true });
        await waitForNextLiveFrame(seqBefore, 240);
      } else if (hideMiniDuringSnap) {
        setCapturingCleanUiHidden(true);
        miniPopupRoot.style.visibility = 'hidden';
        const seqBefore = liveFrameSeq;
        await waitForAnimationFrames(2);
        await waitForNextLiveFrame(seqBefore, 180);
      }

      try {
        frame =
          (await captureFreshFrameAsync({
            cropRect: activeCrop,
            maxWidth: MAX_CAPTURE_WIDTH,
            rejectBlack: !activeCrop
          })) || lastCapturedFrame;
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

    // Expand the always-on-top floating pop-up cleanly to show the live answer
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
    onBeforeShowAnswer?.();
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

  // ---------------- MODEL SLIDER INSIDE FLOATING PIP ----------------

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
    const getLensTrack = () =>
      slider.querySelector(':scope > .gem-model-thumb .gem-model-lens-track');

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
      if (
        dragging ||
        Math.abs(tx - x) > 0.25 ||
        Math.abs(vx) > 0.5 ||
        Math.abs(tw - w) > 0.25
      ) {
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
    const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets)
      ? aiAccess.activeModelBuckets
      : [];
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
    const existingLensItems = Array.from(
      lensTrack.querySelectorAll(':scope > .gem-model-lens-item')
    );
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
      const isRecommended = Boolean(
        rec.isUpgradeTip && rec.recommendedChoice === opt.id && !isSelected
      );
      const bucket = !aiAccess?.isAdmin ? bucketByModel.get(opt.id) : null;
      const prefix = !allowed
        ? '🔒 '
        : isRecommended
          ? '★ '
          : opt.id === 'AUTO' && isSelected
            ? '✦ '
            : '';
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

  // ---------------- 3-SECOND DELAYED SNAP ----------------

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
        current.status = 'Ready — tap ◯ Circle or Solve Screen';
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
        if (pipWindow && !pipWindow.closed && !pipMinimized) {
          const seqBefore = liveFrameSeq;
          setPipMinimized(true, { skipEmit: true });
          await waitForNextLiveFrame(seqBefore, 220);
        }
        const snap = await captureFreshFrameAsync({ maxWidth: LIVE_BUFFER_MAX_EDGE, rejectBlack: true });
        if (snap?.dataUrl) {
          current.fullFrameDataUrl = snap.dataUrl;
        }
        playSubtleSnapChime();
        try {
          window.focus();
        } catch {
          // Ignore focus restriction
        }
        await openCircleOverlay({
          tryFullscreen: false,
          forceFrozenFrame: snap || null
        });
      })();
    }, 1000);
  }

  // ---------------- THEME HELPERS ----------------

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

  // ---------------- ALWAYS-ALIVE PIP LAYOUT & RESIZE ----------------

  function isPipWindowCompactHeight() {
    if (!pipWindow || pipWindow.closed) return true;
    const h = pipWindow.innerHeight || 0;
    return h > 0 && h < 220;
  }

  function updatePipCompactFitClass() {
    if (!pipWindow || pipWindow.closed) return;
    const shell = pipWindow.document?.getElementById('gem-shell');
    if (!shell) return;
    // If we requested expanded mode (!pipMinimized), but Chrome ignored resizeTo() because
    // transient user activation expired, render the crisp compact pill with a glowing "View ⌄"
    // button instead of squishing the 600px card into an 80px window!
    const compactFit = !pipMinimized && isPipWindowCompactHeight();
    shell.classList.toggle('is-compact-fit', compactFit);
    shell.classList.toggle('is-minimized', Boolean(pipMinimized || compactFit));
  }

  function resizePipForCurrentMode({ force = false } = {}) {
    if (!pipWindow || pipWindow.closed) return;
    let targetW = PIP_WIDTH;
    let targetH = PIP_HEIGHT;
    if (pipMinimized) {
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
    if (!alreadyTarget) {
      lastPipTargetSize = { w: targetW, h: targetH };
      try {
        pipWindow.resizeTo(targetW, targetH);
      } catch {
        // Ignore browser resize limits; updatePipCompactFitClass adapts cleanly
      }
    }
    clearTimeout(pipFitCheckTimer);
    pipFitCheckTimer = setTimeout(() => {
      updatePipCompactFitClass();
    }, 90);
  }

  function setPipMinimized(nextMinimized, { skipEmit = false, skipResize = false } = {}) {
    pipMinimized = Boolean(nextMinimized);
    current.pipMinimized = pipMinimized;
    if (pipWindow && !pipWindow.closed) {
      const shell = pipWindow.document.getElementById('gem-shell');
      if (shell) {
        shell.classList.toggle('is-minimized', pipMinimized);
        shell.classList.toggle('is-compact-fit', false);
        shell.classList.toggle('is-overlay-open', Boolean(current.overlayOpen && pipMinimized));
        shell.classList.toggle(
          'is-circling',
          Boolean(current.active && pipCircleMode && !pipMinimized)
        );
      }
      if (!skipResize) {
        resizePipForCurrentMode({ force: true });
      }
    }
    if (!skipEmit) {
      emit();
    }
  }

  function enterPipCircleMode(frozenFallbackFrame = null) {
    if (!pipWindow || pipWindow.closed || !current.active) return false;
    pipCircleMode = true;
    pipMinimized = false;
    current.pipMinimized = false;
    current.pendingAsk = false;
    current.error = '';
    current.status = 'Circle any area, then press Enter or Ask (Esc exits)';
    pipClearLassoFn?.();
    attachStreamToPipVideo();
    const fallbackImg = pipWindow.document.getElementById('gem-stage-img');
    if (fallbackImg) {
      if (frozenFallbackFrame?.dataUrl) {
        fallbackImg.src = frozenFallbackFrame.dataUrl;
        fallbackImg.style.display = 'block';
      } else {
        fallbackImg.removeAttribute('src');
        fallbackImg.style.display = 'none';
      }
    }
    resizePipForCurrentMode({ force: true });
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

  // ---------------- CIRCLE-TO-SEARCH OVERLAY LIFECYCLE ----------------

  /**
   * Matches Android exitCircleToSearchOnly():
   * ONLY closes the Circle-to-Search lasso overlay and NEVER destroys or closes
   * the always-on-top floating PiP pill!
   */
  function exitCircleToSearchOnly() {
    pipCircleMode = false;
    current.pendingAsk = false;
    pipClearLassoFn?.();
    closeCircleOverlay();
    if (current.active && !current.analyzing) {
      current.status = 'Circle to Search off — tap ◯ Circle anytime';
    }
    if (pipWindow && !pipWindow.closed) {
      updatePipCompactFitClass();
    }
    emit();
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
        if (
          baseWin &&
          baseWin !== window &&
          !baseWin.closed &&
          baseWin.__duetodayCircleStageReady === completeMount
        ) {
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

    // Prefer baseWin (pipWindow when clicked from PiP — it holds the active user gesture
    // and opens a true standalone popup over ANY other tab/app without switching Chrome tabs!)
    const openOrder = baseWin !== window ? [baseWin, window] : [window];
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
    }, 120);

    return stageWin;
  }

  /**
   * Triggers Circle to Search cleanly from either the always-on-top PiP pill
   * OR the in-app "Circle Screen" button.
   *
   * NEVER closes pipWindow!
   * ALWAYS captures the real-time liveFrameCanvas (never a stale old frame!).
   */
  async function triggerCircleFromPopup({ fromPip = false } = {}) {
    if (capturingCleanFrame) return;
    if (!current.active) {
      await beginScreenCapture({
        fromPip,
        keepFocusOnApp: true,
        openOverlayAfterStart: false
      });
      return;
    }

    // If the Circle overlay is already open, simply bring it to front
    if (overlayRoot && overlayWindow && !overlayWindow.closed) {
      try {
        overlayWindow.focus();
      } catch {
        // Ignore focus restriction
      }
      return;
    }

    const hadPipWindow = Boolean(pipWindow && !pipWindow.closed);
    const wasPipExpanded = hadPipWindow && !pipMinimized && !isPipWindowCompactHeight();
    const hadMiniPopup = Boolean(miniPopupRoot && miniPopupRoot.isConnected);

    pipCircleMode = false;

    // 1. Triggered from the always-on-top Document PiP pill (works over ANY tab or desktop app!)
    if (fromPip && hadPipWindow) {
      // If PiP was expanded (450x600), collapse it to its compact pill first and wait briefly
      // for the continuous MediaStreamTrackProcessor to receive a frame without the big card.
      if (wasPipExpanded) {
        const seqBefore = liveFrameSeq;
        setPipMinimized(true, { skipEmit: true });
        await waitForNextLiveFrame(seqBefore, 240);
      }

      // Grab the fresh frame RIGHT NOW (0ms synchronous when continuous buffer is hot!)
      let snap = captureFreshFrameSync({ maxWidth: LIVE_BUFFER_MAX_EDGE, rejectBlack: true });
      if (!snap) {
        snap = await captureFreshFrameAsync({ maxWidth: LIVE_BUFFER_MAX_EDGE, rejectBlack: true });
      }
      if (!snap?.dataUrl) {
        onToast?.('Screen capture is still warming up — tap ◯ Circle again.');
        return;
      }

      current.fullFrameDataUrl = snap.dataUrl;

      // Open the standalone full-screen Circle-to-Search stage directly over whatever
      // tab or desktop app the user is currently viewing — without switching tabs and
      // without ever closing pipWindow!
      const stageWin = openCircleStagePopupWindow(pipWindow, (win) => {
        openCircleOverlay({
          tryFullscreen: false,
          targetWindow: win,
          forceFrozenFrame: snap
        });
      });

      if (!stageWin) {
        // Graceful fallback if pop-ups are blocked
        if (typeof document !== 'undefined' && !document.hidden) {
          await openCircleOverlay({
            tryFullscreen: true,
            forceFrozenFrame: snap
          });
        } else {
          enterPipCircleMode(snap);
          onToast?.('Allow pop-ups for DueToday to open full-screen Circle over other tabs.');
        }
        return;
      }

      emit();
      return;
    }

    // 2. Triggered from inside the DueToday web app tab
    capturingCleanFrame = true;
    if (hadMiniPopup) {
      setCapturingCleanUiHidden(true);
      destroyMiniPopup();
    }

    try {
      if (wasPipExpanded) {
        const seqBefore = liveFrameSeq;
        setPipMinimized(true, { skipEmit: true });
        await waitForNextLiveFrame(seqBefore, 240);
      } else if (hadMiniPopup) {
        const seqBefore = liveFrameSeq;
        await waitForAnimationFrames(2);
        await waitForNextLiveFrame(seqBefore, 160);
      }

      const snap = await captureFreshFrameAsync({
        maxWidth: LIVE_BUFFER_MAX_EDGE,
        rejectBlack: true
      });
      if (snap?.dataUrl) {
        current.fullFrameDataUrl = snap.dataUrl;
      }

      capturingCleanFrame = false;
      setCapturingCleanUiHidden(false);

      await openCircleOverlay({
        tryFullscreen: true,
        forceFrozenFrame: snap || null
      });
    } catch {
      capturingCleanFrame = false;
      setCapturingCleanUiHidden(false);
      emit();
    }
  }

  function closeCircleOverlay() {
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

  function requestOverlayFullscreen(
    rootEl,
    targetDoc = typeof document !== 'undefined' ? document : null
  ) {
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
        if (tryFullscreen && !isStandalonePopup) {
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

    const isMonitorShare = current.displaySurface === 'monitor';
    let initialFrozenFrame = forceFrozenFrame || null;
    if (!initialFrozenFrame && !isStandalonePopup) {
      initialFrozenFrame = await captureFreshFrameAsync({
        maxWidth: LIVE_BUFFER_MAX_EDGE,
        rejectBlack: true
      });
    }

    if (isMonitorShare && !initialFrozenFrame?.dataUrl) {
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

    const edgeAura = targetDoc.createElement('div');
    edgeAura.className = 'cts-edge-aura';
    edgeAura.setAttribute('aria-hidden', 'true');

    const stage = targetDoc.createElement('div');
    stage.className = 'cts-stage';

    const allowLiveStageVideo = !initialFrozenFrame?.dataUrl && !isMonitorShare;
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

    // Floating Ask Dock inside the Circle overlay — appears right after circling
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

    let isFrozen = false;
    let frozenFrameObj = null;
    let drawing = false;
    let trailPoints = [];
    let stagedSelection = null;
    let didEnterFullscreen = false;
    let closingForAction = false;

    const updateFullscreenBtn = () => {
      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      const inFs = Boolean(
        fsEl && (fsEl === root || fsEl === targetDoc.documentElement || root.contains(fsEl))
      );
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

    setFrozenFrame(initialFrozenFrame?.dataUrl ? initialFrozenFrame : null);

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

        // Translucent scrim outside the rounded cutout
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, rect.width, rect.height);
        ctx.roundRect(bx, by, bw, bh, radius);
        ctx.clip('evenodd');
        ctx.fillStyle = t.scrim;
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.restore();

        // Glowing Liquid Optics outline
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

        // Crisp luminous corner reticle brackets
        const arm = Math.min(22, Math.max(10, Math.min(bw, bh) * 0.2));
        ctx.shadowBlur = 10;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + arm, by);
        ctx.lineTo(bx + radius, by);
        ctx.quadraticCurveTo(bx, by, bx, by + radius);
        ctx.lineTo(bx, by + arm);

        ctx.moveTo(bx + bw - arm, by);
        ctx.lineTo(bx + bw - radius, by);
        ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + radius);
        ctx.lineTo(bx + bw, by + arm);

        ctx.moveTo(bx + bw, by + bh - arm);
        ctx.lineTo(bx + bw, by + bh - radius);
        ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - radius, by + bh);
        ctx.lineTo(bx + bw - arm, by + bh);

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

    const clearStagedSelection = () => {
      stagedSelection = null;
      askDock.style.display = 'none';
      askDock.classList.remove('is-top');
      askInput.value = '';
      topHint.textContent = 'Circle anything to get the answer';
      drawOverlayCanvas([]);
    };

    overlayRefreshFn = (nextFrame) => {
      clearStagedSelection();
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

    const onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      if (!current.active) return;

      const fsEl = targetDoc.fullscreenElement || targetDoc.webkitFullscreenElement;
      if (tryFullscreen && !isStandalonePopup && !fsEl) {
        requestOverlayFullscreen(root, targetDoc);
      }

      if (!isFrozen) {
        const snap = captureFreshFrameSync({
          cropRect: null,
          maxWidth: LIVE_BUFFER_MAX_EDGE,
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

    const finishOverlayLasso = () => {
      if (!drawing || closingForAction) return;
      drawing = false;
      root.classList.remove('is-drawing');
      const rect = stage.getBoundingClientRect();
      if (trailPoints.length < 3 || !rect.width || !rect.height) {
        clearStagedSelection();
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
        clearStagedSelection();
        return;
      }

      // Crop pixel-accurately from the exact screenshot on screen
      const croppedFrame =
        (isFrozen && stageImg.complete && stageImg.naturalWidth > 0
          ? captureFromSourceElement(stageImg, { cropRect: norm, rejectBlack: false })
          : null) ||
        captureFromSourceElement(stageVideo, { cropRect: norm, rejectBlack: false }) ||
        captureFreshFrameSync({ cropRect: norm, preferredVideo: stageVideo, rejectBlack: false });

      if (!croppedFrame?.dataUrl) {
        clearStagedSelection();
        onToast?.('Waiting for screen frame — try circling again.');
        return;
      }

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

      closeCircleOverlay();
      scanNow({
        customQuestion: question,
        cropRect: norm,
        preCapturedFrame: croppedFrame,
        keepCroppedContext: true
      });
    };

    askDock.addEventListener('submit', submitCircledOverlayAsk);
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', finishOverlayLasso);
    stage.addEventListener('pointercancel', () => {
      if (!drawing) return;
      drawing = false;
      root.classList.remove('is-drawing');
      clearStagedSelection();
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
      if (didEnterFullscreen && !inFs && !closingForAction) {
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
    const RO =
      targetWin.ResizeObserver || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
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

    if (allowLiveStageVideo && stream) {
      if (stageVideo.srcObject !== stream) {
        stageVideo.srcObject = stream;
      }
      stageVideo.play().catch(() => {});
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
    const revealSafetyTimer = setTimeout(revealOverlay, 30);
    overlayCleanupFns.push(() => clearTimeout(revealSafetyTimer));

    if (isStandalonePopup) {
      setTimeout(redrawCurrentOverlay, 100);
    }

    if (tryFullscreen && !isStandalonePopup) {
      await requestOverlayFullscreen(root, targetDoc);
      updateFullscreenBtn();
      scheduleFrame(redrawCurrentOverlay);
    }
  }

  // ---------------- SCREEN CAPTURE SESSION LIFECYCLE ----------------

  function teardownStreamOnly() {
    solveGeneration += 1;
    stopContinuousFrameCapture();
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
      onToast?.(
        'Live screen sharing works on desktop browsers (Chrome, Chromebook, Edge, Safari, Firefox) and the Android app.'
      );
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
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'include',
      monitorTypeSurfaces: 'include'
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

    // Start the continuous MediaStreamTrackProcessor frame buffer IMMEDIATELY so every
    // screen change (clicking Hide, switching tabs/apps, scrolling) is tracked in real time.
    startContinuousFrameCapture(stream);

    // Keep an un-occluded fallback <video> element for non-WebCodecs browsers (Safari/Firefox)
    videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;
    videoEl.setAttribute('aria-hidden', 'true');
    videoEl.style.position = 'fixed';
    videoEl.style.width = '4px';
    videoEl.style.height = '4px';
    videoEl.style.opacity = '0.01';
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
    current.status = 'Tap ◯ Circle to search screen';
    pipCircleMode = false;
    miniPopupExpanded = false;
    registerAutoPipActionHandler(true);

    try {
      await videoEl.play();
    } catch {
      // Ignore autoplay promise rejection
    }
    await waitForVideoReady(videoEl, 1600);
    if (activeFrameReader && liveFrameSeq === 0) {
      await waitForNextLiveFrame(0, 400);
    }

    attachStreamToPipVideo();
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
      onToast?.(
        'Live screen sharing works on desktop browsers (Chrome, Chromebook, Edge, Safari, Firefox) and the Android app.'
      );
      return;
    }

    // Open the sleek minimized floating Document PiP pill right on the user gesture
    // (before the async getDisplayMedia picker consumes user activation).
    // If the user cancels the screen picker, cleanly close the PiP window so it never lingers.
    let openedPipNow = false;
    if (isDocumentPipSupported() && (!pipWindow || pipWindow.closed)) {
      openedPipNow = await openDocumentPipWindow({ startMinimized: true });
    }

    const started = await beginScreenCapture({
      fromPip: Boolean(pipWindow && !pipWindow.closed),
      keepFocusOnApp: true,
      openOverlayAfterStart: false
    });

    if (!started && openedPipNow && !current.active) {
      closeDocumentPipWindow();
      emit();
    }
  }

  function closeDocumentPipWindow() {
    clearTimeout(pipFitCheckTimer);
    pipFitCheckTimer = null;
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
    if (
      typeof document !== 'undefined' &&
      document.pictureInPictureElement &&
      document.pictureInPictureElement === videoPipEl
    ) {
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

  // ---------------- VIDEO PIP FALLBACK (SAFARI / FIREFOX) ----------------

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
      '--gem-readable-accent': t.readableAccent,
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

    const topGrad = ctx.createLinearGradient(0, 0, W, 0);
    topGrad.addColorStop(0, t.lassoStops[0]);
    topGrad.addColorStop(0.5, t.lassoStops[1]);
    topGrad.addColorStop(1, t.lassoStops[2]);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 5);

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

  // ---------------- ANSWER FORMATTING & PLAIN-TEXT COPY ----------------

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

    const blocks = Array.from(wrapper.querySelectorAll('p, li'));
    for (const node of blocks) {
      const fullText = (node.textContent || '').trim();
      if (!fullText.startsWith('✅')) continue;

      const walker = doc.createTreeWalker(node, 4 /* NodeFilter.SHOW_TEXT */);
      const firstText = walker.nextNode();
      if (firstText && /^\s*✅\s*/.test(firstText.nodeValue || '')) {
        firstText.nodeValue = (firstText.nodeValue || '').replace(/^\s*✅\s*/, '');
      }

      const cleanedText = (node.textContent || '').trim();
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

  // ---------------- DOCUMENT PIP FLOATING WINDOW (ANDROID-PARITY) ----------------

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
    const quickSolveBtn = doc.getElementById('gem-quick-solve-btn');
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
    const isOverlayMini = Boolean(current.overlayOpen);
    const compactFit = !pipMinimized && isPipWindowCompactHeight();

    if (shell) {
      shell.classList.toggle('is-solving', Boolean(current.analyzing));
      shell.classList.toggle('is-minimized', Boolean(pipMinimized || compactFit));
      shell.classList.toggle('is-compact-fit', compactFit);
      shell.classList.toggle('is-overlay-open', isOverlayMini);
      shell.classList.toggle('is-circling', Boolean(showFullStage && !pipMinimized && !compactFit));
    }
    resizePipForCurrentMode();

    const hasResultWaiting = Boolean(current.analyzing || current.answer || current.error);
    if (miniLabelEl) {
      miniLabelEl.textContent = isOverlayMini
        ? 'Circling…'
        : current.analyzing
          ? 'Solving…'
          : compactFit && current.answer
            ? 'Answer ready'
            : 'Circle Search';
    }
    if (miniCircleBtn) {
      if (isOverlayMini) {
        miniCircleBtn.textContent = 'Esc · Done';
        miniCircleBtn.title = 'Exit Circle to Search overlay (Esc)';
      } else if (compactFit && hasResultWaiting) {
        miniCircleBtn.textContent = current.analyzing ? 'View ⌄' : 'Answer ⌄';
        miniCircleBtn.title = 'Expand floating answer card';
      } else {
        miniCircleBtn.textContent = current.active ? '◯ Circle' : 'Choose Screen';
        miniCircleBtn.title = current.active
          ? 'Circle anything on your screen'
          : 'Choose a screen, window, or tab to share';
      }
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
    if (quickSolveBtn) {
      quickSolveBtn.textContent = current.analyzing ? '■ Stop Solving' : 'Solve Screen';
      quickSolveBtn.classList.toggle('is-stop', Boolean(current.analyzing));
    }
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
      cropLabel.textContent = current.analyzing
        ? 'Solving circled area…'
        : current.answer
          ? 'Circled area'
          : 'Circled area ready';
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
      resultActions.style.display =
        current.active && !current.analyzing && current.answer ? 'flex' : 'none';
    }
    if (saveBtn) {
      saveBtn.style.display = onSaveAnswerToChat ? 'inline-flex' : 'none';
    }

    if (bodyEl) {
      bodyEl.style.display =
        showFullStage && !current.answer && !current.error && !current.analyzing ? 'none' : 'block';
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
        top: 0; left: 0; right: 0;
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
        animation: gemAuraSlide 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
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
        font-size: 15.5px;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: var(--gem-ink);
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

      /* Draggable Liquid Glass Model Slider */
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
      .gem-model-slider.is-dragging { cursor: grabbing; }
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
      .gem-model-seg:hover { color: var(--gem-ink); }
      .gem-model-seg.is-recommended { color: var(--gem-readable-accent); }
      .gem-model-seg.is-locked { opacity: 0.56; }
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
        top: 3px; left: 0;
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
        box-shadow: 0 6px 16px -6px rgba(0, 0, 0, 0.44), inset 0 1px 1px var(--gem-caustic);
        transition: opacity 0.14s ease, border-color 0.16s ease;
      }
      .gem-model-thumb.is-ready { opacity: 1; }
      .gem-model-lens { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: inherit; pointer-events: none; }
      .gem-model-lens-track { position: relative; height: 100%; will-change: transform; pointer-events: none; }
      .gem-model-lens-item {
        position: absolute;
        top: 0; bottom: 0;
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
      .gem-model-lens-item.is-locked { color: var(--gem-muted); }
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
        width: 74px; height: 74px;
        border-radius: 24px;
        background: var(--gem-glass-bg);
        border: 1px solid var(--gem-rim-strong);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 14px 36px var(--gem-shadow-drop);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .gem-setup h2 { margin: 0; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; color: var(--gem-ink); }
      .gem-setup p { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--gem-muted); max-width: 340px; }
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
      .gem-stage-video,
      .gem-stage-img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
      }
      .gem-stage-img { display: none; z-index: 1; }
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
      .gem-stage-tip { font-size: 12px; color: var(--gem-muted); }
      .gem-solve-full-btn {
        border: 1px solid var(--gem-accent-border);
        background: var(--gem-accent-soft);
        color: var(--gem-ink);
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .gem-solve-full-btn:hover { background: var(--gem-accent-soft-hover); }

      /* Staged Circled Area Preview Row (Android match) */
      .gem-crop-chip-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 18px;
        background: var(--gem-accent-soft);
        border: 1px solid var(--gem-accent-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        flex-shrink: 0;
      }
      .gem-crop-meta { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .gem-crop-thumb {
        width: 58px; height: 38px;
        object-fit: cover;
        border-radius: 10px;
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-bg);
        flex-shrink: 0;
      }
      .gem-crop-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .gem-crop-label { font-size: 12.5px; font-weight: 700; color: var(--gem-ink); }
      .gem-crop-sub { font-size: 11px; color: var(--gem-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .gem-crop-btns { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }

      /* Solving Banner */
      .gem-solving-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 18px;
        background: var(--gem-accent-soft);
        border: 1px solid var(--gem-accent-border);
        box-shadow: inset 0 1px 0 var(--gem-caustic);
        flex-shrink: 0;
      }
      .gem-solving-label { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--gem-ink); }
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
      .gem-check-badge { user-select: none; -webkit-user-select: none; }
      .gem-question-line { color: var(--gem-muted); font-weight: 600; margin-bottom: 4px; }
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
      .gem-shimmer-stack { display: flex; flex-direction: column; gap: 11px; padding: 4px 0; }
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

      .gem-result-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; flex-shrink: 0; }

      /* Bottom Ask Pill Bar */
      .gem-ask-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 14px 14px;
        padding: 7px 8px 7px 12px;
        border-radius: 999px;
        background: var(--gem-input-bg);
        border: 1px solid var(--gem-rim-strong);
        box-shadow: inset 0 1px 0 var(--gem-caustic), 0 8px 26px var(--gem-shadow-drop);
        flex-shrink: 0;
      }
      .gem-ask-bar:focus-within {
        border-color: var(--gem-accent);
        box-shadow: 0 0 0 3px var(--gem-accent-soft), 0 8px 26px var(--gem-shadow-drop);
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
        box-shadow: 0 0 0 3px var(--gem-accent-soft), 0 6px 18px var(--gem-accent-shadow);
      }
      .gem-pill-send.is-stop { background: var(--gem-danger-strong); color: #ffffff; }
      .gem-pill-send:hover { filter: brightness(1.06); }
      .gem-empty-hint { color: var(--gem-muted); font-size: 13px; line-height: 1.55; padding: 6px 2px; }

      /* Quick Row (Android match) */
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
      }
      .gem-quick-solve-btn:hover { background: var(--gem-glass-bg-hover); border-color: var(--gem-rim-strong); }
      .gem-quick-solve-btn.is-stop {
        border-color: var(--gem-danger-border);
        background: var(--gem-danger-strong);
        color: #ffffff;
      }

      /* Minimized Android-style Floating Pill */
      .gem-mini-bar {
        display: none;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 100%;
        padding: 8px 10px;
      }
      .gem-shell.is-minimized .gem-mini-bar { display: flex; }
      .gem-shell.is-minimized .gem-header,
      .gem-shell.is-minimized .gem-quick-row,
      .gem-shell.is-minimized .gem-model-strip,
      .gem-shell.is-minimized .gem-setup,
      .gem-shell.is-minimized .gem-live,
      .gem-shell.is-minimized .gem-ask-bar {
        display: none !important;
      }
      .gem-shell.is-overlay-open #gem-mini-expand-btn { display: none !important; }
      .gem-shell.is-circling .gem-quick-row,
      .gem-shell.is-circling .gem-model-strip,
      .gem-shell.is-circling .gem-body,
      .gem-shell.is-circling .gem-result-actions {
        display: none !important;
      }
      .gem-shell.is-circling .gem-header { padding: 10px 14px 6px; }
      .gem-shell.is-circling .gem-stage-wrap { min-height: 0; flex: 1 1 auto; }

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
      }
      .gem-mini-circle-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
      .gem-mini-icon-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px; height: 32px;
        border-radius: 999px;
        border: 1px solid var(--gem-glass-border);
        background: var(--gem-glass-bg);
        color: var(--gem-ink);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gem-mini-icon-btn:hover { background: var(--gem-glass-bg-hover); border-color: var(--gem-rim-strong); }
      .gem-mini-icon-btn.danger {
        color: var(--gem-danger-fg);
        border-color: var(--gem-danger-border);
        background: var(--gem-danger-bg);
      }
      .gem-mini-dot {
        position: absolute;
        top: 3px; right: 3px;
        width: 7px; height: 7px;
        border-radius: 50%;
        background: var(--gem-accent);
        box-shadow: 0 0 8px var(--gem-accent);
        display: none;
      }
      .gem-mini-dot.is-solving { animation: gemPulse 1s ease-in-out infinite; }
    `;
    doc.head.appendChild(style);

    // Un-occluded tiny decoder <video> inside the always-visible PiP window as secondary fallback
    const liveDecoderVideo = doc.createElement('video');
    liveDecoderVideo.muted = true;
    liveDecoderVideo.playsInline = true;
    liveDecoderVideo.autoplay = true;
    liveDecoderVideo.setAttribute('aria-hidden', 'true');
    liveDecoderVideo.style.position = 'fixed';
    liveDecoderVideo.style.width = '4px';
    liveDecoderVideo.style.height = '4px';
    liveDecoderVideo.style.opacity = '0.01';
    liveDecoderVideo.style.pointerEvents = 'none';
    liveDecoderVideo.style.bottom = '0';
    liveDecoderVideo.style.right = '0';
    liveDecoderVideo.style.zIndex = '2147483640';
    doc.body.appendChild(liveDecoderVideo);
    pipLiveVideoEl = liveDecoderVideo;

    const shell = doc.createElement('div');
    shell.id = 'gem-shell';
    shell.className = pipMinimized ? 'gem-shell is-minimized' : 'gem-shell';

    // 1. Sleek Android-style Minimized Floating Pill: [✦] Circle Search [◯ Circle] [⌄] [✕]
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
      if (current.overlayOpen) {
        exitCircleToSearchOnly();
        return;
      }
      if (
        !pipMinimized &&
        isPipWindowCompactHeight() &&
        (current.analyzing || current.answer || current.error)
      ) {
        // Fresh user click directly in pipWindow -> guaranteed resizeTo() expand!
        setPipMinimized(false);
        return;
      }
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
      if (current.overlayOpen) {
        exitCircleToSearchOnly();
      }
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

    // 2. Expanded Card Header (Android match: Gemini • Circle to Search | Mini | ✕)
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
    titleEl.textContent = 'Gemini • Circle to Search';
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

    // Quick Action Row (Android match: [◯ Circle] [Solve Screen / Stop Solving])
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
    quickSolveBtn.id = 'gem-quick-solve-btn';
    quickSolveBtn.type = 'button';
    quickSolveBtn.className = 'gem-quick-solve-btn';
    quickSolveBtn.textContent = 'Solve Screen';
    quickSolveBtn.addEventListener('click', () => {
      if (current.analyzing) {
        cancelSolving();
      } else {
        scanNow({ fullScreen: true });
      }
    });

    quickRow.append(quickCircleBtn, quickSolveBtn);

    // Model Slider + Smart Recommendation Strip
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
      'Pick a screen, window, or tab to share. This floating Gemini window stays on top of everything so you can circle any question without switching back.';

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

    // In-PiP fallback Circle-to-Search stage (used only if pop-ups are blocked)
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

    const stageFallbackImg = doc.createElement('img');
    stageFallbackImg.id = 'gem-stage-img';
    stageFallbackImg.className = 'gem-stage-img';
    stageFallbackImg.alt = 'Shared screen capture';
    stageFallbackImg.draggable = false;

    const lassoCanvas = doc.createElement('canvas');
    lassoCanvas.className = 'gem-stage-canvas';

    const stageHint = doc.createElement('div');
    stageHint.id = 'gem-stage-hint';
    stageHint.className = 'gem-stage-hint';
    stageHint.textContent = '✦ Circle or drag over any question, then press Ask';

    stage.append(stageVideo, stageFallbackImg, lassoCanvas, stageHint);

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
    exitCircleBtn.addEventListener('click', () => exitCircleToSearchOnly());

    const clearCropBtn = doc.createElement('button');
    clearCropBtn.id = 'gem-clear-crop-btn';
    clearCropBtn.type = 'button';
    clearCropBtn.className = 'gem-ghost-btn';
    clearCropBtn.textContent = 'Clear';
    clearCropBtn.style.display = 'none';
    clearCropBtn.addEventListener('click', () => clearCropRect());

    const solveFullBtn = doc.createElement('button');
    solveFullBtn.type = 'button';
    solveFullBtn.className = 'gem-solve-full-btn';
    solveFullBtn.textContent = 'Solve Full';
    solveFullBtn.addEventListener('click', () => scanNow({ fullScreen: true }));

    stageBarBtns.append(clearCropBtn, exitCircleBtn, solveFullBtn);
    stageBar.append(stageTip, stageBarBtns);
    stageWrap.append(stage, stageBar);

    // Wire fallback in-PiP lasso drawing
    let drawing = false;
    let trailPoints = [];

    const resizeLassoCanvas = () => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(2, pipWindow?.devicePixelRatio || 1);
      lassoCanvas.width = Math.round(rect.width * dpr);
      lassoCanvas.height = Math.round(rect.height * dpr);
      const ctx = lassoCanvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
        // Ignore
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

      const useImg = stageFallbackImg.style.display === 'block' && stageFallbackImg.naturalWidth > 0;
      const vw = useImg
        ? stageFallbackImg.naturalWidth
        : stageVideo.videoWidth || liveFrameCanvas?.width || rect.width;
      const vh = useImg
        ? stageFallbackImg.naturalHeight
        : stageVideo.videoHeight || liveFrameCanvas?.height || rect.height;
      const fitted = computeContainedRect(rect.width, rect.height, vw, vh);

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

      drawLassoOverlay([], { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 });
      if (useImg) {
        const frame = captureFromSourceElement(stageFallbackImg, { cropRect: norm, rejectBlack: false });
        if (frame) {
          stagedCropFrame = frame;
          lastCircledFrame = frame;
          current.previewDataUrl = frame.dataUrl;
          current.cropRect = norm;
          current.pendingAsk = true;
          current.error = '';
          current.status = 'Area circled — type a question (optional), press Enter or Ask';
          emit();
        }
      } else {
        selectCropRegion(norm, { preferredVideo: stageVideo });
      }
      requestAnimationFrame(() => {
        try {
          askInput.focus();
        } catch {
          // Ignore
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

    // Circled Area Preview Card (Android match)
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

    // Answer Sheet Body (clean plain-text copy)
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

    // Bottom Ask Bar (Android match)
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

    // Escape inside the floating pop-up NEVER closes the pop-up:
    // it exits Circle to Search or collapses back to the minimized pill!
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (current.overlayOpen || pipCircleMode) {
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

    pipWindow.addEventListener('resize', () => {
      resizeLassoCanvas();
      updatePipCompactFitClass();
    });

    pipWindow.addEventListener('pagehide', () => {
      clearTimeout(pipFitCheckTimer);
      pipFitCheckTimer = null;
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

  // ---------------- IN-PAGE MINI POPUP FALLBACK (SAFARI / FIREFOX) ----------------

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
    miniCircleBtn.addEventListener('click', () => triggerCircleFromPopup({ fromPip: false }));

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

    pillBar.append(
      dragGrip,
      miniSparkle,
      miniCircleBtn,
      miniForm,
      miniFloatBtn,
      miniExpandBtn,
      miniCloseBtn
    );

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
    cardCircleBtn.addEventListener('click', () => triggerCircleFromPopup({ fromPip: false }));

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
    cardFloatBtn.style.display = isFloatingWindowSupported() ? 'inline-flex' : 'none';
    cardFloatBtn.addEventListener('click', () => openFloatingWindow());

    const cardCloseBtn = document.createElement('button');
    cardCloseBtn.type = 'button';
    cardCloseBtn.className = 'cts-mini-icon-btn is-danger';
    cardCloseBtn.textContent = '✕';
    cardCloseBtn.addEventListener('click', () => stop());

    cardActions.append(cardCircleBtn, cardCollapseBtn, cardFloatBtn, cardCloseBtn);
    cardHeader.append(cardBrand, cardActions);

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
    onToast?.(
      'Your browser does not support always-on-top Picture-in-Picture windows. Try Chrome, Chromebook, Edge, or Safari desktop.'
    );
  }

  function stop() {
    registerAutoPipActionHandler(false);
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
    },
    syncTheme,
    isSupported: isScreenShareSupported,
    isPipSupported: isFloatingWindowSupported
  };
}
