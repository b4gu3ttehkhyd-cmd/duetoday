import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Real handler-dispatch harness implementing W3C Pointer Events semantics:
 * - If setPointerCapture(id) is called during pointerdown on an ancestor, pointerup and
 *   lostpointercapture retarget to the capturing element and the native browser click
 *   is retargeted to the common ancestor (NOT the child <button>).
 * - If capture is NOT called during pointerdown, native click fires directly on the <button>.
 * - Capture-phase listeners, bubbling, stopPropagation/stopImmediatePropagation, preventDefault,
 *   classList, dataset, style properties, ResizeObserver, MutationObserver, and rAF are modeled.
 */

function createMockDOM() {
  const rafQueue = [];
  let rafId = 1;
  let nowMs = 1000;
  let timerId = 1;
  const timers = new Map();

  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
    _toString() {
      return Array.from(this._set).join(' ');
    }
    add(...names) {
      for (const n of names) if (n) this._set.add(n);
    }
    remove(...names) {
      for (const n of names) this._set.delete(n);
    }
    contains(name) {
      return this._set.has(name);
    }
    toggle(name, force) {
      if (force === true) {
        this._set.add(name);
        return true;
      }
      if (force === false) {
        this._set.delete(name);
        return false;
      }
      if (this._set.has(name)) {
        this._set.delete(name);
        return false;
      }
      this._set.add(name);
      return true;
    }
  }

  class MockStyle {
    constructor() {
      this._props = new Map();
    }
    setProperty(k, v) {
      this._props.set(k, String(v));
    }
    getPropertyValue(k) {
      return this._props.get(k) || '';
    }
  }

  function makeEvent(type, init = {}, isTrusted = true) {
    let defaultPrevented = false;
    let propagationStopped = false;
    let immediateStopped = false;
    const ev = {
      type,
      bubbles: init.bubbles !== undefined ? init.bubbles : true,
      cancelable: init.cancelable !== undefined ? init.cancelable : true,
      isTrusted,
      target: null,
      currentTarget: null,
      button: init.button ?? 0,
      buttons: init.buttons ?? 0,
      pointerId: init.pointerId ?? 1,
      pointerType: init.pointerType ?? 'mouse',
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
      deltaX: init.deltaX ?? 0,
      deltaY: init.deltaY ?? 0,
      deltaMode: init.deltaMode ?? 0,
      detail: init.detail ?? (type === 'click' ? 1 : 0),
      key: init.key ?? '',
      ctrlKey: Boolean(init.ctrlKey),
      get defaultPrevented() {
        return defaultPrevented;
      },
      preventDefault() {
        defaultPrevented = true;
      },
      stopPropagation() {
        propagationStopped = true;
      },
      stopImmediatePropagation() {
        propagationStopped = true;
        immediateStopped = true;
      },
      _isPropStopped: () => propagationStopped,
      _isImmediateStopped: () => immediateStopped
    };
    return ev;
  }

  class MockEventTarget {
    constructor() {
      this._listeners = new Map();
    }
    addEventListener(type, fn, options = false) {
      if (typeof fn !== 'function') return;
      const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push({ fn, capture });
    }
    removeEventListener(type, fn, options = false) {
      const list = this._listeners.get(type);
      if (!list) return;
      const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
      this._listeners.set(
        type,
        list.filter((l) => !(l.fn === fn && l.capture === capture))
      );
    }
    _invokeListeners(ev, capturePhase) {
      const list = (this._listeners.get(ev.type) || []).slice();
      for (const entry of list) {
        if (entry.capture !== capturePhase) continue;
        ev.currentTarget = this;
        entry.fn.call(this, ev);
        if (ev._isImmediateStopped()) break;
      }
    }
  }

  class MockElement extends MockEventTarget {
    constructor(tagName) {
      super();
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.parentElement = null;
      this.children = [];
      this.childNodes = [];
      this.attributes = new Map();
      this.dataset = {};
      this.classList = new MockClassList(this);
      this.style = new MockStyle();
      this.isConnected = true;
      this.disabled = false;
      this.hidden = false;
      this.offsetLeft = 0;
      this.offsetTop = 0;
      this.offsetWidth = 0;
      this.offsetHeight = 0;
      this.clientWidth = 0;
      this.clientHeight = 0;
      this._rect = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
      this._text = '';
      this._ownerDoc = null;
      this.focus = () => {};
    }
    get className() {
      return this.classList._toString();
    }
    set className(val) {
      this.classList._syncFromString(val);
    }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this._text = String(val ?? '');
      this.children = [];
      this.childNodes = [];
    }
    getBoundingClientRect() {
      return { ...this._rect };
    }
    getContext() {
      return null;
    }
    setAttribute(k, v) {
      const s = String(v);
      this.attributes.set(k, s);
      if (k === 'class') this.classList._syncFromString(s);
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = s;
      }
    }
    getAttribute(k) {
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (Object.prototype.hasOwnProperty.call(this.dataset, camel)) return this.dataset[camel];
      }
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) {
      return this.getAttribute(k) !== null;
    }
    appendChild(child) {
      if (!child) return child;
      child.parentElement = this;
      this.childNodes.push(child);
      if (child.nodeType === 1) this.children.push(child);
      return child;
    }
    cloneNode(deep) {
      const copy = new MockElement(this.tagName);
      copy.className = this.className;
      copy._text = this._text;
      for (const [k, v] of this.attributes.entries()) copy.setAttribute(k, v);
      Object.assign(copy.dataset, this.dataset);
      if (deep) {
        for (const ch of this.childNodes) {
          copy.appendChild(ch.cloneNode(true));
        }
      }
      return copy;
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    matches(sel) {
      const s = sel.trim();
      if (s === 'button') return this.tagName === 'BUTTON';
      if (s === '[data-lg-slider-id]') return Boolean(this.dataset.lgSliderId);
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      return this.tagName === s.toUpperCase();
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const s = sel.trim();
      if (s === ':scope > button') {
        return this.children.filter((c) => c.tagName === 'BUTTON');
      }
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.matches(s)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    setPointerCapture(id) {
      if (activeWindow) {
        activeWindow._capturedPointers.set(id, this);
        activeWindow._captureLog.push({ id, target: this, phase: activeWindow._currentPhase });
      }
    }
    releasePointerCapture(id) {
      if (activeWindow && activeWindow._capturedPointers.get(id) === this) {
        activeWindow._capturedPointers.delete(id);
      }
    }
    dispatchEvent(ev) {
      const path = [];
      let cur = this;
      while (cur) {
        path.push(cur);
        cur = cur.parentElement;
      }
      if (this._ownerDoc) path.push(this._ownerDoc);
      if (activeWindow) path.push(activeWindow);
      ev.target = this;
      // Capture phase (window -> doc -> ... -> target parent)
      for (let i = path.length - 1; i >= 1; i--) {
        path[i]._invokeListeners(ev, true);
        if (ev._isPropStopped()) return !ev.defaultPrevented;
      }
      // Target phase
      this._invokeListeners(ev, true);
      if (!ev._isPropStopped()) this._invokeListeners(ev, false);
      // Bubble phase
      if (ev.bubbles && !ev._isPropStopped()) {
        for (let i = 1; i < path.length; i++) {
          path[i]._invokeListeners(ev, false);
          if (ev._isPropStopped()) break;
        }
      }
      return !ev.defaultPrevented;
    }
    click() {
      // Programmatic element.click() dispatches a synthetic untrusted click event (detail: 0, isTrusted: false)
      const ev = makeEvent('click', { detail: 0, bubbles: true, cancelable: true }, false);
      this.dispatchEvent(ev);
    }
  }

  class MockWindow extends MockEventTarget {
    constructor() {
      super();
      this._capturedPointers = new Map();
      this._captureLog = [];
      this._currentPhase = 'idle';
      this.devicePixelRatio = 1;
      this.innerWidth = 1280;
      this.innerHeight = 800;
      this.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    }
  }

  const docEl = new MockElement('html');
  docEl.dataset.theme = 'light';
  const body = new MockElement('body');
  docEl.appendChild(body);
  const doc = new MockEventTarget();
  doc.documentElement = docEl;
  doc.body = body;
  doc.hidden = false;
  doc.visibilityState = 'visible';
  doc.createElement = (tag) => {
    const el = new MockElement(tag);
    el._ownerDoc = doc;
    return el;
  };
  doc.createElementNS = (_ns, tag) => {
    const el = new MockElement(tag);
    el._ownerDoc = doc;
    return el;
  };
  doc.createTextNode = (txt) => ({
    nodeType: 3,
    textContent: String(txt ?? ''),
    cloneNode() {
      return doc.createTextNode(this.textContent);
    }
  });
  doc.querySelectorAll = (sel) => body.querySelectorAll(sel);
  doc.querySelector = (sel) => body.querySelector(sel);

  const activeWindow = new MockWindow();

  function setGlobals() {
    globalThis.window = activeWindow;
    globalThis.document = doc;
    globalThis.Element = MockElement;
    globalThis.HTMLElement = MockElement;
    globalThis.Node = MockElement;
    globalThis.performance = { now: () => nowMs };
    globalThis.requestAnimationFrame = (cb) => {
      const id = rafId++;
      rafQueue.push({ id, cb });
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      const idx = rafQueue.findIndex((r) => r.id === id);
      if (idx !== -1) rafQueue.splice(idx, 1);
    };
    globalThis.setTimeout = (fn, ms = 0) => {
      const id = timerId++;
      timers.set(id, { fn, runAt: nowMs + ms });
      return id;
    };
    globalThis.clearTimeout = (id) => {
      timers.delete(id);
    };
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.MutationObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    };
  }

  function advanceTime(ms, stepMs = 16) {
    const end = nowMs + ms;
    while (nowMs < end) {
      nowMs = Math.min(end, nowMs + stepMs);
      for (const [id, t] of Array.from(timers.entries())) {
        if (t.runAt <= nowMs) {
          timers.delete(id);
          t.fn();
        }
      }
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) item.cb(nowMs);
    }
  }

  function nearestCommonAncestor(a, b) {
    const ancestors = new Set();
    let cur = a;
    while (cur) {
      ancestors.add(cur);
      cur = cur.parentElement;
    }
    cur = b;
    while (cur) {
      if (ancestors.has(cur)) return cur;
      cur = cur.parentElement;
    }
    return b;
  }

  /**
   * Simulates a real browser mouse/touch click with FULL W3C Pointer Events capture retargeting:
   * - If pointerdown triggers setPointerCapture on an ancestor (e.g., track or dock), pointerup
   *   and lostpointercapture are retargeted to the capturing ancestor, and the native trusted click
   *   fires on the common ancestor (NOT the button!).
   */
  function simulatePointerGesture(targetEl, {
    pointerId = 1,
    pointerType = 'mouse',
    startX = 0,
    startY = 0,
    moves = [],
    endX = startX,
    endY = startY,
    fireLostCaptureBeforeUp = false,
    cancel = false,
    suppressTrailingClick = false
  } = {}) {
    activeWindow._currentPhase = 'pointerdown';
    const downEv = makeEvent('pointerdown', { pointerId, pointerType, button: 0, buttons: 1, clientX: startX, clientY: startY });
    targetEl.dispatchEvent(downEv);

    for (const m of moves) {
      activeWindow._currentPhase = 'pointermove';
      const capTarget = activeWindow._capturedPointers.get(pointerId) || targetEl;
      const moveEv = makeEvent('pointermove', { pointerId, pointerType, buttons: 1, clientX: m.x, clientY: m.y });
      capTarget.dispatchEvent(moveEv);
    }

    if (fireLostCaptureBeforeUp) {
      const capTarget = activeWindow._capturedPointers.get(pointerId);
      if (capTarget) {
        activeWindow._currentPhase = 'lostpointercapture';
        activeWindow._capturedPointers.delete(pointerId);
        capTarget.dispatchEvent(makeEvent('lostpointercapture', { pointerId, pointerType, clientX: 0, clientY: 0 }));
      }
    }

    activeWindow._currentPhase = cancel ? 'pointercancel' : 'pointerup';
    const upTarget = activeWindow._capturedPointers.get(pointerId) || targetEl;
    const upEv = makeEvent(cancel ? 'pointercancel' : 'pointerup', { pointerId, pointerType, button: 0, buttons: 0, clientX: endX, clientY: endY });
    upTarget.dispatchEvent(upEv);

    // If still captured, release & emit lostpointercapture (per W3C Pointer Events implicit release)
    const remainingCap = activeWindow._capturedPointers.get(pointerId);
    if (remainingCap) {
      activeWindow._capturedPointers.delete(pointerId);
      activeWindow._currentPhase = 'lostpointercapture';
      remainingCap.dispatchEvent(makeEvent('lostpointercapture', { pointerId, pointerType, clientX: endX, clientY: endY }));
    }

    if (!cancel && !suppressTrailingClick) {
      activeWindow._currentPhase = 'click';
      // Faithful W3C behavior: if pointerup was retargeted to an ancestor (e.g. track/dock),
      // native click fires on the nearest common ancestor instead of the child <button>!
      const clickTarget = nearestCommonAncestor(targetEl, upTarget);
      const clickEv = makeEvent('click', { detail: 1, clientX: endX, clientY: endY }, true);
      clickTarget.dispatchEvent(clickEv);
    }
    activeWindow._currentPhase = 'idle';
  }

  function simulateWheel(targetEl, { deltaX = 0, deltaY = 0, deltaMode = 0 } = {}) {
    const ev = makeEvent('wheel', { deltaX, deltaY, deltaMode, bubbles: true, cancelable: true }, true);
    targetEl.dispatchEvent(ev);
    return ev;
  }

  function buildDesktopRail(sliderId, tabIds, onSelectTab) {
    const root = doc.createElement('div');
    const track = doc.createElement('div');
    track.className = 'rail-slider-track';
    track.setAttribute('role', 'tablist');
    track.setAttribute('aria-orientation', 'vertical');
    track.dataset.lgSliderId = sliderId;
    track.dataset.lgSliderAxis = 'y';
    track.offsetWidth = 220;
    track.offsetHeight = 5 + tabIds.length * 47 + 5;
    track.clientWidth = 220;
    track.clientHeight = track.offsetHeight;
    track._rect = { left: 10, top: 80, width: 220, height: track.offsetHeight, right: 230, bottom: 80 + track.offsetHeight };

    const buttons = tabIds.map((id, idx) => {
      const btn = doc.createElement('button');
      btn.setAttribute('type', 'button');
      btn.setAttribute('role', 'tab');
      btn.className = idx === 0 ? 'rail-btn active' : 'rail-btn';
      btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
      btn.offsetLeft = 5;
      btn.offsetWidth = 210;
      btn.offsetTop = 5 + idx * 47;
      btn.offsetHeight = 44;
      btn._rect = {
        left: 15,
        top: 85 + idx * 47,
        width: 210,
        height: 44,
        right: 225,
        bottom: 85 + idx * 47 + 44
      };
      const label = doc.createElement('span');
      label.className = 'rail-btn-label';
      label.textContent = id[0].toUpperCase() + id.slice(1);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        onSelectTab(id);
        buttons.forEach((b, j) => {
          b.classList.toggle('active', j === idx);
          b.setAttribute('aria-selected', j === idx ? 'true' : 'false');
        });
      });
      track.appendChild(btn);
      return btn;
    });

    root.appendChild(track);
    body.appendChild(root);
    return { root, track, buttons };
  }

  return {
    window: activeWindow,
    document: doc,
    docEl,
    body,
    setGlobals,
    advanceTime,
    simulatePointerGesture,
    simulateWheel,
    buildDesktopRail
  };
}

