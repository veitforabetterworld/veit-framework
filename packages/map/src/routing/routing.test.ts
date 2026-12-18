import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createOsrmClient,
  ensureConnectedNeighbors,
  getKNearestNeighbors,
  orderByIndices,
  orderByNearestNeighbor,
  planRoundTrip,
  solveTsp,
  solveTspOnSparseGraph,
  type OsrmClient,
} from './index.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('Reihenfolge', () => {
  it('solveTsp findet die kürzeste Rundreise (exakt und 2-Opt)', () => {
    // Punkte auf einer Linie 0..n-1, Abstand = |i-j|: optimale Tour hat Länge 2·(n-1)
    for (const n of [5, 12]) {
      const m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => Math.abs(i - j)));
      const order = solveTsp(m);
      assert.equal(order[0], 0);
      assert.equal(new Set(order).size, n);
      let len = 0;
      for (let k = 0; k < n; k++) len += m[order[k]!]![order[(k + 1) % n]!]!;
      assert.equal(len, 2 * (n - 1));
    }
    assert.deepEqual(solveTsp([[0, 1], [1, 0]]), [0, 1]);
  });

  it('Nachbargraph hängt zusammen, dünnes TSP besucht alle', () => {
    const pts = [...Array.from({ length: 4 }, (_, i) => [10 + i * 0.01, 49] as [number, number]), ...Array.from({ length: 4 }, (_, i) => [12 + i * 0.01, 49] as [number, number])];
    const nb = getKNearestNeighbors(pts, 2);
    const connected = ensureConnectedNeighbors(pts, nb);
    assert.ok(connected.some((row, i) => (i < 4 ? row.some((j) => j >= 4) : row.some((j) => j < 4))));
    const order = solveTspOnSparseGraph(pts, connected, () => null);
    assert.equal(new Set(order).size, 8);
  });

  it('Nearest Neighbor behält Objekte', () => {
    const pts = [{ lat: 0, lng: 0, id: 'a' }, { lat: 0, lng: 2, id: 'c' }, { lat: 0, lng: 1, id: 'b' }];
    assert.deepEqual(orderByNearestNeighbor(pts).map((p) => p.id), ['a', 'b', 'c']);
    assert.deepEqual(orderByIndices(pts, [2, 9, 0]).map((p) => p.id), ['b', 'a']);
  });
});

describe('OSRM', () => {
  it('Route als [lng, lat], Fehler → null', async () => {
    const urls: string[] = [];
    const client = createOsrmClient({
      baseUrl: 'https://osrm.example/',
      fetch: async (url) => {
        urls.push(url);
        if (url.includes('/table/')) return json({ code: 'Ok', distances: [[0, 5], [5, 0]] });
        return json({ code: 'Ok', routes: [{ geometry: { coordinates: [[11, 49], [11.1, 49.1]] }, distance: 1234, duration: 99 }] });
      },
    });
    const r = await client.route([{ lat: 49, lng: 11 }, [11.1, 49.1]]);
    assert.deepEqual(r, { coordinates: [[11, 49], [11.1, 49.1]], distanceMeters: 1234, durationSeconds: 99 });
    assert.equal(urls[0], 'https://osrm.example/route/v1/driving/11,49;11.1,49.1?overview=full&geometries=geojson');
    assert.deepEqual(await client.table([[0, 0], [1, 1]]), [[0, 5], [5, 0]]);
    assert.deepEqual(await client.tableRow([[0, 0], [1, 1]], 0, [1]), [0, 5]);
    const broken = createOsrmClient({ fetch: async () => json({ code: 'NoRoute' }) });
    assert.equal(await broken.route([[0, 0], [1, 1]]), null);
    const offline = createOsrmClient({ fetch: async () => Promise.reject(new TypeError('offline')) });
    assert.equal(await offline.table([[0, 0], [1, 1]]), null);
  });

  it('planRoundTrip: Luftlinie, wenn der Router nichts liefert', async () => {
    const router: Pick<OsrmClient, 'route'> = { route: async () => null };
    const pts = [{ lat: 49, lng: 11 }, { lat: 49, lng: 11.2 }, { lat: 49, lng: 11.1 }];
    const trip = (await planRoundTrip(pts, { router }))!;
    assert.equal(trip.order.length, 3);
    assert.equal(trip.segments.length, 3);
    assert.deepEqual(trip.segments[0], [[11, 49], [trip.orderedPoints[1]!.lng, 49]]);
    assert.equal(await planRoundTrip([pts[0]!], { router }), null);
    const many = Array.from({ length: 7 }, (_, i) => ({ lat: 49, lng: 11 + i * 0.01 }));
    const big = (await planRoundTrip(many, { router }))!;
    assert.equal(new Set(big.order).size, 7);
  });
});
