import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendText, strokePath } from './strokes.js';

test('Linienzug wird zum Pfad, ein Punkt bleibt sichtbar', () => {
  assert.equal(strokePath([{ x: 1, y: 2 }, { x: 3.14159, y: 4 }]), 'M1 2L3.1 4');
  assert.equal(strokePath([{ x: 1, y: 2 }]), 'M1 2L1.1 2');
});

test('Erkannter Text kommt mit einem Leerzeichen dahinter', () => {
  assert.equal(appendText('', ' Hallo '), 'Hallo');
  assert.equal(appendText('Hallo', 'Welt'), 'Hallo Welt');
  assert.equal(appendText('Hallo\n', 'Welt'), 'Hallo\nWelt');
  assert.equal(appendText('Hallo', '  '), 'Hallo');
});
