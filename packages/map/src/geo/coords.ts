/**
 * Koordinaten in `@veit/map/geo`: Tupel immer `[lng, lat]` wie GeoJSON und MapLibre. Messfunktionen nehmen zusätzlich
 * Objekte `{ lat, lng }` oder `{ lat, lon }` an (Plenivo-Koordinaten, Exportmodell), damit Hosts nicht umbauen müssen.
 */

/** `[Längengrad, Breitengrad]` in Grad (WGS84). */
export type LngLat = [number, number];

export type LatLngObject = { lat: number; lng: number };

/** Alles, was eine Position beschreibt: `[lng, lat]`, `{ lat, lng }` oder `{ lat, lon }`. */
export type LngLatInput = LngLat | readonly [number, number] | LatLngObject | { lat: number; lon: number };

/** Begrenzungsrahmen in Grad. */
export type GeoBounds = { south: number; west: number; north: number; east: number };

/** Mittlerer Erdradius für Haversine (m), wie bisher in Plenivo-Routen und -Längen. */
export const EARTH_MEAN_RADIUS_M = 6371000;
/** Große Halbachse WGS84 (m); Kugelmodell für geodätische Kreise, Rechtecke und Flächen. */
export const WGS84_RADIUS_M = 6378137;

export function toLngLat(p: LngLatInput): LngLat {
  if (Array.isArray(p)) return [p[0]!, p[1]!];
  const o = p as { lat: number; lng?: number; lon?: number };
  return [o.lng ?? o.lon ?? Number.NaN, o.lat];
}

export function toLatLngObject(p: LngLatInput): LatLngObject {
  const [lng, lat] = toLngLat(p);
  return { lat, lng };
}

/** Tauscht die Reihenfolge der Tupel: `[lat, lng]` ⇄ `[lng, lat]` (für Code, der noch Leaflet-Reihenfolge nutzt). */
export function swapLngLat(points: readonly (readonly [number, number])[]): [number, number][] {
  return points.map((p) => [p[1], p[0]]);
}

export function isFiniteLngLat(p: LngLatInput): boolean {
  const [lng, lat] = toLngLat(p);
  return Number.isFinite(lng) && Number.isFinite(lat);
}
