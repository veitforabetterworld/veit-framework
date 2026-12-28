import { haversineDistance } from './geo/index.js';

/** Eine getippte Form: `id` des Inhalts und die Eigenschaften aus dem GeoJSON (verschachtelte Werte als Text). */
export type VeitMapHit = { id: string; properties: Record<string, unknown>; geometry: GeoJSON.Geometry };

const rank = (geometry: GeoJSON.Geometry) => (geometry.type.endsWith('Point') ? 0 : geometry.type.endsWith('LineString') ? 1 : 2);

/**
 * Reihenfolge der Treffer: Punkte vor Linien vor Flächen, der nächste Punkt zuerst, sonst das Oberste. `near` sind die
 * Treffer rund um den Finger, `exact` die genau darunter; Flächen zählen nur genau getroffen.
 */
export function rankMapHits(near: readonly VeitMapHit[], exact: readonly VeitMapHit[], at: readonly [number, number]): VeitMapHit[] {
  const seen = new Set<string>();
  const hits = [...near.filter((hit) => rank(hit.geometry) < 2), ...exact].filter((hit) => {
    const key = `${hit.id} ${JSON.stringify(hit.properties)}`;
    return !seen.has(key) && seen.add(key);
  });
  const distance = ({ geometry }: VeitMapHit) => (geometry.type === 'Point' ? haversineDistance([at[0], at[1]], [geometry.coordinates[0]!, geometry.coordinates[1]!]) : 0);
  return hits.sort((a, b) => rank(a.geometry) - rank(b.geometry) || distance(a) - distance(b));
}
