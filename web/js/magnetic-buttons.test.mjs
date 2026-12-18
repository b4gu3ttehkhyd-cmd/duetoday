import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of Array.from(listeners.get(type) || [])) {
        fn(event);
      }
    }
  };
}

function createMockButton({ magnetic = false, rect = { left: 100, top: 100, width: 140, height: 42 }, disabled = false } = {}) {
  const vars = new Map();
  const classes = new Set();
  let connected = true;
  const btn = {
    disabled,
    isConnected: true,
    dataset: magnetic ? { magnetic: 'primary' } : {},
    style: {
      setProperty(k, v) {
        vars.set(k, v);
      },
      getPropertyValue(k) {
        return vars.get(k) || '';
      }
    },
    classList: {
      add(c) {
        classes.add(c);
      },
      remove(c) {
        classes.delete(c);
      },
      contains(c) {
        return classes.has(c);
      }
    },
    getAttribute(name) {
      if (name === 'data-magnetic') return magnetic ? 'primary' : null;
      return null;
    },
    closest(selector) {
      if (selector === '[data-magnetic="primary"]' && magnetic) return btn;
      return null;
    },
    contains(other) {
      return other === btn;
    },
    getBoundingClientRect() {
      // Simulate real browser behavior: getBoundingClientRect() reflects active CSS transform translation!
      const curX = parseFloat(vars.get('--mag-x') || '0') || 0;
      const curY = parseFloat(vars.get('--mag-y') || '0') || 0;
      return {
        left: rect.left + curX,
        top: rect.top + curY,
        width: rect.width,
        height: rect.height
      };
    },
    disconnect() {
      connected = false;
      btn.isConnected = false;
    }
  };
  Object.defineProperty(btn, 'isConnected', {
    get: () => connected,
    set: (v) => {
      connected = Boolean(v);
    }
  });
  return btn;
}

function createMockEnv({ finePointer = true, reducedMotion = false } = {}) {
  let now = 1000;
  let nextRafId = 1;
  const rafQueue = new Map();
  const doc = {
    ...createMockEventTarget(),
    visibilityState: 'visible'
  };
  const win = {
    ...createMockEventTarget(),
    performance: { now: () => now },
    matchMedia(query) {
      if (query.includes('hover: hover') && query.includes('pointer: fine')) {
        return { matches: finePointer };
      }
      if (query.includes('prefers-reduced-motion')) {
        return { matches: reducedMotion };
      }
      return { matches: false };
    },
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    }
  };
  function pumpFrames(count = 40, stepMs = 16.67) {
    for (let i = 0; i < count; i += 1) {
      if (rafQueue.size === 0) break;
      now += stepMs;
      const batch = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of batch) {
        cb(now);
      }
    }
  }
  return { doc, win, pumpFrames, getPendingRafCount: () => rafQueue.size };
}

