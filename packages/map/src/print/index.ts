/** `@veit/map/print`: gedruckte Karte als HTML-Seite, im Browser und in der App dieselbe. Drucken übernimmt `@veit/react-map`. */
export { fitMapAspect, mapAspect, printFileName, printImageSize, printPage, printScale, type VeitPrintOrientation, type VeitPrintPage, type VeitPrintPaper, type VeitPrintScale } from './layout.js';
export { printMarkPosition } from './mark.js';
export { escapeHtml, printHtml, type VeitPrintDocument, type VeitPrintInfo, type VeitPrintLegendRow, type VeitPrintMark } from './page.js';
