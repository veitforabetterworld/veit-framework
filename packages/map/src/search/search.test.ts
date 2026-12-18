import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOverpassPoiQuery,
  createOsmPlaceSearch,
  createPlaceSearch,
  formatNominatimLabel,
  formatPhotonLabel,
  formatPhotonSubtitle,
  navigateMapToSearchTarget,
  nominatimProvider,
  parseOverpassPois,
  parsePhotonFeatures,
  photonProvider,
  scoreTextMatch,
  searchTargetForCoordinates,
  searchTargetForResult,
  VeitSearchError,
  type FetchLike,
  type NominatimRow,
  type PhotonFeature,
  type VeitPlaceSearchProvider,
} from './index.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const photonHit = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [10.89, 49.59] }, properties: { osm_id: 1, osm_type: 'W', name: 'Zum Flughafen', city: 'Herzogenaurach' } },
  ],
};
const nominatimHit: NominatimRow[] = [
  {
    place_id: 99,
    lat: '49.5911210',
    lon: '11.0077288',
    display_name: 'Rathaus Erlangen, Rathausplatz, Erlangen, Bayern, Deutschland',
    name: 'Rathaus Erlangen',
    class: 'amenity',
    type: 'townhall',
    boundingbox: ['49.59', '49.592', '11.007', '11.009'],
    address: { amenity: 'Rathaus Erlangen', road: 'Rathausplatz', city: 'Erlangen' },
  },
];

describe('Photon (aus Plenivo osmSearch.test)', () => {
  it('Beschriftungen', () => {
    assert.equal(formatPhotonLabel({ name: 'Zum Flughafen', city: 'Herzogenaurach' }), 'Zum Flughafen, Herzogenaurach');
    assert.equal(formatPhotonLabel({ name: 'Rathaus Erlangen', city: 'Erlangen' }), 'Rathaus Erlangen');
    assert.equal(formatPhotonLabel({ street: 'Königstraße', housenumber: '88', city: 'Fürth' }), 'Königstraße 88, Fürth');
    assert.equal(formatPhotonSubtitle({ name: 'Zum Flughafen', city: 'Herzogenaurach', state: 'Bayern' }), 'Herzogenaurach, Bayern');
  });

  it('parst und entdoppelt', () => {
    const f = photonHit.features[0] as PhotonFeature;
    const r = parsePhotonFeatures([f, f]);
    assert.equal(r.length, 1);
    assert.deepEqual([r[0]!.label, r[0]!.lat, r[0]!.lng, r[0]!.source], ['Zum Flughafen, Herzogenaurach', 49.59, 10.89, 'photon']);
    const withExtent = parsePhotonFeatures([{ ...f, properties: { ...f.properties, extent: [10, 50, 11, 49] } }]);
    assert.deepEqual(withExtent[0]!.bbox, [10, 49, 11, 50]);
  });
});

describe('Nominatim', () => {
  it('Beschriftung: POI mit Ort, sonst Anschrift', () => {
    assert.equal(formatNominatimLabel(nominatimHit[0]!), 'Rathaus Erlangen');
    assert.equal(
      formatNominatimLabel({ place_id: 1, lat: '0', lon: '0', display_name: 'x', address: { road: 'Hauptstr.', house_number: '3', postcode: '91054', city: 'Erlangen' } }),
      'Hauptstr. 3, 91054 Erlangen',
    );
  });
});