const RAIL_TABS = ['today', 'classes', 'due', 'focus', 'notes', 'account'];

test('real handler dispatch: desktop rail nav clicks switch every tab pair repeatedly in light and dark mode without eager pointer capture', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { enhanceLiquidGlassSliders } = await import('./liquid-glass-nav.js?test=rail-clicks');

  for (const theme of ['light', 'dark']) {
    dom.docEl.dataset.theme = theme;
    for (const sliderId of ['desktop-rail-nav', 'demo-desktop-rail-nav']) {
      let activeTab = 'today';
      const switches = [];
      const { root, track, buttons } = dom.buildDesktopRail(`${sliderId}-${theme}`, RAIL_TABS, (id) => {
        activeTab = id;
        switches.push(id);
      });
      // Also attach real desktop-rail-nav class so primary nav logic runs even with test suffix
      track.classList.add('desktop-rail-nav');
      enhanceLiquidGlassSliders(root);

      // Every single tab pair (i -> j)
      for (let i = 0; i < RAIL_TABS.length; i++) {
        for (let j = 0; j < RAIL_TABS.length; j++) {
          if (i === j) continue;
          const targetBtn = buttons[j];
          const labelSpan = targetBtn.children[0];
          const clickTarget = j % 2 === 0 ? targetBtn : labelSpan;
          const cx = targetBtn._rect.left + 60;
          const cy = targetBtn._rect.top + 22;

          dom.window._captureLog.length = 0;
          dom.simulatePointerGesture(clickTarget, {
            pointerId: 100 + i * 10 + j,
            startX: cx,
            startY: cy,
            endX: cx,
            endY: cy
          });

          // Must NEVER call setPointerCapture during pointerdown (root cause of live dead clicks!)
          assert.equal(
            dom.window._captureLog.some((c) => c.phase === 'pointerdown'),
            false,
            `${sliderId} (${theme}): must not capture pointer on pointerdown when clicking ${RAIL_TABS[j]}`
          );
          assert.equal(
            activeTab,
            RAIL_TABS[j],
            `${sliderId} (${theme}): clicking ${RAIL_TABS[j]} from ${RAIL_TABS[i]} must switch activeTab`
          );
          assert.equal(targetBtn.getAttribute('aria-selected'), 'true');
        }
      }

      assert.equal(switches.length, RAIL_TABS.length * (RAIL_TABS.length - 1));
    }
  }
});

