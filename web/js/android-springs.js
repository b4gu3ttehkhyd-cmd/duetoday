/**
 * Faithful JavaScript port of Android DueToday Motion.kt physics & curves.
 * Pure, dependency-free physics module usable in both browser animations and Node unit tests.
 */

export const ANDROID_EASINGS = {
  /** Deceleration curve for entrances, reveals, and settling transitions (Motion.kt: EaseOutExpo). */
  easeOutExpo: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Smooth deceleration for fades, progress bars, and emphasis (Motion.kt: EaseElegant). */
  easeElegant: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Standard symmetric easing for exits and reversible micro-transitions (Motion.kt: EaseInOutStandard). */
  easeInOutStandard: 'cubic-bezier(0.4, 0, 0.2, 1)'
};

export const ANDROID_SPRINGS = {
  /** Motion.kt: DueTodayRubberBand (critically damped, zeta ~= 1.0, ~442ms settle). */
  rubberBandRelease: { stiffness: 439, damping: 41.9, mass: 1, dampingRatio: 41.9 / (2 * Math.sqrt(439)) },
  /** Motion.kt: DueTodayMotion.spatialSpring() */
  spatial: { dampingRatio: 0.78, stiffness: 360, mass: 1 },
  /** Motion.kt: DueTodayMotion.gentleSpring() */
  gentle: { dampingRatio: 0.86, stiffness: 260, mass: 1 },
  /** Motion.kt: DueTodayMotion.snappySpring() */
  snappy: { dampingRatio: 0.68, stiffness: 480, mass: 1 },
  /** Motion.kt: webTabTransition slide & scale */
  tabSlide: { dampingRatio: 0.66, stiffness: 360, mass: 1 },
  tabScale: { dampingRatio: 0.62, stiffness: 340, mass: 1 },
  /** Motion.kt: tabStaggeredEntrance */
  staggerSlide: { dampingRatio: 0.56, stiffness: 340, mass: 1 },
  staggerScale: { dampingRatio: 0.54, stiffness: 320, mass: 1 },
  /** Motion.kt: detailSectionEntrance */
  detailSlide: { dampingRatio: 0.62, stiffness: 340, mass: 1 },
  detailScale: { dampingRatio: 0.60, stiffness: 320, mass: 1 },
  /** Motion.kt: webFabPopTransition */
  fabPop: { dampingRatio: 0.52, stiffness: 380, mass: 1 },
  /** Motion.kt: pressScale */
  pressScale: { dampingRatio: 0.55, stiffness: 420, mass: 1 },
  /** LiquidGlass.kt: LiquidGlassToggle */
  glassToggle: { dampingRatio: 0.64, stiffness: 380, mass: 1 },
  /** LiquidGlassSegmentedSlider.kt */
  segmentedSlider: { dampingRatio: 0.64, stiffness: 340, mass: 1 }
};

export const ANDROID_DURATIONS_MS = {
  tabFadeIn: 240,
  tabExitFade: 110,
  tabExitSlide: 120,
  staggerStep: 38,
  staggerWindow: 460,
  detailStaggerStep: 45,
  daySlideEnter: 240,
  daySlideExit: 145,
  fabExit: 120,
  fabExitScale: 130,
  pressDuration: 150,
  checkCircleArc: 320,
  odometerRoll: 340
};

/**
 * Exact Android Motion.kt DueTodayRubberBand physics constants & helpers.
 * Formula: d(rawPull, h) = (rawPull * h * 0.55) / (h + 0.55 * rawPull)
 */
export const RUBBER_BAND_CONSTANTS = {
  RESISTANCE: 0.55,
  STIFFNESS: 439,
  DAMPING: 41.9,
  DAMPING_RATIO: 41.9 / (2 * Math.sqrt(439)),
  SETTLE_EPSILON_PX: 0.2,
  SETTLE_VELOCITY_EPSILON: 1.5,
  MAX_DT_SECONDS: 1 / 30
};

/**
 * Computes damped rubber-band translation matching Android DueTodayRubberBand.dampedOffset().
 * Asymptotically approaches containerExtent while feeling ~0.55x at small pulls.
 */
export function computeRubberBandOffset(rawPull, containerExtent) {
  const pull = Number(rawPull) || 0;
  if (pull === 0) return 0;
  const h = Math.max(120, Number(containerExtent) || 600);
  const absPull = Math.abs(pull);
  const sign = pull < 0 ? -1 : 1;
  const r = RUBBER_BAND_CONSTANTS.RESISTANCE;
  return sign * ((absPull * h * r) / (h + r * absPull));
}

/**
 * Inverse of computeRubberBandOffset so starting a drag mid-release preserves continuous pull feel.
 */
export function invertRubberBandOffset(dampedOffset, containerExtent) {
  const d = Number(dampedOffset) || 0;
  if (d === 0) return 0;
  const h = Math.max(120, Number(containerExtent) || 600);
  const absD = Math.min(Math.abs(d), h * 0.92);
  const sign = d < 0 ? -1 : 1;
  const r = RUBBER_BAND_CONSTANTS.RESISTANCE;
  return sign * ((absD * h) / (r * Math.max(1, h - absD)));
}

/**
 * Computes spring damping coefficient `c` from stiffness `k`, dampingRatio `zeta`, and mass `m`.
 */
