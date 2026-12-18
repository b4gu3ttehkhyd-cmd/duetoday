import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeToggleSquashMetrics,
  computeLeadingEdgeVelocityBias,
  computeLeadingEdgePillGeometry,
  resolveSkeletonHandoffState,
  transitionAsyncButtonState,
  computeSearchExpandState,
  computeMagneticOffset,
  stepMagneticSpring,
  MAGNETIC_MAX_OFFSET_PX
} from './motion-part3-math.js';

test('1. Toggle squash stretches on state change and respects reduced motion', () => {
  const on = computeToggleSquashMetrics({ checked: true, prevChecked: false, reducedMotion: false });
  assert.equal(on.shouldAnimate, true);
  assert.equal(on.direction, 1);
  assert.ok(on.stretchScaleX > 1.15 && on.stretchScaleX < 1.45);
  assert.ok(on.squashScaleY > 0.75 && on.squashScaleY < 0.95);

  const off = computeToggleSquashMetrics({ checked: false, prevChecked: true, reducedMotion: false });
  assert.equal(off.shouldAnimate, true);
  assert.equal(off.direction, -1);

  const same = computeToggleSquashMetrics({ checked: true, prevChecked: true, reducedMotion: false });
  assert.equal(same.shouldAnimate, false);

  const reduced = computeToggleSquashMetrics({ checked: true, prevChecked: false, reducedMotion: true });
  assert.equal(reduced.shouldAnimate, false);
  assert.equal(reduced.stretchScaleX, 1);
  assert.equal(reduced.squashScaleY, 1);
});

test('2a. Leading-edge velocity bias leads in travel direction and stays clamped', () => {
  const movingRight = computeLeadingEdgeVelocityBias({
    pos: 100,
    size: 80,
    velocity: 600,
    stretchGain: 0.2,
    minPos: 0,
    maxPos: 400
  });
  // Extra width = 16px; trailing edge shifts left by ~4.48px, front right edge pushes right by ~11.52px
  assert.ok(movingRight.extendedSize > 95);
  assert.ok(movingRight.offsetPos < 100);
  const rightExtension = (movingRight.offsetPos + movingRight.extendedSize) - (100 + 80);
  const leftExtension = 100 - movingRight.offsetPos;
  assert.ok(rightExtension > leftExtension * 2, 'front/right edge must lead when moving right');
  assert.ok(movingRight.crossScale < 1 && movingRight.crossScale > 0.85);

  const movingLeft = computeLeadingEdgeVelocityBias({
    pos: 180,
    size: 80,
    velocity: -600,
    stretchGain: 0.2,
    minPos: 0,
    maxPos: 400
  });
  const leftLead = 180 - movingLeft.offsetPos;
  const rightTrail = (movingLeft.offsetPos + movingLeft.extendedSize) - (180 + 80);
  assert.ok(leftLead > rightTrail * 2, 'front/left edge must lead when moving left');

  const clampedRight = computeLeadingEdgeVelocityBias({
    pos: 320,
    size: 80,
    velocity: 900,
    stretchGain: 0.25,
    minPos: 0,
    maxPos: 400
  });
  assert.ok(clampedRight.offsetPos + clampedRight.extendedSize <= 400.001);

  const reduced = computeLeadingEdgeVelocityBias({
    pos: 100,
    size: 80,
    velocity: 800,
    stretchGain: 0.25,
    minPos: 0,
    maxPos: 400,
    reducedMotion: true
  });
  assert.equal(reduced.extendedSize, 80);
  assert.equal(reduced.offsetPos, 100);
  assert.equal(reduced.crossScale, 1);
});

