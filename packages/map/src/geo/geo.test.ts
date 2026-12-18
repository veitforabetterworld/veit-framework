import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bearing,
  boundsFromCoordinates,
  circleToPolygon,
  densifyLineGeodesic,
  densifyRingGeodesic,
  geodesicCircleToRing,
  geodesicDestination,
  geodesicDiskAreaM2,
  geodesicRectangleToRing,
  haversineDistance,
  lngLatToWebMercator,
  pointInRing,
  polygonAreaPlanarM2,
  polygonAreaSphericalM2,
  polylineLengthMeters,
  snapToNearestPoint,
  swapLngLat,
  tileBoundsLngLat,
  unwrapLongitudes,
  webMercatorTileBounds,
  webMercatorToLngLat,
  type LngLat,
} from './index.js';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`);

describe('distance', () => {
  it('haversine nimmt Tupel und Objekte gleich', () => {
    const a = haversineDistance([11, 49], [11, 50]);
    near(a, 111_195, 5);
    assert.equal(haversineDistance({ lat: 49, lng: 11 }, { lat: 50, lon: 11 }), a);
  });

  it('bearing: Nord 0°, Ost 90°', () => {
    near(bearing([11, 49], [11, 50]), 0, 1e-9);
    near(bearing([11, 0], [12, 0]), 90, 1e-9);
  });

  it('geodesicDestination geht nach Norden um die verlangte Strecke', () => {
    const p = geodesicDestination([11, 49], 0, 1000);
    assert.ok(p[1] > 49);
    near(p[0], 11, 1e-9);
  });

  it('boundsFromCoordinates mit Rand', () => {
    const b = boundsFromCoordinates([[10, 49], { lat: 50, lng: 11 }], 1000)!;
    assert.ok(b.south < 49 && b.north > 50 && b.west < 10 && b.east > 11);
    assert.equal(boundsFromCoordinates([]), null);
  });

  it('snapToNearestPoint fängt innerhalb von 20 m', () => {
    const pts = [{ id: 7, position: [11, 49] as LngLat }];
    assert.equal(snapToNearestPoint([11.0001, 49.0001], pts).id, 7);
    assert.deepEqual(snapToNearestPoint([11.01, 49], pts), { position: [11.01, 49], id: null });
  });
});

describe('geodesic (aus Plenivo mapGeodesic.test)', () => {
  it('Rechteck ist ein geschlossener Ring mit mindestens 4 Ecken', () => {
    const ring = geodesicRectangleToRing([11, 49], 100, 50, 0, { maxSegmentMeters: 200_000 });
    assert.ok(ring.length >= 5);
    near(ring[0]![0], ring[ring.length - 1]![0], 1e-6);
    near(ring[0]![1], ring[ring.length - 1]![1], 1e-6);
  });

  it('Drehung 0°: Breitenachse Nord-Süd; 90°: Ost-West', () => {
    const span = (r: LngLat[], i: 0 | 1) => Math.max(...r.map((p) => p[i])) - Math.min(...r.map((p) => p[i]));
    const r0 = geodesicRectangleToRing([11, 49], 200, 100, 0, { maxSegmentMeters: 200_000 });
    const r90 = geodesicRectangleToRing([11, 49], 200, 100, 90, { maxSegmentMeters: 200_000 });
    assert.ok(span(r0, 1) > span(r0, 0) * 0.5);
    assert.ok(span(r90, 0) > span(r90, 1));
  });

  it('Kreis: alle Ecken im Radius, geschlossen', () => {
    const ring = geodesicCircleToRing([11, 49], 5000);
    assert.ok(ring.length >= 49);
    assert.deepEqual(ring[0], ring[ring.length - 1]);
    for (const p of ring) near(haversineDistance([11, 49], p), 5000, 15);
    assert.equal(circleToPolygon([11, 49], 100).length, 33);
  });

  it('Großkreis über die Datumsgrenze bleibt zusammenhängend', () => {
    const line = densifyLineGeodesic([[179, 10], [-179, 10]], 10_000);
    for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i]![0] - line[i - 1]![0]) < 180);
    assert.deepEqual(unwrapLongitudes([[179, 0], [-179, 0]]), [[179, 0], [181, 0]]);
    const ring = densifyRingGeodesic([[0, 0], [10, 0], [10, 10]], 100_000);
    assert.deepEqual(ring[0], ring[ring.length - 1]);
    assert.ok(ring.length > 4);
  });

  it('swapLngLat wandelt Plenivo-[lat, lng]', () => {
    assert.deepEqual(swapLngLat([[49, 11]]), [[11, 49]]);
  });
});

describe('measures', () => {
  const square: LngLat[] = [[11, 49], [11.01, 49], [11.01, 49.01], [11, 49.01]];

  it('sphärische und ebene Fläche stimmen im Kleinen überein', () => {
    const s = polygonAreaSphericalM2(square);
    const p = polygonAreaPlanarM2(square);
    near(s, p, p * 0.005);
    near(s, 0.813e6, 0.01e6);
    assert.equal(polygonAreaSphericalM2([...square, square[0]!]), s);
    assert.equal(polygonAreaSphericalM2(square.map(([lng, lat]) => ({ lat, lng }))), s);
  });

  it('Länge und Kugelkappe', () => {
    near(polylineLengthMeters([[11, 49], [11, 50]]), 111_195, 5);
    near(geodesicDiskAreaM2(1000), Math.PI * 1e6, 1e3);
  });
});

describe('Ringe und Kacheln', () => {
  it('pointInRing aus world3d', () => {
    assert.equal(pointInRing(11.005, 49.005, [[11, 49], [11.01, 49], [11.01, 49.01], [11, 49.01]]), true);
  });

  it('Kachelrahmen in Grad und Metern passen zusammen', () => {
    const deg = tileBoundsLngLat(1, 1, 0);
    near(deg.west, 0, 1e-9);
    near(deg.east, 180, 1e-9);
    near(deg.north, 85.0511, 1e-3);
    const m = webMercatorTileBounds(1, 1, 0);
    near(m.west, 0, 1e-6);
    near(m.north, 20037508.342789244, 1e-6);
    const [x, y] = lngLatToWebMercator([deg.east, deg.north]);
    near(x, m.east, 1e-3);
    near(y, m.north, 50);
    const back = webMercatorToLngLat([x, y]);
    near(back[0], 180, 1e-9);
  });
});