export function resolveSpringParams(spec) {
  const stiffness = Math.max(1, Number(spec?.stiffness) || 360);
  const mass = Math.max(0.1, Number(spec?.mass) || 1);
  const damping =
    typeof spec?.damping === 'number' && Number.isFinite(spec.damping)
      ? Math.max(0.1, spec.damping)
      : 2 * Math.max(0.05, Number(spec?.dampingRatio) || 0.78) * Math.sqrt(stiffness * mass);
  return { stiffness, damping, mass };
}

/**
 * Exact analytical damped harmonic oscillator evaluation at time `t` seconds.
 * Starts at `initialValue` with `initialVelocity` and settles toward `targetValue`.
 * Handles underdamped (zeta < 1), critically damped (zeta ~= 1), and overdamped (zeta > 1)
 * with zero integration drift or frame-rate instability.
 */
export function evaluateSpringAtTime({
  initialValue,
  targetValue = 0,
  initialVelocity = 0,
  timeSeconds = 0,
  stiffness = 439,
  damping = 41.9,
  dampingRatio = null,
  mass = 1
}) {
  const t = Math.max(0, Number(timeSeconds) || 0);
  const params = resolveSpringParams({ stiffness, damping: dampingRatio != null ? undefined : damping, dampingRatio, mass });
  const k = params.stiffness;
  const c = params.damping;
  const m = params.mass;

  const x0 = Number(initialValue) - Number(targetValue);
  const v0 = Number(initialVelocity) || 0;
  if (t === 0) {
    return { value: Number(initialValue), velocity: v0, displacement: x0 };
  }

  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  let disp = 0;
  let vel = 0;

  if (Math.abs(zeta - 1) < 1e-3) {
    // Critically damped: x(t) = (x0 + (v0 + w0*x0)*t) * e^(-w0*t)
    const exp = Math.exp(-omega0 * t);
    const b = v0 + omega0 * x0;
    disp = (x0 + b * t) * exp;
    vel = (b - omega0 * (x0 + b * t)) * exp;
  } else if (zeta < 1) {
    // Underdamped
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega0 * t);
    const a = x0;
    const b = (v0 + zeta * omega0 * x0) / omegaD;
    const cos = Math.cos(omegaD * t);
    const sin = Math.sin(omegaD * t);
    disp = decay * (a * cos + b * sin);
    vel = decay * ((-zeta * omega0 * a + omegaD * b) * cos + (-zeta * omega0 * b - omegaD * a) * sin);
  } else {
    // Overdamped
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - s);
    const r2 = -omega0 * (zeta + s);
    const c2 = (v0 - r1 * x0) / (r2 - r1);
    const c1 = x0 - c2;
    const e1 = Math.exp(r1 * t);
    const e2 = Math.exp(r2 * t);
    disp = c1 * e1 + c2 * e2;
    vel = c1 * r1 * e1 + c2 * r2 * e2;
  }

  return {
    value: Number(targetValue) + disp,
    velocity: vel,
    displacement: disp
  };
}

/**
 * Estimates settle duration (in ms) for a spring release from initialValue -> targetValue.
 */
export function measureSpringSettleMs({
  initialValue,
  targetValue = 0,
  initialVelocity = 0,
  spec = ANDROID_SPRINGS.rubberBandRelease,
  epsilon = RUBBER_BAND_CONSTANTS.SETTLE_EPSILON_PX,
  velocityEpsilon = RUBBER_BAND_CONSTANTS.SETTLE_VELOCITY_EPSILON,
  maxMs = 2000,
  stepMs = 4
}) {
  const params = resolveSpringParams(spec);
  let lastOutsideMs = 0;
  for (let ms = 0; ms <= maxMs; ms += stepMs) {
    const sample = evaluateSpringAtTime({
      initialValue,
      targetValue,
      initialVelocity,
      timeSeconds: ms / 1000,
      stiffness: params.stiffness,
      damping: params.damping,
      mass: params.mass
    });
    if (Math.abs(sample.displacement) > epsilon || Math.abs(sample.velocity) > velocityEpsilon) {
      lastOutsideMs = ms;
    }
  }
  return lastOutsideMs + stepMs;
}

/**
 * Checks whether the user prefers reduced motion. Safe in both browser and Node.
 */
export function isReducedMotionPreferred() {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

/**
 * Runs a 60fps analytical spring animation via requestAnimationFrame.
 * Automatically respects prefers-reduced-motion (snaps immediately to target).
 */
export function runSpringAnimation({
  from,
  to,
  velocity = 0,
  spec = ANDROID_SPRINGS.spatial,
  epsilon = 0.25,
  velocityEpsilon = 1.5,
  onUpdate,
  onComplete
}) {
  if (isReducedMotionPreferred() || typeof requestAnimationFrame !== 'function') {
    if (typeof onUpdate === 'function') onUpdate(to, 0);
    if (typeof onComplete === 'function') onComplete();
    return () => {};
  }

  const params = resolveSpringParams(spec);
  const startTime = performance.now();
  let rafId = 0;
  let cancelled = false;

  const tick = (now) => {
    if (cancelled) return;
    const elapsedSec = Math.max(0, (now - startTime) / 1000);
    const sample = evaluateSpringAtTime({
      initialValue: from,
      targetValue: to,
      initialVelocity: velocity,
      timeSeconds: elapsedSec,
      stiffness: params.stiffness,
      damping: params.damping,
      mass: params.mass
    });

    const settled =
      elapsedSec > 2.4 ||
      (Math.abs(sample.displacement) <= epsilon && Math.abs(sample.velocity) <= velocityEpsilon);

    if (settled) {
      if (typeof onUpdate === 'function') onUpdate(to, 0);
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    if (typeof onUpdate === 'function') onUpdate(sample.value, sample.velocity);
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}
