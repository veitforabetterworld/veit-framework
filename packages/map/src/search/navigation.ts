/** Karte auf einen Treffer bewegen. Quelle: Plenivo `utils/mapSearchNavigation.ts`. */
import { boundsFromCoordinates } from '../geo/distance.js';
import type { LngLatInput } from '../geo/coords.js';
import type { VeitPlaceResult } from './types.js';

export type VeitSearchTarget =
  | { type: 'point'; lat: number; lng: number }
  | { type: 'bounds'; south: number; west: number; north: number; east: number };

/** Zoom für Punkttreffer. */
export const SEARCH_POINT_ZOOM = 18;
/** Rand in Pixeln beim Einpassen einer Fläche. */
export const SEARCH_FIT_PADDING_PX = 52;
const DURATION_MS = 350;

/** Ziel eines Treffers: Fläche, wenn der Dienst eine Ausdehnung liefert, sonst Punkt. */
export function searchTargetForResult(r: Pick<VeitPlaceResult, 'lat' | 'lng' | 'bbox'>): VeitSearchTarget {
  const b = r.bbox;
  if (b && (b[0] !== b[2] || b[1] !== b[3])) return { type: 'bounds', west: b[0], south: b[1], east: b[2], north: b[3] };
  return { type: 'point', lat: r.lat, lng: r.lng };
}

/** Ziel für eine Geometrie: ein Punkt bleibt Punkt, sonst Rahmen mit `paddingMeters`. */
export function searchTargetForCoordinates(coords: readonly LngLatInput[], paddingMeters = 0): VeitSearchTarget | null {
  const b = boundsFromCoordinates(coords, paddingMeters);
  if (!b) return null;
  if (b.south === b.north && b.west === b.east) return { type: 'point', lat: b.south, lng: b.west };
  return { type: 'bounds', ...b };
}

/** Das Nötigste einer MapLibre-Karte (ohne Import von maplibre-gl). */
export type SearchNavigableMap = {
  flyTo(o: { center: [number, number]; zoom: number; duration: number; essential: boolean }): unknown;
  fitBounds(
    b: [[number, number], [number, number]],
    o: { duration: number; maxZoom: number; padding: { top: number; bottom: number; left: number; right: number } },
  ): unknown;
};

/** Punkte mit festem Zoom anfliegen, Flächen einpassen. */
export function navigateMapToSearchTarget(map: SearchNavigableMap, nav: VeitSearchTarget): void {
  if (nav.type === 'point') {
    map.flyTo({ center: [nav.lng, nav.lat], zoom: SEARCH_POINT_ZOOM, duration: DURATION_MS, essential: true });
    return;
  }
  const p = SEARCH_FIT_PADDING_PX;
  map.fitBounds(
    [
      [nav.west, nav.south],
      [nav.east, nav.north],
    ],
    { duration: DURATION_MS, maxZoom: 20, padding: { top: p, bottom: p, left: p, right: p } },
  );
}
