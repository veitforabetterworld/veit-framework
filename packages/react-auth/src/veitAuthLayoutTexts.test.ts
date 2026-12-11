import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import { veitAuthMessages } from './messages.ts';
import {
  VEIT_AUTH_CARD_FRAMED_FROM_PX,
  VEIT_AUTH_CODE_LENGTH,
  VEIT_AUTH_RESEND_COOLDOWN_SECONDS,
  veitAuthLayoutTexts,
  veitAuthLayoutTextsFor,
} from './veitAuthLayoutTexts.ts';

test('feste Werte des Rahmens', () => {
  assert.equal(VEIT_AUTH_CARD_FRAMED_FROM_PX, 480);
  assert.equal(VEIT_AUTH_RESEND_COOLDOWN_SECONDS, 60);
  assert.equal(VEIT_AUTH_CODE_LENGTH, 6);
});

test('Rahmentexte: de/en vollständig, Sprache aus dem Locale', () => {
  assert.deepEqual(Object.keys(veitAuthLayoutTexts.de).sort(), Object.keys(veitAuthLayoutTexts.en).sort());
  assert.equal(veitAuthLayoutTextsFor('de-DE').continueTo, 'Weiter zu');
  assert.equal(veitAuthLayoutTextsFor('en-GB').continueTo, 'Continue to');
  assert.equal(veitAuthLayoutTextsFor('fr').imprint, 'Legal notice');
  assert.equal(veitAuthLayoutTexts.de.identityChangeLabel('a@b.de'), 'Andere Adresse statt a@b.de');
});

test('Formulartexte: jeder Schlüssel in beiden Sprachen', () => {
  const de = Object.keys(veitAuthMessages.de).sort();
  const en = Object.keys(veitAuthMessages.en).sort();
  assert.deepEqual(de, en);
  for (const key of ['auth.privacy_agree_before', 'auth.privacy_link', 'auth.resend', 'auth.verify_title']) {
    assert.ok(de.includes(key), key);
  }
});