test('2b. Tab pill glide front edge leads horizontally and handles wrapped rows safely', () => {
  const fromRect = { left: 10, top: 4, width: 80, height: 36 };
  const toRect = { left: 190, top: 4, width: 90, height: 36 };

  const mid = computeLeadingEdgePillGeometry({ fromRect, toRect, progress: 0.45 });
  assert.equal(mid.wrapped, false);
  // Mid-glide should stretch wider than both endpoints as the front edge leads
  assert.ok(mid.width > 95, `expected front-edge lead stretch, got width=${mid.width}`);
  assert.ok(mid.left >= fromRect.left && mid.left <= toRect.left);

  // Moving left: left edge leads ahead of right edge
  const midBack = computeLeadingEdgePillGeometry({ fromRect: toRect, toRect: fromRect, progress: 0.45 });
  assert.ok(midBack.width > 95, `expected front-edge lead stretch moving left, got width=${midBack.width}`);

  // Wrapped row fallback
  const wrappedRect = { left: 10, top: 48, width: 80, height: 36 };
  const wrappedMid = computeLeadingEdgePillGeometry({ fromRect, toRect: wrappedRect, progress: 0.5 });
  assert.equal(wrappedMid.wrapped, true);
  assert.equal(wrappedMid.width, 80);

  // Reduced motion snaps immediately
  const reduced = computeLeadingEdgePillGeometry({ fromRect, toRect, progress: 0.2, reducedMotion: true });
  assert.equal(reduced.left, toRect.left);
  assert.equal(reduced.width, toRect.width);
});

test('3. Skeleton handoff is fail-safe for errors and empty results', () => {
  assert.deepEqual(
    resolveSkeletonHandoffState({ isLoading: true, hasData: false, hasError: false, wasShowingSkeleton: false }),
    { mode: 'skeleton', animateHandoff: false }
  );
  assert.deepEqual(
    resolveSkeletonHandoffState({ isLoading: false, hasData: true, hasError: false, wasShowingSkeleton: true }),
    { mode: 'content', animateHandoff: true }
  );
  // Fail-safe on error even if isLoading somehow stays true
  assert.deepEqual(
    resolveSkeletonHandoffState({ isLoading: true, hasData: false, hasError: true, wasShowingSkeleton: true }),
    { mode: 'error', animateHandoff: true }
  );
  // Fail-safe on empty result
  assert.deepEqual(
    resolveSkeletonHandoffState({ isLoading: false, hasData: false, hasError: false, wasShowingSkeleton: true }),
    { mode: 'empty', animateHandoff: true }
  );
});

test('4. Async button state machine prevents double-submit and recovers cleanly on error', () => {
  const s1 = transitionAsyncButtonState('idle', 'start');
  assert.deepEqual(s1, { phase: 'busy', accepted: true, disabled: true });

  // Double-submit rejected while busy
  const dupBusy = transitionAsyncButtonState('busy', 'start');
  assert.deepEqual(dupBusy, { phase: 'busy', accepted: false, disabled: true });

  // Transition to success stays disabled to block rapid double-submit
  const s2 = transitionAsyncButtonState('busy', 'succeed');
  assert.deepEqual(s2, { phase: 'success', accepted: true, disabled: true });

  const dupSuccess = transitionAsyncButtonState('success', 'start');
  assert.deepEqual(dupSuccess, { phase: 'success', accepted: false, disabled: true });

  // Error immediately restores usability
  const err = transitionAsyncButtonState('busy', 'fail');
  assert.deepEqual(err, { phase: 'error', accepted: true, disabled: false });

  // Retry from error is accepted
  const retry = transitionAsyncButtonState('error', 'start');
  assert.deepEqual(retry, { phase: 'busy', accepted: true, disabled: true });

  const reset = transitionAsyncButtonState('success', 'reset');
  assert.deepEqual(reset, { phase: 'idle', accepted: true, disabled: false });
});

test('6. Search expand keeps focus while typing/clearing and collapses cleanly when empty', () => {
  assert.deepEqual(
    computeSearchExpandState({ expanded: false, query: '', event: 'trigger' }),
    { expanded: true, keepFocus: true, shouldClear: false }
  );
  assert.deepEqual(
    computeSearchExpandState({ expanded: true, query: 'calc', event: 'blur' }),
    { expanded: true, keepFocus: false, shouldClear: false }
  );
  assert.deepEqual(
    computeSearchExpandState({ expanded: true, query: '   ', event: 'blur' }),
    { expanded: false, keepFocus: false, shouldClear: false }
  );
  assert.deepEqual(
    computeSearchExpandState({ expanded: true, query: 'calc', event: 'clear' }),
    { expanded: true, keepFocus: true, shouldClear: true }
  );
  assert.deepEqual(
    computeSearchExpandState({ expanded: true, query: '', event: 'escape' }),
    { expanded: false, keepFocus: false, shouldClear: false }
  );
});

