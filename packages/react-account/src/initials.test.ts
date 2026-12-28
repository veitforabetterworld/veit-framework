import assert from 'node:assert/strict';
import { it } from 'node:test';
import { initials } from './initials.ts';

it('Anfangsbuchstaben eines Namens', () => {
  assert.equal(initials('Ada Lovelace'), 'AL');
  assert.equal(initials(' anna  maria von x'), 'AM');
  assert.equal(initials('ada@example.org'), 'A');
  assert.equal(initials(''), '');
});