test('Magnetic controller leans primary CTA up to ~10px on desktop hover, stays reliable on click, and springs back to exact 0 on leave', async () => {
  const { createPrimaryMagneticController } = await import('./motion-effects.js');
  const env = createMockEnv({ finePointer: true, reducedMotion: false });
  const ctrl = createPrimaryMagneticController({
    doc: env.doc,
    win: env.win,
    reducedMotionFn: () => false
  });

  // Dynamically created button (simulates post-render tab/modal mount)
  const syncCloudBtn = createMockButton({ magnetic: true, rect: { left: 100, top: 200, width: 140, height: 42 } });
  const secondaryBtn = createMockButton({ magnetic: false, rect: { left: 260, top: 200, width: 140, height: 42 } });

  // Secondary button must NEVER react
  env.doc.dispatch('pointermove', { target: secondaryBtn, clientX: 390, clientY: 221, pointerType: 'mouse' });
  env.pumpFrames(10);
  assert.equal(secondaryBtn.style.getPropertyValue('--mag-x'), '');
  assert.equal(secondaryBtn.classList.contains('is-magnetic-active'), false);

  // Hover near right edge of primary CTA -> leans smoothly toward cursor (~10px max)
  env.doc.dispatch('pointermove', { target: syncCloudBtn, clientX: 240, clientY: 221, pointerType: 'mouse' });
  env.pumpFrames(45);
  const leanedX = parseFloat(syncCloudBtn.style.getPropertyValue('--mag-x'));
  const leanedY = parseFloat(syncCloudBtn.style.getPropertyValue('--mag-y'));
  assert.ok(leanedX >= 9.5 && leanedX <= 10.05, `expected ~10px lean toward cursor, got ${leanedX}`);
  assert.ok(Math.abs(leanedY) < 0.1, `expected ~0px y lean at vertical center, got ${leanedY}`);
  assert.equal(syncCloudBtn.classList.contains('is-magnetic-active'), true);

  // Re-hovering at the same cursor point does NOT attenuate due to rest-rect compensation
  env.doc.dispatch('pointermove', { target: syncCloudBtn, clientX: 240, clientY: 221, pointerType: 'mouse' });
  env.pumpFrames(20);
  const compensatedX = parseFloat(syncCloudBtn.style.getPropertyValue('--mag-x'));
  assert.ok(compensatedX >= 9.5 && compensatedX <= 10.05, `rest-rect compensation failed, got ${compensatedX}`);

  // Clicking while leaned keeps button stable under cursor through pointerdown -> pointerup
  env.doc.dispatch('pointerdown', { target: syncCloudBtn, clientX: 240, clientY: 221, pointerType: 'mouse' });
  env.pumpFrames(5);
  const duringPressX = parseFloat(syncCloudBtn.style.getPropertyValue('--mag-x'));
  assert.ok(Math.abs(duringPressX - compensatedX) < 0.2, `button jumped away during click press: ${duringPressX} vs ${compensatedX}`);

  // Pointer leaves after click -> springs back smoothly to exact 0px and stops rAF loop
  env.doc.dispatch('pointerup', { target: syncCloudBtn, clientX: 240, clientY: 221, pointerType: 'mouse' });
  env.doc.dispatch('pointerout', { target: syncCloudBtn, relatedTarget: null });
  env.pumpFrames(80);
  assert.equal(syncCloudBtn.style.getPropertyValue('--mag-x'), '0px');
  assert.equal(syncCloudBtn.style.getPropertyValue('--mag-y'), '0px');
  assert.equal(syncCloudBtn.classList.contains('is-magnetic-active'), false);
  assert.equal(env.getPendingRafCount(), 0, 'rAF loop must stop cleanly once settled');

  ctrl.destroy();
});

test('Magnetic controller never activates on touch, coarse pointers, reduced motion, keyboard focus, or disabled buttons', async () => {
  const { createPrimaryMagneticController } = await import('./motion-effects.js');

  // 1. Coarse / touch environment
  const coarseEnv = createMockEnv({ finePointer: false, reducedMotion: false });
  const coarseCtrl = createPrimaryMagneticController({
    doc: coarseEnv.doc,
    win: coarseEnv.win,
    reducedMotionFn: () => false
  });
  const touchBtn = createMockButton({ magnetic: true });
  coarseEnv.doc.dispatch('pointermove', { target: touchBtn, clientX: 230, clientY: 120, pointerType: 'touch' });
  coarseEnv.doc.dispatch('pointermove', { target: touchBtn, clientX: 230, clientY: 120, pointerType: 'mouse' });
  coarseEnv.pumpFrames(20);
  assert.equal(touchBtn.style.getPropertyValue('--mag-x') || '0px', '0px');
  assert.equal(touchBtn.classList.contains('is-magnetic-active'), false);
  coarseCtrl.destroy();

  // 2. Reduced motion environment
  const reducedEnv = createMockEnv({ finePointer: true, reducedMotion: true });
  const reducedCtrl = createPrimaryMagneticController({
    doc: reducedEnv.doc,
    win: reducedEnv.win,
    reducedMotionFn: () => true
  });
  const reducedBtn = createMockButton({ magnetic: true });
  reducedEnv.doc.dispatch('pointermove', { target: reducedBtn, clientX: 230, clientY: 120, pointerType: 'mouse' });
  reducedEnv.pumpFrames(20);
  assert.equal(reducedBtn.style.getPropertyValue('--mag-x') || '0px', '0px');
  assert.equal(reducedBtn.classList.contains('is-magnetic-active'), false);
  reducedCtrl.destroy();

  // 3. Keyboard focus & disabled button & disconnected element
  const fineEnv = createMockEnv({ finePointer: true, reducedMotion: false });
  const fineCtrl = createPrimaryMagneticController({
    doc: fineEnv.doc,
    win: fineEnv.win,
    reducedMotionFn: () => false
  });
  const kbBtn = createMockButton({ magnetic: true });
  fineEnv.doc.dispatch('keydown', { key: 'Tab' });
  fineEnv.doc.dispatch('focusin', { target: kbBtn });
  fineEnv.pumpFrames(10);
  assert.equal(kbBtn.style.getPropertyValue('--mag-x') || '0px', '0px');
  assert.equal(kbBtn.classList.contains('is-magnetic-active'), false);

  const disabledBtn = createMockButton({ magnetic: true, disabled: true });
  fineEnv.doc.dispatch('pointermove', { target: disabledBtn, clientX: 230, clientY: 120, pointerType: 'mouse' });
  fineEnv.pumpFrames(10);
  assert.equal(disabledBtn.style.getPropertyValue('--mag-x') || '0px', '0px');

  // Disconnecting mid-hover cleans up without leaking rAF
  fineEnv.doc.dispatch('pointermove', { target: kbBtn, clientX: 230, clientY: 120, pointerType: 'mouse' });
  kbBtn.disconnect();
  fineEnv.pumpFrames(5);
  assert.equal(fineEnv.getPendingRafCount(), 0);
  fineCtrl.destroy();
});

