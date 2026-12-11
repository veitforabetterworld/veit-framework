import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  veitHeaderAccountButtonLabel,
  veitHeaderAccountPresentation,
  veitHeaderAccountSections,
  veitHeaderNotificationsLabel,
} from './veitHeaderAccount.ts';
import { veitHeaderTexts } from './veitHeaderTexts.ts';

const de = veitHeaderTexts.de;

test('ohne Einträge keine Abschnitte', () => {
  assert.deepEqual(veitHeaderAccountSections(undefined), []);
  assert.deepEqual(veitHeaderAccountSections([]), []);
});

test('einzelne Einträge bilden einen Abschnitt ohne Überschrift', () => {
  const sections = veitHeaderAccountSections([
    { id: 'feedback', label: 'Feedback' },
    { id: 'admin', label: 'Admin', href: '/admin' },
  ]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0]!.label, undefined);
  assert.equal(sections[0]!.choice, false);
  assert.deepEqual(
    sections[0]!.items.map((item) => item.id),
    ['feedback', 'admin'],
  );
});

test('Gruppen trennen Abschnitte; leere Gruppen fallen weg', () => {
  const sections = veitHeaderAccountSections([
    { id: 'konto', label: 'Konto', href: '/konto' },
    {
      id: 'orgs',
      label: 'Meine Organisationen',
      items: [
        { id: 'a', label: 'Verein A', selected: true },
        { id: 'b', label: 'Verein B', selected: false },
      ],
    },
    { id: 'leer', items: [] },
    { id: 'feedback', label: 'Feedback' },
  ]);
  assert.deepEqual(
    sections.map((section) => [section.id, section.label, section.choice, section.items.length]),
    [
      ['items-konto', undefined, false, 1],
      ['orgs', 'Meine Organisationen', true, 2],
      ['items-feedback', undefined, false, 1],
    ],
  );
});

test('ein Eintrag mit selected macht den Abschnitt zur Auswahl (Wallet-Menü)', () => {
  const [wallets] = veitHeaderAccountSections([
    { id: 'w1', label: 'Haushalt', selected: true },
    { id: 'w2', label: 'Urlaub' },
  ]);
  assert.equal(wallets!.choice, true);
});

test('Glocke: Name, mit Ungelesenen die Zahl, ab 100 „99+“', () => {
  assert.equal(veitHeaderNotificationsLabel(de, 0), 'Benachrichtigungen');
  assert.equal(veitHeaderNotificationsLabel(de, 3), 'Benachrichtigungen (3 ungelesen)');
  assert.equal(veitHeaderNotificationsLabel(veitHeaderTexts.en, 120), 'Notifications (99+ unread)');
  assert.equal(veitHeaderNotificationsLabel(de, Number.NaN), 'Benachrichtigungen');
});

test('Konto-Knopf: Name in Klammern, leerer Name nur der Menüname', () => {
  assert.equal(veitHeaderAccountButtonLabel(de, 'Veit Götz'), 'Konto-Menü (Veit Götz)');
  assert.equal(veitHeaderAccountButtonLabel(de, '  '), 'Konto-Menü');
});

test('Sheet nur auf kompaktem Container', () => {
  assert.equal(veitHeaderAccountPresentation('compact'), 'sheet');
  assert.equal(veitHeaderAccountPresentation('medium'), 'popover');
  assert.equal(veitHeaderAccountPresentation('wide'), 'popover');
});
