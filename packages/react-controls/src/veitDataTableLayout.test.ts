import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  resolveVeitDataTableLevel,
  resolveVeitDataTableRoles,
  toggleVeitDataTableSelectAll,
  veitDataTableHasReduced,
  veitDataTableNeed,
  veitDataTableSelectionState,
  VEIT_DATA_TABLE_HYSTERESIS_PX,
  type VeitDataTableMeasurement,
} from './veitDataTableLayout.ts';

// Benutzertabelle: Person (Titel), E-Mail (3), Rollen, Letzte Anmeldung, Löschen.
const users = (available: number): VeitDataTableMeasurement => ({
  available,
  columns: [
    { width: 200, priority: 1, title: true },
    { width: 230, priority: 3 },
    { width: 120, priority: 2 },
    { width: 160, priority: 2 },
    { width: 48, priority: 1 },
  ],
});

test('Platzbedarf: voll = Summe, ohne Priorität 3 = Rest, Titel mindestens so breit wie der verschobene Wert', () => {
  assert.equal(veitDataTableNeed(users(0), 'full'), 758);
  // E-Mail (230) wandert unter die Person (200) → Titelspalte 230.
  assert.equal(veitDataTableNeed(users(0), 'reduced'), 230 + 120 + 160 + 48);
  assert.equal(veitDataTableNeed(users(0), 'narrow'), 0);
  assert.equal(veitDataTableNeed({ ...users(0), extra: 40 }, 'full'), 798);
});

test('Stufe: volle Tabelle, dann ohne Priorität 3, dann Karten', () => {
  assert.equal(resolveVeitDataTableLevel(users(1200)), 'full');
  assert.equal(resolveVeitDataTableLevel(users(758)), 'full');
  assert.equal(resolveVeitDataTableLevel(users(700)), 'reduced');
  assert.equal(resolveVeitDataTableLevel(users(558)), 'reduced');
  assert.equal(resolveVeitDataTableLevel(users(343)), 'narrow');
});

test('Ohne Spalten mit Priorität 3 gibt es keine Zwischenstufe', () => {
  const m: VeitDataTableMeasurement = { available: 300, columns: [{ width: 200, priority: 1 }, { width: 200, priority: 2 }] };
  assert.equal(veitDataTableHasReduced(m.columns), false);
  assert.equal(resolveVeitDataTableLevel(m), 'narrow');
  assert.equal(resolveVeitDataTableLevel({ ...m, available: 400 }), 'full');
  // Nur Spalten mit 3: nichts bliebe übrig.
  assert.equal(veitDataTableHasReduced([{ priority: 3 }]), false);
});

test('Hysterese: zurück zur breiteren Darstellung erst mit Reserve, schmaler sofort', () => {
  const need = 758;
  assert.equal(resolveVeitDataTableLevel(users(need), 'narrow'), 'reduced');
  assert.equal(resolveVeitDataTableLevel(users(need + VEIT_DATA_TABLE_HYSTERESIS_PX), 'reduced'), 'full');
  assert.equal(resolveVeitDataTableLevel(users(need - 1), 'full'), 'reduced');
  assert.equal(resolveVeitDataTableLevel(users(need), 'full'), 'full');
  assert.equal(resolveVeitDataTableLevel(users(558 + 10), 'narrow'), 'narrow');
  assert.equal(resolveVeitDataTableLevel(users(558 + VEIT_DATA_TABLE_HYSTERESIS_PX), 'narrow'), 'reduced');
});

test('Rollen: angegebene Rolle, sonst erste Spalte ohne Rolle als Titel, Rest Meta', () => {
  const roles = resolveVeitDataTableRoles([
    { id: 'select', role: 'actions' },
    { id: 'name' },
    { id: 'mail', role: 'subtitle' },
    { id: 'sum', role: 'amount' },
    { id: 'date' },
  ]);
  assert.deepEqual([...roles], [
    ['select', 'actions'],
    ['name', 'title'],
    ['mail', 'subtitle'],
    ['sum', 'amount'],
    ['date', 'meta'],
  ]);
  const explicit = resolveVeitDataTableRoles([{ id: 'a' }, { id: 'b', role: 'title' }]);
  assert.equal(explicit.get('a'), 'meta');
  assert.equal(explicit.get('b'), 'title');
});

test('Auswahl: Zustand der Kopf-Checkbox und Umschalten für die sichtbaren Zeilen', () => {
  assert.equal(veitDataTableSelectionState(new Set(), [1, 2]), 'none');
  assert.equal(veitDataTableSelectionState(new Set([1]), [1, 2]), 'some');
  assert.equal(veitDataTableSelectionState(new Set([1, 2, 9]), [1, 2]), 'all');
  assert.equal(veitDataTableSelectionState(new Set([1]), []), 'none');
  // Auswahl auf anderen Seiten bleibt erhalten.
  assert.deepEqual(toggleVeitDataTableSelectAll([9, 1], [1, 2]), [9, 1, 2]);
  assert.deepEqual(toggleVeitDataTableSelectAll([9, 1, 2], [1, 2]), [9]);
});
