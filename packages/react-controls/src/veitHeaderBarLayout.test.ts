import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  resolveVeitHeaderBarCompactName,
  resolveVeitHeaderBarLevel,
  resolveVeitHeaderBarRoomy, resolveVeitMenuBarCollapsed, type VeitHeaderBarWidths } from './veitHeaderBarLayout.ts';

const base: VeitHeaderBarWidths = {
  available: 1000,
  gap: 8,
  brandFull: 160,
  brandCompact: 32,
  menu: 300,
  center: 0,
  actionsLabeled: 200,
  actionsIcon: 120,
  pinnedLabeled: 0,
  pinnedIcon: 0,
  burger: 36,
};

test('alles passt: Stufe 0', () => {
  assert.equal(resolveVeitHeaderBarLevel(base), 0);
});

test('Menü passt nicht mehr: Stufe 1', () => {
  // 160 + 300 + 200 + 2 * 8 = 676 > 600; ohne Menü 160 + 200 + 36 + 16 = 412
  assert.equal(resolveVeitHeaderBarLevel({ ...base, available: 600 }), 1);
});

test('auch ohne Menü zu breit: nur Logo und Icons (Stufe 2)', () => {
  // Stufe 1 braucht 412; Stufe 2: 32 + 120 + 36 + 16 = 204
  assert.equal(resolveVeitHeaderBarLevel({ ...base, available: 300 }), 2);
});

test('sehr schmal: Aktionen in den Hamburger (Stufe 3)', () => {
  assert.equal(resolveVeitHeaderBarLevel({ ...base, available: 180 }), 3);
});

test('ohne Menü wird Stufe 1 übersprungen und kein Hamburger eingerechnet', () => {
  const noMenu = { ...base, menu: 0 };
  // Stufe 0: 160 + 200 + 8 = 368
  assert.equal(resolveVeitHeaderBarLevel({ ...noMenu, available: 368 }), 0);
  // Stufe 2: 32 + 120 + 8 = 160
  assert.equal(resolveVeitHeaderBarLevel({ ...noMenu, available: 300 }), 2);
});

test('ohne Menü und ohne Aktionen bleibt es bei Stufe 2', () => {
  assert.equal(resolveVeitHeaderBarLevel({ ...base, menu: 0, actionsLabeled: 0, actionsIcon: 0, available: 10 }), 2);
});

test('Mittelbereich (Suchfeld) zählt mit seiner Mindestbreite', () => {
  assert.equal(resolveVeitHeaderBarLevel({ ...base, center: 240, available: 900 }), 1);
});

test('Menüleiste klappt erst zu, wenn sie nicht mehr passt', () => {
  assert.equal(resolveVeitMenuBarCollapsed(300, 300), false);
  assert.equal(resolveVeitMenuBarCollapsed(301, 300), true);
});

test('Zusatz hinter dem Namen nur bei reichlich Platz', () => {
  // ohne Zusatz 676, mit Zusatz (+140) 816
  assert.equal(resolveVeitHeaderBarRoomy({ ...base, available: 800 }, 300), false);
  assert.equal(resolveVeitHeaderBarRoomy({ ...base, available: 820 }, 300), true);
  assert.equal(resolveVeitHeaderBarRoomy(base, 160), false);
});

test('angeheftetes Konto-Menü und Glocke zählen mit und bleiben auf Stufe 3 stehen', () => {
  // pinned = Primäraktion + Glocke + Avatar mit Namen (labeled) bzw. nur Avatar (Icon)
  const withAccount = { ...base, pinnedLabeled: 260, pinnedIcon: 120 };
  // Stufe 0: 160 + 300 + 200 + 260 + 3 * 8 = 944
  assert.equal(resolveVeitHeaderBarLevel({ ...withAccount, available: 944 }), 0);
  assert.equal(resolveVeitHeaderBarLevel({ ...withAccount, available: 900 }), 1);
  // Stufe 2: 32 + 120 + 120 + 36 + 3 * 8 = 332
  assert.equal(resolveVeitHeaderBarLevel({ ...withAccount, available: 332 }), 2);
  assert.equal(resolveVeitHeaderBarLevel({ ...withAccount, available: 320 }), 3);
});

test('Kopfzeile kompakt: Name gekürzt, solange neben dem Logo Platz ist', () => {
  const bar: VeitHeaderBarWidths = { available: 343, gap: 8, brandFull: 220, brandCompact: 32, menu: 0, center: 0, actionsLabeled: 0, actionsIcon: 0, pinnedLabeled: 0, pinnedIcon: 88, burger: 36 };
  // 343 − (32 + 88 + 8) − 8 = 207 ≥ 72
  assert.equal(resolveVeitHeaderBarCompactName(bar, 2), true);
  // Stufe 0/1: Name ohnehin sichtbar
  assert.equal(resolveVeitHeaderBarCompactName(bar, 0), false);
  // eng: Icons und Hamburger lassen keinen Platz
  assert.equal(resolveVeitHeaderBarCompactName({ ...bar, available: 220, menu: 300, actionsLabeled: 200, actionsIcon: 80 }, 2), false);
});