test('7. Magnetic button offset is proportional (~10px cap), spring-damped, mouse-only, and disabled on touch/reduced-motion', () => {
  const rect = { left: 100, top: 200, width: 180, height: 46 };
  // Center produces exact zero
  const center = computeMagneticOffset({
    clientX: 190,
    clientY: 223,
    rect,
    pointerType: 'mouse',
    isFinePointer: true
  });
  assert.deepEqual(center, { x: 0, y: 0, active: true });

  // Halfway toward right edge leans ~5px; edge leans up to ~10px
  const mid = computeMagneticOffset({
    clientX: 235,
    clientY: 223,
    rect,
    pointerType: 'mouse',
    isFinePointer: true
  });
  const edge = computeMagneticOffset({
    clientX: 280,
    clientY: 223,
    rect,
    pointerType: 'mouse',
    isFinePointer: true
  });
  assert.equal(mid.active, true);
  assert.ok(mid.x > 4 && mid.x < 6, `expected ~5px mid lean, got ${mid.x}`);
  assert.ok(edge.x > mid.x && edge.x <= MAGNETIC_MAX_OFFSET_PX, `expected edge lean <= 10px, got ${edge.x}`);

  // Diagonal corner is radially capped at 10px total distance
  const corner = computeMagneticOffset({
    clientX: 280,
    clientY: 246,
    rect,
    pointerType: 'mouse',
    isFinePointer: true
  });
  assert.ok(Math.hypot(corner.x, corner.y) <= MAGNETIC_MAX_OFFSET_PX + 0.05);

  // Critically damped spring smoothly approaches target and returns to exact 0 without overshoot slam
  let sp = { x: 0, y: 0, vx: 0, vy: 0, targetX: edge.x, targetY: 4 };
  let maxObservedX = 0;
  for (let i = 0; i < 60; i += 1) {
    sp = stepMagneticSpring(sp, { dtSec: 1 / 60 });
    maxObservedX = Math.max(maxObservedX, sp.x);
  }
  assert.ok(Math.abs(sp.x - edge.x) < 0.05, `expected spring to reach targetX, got ${sp.x}`);
  assert.ok(maxObservedX <= edge.x + 0.2, `expected no overshoot wobble, max=${maxObservedX}`);

  // Return to exact 0 on mouse leave
  sp.targetX = 0;
  sp.targetY = 0;
  let minObservedX = sp.x;
  for (let i = 0; i < 80; i += 1) {
    sp = stepMagneticSpring(sp, { dtSec: 1 / 60 });
    minObservedX = Math.min(minObservedX, sp.x);
  }
  assert.equal(sp.x, 0);
  assert.equal(sp.y, 0);
  assert.equal(sp.settled, true);
  assert.ok(minObservedX >= -0.2, `expected wobble-free return to 0, min=${minObservedX}`);

  // Never shifts tap targets on touch or coarse pointers
  const touch = computeMagneticOffset({ clientX: 260, clientY: 240, rect, pointerType: 'touch', isFinePointer: false });
  assert.deepEqual(touch, { x: 0, y: 0, active: false });

  const coarse = computeMagneticOffset({ clientX: 260, clientY: 240, rect, pointerType: 'mouse', isFinePointer: false });
  assert.deepEqual(coarse, { x: 0, y: 0, active: false });

  // Disabled under reduced motion or disabled button
  assert.deepEqual(
    computeMagneticOffset({ clientX: 260, clientY: 240, rect, pointerType: 'mouse', isFinePointer: true, reducedMotion: true }),
    { x: 0, y: 0, active: false }
  );
  assert.deepEqual(
    computeMagneticOffset({ clientX: 260, clientY: 240, rect, pointerType: 'mouse', isFinePointer: true, disabled: true }),
    { x: 0, y: 0, active: false }
  );
});
