import type { VeitPrintPage, VeitPrintScale } from './layout.js';
import { printTexts } from './texts.js';

export type VeitPrintLegendRow = { label: string; color: string };
export type VeitPrintInfo = { title: string; description?: string; organization?: string; author?: string };
/** HTML an einer Stelle der Karte, z. B. ein Verkehrszeichen; `x` und `y` als Anteil der Seite von links oben. */
export type VeitPrintMark = { x: number; y: number; html: string };

export type VeitPrintDocument = {
  locale: string;
  page: VeitPrintPage;
  /** Kartenbild als Data-URI. */
  image: string;
  marks?: readonly VeitPrintMark[];
  info: VeitPrintInfo;
  legend?: readonly VeitPrintLegendRow[];
  scale: VeitPrintScale;
  credits: readonly string[];
  /** Weitere Seiten der App, fertiges HTML aus `<section class="sheet">` (A4 hoch). Fremde Texte mit `escapeHtml`. */
  sheets?: string;
};

const INK = '#0f172a';
const BODY = '#334155';
const LINE = '#d2dae6';
const MARGIN = 6;

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const mm = (value: number) => `${Math.round(value * 100) / 100}mm`;

const northArrow = (label: string) => `<svg width="10mm" height="13mm" viewBox="-6 -9 12 15">
<text y="-6.2" font-size="2.6" font-weight="700" text-anchor="middle" fill="${INK}">${label}</text>
<circle r="4.15" fill="#fff" stroke="${BODY}" stroke-width=".4"/>
<path d="M4.15 0h-1.8M-4.15 0h1.8M0 4.15v-1.8" stroke="#94a3b8" stroke-width=".35"/>
<path d="M-2 1.45 0-3.4 2 1.45 0 .5z" fill="${INK}"/></svg>`;

/** Die Druckseite: Kartenbild, Titel, Legende, Nordpfeil, Maßstab und Quellen, dazu die Seiten der App. */
export function printHtml({ locale, page, image, marks = [], info, legend = [], scale, credits, sheets = '' }: VeitPrintDocument): string {
  const texts = printTexts(locale);
  const [width, height] = [mm(page.widthMm), mm(page.heightMm)];
  const paragraphs = (info.description ?? '').split(/\r?\n/).filter((line) => line.trim());
  const foot = [info.organization?.trim(), info.author?.trim() && `© ${info.author.trim()}`].filter((text): text is string => !!text);
  return `<!doctype html><html lang="${escapeHtml(locale)}"><head><meta charset="utf-8"><title>${escapeHtml(info.title)}</title><style>
@page{size:${width} ${height};margin:0}
@page sheet{size:210mm 297mm;margin:15mm 0}
html,body{margin:0;font:8.5pt/1.25 Helvetica,Arial,sans-serif;color:${BODY};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.map{position:relative;width:${width};height:${height};overflow:hidden;background:#aad3df}
.map>img{position:absolute;inset:0;width:100%;height:100%}
.mark{position:absolute;width:0;height:0;display:flex;align-items:center;justify-content:center}
.sheet{page:sheet;break-before:page;box-sizing:border-box;width:210mm;padding:0 15mm}
.box{position:absolute;top:${MARGIN}mm;box-sizing:border-box;padding:4mm;background:#fff;border:.2mm solid ${LINE};border-radius:1.2mm}
.box p,.box h1,.box h2{margin:0}
h1,h2{color:${INK};font-size:11pt}h2{font-size:9pt}
.row{display:flex;align-items:center;gap:2mm;margin-top:1.5mm}
.row i{flex:none;width:3.4mm;height:3.4mm;box-sizing:border-box;border:.2mm solid ${LINE}}
.foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:1mm 3mm;margin-top:2mm;font-size:7.5pt}
.scale{position:absolute;left:${MARGIN}mm;bottom:${MARGIN}mm;display:flex;align-items:flex-end;gap:3mm;padding:1.5mm 2.5mm;background:rgba(255,255,255,.85);border-radius:1.2mm;font-weight:700;color:${INK};text-align:center}
.bar{display:flex;height:2.4mm;box-sizing:border-box;border:.3mm solid ${INK};margin-bottom:.8mm}
.bar i{flex:1}.bar i:nth-child(odd){background:${INK}}.bar i:nth-child(even){background:#fff}
.credits{position:absolute;right:${MARGIN}mm;bottom:2mm;max-width:60%;padding:.5mm 1.5mm;background:rgba(255,255,255,.8);font-size:6.5pt;text-align:right}
</style></head><body><section class="map"><img src="${image}" alt="">
${marks.map(({ x, y, html }) => `<div class="mark" style="left:${(x * 100).toFixed(3)}%;top:${(y * 100).toFixed(3)}%">${html}</div>`).join('')}
${legend.length ? `<div class="box" style="left:${MARGIN}mm;width:${mm(Math.min(58, page.widthMm * 0.34))}"><h2>${texts.legend}</h2>${legend.map(({ label, color }) => `<div class="row"><i style="background:${escapeHtml(color)}"></i>${escapeHtml(label)}</div>`).join('')}</div>` : ''}
<div class="box" style="right:${MARGIN}mm;min-width:48mm;max-width:50%"><h1>${escapeHtml(info.title)}</h1>${paragraphs.length ? `<div style="margin-top:2mm">${paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}</div>` : ''}${foot.length ? `<div class="foot">${foot.map((text) => `<span>${escapeHtml(text)}</span>`).join('')}</div>` : ''}</div>
<div class="scale">${northArrow(texts.north)}<div><div class="bar" style="width:${mm(scale.widthMm)}">${'<i></i>'.repeat(scale.parts)}</div>${scale.label}</div></div>
${credits.length ? `<div class="credits">${escapeHtml(credits.join(' · '))}</div>` : ''}
</section>${sheets}</body></html>`;
}
