import { lngLatToWebMercator } from '../geo/tiles.js';
import type { VeitMapLngLat, VeitMapView } from '../view.js';

/** Lage einer Stelle auf der Seite, für `marks`; außerhalb des Ausschnitts `null`. */
export function printMarkPosition([west, south, east, north]: VeitMapView['bounds'], lngLat: VeitMapLngLat): { x: number; y: number } | null {
  const [x0, y0] = lngLatToWebMercator([west, south]);
  const [x1, y1] = lngLatToWebMercator([east, north]);
  const [px, py] = lngLatToWebMercator(lngLat);
  const [x, y] = [(px - x0) / (x1 - x0), (y1 - py) / (y1 - y0)];
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}
