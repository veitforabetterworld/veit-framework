import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  clampVeitNumber,
  formatVeitCooldown,
  formatVeitNumber,
  parseVeitNumber,
  resolveVeitNumberFieldLayout,
  resolveVeitStepperMode,
  VEIT_DISCLOSURE_WIDE_FROM_PX,
  VEIT_NUMBER_FIELD_INLINE_FROM_PX,
  sanitizeVeitCode,
  veitCodeSeparatorsAfter,
  veitDecimalSeparator,
  veitPasswordRulesMet,
  veitPasswordScore,
  veitPasswordStrengthFor,
  veitStepperFitsBeside,
  veitStepperNeighbours,
} from './veitFormLogic.ts';
import { veitFormTexts, veitFormTextsFor } from './veitFormTexts.ts';

test('Stepper: ab 5 Schritten kompakt, sonst nach Passt-Messung', () => {
  assert.equal(resolveVeitStepperMode(4), 'below');
  assert.equal(resolveVeitStepperMode(4, true), 'beside');
  assert.equal(resolveVeitStepperMode(5, true), 'compact');
  assert.equal(resolveVeitStepperMode(9), 'compact');
});

test('Stepper: Nachbarn', () => {
  const ids = ['form', 'pattern', 'light', 'done'] as const;
  assert.deepEqual(veitStepperNeighbours(ids, 'form'), { index: 0, prev: null, next: 'pattern' });
  assert.deepEqual(veitStepperNeighbours(ids, 'light'), { index: 2, prev: 'pattern', next: 'done' });
  assert.deepEqual(veitStepperNeighbours(ids, 'done'), { index: 3, prev: 'light', next: null });
  assert.deepEqual(veitStepperNeighbours(ids as readonly string[], 'x'), { index: -1, prev: null, next: null });
});

test('NumberField: lesen mit Komma oder Punkt', () => {
  assert.equal(parseVeitNumber('1,5'), 1.5);
  assert.equal(parseVeitNumber(' 2.25 '), 2.25);
  assert.equal(parseVeitNumber('-3'), -3);
  assert.equal(parseVeitNumber(',5'), 0.5);
  assert.equal(parseVeitNumber('7,'), 7);
  assert.equal(parseVeitNumber(''), null);
  assert.equal(parseVeitNumber('-'), null);
  assert.equal(parseVeitNumber('1,2,3'), null);
  assert.equal(parseVeitNumber('abc'), null);
});

test('NumberField: schreiben je Sprache', () => {
  assert.equal(veitDecimalSeparator('de'), ',');
  assert.equal(veitDecimalSeparator('en'), '.');
  assert.equal(formatVeitNumber(1.23456, 'de'), '1,23');
  assert.equal(formatVeitNumber(1.23456, 'en', 3), '1.235');
  assert.equal(formatVeitNumber(12, 'de', 0), '12');
  assert.equal(formatVeitNumber(-0.0001, 'de'), '0');
  assert.equal(formatVeitNumber(12345.5, 'de', 1), '12345,5');
});

test('NumberField: begrenzen und runden', () => {
  assert.equal(clampVeitNumber(5, 0, 3), 3);
  assert.equal(clampVeitNumber(-1, 0, 3), 0);
  assert.equal(clampVeitNumber(2.6, 0, 3, true), 3);
});

test('CodeInput: nur Ziffern, Länge, Trennstriche', () => {
  assert.equal(sanitizeVeitCode('123 456', 6), '123456');
  assert.equal(sanitizeVeitCode('12-34-5678', 6), '123456');
  assert.equal(sanitizeVeitCode('ab', 6), '');
  assert.equal(sanitizeVeitCode('ab-12c', 6, 'alphanumeric'), 'AB12C');
  assert.equal(sanitizeVeitCode('x7k 9q2 zz', 6, 'alphanumeric'), 'X7K9Q2');
  assert.equal(sanitizeVeitCode('äb1', 4, 'alphanumeric'), 'B1');
  assert.deepEqual(veitCodeSeparatorsAfter(6, 3), [2]);
  assert.deepEqual(veitCodeSeparatorsAfter(8, 2), [1, 3, 5]);
  assert.deepEqual(veitCodeSeparatorsAfter(6), []);
  assert.deepEqual(veitCodeSeparatorsAfter(6, 6), []);
});

test('Button: Restzeit', () => {
  assert.equal(formatVeitCooldown(42), '0:42');
  assert.equal(formatVeitCooldown(65), '1:05');
  assert.equal(formatVeitCooldown(0.2), '0:01');
  assert.equal(formatVeitCooldown(-3), '0:00');
});

test('Passwort: Stärke und Regeln', () => {
  assert.equal(veitPasswordScore('', 10), 0);
  assert.equal(veitPasswordScore('abc', 10), 0);
  assert.equal(veitPasswordScore('abcdefghij', 10), 1);
  assert.equal(veitPasswordScore('Abcdefgh1!', 10), 3);
  assert.equal(veitPasswordScore('Abcdefgh1!xyzw', 10), 4);
  assert.equal(veitPasswordScore('abcdefghijklmnopqrst', 10), 2);

  const texts = veitFormTexts.de.password;
  const short = veitPasswordStrengthFor('kurz', { minLength: 10 }, texts);
  assert.equal(short.label, 'Zu kurz');
  assert.deepEqual(short.rules, [{ label: 'Mindestens 10 Zeichen', ok: false }]);
  assert.equal(veitPasswordRulesMet(short), false);
  assert.equal(veitPasswordRulesMet(veitPasswordStrengthFor('lang genug!', { minLength: 10 }, texts)), true);
});

test('Texte: Sprache auflösen', () => {
  assert.equal(veitFormTextsFor('de-AT').stepper.progress(2, 5), '2 von 5');
  assert.equal(veitFormTextsFor('fr').stepper.progress(2, 5), '2 of 5');
});

test('Stepper: nebeneinander nur, wenn die Messkopie in die Zeile passt', () => {
  assert.equal(veitStepperFitsBeside(0, 500), false);
  assert.equal(veitStepperFitsBeside(480, 500), true);
  assert.equal(veitStepperFitsBeside(500.4, 500), true);
  assert.equal(veitStepperFitsBeside(501, 500), false);
  assert.equal(resolveVeitStepperMode(4, veitStepperFitsBeside(480, 500)), 'beside');
  assert.equal(resolveVeitStepperMode(4, veitStepperFitsBeside(620, 500)), 'below');
  assert.equal(resolveVeitStepperMode(6, true), 'compact');
});

test('NumberField: auto ist inline ab 420 px, feste Layouts bleiben', () => {
  assert.equal(VEIT_NUMBER_FIELD_INLINE_FROM_PX, 420);
  assert.equal(resolveVeitNumberFieldLayout('auto', true), 'inline');
  assert.equal(resolveVeitNumberFieldLayout('auto', false), 'stacked');
  assert.equal(resolveVeitNumberFieldLayout('stacked', true), 'stacked');
  assert.equal(resolveVeitNumberFieldLayout('inline', false), 'inline');
});

test('DisclosureGroup: expandWide ab 900 px', () => {
  assert.equal(VEIT_DISCLOSURE_WIDE_FROM_PX, 900);
});
