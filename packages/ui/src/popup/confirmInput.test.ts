import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { confirmInputMatches } from './confirmInput.js';

describe('confirmInputMatches', () => {
  it('vergleicht ohne Leerraum am Rand, auf Wunsch ohne Groß-/Kleinschreibung', () => {
    assert.equal(confirmInputMatches(' anna@example.de ', { expected: 'anna@example.de' }), true);
    assert.equal(confirmInputMatches('Anna@Example.de', { expected: 'anna@example.de' }), false);
    assert.equal(confirmInputMatches('Anna@Example.de', { expected: 'anna@example.de', caseInsensitive: true }), true);
  });
  it('leer reicht nie, sonst jede Eingabe ohne Vorgabe', () => {
    assert.equal(confirmInputMatches('', { expected: '' }), false);
    assert.equal(confirmInputMatches('  ', {}), false);
    assert.equal(confirmInputMatches('Ordner', {}), true);
  });
});
