import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  VEIT_CHAT_GROUP_GAP_MS,
  VEIT_CHAT_STICK_INITIAL,
  VEIT_CHAT_STICK_TOLERANCE_PX,
  VEIT_CHAT_TYPING_STILL_MS,
  veitChatCanSend,
  veitChatComposerHeight,
  veitChatComposerKeyAction,
  veitChatDistanceToEnd,
  veitChatDuration,
  veitChatFormatData,
  veitChatGroupPositions,
  veitChatIsAtEnd,
  veitChatPositionShows,
  veitChatRunMetaParts,
  veitChatStick,
  veitChatTimeLabel,
  veitChatToolSummary,
  veitChatTypingPhrase,
  type VeitChatStickState,
} from './veitChatLogic.ts';
import { veitChatFormat, veitChatTexts, veitChatTextsFor } from './veitChatTexts.ts';

const de = veitChatTexts.de;
const en = veitChatTexts.en;

test('Abstand zum Ende und Toleranz', () => {
  assert.equal(veitChatDistanceToEnd({ scrollTop: 500, scrollHeight: 1000, clientHeight: 400 }), 100);
  assert.equal(veitChatDistanceToEnd({ scrollTop: 700, scrollHeight: 1000, clientHeight: 400 }), 0);
  const end = 1000 - 400;
  assert.equal(veitChatIsAtEnd({ scrollTop: end - VEIT_CHAT_STICK_TOLERANCE_PX, scrollHeight: 1000, clientHeight: 400 }), true);
  assert.equal(veitChatIsAtEnd({ scrollTop: end - VEIT_CHAT_STICK_TOLERANCE_PX - 1, scrollHeight: 1000, clientHeight: 400 }), false);
  // Kurzer Inhalt, der nicht scrollt, ist immer am Ende.
  assert.equal(veitChatIsAtEnd({ scrollTop: 0, scrollHeight: 300, clientHeight: 400 }), true);
});

test('Kleben: unten folgt neuem Inhalt', () => {
  const result = veitChatStick(VEIT_CHAT_STICK_INITIAL, { type: 'grow' });
  assert.equal(result.scrollToEnd, true);
  assert.equal(result.state.unseen, false);
});

test('Kleben: hochgescrollt bleibt stehen und meldet Neues', () => {
  const up = veitChatStick(VEIT_CHAT_STICK_INITIAL, {
    type: 'scroll',
    metrics: { scrollTop: 0, scrollHeight: 2000, clientHeight: 400 },
  });
  assert.deepEqual(up.state, { stuck: false, unseen: false, following: false });
  const grown = veitChatStick(up.state, { type: 'grow' });
  assert.equal(grown.scrollToEnd, false);
  assert.equal(grown.state.unseen, true);
  // Wachsen weiter oben (Karte aufgeklappt) meldet nichts.
  const above = veitChatStick(up.state, { type: 'grow', atEnd: false });
  assert.equal(above.state.unseen, false);
  // Wieder unten angekommen: Hinweis weg, klebt wieder.
  const back = veitChatStick(grown.state, {
    type: 'scroll',
    metrics: { scrollTop: 1600, scrollHeight: 2000, clientHeight: 400 },
  });
  assert.deepEqual(back.state, { stuck: true, unseen: false, following: false });
});

test('Kleben: Folgen übersteht Zwischenstände des weichen Scrollens, Eingriff beendet es', () => {
  const scrolledUp: VeitChatStickState = { stuck: false, unseen: true, following: false };
  const follow = veitChatStick(scrolledUp, { type: 'follow' });
  assert.equal(follow.scrollToEnd, true);
  assert.deepEqual(follow.state, { stuck: true, unseen: false, following: true });
  const midway = veitChatStick(follow.state, {
    type: 'scroll',
    metrics: { scrollTop: 800, scrollHeight: 2000, clientHeight: 400 },
  });
  assert.equal(midway.state.stuck, true);
  // Neuer Inhalt während des Folgens: weiter ans Ende.
  assert.equal(veitChatStick(midway.state, { type: 'grow' }).scrollToEnd, true);
  const intent = veitChatStick(midway.state, { type: 'intent' });
  assert.equal(intent.state.following, false);
  const after = veitChatStick(intent.state, {
    type: 'scroll',
    metrics: { scrollTop: 700, scrollHeight: 2000, clientHeight: 400 },
  });
  assert.equal(after.state.stuck, false);
});

