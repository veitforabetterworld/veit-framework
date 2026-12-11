import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  resolveVeitBreadcrumbs,
  resolveVeitHeadLayout,
  resolveVeitPageAsideBeside,
  veitPageAsideNeedPx,
} from './veitHeadLayout.ts';

const head = (available: number, title: number, actions: number) =>
  resolveVeitHeadLayout({ available, gap: 12, parts: { title, actions } });

test('Kopf: Aktionen neben dem Titel, wenn beides in eine Zeile passt', () => {
  assert.equal(head(400, 200, 188), 'inline');
  assert.equal(head(400, 200, 188.4), 'inline');
  assert.equal(head(400, 200, 189), 'stacked');
});

test('Kopf ohne Aktionen bleibt einzeilig, auch wenn der Titel umbricht', () => {
  assert.equal(head(100, 400, 0), 'inline');
});

test('Brotkrumen: kompakt nur die Elternseite, sonst die Kette, ohne Einträge nichts', () => {
  const crumbs = [
    { label: 'Karte', to: '/' },
    { label: 'Main', to: '/gewaesser/main' },
  ];
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'compact'), { mode: 'parent', parent: crumbs[1] });
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'medium'), { mode: 'chain', items: crumbs });
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'wide'), { mode: 'chain', items: crumbs });
  assert.deepEqual(resolveVeitBreadcrumbs([], 'wide'), { mode: 'none' });
  assert.deepEqual(resolveVeitBreadcrumbs(undefined, 'compact'), { mode: 'none' });
});

test('Begleitspalte: Platzbedarf aus Hauptspalte 36 rem, Abstand 1,5 rem und Spalte 18/22 rem', () => {
  assert.equal(veitPageAsideNeedPx('sm'), 888);
  assert.equal(veitPageAsideNeedPx('md'), 952);
  assert.equal(veitPageAsideNeedPx('sm', 20), 1110);
});

test('Begleitspalte: nebeneinander ab dem Platzbedarf, zurück erst 8 px darunter', () => {
  assert.equal(resolveVeitPageAsideBeside(887, 'sm'), false);
  assert.equal(resolveVeitPageAsideBeside(888, 'sm'), true);
  assert.equal(resolveVeitPageAsideBeside(881, 'sm', 16, true), true);
  assert.equal(resolveVeitPageAsideBeside(880, 'sm', 16, true), true);
  assert.equal(resolveVeitPageAsideBeside(879, 'sm', 16, true), false);
  assert.equal(resolveVeitPageAsideBeside(881, 'sm', 16, false), false);
});
