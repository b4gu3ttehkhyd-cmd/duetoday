import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function createTransitionEnv({ reducedMotion = false, supportsViewTransition = true } = {}) {
  const animations = [];
  const scrollCalls = [];
  const appendedNodes = [];
  const skippedTransitions = [];
  const classSet = new Set();

  class FakeElement {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.className = '';
      this._style = new Map();
      this._classes = new Set();
      this.removed = false;
      this.style = {
        setProperty: (k, v) => this._style.set(k, String(v)),
        getPropertyValue: (k) => this._style.get(k) || ''
      };
      this.classList = {
        add: (...names) => names.forEach((n) => this._classes.add(n)),
        remove: (...names) => names.forEach((n) => this._classes.delete(n)),
        contains: (n) => this._classes.has(n)
      };
    }
    getBoundingClientRect() {
      return { left: 220, top: 72, width: 160, height: 44 };
    }
    querySelector() {
      return null;
    }
    remove() {
      this.removed = true;
    }
  }

  const docEl = {
    classList: {
      add: (...names) => names.forEach((n) => classSet.add(n)),
      remove: (...names) => names.forEach((n) => classSet.delete(n)),
      contains: (n) => classSet.has(n)
    },
    animate: (keyframes, options) => {
      animations.push({ keyframes, options });
      return {};
    }
  };

  let vtCount = 0;
  const vtHandles = [];

  const doc = {
    documentElement: docEl,
    body: {
      appendChild: (node) => {
        appendedNodes.push(node);
        return node;
      }
    },
    createElement: (tag) => new FakeElement(tag),
    addEventListener: () => {}
  };

  if (supportsViewTransition) {
    doc.startViewTransition = (cb) => {
      const id = ++vtCount;
      cb();
      let resolveFinish;
      const finished = new Promise((res) => {
        resolveFinish = res;
      });
      const handle = {
        id,
        ready: Promise.resolve(),
        finished,
        skipTransition: () => {
          skippedTransitions.push(id);
          resolveFinish();
        },
        _finish: () => resolveFinish()
      };
      vtHandles.push(handle);
      return handle;
    };
  }

  const win = {
    innerWidth: 1440,
    innerHeight: 900,
    scrollY: 0,
    matchMedia: (q) => ({
      matches: q.includes('prefers-reduced-motion') ? reducedMotion : false
    }),
    scrollTo: (...args) => {
      scrollCalls.push(args);
    }
  };

  globalThis.window = win;
  globalThis.document = doc;
  globalThis.Element = FakeElement;
  globalThis.requestAnimationFrame = (cb) => {
    cb(0);
    return 1;
  };

  return {
    animations,
    scrollCalls,
    appendedNodes,
    skippedTransitions,
    classSet,
    vtHandles,
    FakeElement
  };
}

test('runPageMorphTransition uses circular View Transition morph from click origin with zero auto-scroll', async () => {
  const env = createTransitionEnv({ reducedMotion: false, supportsViewTransition: true });
  const { runPageMorphTransition } = await import(`../web/js/motion-effects.js?morph=${Date.now()}`);

  let swapped = false;
  runPageMorphTransition({ clientX: 312, clientY: 148 }, () => {
    swapped = true;
  });

  assert.equal(swapped, true);
  assert.equal(env.vtHandles.length, 1);
  assert.equal(env.classSet.has('route-wiping'), true);
  assert.equal(env.scrollCalls.length, 0, 'Page morph transition must never auto-scroll');

  await Promise.resolve();
  await Promise.resolve();

  assert.equal(env.animations.length, 2);
  const newAnim = env.animations.find((a) => a.options.pseudoElement === '::view-transition-new(root)');
  const oldAnim = env.animations.find((a) => a.options.pseudoElement === '::view-transition-old(root)');
  assert.ok(newAnim, 'Must animate ::view-transition-new(root) clipPath');
  assert.ok(newAnim.keyframes.clipPath[0].includes('312px 148px'));
  assert.equal(newAnim.options.easing, 'cubic-bezier(0.16, 1, 0.3, 1)');
  assert.ok(oldAnim, 'Must subtly morph ::view-transition-old(root)');

  env.vtHandles[0]._finish();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(env.classSet.has('route-wiping'), false);
});

