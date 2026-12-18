/**
 * Pure, framework-agnostic math and state machines for DueToday Part 3 high-craft motion.
 * Shared by web/js/motion-effects.js and web/js/liquid-glass-nav.js, and unit-tested
 * directly under Node's built-in test runner (node:test).
 */

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function easeOutCubic(t) {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

/**
 * 1. Toggle squash: computes area-preserving stretch/settle metrics for toggle thumb travel.
 */
export function computeToggleSquashMetrics({
  checked = false,
  prevChecked = checked,
  reducedMotion = false
} = {}) {
  const next = Boolean(checked);
  const prev = Boolean(prevChecked);
  if (reducedMotion || next === prev) {
    return {
      shouldAnimate: false,
      direction: 0,
      stretchScaleX: 1,
      squashScaleY: 1,
      durationMs: 0
    };
  }
  return {
    shouldAnimate: true,
    direction: next ? 1 : -1,
    stretchScaleX: 1.28,
    squashScaleY: 0.86,
    durationMs: 240
  };
}

/**
 * 2a. Tab pill glide (spring sliders): biases velocity stretch toward the front/leading edge
 *     in the direction of travel (~72% leading, ~28% trailing) with area-preserving cross squash.
 */
export function computeLeadingEdgeVelocityBias({
  pos = 0,
  size = 48,
  velocity = 0,
  stretchGain = 0,
  minPos = 0,
  maxPos = 320,
  reducedMotion = false,
  leadingBias = 0.72
} = {}) {
  const safeSize = Math.max(8, Number(size) || 8);
  const safeMin = Number(minPos) || 0;
  const safeMax = Math.max(safeMin + safeSize, Number(maxPos) || safeMin + safeSize);
  const maxSpan = Math.max(safeSize, safeMax - safeMin);

  if (reducedMotion || !Number.isFinite(stretchGain) || stretchGain <= 0.0005) {
    const clampedPos = clamp(Number(pos) || safeMin, safeMin, safeMax - safeSize);
    return {
      offsetPos: clampedPos,
      extendedSize: safeSize,
      crossScale: 1
    };
  }

  const clampedGain = clamp(stretchGain, 0, 0.32);
  const extendedSize = Math.min(maxSpan, safeSize * (1 + clampedGain));
  const extra = Math.max(0, extendedSize - safeSize);
  const bias = clamp(leadingBias, 0.5, 0.85);

  let rawOffset;
  if (Math.abs(velocity) < 1) {
    rawOffset = pos - extra * 0.5;
  } else if (velocity > 0) {
    // Moving forward (+): trailing edge retreats only (1 - bias), front/leading edge stretches forward
    rawOffset = pos - extra * (1 - bias);
  } else {
    // Moving backward (-): front/leading edge stretches ahead on the low side by `bias`
    rawOffset = pos - extra * bias;
  }

  const offsetPos = clamp(rawOffset, safeMin, safeMax - extendedSize);
  const crossScale = 1 / Math.sqrt(Math.max(1, extendedSize / safeSize));

  return {
    offsetPos,
    extendedSize,
    crossScale
  };
}

/**
 * 2b. Tab pill glide (segmented / tablist indicator): front edge leads while trailing edge follows,
 *     gracefully falling back to direct morph if tabs wrap onto separate lines on narrow screens.
 */
export function computeLeadingEdgePillGeometry({
  fromRect,
  toRect,
  progress = 1,
  reducedMotion = false
} = {}) {
  if (!toRect) return null;
  const target = {
    left: Number(toRect.left) || 0,
    top: Number(toRect.top) || 0,
    width: Math.max(0, Number(toRect.width) || 0),
    height: Math.max(0, Number(toRect.height) || 0)
  };
  if (!fromRect || reducedMotion || progress >= 1) {
    return { ...target, wrapped: false };
  }

  const start = {
    left: Number(fromRect.left) || 0,
    top: Number(fromRect.top) || 0,
    width: Math.max(0, Number(fromRect.width) || 0),
    height: Math.max(0, Number(fromRect.height) || 0)
  };

  const p = clamp(progress, 0, 1);
  const wrapped = Math.abs(target.top - start.top) > 6;

  if (wrapped) {
    const e = easeOutCubic(p);
    return {
      left: start.left + (target.left - start.left) * e,
      top: start.top + (target.top - start.top) * e,
      width: start.width + (target.width - start.width) * e,
      height: start.height + (target.height - start.height) * e,
      wrapped: true
    };
  }

  const leadT = easeOutCubic(clamp(p * 1.32, 0, 1));
  const trailT = easeOutCubic(clamp((p - 0.14) / 0.86, 0, 1));

  const startRight = start.left + start.width;
  const targetRight = target.left + target.width;
  const movingRight = target.left + target.width * 0.5 >= start.left + start.width * 0.5;

  const left = movingRight
    ? start.left + (target.left - start.left) * trailT
    : start.left + (target.left - start.left) * leadT;
  const right = movingRight
    ? startRight + (targetRight - startRight) * leadT
    : startRight + (targetRight - startRight) * trailT;

  const top = start.top + (target.top - start.top) * easeOutCubic(p);
  const height = start.height + (target.height - start.height) * easeOutCubic(p);

  return {
    left: Math.min(left, right),
    top,
    width: Math.max(8, Math.abs(right - left)),
    height,
    wrapped: false
  };
}

/**
 * 3. Skeleton handoff: fail-safe state resolver so errors or empty results never stay stuck on skeletons.
 */
export function resolveSkeletonHandoffState({
  isLoading = false,
  hasData = false,
  hasError = false,
  wasShowingSkeleton = false
} = {}) {
  let mode = 'empty';
  if (hasData) {
    mode = 'content';
  } else if (hasError) {
    mode = 'error';
  } else if (isLoading) {
    mode = 'skeleton';
  } else {
    mode = 'empty';
  }

  return {
    mode,
    animateHandoff: Boolean(wasShowingSkeleton && mode !== 'skeleton')
  };
}

/**
 * 4. Button to progress, then success: prevents double-submit during busy/success and
 *    returns immediately to a usable state on error.
 */
export function transitionAsyncButtonState(currentPhase = 'idle', event = 'reset') {
  const phase = ['idle', 'busy', 'success', 'error'].includes(currentPhase) ? currentPhase : 'idle';

  if (event === 'start') {
    if (phase === 'busy' || phase === 'success') {
      return { phase, accepted: false, disabled: true };
    }
    return { phase: 'busy', accepted: true, disabled: true };
  }

  if (event === 'succeed') {
    if (phase !== 'busy') {
      return { phase, accepted: false, disabled: phase === 'success' };
    }
    return { phase: 'success', accepted: true, disabled: true };
  }

  if (event === 'fail') {
    if (phase !== 'busy') {
      return { phase, accepted: false, disabled: phase === 'success' };
    }
    // Returns button immediately to a usable (non-disabled) state with error feedback
    return { phase: 'error', accepted: true, disabled: false };
  }

  if (event === 'reset') {
    return { phase: 'idle', accepted: true, disabled: false };
  }

  return {
    phase,
    accepted: false,
    disabled: phase === 'busy' || phase === 'success'
  };
}

/**
 * 6. Search expand keeping focus: keeps field expanded & focused while active or non-empty,
 *    and collapses cleanly when empty on blur/escape/clear.
 */
export function computeSearchExpandState({
  expanded = false,
  query = '',
  event = 'blur'
} = {}) {
  const hasQuery = String(query || '').trim().length > 0;

  switch (event) {
    case 'trigger':
    case 'focus':
      return { expanded: true, keepFocus: true, shouldClear: false };
    case 'input':
      return { expanded: true, keepFocus: true, shouldClear: false };
    case 'clear':
      if (hasQuery) {
        return { expanded: true, keepFocus: true, shouldClear: true };
      }
      return { expanded: false, keepFocus: false, shouldClear: false };
    case 'escape':
      if (hasQuery) {
        return { expanded: true, keepFocus: true, shouldClear: true };
      }
      return { expanded: false, keepFocus: false, shouldClear: false };
    case 'blur':
      return { expanded: hasQuery, keepFocus: false, shouldClear: false };
    default:
      return { expanded: Boolean(expanded || hasQuery), keepFocus: false, shouldClear: false };
  }
}

/**
 * 7. Magnetic buttons (primary CTAs only): subtle mouse-only pull toward cursor,
 *    proportional to cursor offset from button center, capped at ~10px, with
 *    critically damped rAF spring follow/return. Strictly disabled for touch/coarse
 *    pointers, disabled buttons, and reduced motion.
 */
export const MAGNETIC_MAX_OFFSET_PX = 10;
export const MAGNETIC_MAX_Y_PX = 8;
export const MAGNETIC_SPRING_STIFFNESS = 280;
export const MAGNETIC_SPRING_DAMPING = 33.6;

export function computeMagneticOffset({
  clientX = 0,
  clientY = 0,
  rect = null,
  pointerType = 'mouse',
  isFinePointer = true,
  reducedMotion = false,
  disabled = false,
  maxX = MAGNETIC_MAX_OFFSET_PX,
  maxY = MAGNETIC_MAX_Y_PX,
  maxRadius = MAGNETIC_MAX_OFFSET_PX,
  strength = 1
} = {}) {
  if (
    reducedMotion ||
    disabled ||
    !isFinePointer ||
    pointerType !== 'mouse' ||
    !rect ||
    !(rect.width > 0) ||
    !(rect.height > 0) ||
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY)
  ) {
    return { x: 0, y: 0, active: false };
  }

  const safeMaxX = Math.max(0, Number(maxX) || 0);
  const safeMaxY = Math.max(0, Number(maxY) || 0);
  const safeMaxRadius = Math.max(0, Number(maxRadius) || 0);
  const safeStrength = clamp(Number(strength) || 0, 0, 2);

  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const nx = clamp((clientX - cx) / Math.max(1, rect.width * 0.5), -1, 1);
  const ny = clamp((clientY - cy) / Math.max(1, rect.height * 0.5), -1, 1);

  let rawX = clamp(nx * safeMaxX * safeStrength, -safeMaxX, safeMaxX);
  let rawY = clamp(ny * safeMaxY * safeStrength, -safeMaxY, safeMaxY);

  if (safeMaxRadius > 0) {
    const dist = Math.hypot(rawX, rawY);
    if (dist > safeMaxRadius) {
      const ratio = safeMaxRadius / dist;
      rawX *= ratio;
      rawY *= ratio;
    }
  }

  return {
    x: Number(rawX.toFixed(2)),
    y: Number(rawY.toFixed(2)),
    active: true
  };
}

