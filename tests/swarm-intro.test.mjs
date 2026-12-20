import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_TOTAL_DURATION_MS,
  MIN_CURSORS,
  MAX_CURSORS,
  detectColorScheme,
  getMonochromePalette,
  shouldPlaySwarmIntro,
  selectSwarmTargets,
  buildAlignmentGuides,
  buildSwarmPlan,
  evaluateCursorPose,
  stepSpring2D
} from '../web/js/swarm-intro-core.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('detectColorScheme supports .dark/.light on html & body, data-theme, and prefers-color-scheme', () => {
  assert.equal(detectColorScheme({ htmlClassList: ['dark'] }), 'dark');
  assert.equal(detectColorScheme({ bodyClassList: ['dark'] }), 'dark');
  assert.equal(detectColorScheme({ htmlClassList: ['light'], prefersDark: true }), 'light');
  assert.equal(detectColorScheme({ htmlDataTheme: 'dark', prefersDark: false }), 'dark');
  assert.equal(detectColorScheme({ htmlDataTheme: 'light', prefersDark: true }), 'light');
  assert.equal(detectColorScheme({ prefersDark: true }), 'dark');
  assert.equal(detectColorScheme({ prefersDark: false }), 'light');
});

test('getMonochromePalette enforces strict monochrome cursors, outlines, and pills in light and dark modes', () => {
  const light = getMonochromePalette('light');
  assert.equal(light.cursorFill, '#000000');
  assert.equal(light.cursorOutline, '#FFFFFF');
  assert.equal(light.pillBg, '#000000');
  assert.equal(light.pillText, '#FFFFFF');

  const dark = getMonochromePalette('dark');
  assert.equal(dark.cursorFill, '#FFFFFF');
  assert.equal(dark.cursorOutline, '#000000');
  assert.equal(dark.pillBg, '#FFFFFF');
  assert.equal(dark.pillText, '#000000');

  // Ensure zero bright chromatic colors in either palette
  for (const palette of [light, dark]) {
    for (const val of Object.values(palette)) {
      if (typeof val === 'string' && val.startsWith('#')) {
        const hex = val.slice(1);
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        assert.ok(spread <= 10, `Expected monochrome color, got ${val}`);
      }
    }
  }
});

test('shouldPlaySwarmIntro respects prefers-reduced-motion, sessionStorage, ?autostart=1, and ?swarm=1', () => {
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: true, alreadySeen: false }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: true, forceReplay: true }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadySeen: true }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadySeen: false }), true);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadySeen: false, search: '?autostart=1' }), false);
  assert.equal(shouldPlaySwarmIntro({ reducedMotion: false, alreadySeen: true, search: '?swarm=1' }), true);
});

test('selectSwarmTargets filters off-screen/duplicate elements and prioritizes boxes, media, and text', () => {
  const candidates = [
    { id: 'bg', kind: 'box', priority: 50, rect: { left: 0, top: 0, width: 1440, height: 900 } }, // full-screen wrapper excluded
    { id: 'b1', kind: 'box', priority: 100, rect: { left: 40, top: 20, width: 600, height: 320 } },
    { id: 'b1-dup', kind: 'box', priority: 90, rect: { left: 42, top: 21, width: 598, height: 318 } },
    { id: 'offscreen', kind: 'box', priority: 90, rect: { left: 40, top: 1400, width: 300, height: 200 } },
    { id: 'm1', kind: 'media', priority: 96, rect: { left: 60, top: 30, width: 42, height: 42 } },
    { id: 't1', kind: 'text', priority: 100, text: 'Built for students.', rect: { left: 60, top: 120, width: 420, height: 64 } },
    { id: 't-empty', kind: 'text', priority: 90, text: '   ', rect: { left: 60, top: 200, width: 200, height: 24 } }
  ];

  const selected = selectSwarmTargets(candidates, { viewportWidth: 1440, viewportHeight: 900 });
  const ids = selected.map((s) => s.id);
  assert.deepEqual(ids, ['b1', 'm1', 't1']);
});

