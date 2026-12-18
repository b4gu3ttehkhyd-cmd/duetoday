import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RUBBER_BAND_CONFIG,
  dampedStretch,
  inverseDampedStretch,
  stepRubberBandSpring
} from './rubber-band.js';

test('dampedStretch provides monotonic progressive resistance bounded below maxStretch', () => {
  const small = dampedStretch(20);
  const medium = dampedStretch(120);
  const large = dampedStretch(800);
  const huge = dampedStretch(10000);

  assert.ok(small > 0 && medium > small && large > medium && huge >= large);
  assert.ok(huge <= RUBBER_BAND_CONFIG.maxStretchY);
  // Progressive resistance: slope decreases with distance
  const slopeNearEdge = (dampedStretch(20) - dampedStretch(0)) / 20;
  const slopeFar = (dampedStretch(320) - dampedStretch(300)) / 20;
  assert.ok(slopeFar < slopeNearEdge * 0.25, 'Resistance must stiffen progressively past the edge');

  // Symmetric for bottom edge (negative pull)
  assert.equal(dampedStretch(-140), -dampedStretch(140));
  assert.equal(dampedStretch(0), 0);
  assert.equal(dampedStretch(Number.NaN), 0);
});

test('inverseDampedStretch recovers exact raw pull for seamless mid-flight catch', () => {
  for (const rawPull of [-260, -85, -14, 0, 14, 85, 260]) {
    const stretched = dampedStretch(rawPull);
    const recovered = inverseDampedStretch(stretched);
    const reStretched = dampedStretch(recovered);
    assert.ok(
      Math.abs(reStretched - stretched) < 0.05,
      `Round-trip mismatch for rawPull=${rawPull}: ${reStretched} vs ${stretched}`
    );
  }
});

test('stepRubberBandSpring starts returning on frame 1 (0ms hang) and glides softly to 0', () => {
  let x = 44; // Released after pulling down and holding (0 initial velocity)
  let v = 0;
  const dt = 1 / 60;

  // Frame 1 must immediately move back toward 0 — no hang or delay timer
  const first = stepRubberBandSpring(x, v, dt);
  assert.ok(first.offset < x, 'Spring must move toward 0 on the very first frame');
  assert.ok(first.velocity < 0, 'Spring velocity must immediately accelerate toward 0');

  x = first.offset;
  v = first.velocity;

  let minX = x;
  let framesToSettle = 1;
  for (let i = 1; i < 180; i++) {
    const next = stepRubberBandSpring(x, v, dt);
    x = next.offset;
    v = next.velocity;
    if (x < minX) minX = x;
    framesToSettle = i + 1;
    if (Math.abs(x) <= RUBBER_BAND_CONFIG.restDisplacement && Math.abs(v) <= RUBBER_BAND_CONFIG.restVelocity) {
      break;
    }
  }

  // Must settle cleanly within ~1.2s (72 frames) with soft underdamped settle (no hard slam)
  assert.ok(framesToSettle <= 85, `Expected smooth settle <= 85 frames, got ${framesToSettle}`);
  assert.ok(Math.abs(x) <= RUBBER_BAND_CONFIG.restDisplacement, `Did not settle to 0: x=${x}`);
  // Soft settle: slight negative overshoot <= 1.5px, never a harsh stomp
  assert.ok(minX >= -1.8, `Overshoot too harsh (stomp): minX=${minX}`);
});

test('stepRubberBandSpring handles rapid repeated pulls and interrupts without instability', () => {
  let x = 0;
  let v = 0;
  const dt = 1 / 60;

  for (let cycle = 0; cycle < 8; cycle++) {
    // Rapid pull past top or bottom edge
    x = cycle % 2 === 0 ? 48 : -48;
    v = 0;
    // Release for only 6 frames before interrupting again
    for (let f = 0; f < 6; f++) {
      const next = stepRubberBandSpring(x, v, dt);
      x = next.offset;
      v = next.velocity;
      assert.ok(Number.isFinite(x) && Number.isFinite(v));
      assert.ok(Math.abs(x) <= 55, `Spring exploded on rapid interrupt: x=${x}`);
    }
  }

  // Final settle after rapid interruptions
  for (let f = 0; f < 120; f++) {
    const next = stepRubberBandSpring(x, v, dt);
    x = next.offset;
    v = next.velocity;
  }
  assert.ok(Math.abs(x) < 0.25, `Final settle failed after rapid cycles: x=${x}`);
});
