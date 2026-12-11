import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  resolveVeitListItemTrailing,
  splitVeitCodeBreaks,
  veitListItemBodyWidth,
  VEIT_LIST_ITEM_MIN_BODY_PX,
  type VeitListItemWidths,
} from './veitListItemLayout.ts';

const row = (available: number, over: Partial<VeitListItemWidths> = {}): VeitListItemWidths => ({
  available,
  gap: 8,
  leading: 32,
  trailing: 160,
  actions: 0,
  ...over,
});

test('Breite für Titel und Meta: Zeile minus leading, trailing, actions und Abstände', () => {
  assert.equal(veitListItemBodyWidth(row(500)), 500 - 32 - 160 - 2 * 8);
  assert.equal(veitListItemBodyWidth(row(500, { actions: 40 })), 500 - 32 - 160 - 40 - 3 * 8);
  assert.equal(veitListItemBodyWidth(row(500, { leading: 0, trailing: 0 })), 500);
});

test('trailing rutscht unter den Titel, wenn daneben weniger als die Mindestbreite bliebe', () => {
  const edge = 32 + 160 + 2 * 8 + VEIT_LIST_ITEM_MIN_BODY_PX;
  assert.equal(resolveVeitListItemTrailing(row(edge)), 'side');
  assert.equal(resolveVeitListItemTrailing(row(edge - 1)), 'below');
  assert.equal(resolveVeitListItemTrailing(row(343)), 'below');
  assert.equal(resolveVeitListItemTrailing(row(800)), 'side');
  // Ohne trailing gibt es nichts zu verschieben.
  assert.equal(resolveVeitListItemTrailing(row(100, { trailing: 0 })), 'side');
});

test('badge zählt in der Messung: Titel und Badge brauchen nebeneinander Platz', () => {
  const edge = 32 + 160 + 2 * 8 + VEIT_LIST_ITEM_MIN_BODY_PX;
  assert.equal(resolveVeitListItemTrailing(row(edge, { badge: 60 })), 'below');
  assert.equal(resolveVeitListItemTrailing(row(edge + 68, { badge: 60 })), 'side');
  assert.equal(resolveVeitListItemTrailing(row(edge + 67, { badge: 60 })), 'below');
  assert.equal(resolveVeitListItemTrailing(row(edge, { badge: 0 })), 'side');
});

test('schmales trailing (Chevron) bleibt rechts, auch mit badge in schmaler Spalte', () => {
  assert.equal(resolveVeitListItemTrailing(row(260, { leading: 0, trailing: 20, badge: 90 })), 'side');
  assert.equal(resolveVeitListItemTrailing(row(260, { leading: 0, trailing: 120, badge: 90 })), 'below');
});

test('Code bricht hinter /, mehrere / bleiben zusammen', () => {
  assert.deepEqual(splitVeitCodeBreaks('https://api.example.org/v1/chat'), ['https://', 'api.example.org/', 'v1/', 'chat']);
  assert.deepEqual(splitVeitCodeBreaks('sk-abc'), ['sk-abc']);
  assert.deepEqual(splitVeitCodeBreaks('/pfad/'), ['/', 'pfad/']);
  assert.deepEqual(splitVeitCodeBreaks(''), ['']);
  assert.equal(splitVeitCodeBreaks('a/b//c').join(''), 'a/b//c');
});
