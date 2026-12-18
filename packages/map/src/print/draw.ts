/**
 * Zeichenhelfer für jsPDF (Einheit mm): Maßstab, Nordpfeil, Titelkasten, Legende, Fußzeile.
 * Farben und Maße legt das Framework fest. Quelle: Plenivo `lib/mapPdfExport.ts`.
 */
import type { jsPDF } from 'jspdf';
import { hexToRgb, pdfLeadMm } from './layout.js';
import type { VeitMapPrintTexts } from './texts.js';

type Rgb = [number, number, number];

/** Feste Druckfarben (wie Plenivo-Design-Tokens `pdf*`). */
export const PRINT_COLORS = {
  ink: [15, 23, 42] as Rgb,
  body: [51, 65, 85] as Rgb,
  muted: [148, 163, 184] as Rgb,
  cardFill: [255, 255, 255] as Rgb,
  cardStroke: [210, 218, 230] as Rgb,
  paper: [248, 250, 252] as Rgb,
  compassCenter: [244, 247, 255] as Rgb,
  compassOutline: [2, 6, 23] as Rgb,
  /** Hintergrund der Kartenaufnahme (Wasser), falls Kacheln fehlen. */
  mapWater: '#aad3df',
} as const;

/** Rand der Kästen zur Seitenkante in mm. */
export const PRINT_MARGIN_MM = 6;

