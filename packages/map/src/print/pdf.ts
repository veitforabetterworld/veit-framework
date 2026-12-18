/**
 * Kartendruck als PDF: Seite mit Kartenbild, Titelkasten, Legende, Nordpfeil, Maßstab und Fußzeilen. Fachliche
 * Anhänge (z. B. Plenivo-Verkehrszeichen) hängt der Host über `extraPages` an. jsPDF ist optionale
 * Peer-Abhängigkeit und wird erst hier geladen.
 */
import type { jsPDF } from 'jspdf';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { captureMapCanvas, cropCanvasToPageAspect, printRegionBounds } from './capture.js';
import { drawFooters, drawInfoBox, drawLegendBox, drawNorthAndScale, PRINT_MARGIN_MM, type VeitPrintInfo, type VeitPrintLegendRow } from './draw.js';
import { pageDimensionsMm, sanitizePdfFileName, scaleBarForPage, type VeitPrintFormat, type VeitPrintOrientation } from './layout.js';
import type { VeitMapPrintTexts } from './texts.js';
import { veitMapPrintTexts } from './texts.js';

export type VeitMapPdfContext = {
  doc: jsPDF;
  /** Rahmen `[west, south, east, north]` des gedruckten Kartenausschnitts. */
  bounds: [number, number, number, number];
  pageWidthMm: number;
  pageHeightMm: number;
  texts: VeitMapPrintTexts;
};

export type VeitMapPdfOptions = {
  map: MapLibreMap;
  format: VeitPrintFormat;
  orientation: VeitPrintOrientation;
  info: VeitPrintInfo;
  /** Legendenzeilen, auch abhängig vom gedruckten Ausschnitt (nur sichtbare Einträge). */
  legend?: readonly VeitPrintLegendRow[] | ((bounds: [number, number, number, number]) => readonly VeitPrintLegendRow[]);
  /** Quellenangabe der Karte (Text der Attribution). */
  attribution?: string;
  texts?: VeitMapPrintTexts;
  /** PDF-Metadatum `creator`, wenn kein Urheber gesetzt ist (z. B. App-Name). */
  creator?: string;
  /** Weitere Seiten anhängen (`doc.addPage`) oder auf Seite 1 zeichnen; Fußzeilen kommen danach auf alle Seiten. */
  extraPages?: (ctx: VeitMapPdfContext) => void | Promise<void>;
};

/** Baut das PDF und gibt das jsPDF-Dokument zurück (`savePdf` lädt es herunter). */
export async function buildMapPdf(opts: VeitMapPdfOptions): Promise<jsPDF> {
  const { map } = opts;
  const texts = opts.texts ?? veitMapPrintTexts.de;
  const viewport = map.getContainer().parentElement?.getBoundingClientRect() ?? null;
  const { widthMm: pageW, heightMm: pageH } = pageDimensionsMm(opts.format, opts.orientation, viewport);
  const pageAspect = pageW / pageH;

  const canvas = await captureMapCanvas(map, { pageWidthMm: pageW, pageHeightMm: pageH });
  const bounds = printRegionBounds(map, pageAspect, { width: canvas.width, height: canvas.height });
  const image = cropCanvasToPageAspect(canvas, pageAspect).toDataURL('image/jpeg', 0.92);
  const center = map.getCenter();
  const bar = scaleBarForPage({ west: bounds[0], east: bounds[2], centerLat: center.lat }, pageW, texts);

  const { jsPDF: JsPdf } = await import('jspdf');
  const doc =
    opts.format === 'current_view'
      ? new JsPdf({ unit: 'mm', format: [pageW, pageH], orientation: pageW > pageH ? 'landscape' : 'portrait' })
      : new JsPdf({ unit: 'mm', format: opts.format, orientation: opts.orientation });
  const author = (opts.info.author ?? '').trim();
  doc.setProperties({ title: opts.info.title, subject: opts.info.title, creator: author || opts.creator || '' });

  doc.addImage(image, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
  const rows = typeof opts.legend === 'function' ? opts.legend(bounds) : (opts.legend ?? []);
  drawLegendBox(doc, PRINT_MARGIN_MM, PRINT_MARGIN_MM, Math.min(58, pageW * 0.34), rows, texts.legendTitle);
  drawInfoBox(doc, pageW, opts.info);
  drawNorthAndScale(doc, 8, pageH - 8, bar, texts.north);

  await opts.extraPages?.({ doc, bounds, pageWidthMm: pageW, pageHeightMm: pageH, texts });
  drawFooters(doc, texts, opts.attribution ?? '');
  return doc;
}

/** Lädt das PDF herunter; Dateiname bereinigt, Endung `.pdf`. */
export function savePdf(doc: jsPDF, baseName: string): void {
  doc.save(`${sanitizePdfFileName(baseName)}.pdf`);
}