describe('createPlaceSearch', () => {
  it('Photon mit Treffern: Nominatim wird nicht gefragt', async () => {
    const urls: string[] = [];
    const fetchMock: FetchLike = async (url) => (urls.push(url), json(photonHit));
    const search = createPlaceSearch([photonProvider({ fetch: fetchMock }), nominatimProvider({ fetch: fetchMock, minIntervalMs: 0 })]);
    const r = await search('Zum Flugh', { near: { lat: 49.59, lng: 10.89 } });
    assert.equal(urls.length, 1);
    assert.match(urls[0]!, /lat=49.59&lon=10.89/);
    assert.equal(r[0]!.source, 'photon');
  });

  it('ohne Photon-Treffer oder bei Photon-Fehler: Nominatim', async () => {
    for (const photonResponse of [json({ features: [] }), json({}, 502)]) {
      const urls: string[] = [];
      const fetchMock: FetchLike = async (url) => {
        urls.push(url);
        return url.includes('photon') ? photonResponse.clone() : json(nominatimHit);
      };
      const search = createPlaceSearch([photonProvider({ fetch: fetchMock }), nominatimProvider({ fetch: fetchMock, minIntervalMs: 0 })]);
      const r = await search('Rathaus Erlangen', { bounds: { south: 49, west: 10, north: 50, east: 11 } });
      assert.equal(r.length, 1);
      assert.equal(r[0]!.source, 'nominatim');
      assert.equal(r[0]!.kind, 'amenity/townhall');
      assert.deepEqual(r[0]!.bbox, [11.007, 49.59, 11.009, 49.592]);
      assert.ok(urls.some((u) => u.includes('viewbox=10%2C50%2C11%2C49')));
    }
  });

  it('alle Anbieter kaputt → Fehler mit Code; kurzer Begriff → leer', async () => {
    const search = createPlaceSearch([photonProvider({ fetch: async () => json({}, 500) })]);
    await assert.rejects(search('Erlangen'), (e) => e instanceof VeitSearchError && e.code === 'http_error' && e.status === 500);
    assert.deepEqual(await search('E'), []);
    assert.equal(typeof createOsmPlaceSearch(), 'function');
  });

  it('Host-Anbieter mit eigenen Daten (z. B. Pegel) im merge-Modus', async () => {
    const stations: VeitPlaceSearchProvider<{ slug: string }> = {
      id: 'hwd',
      async search(q) {
        return [{ id: 's-1', label: `${q} Pegel`, lat: 1, lng: 2, kind: 'station', source: 'hwd', data: { slug: 'p1' } }];
      },
    };
    const failing: VeitPlaceSearchProvider<{ slug: string }> = { id: 'x', search: async () => Promise.reject(new Error('down')) };
    const r = await createPlaceSearch([stations, failing], { mode: 'merge' })('Main');
    assert.equal(r[0]!.data?.slug, 'p1');
  });
});

describe('POI und Navigation', () => {
  it('Overpass-Abfrage und Elemente', () => {
    const q = buildOverpassPoiQuery('bus_stop', 49, 11, 100);
    assert.match(q, /node\["highway"="bus_stop"\]\(around:500,49,11\);/);
    assert.doesNotMatch(q, /way\["highway"/);
    const r = parseOverpassPois(
      [
        { type: 'node', id: 1, lat: 49, lon: 11, tags: { name: 'A' } },
        { type: 'way', id: 2, center: { lat: 49.1, lon: 11.1 } },
        { type: 'node', id: 1, lat: 49, lon: 11 },
      ],
      'bakery',
    );
    assert.deepEqual(r.map((x) => [x.id, x.label, x.kind]), [['ov-node-1', 'A', 'poi:bakery'], ['ov-way-2', '', 'poi:bakery']]);
  });

  it('Ziele und Kartenbewegung', () => {
    assert.deepEqual(searchTargetForResult({ lat: 1, lng: 2 }), { type: 'point', lat: 1, lng: 2 });
    assert.deepEqual(searchTargetForResult({ lat: 1, lng: 2, bbox: [0, 0, 3, 3] }), { type: 'bounds', west: 0, south: 0, east: 3, north: 3 });
    assert.deepEqual(searchTargetForCoordinates([{ lat: 1, lng: 2 }]), { type: 'point', lat: 1, lng: 2 });
    const calls: string[] = [];
    const map = { flyTo: () => calls.push('fly'), fitBounds: () => calls.push('fit') };
    navigateMapToSearchTarget(map, { type: 'point', lat: 1, lng: 2 });
    navigateMapToSearchTarget(map, searchTargetForCoordinates([[0, 0], [1, 1]])!);
    assert.deepEqual(calls, ['fly', 'fit']);
  });

  it('scoreTextMatch (aus Plenivo mapSearchSuggestions.test)', () => {
    assert.ok(scoreTextMatch('Bauhof', null, 'bau') > scoreTextMatch('Neuer Bauhof', null, 'bau'));
    assert.equal(scoreTextMatch('X', 'am Bauhof', 'bau'), 20);
    assert.equal(scoreTextMatch('X', null, ''), 0);
  });
});
