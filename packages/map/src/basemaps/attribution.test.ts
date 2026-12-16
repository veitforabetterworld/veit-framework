import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { CADASTRAL_SOURCES } from '../cadastral/sources.js';
import { attributionParts, basemapAttribution, joinAttribution } from './attribution.js';
import { cadastralBasemap, osmBasemap, topoBasemap } from './builtin.js';
import { readBasemapPreference, storeBasemapPreference, type BasemapPreference } from './preference.js';

describe('basemapAttribution', () => {
  it('kurz für die Karte, lang für Exporte', () => {
    assert.equal(basemapAttribution(osmBasemap), osmBasemap.attribution);
    assert.equal(basemapAttribution(osmBasemap, { long: true }), osmBasemap.attributionLong);
    assert.equal(basemapAttribution(topoBasemap, { long: true }), topoBasemap.attribution);
    assert.equal(basemapAttribution(undefined), '');
  });

  it('Flurkarte nennt das Land der Kartenmitte', () => {
    const source = CADASTRAL_SOURCES[0]!;
    assert.equal(basemapAttribution(cadastralBasemap, { cadastralSource: source }), source.attribution.short);
    assert.equal(basemapAttribution(cadastralBasemap, { cadastralSource: source, long: true }), source.attribution.pdf);
    assert.equal(basemapAttribution(osmBasemap, { cadastralSource: source }), osmBasemap.attribution);
  });

  it('fügt Quellen ohne Leere und Doppelte zusammen', () => {
    assert.deepEqual(attributionParts(['a', ' ', undefined, false, 'b', 'a ']), ['a', 'b']);
    assert.equal(joinAttribution(['a', null, 'b']), 'a · b');
  });
});

describe('Hintergrund merken', () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
  Reflect.set(globalThis, 'window', { localStorage: storage, sessionStorage: storage });
  afterEach(() => data.clear());
  const pref: BasemapPreference<'osm' | 'topo'> = { key: 'k', ids: ['osm', 'topo'], fallback: 'osm', legacy: { terrain: 'topo' } };

  it('liest Gespeichertes, alte Werte und fällt sonst zurück', () => {
    assert.equal(readBasemapPreference(pref), 'osm');
    storeBasemapPreference(pref, 'topo');
    assert.equal(readBasemapPreference(pref), 'topo');
    data.set('k', 'terrain');
    assert.equal(readBasemapPreference(pref), 'topo');
    data.set('k', 'weg');
    assert.equal(readBasemapPreference(pref), 'osm');
  });

  it('speichert nur bekannte Ids', () => {
    storeBasemapPreference(pref, 'weg' as 'osm');
    assert.equal(data.has('k'), false);
  });
});
