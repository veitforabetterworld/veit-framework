import type { VeitMapView } from '../view.js';
import { haversineDistance } from '../geo/distance.js';
import { lngLatToWebMercator, webMercatorToLngLat } from '../geo/tiles.js';

export type VeitPrintPaper = 'a4' | 'a3' | 'view';
export type VeitPrintOrientation = 'landscape' | 'portrait';
export type VeitPrintPage = { widthMm: number; heightMm: number };
type Bounds = VeitMapView['bounds'];

const SIZES_MM = { a4: [297, 210], a3: [420, 297] } as const;

const corners = ([west, south, east, north]: Bounds) => [lngLatToWebMercator([west, south]), lngLatToWebMercator([east, north])] as const;

/** Breite durch Höhe eines Ausschnitts, so wie er auf dem Bildschirm liegt. */
export function mapAspect(bounds: Bounds): number {
  const [[x0, y0], [x1, y1]] = corners(bounds);
  return y1 > y0 && x1 > x0 ? (x1 - x0) / (y1 - y0) : 1;
}

/** Seitenmaß; `view` hat die Form des Ausschnitts, die lange Seite wie A4. */
export function printPage(paper: VeitPrintPaper, orientation: VeitPrintOrientation, bounds: Bounds): VeitPrintPage {
  if (paper === 'view') {
    const aspect = mapAspect(bounds);
    const [long] = SIZES_MM.a4;
    return aspect >= 1 ? { widthMm: long, heightMm: long / aspect } : { widthMm: long * aspect, heightMm: long };
  }
  const [long, short] = SIZES_MM[paper];
  return orientation === 'landscape' ? { widthMm: long, heightMm: short } : { widthMm: short, heightMm: long };
}

/** Bringt einen Ausschnitt mittig in Form: `crop` schneidet ab, `extend` nimmt Umgebung dazu. */
export function fitMapAspect(bounds: Bounds, aspect: number, how: 'crop' | 'extend'): Bounds {
  const [[x0, y0], [x1, y1]] = corners(bounds);
  let [width, height] = [x1 - x0, y1 - y0];
  if (!(width > 0 && height > 0 && aspect > 0)) return bounds;
  if (width / height > aspect === (how === 'crop')) width = height * aspect;
  else height = width / aspect;
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const [west, south] = webMercatorToLngLat([x - width / 2, y - height / 2]);
  const [east, north] = webMercatorToLngLat([x + width / 2, y + height / 2]);
  return [west, south, east, north];
}

const MM_PER_PIXEL = 0.21;
const MAX_EDGE = 1600;

/** Größe des Kartenbilds in Pixeln; gezeichnet wird es mit doppelter Dichte, das sind auf A4 rund 240 dpi. */
export function printImageSize({ widthMm, heightMm }: VeitPrintPage): { width: number; height: number } {
  const scale = Math.min(1 / MM_PER_PIXEL, MAX_EDGE / Math.max(widthMm, heightMm));
  return { width: Math.round(widthMm * scale), height: Math.round(heightMm * scale) };
}

export type VeitPrintScale = { label: string; widthMm: number; parts: number };

/** Maßstab über eine runde Strecke, höchstens 45 mm lang und in glatte Abschnitte geteilt. */
export function printScale([west, south, east, north]: Bounds, pageWidthMm: number): VeitPrintScale {
  const lat = (south + north) / 2;
  const meters = haversineDistance([west, lat], [east, lat]);
  const most = (Math.min(45, pageWidthMm * 0.18) / pageWidthMm) * meters;
  const power = 10 ** Math.floor(Math.log10(Math.max(most, 1)));
  const length = [5, 2, 1].map((step) => step * power).find((value) => value <= most) ?? 1;
  return { label: length >= 1000 ? `${length / 1000} km` : `${length} m`, widthMm: (length / meters) * pageWidthMm, parts: length === 1 ? 2 : length === 2 * power ? 4 : 5 };
}

/** Dateiname ohne verbotene Zeichen. */
export const printFileName = (title: string): string => `${title.replace(/[<>:"/\\|?*\s]+/g, ' ').trim().slice(0, 120) || 'map'}.pdf`;