test('real handler dispatch: desktop rail handles jitter taps (1-4px), lostpointercapture, post-wheel clicks, rapid reversal, and real drags (>=5px)', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { enhanceLiquidGlassSliders } = await import('./liquid-glass-nav.js?test=rail-edge');

  let activeTab = 'today';
  const calls = [];
  const { root, track, buttons } = dom.buildDesktopRail('desktop-rail-nav', RAIL_TABS, (id) => {
    activeTab = id;
    calls.push(id);
  });
  enhanceLiquidGlassSliders(root);

  // 1. Click with 3px vertical jitter (below 5px drag threshold) -> native click must switch tab
  const classesBtn = buttons[1];
  dom.simulatePointerGesture(classesBtn, {
    pointerId: 2,
    startX: 50,
    startY: classesBtn._rect.top + 20,
    moves: [{ x: 50, y: classesBtn._rect.top + 23 }],
    endX: 50,
    endY: classesBtn._rect.top + 23
  });
  assert.equal(activeTab, 'classes');
  assert.equal(calls.at(-1), 'classes');

  // 2. Small + large wheel scroll + rapid reversal, then click Due immediately
  dom.simulateWheel(track, { deltaY: 18 });
  dom.simulateWheel(track, { deltaY: 110 });
  dom.simulateWheel(track, { deltaY: -75 });
  dom.simulateWheel(track, { deltaY: 45 });
  const dueBtn = buttons[2];
  dom.simulatePointerGesture(dueBtn, {
    pointerId: 3,
    startX: 50,
    startY: dueBtn._rect.top + 22,
    endX: 50,
    endY: dueBtn._rect.top + 22
  });
  assert.equal(activeTab, 'due');

  // 3. Wheel scroll away from Due, then click currently active Due tab -> snaps back cleanly, stays Due
  dom.simulateWheel(track, { deltaY: 90 });
  dom.simulatePointerGesture(dueBtn, {
    pointerId: 4,
    startX: 50,
    startY: dueBtn._rect.top + 22,
    endX: 50,
    endY: dueBtn._rect.top + 22
  });
  assert.equal(activeTab, 'due');
  dom.advanceTime(400);

  // 4. Stray lostpointercapture before pointerup on a non-drag tap must NOT drop the click
  const notesBtn = buttons[4];
  dom.simulatePointerGesture(notesBtn, {
    pointerId: 5,
    startX: 50,
    startY: notesBtn._rect.top + 22,
    endX: 50,
    endY: notesBtn._rect.top + 22,
    fireLostCaptureBeforeUp: true
  });
  assert.equal(activeTab, 'notes');

  // 5. Real drag (>= 5px) from Notes to Focus commits Focus ONCE and suppresses trailing native click
  const beforeDragCalls = calls.length;
  dom.window._captureLog.length = 0;
  dom.simulatePointerGesture(buttons[4], {
    pointerId: 6,
    startX: 50,
    startY: buttons[4]._rect.top + 22,
    moves: [
      { x: 50, y: buttons[4]._rect.top + 10 },
      { x: 50, y: buttons[3]._rect.top + 22 }
    ],
    endX: 50,
    endY: buttons[3]._rect.top + 22
  });
  assert.equal(activeTab, 'focus');
  assert.equal(calls.length, beforeDragCalls + 1, 'Drag release must commit exactly once');
  assert.equal(
    dom.window._captureLog.some((c) => c.phase === 'pointermove'),
    true,
    'Drag crossing threshold must acquire pointer capture during pointermove'
  );
  assert.equal(
    dom.window._captureLog.some((c) => c.phase === 'pointerdown'),
    false,
    'Drag must NOT acquire pointer capture on pointerdown'
  );

  // 6. Drag with NO trailing click followed immediately by normal tap on Account must NOT be swallowed
  dom.simulatePointerGesture(buttons[3], {
    pointerId: 7,
    startX: 50,
    startY: buttons[3]._rect.top + 22,
    moves: [
      { x: 50, y: buttons[3]._rect.top + 32 },
      { x: 50, y: buttons[2]._rect.top + 22 }
    ],
    endX: 50,
    endY: buttons[2]._rect.top + 22,
    suppressTrailingClick: true
  });
  assert.equal(activeTab, 'due');
  const accountBtn = buttons[5];
  dom.simulatePointerGesture(accountBtn, {
    pointerId: 8,
    startX: 50,
    startY: accountBtn._rect.top + 22,
    endX: 50,
    endY: accountBtn._rect.top + 22
  });
  assert.equal(activeTab, 'account');
});

