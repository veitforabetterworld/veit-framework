/**
 * Reihenfolge von Wegpunkten: Nachbargraph, TSP (exakt bis 9 Punkte, sonst Nearest Neighbor + 2-Opt) und
 * Luftlinien-Rückfall. Quelle: Plenivo `components/map/routeOrder.ts`.
 */
import { haversineDistance } from '../geo/distance.js';
import type { LngLatInput } from '../geo/coords.js';

const K_NEIGHBORS = 4;
const MAX_EXACT_TSP = 9;

/** Für jeden Punkt die Indizes der k nächsten Nachbarn (Luftlinie), aufsteigend, ohne sich selbst. */
export function getKNearestNeighbors(points: readonly LngLatInput[], k = K_NEIGHBORS): number[][] {
  return points.map((p, i) =>
    points
      .map((q, j) => ({ j, d: j === i ? Infinity : haversineDistance(p, q) }))
      .filter((x) => x.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, k)
      .map((x) => x.j),
  );
}

function isConnected(neighbors: number[][]): boolean {
  const n = neighbors.length;
  if (n <= 1) return true;
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    for (const j of neighbors[stack.pop()!] ?? []) {
      if (!seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === n;
}

/** Ergänzt Nachbarn, bis der (gerichtete, als ungerichtet betrachtete) Graph zusammenhängt; höchstens n Runden. */
export function ensureConnectedNeighbors(points: readonly LngLatInput[], neighbors: number[][]): number[][] {
  const n = points.length;
  const current = neighbors.map((row) => [...row]);
  for (let round = 0; round < n && !isConnected(current); round++) {
    for (let i = 0; i < n; i++) {
      const used = new Set(current[i]);
      const next = points
        .map((q, j) => ({ j, d: haversineDistance(points[i]!, q) }))
        .filter((x) => x.j !== i && !used.has(x.j))
        .sort((a, b) => a.d - b.d)[0];
      if (next) {
        current[i] = [...current[i]!, next.j];
        break;
      }
    }
  }
  return current;
}

/**
 * Tour auf dünnem Graphen: von 0 aus immer zur günstigsten erlaubten Kante (`getWeight` → Meter oder `null`); gibt es
 * keine, zum nächsten unbesuchten Punkt nach Luftlinie.
 */
export function solveTspOnSparseGraph(
  points: readonly LngLatInput[],
  neighbors: number[][],
  getWeight: (i: number, j: number) => number | null,
): number[] {
  const n = points.length;
  if (n <= 2) return [...Array(n).keys()];
  const order = [0];
  const used = new Set([0]);
  while (used.size < n) {
    const from = order[order.length - 1]!;
    let best = -1;
    let bestDist = Infinity;
    for (const j of neighbors[from] ?? []) {
      if (used.has(j)) continue;
      const w = getWeight(from, j);
      if (w != null && w < bestDist) {
        bestDist = w;
        best = j;
      }
    }
    if (best < 0) {
      for (let j = 0; j < n; j++) {
        if (used.has(j)) continue;
        const d = haversineDistance(points[from]!, points[j]!);
        if (d < bestDist) {
          bestDist = d;
          best = j;
        }
      }
    }
    if (best < 0) break;
    order.push(best);
    used.add(best);
  }
  return order;
}

function closedLength(m: number[][], order: number[]): number {
  let s = 0;
  for (let i = 0; i < order.length; i++) s += m[order[i]!]?.[order[(i + 1) % order.length]!] ?? Infinity;
  return s;
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p]));
}

/**
 * Geschlossene Rundreise auf voller Matrix (`matrix[i][j]` Meter), Start 0 fest. Bis 9 Punkte exakt, sonst
 * Nearest Neighbor + 2-Opt.
 */
export function solveTsp(matrix: number[][]): number[] {
  const n = matrix.length;
  if (n <= 2) return [...Array(n).keys()];
  if (n <= MAX_EXACT_TSP) {
    let best = [...Array(n).keys()];
    let bestLen = closedLength(matrix, best);
    for (const p of permutations(best.slice(1))) {
      const order = [0, ...p];
      const len = closedLength(matrix, order);
      if (len < bestLen) {
        bestLen = len;
        best = order;
      }
    }
    return best;
  }
  const order = [0];
  const used = new Set([0]);
  while (used.size < n) {
    const from = order[order.length - 1]!;
    let best = -1;
    let bestDist = Infinity;
    for (let j = 0; j < n; j++) {
      const d = matrix[from]?.[j] ?? Infinity;
      if (!used.has(j) && d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    if (best < 0) break;
    order.push(best);
    used.add(best);
  }
  const w = (a: number, b: number) => matrix[a]?.[b] ?? Infinity;
  for (let improved = true; improved; ) {
    improved = false;
    const len = order.length;
    outer: for (let i = 0; i < len; i++) {
      for (let j = i + 2; j < len; j++) {
        if (i === 0 && j === len - 1) continue;
        const [a, b, c, d] = [order[i]!, order[(i + 1) % len]!, order[j]!, order[(j + 1) % len]!];
        if (w(a, c) + w(b, d) < w(a, b) + w(c, d)) {
          order.splice(i + 1, j - i, ...order.slice(i + 1, j + 1).reverse());
          improved = true;
          break outer;
        }
      }
    }
  }
  return order;
}

/** Nearest Neighbor nach Luftlinie ab dem ersten Punkt (Rückfall ohne Matrix); Objekte bleiben erhalten. */
export function orderByNearestNeighbor<T extends LngLatInput>(points: readonly T[]): T[] {
  if (points.length <= 1) return [...points];
  const remaining = [...points];
  const result = [remaining.shift()!];
  while (remaining.length) {
    const cur = result[result.length - 1]!;
    let idx = 0;
    let dist = Infinity;
    remaining.forEach((p, i) => {
      const d = haversineDistance(cur, p);
      if (d < dist) {
        dist = d;
        idx = i;
      }
    });
    result.push(remaining.splice(idx, 1)[0]!);
  }
  return result;
}

/** Punkte in der Reihenfolge der Indizes (z. B. TSP-Ergebnis); ungültige Indizes fallen weg. */
export function orderByIndices<T>(points: readonly T[], indices: readonly number[]): T[] {
  return indices.map((i) => points[i]).filter((p): p is T => p != null);
}
