/**
 * Rundtour aus kurzen OSRM-Teilstrecken (parallel). Bis 5 Punkte alle gerichteten Kanten und exaktes TSP, darüber
 * je Punkt die 4 nächsten Nachbarn und TSP auf dem dünnen Graphen. Quelle: Plenivo `components/map/routeGraph.ts`.
 */
import { toLngLat, type LngLat, type LngLatInput } from '../geo/coords.js';
import { haversineDistance } from '../geo/distance.js';
import { createOsrmClient, type OsrmClient } from './osrm.js';
import { ensureConnectedNeighbors, getKNearestNeighbors, orderByIndices, solveTsp, solveTspOnSparseGraph } from './order.js';

const NEIGHBORS_K = 4;
const FULL_GRAPH_MAX_N = 5;

export type VeitRoundTrip<T> = {
  /** Reihenfolge der Eingabeindizes. */
  order: number[];
  orderedPoints: T[];
  /** Teilstrecke je Kante der Tour inkl. letzter → erster, `[lng, lat]`; ohne Route die Luftlinie. */
  segments: LngLat[][];
};

type Edge = { distance: number; coordinates: LngLat[] | null };

export async function planRoundTrip<T extends LngLatInput>(
  points: readonly T[],
  options: { router?: Pick<OsrmClient, 'route'>; signal?: AbortSignal } = {},
): Promise<VeitRoundTrip<T> | null> {
  const n = points.length;
  if (n < 2) return null;
  const router = options.router ?? createOsrmClient();
  const key = (i: number, j: number) => `${i},${j}`;
  const edges = new Map<string, Edge>();

  const fetchEdges = async (pairs: [number, number][]) => {
    const results = await Promise.all(pairs.map(([i, j]) => router.route([points[i]!, points[j]!], options.signal)));
    pairs.forEach(([i, j], idx) => {
      const r = results[idx];
      edges.set(
        key(i, j),
        r && r.coordinates.length >= 2
          ? { distance: r.distanceMeters, coordinates: r.coordinates }
          : { distance: haversineDistance(points[i]!, points[j]!), coordinates: null },
      );
    });
  };

  let order: number[];
  if (n <= FULL_GRAPH_MAX_N) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) pairs.push([i, j]);
    await fetchEdges(pairs);
    const matrix = points.map((_, i) => points.map((__, j) => (i === j ? 0 : edges.get(key(i, j))!.distance)));
    order = solveTsp(matrix);
  } else {
    const neighbors = ensureConnectedNeighbors(points, getKNearestNeighbors(points, NEIGHBORS_K));
    const seen = new Set<string>();
    const pairs: [number, number][] = [];
    neighbors.forEach((row, i) =>
      row.forEach((j) => {
        if (i !== j && !seen.has(key(i, j))) {
          seen.add(key(i, j));
          pairs.push([i, j]);
        }
      }),
    );
    await fetchEdges(pairs);
    order = solveTspOnSparseGraph(points, neighbors, (i, j) => edges.get(key(i, j))?.distance ?? null);
  }

  const segments = await Promise.all(
    order.map(async (a, k) => {
      const b = order[(k + 1) % order.length]!;
      const cached = edges.get(key(a, b))?.coordinates;
      if (cached && cached.length >= 2) return cached;
      const r = await router.route([points[a]!, points[b]!], options.signal);
      return r && r.coordinates.length >= 2 ? r.coordinates : [toLngLat(points[a]!), toLngLat(points[b]!)];
    }),
  );
  return { order, orderedPoints: orderByIndices(points, order), segments };
}
