import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import { VEIT_DND_TOUCH_TOLERANCE_PX, VEIT_LONG_PRESS_MS } from './constants.ts';
import { veitLongPressArmed, veitLongPressMoved } from './veitLongPress.ts';

test('langes Drücken nur mit Finger und Stift', () => {
  assert.equal(veitLongPressArmed('touch'), true);
  assert.equal(veitLongPressArmed('pen'), true);
  assert.equal(veitLongPressArmed('mouse'), false);
  assert.equal(veitLongPressArmed(''), false);
});

test('Bewegung innerhalb der Toleranz bricht nicht ab', () => {
  const start = { x: 10, y: 10 };
  assert.equal(veitLongPressMoved(start, { x: 10 + VEIT_DND_TOUCH_TOLERANCE_PX, y: 10 }, VEIT_DND_TOUCH_TOLERANCE_PX), false);
  assert.equal(veitLongPressMoved(start, { x: 14, y: 14 }, VEIT_DND_TOUCH_TOLERANCE_PX), false);
});

test('Bewegung über die Toleranz bricht ab (Scrollen)', () => {
  assert.equal(veitLongPressMoved({ x: 0, y: 0 }, { x: 0, y: VEIT_DND_TOUCH_TOLERANCE_PX + 1 }, VEIT_DND_TOUCH_TOLERANCE_PX), true);
});

test('Haltezeit liegt über der Zeit für Ziehen auf Touch', () => {
  assert.ok(VEIT_LONG_PRESS_MS >= 400);
});
