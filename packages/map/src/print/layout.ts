/**
 * Reine Rechnungen für den Kartendruck (ohne DOM und jsPDF): Seitenmaße, Auflösung, Zuschnitt, Maßstab.
 * Quelle: Plenivo `lib/mapPdfExport.ts`.
 */
import { haversineDistance } from '../geo/distance.js';
import type { VeitMapPrintTexts } from './texts.js';

export type VeitPrintFormat = 'a4' | 'a3' | 'current_view';
export type VeitPrintOrientation = 'portrait' | 'landscape';

/** DIN-Maße in mm (kurze, lange Seite). */
export const PAGE_SIZES_MM = { a4: { short: 210, long: 297 }, a3: { short: 297, long: 420 } } as const;
/** Ziel-Auflösung des Kartenbilds im PDF. */
export const PRINT_PPI = 300;
/** Obergrenze einer Canvas-Kante (Speicher). */
export const PRINT_MAX_CANVAS_EDGE_PX = 8192;
const MM_PER_INCH = 25.4;

/** CSS-Pixel → mm (96 dpi). */
export function cssPxToMm(px: number): number {
  return (px * MM_PER_INCH) / 96;
}

/** Pixel für eine Kantenlänge in mm bei `ppi`. */
export function printPixelsForMm(mm: number, ppi = PRINT_PPI): number {
  return Math.max(1, Math.round((mm / MM_PER_INCH) * ppi));
}

/** Zeilenabstand in mm für eine Schriftgröße in pt. */
export function pdfLeadMm(fontSizePt: number, factor = 1.2): number {
  return ((fontSizePt * MM_PER_INCH) / 72) * factor;
}

/** Seitenmaß in mm; `current_view` nimmt die Größe des Kartenelements (CSS-Pixel), ohne Element A4 hoch. */
export function pageDimensionsMm(
  format: VeitPrintFormat,
  orientation: VeitPrintOrientation,
  viewportPx?: { width: number; height: number } | null,
): { widthMm: number; heightMm: number } {
  if (format === 'current_view') {
    if (!viewportPx) return { widthMm: PAGE_SIZES_MM.a4.short, heightMm: PAGE_SIZES_MM.a4.long };
    return { widthMm: cssPxToMm(viewportPx.width), heightMm: cssPxToMm(viewportPx.height) };
  }
  const s = PAGE_SIZES_MM[format];
  return orientation === 'landscape' ? { widthMm: s.long, heightMm: s.short } : { widthMm: s.short, heightMm: s.long };
}

/**
 * Skalierung für die Aufnahme, damit der seitengleiche Ausschnitt etwa `ppi` erreicht (mindestens Gerätepixel),
 * begrenzt durch `maxEdgePx`.
 */
export function captureScaleForPage(
  elementPx: { width: number; height: number },
  page: { widthMm: number; heightMm: number },
  opts: { ppi?: number; maxEdgePx?: number; devicePixelRatio?: number } = {},
): number {
  const W = Math.max(1, Math.floor(elementPx.width));
  const H = Math.max(1, Math.floor(elementPx.height));
  const ppi = opts.ppi ?? PRINT_PPI;
  const maxEdge = opts.maxEdgePx ?? PRINT_MAX_CANVAS_EDGE_PX;
  const pageAspect = page.widthMm / page.heightMm;
  const minScale = W / H > pageAspect ? printPixelsForMm(page.heightMm, ppi) / H : printPixelsForMm(page.widthMm, ppi) / W;
  const dpr = Number.isFinite(opts.devicePixelRatio) ? Math.max(1, opts.devicePixelRatio!) : 1;
  return Math.min(Math.max(1, minScale, dpr), Math.max(1, Math.min(maxEdge / W, maxEdge / H)));
}