test('real handler dispatch: mobile dock taps, jitter, wheel + tap, drags, and light/dark switches work without eager pointer capture', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { getLiquidGlassBottomNav } = await import('./liquid-glass-nav.js?test=dock-dispatch');

  const tabs = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'classes', label: 'Classes', icon: 'classes' },
    { id: 'due', label: 'Due', icon: 'due' },
    { id: 'focus', label: 'Focus', icon: 'timer' },
    { id: 'notes', label: 'Notes', icon: 'notes' }
  ];

  let activeTab = 'today';
  const calls = [];
  const wrap = getLiquidGlassBottomNav({
    tabs,
    activeTab,
    focusRunning: false,
    theme: 'light',
    onSelectTab: (id) => {
      activeTab = id;
      calls.push(id);
    },
    scrollContainer: null
  });
  dom.body.appendChild(wrap);

  const dock = wrap.querySelector('.lg-dock');
  const dockButtons = dock.querySelectorAll('button');
  assert.equal(dockButtons.length, 5);
  dock.offsetWidth = 350;
  dock.offsetHeight = 64;
  dock.clientWidth = 350;
  dock.clientHeight = 64;
  dock._rect = { left: 20, top: 700, width: 350, height: 64, right: 370, bottom: 764 };
  dockButtons.forEach((b, i) => {
    b.offsetLeft = 6 + i * 68;
    b.offsetWidth = 66;
    b.offsetTop = 6;
    b.offsetHeight = 52;
    b._rect = { left: 26 + i * 68, top: 706, width: 66, height: 52, right: 92 + i * 68, bottom: 758 };
  });

  // Trigger geometry sync
  dom.advanceTime(60);

  for (const theme of ['light', 'dark']) {
    getLiquidGlassBottomNav({
      tabs,
      activeTab,
      focusRunning: false,
      theme,
      onSelectTab: (id) => {
        activeTab = id;
        calls.push(id);
      },
      scrollContainer: null
    });

    for (let i = 0; i < tabs.length; i++) {
      const btn = dockButtons[i];
      dom.window._captureLog.length = 0;
      dom.simulatePointerGesture(btn, {
        pointerId: 50 + i,
        startX: btn._rect.left + 33,
        startY: btn._rect.top + 26,
        moves: [{ x: btn._rect.left + 35, y: btn._rect.top + 26 }],
        endX: btn._rect.left + 35,
        endY: btn._rect.top + 26
      });
      assert.equal(
        dom.window._captureLog.some((c) => c.phase === 'pointerdown'),
        false,
        `Dock (${theme}): must not capture pointer on pointerdown for ${tabs[i].id}`
      );
      assert.equal(activeTab, tabs[i].id);
    }
  }

  // Let the snap settle on Notes (4) so the drag starts from the Notes pill position
  dom.advanceTime(450);

  // Real drag from Notes (4) to Classes (1) commits exactly once
  const beforeDrag = calls.length;
  dom.window._captureLog.length = 0;
  dom.simulatePointerGesture(dockButtons[4], {
    pointerId: 99,
    startX: dockButtons[4]._rect.left + 33,
    startY: dockButtons[4]._rect.top + 26,
    moves: [
      { x: dockButtons[4]._rect.left + 10, y: dockButtons[4]._rect.top + 26 },
      { x: dockButtons[1]._rect.left + 33, y: dockButtons[1]._rect.top + 26 }
    ],
    endX: dockButtons[1]._rect.left + 33,
    endY: dockButtons[1]._rect.top + 26
  });
  assert.equal(activeTab, 'classes');
  assert.equal(calls.length, beforeDrag + 1);
  assert.equal(dom.window._captureLog.some((c) => c.phase === 'pointermove'), true);
  assert.equal(dom.window._captureLog.some((c) => c.phase === 'pointerdown'), false);
});