test('styles.css gives magnetic primary buttons higher hover/active specificity than .btn:hover and disables under reduced motion', () => {
  const css = fs.readFileSync(path.join(WEB_DIR, 'styles.css'), 'utf8');
  assert.match(
    css,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*?\.btn\[data-magnetic="primary"\]:hover:not\(:disabled\)[\s\S]*?transform:\s*translate3d\(var\(--mag-x,\s*0px\),\s*var\(--mag-y,\s*0px\),\s*0\)/,
    'Magnetic hover rule must beat .btn:hover:not(:disabled) specificity'
  );
  assert.match(
    css,
    /\.btn\[data-magnetic="primary"\]:active:not\(:disabled\)[\s\S]*?transform:\s*translate3d\(var\(--mag-x,\s*0px\),\s*var\(--mag-y,\s*0px\),\s*0\)\s*scale\(/,
    'Magnetic active press must preserve leaned translate3d coordinates so clicks stay reliable'
  );
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.btn\[data-magnetic="primary"\]:hover:not\(:disabled\)[\s\S]*?transform:\s*none !important;/,
    'Reduced motion must force magnetic transform off'
  );
  assert.match(
    css,
    /\.dt-expand-btn\[data-magnetic="primary"\]/,
    'Expanding primary buttons must not CSS-transition transform against rAF spring'
  );
});

