import {
  AI_MODEL_OPTIONS,
  aiModelChoiceShortLabel,
  effectiveAiModelChoice,
  isModelChoiceAllowed,
  recommendCircleToSearchModel,
  renderFormattedAiText
} from './ai.js?v=77';

const MAX_CAPTURE_WIDTH = 1600;
const PIP_WIDTH = 500;
const PIP_HEIGHT = 720;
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

function createSparkleSvg(doc, size = 20, idSuffix = 'pip') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');

  const defs = doc.createElementNS(ns, 'defs');
  const grad = doc.createElementNS(ns, 'linearGradient');
  grad.setAttribute('id', `gem-grad-${idSuffix}`);
  grad.setAttribute('x1', '0%');
  grad.setAttribute('y1', '0%');
  grad.setAttribute('x2', '100%');
  grad.setAttribute('y2', '100%');

  const stops = [
    ['0%', '#60A5FA'],
    ['50%', '#818CF8'],
    ['100%', '#38BDF8']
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
 * Manages live browser screen sharing via getDisplayMedia() with Circle-to-Search
 * region selection, manual/on-demand solving (no auto-scan), instant Stop Solving,
 * and a spacious Gemini Live / Circle-to-Search always-on-top floating window.
 */
export function createScreenAssistController({
  onStateChange,
  onAnalyzeFrame,
  onSaveAnswerToChat,
  getModelState,
  onSelectModel,
  onToast
}) {
  let stream = null;
  let videoEl = null;
  let captureCanvas = null;
  let captureCtx = null;
  let lastCapturedFrame = null;
  let stagedCropFrame = null;
  let solveGeneration = 0;

  // Document PiP state (Chrome / Edge / Chromebook / Brave / Arc)
  let pipWindow = null;
  let pipVideoEl = null;
  let pipCircleMode = true;
  let pipClearLassoFn = null;
  let lastPipBodySignature = '';

  // Canvas-to-Video PiP fallback state (Safari / Firefox)
  let videoPipCanvas = null;
  let videoPipCtx = null;
  let videoPipEl = null;
  let videoPipStream = null;

  const current = {
    active: false,
    analyzing: false,
    pipOpen: false,
    pipMode: 'none', // 'none' | 'document' | 'video'
    cropRect: null, // null (full screen) | { x, y, w, h } normalized 0..1
    pendingAsk: false, // true after circling an area, waiting for user to optionally type a question & press Ask
    status: 'Idle',
    answer: '',
    error: '',
    previewDataUrl: '',
    fullFrameDataUrl: '',
    lastUsedModel: '',
    updatedAt: 0
  };

  function emit() {
    onStateChange({ ...current });
    syncPipWindow();
  }

  function captureJpegFrame({ cropRect = null } = {}) {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const norm = normalizeCropRect(cropRect);

    const sx = norm ? Math.round(vw * norm.x) : 0;
    const sy = norm ? Math.round(vh * norm.y) : 0;
    const sw = norm ? Math.max(8, Math.round(vw * norm.w)) : vw;
    const sh = norm ? Math.max(8, Math.round(vh * norm.h)) : vh;

    const scale = Math.min(1, MAX_CAPTURE_WIDTH / Math.max(sw, sh));
    const targetW = Math.max(1, Math.round(sw * scale));
    const targetH = Math.max(1, Math.round(sh * scale));

    if (!captureCanvas) {
      captureCanvas = document.createElement('canvas');
      captureCtx = captureCanvas.getContext('2d');
    }
    if (!captureCtx) return null;
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
    captureCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, targetW, targetH);

    const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.88);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const frame = {
      dataUrl,
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg',
      hasCustomRegion: Boolean(norm)
    };
    return frame;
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

  function selectCropRegion(cropRect) {
    if (!current.active) return false;
    const norm = normalizeCropRect(cropRect);
    if (!norm) return false;
    const frame = captureJpegFrame({ cropRect: norm });
    const fullSnap = captureJpegFrame({ cropRect: null });
    if (fullSnap?.dataUrl) {
      current.fullFrameDataUrl = fullSnap.dataUrl;
    }
    stagedCropFrame = frame || null;
    if (frame?.dataUrl) {
      current.previewDataUrl = frame.dataUrl;
    }
    current.cropRect = norm;
    current.pendingAsk = true;
    current.error = '';
    current.status = 'Area circled — add a question (optional) & press Ask';
    emit();
    return true;
  }

  async function scanNow({
    silentIfBusy = false,
    customQuestion = '',
    cropRect = undefined,
    fullScreen = false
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
    const frame =
      (activeCrop && stagedCropFrame) ||
      captureJpegFrame({ cropRect: activeCrop }) ||
      lastCapturedFrame;
    if (!frame) {
      if (!silentIfBusy) onToast?.('Waiting for screen video to be ready…');
      return;
    }

    const fullSnap = captureJpegFrame({ cropRect: null });
    if (fullSnap?.dataUrl) {
      current.fullFrameDataUrl = fullSnap.dataUrl;
    }
    lastCapturedFrame = frame;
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

    // Collapse the big drawing canvas once solving begins so the Gemini answer sheet is spacious
    pipCircleMode = false;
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

  function syncPipModelStrip(doc) {
    if (!doc || !getModelState) return;
    const modelWrap = doc.getElementById('gem-model-strip');
    const pillsRow = doc.getElementById('gem-model-pills');
    const tipRow = doc.getElementById('gem-model-tip');
    const tipText = doc.getElementById('gem-model-tip-text');
    const tipBtn = doc.getElementById('gem-model-tip-btn');
    const askInput = doc.getElementById('gem-ask-input');
    if (!modelWrap || !pillsRow) return;

    const modelState = getModelState() || {};
    const aiAccess = modelState.aiAccess || null;
    const activeChoice = effectiveAiModelChoice(modelState.selectedModel || 'AUTO', aiAccess);
    const activeBuckets = Array.isArray(aiAccess?.activeModelBuckets) ? aiAccess.activeModelBuckets : [];
    const bucketByModel = new Map(activeBuckets.map((b) => [b.model, b]));
    const rec = recommendCircleToSearchModel(activeChoice, aiAccess, askInput?.value || '');

    pillsRow.replaceChildren();
    for (const opt of AI_MODEL_OPTIONS) {
      const allowed = isModelChoiceAllowed(opt.id, aiAccess);
      const isSelected = activeChoice === opt.id;
      const isRecommended = Boolean(rec.isUpgradeTip && rec.recommendedChoice === opt.id && !isSelected);
      const bucket = !aiAccess?.isAdmin ? bucketByModel.get(opt.id) : null;

      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = `gem-model-pill${isSelected ? ' is-selected' : ''}${!allowed ? ' is-locked' : ''}${isRecommended ? ' is-recommended' : ''}`;
      btn.setAttribute('aria-pressed', String(isSelected));
      const prefix = !allowed ? '🔒 ' : isRecommended ? '★ ' : opt.id === 'AUTO' && isSelected ? '✦ ' : '';
      const quotaSuffix = bucket ? ` · ${bucket.remaining}` : '';
      btn.textContent = `${prefix}${opt.label}${quotaSuffix}`;
      btn.title = allowed
        ? `${opt.fullLabel} — ${opt.description}`
        : `Add ${opt.fullLabel} (HK$${opt.priceHkd}/30d) in DueToday`;
      btn.addEventListener('click', () => {
        onSelectModel?.(opt.id);
        syncPipModelStrip(doc);
      });
      pillsRow.appendChild(btn);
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
    pipClearLassoFn?.();
    if (current.active && !current.analyzing) {
      current.status = 'Full screen selected — circle any area or tap Solve Screen';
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

  function teardownStreamOnly() {
    solveGeneration += 1;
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
      videoEl = null;
    }
    if (pipVideoEl) {
      pipVideoEl.srcObject = null;
    }
    lastCapturedFrame = null;
    stagedCropFrame = null;
  }

  async function beginScreenCapture({ fromPip = false, keepFocusOnApp = false } = {}) {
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
        frameRate: { ideal: 10, max: 15 }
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
    if (controller && nextVideoTrack) {
      try {
        const surface = nextVideoTrack.getSettings?.()?.displaySurface;
        if (surface === 'browser' || surface === 'window') {
          controller.setFocusBehavior('no-focus-change');
        }
      } catch {
        // Ignore if browser rejects conditional focus
      }
    }

    teardownStreamOnly();
    stream = nextStream;

    videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.srcObject = stream;

    if (nextVideoTrack) {
      nextVideoTrack.addEventListener('ended', () => {
        if (stream === nextStream) {
          stop();
        }
      });
    }

    current.active = true;
    current.analyzing = false;
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
    current.error = '';
    current.answer = '';
    current.previewDataUrl = '';
    current.fullFrameDataUrl = '';
    current.status = 'Circle any question on screen, then press Ask';
    pipCircleMode = true;
    registerAutoPipActionHandler(true);

    try {
      await videoEl.play();
    } catch {
      // Some browsers resolve frames even without explicit play promise
    }

    attachStreamToPipVideo();
    emit();

    // Capture a crisp full-screen preview snapshot once video frames arrive (for in-tab picker)
    setTimeout(() => {
      if (current.active) {
        refreshFullFrameSnapshot();
      }
    }, 450);

    if (!current.pipOpen && isFloatingWindowSupported()) {
      onToast?.('Live Screen is ready — open the floating popup on top of every tab:', {
        actionLabel: 'Float on Top',
        onAction: () => openFloatingWindow(),
        durationMs: 9000
      });
    }

    return true;
  }

  function attachStreamToPipVideo() {
    if (!pipVideoEl || !stream) return;
    if (pipVideoEl.srcObject !== stream) {
      pipVideoEl.srcObject = stream;
      pipVideoEl.play().catch(() => {});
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

    if (isDocumentPipSupported()) {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.focus();
        await beginScreenCapture({ fromPip: false, keepFocusOnApp: false });
        return;
      }
      const opened = await openDocumentPipWindow();
      if (opened) {
        return;
      }
    }

    await beginScreenCapture({ fromPip: false, keepFocusOnApp: true });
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
    pipCircleMode = true;
    lastPipBodySignature = '';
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

  function renderVideoPipCanvas() {
    if (!videoPipCanvas || !videoPipCtx) return;
    const ctx = videoPipCtx;
    const W = videoPipCanvas.width;
    const H = videoPipCanvas.height;

    // Deep Gemini dark surface + soft top aurora glow
    ctx.fillStyle = '#0d1017';
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, 0, 20, W * 0.5, 0, W * 0.72);
    glow.addColorStop(0, 'rgba(66, 133, 244, 0.28)');
    glow.addColorStop(0.5, 'rgba(129, 140, 248, 0.14)');
    glow.addColorStop(1, 'rgba(13, 16, 23, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 240);

    // Header
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 96, W, 1);

    ctx.fillStyle = '#60a5fa';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillText('✦', 30, 56);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('Gemini Live', 66, 54);

    ctx.fillStyle = '#94a3b8';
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
        ctx.fillStyle = '#fca5a5';
        ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      } else if (item.isAnswer) {
        ctx.fillStyle = '#86efac';
        ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      } else if (item.isHeading) {
        ctx.fillStyle = '#93c5fd';
        ctx.font = '700 25px system-ui, -apple-system, sans-serif';
      } else if (!current.answer) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '500 23px system-ui, -apple-system, sans-serif';
      }
      ctx.fillText(item.text, padX, y);
      y += item.isAnswer ? 38 : 34;
    }

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, H - 46, W, 1);
    ctx.fillStyle = '#64748b';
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
    const cropChipBar = doc.getElementById('gem-crop-chip-bar');
    const cropThumb = doc.getElementById('gem-crop-thumb');
    const cropLabel = doc.getElementById('gem-crop-label');
    const switchBtn = doc.getElementById('gem-switch-btn');
    const endBtn = doc.getElementById('gem-end-btn');
    const statusText = doc.getElementById('gem-status-text');
    const stopSolveBanner = doc.getElementById('gem-solving-banner');
    const bodyEl = doc.getElementById('gem-body');
    const resultActions = doc.getElementById('gem-result-actions');
    const saveBtn = doc.getElementById('gem-save-btn');
    const askBar = doc.getElementById('gem-ask-bar');
    const askInput = doc.getElementById('gem-ask-input');
    const circleToggleBtn = doc.getElementById('gem-circle-toggle-btn');
    const primaryActionBtn = doc.getElementById('gem-primary-action-btn');

    if (shell) {
      shell.classList.toggle('is-solving', Boolean(current.analyzing));
    }
    if (switchBtn) switchBtn.style.display = current.active ? 'inline-flex' : 'none';
    if (endBtn) endBtn.style.display = current.active ? 'inline-flex' : 'none';
    if (setupView) setupView.style.display = current.active ? 'none' : 'flex';
    if (liveView) liveView.style.display = current.active ? 'flex' : 'none';
    if (askBar) askBar.style.display = current.active ? 'flex' : 'none';

    syncPipModelStrip(doc);

    const showFullStage = current.active && (pipCircleMode || (!current.answer && !current.analyzing && !current.error));
    if (stageWrap) {
      stageWrap.style.display = showFullStage ? 'flex' : 'none';
    }
    if (cropChipBar) {
      cropChipBar.style.display = current.active && !showFullStage ? 'flex' : 'none';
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
    const stageHintEl = doc.getElementById('gem-stage-hint');
    const clearCropBtn = doc.getElementById('gem-clear-crop-btn');
    const isPendingCircle = Boolean(current.pendingAsk && current.cropRect);

    if (stageHintEl) {
      stageHintEl.textContent = isPendingCircle
        ? '✦ Area circled — type a question below (optional) & press Ask'
        : '✦ Circle or drag over any question, then press Ask';
    }
    if (clearCropBtn) {
      clearCropBtn.style.display = isPendingCircle ? 'inline-flex' : 'none';
    }
    if (askInput) {
      askInput.placeholder = isPendingCircle
        ? 'Add a question for this area (optional), or press Ask…'
        : 'Ask Gemini anything about this screen…';
    }
    if (statusText) {
      statusText.textContent = current.status || 'Ready — circle anything, then press Ask';
    }
    if (stopSolveBanner) {
      stopSolveBanner.style.display = current.analyzing ? 'flex' : 'none';
    }
    if (circleToggleBtn) {
      circleToggleBtn.classList.toggle('is-active', showFullStage);
    }

    if (primaryActionBtn) {
      if (current.analyzing) {
        primaryActionBtn.textContent = 'Stop';
        primaryActionBtn.className = 'gem-pill-send is-stop';
        primaryActionBtn.title = 'Stop solving';
      } else {
        const hasText = Boolean(askInput && askInput.value.trim());
        const showAsk = hasText || isPendingCircle;
        primaryActionBtn.textContent = showAsk ? 'Ask' : 'Solve';
        primaryActionBtn.className = isPendingCircle ? 'gem-pill-send is-ready' : 'gem-pill-send';
        primaryActionBtn.title = isPendingCircle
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
        }
      }
    }
  }

  async function openDocumentPipWindow() {
    if (!isDocumentPipSupported()) return false;
    if (pipWindow && !pipWindow.closed) {
      pipWindow.focus();
      return true;
    }
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({
        width: PIP_WIDTH,
        height: PIP_HEIGHT,
        preferInitialWindowPlacement: true
      });
    } catch (err) {
      onToast?.(err?.message || 'Could not open floating Gemini Live window.');
      return false;
    }

    pipCircleMode = !current.answer;
    lastPipBodySignature = '';

    const doc = pipWindow.document;
    doc.title = 'Gemini Live — Circle to Search';
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      html, body { height: 100%; margin: 0; padding: 0; }
      body {
        font-family: "Google Sans", "DM Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0d1017;
        color: #f1f5f9;
        overflow: hidden;
        user-select: none;
      }
      .gem-shell {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100vh;
        width: 100%;
        background:
          radial-gradient(120% 42% at 50% -10%, rgba(66, 133, 244, 0.28), rgba(129, 140, 248, 0.14) 42%, rgba(13, 16, 23, 0) 76%),
          #0d1017;
        overflow: hidden;
      }
      .gem-shell::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, #4285f4, #818cf8, #38bdf8, #4285f4);
        background-size: 220% 100%;
        opacity: 0.9;
        z-index: 4;
      }
      .gem-shell.is-solving::before {
        height: 3.5px;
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
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: rgba(66, 133, 244, 0.14);
        border: 1px solid rgba(129, 140, 248, 0.35);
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
        letter-spacing: -0.01em;
        color: #f8fafc;
      }
      .gem-tag {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #bae6fd;
        background: linear-gradient(135deg, rgba(66,133,244,0.24), rgba(129,140,248,0.24));
        border: 1px solid rgba(147, 197, 253, 0.34);
        border-radius: 999px;
        padding: 2px 8px;
      }
      .gem-status {
        font-size: 12px;
        color: #94a3b8;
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
        border: 1px solid rgba(255,255,255,0.13);
        background: rgba(255,255,255,0.06);
        color: #e2e8f0;
        border-radius: 999px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .gem-ghost-btn:hover { background: rgba(255,255,255,0.12); border-color: rgba(147,197,253,0.4); }
      .gem-ghost-btn.danger {
        color: #fecaca;
        border-color: rgba(248, 113, 113, 0.35);
        background: rgba(239, 68, 68, 0.14);
      }
      .gem-ghost-btn.danger:hover { background: rgba(239, 68, 68, 0.26); }

      /* Compact Model Chooser + Smart Recommendation inside Circle to Search */
      .gem-model-strip {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 0 14px 8px;
        flex-shrink: 0;
      }
      .gem-model-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .gem-model-pills::-webkit-scrollbar { display: none; }
      .gem-model-pill {
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05);
        color: #cbd5e1;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      .gem-model-pill:hover {
        background: rgba(255, 255, 255, 0.11);
        border-color: rgba(147, 197, 253, 0.42);
      }
      .gem-model-pill.is-selected {
        background: linear-gradient(135deg, #2563eb, #4f46e5);
        border-color: rgba(147, 197, 253, 0.85);
        color: #ffffff;
        box-shadow: 0 3px 12px rgba(37, 99, 235, 0.35);
      }
      .gem-model-pill.is-recommended {
        background: rgba(14, 165, 233, 0.22);
        border-color: rgba(56, 189, 248, 0.65);
        color: #bae6fd;
      }
      .gem-model-pill.is-locked {
        opacity: 0.62;
        color: #94a3b8;
      }
      .gem-model-tip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 10px;
        border-radius: 12px;
        background: rgba(99, 102, 241, 0.12);
        border: 1px solid rgba(129, 140, 248, 0.28);
        font-size: 11.5px;
        line-height: 1.35;
        color: #dbeafe;
      }
      .gem-model-tip.is-upgrade {
        background: rgba(14, 165, 233, 0.16);
        border-color: rgba(56, 189, 248, 0.45);
      }
      .gem-model-tip-btn {
        border: none;
        background: linear-gradient(135deg, #2563eb, #0284c7);
        color: #ffffff;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .gem-model-tip-btn:hover { filter: brightness(1.1); }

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
        width: 72px;
        height: 72px;
        border-radius: 24px;
        background: radial-gradient(circle at 30% 30%, rgba(96, 165, 250, 0.32), rgba(129, 140, 248, 0.16) 60%, rgba(15, 23, 42, 0.9));
        border: 1px solid rgba(147, 197, 253, 0.36);
        box-shadow: 0 12px 36px rgba(59, 130, 246, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .gem-setup h2 {
        margin: 0;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #f8fafc;
      }
      .gem-setup p {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.55;
        color: #94a3b8;
        max-width: 340px;
      }
      .gem-setup-cta {
        border: none;
        background: linear-gradient(135deg, #3b82f6, #6366f1 55%, #0ea5e9);
        color: #ffffff;
        border-radius: 999px;
        padding: 13px 26px;
        font-size: 14.5px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 10px 28px rgba(59, 130, 246, 0.42);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .gem-setup-cta:hover { filter: brightness(1.08); transform: translateY(-1px); }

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
        border-radius: 20px;
        overflow: hidden;
        background: #07090e;
        border: 1.5px solid rgba(96, 165, 250, 0.42);
        box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.18), 0 14px 34px rgba(0, 0, 0, 0.45);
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
        background: rgba(13, 16, 23, 0.84);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(147, 197, 253, 0.38);
        color: #f8fafc;
        font-size: 12.5px;
        font-weight: 600;
        white-space: nowrap;
        box-shadow: 0 6px 20px rgba(0,0,0,0.4);
      }
      .gem-stage-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .gem-stage-tip {
        font-size: 12px;
        color: #94a3b8;
      }
      .gem-solve-full-btn {
        border: 1px solid rgba(147, 197, 253, 0.35);
        background: rgba(59, 130, 246, 0.18);
        color: #dbeafe;
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .gem-solve-full-btn:hover { background: rgba(59, 130, 246, 0.3); }

      /* Compact Circled Area Chip (shown once answer sheet is visible) */
      .gem-crop-chip-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 16px;
        background: rgba(255,255,255,0.045);
        border: 1px solid rgba(255,255,255,0.1);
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
        border: 1px solid rgba(147,197,253,0.35);
        background: #07090e;
        flex-shrink: 0;
      }
      .gem-crop-label {
        font-size: 12.5px;
        font-weight: 700;
        color: #e2e8f0;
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
        border-radius: 16px;
        background: linear-gradient(135deg, rgba(66,133,244,0.18), rgba(129,140,248,0.16));
        border: 1px solid rgba(147, 197, 253, 0.35);
        flex-shrink: 0;
      }
      .gem-solving-label {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
        color: #dbeafe;
      }
      .gem-stop-solve-btn {
        border: 1px solid rgba(248, 113, 113, 0.55);
        background: rgba(220, 38, 38, 0.24);
        color: #fecaca;
        border-radius: 999px;
        padding: 6px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .gem-stop-solve-btn:hover { background: rgba(220, 38, 38, 0.4); }

      /* Answer Sheet */
      .gem-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 14px 16px;
        border-radius: 20px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.09);
        font-size: 14.5px;
        line-height: 1.62;
        color: #eef2ff;
        user-select: text;
      }
      .gem-body p { margin: 0 0 10px; }
      .gem-body ul, .gem-body ol { margin: 4px 0 10px; padding-left: 20px; }
      .gem-body li { margin-bottom: 5px; }
      .gem-answer-highlight {
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(59, 130, 246, 0.14));
        border: 1px solid rgba(52, 211, 153, 0.36);
        border-radius: 13px;
        padding: 9px 12px;
        font-weight: 600;
        color: #ecfdf5;
        list-style-position: inside;
      }
      .gem-check-badge {
        user-select: none;
        -webkit-user-select: none;
      }
      .gem-question-line {
        color: #cbd5e1;
        font-weight: 600;
        margin-bottom: 4px;
      }
      .ai-md-heading { font-weight: 700; margin: 12px 0 6px; color: #93c5fd; font-size: 14.5px; }
      .ai-md-code { background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 6px; font-family: ui-monospace, monospace; font-size: 13px; }
      .gem-error-card {
        padding: 12px 14px;
        border-radius: 14px;
        background: rgba(239, 68, 68, 0.14);
        border: 1px solid rgba(248, 113, 113, 0.35);
        color: #fecaca;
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
        background: linear-gradient(90deg, rgba(255,255,255,0.06), rgba(147,197,253,0.22), rgba(255,255,255,0.06));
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

      /* Floating Gemini / Circle-to-Search Bottom Pill Bar */
      .gem-ask-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 14px 14px;
        padding: 7px 8px 7px 9px;
        border-radius: 999px;
        background: #161c29;
        border: 1.5px solid rgba(147, 197, 253, 0.28);
        box-shadow: 0 8px 26px rgba(0, 0, 0, 0.42);
        flex-shrink: 0;
      }
      .gem-ask-bar:focus-within {
        border-color: #60a5fa;
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2), 0 8px 26px rgba(0, 0, 0, 0.42);
      }
      .gem-circle-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border: 1px solid rgba(147, 197, 253, 0.3);
        background: rgba(59, 130, 246, 0.16);
        color: #dbeafe;
        border-radius: 999px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gem-circle-pill.is-active, .gem-circle-pill:hover {
        background: rgba(59, 130, 246, 0.32);
        border-color: #60a5fa;
      }
      .gem-ask-input {
        flex: 1;
        min-width: 0;
        border: none;
        background: transparent;
        color: #f8fafc;
        font-size: 13.5px;
        outline: none;
        padding: 4px 4px;
      }
      .gem-ask-input::placeholder { color: #64748b; }
      .gem-pill-send {
        border: none;
        background: linear-gradient(135deg, #3b82f6, #6366f1);
        color: #ffffff;
        border-radius: 999px;
        padding: 8px 16px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gem-pill-send.is-ready {
        background: linear-gradient(135deg, #2563eb, #6366f1 55%, #0ea5e9);
        box-shadow: 0 0 0 3px rgba(96, 165, 250, 0.3), 0 6px 18px rgba(59, 130, 246, 0.45);
      }
      .gem-pill-send.is-stop {
        background: linear-gradient(135deg, #dc2626, #ef4444);
      }
      .gem-pill-send:hover { filter: brightness(1.08); }
    `;
    doc.head.appendChild(style);

    const shell = doc.createElement('div');
    shell.id = 'gem-shell';
    shell.className = 'gem-shell';

    // Header
    const header = doc.createElement('div');
    header.className = 'gem-header';

    const brand = doc.createElement('div');
    brand.className = 'gem-brand';

    const sparkleWrap = doc.createElement('div');
    sparkleWrap.className = 'gem-sparkle-wrap';
    sparkleWrap.appendChild(createSparkleSvg(doc, 18, 'hdr'));

    const titleCol = doc.createElement('div');
    titleCol.className = 'gem-title-col';

    const titleRow = doc.createElement('div');
    titleRow.className = 'gem-title-row';
    const titleEl = doc.createElement('span');
    titleEl.className = 'gem-title';
    titleEl.textContent = 'Gemini';
    const tagEl = doc.createElement('span');
    tagEl.className = 'gem-tag';
    tagEl.textContent = 'Circle to Search';
    titleRow.append(titleEl, tagEl);

    const statusText = doc.createElement('div');
    statusText.id = 'gem-status-text';
    statusText.className = 'gem-status';
    statusText.textContent = 'Stays on top of every tab & app';

    titleCol.append(titleRow, statusText);
    brand.append(sparkleWrap, titleCol);

    const headerActions = doc.createElement('div');
    headerActions.className = 'gem-header-actions';

    const switchBtn = doc.createElement('button');
    switchBtn.id = 'gem-switch-btn';
    switchBtn.type = 'button';
    switchBtn.className = 'gem-ghost-btn';
    switchBtn.textContent = 'Switch';
    switchBtn.title = 'Share a different tab, window, or screen';
    switchBtn.addEventListener('click', () => {
      beginScreenCapture({ fromPip: true, keepFocusOnApp: false });
    });

    const endBtn = doc.createElement('button');
    endBtn.id = 'gem-end-btn';
    endBtn.type = 'button';
    endBtn.className = 'gem-ghost-btn danger';
    endBtn.textContent = 'End';
    endBtn.title = 'Stop screen sharing';
    endBtn.addEventListener('click', () => stop());

    headerActions.append(switchBtn, endBtn);
    header.append(brand, headerActions);

    // Compact Model Selector + Smart Recommendation Strip (always visible in Circle to Search)
    const modelStrip = doc.createElement('div');
    modelStrip.id = 'gem-model-strip';
    modelStrip.className = 'gem-model-strip';

    const modelPillsRow = doc.createElement('div');
    modelPillsRow.id = 'gem-model-pills';
    modelPillsRow.className = 'gem-model-pills';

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
    heroOrb.appendChild(createSparkleSvg(doc, 38, 'hero'));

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
      beginScreenCapture({ fromPip: true, keepFocusOnApp: false });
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
    solveFullBtn.textContent = 'Solve Full Screen';
    solveFullBtn.addEventListener('click', () => {
      scanNow({ fullScreen: true });
    });

    stageBarBtns.append(clearCropBtn, solveFullBtn);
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
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (finalBox) {
        ctx.fillStyle = 'rgba(5, 8, 15, 0.56)';
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.clearRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h);

        const grad = ctx.createLinearGradient(
          finalBox.x,
          finalBox.y,
          finalBox.x + finalBox.w,
          finalBox.y + finalBox.h
        );
        grad.addColorStop(0, '#60a5fa');
        grad.addColorStop(0.5, '#818cf8');
        grad.addColorStop(1, '#38bdf8');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = 'rgba(96, 165, 250, 0.8)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.roundRect(finalBox.x, finalBox.y, finalBox.w, finalBox.h, 12);
        ctx.stroke();
        ctx.shadowBlur = 0;
        return;
      }

      if (points.length < 2) return;
      const grad = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      grad.addColorStop(0, '#60a5fa');
      grad.addColorStop(0.5, '#a78bfa');
      grad.addColorStop(1, '#38bdf8');

      // Outer Gemini glow
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7;
      ctx.shadowColor = 'rgba(96, 165, 250, 0.9)';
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

      const vw = videoEl?.videoWidth || rect.width;
      const vh = videoEl?.videoHeight || rect.height;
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

      // Keep the glowing Gemini lock-in frame highlighted and wait until the student presses Ask
      drawLassoOverlay([], { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 });
      selectCropRegion(norm);
      requestAnimationFrame(() => {
        try {
          askInput.focus();
        } catch {
          // Ignore focus errors
        }
      });
    };

    pipClearLassoFn = () => drawLassoOverlay([]);

    stage.addEventListener('pointerup', finishLasso);
    stage.addEventListener('pointercancel', () => {
      drawing = false;
      stageHint.style.opacity = '1';
      drawLassoOverlay([]);
    });

    // Compact Circled Area Bar
    const cropChipBar = doc.createElement('div');
    cropChipBar.id = 'gem-crop-chip-bar';
    cropChipBar.className = 'gem-crop-chip-bar';

    const cropMeta = doc.createElement('div');
    cropMeta.className = 'gem-crop-meta';
    const cropThumb = doc.createElement('img');
    cropThumb.id = 'gem-crop-thumb';
    cropThumb.className = 'gem-crop-thumb';
    cropThumb.alt = 'Captured screen area';
    const cropLabel = doc.createElement('span');
    cropLabel.id = 'gem-crop-label';
    cropLabel.className = 'gem-crop-label';
    cropMeta.append(cropThumb, cropLabel);

    const cropBtns = doc.createElement('div');
    cropBtns.className = 'gem-crop-btns';

    const circleAgainBtn = doc.createElement('button');
    circleAgainBtn.type = 'button';
    circleAgainBtn.className = 'gem-solve-full-btn';
    circleAgainBtn.textContent = 'Circle Area';
    circleAgainBtn.addEventListener('click', () => {
      pipCircleMode = true;
      syncPipWindow();
      setTimeout(resizeLassoCanvas, 30);
    });

    const fullAgainBtn = doc.createElement('button');
    fullAgainBtn.type = 'button';
    fullAgainBtn.className = 'gem-ghost-btn';
    fullAgainBtn.textContent = 'Full Screen';
    fullAgainBtn.addEventListener('click', () => {
      scanNow({ fullScreen: true });
    });

    cropBtns.append(circleAgainBtn, fullAgainBtn);
    cropChipBar.append(cropMeta, cropBtns);

    // Solving Banner with Stop Solving button
    const solvingBanner = doc.createElement('div');
    solvingBanner.id = 'gem-solving-banner';
    solvingBanner.className = 'gem-solving-banner';

    const solvingLabel = doc.createElement('div');
    solvingLabel.className = 'gem-solving-label';
    solvingLabel.appendChild(createSparkleSvg(doc, 16, 'solve'));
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

    // Bottom Floating Gemini / Circle-to-Search Pill Bar
    const askBar = doc.createElement('form');
    askBar.id = 'gem-ask-bar';
    askBar.className = 'gem-ask-bar';

    const circleToggleBtn = doc.createElement('button');
    circleToggleBtn.id = 'gem-circle-toggle-btn';
    circleToggleBtn.type = 'button';
    circleToggleBtn.className = 'gem-circle-pill';
    circleToggleBtn.textContent = '◯ Circle';
    circleToggleBtn.title = 'Circle any part of your screen to solve';
    circleToggleBtn.addEventListener('click', () => {
      pipCircleMode = !pipCircleMode;
      syncPipWindow();
      if (pipCircleMode) {
        setTimeout(resizeLassoCanvas, 30);
      }
    });

    const askInput = doc.createElement('input');
    askInput.id = 'gem-ask-input';
    askInput.type = 'text';
    askInput.className = 'gem-ask-input';
    askInput.placeholder = 'Ask Gemini anything about this screen…';
    askInput.setAttribute('aria-label', 'Ask Gemini anything about this screen');
    askInput.addEventListener('input', () => {
      if (!current.analyzing) {
        const showAsk = Boolean(askInput.value.trim()) || Boolean(current.pendingAsk && current.cropRect);
        primaryActionBtn.textContent = showAsk ? 'Ask' : 'Solve';
      }
      syncPipModelStrip(doc);
    });

    const primaryActionBtn = doc.createElement('button');
    primaryActionBtn.id = 'gem-primary-action-btn';
    primaryActionBtn.type = 'submit';
    primaryActionBtn.className = 'gem-pill-send';
    primaryActionBtn.textContent = 'Solve';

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
        fullScreen: !current.cropRect
      });
    });

    askBar.append(circleToggleBtn, askInput, primaryActionBtn);

    shell.append(header, modelStrip, setupView, liveView, askBar);
    doc.body.appendChild(shell);

    pipWindow.addEventListener('resize', resizeLassoCanvas);
    pipWindow.addEventListener('pagehide', () => {
      pipWindow = null;
      pipVideoEl = null;
      pipCircleMode = true;
      pipClearLassoFn = null;
      lastPipBodySignature = '';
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

  async function openFloatingWindow() {
    if (isDocumentPipSupported()) {
      await openDocumentPipWindow();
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
    teardownStreamOnly();
    current.active = false;
    current.analyzing = false;
    current.cropRect = null;
    current.pendingAsk = false;
    stagedCropFrame = null;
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
    switchScreen: () => beginScreenCapture({ fromPip: false, keepFocusOnApp: !current.pipOpen }),
    openFloatingWindow,
    syncModelState: () => syncPipWindow(),
    isSupported: isScreenShareSupported,
    isPipSupported: isFloatingWindowSupported
  };
}