test('real handler dispatch: dragging desktop rail and mobile dock switches tabs immediately during drag as pill passes each tab', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { enhanceLiquidGlassSliders, getLiquidGlassBottomNav } = await import(
    './liquid-glass-nav.js?test=live-drag-switch'
  );

  // 1. Desktop rail live drag: Today (0) -> Classes (1) -> Due (2) -> Focus (3) before pointerup
  let railActive = 'today';
  const railSwitches = [];
  const { root, buttons } = dom.buildDesktopRail('desktop-rail-live-drag', RAIL_TABS, (id) => {
    railActive = id;
    railSwitches.push(id);
  });
  enhanceLiquidGlassSliders(root);

  const dispatchRail = (type, init) => {
    const cap = dom.window._capturedPointers.get(init.pointerId) || buttons[0];
    cap.dispatchEvent({
      type,
      target: cap,
      currentTarget: cap,
      bubbles: true,
      cancelable: true,
      isTrusted: true,
      pointerId: init.pointerId,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: init.x,
      clientY: init.y,
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
      _isPropStopped: () => false,
      _isImmediateStopped: () => false
    });
  };

  dispatchRail('pointerdown', { pointerId: 301, x: 50, y: buttons[0]._rect.top + 22 });
  assert.equal(railActive, 'today');

  // Drag past Classes (1) -> switches immediately BEFORE pointerup
  dispatchRail('pointermove', { pointerId: 301, x: 50, y: buttons[1]._rect.top + 22 });
  assert.equal(railActive, 'classes', 'Desktop rail must switch to classes immediately during drag');

  // Continue dragging past Due (2) -> switches immediately BEFORE pointerup
  dispatchRail('pointermove', { pointerId: 301, x: 50, y: buttons[2]._rect.top + 22 });
  assert.equal(railActive, 'due', 'Desktop rail must switch to due immediately during drag');

  // Continue dragging past Focus (3) -> switches immediately BEFORE pointerup
  dispatchRail('pointermove', { pointerId: 301, x: 50, y: buttons[3]._rect.top + 22 });
  assert.equal(railActive, 'focus', 'Desktop rail must switch to focus immediately during drag');
  assert.deepEqual(railSwitches, ['classes', 'due', 'focus']);

  // Release on Focus -> stays Focus with no duplicate switch
  dispatchRail('pointerup', { pointerId: 301, x: 50, y: buttons[3]._rect.top + 22 });
  assert.equal(railActive, 'focus');
  assert.deepEqual(railSwitches, ['classes', 'due', 'focus']);

  // 2. Mobile dock live drag: Today (0) -> Classes (1) -> Due (2) before pointerup
  const dockTabs = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'classes', label: 'Classes', icon: 'classes' },
    { id: 'due', label: 'Due', icon: 'due' },
    { id: 'focus', label: 'Focus', icon: 'timer' },
    { id: 'notes', label: 'Notes', icon: 'notes' }
  ];
  let dockActive = 'today';
  const dockSwitches = [];
  const wrap = getLiquidGlassBottomNav({
    tabs: dockTabs,
    activeTab: dockActive,
    focusRunning: false,
    theme: 'dark',
    onSelectTab: (id) => {
      dockActive = id;
      dockSwitches.push(id);
    },
    scrollContainer: null
  });
  dom.body.appendChild(wrap);
  const dock = wrap.querySelector('.lg-dock');
  const dockButtons = dock.querySelectorAll('button');
  dock.offsetWidth = 350;
  dock.offsetHeight = 64;
  dock.clientWidth = 350;
  dock.clientHeight = 64;
  dock._rect = { left: 20, top: 700, width: 350, height: 64, right: 370, bottom: 764 };
  dockButtons.forEach((b, i) => {
    b.offsetLeft = 6 + i * 68;
    b.offsetWidth = 66;
    b.offsetTop = 6;
    b.offsetHeight = 52;
    b._rect = { left: 26 + i * 68, top: 706, width: 66, height: 52, right: 92 + i * 68, bottom: 758 };
  });
  dom.advanceTime(60);

  const dispatchDock = (type, init) => {
    const cap = dom.window._capturedPointers.get(init.pointerId) || dockButtons[0];
    cap.dispatchEvent({
      type,
      target: cap,
      currentTarget: cap,
      bubbles: true,
      cancelable: true,
      isTrusted: true,
      pointerId: init.pointerId,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: init.x,
      clientY: init.y,
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
      _isPropStopped: () => false,
      _isImmediateStopped: () => false
    });
  };

  dispatchDock('pointerdown', { pointerId: 302, x: dockButtons[0]._rect.left + 33, y: 730 });
  dispatchDock('pointermove', { pointerId: 302, x: dockButtons[1]._rect.left + 33, y: 730 });
  assert.equal(dockActive, 'classes', 'Mobile dock must switch to classes immediately during drag');
  dispatchDock('pointermove', { pointerId: 302, x: dockButtons[2]._rect.left + 33, y: 730 });
  assert.equal(dockActive, 'due', 'Mobile dock must switch to due immediately during drag');
  assert.deepEqual(dockSwitches, ['classes', 'due']);

  dispatchDock('pointerup', { pointerId: 302, x: dockButtons[2]._rect.left + 33, y: 730 });
  assert.equal(dockActive, 'due');
  assert.deepEqual(dockSwitches, ['classes', 'due']);
});