test('buildSwarmPlan schedules 6-10 parallel cursors within 2.5-3.5s and transitions cursor modes properly', () => {
  const targets = [];
  for (let i = 0; i < 10; i++) {
    targets.push({
      id: `box-${i}`,
      kind: 'box',
      priority: 90 - i,
      rect: { left: 60 + (i % 3) * 340, top: 60 + Math.floor(i / 3) * 180, width: 300, height: 140 }
    });
  }
  targets.push({
    id: 'img-1',
    kind: 'media',
    priority: 95,
    rect: { left: 80, top: 24, width: 40, height: 40 }
  });
  for (let i = 0; i < 8; i++) {
    targets.push({
      id: `txt-${i}`,
      kind: 'text',
      priority: 95 - i,
      text: `Heading or paragraph content block ${i + 1}`,
      fontSize: i === 0 ? 44 : 16,
      rect: { left: 80, top: 100 + i * 70, width: 420, height: 42 }
    });
  }

  const plan = buildSwarmPlan(targets, { viewportWidth: 1440, viewportHeight: 900 });
  assert.ok(plan.cursors.length >= MIN_CURSORS && plan.cursors.length <= MAX_CURSORS);
  assert.ok(plan.totalDurationMs >= 2500 && plan.totalDurationMs <= 3500);
  assert.equal(plan.totalDurationMs, DEFAULT_TOTAL_DURATION_MS);
  assert.equal(plan.tasks.length, targets.length);
  assert.ok(plan.guides.length >= 2, 'Alignment guides should be generated from layout edges');

  // Every scheduled task must finish before fadeStartMs
  for (const task of plan.tasks) {
    assert.ok(task.actionEndMs <= plan.fadeStartMs, `Task ${task.id} ends after fadeStartMs`);
  }

  // Verify crosshair during box drag and ibeam during text typing
  const boxTask = plan.tasks.find((t) => t.kind === 'box');
  const boxCursor = plan.cursors[boxTask.cursorId];
  const boxPose = evaluateCursorPose(boxCursor, (boxTask.actionStartMs + boxTask.actionEndMs) / 2, plan.fadeStartMs);
  assert.equal(boxPose.mode, 'crosshair');

  const textTask = plan.tasks.find((t) => t.kind === 'text');
  const textCursor = plan.cursors[textTask.cursorId];
  const textPose = evaluateCursorPose(textCursor, (textTask.actionStartMs + textTask.actionEndMs) / 2, plan.fadeStartMs);
  assert.equal(textPose.mode, 'ibeam');
});

test('stepSpring2D converges smoothly toward target coordinates', () => {
  let state = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < 120; i++) {
    state = stepSpring2D(state, 400, 250, 1 / 60);
  }
  assert.ok(Math.abs(state.x - 400) < 1.5, `Expected x near 400, got ${state.x}`);
  assert.ok(Math.abs(state.y - 250) < 1.5, `Expected y near 250, got ${state.y}`);
});

test('buildAlignmentGuides returns clamped horizontal and vertical guide coordinates', () => {
  const guides = buildAlignmentGuides(
    [
      { id: 'b1', kind: 'box', priority: 100, rect: { left: 80, top: 40, width: 520, height: 300 } },
      { id: 'b2', kind: 'box', priority: 90, rect: { left: 640, top: 40, width: 520, height: 300 } }
    ],
    { viewportWidth: 1440, viewportHeight: 900 }
  );
  assert.ok(guides.some((g) => g.axis === 'x'));
  assert.ok(guides.some((g) => g.axis === 'y'));
});

test('Self-contained SwarmIntro.tsx React component satisfies all requirements', () => {
  const tsx = readRepoFile('web/components/SwarmIntro.tsx');
  assert.match(tsx, /export const SwarmIntro/);
  assert.match(tsx, /classList\.contains\('dark'\)/);
  assert.match(tsx, /prefers-color-scheme:\s*dark/);
  assert.match(tsx, /prefers-reduced-motion:\s*reduce/);
  assert.match(tsx, /sessionStorage/);
  assert.match(tsx, /requestAnimationFrame/);
  assert.match(tsx, /pointerEvents:\s*phase === 'fading' \? 'none' : 'auto'/);
  assert.match(tsx, /Escape/);
  assert.match(tsx, /Skip intro animation/);
  assert.match(tsx, /crosshair/);
  assert.match(tsx, /ibeam/);
  assert.match(tsx, /clipPath/);
});
