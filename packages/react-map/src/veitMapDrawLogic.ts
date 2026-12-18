/**
 * Reine Logik des Zeichnens auf der Karte (`useVeitMapDraw`): Punkt, Linie, Polygon, Kreis und Rechteck in Metern
 * (geodätisch), Fangen an Punkten, Live-Vorschau und Stützpunkte verschieben. Koordinaten `[lng, lat]`.
 * Quelle: die generischen Teile von Plenivo `pages/map/useMapDrawAndIO.ts`, `MapGeodesicPreviews.tsx`,
 * `utils/mapVertexSnap.ts` und `mapView.helpers.applyVertexToCoordinates`. Das Elementmodell bleibt im Host.
 */
import {
  VERTEX_SNAP_RADIUS_M,
  densifyRingGeodesic,
  geodesicCircleToRing,
  geodesicRectangleToRing,
  haversineDistance,
  snapToNearestPoint,
  type LngLat,
  type LngLatInput,
} from '@veit/map/geo';

export type VeitDrawMode = 'point' | 'line' | 'polygon' | 'circle' | 'rectangle';

/** ID eines Punktobjekts des Hosts, an dem ein Stützpunkt gefangen wurde (Plenivo `point_element_id`). */
export type VeitSnapId = string | number;

export type VeitSnapPoint = { id: VeitSnapId; position: LngLatInput };

export type VeitDrawVertex = { position: LngLat; snapId: VeitSnapId | null };

/** Ergebnis einer Zeichnung. Polygone sind offen (ohne wiederholten ersten Punkt), wie im Plenivo-Modell. */
export type VeitDrawGeometry =
  | { type: 'point'; position: LngLat; snapId: VeitSnapId | null }
  | { type: 'line'; coordinates: LngLat[]; snapIds: (VeitSnapId | null)[] }
  | { type: 'polygon'; coordinates: LngLat[]; snapIds: (VeitSnapId | null)[] }
  | { type: 'circle'; center: LngLat; radiusM: number }
  | { type: 'rectangle'; center: LngLat; widthM: number; heightM: number; rotationDeg: number };

/** Kreis aus einem einzelnen Klick plus Enter (wie Plenivo beim Anlegen). */
export const VEIT_DRAW_DEFAULT_CIRCLE_RADIUS_M = 100;
/** Rechteck aus einem einzelnen Klick plus Enter (wie Plenivo beim Anlegen). */
export const VEIT_DRAW_DEFAULT_RECTANGLE_M = { width: 100, height: 50 } as const;
/** Kleinste Ausdehnung eines gezogenen Kreises/Rechtecks in Metern. */
export const VEIT_DRAW_MIN_SIZE_M = 1;
/** Mindestzahl Stützpunkte zum Abschließen. */
export const VEIT_DRAW_MIN_VERTICES: Record<VeitDrawMode, number> = { point: 1, line: 2, polygon: 3, circle: 1, rectangle: 1 };

/** Farben der Zeichenvorschau (MapLibre braucht feste Werte, keine CSS-Variablen). */
export const VEIT_DRAW_COLOR = '#2563eb';
export const VEIT_DRAW_FILL = '#ffffff';

/** Ganze Welt als äußerer Ring für Masken (`VeitMaskPolygon`). */
export const VEIT_WORLD_RING: readonly LngLat[] = [
  [-180, -90],
  [180, -90],
  [180, 90],
  [-180, 90],
];

/** Cursor an das nächste Punktobjekt innerhalb von `radiusM` fangen (Standard 20 m). */
export function veitDrawSnap(
  cursor: LngLatInput,
  snapPoints: readonly VeitSnapPoint[] | undefined,
  radiusM: number = VERTEX_SNAP_RADIUS_M,
): VeitDrawVertex {
  const { position, id } = snapToNearestPoint<VeitSnapId>(cursor, snapPoints ?? [], radiusM);
  return { position, snapId: id };
}

function samePosition(a: LngLat, b: LngLat): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Kreis aus Mittelpunkt und einem Punkt auf dem Rand. */
export function veitCircleFromPoints(center: LngLat, edge: LngLat): Extract<VeitDrawGeometry, { type: 'circle' }> {
  return { type: 'circle', center, radiusM: Math.max(VEIT_DRAW_MIN_SIZE_M, haversineDistance(center, edge)) };
}

