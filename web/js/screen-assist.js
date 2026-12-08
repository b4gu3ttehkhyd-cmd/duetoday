import { renderFormattedAiText } from './ai.js?v=39';

const WATCH_INTERVAL_MS = 2500;
const MIN_AUTO_SCAN_COOLDOWN_MS = 4500;
const CHANGE_DIFF_THRESHOLD = 9.5;
const MAX_CAPTURE_WIDTH = 1440;
const DIFF_W = 32;
const DIFF_H = 18;
const PIP_WIDTH = 410;
const PIP_HEIGHT = 530;
const PIP_MIN_HEIGHT = 112;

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

/**
 * Manages live browser screen sharing via getDisplayMedia(), smart pixel-diff
 * change detection so Gemini automatically solves new screens without spamming,
 * and an always-on-top floating window via Document Picture-in-Picture (Chrome/Edge)
 * or Canvas-to-Video Picture-in-Picture fallback (Safari/Firefox) so answers stay
 * hovering above every tab and desktop app.
 */
export function createScreenAssistController({
  onStateChange,
  onAnalyzeFrame,
  onSaveAnswerToChat,
  onToast
}) {
  let stream = null;
  let videoEl = null;
  let watchTimer = null;
  let diffCanvas = null;
  let diffCtx = null;
  let captureCanvas = null;
  let captureCtx = null;
  let lastAnalyzedLuma = null;
  let lastObservedLuma = null;
  let lastScanCompletedAt = 0;
  let lastCapturedFrame = null;

  // Document PiP state (Chrome / Edge / Brave / Arc / Opera)
  let pipWindow = null;
  let pipMinimized = false;
  let lastPipBodySignature = '';

  // Canvas-to-Video PiP fallback state (Safari / Firefox)
  let videoPipCanvas = null;
  let videoPipCtx = null;
  let videoPipEl = null;
  let videoPipStream = null;

  const current = {
    active: false,
    autoSolve: true,
    analyzing: false,
    pipOpen: false,
    pipMode: 'none', // 'none' | 'document' | 'video'
    status: 'Idle',
    answer: '',
    error: '',
    previewDataUrl: '',
    updatedAt: 0
  };

  function emit() {
    onStateChange({ ...current });
    syncPipWindow();
  }

  function computeFrameLuma() {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    if (!diffCanvas) {
      diffCanvas = document.createElement('canvas');
      diffCanvas.width = DIFF_W;
      diffCanvas.height = DIFF_H;
      diffCtx = diffCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!diffCtx) return null;
    diffCtx.drawImage(videoEl, 0, 0, DIFF_W, DIFF_H);
    const pixels = diffCtx.getImageData(0, 0, DIFF_W, DIFF_H).data;
    const luma = new Uint8Array(DIFF_W * DIFF_H);
    for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
      luma[j] = (pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8;
    }
    return luma;
  }

  function meanAbsDiff(a, b) {
    if (!a || !b || a.length !== b.length) return 255;
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
      sum += Math.abs(a[i] - b[i]);
    }
    return sum / a.length;
  }

  function captureJpegFrame() {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.min(1, MAX_CAPTURE_WIDTH / Math.max(vw, vh));
    const targetW = Math.max(1, Math.round(vw * scale));
    const targetH = Math.max(1, Math.round(vh * scale));

    if (!captureCanvas) {
      captureCanvas = document.createElement('canvas');
      captureCtx = captureCanvas.getContext('2d');
    }
    if (!captureCtx) return null;
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
    captureCtx.drawImage(videoEl, 0, 0, targetW, targetH);

    const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.82);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const frame = {
      dataUrl,
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg'
    };
    lastCapturedFrame = frame;
    return frame;
  }

  async function scanNow({ silentIfBusy = false, customQuestion = '' } = {}) {
    if (!current.active) return;
    if (current.analyzing) {
      if (!silentIfBusy) onToast?.('Still solving the current screen…');
      return;
    }
    const frame = captureJpegFrame() || lastCapturedFrame;
    const luma = computeFrameLuma();
    if (!frame) {
      if (!silentIfBusy) onToast?.('Waiting for screen video to be ready…');
      return;
    }

    const question = String(customQuestion || '').trim();
    current.analyzing = true;
    current.error = '';
    current.status = question ? 'Answering your question…' : 'Reading screen & solving…';
    current.previewDataUrl = frame.dataUrl;
    if (luma) {
      lastAnalyzedLuma = luma;
      lastObservedLuma = luma;
    }
    emit();

    try {
      const answer = await onAnalyzeFrame({
        base64: frame.base64,
        mimeType: frame.mimeType,
        customQuestion: question
      });
      if (!current.active) return;
      current.answer = answer;
      current.error = '';
      current.updatedAt = Date.now();
      current.status = current.autoSolve ? 'Watching for changes…' : 'Paused (tap Scan Now)';
    } catch (err) {
      if (!current.active) return;
      current.error = err?.message || 'Could not analyze screen right now.';
      current.status = 'Scan error — tap Scan Now to retry';
    } finally {
      lastScanCompletedAt = Date.now();
      current.analyzing = false;
      emit();
    }
  }

  function tickWatchLoop() {
    if (!current.active || !current.autoSolve || current.analyzing) return;
    if (Date.now() - lastScanCompletedAt < MIN_AUTO_SCAN_COOLDOWN_MS) return;

    const luma = computeFrameLuma();
    if (!luma) return;

    if (!lastAnalyzedLuma) {
      scanNow({ silentIfBusy: true });
      return;
    }

    const diffFromAnalyzed = meanAbsDiff(luma, lastAnalyzedLuma);
    const diffFromPrevTick = lastObservedLuma ? meanAbsDiff(luma, lastObservedLuma) : 0;
    lastObservedLuma = luma;

    // Trigger when the screen changed meaningfully from what we solved, and has mostly settled (not mid-scroll)
    if (diffFromAnalyzed >= CHANGE_DIFF_THRESHOLD && diffFromPrevTick < 14) {
      scanNow({ silentIfBusy: true });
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
      // enterpictureinpicture action is not supported in all browsers
    }
  }

  function teardownStreamOnly() {
    if (watchTimer) {
      clearInterval(watchTimer);
      watchTimer = null;
    }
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
    lastAnalyzedLuma = null;
    lastObservedLuma = null;
    lastCapturedFrame = null;
  }

  async function beginScreenCapture({ fromPip = false, keepFocusOnApp = false } = {}) {
    if (!isScreenShareSupported()) {
      onToast?.('Live screen sharing works on desktop browsers (Chrome, Edge, Safari, Firefox) and the Android app.');
      return false;
    }

    // Prefer opener navigator.mediaDevices so stream survives if PiP is closed and reopened.
    // Chrome propagates user activation from the Document PiP window back to the opener;
    // if not active on opener, fall back to pipWindow.navigator.mediaDevices.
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
        frameRate: { ideal: 2, max: 5 }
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

    // Replace any previous capture only after the user picked the new screen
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

    lastAnalyzedLuma = null;
    lastObservedLuma = null;
    lastScanCompletedAt = 0;

    current.active = true;
    current.analyzing = false;
    current.error = '';
    current.answer = '';
    current.previewDataUrl = '';
    current.status = 'Starting live screen…';
    registerAutoPipActionHandler(true);
    emit();

    try {
      await videoEl.play();
    } catch {
      // Some browsers resolve frames even without explicit play promise
    }

    watchTimer = setInterval(tickWatchLoop, WATCH_INTERVAL_MS);
    setTimeout(() => {
      if (current.active && !current.analyzing && !lastAnalyzedLuma) {
        scanNow({ silentIfBusy: true });
      }
    }, 650);

    // On browsers where PiP wasn't pre-opened (e.g. Safari/Firefox), offer a 1-click toast to pop out on top
    if (!current.pipOpen && isFloatingWindowSupported()) {
      onToast?.('Live Screen is watching — float it on top of every tab & app:', {
        actionLabel: 'Float on Top',
        onAction: () => openFloatingWindow(),
        durationMs: 9000
      });
    }

    return true;
  }

  /**
   * Starts Live Screen. On Chromium laptops (Chrome/Edge/Brave/Arc), opens the
   * always-on-top floating Document PiP window IMMEDIATELY so the user picks their
   * tab/window right from the floating window and never has to switch back to DueToday.
   */
  async function start() {
    if (current.active) {
      stop();
      return;
    }
    if (!isScreenShareSupported()) {
      onToast?.('Live screen sharing works on desktop browsers (Chrome, Edge, Safari, Firefox) and the Android app.');
      return;
    }

    if (isDocumentPipSupported()) {
      // If the floating window is already open waiting for a screen pick, start capture directly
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

    // Fallback (Safari / Firefox / PiP blocked): start capture while keeping focus on DueToday
    // so the user can immediately click "Float on Top" (Video PiP).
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
    pipMinimized = false;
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

  function closePipWindow() {
    const wasOpen = current.pipOpen;
    closeDocumentPipWindow();
    closeVideoPipWindow();
    if (wasOpen) {
      emit();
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

    // Background
    ctx.fillStyle = '#111622';
    ctx.fillRect(0, 0, W, H);

    // Header bar
    ctx.fillStyle = '#1a2234';
    ctx.fillRect(0, 0, W, 92);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(0, 91, W, 1);

    // Live dot
    ctx.beginPath();
    ctx.arc(36, 46, 9, 0, Math.PI * 2);
    ctx.fillStyle = current.analyzing ? '#60a5fa' : '#34d399';
    ctx.fill();

    // Header title
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('DueToday Gemini Live', 60, 44);

    // Status subtitle
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(current.status || 'Watching screen…', 60, 74);

    // Body text
    const padX = 32;
    const maxW = W - padX * 2;
    let y = 136;

    const bodyText = current.error
      ? `Error: ${current.error}`
      : current.answer
        ? current.answer
        : current.analyzing
          ? 'Reading your screen and solving…'
          : 'Switch to your assignment or worksheet — answers appear here automatically.';

    ctx.font = '500 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const lines = wrapCanvasText(ctx, bodyText, maxW);
    for (const item of lines) {
      if (y > H - 40) break;
      if (item.blank) {
        y += 14;
        continue;
      }
      if (current.error) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = '600 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else if (item.isAnswer) {
        ctx.fillStyle = '#86efac';
        ctx.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else if (item.isHeading) {
        ctx.fillStyle = '#93c5fd';
        ctx.font = '700 25px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else if (!current.answer) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '500 23px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      }
      ctx.fillText(item.text, padX, y);
      y += item.isAnswer ? 36 : 33;
    }

    // Footer hint
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, H - 46, W, 1);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Always on top • Auto-updates when your screen changes', padX, H - 17);
  }

  async function openVideoPipWindow() {
    if (!isVideoPipSupported()) return false;
    if (current.pipMode === 'video' && current.pipOpen) return true;

    try {
      if (!videoPipCanvas) {
        videoPipCanvas = document.createElement('canvas');
        videoPipCanvas.width = 760;
        videoPipCanvas.height = 900;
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

  function syncPipWindow() {
    if (current.pipMode === 'video') {
      renderVideoPipCanvas();
      return;
    }
    if (!pipWindow || pipWindow.closed) {
      if (current.pipOpen && current.pipMode === 'document') {
        pipWindow = null;
        current.pipOpen = false;
        current.pipMode = 'none';
      }
      return;
    }

    const doc = pipWindow.document;
    const setupView = doc.getElementById('pip-setup-view');
    const liveView = doc.getElementById('pip-live-view');
    const dotEl = doc.getElementById('pip-dot');
    const statusEl = doc.getElementById('pip-status');
    const autoBtn = doc.getElementById('pip-auto');
    const scanBtn = doc.getElementById('pip-scan');
    const saveBtn = doc.getElementById('pip-save');
    const stopBtn = doc.getElementById('pip-stop');
    const minBtn = doc.getElementById('pip-min');
    const bodyEl = doc.getElementById('pip-body');
    const askBar = doc.getElementById('pip-ask-bar');
    const askInput = doc.getElementById('pip-ask-input');
    const askBtn = doc.getElementById('pip-ask-btn');

    if (dotEl) {
      dotEl.className = current.active
        ? current.analyzing
          ? 'pip-dot pip-dot-busy'
          : 'pip-dot'
        : 'pip-dot pip-dot-idle';
    }
    if (stopBtn) {
      stopBtn.style.display = current.active ? 'inline-flex' : 'none';
    }
    if (minBtn) {
      minBtn.textContent = pipMinimized ? 'Expand' : 'Mini';
      minBtn.title = pipMinimized ? 'Expand floating answers' : 'Minimize to compact bar';
    }

    if (setupView) {
      setupView.style.display = !current.active && !pipMinimized ? 'flex' : 'none';
    }
    if (liveView) {
      liveView.style.display = current.active ? 'flex' : 'none';
    }

    if (statusEl) {
      statusEl.textContent = current.active
        ? current.status || 'Watching for changes…'
        : 'Ready — stays floating on top of every tab & app';
    }

    if (autoBtn) {
      autoBtn.textContent = current.autoSolve ? 'Auto: ON' : 'Auto: OFF';
      autoBtn.className = current.autoSolve ? 'pip-btn pip-btn-on' : 'pip-btn';
    }
    if (scanBtn) {
      scanBtn.disabled = current.analyzing;
      scanBtn.textContent = current.analyzing ? 'Solving…' : 'Scan Now';
    }
    if (saveBtn) {
      saveBtn.style.display = current.answer && onSaveAnswerToChat ? 'inline-flex' : 'none';
    }
    if (askInput) {
      askInput.disabled = current.analyzing;
    }
    if (askBtn) {
      askBtn.disabled = current.analyzing;
    }

    if (bodyEl) {
      bodyEl.style.display = pipMinimized ? 'none' : 'block';
      const sig = `${current.active}|${current.analyzing}|${current.error}|${current.answer}`;
      if (sig !== lastPipBodySignature) {
        lastPipBodySignature = sig;
        bodyEl.replaceChildren();
        if (current.error) {
          const errP = doc.createElement('p');
          errP.className = 'pip-error';
          errP.textContent = current.error;
          bodyEl.appendChild(errP);
        } else if (current.answer) {
          const frag = renderFormattedAiText(current.answer);
          bodyEl.appendChild(doc.importNode(frag, true));
        } else {
          const waitP = doc.createElement('p');
          waitP.className = 'pip-muted';
          waitP.textContent = current.analyzing
            ? 'Reading your screen and solving…'
            : 'Switch to your assignment or worksheet — answers appear here automatically while this window stays on top.';
          bodyEl.appendChild(waitP);
        }
      }
    }

    if (askBar) {
      askBar.style.display = current.active && !pipMinimized ? 'flex' : 'none';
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

    pipMinimized = false;
    lastPipBodySignature = '';

    const doc = pipWindow.document;
    doc.title = 'Gemini Live — DueToday';
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      html, body { height: 100%; }
      body {
        margin: 0;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #121722;
        color: #eef2ff;
        display: flex;
        flex-direction: column;
        height: 100vh;
        overflow: hidden;
      }
      .pip-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: #1a2232;
        border-bottom: 1px solid rgba(255,255,255,0.1);
        flex-shrink: 0;
      }
      .pip-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .pip-title { font-size: 13.5px; font-weight: 700; white-space: nowrap; }
      .pip-pin-badge {
        font-size: 10.5px;
        font-weight: 600;
        color: #93c5fd;
        background: rgba(59, 130, 246, 0.18);
        border: 1px solid rgba(96, 165, 250, 0.32);
        border-radius: 999px;
        padding: 2px 7px;
        white-space: nowrap;
      }
      .pip-header-btns { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
      .pip-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #34d399;
        box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22);
        flex-shrink: 0;
      }
      .pip-dot-busy {
        background: #60a5fa;
        box-shadow: 0 0 0 3px rgba(96, 165, 250, 0.28);
      }
      .pip-dot-idle {
        background: #fbbf24;
        box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.22);
      }
      .pip-status {
        font-size: 11.5px;
        color: #9aa7bd;
        padding: 7px 12px 4px;
        flex-shrink: 0;
      }
      .pip-setup {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 14px;
        padding: 24px 20px;
      }
      .pip-setup-badge {
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #6ee7b7;
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(52, 211, 153, 0.3);
        border-radius: 999px;
        padding: 4px 10px;
      }
      .pip-setup h2 {
        margin: 0;
        font-size: 17px;
        line-height: 1.3;
        color: #f8fafc;
      }
      .pip-setup p {
        margin: 0;
        font-size: 13px;
        line-height: 1.5;
        color: #9aa7bd;
        max-width: 310px;
      }
      .pip-primary-cta {
        border: none;
        background: linear-gradient(135deg, #2563eb, #3b82f6);
        color: #ffffff;
        border-radius: 999px;
        padding: 11px 20px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(37, 99, 235, 0.38);
      }
      .pip-primary-cta:hover { filter: brightness(1.08); }
      .pip-live {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
      }
      .pip-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 6px 12px 8px;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        flex-shrink: 0;
      }
      .pip-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(255,255,255,0.16);
        background: #222c3e;
        color: #eef2ff;
        border-radius: 999px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .pip-btn:hover:not(:disabled) { background: #2c384f; }
      .pip-btn-on { background: #25508f; border-color: #60a5fa; }
      .pip-btn-stop { background: #5a2229; border-color: #f87171; }
      .pip-btn:disabled { opacity: 0.55; cursor: wait; }
      .pip-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 13px;
        font-size: 14px;
        line-height: 1.55;
      }
      .pip-body p { margin: 0 0 8px; }
      .pip-body ul, .pip-body ol { margin: 4px 0 8px; padding-left: 18px; }
      .pip-body li { margin-bottom: 4px; }
      .ai-md-heading { font-weight: 700; margin: 10px 0 4px; color: #93c5fd; }
      .ai-md-code { background: rgba(255,255,255,0.1); padding: 1px 5px; border-radius: 4px; font-family: monospace; font-size: 12.5px; }
      .pip-muted { color: #9aa7bd; font-size: 13px; }
      .pip-error { color: #fca5a5; font-size: 13px; }
      .pip-ask-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;
        background: #171e2c;
        border-top: 1px solid rgba(255,255,255,0.1);
        flex-shrink: 0;
      }
      .pip-ask-input {
        flex: 1;
        min-width: 0;
        background: #0f141f;
        color: #eef2ff;
        border: 1px solid rgba(255,255,255,0.16);
        border-radius: 999px;
        padding: 7px 12px;
        font-size: 12.5px;
        outline: none;
      }
      .pip-ask-input:focus { border-color: #60a5fa; }
      .pip-ask-input::placeholder { color: #64748b; }
      .pip-ask-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        border-radius: 999px;
        padding: 7px 13px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .pip-ask-btn:disabled { opacity: 0.55; cursor: wait; }
    `;
    doc.head.appendChild(style);

    const header = doc.createElement('div');
    header.className = 'pip-header';

    const titleWrap = doc.createElement('div');
    titleWrap.className = 'pip-title-wrap';
    const dot = doc.createElement('span');
    dot.id = 'pip-dot';
    dot.className = 'pip-dot';
    const title = doc.createElement('span');
    title.className = 'pip-title';
    title.textContent = 'Gemini Live';
    const pinBadge = doc.createElement('span');
    pinBadge.className = 'pip-pin-badge';
    pinBadge.textContent = 'On Top';
    titleWrap.append(dot, title, pinBadge);

    const headerBtns = doc.createElement('div');
    headerBtns.className = 'pip-header-btns';

    const minBtn = doc.createElement('button');
    minBtn.id = 'pip-min';
    minBtn.type = 'button';
    minBtn.className = 'pip-btn';
    minBtn.textContent = 'Mini';
    minBtn.addEventListener('click', () => {
      pipMinimized = !pipMinimized;
      try {
        pipWindow.resizeTo(PIP_WIDTH, pipMinimized ? PIP_MIN_HEIGHT : PIP_HEIGHT);
      } catch {
        // Some OS window managers ignore programmatic resize
      }
      syncPipWindow();
    });

    const stopBtn = doc.createElement('button');
    stopBtn.id = 'pip-stop';
    stopBtn.type = 'button';
    stopBtn.className = 'pip-btn pip-btn-stop';
    stopBtn.textContent = 'Stop';
    stopBtn.addEventListener('click', () => stop());

    headerBtns.append(minBtn, stopBtn);
    header.append(titleWrap, headerBtns);

    const status = doc.createElement('div');
    status.id = 'pip-status';
    status.className = 'pip-status';

    // Setup view (shown immediately when opened via Live Screen before screen is chosen)
    const setupView = doc.createElement('div');
    setupView.id = 'pip-setup-view';
    setupView.className = 'pip-setup';

    const setupBadge = doc.createElement('span');
    setupBadge.className = 'pip-setup-badge';
    setupBadge.textContent = 'Stays Above Every Screen';

    const setupHeading = doc.createElement('h2');
    setupHeading.textContent = 'Pick a tab, window, or screen to watch';

    const setupDesc = doc.createElement('p');
    setupDesc.textContent =
      'This floating window stays on top of every browser tab and app on your laptop so you never have to switch back to DueToday.';

    const pickBtn = doc.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'pip-primary-cta';
    pickBtn.textContent = 'Choose Screen / Tab';
    pickBtn.addEventListener('click', () => {
      beginScreenCapture({ fromPip: true, keepFocusOnApp: false });
    });

    setupView.append(setupBadge, setupHeading, setupDesc, pickBtn);

    // Active live view
    const liveView = doc.createElement('div');
    liveView.id = 'pip-live-view';
    liveView.className = 'pip-live';

    const actions = doc.createElement('div');
    actions.className = 'pip-actions';

    const autoBtn = doc.createElement('button');
    autoBtn.id = 'pip-auto';
    autoBtn.type = 'button';
    autoBtn.className = 'pip-btn';
    autoBtn.addEventListener('click', () => toggleAutoSolve());

    const scanBtn = doc.createElement('button');
    scanBtn.id = 'pip-scan';
    scanBtn.type = 'button';
    scanBtn.className = 'pip-btn';
    scanBtn.addEventListener('click', () => scanNow());

    const switchBtn = doc.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'pip-btn';
    switchBtn.textContent = 'Switch Screen';
    switchBtn.title = 'Share a different tab, window, or monitor';
    switchBtn.addEventListener('click', () => {
      beginScreenCapture({ fromPip: true, keepFocusOnApp: false });
    });

    const saveBtn = doc.createElement('button');
    saveBtn.id = 'pip-save';
    saveBtn.type = 'button';
    saveBtn.className = 'pip-btn';
    saveBtn.textContent = 'Save';
    saveBtn.title = 'Save this answer to your Gemini chat';
    saveBtn.addEventListener('click', () => {
      onSaveAnswerToChat?.();
      saveBtn.textContent = 'Saved ✓';
      setTimeout(() => {
        if (saveBtn && saveBtn.isConnected) saveBtn.textContent = 'Save';
      }, 1600);
    });

    actions.append(autoBtn, scanBtn, switchBtn, saveBtn);

    const body = doc.createElement('div');
    body.id = 'pip-body';
    body.className = 'pip-body';

    const askBar = doc.createElement('form');
    askBar.id = 'pip-ask-bar';
    askBar.className = 'pip-ask-bar';

    const askInput = doc.createElement('input');
    askInput.id = 'pip-ask-input';
    askInput.type = 'text';
    askInput.className = 'pip-ask-input';
    askInput.placeholder = 'Ask a follow-up about this screen…';
    askInput.setAttribute('aria-label', 'Ask a follow-up about this screen');

    const askBtn = doc.createElement('button');
    askBtn.id = 'pip-ask-btn';
    askBtn.type = 'submit';
    askBtn.className = 'pip-ask-btn';
    askBtn.textContent = 'Ask';

    askBar.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = askInput.value.trim();
      if (!q || current.analyzing || !current.active) return;
      askInput.value = '';
      scanNow({ customQuestion: q });
    });

    askBar.append(askInput, askBtn);
    liveView.append(actions, body, askBar);

    doc.body.append(header, status, setupView, liveView);

    pipWindow.addEventListener('pagehide', () => {
      pipWindow = null;
      pipMinimized = false;
      lastPipBodySignature = '';
      if (current.pipOpen && current.pipMode === 'document') {
        current.pipOpen = false;
        current.pipMode = 'none';
        emit();
      }
    });

    current.pipOpen = true;
    current.pipMode = 'document';
    emit();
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
    onToast?.('Your browser does not support always-on-top Picture-in-Picture windows. Try Chrome, Edge, or Safari desktop.');
  }

  function toggleAutoSolve() {
    current.autoSolve = !current.autoSolve;
    if (current.active && !current.analyzing) {
      current.status = current.autoSolve ? 'Watching for changes…' : 'Auto paused — tap Scan Now';
    }
    emit();
  }

  function stop() {
    registerAutoPipActionHandler(false);
    teardownStreamOnly();
    current.active = false;
    current.analyzing = false;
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
    switchScreen: () => beginScreenCapture({ fromPip: false, keepFocusOnApp: !current.pipOpen }),
    toggleAutoSolve,
    openFloatingWindow,
    isSupported: isScreenShareSupported,
    isPipSupported: isFloatingWindowSupported
  };
}
