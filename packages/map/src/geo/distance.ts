import { EARTH_MEAN_RADIUS_M, WGS84_RADIUS_M, toLngLat, type GeoBounds, type LngLat, type LngLatInput } from './coords.js';

const RAD = Math.PI / 180;

/** Großkreisdistanz in Metern (Haversine, mittlerer Erdradius 6371 km). */
export function haversineDistance(a: LngLatInput, b: LngLatInput): number {
  const [lngA, latA] = toLngLat(a);
  const [lngB, latB] = toLngLat(b);
  const dLat = (latB - latA) * RAD;
  const dLng = (lngB - lngA) * RAD;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(latA * RAD) * Math.cos(latB * RAD) * Math.sin(dLng / 2) ** 2;
  return EARTH_MEAN_RADIUS_M * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Peilung von `from` nach `to` in Grad (0 = Nord, 90 = Ost, im Uhrzeigersinn). */
export function bearing(from: LngLatInput, to: LngLatInput): number {
  const [lngA, latA] = toLngLat(from);
  const [lngB, latB] = toLngLat(to);
  const lat1 = latA * RAD;
  const lat2 = latB * RAD;
  const dLng = (lngB - lngA) * RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) / RAD) + 360) % 360;
}

/** Längengrad nach [-180, 180). */
export function normalizeLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Geodätischer Zielpunkt (Kugel WGS84-Halbachse): Peilung in Grad (0 = Nord, 90 = Ost), Distanz in Metern.
 */
export function geodesicDestination(origin: LngLatInput, bearingDeg: number, distanceM: number): LngLat {
  const [lngDeg, latDeg] = toLngLat(origin);
  const latRad = latDeg * RAD;
  const brngRad = bearingDeg * RAD;
  const angDist = Math.max(0, distanceM) / WGS84_RADIUS_M;
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const sinAng = Math.sin(angDist);
  const cosAng = Math.cos(angDist);
  const lat2 = Math.asin(sinLat * cosAng + cosLat * sinAng * Math.cos(brngRad));
  const lng2 = lngDeg * RAD + Math.atan2(Math.sin(brngRad) * sinAng * cosLat, cosAng - sinLat * Math.sin(lat2));
  return [normalizeLng(lng2 / RAD), lat2 / RAD];
}

/** Begrenzungsrahmen der Punkte, optional um `paddingMeters` erweitert; `null` ohne gültigen Punkt. */
export function boundsFromCoordinates(coords: readonly LngLatInput[], paddingMeters = 0): GeoBounds | null {
  let south = Infinity;
  let north = -Infinity;
  let west = Infinity;
  let east = -Infinity;
  for (const c of coords) {
    const [lng, lat] = toLngLat(c);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lng);
    east = Math.max(east, lng);
  }
  if (!Number.isFinite(south)) return null;
  if (paddingMeters > 0) {
    const latPad = paddingMeters / 111_320;
    const cos = Math.cos((((south + north) / 2) * Math.PI) / 180);
    const lngPad = cos > 1e-6 ? paddingMeters / (111_320 * cos) : 0;
    south -= latPad;
    north += latPad;
    west -= lngPad;
    east += lngPad;
  }
  return { south, west, north, east };
}

/** Rahmen als `[west, south, east, north]` (MapLibre `fitBounds`, GeoJSON bbox). */
export function boundsToBbox(b: GeoBounds): [number, number, number, number] {
  return [b.west, b.south, b.east, b.north];
}

/** Nächster Kandidat innerhalb von `radiusM` Metern (Haversine) oder `null`. */
export function nearestWithin<T extends LngLatInput>(
  cursor: LngLatInput,
  candidates: readonly T[],
  radiusM: number,
): { item: T; index: number; distance: number } | null {
  let best: { item: T; index: number; distance: number } | null = null;
  candidates.forEach((item, index) => {
    const distance = haversineDistance(cursor, item);
    if (distance <= radiusM && (!best || distance < best.distance)) best = { item, index, distance };
  });
  return best;
}

/** Fangradius für Stützpunkte an Punktobjekten (m), wie in Plenivo. */
export const VERTEX_SNAP_RADIUS_M = 20;

/**
 * Stützpunkt beim Ziehen an das nächste Punktobjekt fangen: liefert die Position des Treffers und seine `id`,
 * sonst die Cursorposition ohne `id`.
 */
export function snapToNearestPoint<Id>(
  cursor: LngLatInput,
  points: readonly { id: Id; position: LngLatInput }[],
  radiusM = VERTEX_SNAP_RADIUS_M,
): { position: LngLat; id: Id | null } {
  const hit = nearestWithin(
    cursor,
    points.map((p) => p.position),
    radiusM,
  );
  if (hit) return { position: toLngLat(hit.item), id: points[hit.index]!.id };
  return { position: toLngLat(cursor), id: null };
}
