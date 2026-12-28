import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberFromInput, numberToInput, steppedNumber } from './numberInput.js';

test('Zahl mit Komma oder Punkt, Unvollständiges und Werte außerhalb nicht', () => {
  assert.equal(numberFromInput('2,5', 0, 10), 2.5);
  assert.equal(numberFromInput(' -3.25', -10, 10), -3.25);
  for (const text of ['', '-', ',', 'a', '1,2,3', '11']) assert.equal(numberFromInput(text, 0, 10), null);
});

test('Anzeige mit dem Dezimalzeichen der Sprache', () => {
  assert.equal(numberToInput(2.5, 'de'), '2,5');
  assert.equal(numberToInput(2.5, 'en'), '2.5');
});

test('Schritte rasten auf Vielfache ein und halten die Grenzen', () => {
  assert.equal(steppedNumber(12, 5, 1, 0, 100), 15);
  assert.equal(steppedNumber(12, 5, -1, 0, 100), 10);
  assert.equal(steppedNumber(10, 5, 1, 0, 12), 12);
  assert.equal(steppedNumber(0.3, 0.1, 1, 0, 1), 0.4);
});
