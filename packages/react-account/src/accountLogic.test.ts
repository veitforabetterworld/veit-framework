import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  sortVeitAccountSections,
  veitAccountDeepLink,
  veitAccountMfaFromStatus,
  veitAccountSessionLine,
  veitBase64UrlToBytes,
  veitBytesToBase64Url,
} from './accountLogic.ts';
import { veitAccountFormat, veitAccountTexts, veitAccountTextsFor } from './texts.ts';

test('Deep-Links in das zentrale Konto', () => {
  assert.equal(veitAccountDeepLink('https://konto.example/konto', 'security'), 'https://konto.example/konto/sicherheit');
  assert.equal(veitAccountDeepLink('https://konto.example/konto/', 'devices'), 'https://konto.example/konto/geraete');
  assert.equal(
    veitAccountDeepLink('https://konto.example/konto?from=tracker#x', 'delete'),
    'https://konto.example/konto/loeschen?from=tracker#x',
  );
});

test('Abschnitte nach order, stabil, ohne order nach den eingebauten', () => {
  const sorted = sortVeitAccountSections([
    { id: 'loeschen', order: 100 },
    { id: 'push' },
    { id: 'profil', order: 10 },
    { id: 'api', order: 15 },
    { id: 'messstellen' },
  ]);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['profil', 'api', 'push', 'messstellen', 'loeschen'],
  );
});

test('Zweite Zeile einer Sitzung: seit … · zuletzt aktiv …', () => {
  const format = { since: (v: unknown) => `seit ${String(v)}`, lastSeen: (v: unknown) => `zuletzt ${String(v)}` };
  assert.equal(veitAccountSessionLine({ since: 'A', lastSeen: 'B' }, format), 'seit A · zuletzt B');
  assert.equal(veitAccountSessionLine({ detail: '10.0.0.1', since: 'A', lastSeen: 'B' }, format), '10.0.0.1 · zuletzt B');
  assert.equal(veitAccountSessionLine({ detail: 'x' }, format), 'x');
  assert.equal(veitAccountSessionLine({}, format), '');
});

test('Zwei-Faktor aus dem alten Status', () => {
  assert.deepEqual(veitAccountMfaFromStatus(null), { totp: false, email: false });
  assert.deepEqual(veitAccountMfaFromStatus({ mfaEnabled: true, mfaMethod: 'email' }), { totp: false, email: true });
  assert.deepEqual(veitAccountMfaFromStatus({ mfaEnabled: false, mfaMethod: 'totp' }), { totp: false, email: false });
});

test('Base64url hin und zurück', () => {
  const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255]);
  const encoded = veitBytesToBase64Url(bytes);
  assert.doesNotMatch(encoded, /[+/=]/);
  assert.deepEqual([...veitBase64UrlToBytes(encoded)], [...bytes]);
  assert.equal(veitBytesToBase64Url(null), '');
});

test('Texte: Sprache, Ergänzung fehlender Schlüssel, Platzhalter', () => {
  assert.equal(veitAccountTextsFor('de-DE').sessionsRevokeOthers, 'Alle anderen abmelden');
  assert.equal(veitAccountTextsFor('fr').sessionsRevokeOthers, 'Sign out all others');
  const { passkeysTitle: _omit, ...older } = veitAccountTexts.de;
  void _omit;
  assert.equal(veitAccountTextsFor('de', { ...older, profileTitle: 'Ich' }).passkeysTitle, 'Passkeys');
  assert.equal(veitAccountTextsFor('de', { ...older, profileTitle: 'Ich' }).profileTitle, 'Ich');
  assert.equal(veitAccountFormat('„{name}“ wird abgemeldet.', { name: 'Firefox' }), '„Firefox“ wird abgemeldet.');
  assert.equal(veitAccountFormat('{x}', {}), '{x}');
  for (const lang of ['de', 'en'] as const) {
    for (const [key, value] of Object.entries(veitAccountTexts[lang])) assert.ok(value.trim(), `${lang}.${key} leer`);
  }
  assert.deepEqual(Object.keys(veitAccountTexts.de).sort(), Object.keys(veitAccountTexts.en).sort());
});
