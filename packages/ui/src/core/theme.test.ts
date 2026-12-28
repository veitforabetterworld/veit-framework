import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withAlpha } from './theme.js';

test('withAlpha', () => {
  assert.equal(withAlpha('#b00d27', 0.1), 'rgba(176, 13, 39, 0.1)');
  assert.equal(withAlpha('#fff', 0.5), 'rgba(255, 255, 255, 0.5)');
  assert.equal(withAlpha('rgba(27, 30, 33, 0.14)', 1), 'rgba(27, 30, 33, 1)');
  assert.equal(withAlpha('tomato', 0.5), 'tomato');
});
