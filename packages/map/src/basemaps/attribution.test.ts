import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CADASTRAL_SOURCES } from '../cadastral/sources.js';
import { attributionParts, basemapAttribution, joinAttribution } from './attribution.js';
import { cadastralBasemap, osmBasemap, topoBasemap } from './builtin.js';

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