test('Audited primary CTAs carry data-magnetic="primary" and secondary/destructive/nav buttons do not', () => {
  const readJs = (rel) => fs.readFileSync(path.join(WEB_DIR, 'js', rel), 'utf8');
  const appJs = readJs('app.js');
  const landingJs = readJs('landing.js');
  const modalsJs = readJs('modals.js');
  const onboardingJs = readJs('onboarding.js');
  const canvasModalJs = readJs('canvas-modal.js');
  const focusTabJs = readJs('focus-tab.js');
  const sampleDemoJs = readJs('sample-demo.js');
  const assignmentDetailJs = readJs('assignment-detail.js');
  const noteDetailJs = readJs('note-detail.js');
  const geminiTabJs = readJs('gemini-tab.js');

  function assertButtonHasMagnetic(source, labelRegex, description) {
    const match = labelRegex.exec(source);
    assert.ok(match, `Could not find button matching ${description}`);
    const idx = match.index;
    const prefix = source.slice(Math.max(0, idx - 4200), idx + 160);
    // Find the last button/anchor element opening before the matched label
    const openerRegex = /el\(\s*['"](?:button|a)['"]\s*,/g;
    let lastOpenerIdx = 0;
    let m;
    while ((m = openerRegex.exec(prefix)) !== null) {
      if (m.index <= prefix.length - 160) {
        lastOpenerIdx = m.index;
      }
    }
    const elementBlock = prefix.slice(lastOpenerIdx);
    assert.match(
      elementBlock,
      /dataset:\s*\{\s*magnetic:\s*'primary'\s*\}/,
      `Expected primary CTA "${description}" to carry dataset: { magnetic: 'primary' }`
    );
  }

  function assertButtonDoesNotHaveMagnetic(source, labelRegex, description) {
    const match = labelRegex.exec(source);
    assert.ok(match, `Could not find non-primary button matching ${description}`);
    const idx = match.index;
    // Slice from the nearest preceding `el(` call to this label
    const prevElIdx = source.lastIndexOf("el(\n", idx);
    const prevInlineElIdx = source.lastIndexOf("el('button'", idx);
    const startIdx = Math.max(prevElIdx, prevInlineElIdx, Math.max(0, idx - 320));
    const snippet = source.slice(startIdx, idx + 40);
    assert.doesNotMatch(
      snippet,
      /magnetic:\s*'primary'/,
      `Non-primary button "${description}" must NOT carry data-magnetic="primary"`
    );
  }

  // Signed-in primary CTAs
  assertButtonHasMagnetic(appJs, /'Sync Cloud'\s*\)\s*\)\s*\);\s*\}\s*if \(state\.activeTab/, 'Sync Error Banner: Sync Cloud');
  assertButtonHasMagnetic(appJs, /'Syncing Cloud…' : cloudSyncedOk \? 'Synced' : 'Sync Cloud'/, 'Account Tab: Sync Cloud');
  assertButtonHasMagnetic(appJs, /'Update Web App'/, 'Account Tab: Update Web App');
  assertButtonHasMagnetic(appJs, /'View Online Users'/, 'Account Tab Admin: View Online Users');
  assertButtonHasMagnetic(appJs, /'Syncing Canvas…' : canvasSyncedOk \? 'Synced' : 'Sync Now'/, 'Account Canvas Card: Sync Now');
  assertButtonHasMagnetic(appJs, /'Connect Canvas'/, 'Account Canvas Card: Connect Canvas (disconnected)');
  assertButtonHasMagnetic(appJs, /'Sync Canvas'/, 'Today Tab: Sync Canvas');
  assertButtonHasMagnetic(appJs, /'Link Canvas'/, 'Today Tab: Link Canvas');
  assertButtonHasMagnetic(appJs, /dt-expand-btn-label' \}, el\('span', \{\}, 'Add Class'\)/, 'Classes Tab: Desktop Add Class');
  assertButtonHasMagnetic(appJs, /'Scan Screenshot'/, 'Classes Tab Empty: Scan Screenshot');
  assertButtonHasMagnetic(appJs, /'Syncing…' : syncedOk \? 'Synced' : 'Sync'/, 'Due Tab: Sync');
  assertButtonHasMagnetic(appJs, /'Connect Canvas Auto-Sync'/, 'Due Tab Empty: Connect Canvas Auto-Sync');
  assertButtonHasMagnetic(appJs, /dt-expand-btn-label' \}, el\('span', \{\}, 'Add Note'\)/, 'Notes Tab: Desktop Add Note');
  assertButtonHasMagnetic(focusTabJs, /focus-play-btn/, 'Focus Tab: Play/Pause');
  assertButtonHasMagnetic(assignmentDetailJs, /done \? 'Mark as Due' : 'Mark Done'/, 'Assignment Detail: Mark Done');
  assertButtonHasMagnetic(noteDetailJs, /done \? 'Mark as Due' : 'Mark Done'/, 'Note Detail: Mark Done');
  assertButtonHasMagnetic(geminiTabJs, /'Copy & Open Gemini'/, 'Gemini Tab: Copy & Open Gemini');

  // Signed-out Landing, Auth, Feedback, Onboarding, Modals & Demo primary CTAs
  assertButtonHasMagnetic(landingJs, /'Get started'/, 'Landing Hero: Get started');
  assertButtonHasMagnetic(landingJs, /'Sign In'/, 'Landing Topbar: Sign In');
  assertButtonHasMagnetic(landingJs, /'Share Feedback'/, 'Landing Community: Share Feedback');
  assertButtonHasMagnetic(landingJs, /'Sign In \/ Create Account'/, 'Landing Web Card: Sign In / Create Account');
  assertButtonHasMagnetic(landingJs, /btn-primary btn-block', dataset: \{ magnetic: 'primary' \} \},[\s\S]{0,60}Download \$\{apkFilename\}/, 'Landing Android Card: Download APK');
  assertButtonHasMagnetic(landingJs, /btn-primary btn-sm', dataset: \{ magnetic: 'primary' \} \},[\s\S]{0,60}Download \$\{apkFilename\}/, 'Account Embedded Card: Download APK');
  assertButtonHasMagnetic(modalsJs, /'Continue with Google'/, 'Auth Modal: Continue with Google');
  assertButtonHasMagnetic(modalsJs, /'Finish Sign-In'/, 'Email Link Modal: Finish Sign-In');
  assertButtonHasMagnetic(modalsJs, /'Save Password'/, 'Link Password Modal: Save Password');
  assertButtonHasMagnetic(modalsJs, /'Open Email Draft'/, 'Feedback Modal: Open Email Draft');
  assertButtonHasMagnetic(modalsJs, /const importBtn = el\([\s\S]{0,240}Select at least 1 detected class to import/, 'Schedule Scan Modal: Import Classes');
  assertButtonHasMagnetic(modalsJs, /isEdit \? 'Save Changes' : 'Add Class'/, 'Class Modal: Save/Add Class');
  assertButtonHasMagnetic(modalsJs, /isEdit \? 'Save Changes' : 'Add Note'/, 'Note Modal: Save/Add Note');
  assertButtonHasMagnetic(onboardingJs, /'Next'/, 'Onboarding: Next');
  assertButtonHasMagnetic(onboardingJs, /'Save & Continue'/, 'Onboarding: Save & Continue');
  assertButtonHasMagnetic(onboardingJs, /'Go to Today'/, 'Onboarding: Go to Today');
  assertButtonHasMagnetic(canvasModalJs, /'Connect & Auto-Sync'/, 'Canvas Modal: Connect & Auto-Sync');
  assertButtonHasMagnetic(sampleDemoJs, /'Create Real Account'/, 'Interactive Demo: Create Real Account');
  assertButtonHasMagnetic(sampleDemoJs, /'Start Focus'/, 'Interactive Demo: Start Focus');

  // Conditional primary CTAs must NOT apply magnetic when destructive / secondary
  assert.match(modalsJs, /\.\.\.\(!destructive \? \{ dataset: \{ magnetic: 'primary' \} \} : \{\}\)/, 'Confirm modal must exclude destructive buttons');
  assert.match(appJs, /\.\.\.\(!connected \? \{ dataset: \{ magnetic: 'primary' \} \} : \{\}\)/, 'Account Canvas card must exclude Manage Canvas when connected');

  // Secondary / ghost / destructive / nav buttons must NEVER carry data-magnetic="primary"
  assertButtonDoesNotHaveMagnetic(appJs, /'Sign Out'/, 'Account: Sign Out (ghost)');
  assertButtonDoesNotHaveMagnetic(appJs, /'Delete My Data & Account'/, 'Account: Delete My Data & Account (destructive)');
  assertButtonDoesNotHaveMagnetic(appJs, /'Export My Data \(JSON\)'/, 'Account: Export My Data (secondary outline)');
  assertButtonDoesNotHaveMagnetic(appJs, /'Send test reminder'/, 'Account: Send test reminder (secondary outline)');
  assertButtonDoesNotHaveMagnetic(appJs, /'Back to Today'/, 'Classes: Back to Today (ghost)');
  assertButtonDoesNotHaveMagnetic(appJs, /className: `day-pill/, 'Classes: Day pill (tab)');
  assertButtonDoesNotHaveMagnetic(appJs, /className: `dt-sort-pill/, 'Classes/Notes: Sort pill (filter)');
  assertButtonDoesNotHaveMagnetic(modalsJs, /'Copy Email & Message'/, 'Feedback Modal: Copy Email & Message (secondary outline)');
  assertButtonDoesNotHaveMagnetic(modalsJs, /'Use Email Instead'/, 'Auth Modal: Use Email Instead (secondary outline)');
});
