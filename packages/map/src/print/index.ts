/**
 * `@veit/map/print`: Kartendruck als PDF ohne Fachlogik. Seitenformate, Aufnahme und Zuschnitt, Maßstab, Nordpfeil,
 * Titel- und Legendenkasten, Fußzeilen; Anhänge des Hosts über `extraPages`. `jspdf` und `html2canvas` sind
 * optionale Peer-Abhängigkeiten (nur für `buildMapPdf`/`captureMapCanvas`).
 */
export { captureMapCanvas, cropCanvasToPageAspect, printRegionBounds, waitForMapIdle, type CaptureMapOptions } from './capture.js';
export {
  drawFooters,
  drawInfoBox,
  drawLegendBox,
  drawNorthAndScale,
  drawNorthArrow,
  drawScaleBar,
  PRINT_COLORS,
  PRINT_MARGIN_MM,
  type VeitPrintInfo,
  type VeitPrintLegendRow,
} from './draw.js';
export {
  captureScaleForPage,
  cropRectForPageAspect,
  cssPxToMm,
  hexToRgb,
  PAGE_SIZES_MM,
  pageDimensionsMm,
  pdfLeadMm,
  pickScaleBar,
  PRINT_MAX_CANVAS_EDGE_PX,
  PRINT_PPI,
  printPixelsForMm,
  printRegionFractions,
  sanitizePdfFileName,
  scaleBarForPage,
  scaleBarSegmentCount,
  scaleBarWidthMm,
  type VeitPrintFormat,
  type VeitPrintOrientation,
  type VeitScaleBar,
} from './layout.js';
export { hasModernColor, inlineLegacyColors, makeCanvasColorConverter, replaceModernColors } from './legacyColors.js';
export { buildMapPdf, savePdf, type VeitMapPdfContext, type VeitMapPdfOptions } from './pdf.js';
export { veitMapPrintTexts, veitMapPrintTextsFor, type VeitMapPrintLocale, type VeitMapPrintTexts } from './texts.js';