/**
 * Critically damped spring step for smooth magnetic cursor tracking and
 * wobble-free return to exact (0, 0) on mouse leave.
 */
export function stepMagneticSpring(
  state = {},
  {
    dtSec = 1 / 60,
    stiffness = MAGNETIC_SPRING_STIFFNESS,
    damping = MAGNETIC_SPRING_DAMPING,
    snapEpsilon = 0.04,
    velocityEpsilon = 0.4
  } = {}
) {
  let x = Number(state.x) || 0;
  let y = Number(state.y) || 0;
  let vx = Number(state.vx) || 0;
  let vy = Number(state.vy) || 0;
  const targetX = Number(state.targetX) || 0;
  const targetY = Number(state.targetY) || 0;

  const dt = clamp(Number(dtSec) || 1 / 60, 0.001, 0.05);
  const subSteps = dt > 0.02 ? 2 : 1;
  const h = dt / subSteps;

  for (let i = 0; i < subSteps; i += 1) {
    const ax = stiffness * (targetX - x) - damping * vx;
    const ay = stiffness * (targetY - y) - damping * vy;
    vx += ax * h;
    vy += ay * h;
    x += vx * h;
    y += vy * h;
  }

  const dist = Math.hypot(targetX - x, targetY - y);
  const speed = Math.hypot(vx, vy);
  if (dist <= snapEpsilon && speed <= velocityEpsilon) {
    return {
      x: targetX === 0 ? 0 : Number(targetX.toFixed(2)),
      y: targetY === 0 ? 0 : Number(targetY.toFixed(2)),
      vx: 0,
      vy: 0,
      targetX,
      targetY,
      settled: true
    };
  }

  return {
    x,
    y,
    vx,
    vy,
    targetX,
    targetY,
    settled: false
  };
}
