import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatVeitCompactNumber, formatVeitStatValue, veitStatTileTextsFor } from './veitStatTileLogic.ts';

const eur: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
// Intl setzt geschützte Leerzeichen; für den Vergleich normalisieren.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

test('kompakt auf Deutsch auch für Tausender (CLDR kürzt dort nicht)', () => {
  assert.equal(plain(formatVeitCompactNumber(4800, 'de-DE', eur)), '4,8 Tsd. €');
  assert.equal(plain(formatVeitCompactNumber(12480.2, 'de-DE', eur)), '12,5 Tsd. €');
  assert.equal(plain(formatVeitCompactNumber(-4800, 'de-DE', eur)), '-4,8 Tsd. €');
  assert.equal(plain(formatVeitCompactNumber(1_250_000, 'de-DE', eur)), '1,3 Mio. €');
  assert.equal(plain(formatVeitCompactNumber(950, 'de-DE', eur)), '950 €');
  assert.equal(plain(formatVeitCompactNumber(4800, 'de-DE')), '4,8 Tsd.');
});

test('kompakt auf Englisch über CLDR', () => {
  assert.equal(formatVeitCompactNumber(4800, 'en', eur), '€4.8K');
  assert.equal(formatVeitCompactNumber(1_250_000, 'en'), '1.3M');
});

test('Schreibweisen vom längsten zum kürzesten, ohne Doppelte', () => {
  assert.deepEqual(formatVeitStatValue(12480.2, 'de-DE', eur).map(plain), ['12.480,20 €', '12.480 €', '12,5 Tsd. €']);
  assert.deepEqual(formatVeitStatValue(42, 'de-DE').map(plain), ['42']);
  assert.deepEqual(formatVeitStatValue(1234, 'en').map(plain), ['1,234', '1.2K']);
});

test('Texte de/en, unbekannt → Englisch', () => {
  assert.equal(veitStatTileTextsFor('de-AT').up, 'gestiegen');
  assert.equal(veitStatTileTextsFor('fr').down, 'down');
});
