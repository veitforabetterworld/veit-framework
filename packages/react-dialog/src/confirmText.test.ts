import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { veitConfirmTextMatches } from './confirmText.js';

describe('veitConfirmTextMatches', () => {
  it('compares trimmed, optionally ignoring case', () => {
    assert.equal(veitConfirmTextMatches(' anna@example.de ', { expected: 'anna@example.de' }), true);
    assert.equal(veitConfirmTextMatches('Anna@Example.de', { expected: 'anna@example.de' }), false);
    assert.equal(veitConfirmTextMatches('Anna@Example.de', { expected: 'anna@example.de', caseInsensitive: true }), true);
    assert.equal(veitConfirmTextMatches('', { expected: '' }), false);
  });
});
