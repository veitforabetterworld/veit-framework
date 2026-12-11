import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  VEIT_SWIPE_AXIS_RATIO,
  VEIT_SWIPE_COMMIT_PX,
  VEIT_SWIPE_COMMIT_RATIO,
  VEIT_SWIPE_FLING_MIN_PX,
  VEIT_SWIPE_FLING_PX_PER_MS,
  VEIT_SWIPE_RESISTANCE,
  VEIT_SWIPE_SLOP_PX,
} from './constants.ts';
import {
  resolveVeitSwipeAxis,
  resolveVeitSwipeRelease,
  stepVeitSwipe,
  veitSwipeOffset,
  type VeitSwipeContext,
  type VeitSwipeEvent,
  type VeitSwipeState,
  type VeitSwipeStep,
} from './veitSwipe.ts';

const thresholds = {
  slopPx: VEIT_SWIPE_SLOP_PX,
  axisRatio: VEIT_SWIPE_AXIS_RATIO,
  commitPx: VEIT_SWIPE_COMMIT_PX,
  commitRatio: VEIT_SWIPE_COMMIT_RATIO,
  flingPxPerMs: VEIT_SWIPE_FLING_PX_PER_MS,
  flingMinPx: VEIT_SWIPE_FLING_MIN_PX,
  resistance: VEIT_SWIPE_RESISTANCE,
};

const ctx = (over: Partial<VeitSwipeContext> = {}): VeitSwipeContext => ({
  canPrev: true,
  canNext: true,
  width: 400,
  thresholds,
  ...over,
});

function run(events: VeitSwipeEvent[], c = ctx()): { state: VeitSwipeState; steps: VeitSwipeStep[] } {
  let state: VeitSwipeState = { kind: 'idle' };
  const steps: VeitSwipeStep[] = [];
  for (const event of events) {
    const step = stepVeitSwipe(state, event, c);
    state = step.state;
    steps.push(step);
  }
  return { state, steps };
}

const ev = (type: 'down' | 'move' | 'up', x: number, y: number, t: number, id = 1): VeitSwipeEvent => ({ type, id, x, y, t });

test('Richtung: zu wenig Bewegung ist noch keine Entscheidung', () => {
  assert.equal(resolveVeitSwipeAxis(5, 3, thresholds), 'none');
});

test('Richtung: senkrechtes Scrollen hat Vorrang (auch bei Gleichstand und leicht schräg)', () => {
  assert.equal(resolveVeitSwipeAxis(2, 20, thresholds), 'vertical');
  assert.equal(resolveVeitSwipeAxis(15, 15, thresholds), 'vertical');
  assert.equal(resolveVeitSwipeAxis(15, 13, thresholds), 'vertical');
  assert.equal(resolveVeitSwipeAxis(-20, 5, thresholds), 'horizontal');
});

test('Gummiband ohne Nachbarn', () => {
  assert.equal(veitSwipeOffset(40, true, true, 0.25), 40);
  assert.equal(veitSwipeOffset(40, false, true, 0.25), 10);
  assert.equal(veitSwipeOffset(-40, true, false, 0.25), -10);
});

test('Weiterschalten nach Strecke: höchstens 80 px, auf schmalen Flächen 35 % der Breite', () => {
  const base = { velocity: 0, canPrev: true, canNext: true, thresholds };
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -79, width: 1000 }), null);
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -80, width: 1000 }), 'next');
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: 70, width: 200 }), 'prev');
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -80, width: 1000, canNext: false }), null);
});

test('Schneller Wisch schaltet schon nach kurzer Strecke, nicht gegen die Richtung', () => {
  const base = { width: 1000, canPrev: true, canNext: true, thresholds };
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -30, velocity: -0.6 }), 'next');
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -20, velocity: -0.6 }), null, 'unter der Mindeststrecke');
  assert.equal(resolveVeitSwipeRelease({ ...base, dx: -30, velocity: 0.6 }), null, 'Gegenbewegung am Ende');
});

test('Ablauf: waagrecht wischen nach links schaltet weiter, Inhalt folgt ohne Sprung', () => {
  const { state, steps } = run([ev('down', 300, 100, 0), ev('move', 288, 101, 16), ev('move', 200, 102, 32), ev('up', 180, 102, 48)]);
  assert.equal(state.kind, 'idle');
  assert.equal(steps[1]?.captured, true);
  assert.equal(steps[1]?.offset, 0, 'Entscheidungspunkt ist Nullpunkt');
  assert.equal(steps[2]?.offset, -88);
  assert.equal(steps[3]?.result, 'next');
});

test('Ablauf: senkrechtes Scrollen löst nie ein Wischen aus', () => {
  const { steps } = run([ev('down', 100, 100, 0), ev('move', 104, 130, 16), ev('move', 0, 300, 32), ev('up', 0, 300, 48)]);
  assert.ok(steps.every((s) => s.offset === 0 && !s.result));
});

test('Ablauf: zu kurzer Wisch federt zurück', () => {
  const { steps } = run([ev('down', 100, 100, 0), ev('move', 120, 100, 100), ev('move', 140, 100, 300), ev('up', 140, 100, 400)]);
  assert.equal(steps.at(-1)?.result, null);
});

test('Ablauf: am Anfang (kein Vorgänger) nur Gummiband, kein Zurück', () => {
  const { steps } = run(
    [ev('down', 0, 100, 0), ev('move', 20, 100, 16), ev('move', 220, 100, 32), ev('up', 220, 100, 48)],
    ctx({ canPrev: false }),
  );
  assert.equal(steps[2]?.offset, 50);
  assert.equal(steps.at(-1)?.result, null);
});

test('Ablauf: zweiter Finger bricht das Wischen ab', () => {
  const { state, steps } = run([ev('down', 300, 100, 0), ev('move', 280, 100, 16), ev('down', 100, 100, 20, 2), ev('up', 100, 100, 40, 1)]);
  assert.equal(steps[2]?.result, null);
  assert.equal(state.kind, 'idle');
});

test('Ablauf: Abbruch durch den Browser federt zurück', () => {
  const { steps } = run([ev('down', 300, 100, 0), ev('move', 250, 100, 16), { type: 'cancel', id: 1 }]);
  assert.equal(steps.at(-1)?.result, null);
  assert.equal(steps.at(-1)?.offset, 0);
});