/** Achsparalleles Rechteck aus zwei gegenüberliegenden Ecken: Mitte, Breite (Ost–West) und Höhe (Nord–Süd) in m. */
export function veitRectangleFromCorners(a: LngLat, b: LngLat): Extract<VeitDrawGeometry, { type: 'rectangle' }> {
  const midLng = (a[0] + b[0]) / 2;
  const midLat = (a[1] + b[1]) / 2;
  return {
    type: 'rectangle',
    center: [midLng, midLat],
    widthM: Math.max(VEIT_DRAW_MIN_SIZE_M, haversineDistance([a[0], midLat], [b[0], midLat])),
    heightM: Math.max(VEIT_DRAW_MIN_SIZE_M, haversineDistance([midLng, a[1]], [midLng, b[1]])),
    rotationDeg: 0,
  };
}

export type VeitDrawStep = { vertices: VeitDrawVertex[]; complete: VeitDrawGeometry | null };

/**
 * Ein Klick. Punkt: sofort fertig (Modus bleibt, weitere Punkte möglich). Linie/Polygon: Stützpunkt anhängen
 * (doppelter Klick auf dieselbe Stelle zählt einmal). Kreis/Rechteck: erster Klick Mitte bzw. Ecke, zweiter fertig.
 */
export function veitDrawAddVertex(mode: VeitDrawMode, vertices: readonly VeitDrawVertex[], vertex: VeitDrawVertex): VeitDrawStep {
  switch (mode) {
    case 'point':
      return { vertices: [], complete: { type: 'point', position: vertex.position, snapId: vertex.snapId } };
    case 'circle':
    case 'rectangle': {
      const anchor = vertices[0];
      if (!anchor) return { vertices: [vertex], complete: null };
      if (samePosition(anchor.position, vertex.position)) return { vertices: [...vertices], complete: null };
      const complete =
        mode === 'circle'
          ? veitCircleFromPoints(anchor.position, vertex.position)
          : veitRectangleFromCorners(anchor.position, vertex.position);
      return { vertices: [], complete };
    }
    default: {
      const last = vertices[vertices.length - 1];
      if (last && samePosition(last.position, vertex.position)) return { vertices: [...vertices], complete: null };
      return { vertices: [...vertices, vertex], complete: null };
    }
  }
}

/** Abschließen (Enter, Knopf). Kreis/Rechteck nach nur einem Klick mit Standardgröße. `null`: noch nicht möglich. */
export function veitDrawFinish(mode: VeitDrawMode, vertices: readonly VeitDrawVertex[]): VeitDrawGeometry | null {
  if (vertices.length < VEIT_DRAW_MIN_VERTICES[mode] || mode === 'point') return null;
  const coordinates = vertices.map((v) => v.position);
  const snapIds = vertices.map((v) => v.snapId);
  if (mode === 'line' || mode === 'polygon') return { type: mode, coordinates, snapIds };
  const center = coordinates[0]!;
  if (mode === 'circle') return { type: 'circle', center, radiusM: VEIT_DRAW_DEFAULT_CIRCLE_RADIUS_M };
  return {
    type: 'rectangle',
    center,
    widthM: VEIT_DRAW_DEFAULT_RECTANGLE_M.width,
    heightM: VEIT_DRAW_DEFAULT_RECTANGLE_M.height,
    rotationDeg: 0,
  };
}

export function veitDrawCanFinish(mode: VeitDrawMode, vertices: readonly VeitDrawVertex[]): boolean {
  return veitDrawFinish(mode, vertices) != null;
}

/** Tastatur beim Zeichnen: Escape bricht ab, Enter schließt ab, Rücktaste nimmt den letzten Stützpunkt zurück. */
export function veitDrawKeyAction(key: string): 'cancel' | 'finish' | 'undo' | null {
  if (key === 'Escape') return 'cancel';
  if (key === 'Enter') return 'finish';
  if (key === 'Backspace') return 'undo';
  return null;
}

