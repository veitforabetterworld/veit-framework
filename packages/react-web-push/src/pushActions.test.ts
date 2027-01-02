import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postOf } from './pushActions.ts';

test('findet die Adresse zum Knopf und nimmt nur eigene Pfade', () => {
  const actions = JSON.stringify([{ id: 'yes', post: '/api/a' }, { id: 'evil', post: '//example.org/a' }]);
  assert.equal(postOf({ actions }, 'yes'), '/api/a');
  assert.equal(postOf({ actions }, 'evil'), null);
  assert.equal(postOf({ actions }, 'no'), null);
  assert.equal(postOf({ actions: '{' }, 'yes'), null);
  assert.equal(postOf(undefined, 'yes'), null);
});
