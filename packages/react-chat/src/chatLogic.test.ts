import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitChatFormatData, veitChatGroupPositions, veitChatPositionShows, veitChatRunMetaParts, veitChatTimeLabel, veitChatToolSummary, veitChatDuration } from './chatLogic.js';
import { chatTexts } from './texts.js';

const de = chatTexts('de');
const en = chatTexts('en');

test('Gruppen: gleicher Absender in kurzem Abstand', () => {
  const t0 = Date.UTC(2026, 11, 11, 10, 0);
  const positions = veitChatGroupPositions([
    { author: 'anna', time: t0 },
    { author: 'anna', time: t0 + 60_000 },
    { author: 'anna', time: t0 + 120_000 },
    { author: 'ben', time: t0 + 180_000 },
    { author: 'anna', time: t0 + 240_000 },
    { author: 'anna', time: t0 + 240_000 + 5 * 60_000 + 1 },
  ]);
  assert.deepEqual(positions, ['first', 'middle', 'last', 'single', 'single', 'single']);
});

test('Gruppen: ohne Autor zählt die Rolle, ohne Zeit nur der Absender, break trennt', () => {
  assert.deepEqual(
    veitChatGroupPositions([
      { role: 'user' },
      { role: 'user' },
      { role: 'assistant' },
      { role: 'assistant', break: true },
      { role: 'assistant', time: 'kaputt' },
    ]),
    ['first', 'last', 'single', 'first', 'last'],
  );
  assert.deepEqual(veitChatGroupPositions([]), []);
  assert.deepEqual(veitChatPositionShows('first'), { author: true, avatar: false, time: false });
  assert.deepEqual(veitChatPositionShows('last'), { author: false, avatar: true, time: true });
  assert.deepEqual(veitChatPositionShows('single'), { author: true, avatar: true, time: true });
});

test('Werkzeugaufrufe: Zusammenfassung', () => {
  assert.deepEqual(veitChatToolSummary([{ name: 'Einschalten' }], de), { label: '1 Aktion', names: 'Einschalten', status: 'ok' });
  assert.deepEqual(
    veitChatToolSummary(
      [
        { name: 'Termine', status: 'ok' },
        { name: 'Termine', status: 'running' },
        { name: 'Einschalten', status: 'ok' },
      ],
      de,
    ),
    { label: '3 Aktionen', names: 'Termine, Einschalten', status: 'running' },
  );
  assert.equal(veitChatToolSummary([{ name: 'A', status: 'running' }, { name: 'B', status: 'error' }], en).status, 'error');
  assert.equal(veitChatToolSummary([{ name: 'A' }, { name: 'B' }], en).label, '2 actions');
});

test('Lauf-Daten: Teile je Sprache', () => {
  const normalize = (parts: string[]) => parts.map((part) => part.replace(/\s/g, ' '));
  assert.deepEqual(normalize(veitChatRunMetaParts({ steps: 4, tokens: 1240, durationMs: 1800 }, de, 'de')), [
    '4 Schritte',
    '1.240 Tokens',
    '1,8 s',
  ]);
  assert.deepEqual(veitChatRunMetaParts({ steps: 1, tokens: 1240, durationMs: 1800 }, en, 'en'), ['1 step', '1,240 tokens', '1.8 s']);
  assert.deepEqual(veitChatRunMetaParts({ durationMs: 240 }, de, 'de'), ['240 ms']);
  assert.deepEqual(veitChatRunMetaParts({ steps: null }, de, 'de'), []);
  assert.deepEqual(veitChatRunMetaParts(null, de, 'de'), []);
  assert.equal(veitChatDuration(12_400, de, 'de'), '12 s');
  assert.equal(veitChatDuration(1000, de, 'de'), '1 s');
});

test('Daten als Text', () => {
  assert.equal(veitChatFormatData(undefined), '');
  assert.equal(veitChatFormatData('roh'), 'roh');
  assert.equal(veitChatFormatData({ a: 1 }), '{\n  "a": 1\n}');
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.equal(veitChatFormatData(cyclic), '[object Object]');
});

test('Zeit: heute nur Uhrzeit, sonst mit Datum', () => {
  const now = new Date(2026, 11, 11, 18, 0);
  const today = veitChatTimeLabel(new Date(2026, 11, 11, 14, 5), 'de', now);
  assert.equal(today, '14:05');
  assert.equal(veitChatTimeLabel(new Date(2026, 11, 10, 9, 30), 'de', now), '10.12., 09:30');
  assert.equal(veitChatTimeLabel(new Date(2025, 0, 2, 9, 30), 'de', now), '2.1.2025, 09:30');
  assert.equal(veitChatTimeLabel(undefined, 'de'), null);
  assert.equal(veitChatTimeLabel('kein Datum', 'de'), null);
});

