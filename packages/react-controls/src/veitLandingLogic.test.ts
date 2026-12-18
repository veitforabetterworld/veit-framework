import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitLandingStoryPhotoPosition, veitLandingTextOrderClass } from './veitLandingLogic.ts';

test('Fotogeschichten wechseln die Seite, beginnend links', () => {
  assert.deepEqual([0, 1, 2, 3].map(veitLandingStoryPhotoPosition), ['start', 'end', 'start', 'end']);
});

test('Text rückt nur bei Foto links nach hinten', () => {
  assert.equal(veitLandingTextOrderClass('start'), '@stage-medium:order-2');
  assert.equal(veitLandingTextOrderClass('end'), '');
});