/** Maßstabsbalken mit abwechselnden Feldern; `yBottom` ist die Unterkante des Balkens, Beschriftung darunter. */
export function drawScaleBar(
  doc: jsPDF,
  xLeft: number,
  yBottom: number,
  widthMm: number,
  label: string,
  segmentCount: number,
  barHeightMm = 2.4,
): void {
  const barY = yBottom - barHeightMm;
  const n = Math.max(2, Math.min(20, Math.round(segmentCount) || 4));
  const segW = widthMm / n;
  for (let i = 0; i < n; i++) {
    doc.setFillColor(...(i % 2 === 0 ? PRINT_COLORS.ink : PRINT_COLORS.paper));
    doc.rect(xLeft + i * segW, barY, segW, barHeightMm, 'F');
  }
  doc.setDrawColor(...PRINT_COLORS.ink);
  doc.setLineWidth(0.3);
  doc.rect(xLeft, barY, widthMm, barHeightMm, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(label, xLeft + widthMm / 2, yBottom + 4.5, { align: 'center' });
}

/** Nordrose: Ring, Himmelsrichtungsstriche, gefüllter Nordpfeil, Buchstabe darüber (Mittelpunkt `cx`/`cy`, Radius `r`). */
export function drawNorthArrow(doc: jsPDF, cx: number, cy: number, r = 4.15, label = 'N'): void {
  doc.setDrawColor(...PRINT_COLORS.body);
  doc.setLineWidth(0.4);
  doc.circle(cx, cy, r, 'S');
  doc.setDrawColor(...PRINT_COLORS.ink);
  doc.setLineWidth(0.95);
  doc.line(cx, cy - r, cx, cy - r + 2.2);
  doc.setLineWidth(0.35);
  doc.setDrawColor(...PRINT_COLORS.muted);
  doc.line(cx + r, cy, cx + r - 1.8, cy);
  doc.line(cx - r, cy, cx - r + 1.8, cy);
  doc.line(cx, cy + r, cx, cy + r - 1.8);
  const hw = r * 0.48;
  doc.setFillColor(...PRINT_COLORS.ink);
  doc.setDrawColor(...PRINT_COLORS.compassOutline);
  doc.setLineWidth(0.18);
  doc.triangle(cx - hw, cy + 1.45, cx + hw, cy + 1.45, cx, cy - r + 2.9, 'FD');
  doc.setFillColor(...PRINT_COLORS.compassCenter);
  doc.setDrawColor(...PRINT_COLORS.body);
  doc.setLineWidth(0.22);
  doc.circle(cx, cy, 1.1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PRINT_COLORS.ink);
  doc.text(label, cx, cy - r - 1.8, { align: 'center' });
}

/** Nordpfeil über dem Maßstab unten links (wie Plenivo); `yBottom` = Unterkante des Balkens. */
export function drawNorthAndScale(
  doc: jsPDF,
  xLeft: number,
  yBottom: number,
  bar: { widthMm: number; label: string; segmentCount: number },
  northLabel = 'N',
): void {
  const barH = 2.4;
  const northH = 11;
  const yNorthTop = yBottom - barH - 4.5 - northH;
  drawNorthArrow(doc, xLeft + 8, yNorthTop + northH * 0.64, 4.15, northLabel);
  drawScaleBar(doc, xLeft, yBottom, bar.widthMm, bar.label, bar.segmentCount, barH);
}

function maxLineWidth(doc: jsPDF, lines: string[]): number {
  return lines.reduce((m, l) => Math.max(m, doc.getTextWidth(l)), 0);
}

export type VeitPrintInfo = {
  title: string;
  description?: string | null;
  /** Organisation unten links im Kasten. */
  organization?: string | null;
  /** Urheber unten rechts als „© …“. */
  author?: string | null;
};

/** Titelkasten oben rechts; Größe nach Inhalt. Gibt die Unterkante (mm) zurück. */
export function drawInfoBox(doc: jsPDF, pageWidthMm: number, info: VeitPrintInfo): number {
  const margin = PRINT_MARGIN_MM;
  const pad = 4;
  const gap = 2;
  const FS = { title: 11, desc: 8.5, org: 8, author: 7.5 };
  const LEAD = { title: pdfLeadMm(FS.title, 1.15), desc: pdfLeadMm(FS.desc, 1.15), org: pdfLeadMm(FS.org, 1.15), author: pdfLeadMm(FS.author, 1.15) };
  const title = info.title.trim();
  const desc = (info.description ?? '').trim();
  const org = (info.organization ?? '').trim();
  const author = (info.author ?? '').trim() ? `© ${(info.author ?? '').trim()}` : '';
  const descParts = desc.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(FS.title);
  const titleW = title ? doc.getTextWidth(title) : 0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FS.desc);
  const descW = maxLineWidth(doc, descParts);
  doc.setFontSize(FS.org);
  const orgW = org ? doc.getTextWidth(org) : 0;
  doc.setFontSize(FS.author);
  const authorW = author ? doc.getTextWidth(author) : 0;
  const footW = org && author ? orgW + 3 + authorW : Math.max(orgW, authorW);

  const boxW = Math.min(pageWidthMm - margin * 2, Math.max(48, Math.max(titleW, descW, footW, 24) + pad * 2));
  const innerW = boxW - pad * 2;
  const left = pageWidthMm - boxW - margin;
  const textLeft = left + pad;
  const textRight = left + boxW - pad;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(FS.title);
  const linesTitle: string[] = title ? doc.splitTextToSize(title, innerW) : [];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FS.desc);
  const linesDesc: string[] = descParts.flatMap((p) => doc.splitTextToSize(p, innerW) as string[]);
  doc.setFontSize(FS.org);
  const sideBySide = !!org && !!author && orgW + 3 + authorW <= innerW;
  const linesOrg: string[] = org ? (sideBySide ? [org] : doc.splitTextToSize(org, innerW)) : [];

  let footH = 0;
  if (sideBySide) footH = Math.max(LEAD.org, LEAD.author);
  else if (org && author) footH = linesOrg.length * LEAD.org + gap + LEAD.author;
  else if (org) footH = linesOrg.length * LEAD.org;
  else if (author) footH = LEAD.author;

  const boxH =
    pad * 2 + linesTitle.length * LEAD.title + (linesDesc.length ? gap + linesDesc.length * LEAD.desc : 0) + (footH ? gap + footH : 0) + 1;
  const top = margin;

  doc.setFillColor(...PRINT_COLORS.cardFill);
  doc.setDrawColor(...PRINT_COLORS.cardStroke);
  doc.setLineWidth(0.2);
  doc.roundedRect(left, top, boxW, boxH, 1.2, 1.2, 'FD');

  let y = top + pad + FS.title * 0.35;
  if (linesTitle.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FS.title);
    doc.setTextColor(...PRINT_COLORS.ink);
    doc.text(linesTitle, textLeft, y);
    y += linesTitle.length * LEAD.title;
  }
  if (linesDesc.length) {
    y += gap;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FS.desc);
    doc.setTextColor(...PRINT_COLORS.body);
    doc.text(linesDesc, textLeft, y);
    y += linesDesc.length * LEAD.desc;
  }
  if (footH) {
    y += gap;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PRINT_COLORS.body);
    if (linesOrg.length) {
      doc.setFontSize(FS.org);
      doc.text(linesOrg, textLeft, y);
      if (!sideBySide) y += linesOrg.length * LEAD.org + gap;
    }
    if (author) {
      doc.setFontSize(FS.author);
      doc.text(author, textRight, y, { align: 'right' });
    }
  }
  return top + boxH;
}