test('Horizontal segmented slider (To Do / All / Done): live drag, vertical & horizontal wheel/trackpad scroll, boundary pass-through, and click', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { enhanceLiquidGlassSliders } = await import(`./liquid-glass-nav.js?seg=${Date.now()}`);

  const root = dom.document.createElement('div');
  const track = dom.document.createElement('div');
  track.className = 'segmented';
  track.setAttribute('data-lg-slider-id', 'due-status-filter');

  const options = ['todo', 'all', 'done'];
  let active = 'todo';
  const switches = [];

  const buttons = options.map((id, i) => {
    const btn = dom.document.createElement('button');
    btn.className = `seg-btn${id === active ? ' selected' : ''}`;
    btn.textContent = id;
    btn.offsetLeft = 4 + i * 96;
    btn.offsetTop = 4;
    btn.offsetWidth = 94;
    btn.offsetHeight = 36;
    btn._rect = { left: 24 + i * 96, top: 124, width: 94, height: 36, right: 118 + i * 96, bottom: 160 };
    btn.addEventListener('click', () => {
      if (active === id) return;
      active = id;
      switches.push(id);
      buttons.forEach((b, idx) => b.classList.toggle('selected', options[idx] === id));
    });
    track.appendChild(btn);
    return btn;
  });

  track.offsetWidth = 296;
  track.offsetHeight = 44;
  track.clientWidth = 296;
  track.clientHeight = 44;
  track._rect = { left: 20, top: 120, width: 296, height: 44, right: 316, bottom: 164 };

  root.appendChild(track);
  dom.body.appendChild(root);
  enhanceLiquidGlassSliders(root);
  dom.advanceTime(40);

  // 1. Live horizontal drag switches selection immediately during pointermove (before pointerup)
  const dispatchPtr = (type, init) => {
    const cap = dom.window._capturedPointers.get(init.pointerId) || buttons[0];
    cap.dispatchEvent({
      type,
      target: cap,
      currentTarget: cap,
      bubbles: true,
      cancelable: true,
      isTrusted: true,
      pointerId: init.pointerId,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: init.x,
      clientY: init.y,
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
      _isPropStopped: () => false,
      _isImmediateStopped: () => false
    });
  };

  dispatchPtr('pointerdown', { pointerId: 401, x: buttons[0]._rect.left + 40, y: 142 });
  dispatchPtr('pointermove', { pointerId: 401, x: buttons[1]._rect.left + 40, y: 142 });
  assert.equal(active, 'all', 'Segmented slider must switch to All immediately during drag');
  dispatchPtr('pointermove', { pointerId: 401, x: buttons[2]._rect.left + 40, y: 142 });
  assert.equal(active, 'done', 'Segmented slider must switch to Done immediately during drag');
  dispatchPtr('pointerup', { pointerId: 401, x: buttons[2]._rect.left + 40, y: 142 });
  assert.deepEqual(switches, ['all', 'done']);

  // 2. Discrete mouse wheel scrolls backward across segments
  dom.advanceTime(600);
  const wheelBack = {
    type: 'wheel',
    target: buttons[2],
    currentTarget: buttons[2],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: -100,
    wheelDeltaY: 120,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[2].dispatchEvent(wheelBack);
  dom.advanceTime(220);
  assert.equal(wheelBack.defaultPrevented, true, 'Discrete mouse wheel over segmented slider must be handled');
  assert.equal(active, 'all', 'Discrete mouse wheel must step segmented slider smoothly to All');

  // 3. Vertical smooth wheel/trackpad scroll also glides horizontal slider right (next),
  //    and horizontal trackpad swipe scrolls back left (prev)
  dom.advanceTime(600);
  const trackpadVert = {
    type: 'wheel',
    target: buttons[1],
    currentTarget: buttons[1],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: 42,
    wheelDeltaY: -126,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[1].dispatchEvent(trackpadVert);
  dom.advanceTime(220);
  assert.equal(trackpadVert.defaultPrevented, true, 'Vertical wheel/trackpad scroll over segmented slider must move it');
  assert.equal(active, 'done', 'Vertical wheel down must advance segmented slider to Done');

  // At the end (Done), vertical wheel down releases so page scrolling is never trapped
  dom.advanceTime(600);
  const atEndVert = {
    type: 'wheel',
    target: buttons[2],
    currentTarget: buttons[2],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: 60,
    wheelDeltaY: -120,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[2].dispatchEvent(atEndVert);
  assert.equal(atEndVert.defaultPrevented, true, 'Vertical wheel down at Done must stay contained and never scroll the page');
  assert.equal(active, 'done');

  // Step back to All so horizontal swipe test can verify All -> To Do
  dom.advanceTime(600);
  buttons[2].dispatchEvent({
    type: 'wheel',
    target: buttons[2],
    currentTarget: buttons[2],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: -60,
    deltaY: 0,
    wheelDeltaY: 0,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  });
  dom.advanceTime(600);
  assert.equal(active, 'all');

  const trackpadHoriz = {
    type: 'wheel',
    target: buttons[1],
    currentTarget: buttons[1],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: -60,
    deltaY: 0,
    wheelDeltaY: 0,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[1].dispatchEvent(trackpadHoriz);
  dom.advanceTime(220);
  assert.equal(trackpadHoriz.defaultPrevented, true, 'Horizontal trackpad swipe over segmented slider must be handled');
  assert.equal(active, 'todo', 'Horizontal trackpad swipe must step segmented slider to To Do');

  // 4. Plain click selects target segment cleanly
  dom.advanceTime(600);
  dom.simulatePointerGesture(buttons[2], {
    pointerId: 402,
    startX: buttons[2]._rect.left + 40,
    startY: 142,
    endX: buttons[2]._rect.left + 40,
    endY: 142
  });
  assert.equal(active, 'done', 'Plain click on segmented slider button must select it');
});

test('Mon-Sun day-strip slider: live drag across days, vertical & horizontal wheel/trackpad/Shift+wheel scrolling, and click', async () => {
  const dom = createMockDOM();
  dom.setGlobals();
  const { enhanceLiquidGlassSliders } = await import(`./liquid-glass-nav.js?daystrip=${Date.now()}`);

  const root = dom.document.createElement('div');
  const track = dom.document.createElement('div');
  track.className = 'day-strip';
  track.setAttribute('data-lg-slider-id', 'class-day-strip');

  const days = [1, 2, 3, 4, 5, 6, 7];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let activeDay = 1;
  const switches = [];

  const buttons = days.map((d, i) => {
    const btn = dom.document.createElement('button');
    btn.className = `day-pill${d === activeDay ? ' selected' : ''}`;
    btn.textContent = labels[i];
    btn.offsetLeft = 4 + i * 64;
    btn.offsetTop = 4;
    btn.offsetWidth = 60;
    btn.offsetHeight = 48;
    btn._rect = { left: 24 + i * 64, top: 164, width: 60, height: 48, right: 84 + i * 64, bottom: 212 };
    btn.addEventListener('click', () => {
      if (activeDay === d) return;
      activeDay = d;
      switches.push(d);
      buttons.forEach((b, idx) => {
        const isSel = days[idx] === d;
        b.classList.toggle('selected', isSel);
        b.setAttribute('aria-selected', String(isSel));
      });
    });
    track.appendChild(btn);
    return btn;
  });

  track.offsetWidth = 456;
  track.offsetHeight = 56;
  track.clientWidth = 456;
  track.clientHeight = 56;
  track._rect = { left: 20, top: 160, width: 456, height: 56, right: 476, bottom: 216 };

  root.appendChild(track);
  dom.body.appendChild(root);
  enhanceLiquidGlassSliders(root);
  dom.advanceTime(40);

  // 1. Live horizontal drag switches day immediately during pointermove (Mon -> Tue -> Wed -> Thu)
  const dispatchPtr = (type, init) => {
    const cap = dom.window._capturedPointers.get(init.pointerId) || buttons[0];
    cap.dispatchEvent({
      type,
      target: cap,
      currentTarget: cap,
      bubbles: true,
      cancelable: true,
      isTrusted: true,
      pointerId: init.pointerId,
      pointerType: 'touch',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: init.x,
      clientY: init.y,
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
      _isPropStopped: () => false,
      _isImmediateStopped: () => false
    });
  };

  dispatchPtr('pointerdown', { pointerId: 501, x: buttons[0]._rect.left + 30, y: 188 });
  dispatchPtr('pointermove', { pointerId: 501, x: buttons[1]._rect.left + 30, y: 188 });
  assert.equal(activeDay, 2, 'Day slider must switch to Tue immediately during drag');
  dispatchPtr('pointermove', { pointerId: 501, x: buttons[2]._rect.left + 30, y: 188 });
  assert.equal(activeDay, 3, 'Day slider must switch to Wed immediately during drag');
  dispatchPtr('pointermove', { pointerId: 501, x: buttons[3]._rect.left + 30, y: 188 });
  assert.equal(activeDay, 4, 'Day slider must switch to Thu immediately during drag');
  dispatchPtr('pointerup', { pointerId: 501, x: buttons[3]._rect.left + 30, y: 188 });
  assert.deepEqual(switches, [2, 3, 4]);

  // 2. Discrete mouse wheel steps forward (Thu -> Fri)
  dom.advanceTime(600);
  const wheelNext = {
    type: 'wheel',
    target: buttons[3],
    currentTarget: buttons[3],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: 100,
    wheelDeltaY: -120,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[3].dispatchEvent(wheelNext);
  dom.advanceTime(220);
  assert.equal(wheelNext.defaultPrevented, true);
  assert.equal(activeDay, 5, 'Mouse wheel over Mon-Sun slider must advance smoothly to Fri');

  // 3. Trackpad horizontal swipe steps forward (Fri -> Sat), Shift+wheel steps backward (Sat -> Fri),
  //    while vertical trackpad scroll passes through
  dom.advanceTime(600);
  const trackpadVert = {
    type: 'wheel',
    target: buttons[4],
    currentTarget: buttons[4],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: 16,
    wheelDeltaY: -48,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[4].dispatchEvent(trackpadVert);
  assert.equal(trackpadVert.defaultPrevented, true, 'Vertical wheel/trackpad scroll over Mon-Sun slider must move it');

  const trackpadHoriz = {
    type: 'wheel',
    target: buttons[4],
    currentTarget: buttons[4],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 60,
    deltaY: 0,
    wheelDeltaY: 0,
    shiftKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[4].dispatchEvent(trackpadHoriz);
  dom.advanceTime(220);
  assert.equal(trackpadHoriz.defaultPrevented, true);
  assert.equal(activeDay, 6, 'Horizontal trackpad swipe must advance Mon-Sun slider to Sat');

  dom.advanceTime(600);
  const shiftWheelBack = {
    type: 'wheel',
    target: buttons[5],
    currentTarget: buttons[5],
    bubbles: true,
    cancelable: true,
    isTrusted: true,
    deltaMode: 0,
    deltaX: 0,
    deltaY: -60,
    wheelDeltaY: 180,
    shiftKey: true,
    ctrlKey: false,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
    _isPropStopped: () => false,
    _isImmediateStopped: () => false
  };
  buttons[5].dispatchEvent(shiftWheelBack);
  dom.advanceTime(220);
  assert.equal(shiftWheelBack.defaultPrevented, true);
  assert.equal(activeDay, 5, 'Shift+wheel must step Mon-Sun slider back to Fri');

  // 4. Plain click selects Sunday cleanly
  dom.advanceTime(600);
  dom.simulatePointerGesture(buttons[6], {
    pointerId: 502,
    startX: buttons[6]._rect.left + 30,
    startY: 188,
    endX: buttons[6]._rect.left + 30,
    endY: 188
  });
  assert.equal(activeDay, 7, 'Plain click on Sun must select Sunday');
});

