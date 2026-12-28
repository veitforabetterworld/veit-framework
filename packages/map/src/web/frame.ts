/**
 * Reine Logik von `VeitMapHandle.frame` (ohne DOM und ohne MapLibre testbar): Rahmen aus Punkten, fester Randabstand
 * zum freien Teil der Karte und die Prüfung, ob projizierte Punkte darin liegen. Maße fest (Grundregel 6).
 */

export type VeitMapPadding = { top: number; right: number; bottom: number; left: number };

/** `[[west, south], [east, north]]`. */
export type VeitMapBounds = [[number, number], [number, number]];

/** Fester Abstand (px) zwischen gerahmtem Inhalt und dem freien Rand der Karte, damit Marker nicht am Rand kleben. */
export const VEIT_MAP_FRAME_MARGIN_PX = 48;

/** Schritt (Zoomstufen), um den bei Neigung herausgezoomt wird, bis alles im freien Teil liegt. */
export const VEIT_MAP_FRAME_ZOOM_STEP = 0.1;

/** Höchstens so viele Schritte (= 4 Zoomstufen), dann gilt das Ergebnis, wie es ist. */
export const VEIT_MAP_FRAME_MAX_STEPS = 40;

/**
 * Höchster Zoom, wenn der Rahmen sehr klein ist (z. B. ein einzelner Punkt), damit die Karte nicht ins Leere zoomt.
 * Ein `maxZoom` des Aufrufers darf ihn senken, nicht heben.
 */
export const VEIT_MAP_FRAME_MAX_ZOOM = 17;

/** Kamera-`padding` zum Rahmen: verdeckter Rand (Dock) plus fester Randabstand ringsum. */
export function veitMapFramePadding(dock: VeitMapPadding): VeitMapPadding {
  const m = VEIT_MAP_FRAME_MARGIN_PX;
  return { top: dock.top + m, right: dock.right + m, bottom: dock.bottom + m, left: dock.left + m };
}

/** Rahmen um Punkte `[lng, lat]`; `null` ohne (gültige) Punkte. */
export function veitMapFrameBounds(points: readonly (readonly [number, number])[]): VeitMapBounds | null {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lng, lat] of points) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  if (!Number.isFinite(west)) return null;
  return [
    [west, south],
    [east, north],
  ];
}

/** Prüfpunkte eines Rahmens: Ecken und Kantenmitten (bei Neigung liegt der weiteste Punkt nicht immer an einer Ecke). */
export function veitMapFrameSamples([[west, south], [east, north]]: VeitMapBounds): [number, number][] {
  const midLng = (west + east) / 2;
  const midLat = (south + north) / 2;
  return [
    [west, south],
    [west, north],
    [east, south],
    [east, north],
    [midLng, south],
    [midLng, north],
    [west, midLat],
    [east, midLat],
  ];
}

/**
 * Liegen alle projizierten Punkte (Bildschirm-px) im freien Teil der Karte (`width`×`height` abzüglich `padding`)?
 * Mit 0,5 px Rundungsreserve.
 */
export function veitMapFrameFits(
  points: readonly { x: number; y: number }[],
  size: { width: number; height: number },
  padding: VeitMapPadding,
): boolean {
  const slack = 0.5;
  return points.every(
    ({ x, y }) =>
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= padding.left - slack &&
      x <= size.width - padding.right + slack &&
      y >= padding.top - slack &&
      y <= size.height - padding.bottom + slack,
  );
}

/**
 * Zoom, bei dem der Rahmen auch mit Neigung im freien Teil liegt: ab `zoom` (Ergebnis der flachen Rechnung) in
 * festen Schritten heraus, bis `fits(zoom)` stimmt (höchstens `VEIT_MAP_FRAME_MAX_STEPS` Schritte).
 */
export function veitMapFrameZoom(zoom: number, fits: (zoom: number) => boolean): number {
  let z = zoom;
  for (let step = 0; step < VEIT_MAP_FRAME_MAX_STEPS && !fits(z); step += 1) z -= VEIT_MAP_FRAME_ZOOM_STEP;
  return z;
}
