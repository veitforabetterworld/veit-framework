import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import { resolveVeitFitLevel, sameVeitFit, veitFitLevels, veitFitNeed, veitFits, type VeitFitMeasurement } from './veitFit.ts';

test('Platzbedarf: fehlende Teile (0) zählen nicht, ein Abstand zwischen je zwei', () => {
  assert.equal(veitFitNeed([100, 0, 50, 30], 8), 196);
  assert.equal(veitFitNeed([100], 8), 100);
  assert.equal(veitFitNeed([0, 0], 8), 0);
});

test('passt mit halbem Pixel Rundungsreserve', () => {
  assert.equal(veitFits([100, 92], 8, 200), true);
  assert.equal(veitFits([100, 92.4], 8, 200), true);
  assert.equal(veitFits([100, 93], 8, 200), false);
});

test('erste passende Stufe, übersprungene Stufen (null/false), -1 wenn keine passt', () => {
  const levels = [[300, 200], null, false, [150, 40]] as const;
  assert.equal(resolveVeitFitLevel(levels, 600, 8), 0);
  assert.equal(resolveVeitFitLevel(levels, 300, 8), 3);
  assert.equal(resolveVeitFitLevel(levels, 100, 8), -1);
});

test('veitFitLevels: Index der passenden Stufe, sonst letzte oder fallback', () => {
  const m = (available: number): VeitFitMeasurement<'a' | 'b'> => ({ available, gap: 0, parts: { a: 100, b: 50 } });
  const resolve = veitFitLevels<'a' | 'b'>(({ parts }) => [[parts.a, parts.b], [parts.b]]);
  assert.equal(resolve(m(150)), 0);
  assert.equal(resolve(m(60)), 1);
  assert.equal(resolve(m(10)), 1);
  assert.equal(veitFitLevels<'a' | 'b'>(({ parts }) => [[parts.a]], 7)(m(10)), 7);
});

test('gleiches Ergebnis: Werte und flache Objekte', () => {
  assert.equal(sameVeitFit(2, 2), true);
  assert.equal(sameVeitFit(2, 3), false);
  assert.equal(sameVeitFit({ level: 1, roomy: false }, { level: 1, roomy: false }), true);
  assert.equal(sameVeitFit({ level: 1, roomy: false }, { level: 1, roomy: true }), false);
  assert.equal(sameVeitFit({ level: 1 }, { level: 1, roomy: false }), false);
  assert.equal(sameVeitFit(null, { level: 1 }), false);
});