export type VeitPrintLegendRow = { label: string; color: string };

/** Legende mit Farbfeldern (oben links). Gibt die Unterkante (mm) zurück; ohne Zeilen nichts. */
export function drawLegendBox(doc: jsPDF, x: number, yTop: number, widthMm: number, rows: readonly VeitPrintLegendRow[], title: string): number {
  if (rows.length === 0) return yTop;
  const pad = 4;
  const swatch = 3.5;
  const swatchGap = 2.5;
  const titleFs = 8;
  const rowFs = 7.5;
  const titleLead = pdfLeadMm(titleFs, 1.2);
  const rowLead = pdfLeadMm(rowFs, 1.15);
  const descender = pdfLeadMm(rowFs, 0.28);
  const lineFactor = 1.12;
  const rowGap = 1.5;
  const innerW = widthMm - pad * 2;
  const textX = x + pad + swatch + swatchGap;
  const textW = innerW - swatch - swatchGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleFs);
  const titleLines: string[] = doc.splitTextToSize(title, innerW);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(rowFs);
  const layouts = rows.map((row) => {
    const lines: string[] = doc.splitTextToSize(row.label, textW);
    const textH = lines.length <= 1 ? rowLead + descender : (lines.length - 1) * rowLead * lineFactor + rowLead + descender;
    return { row, lines, rowH: Math.max(swatch, textH) };
  });
  const rowsH = layouts.reduce((s, r) => s + r.rowH, 0) + Math.max(0, layouts.length - 1) * rowGap;
  const titleH = titleFs * 0.35 + titleLines.length * titleLead;
  const boxH = pad + titleH + 2.5 + rowsH + pad;

  doc.setFillColor(...PRINT_COLORS.cardFill);
  doc.setDrawColor(...PRINT_COLORS.cardStroke);
  doc.setLineWidth(0.2);
  doc.roundedRect(x, yTop, widthMm, boxH, 1.2, 1.2, 'FD');

  let y = yTop + pad + titleFs * 0.35;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleFs);
  doc.setTextColor(...PRINT_COLORS.ink);
  doc.text(titleLines, x + pad, y);
  y += titleLines.length * titleLead + 2.5;

  layouts.forEach(({ row, lines, rowH }, i) => {
    const sy = y + (rowH - swatch) / 2;
    doc.setFillColor(...hexToRgb(row.color));
    doc.rect(x + pad, sy, swatch, swatch, 'F');
    doc.setDrawColor(...PRINT_COLORS.cardStroke);
    doc.setLineWidth(0.15);
    doc.rect(x + pad, sy, swatch, swatch, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(rowFs);
    doc.setTextColor(...PRINT_COLORS.body);
    doc.text(lines, textX, sy + swatch * 0.72, { lineHeightFactor: lineFactor, maxWidth: textW });
    y += rowH + (i < layouts.length - 1 ? rowGap : 0);
  });
  return yTop + boxH;
}

/** Fußzeile auf allen Seiten: „Seite n von m“ mittig (`{n}`/`{m}`, auch `{{n}}`/`{{m}}`), Quellenangabe und `footerGenerated` rechts. */
export function drawFooters(doc: jsPDF, texts: Pick<VeitMapPrintTexts, 'footerPage' | 'footerGenerated'>, attribution = ''): void {
  const fs = 7.5;
  const margin = PRINT_MARGIN_MM;
  const lead = pdfLeadMm(fs, 1.15);
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs);
    doc.setTextColor(...PRINT_COLORS.body);
    if (texts.footerPage) {
      doc.text(texts.footerPage.replace(/\{\{?n\}?\}/g, String(p)).replace(/\{\{?m\}?\}/g, String(total)), w / 2, h - margin, { align: 'center' });
    }
    const bottom = h - margin;
    const lines: string[] = attribution.trim() ? doc.splitTextToSize(attribution.trim(), w * 0.5) : [];
    let top = bottom;
    lines
      .slice()
      .reverse()
      .forEach((line, i) => {
        top = bottom - i * lead;
        doc.text(line, w - margin, top, { align: 'right' });
      });
    if (texts.footerGenerated) doc.text(texts.footerGenerated, w - margin, top - lead, { align: 'right' });
  }
}