test('Gruppen: gleicher Absender in kurzem Abstand', () => {
  const t0 = Date.UTC(2026, 11, 11, 10, 0);
  const positions = veitChatGroupPositions([
    { author: 'anna', time: t0 },
    { author: 'anna', time: t0 + 60_000 },
    { author: 'anna', time: t0 + 120_000 },
    { author: 'ben', time: t0 + 180_000 },
    { author: 'anna', time: t0 + 240_000 },
    { author: 'anna', time: t0 + 240_000 + VEIT_CHAT_GROUP_GAP_MS + 1 },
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

test('Eingabe: Tasten', () => {
  const base = { key: 'Enter', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, isComposing: false };
  assert.equal(veitChatComposerKeyAction(base), 'send');
  assert.equal(veitChatComposerKeyAction({ ...base, shiftKey: true }), 'newline');
  assert.equal(veitChatComposerKeyAction({ ...base, altKey: true }), 'newline');
  assert.equal(veitChatComposerKeyAction({ ...base, ctrlKey: true }), 'send');
  assert.equal(veitChatComposerKeyAction({ ...base, isComposing: true }), null);
  assert.equal(veitChatComposerKeyAction({ ...base, key: 'a' }), null);
  assert.equal(veitChatCanSend('  \n '), false);
  assert.equal(veitChatCanSend('Hallo'), true);
  assert.equal(veitChatCanSend('Hallo', true), false);
  // Mit Anhang auch ohne Text, gesperrt nie.
  assert.equal(veitChatCanSend('  ', false, true), true);
  assert.equal(veitChatCanSend('', true, true), false);
});

test('Eingabe: wächst bis 5 Zeilen, dann scrollt sie', () => {
  const metrics = { lineHeight: 24, paddingBlock: 20, borderBlock: 0 };
  assert.deepEqual(veitChatComposerHeight({ ...metrics, scrollHeight: 0 }), { height: 44, overflow: false });
  assert.deepEqual(veitChatComposerHeight({ ...metrics, scrollHeight: 44 }), { height: 44, overflow: false });
  assert.deepEqual(veitChatComposerHeight({ ...metrics, scrollHeight: 92 }), { height: 92, overflow: false });
  assert.deepEqual(veitChatComposerHeight({ ...metrics, scrollHeight: 140 }), { height: 140, overflow: false });
  assert.deepEqual(veitChatComposerHeight({ ...metrics, scrollHeight: 400 }), { height: 140, overflow: true });
  assert.deepEqual(veitChatComposerHeight({ ...metrics, borderBlock: 2, scrollHeight: 400 }), { height: 142, overflow: true });
});

test('Tipp-Indikator: erste und zweite Ansage', () => {
  assert.equal(veitChatTypingPhrase(0, undefined, undefined, de), 'Schreibt …');
  assert.equal(veitChatTypingPhrase(0, 'Einen Moment.', 'Ich bin noch dran.', de), 'Einen Moment.');
  assert.equal(veitChatTypingPhrase(VEIT_CHAT_TYPING_STILL_MS, 'Einen Moment.', 'Ich bin noch dran.', de), 'Ich bin noch dran.');
  assert.equal(veitChatTypingPhrase(VEIT_CHAT_TYPING_STILL_MS, 'Einen Moment.', '  ', de), 'Einen Moment.');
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
  assert.deepEqual(veitChatRunMetaParts({ steps: null }, de), []);
  assert.deepEqual(veitChatRunMetaParts(null, de), []);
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
  assert.equal(today?.label, '14:05');
  assert.equal(today?.iso, new Date(2026, 11, 11, 14, 5).toISOString());
  assert.equal(veitChatTimeLabel(new Date(2026, 11, 10, 9, 30), 'de', now)?.label, '10.12., 09:30');
  assert.equal(veitChatTimeLabel(new Date(2025, 0, 2, 9, 30), 'de', now)?.label, '2.1.2025, 09:30');
  assert.equal(veitChatTimeLabel(undefined), null);
  assert.equal(veitChatTimeLabel('kein Datum'), null);
});

test('Texte: Sprache wählen und Platzhalter ersetzen', () => {
  assert.equal(veitChatTextsFor('de-AT'), de);
  assert.equal(veitChatTextsFor(undefined), de);
  assert.equal(veitChatTextsFor('fr'), en);
  assert.equal(veitChatFormat('{count} Aktionen', { count: 3 }), '3 Aktionen');
  assert.equal(veitChatFormat('{x}', {}), '{x}');
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
});