export type VeitDrawPreviewShapes = {
  /** Gesetzte Stützpunkte. */
  vertices: LngLat[];
  /** Bisheriger Linienzug (ab zwei Stützpunkten). */
  path: LngLat[] | null;
  /** Gummiband vom letzten Stützpunkt zum Cursor. */
  rubber: [LngLat, LngLat] | null;
  /** Polygon: Schluss vom Cursor zum ersten Stützpunkt. */
  closing: [LngLat, LngLat] | null;
  /** Polygon: Fläche inklusive Cursor (ab drei Ecken). */
  area: LngLat[] | null;
  /** Kreis/Rechteck mit der aktuellen Cursorposition als Rand bzw. Ecke. */
  shape: Extract<VeitDrawGeometry, { type: 'circle' | 'rectangle' }> | null;
};

/** Was die Vorschau zeigt, aus Modus, Stützpunkten und Cursor. */
export function veitDrawPreview(mode: VeitDrawMode | null, vertices: readonly VeitDrawVertex[], cursor: LngLat | null): VeitDrawPreviewShapes {
  const pts = vertices.map((v) => v.position);
  const last = pts[pts.length - 1] ?? null;
  const empty: VeitDrawPreviewShapes = { vertices: pts, path: null, rubber: null, closing: null, area: null, shape: null };
  if (mode == null || mode === 'point') return { ...empty, vertices: [] };
  if (mode === 'circle' || mode === 'rectangle') {
    const anchor = pts[0];
    if (!anchor || !cursor || samePosition(anchor, cursor)) return empty;
    return { ...empty, shape: mode === 'circle' ? veitCircleFromPoints(anchor, cursor) : veitRectangleFromCorners(anchor, cursor) };
  }
  const path = pts.length >= 2 ? pts : null;
  const rubber: [LngLat, LngLat] | null = last && cursor && !samePosition(last, cursor) ? [last, cursor] : null;
  if (mode === 'line') return { ...empty, path, rubber };
  const ring = cursor && rubber ? [...pts, cursor] : pts;
  return {
    ...empty,
    path,
    rubber,
    closing: rubber && pts.length >= 2 ? [cursor!, pts[0]!] : null,
    area: ring.length >= 3 ? ring : null,
  };
}

/**
 * Geschlossener, geodätisch verdichteter Ring einer Fläche (Polygon, Kreis, Rechteck) oder `null` (Punkt, Linie).
 * `maxSegmentMeters` z. B. `maxEdgeMetersForMapZoom(map.getZoom())`.
 */
export function veitDrawGeometryRing(geometry: VeitDrawGeometry, maxSegmentMeters: number): LngLat[] | null {
  switch (geometry.type) {
    case 'polygon':
      return geometry.coordinates.length >= 3 ? densifyRingGeodesic(geometry.coordinates, maxSegmentMeters) : null;
    case 'circle':
      return geodesicCircleToRing(geometry.center, geometry.radiusM, { maxSegmentMeters });
    case 'rectangle':
      return geodesicRectangleToRing(geometry.center, geometry.widthM, geometry.heightM, geometry.rotationDeg, { maxSegmentMeters });
    default:
      return null;
  }
}

/** Alle Stützpunkte einer Geometrie (z. B. für `frame`). Kreis/Rechteck: Mitte. */
export function veitDrawGeometryPoints(geometry: VeitDrawGeometry): LngLat[] {
  switch (geometry.type) {
    case 'point':
      return [geometry.position];
    case 'line':
    case 'polygon':
      return geometry.coordinates;
    default:
      return [geometry.center];
  }
}

/**
 * Einen Stützpunkt ersetzen (Ziehen beim Bearbeiten). `null`, wenn `index` nicht passt. `snapIds` laufen mit:
 * fängt der Stützpunkt an einem Punkt, steht dessen ID dort, sonst `null`.
 */
export function veitMoveVertex(
  coordinates: readonly LngLat[],
  index: number,
  vertex: VeitDrawVertex,
  snapIds?: readonly (VeitSnapId | null)[],
): { coordinates: LngLat[]; snapIds: (VeitSnapId | null)[] } | null {
  if (!Number.isInteger(index) || index < 0 || index >= coordinates.length) return null;
  const next = coordinates.map((c, i) => (i === index ? vertex.position : c));
  const ids = coordinates.map((_, i) => (i === index ? vertex.snapId : (snapIds?.[i] ?? null)));
  return { coordinates: next, snapIds: ids };
}
