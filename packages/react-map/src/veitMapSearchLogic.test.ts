import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  veitLocalSearch,
  veitMapSearchTextsFor,
  veitMergeSearchHits,
  veitPlaceSearchHit,
  veitSearchActiveIndex,
  veitSearchDisplayOrder,
  veitSearchEnterHit,
  veitSearchNeedsOsmAttribution,
  veitSearchSections,
  type VeitMapSearchHit,
} from './veitMapSearchLogic.ts';

const hit = (id: string, group = 'local', source = 'local'): VeitMapSearchHit => ({ id, label: id, group, source, target: null });

test('Ortstreffer: ID mit Quelle, Fläche wird zum Rahmen, ohne Namen der Ersatztext', () => {
  const h = veitPlaceSearchHit(
    { id: '7', label: '', lat: 50, lng: 8, bbox: [7.9, 49.9, 8.1, 50.1], source: 'photon' },
    'Ohne Namen',
  );
  assert.equal(h.id, 'photon:7');
  assert.equal(h.label, 'Ohne Namen');
  assert.equal(h.group, 'place');
  assert.deepEqual(h.target, { type: 'bounds', west: 7.9, south: 49.9, east: 8.1, north: 50.1 });
  const p = veitPlaceSearchHit({ id: '8', label: 'Mainz', lat: 50, lng: 8.2, source: 'nominatim' });
  assert.deepEqual(p.target, { type: 'point', lat: 50, lng: 8.2 });
});

test('Eigene Objekte: Namensanfang vor Namensteil vor Beschreibung, höchstens sechs, zu kurze Eingabe leer', () => {
  const items = [
    { id: 1, name: 'Feuerwehr Nord', desc: '' },
    { id: 2, name: 'Alte Feuerwache', desc: '' },
    { id: 3, name: 'Brunnen', desc: 'neben der Feuerwehr' },
    { id: 4, name: 'Schule', desc: '' },
  ];
  const opts = {
    name: (i: (typeof items)[number]) => i.name,
    description: (i: (typeof items)[number]) => i.desc,
    hit: (i: (typeof items)[number]) => ({ id: `el-${i.id}`, target: null }),
  };
  assert.deepEqual(
    veitLocalSearch(items, 'feuer', opts).map((h) => h.id),
    ['el-1', 'el-2', 'el-3'],
  );
  assert.equal(veitLocalSearch(items, 'f', opts).length, 0);
  const many = Array.from({ length: 10 }, (_, i) => ({ id: i, name: `Punkt ${i}`, desc: '' }));
  assert.equal(veitLocalSearch(many, 'punkt', opts).length, 6);
  assert.equal(veitLocalSearch(items, 'schule', opts)[0]?.data, items[3]);
});

test('Zusammenführen: Reihenfolge bleibt, doppelte IDs einmal', () => {
  assert.deepEqual(
    veitMergeSearchHits([hit('a'), hit('b')], [hit('b', 'place'), hit('c', 'place')]).map((h) => h.id),
    ['a', 'b', 'c'],
  );
});

test('Abschnitte nach Gruppe, Tastaturfolge wie angezeigt', () => {
  const hits = [hit('p1', 'place'), hit('l1'), hit('p2', 'place'), hit('s1', 'station')];
  const sections = veitSearchSections(hits);
  assert.deepEqual(
    sections.map((s) => [s.group, s.items.map((i) => i.index)]),
    [
      ['place', [0, 2]],
      ['local', [1]],
      ['station', [3]],
    ],
  );
  assert.deepEqual(
    veitSearchDisplayOrder(hits).map((h) => h.id),
    ['p1', 'p2', 'l1', 's1'],
  );
});

test('Pfeiltasten bleiben an den Enden stehen, Enter nimmt sonst den ersten', () => {
  assert.equal(veitSearchActiveIndex(-1, 3, 'ArrowDown'), 0);
  assert.equal(veitSearchActiveIndex(2, 3, 'ArrowDown'), 2);
  assert.equal(veitSearchActiveIndex(0, 3, 'ArrowUp'), 0);
  assert.equal(veitSearchActiveIndex(1, 3, 'End'), 2);
  assert.equal(veitSearchActiveIndex(1, 3, 'Home'), 0);
  assert.equal(veitSearchActiveIndex(1, 0, 'ArrowDown'), -1);
  const hits = [hit('a'), hit('b')];
  assert.equal(veitSearchEnterHit(hits, 1)?.id, 'b');
  assert.equal(veitSearchEnterHit(hits, -1)?.id, 'a');
  assert.equal(veitSearchEnterHit([], -1), null);
});

test('OSM-Hinweis nur bei OSM-Quellen; Texte nach Sprache mit Überschreibung', () => {
  assert.equal(veitSearchNeedsOsmAttribution([hit('a')]), false);
  assert.equal(veitSearchNeedsOsmAttribution([hit('a', 'place', 'photon')]), true);
  assert.equal(veitMapSearchTextsFor('en-GB').noResults, 'No results');
  assert.equal(veitMapSearchTextsFor('de', { placeholder: 'Pegel suchen' }).placeholder, 'Pegel suchen');
});
