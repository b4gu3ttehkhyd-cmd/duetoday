import { el, icon } from './dom.js?v=36';
import { renderFormattedAiText } from './ai.js?v=36';

const WATCH_INTERVAL_MS = 2500;
const MIN_AUTO_SCAN_COOLDOWN_MS = 4500;
const CHANGE_DIFF_THRESHOLD = 9.5;
const MAX_CAPTURE_WIDTH = 1440;
const DIFF_W = 32;
const DIFF_H = 18;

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

/**
 * Manages live browser screen sharing via getDisplayMedia(), smart pixel-diff
 * change detection so Gemini automatically solves new screens without spamming,
 * and an optional Document Picture-in-Picture always-on-top floating window.
 */
export function createScreenAssistController({ onStateChange, onAnalyzeFrame, onToast }) {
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
  let pipWindow = null;

  const current = {
    active: false,
    autoSolve: true,
    analyzing: false,
    pipOpen: false,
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
    return {
      dataUrl,
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg'
    };
  }

  async function scanNow({ silentIfBusy = false } = {}) {
    if (!current.active) return;
    if (current.analyzing) {
      if (!silentIfBusy) onToast?.('Still solving the current screen…');
      return;
    }
    const frame = captureJpegFrame();
    const luma = computeFrameLuma();
    if (!frame) {
      if (!silentIfBusy) onToast?.('Waiting for screen video to be ready…');
      return;
    }

    current.analyzing = true;
    current.error = '';
    current.status = 'Reading screen & solving…';
    current.previewDataUrl = frame.dataUrl;
    if (luma) {
      lastAnalyzedLuma = luma;
      lastObservedLuma = luma;
    }
    emit();

    try {
      const answer = await onAnalyzeFrame({
        base64: frame.base64,
        mimeType: frame.mimeType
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

  async function start() {
    if (current.active) {
      stop();
      return;
    }
    if (!isScreenShareSupported()) {
      onToast?.('Live screen sharing works on desktop browsers (Chrome, Edge, Safari, Firefox) and the Android app.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 2, max: 5 }
        },
        audio: false
      });
    } catch (err) {
      if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
        onToast?.(err?.message || 'Could not start screen sharing.');
      }
      return;
    }

    videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.srcObject = stream;

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        stop();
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
  }

  function closePipWindow() {
    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.close();
      } catch {
        // Ignore close errors
      }
    }
    pipWindow = null;
    if (current.pipOpen) {
      current.pipOpen = false;
      emit();
    }
  }

  function syncPipWindow() {
    if (!pipWindow || pipWindow.closed) {
      if (current.pipOpen) {
        pipWindow = null;
        current.pipOpen = false;
      }
      return;
    }
    const doc = pipWindow.document;
    const statusEl = doc.getElementById('pip-status');
    const autoBtn = doc.getElementById('pip-auto');
    const scanBtn = doc.getElementById('pip-scan');
    const bodyEl = doc.getElementById('pip-body');
    if (statusEl) statusEl.textContent = current.status;
    if (autoBtn) {
      autoBtn.textContent = current.autoSolve ? 'Auto: ON' : 'Auto: OFF';
      autoBtn.className = current.autoSolve ? 'pip-btn pip-btn-on' : 'pip-btn';
    }
    if (scanBtn) {
      scanBtn.disabled = current.analyzing;
      scanBtn.textContent = current.analyzing ? 'Solving…' : 'Scan Now';
    }
    if (bodyEl) {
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
          : 'Switch to your assignment or worksheet tab — answers will appear here automatically.';
        bodyEl.appendChild(waitP);
      }
    }
  }

  async function openFloatingWindow() {
    if (!current.active) return;
    if (!isDocumentPipSupported()) {
      onToast?.('Floating pop-out window is supported in Chrome and Edge desktop. You can also place this window side-by-side!');
      return;
    }
    if (pipWindow && !pipWindow.closed) {
      pipWindow.focus();
      return;
    }
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({
        width: 380,
        height: 460
      });
    } catch (err) {
      onToast?.(err?.message || 'Could not open floating answer window.');
      return;
    }

    const doc = pipWindow.document;
    doc.title = 'DueToday Live Answers';
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #131720;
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
        background: #1b2230;
        border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .pip-title { font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
      .pip-dot { width: 8px; height: 8px; border-radius: 50%; background: #34d399; display: inline-block; }
      .pip-status { font-size: 11px; color: #9aa7bd; padding: 6px 12px 0; }
      .pip-actions { display: flex; gap: 6px; padding: 8px 12px; border-bottom: 1px solid rgba(255,255,255,0.08); }
      .pip-btn {
        border: 1px solid rgba(255,255,255,0.16);
        background: #232c3d;
        color: #eef2ff;
        border-radius: 999px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .pip-btn-on { background: #2d5a9e; border-color: #60a5fa; }
      .pip-btn-stop { background: #5a2229; border-color: #f87171; margin-left: auto; }
      .pip-btn:disabled { opacity: 0.6; cursor: wait; }
      .pip-body {
        flex: 1;
        overflow-y: auto;
        padding: 12px;
        font-size: 14px;
        line-height: 1.5;
      }
      .pip-body p { margin: 0 0 8px; }
      .pip-body ul, .pip-body ol { margin: 4px 0 8px; padding-left: 18px; }
      .pip-body li { margin-bottom: 4px; }
      .ai-md-heading { font-weight: 700; margin: 10px 0 4px; color: #93c5fd; }
      .ai-md-code { background: rgba(255,255,255,0.1); padding: 1px 5px; border-radius: 4px; font-family: monospace; font-size: 12.5px; }
      .pip-muted { color: #9aa7bd; font-size: 13px; }
      .pip-error { color: #fca5a5; font-size: 13px; }
    `;
    doc.head.appendChild(style);

    const header = doc.createElement('div');
    header.className = 'pip-header';
    const title = doc.createElement('div');
    title.className = 'pip-title';
    const dot = doc.createElement('span');
    dot.className = 'pip-dot';
    title.append(dot, doc.createTextNode('DueToday Live Answers'));
    header.appendChild(title);

    const status = doc.createElement('div');
    status.id = 'pip-status';
    status.className = 'pip-status';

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

    const stopBtn = doc.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'pip-btn pip-btn-stop';
    stopBtn.textContent = 'Stop';
    stopBtn.addEventListener('click', () => stop());

    actions.append(autoBtn, scanBtn, stopBtn);

    const body = doc.createElement('div');
    body.id = 'pip-body';
    body.className = 'pip-body';

    doc.body.append(header, status, actions, body);

    pipWindow.addEventListener('pagehide', () => {
      pipWindow = null;
      if (current.pipOpen) {
        current.pipOpen = false;
        emit();
      }
    });

    current.pipOpen = true;
    emit();
  }

  function toggleAutoSolve() {
    current.autoSolve = !current.autoSolve;
    if (current.active && !current.analyzing) {
      current.status = current.autoSolve ? 'Watching for changes…' : 'Auto paused — tap Scan Now';
    }
    emit();
  }

  function stop() {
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
    current.active = false;
    current.analyzing = false;
    current.status = 'Idle';
    closePipWindow();
    emit();
  }

  return {
    getState: () => ({ ...current }),
    start,
    stop,
    scanNow,
    toggleAutoSolve,
    openFloatingWindow,
    isSupported: isScreenShareSupported,
    isPipSupported: isDocumentPipSupported
  };
}
