import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import { resolveVeitSegmentedLayout, resolveVeitTabBarOverflow, veitTabBarKeyTarget, veitTabBarNeighbors, veitTabId } from './veitTabBarLayout.ts';

const tabs = [80, 100, 60, 120, 90];

test('alle Reiter passen: kein „Mehr“', () => {
  // 450 + 4 Abstände à 4 = 466
  assert.equal(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 466, active: 0 }), null);
});

test('zu schmal: aktiver Reiter plus von vorn so viele, wie neben „Mehr“ passen', () => {
  // 80 + 100 + 70 (Mehr) + 2 Abstände = 258
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 260, active: 0 }), [0, 1]);
  // aktiver Reiter 3 (120) zuerst reserviert: 120 + 80 + 70 + 8 = 278; + 100 passt nicht mehr
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 300, active: 3 }), [0, 3]);
});

test('Reihenfolge bleibt: nach dem ersten, der nicht passt, kommt keiner mehr dazu', () => {
  // 80 + 70 + 4 = 154 passt, + 100 nicht; die kleinere 60 dahinter wird nicht nachgeschoben
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 220, active: 0 }), [0]);
});

test('sehr schmal: nur der aktive Reiter (auch wenn er selbst nicht ganz passt)', () => {
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 100, active: 4 }), [4]);
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 0, active: 2 }), [2]);
});

test('ohne aktiven Reiter: von vorn, was passt', () => {
  assert.deepEqual(resolveVeitTabBarOverflow({ tabs, more: 70, gap: 4, available: 260, active: -1 }), [0, 1]);
});

const items = [
  { id: 'a' },
  { id: 'b', disabled: true },
  { id: 'c' },
  { id: 'd' },
] as const;

test('Nachbarn überspringen gesperrte Reiter, ohne Umlauf', () => {
  assert.deepEqual(veitTabBarNeighbors(items, 'a'), { prev: undefined, next: 'c' });
  assert.deepEqual(veitTabBarNeighbors(items, 'c'), { prev: 'a', next: 'd' });
  assert.deepEqual(veitTabBarNeighbors(items, 'd'), { prev: 'c', next: undefined });
  assert.deepEqual(veitTabBarNeighbors(items, 'x' as 'a'), {});
});

test('Tastatur: Pfeile mit Umlauf, Pos1/Ende, gesperrte übersprungen', () => {
  assert.equal(veitTabBarKeyTarget(items, 'a', 'ArrowRight'), 'c');
  assert.equal(veitTabBarKeyTarget(items, 'a', 'ArrowLeft'), 'd');
  assert.equal(veitTabBarKeyTarget(items, 'd', 'ArrowRight'), 'a');
  assert.equal(veitTabBarKeyTarget(items, 'c', 'Home'), 'a');
  assert.equal(veitTabBarKeyTarget(items, 'a', 'End'), 'd');
  assert.equal(veitTabBarKeyTarget(items, 'a', 'Enter'), null);
  assert.equal(veitTabBarKeyTarget([{ id: 'a', disabled: true }], 'a', 'ArrowRight'), null);
});

test('Id des Reiters zu einem Reiterinhalt', () => {
  assert.equal(veitTabId('p1', 'konto'), 'p1-tab-konto');
});

test('Segmente: alle, wenn die Gruppe mit Innenabstand passt', () => {
  // 4 × 60 + 3 × 2 Abstand + 2 × 2 Innenabstand = 250
  assert.deepEqual(resolveVeitSegmentedLayout({ tabs: [60, 60, 60, 60], more: 70, available: 250, active: 0 }), { mode: 'all' });
});

test('Segmente: „Mehr“ in der Gruppe, solange zwei Segmente sichtbar bleiben', () => {
  assert.deepEqual(resolveVeitSegmentedLayout({ tabs: [60, 60, 60, 60], more: 70, available: 249, active: 3 }), {
    mode: 'more',
    visible: [0, 3],
  });
});

test('Segmente: Auswahlliste, wenn neben „Mehr“ nur eines bliebe', () => {
  assert.deepEqual(resolveVeitSegmentedLayout({ tabs: [60, 60, 60, 60], more: 70, available: 140, active: 0 }), { mode: 'select' });
  assert.deepEqual(resolveVeitSegmentedLayout({ tabs: [60, 60], more: 70, available: 100, active: 0 }), { mode: 'select' });
});

test('Segmente: gemessene Gruppenbreite entscheidet „alle“ (Rundung der Einzelbreiten)', () => {
  // Gemessen bei 768 px: Summe gerundeter Teile 502 + Innenabstand > 501, die Gruppe selbst ist 505 breit.
  const tabs = [89, 72, 88, 86, 89, 68];
  assert.deepEqual(resolveVeitSegmentedLayout({ tabs, more: 82, group: 505, available: 505, active: 0 }), { mode: 'all' });
  assert.equal(resolveVeitSegmentedLayout({ tabs, more: 82, group: 505, available: 480, active: 0 }).mode, 'more');
});