/** Zentrierter Ausschnitt mit dem Seitenverhältnis der Seite – kein Stauchen. */
export function cropRectForPageAspect(cw: number, ch: number, pageAspect: number): { sx: number; sy: number; sw: number; sh: number } {
  if (cw <= 0 || ch <= 0) return { sx: 0, sy: 0, sw: Math.max(1, cw), sh: Math.max(1, ch) };
  if (cw / ch > pageAspect) {
    const sw = Math.round(ch * pageAspect);
    return { sx: (cw - sw) / 2, sy: 0, sw, sh: ch };
  }
  const sh = Math.round(cw / pageAspect);
  return { sx: 0, sy: (ch - sh) / 2, sw: cw, sh };
}

/** Bruchteile `[x0, y0, x1, y1]` (0..1) des Kartenelements, die auf die Seite kommen. */
export function printRegionFractions(cw: number, ch: number, pageAspect: number): [number, number, number, number] {
  const { sx, sy, sw, sh } = cropRectForPageAspect(cw, ch, pageAspect);
  return [sx / cw, sy / ch, (sx + sw) / cw, (sy + sh) / ch];
}

/**
 * Teilstriche des Maßstabs: ganze Meter, möglichst „ruhige“ Zahlen (50 m → 5×10 m, nicht 4×12,5 m).
 * Reihenfolge 5 → 4 → 10 → 2.
 */
export function scaleBarSegmentCount(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 4;
  const ok = (n: number) => {
    const sub = meters / n;
    return sub >= 0.12 && Math.abs(sub - Math.round(sub)) < 1e-7;
  };
  return [5, 4, 10, 2].find(ok) ?? 4;
}

const SCALE_STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000];

export type VeitScaleBar = { meters: number; label: string; segmentCount: number };

/** Größte runde Strecke bis 92 % von `metersAvailable`, mit Beschriftung in m oder km. */
export function pickScaleBar(metersAvailable: number, texts: Pick<VeitMapPrintTexts, 'meters' | 'kilometers'> = { meters: 'm', kilometers: 'km' }): VeitScaleBar {
  let best = SCALE_STEPS[0]!;
  for (const t of SCALE_STEPS) {
    if (t <= metersAvailable * 0.92) best = t;
    else break;
  }
  const segmentCount = scaleBarSegmentCount(best);
  if (best >= 1000 && best % 1000 === 0) return { meters: best, label: `${best / 1000} ${texts.kilometers}`, segmentCount };
  return { meters: best, label: `${best} ${texts.meters}`, segmentCount };
}

/** Breite des Maßstabsbalkens in mm für eine Seitenbreite. */
export function scaleBarWidthMm(pageWidthMm: number): number {
  return Math.min(45, pageWidthMm * 0.18);
}

/**
 * Maßstab für die Seite: Breite der Karte in Metern (auf Höhe der Kartenmitte) wird auf die Seitenbreite abgebildet.
 * Der Balken bekommt die Breite einer runden Strecke.
 */
export function scaleBarForPage(
  view: { west: number; east: number; centerLat: number },
  pageWidthMm: number,
  texts?: Pick<VeitMapPrintTexts, 'meters' | 'kilometers'>,
): VeitScaleBar & { widthMm: number } {
  const mapWidthM = haversineDistance([view.west, view.centerLat], [view.east, view.centerLat]);
  const maxBarMm = scaleBarWidthMm(pageWidthMm);
  const bar = pickScaleBar((maxBarMm / pageWidthMm) * mapWidthM, texts);
  const widthMm = mapWidthM > 0 ? Math.min(maxBarMm, (bar.meters / mapWidthM) * pageWidthMm) : maxBarMm;
  return { ...bar, widthMm };
}

/** Dateiname ohne verbotene Zeichen, höchstens 120 Zeichen. */
export function sanitizePdfFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'map';
}

/** `#rgb`/`#rrggbb` → RGB, sonst Schiefergrau. */
export function hexToRgb(hex: string | null | undefined): [number, number, number] {
  let raw = String(hex ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) raw = raw.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return [100, 116, 139];
  return [Number.parseInt(raw.slice(0, 2), 16), Number.parseInt(raw.slice(2, 4), 16), Number.parseInt(raw.slice(4, 6), 16)];
}