test('runPageMorphTransition interrupts an in-flight transition on rapid page switching instead of dropping clicks', async () => {
  const env = createTransitionEnv({ reducedMotion: false, supportsViewTransition: true });
  const { runPageMorphTransition } = await import(`../web/js/motion-effects.js?rapid=${Date.now()}`);

  const pages = [];
  runPageMorphTransition({ clientX: 200, clientY: 110 }, () => pages.push('features-overview'));
  runPageMorphTransition({ clientX: 460, clientY: 110 }, () => pages.push('features-showcase'));

  assert.deepEqual(pages, ['features-overview', 'features-showcase']);
  assert.deepEqual(env.skippedTransitions, [1], 'Previous transition should be cleanly skipped on rapid navigation');
  assert.equal(env.vtHandles.length, 2);

  env.vtHandles[1]._finish();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(env.classSet.has('route-wiping'), false);
});

test('runPageMorphTransition falls back to radial veil when View Transitions API is unavailable', async () => {
  const env = createTransitionEnv({ reducedMotion: false, supportsViewTransition: false });
  const { runPageMorphTransition } = await import(`../web/js/motion-effects.js?fallback=${Date.now()}`);

  let swapped = false;
  runPageMorphTransition({ clientX: 280, clientY: 130 }, () => {
    swapped = true;
  });

  assert.equal(swapped, true);
  assert.equal(env.appendedNodes.length, 1);
  assert.equal(env.appendedNodes[0].className, 'theme-wipe-veil is-route-wipe');
  assert.equal(env.appendedNodes[0].classList.contains('is-expanding'), true);
  assert.equal(env.scrollCalls.length, 0);
});

test('runPageMorphTransition respects prefers-reduced-motion by switching immediately with no animation', async () => {
  const env = createTransitionEnv({ reducedMotion: true, supportsViewTransition: true });
  const { runPageMorphTransition } = await import(`../web/js/motion-effects.js?reduced=${Date.now()}`);

  let swapped = false;
  runPageMorphTransition({ clientX: 300, clientY: 120 }, () => {
    swapped = true;
  });

  assert.equal(swapped, true);
  assert.equal(env.vtHandles.length, 0);
  assert.equal(env.animations.length, 0);
  assert.equal(env.appendedNodes.length, 0);
  assert.equal(env.scrollCalls.length, 0);
});

test('landing.js and app.js wire runPageMorphTransition across dropdown/internal pages without auto-scrolling', () => {
  const landingSrc = fs.readFileSync(path.resolve('web/js/landing.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('web/js/app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.resolve('web/styles.css'), 'utf8');

  assert.match(landingSrc, /import\s*\{\s*runPageMorphTransition\s*\}\s*from\s*'\.\/motion-effects\.js\?v=1'/);
  assert.match(landingSrc, /runPageMorphTransition\(triggerElOrEvent,\s*applyPageSwap/);
  assert.match(landingSrc, /navigateLandingPage\(opt\.pageId,\s*e\)/);
  assert.doesNotMatch(landingSrc, /behavior:\s*'smooth'/, 'Landing navigation must never smooth-scroll automatically');
  assert.doesNotMatch(landingSrc, /scrollIntoView/, 'Landing navigation must never auto-scroll elements into view');

  assert.match(appSrc, /runPageMorphTransition/);
  assert.match(appSrc, /suppressSwarmIntroForCurrentLoad/);
  assert.match(cssSrc, /@view-transition\s*\{\s*navigation:\s*auto;\s*\}/);
  assert.match(cssSrc, /html\.route-wiping,\s*html\.route-wiping body\s*\{\s*overflow-x:\s*clip;/);
});
