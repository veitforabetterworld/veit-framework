import type { VeitExportPoint } from '../export/types.js';
import { VeitImportError, type VeitImportFeature, type VeitXmlImportOptions } from './types.js';

/** Farbe als `#rrggbb` (klein) aus `#rgb`, `rgb`, `#rrggbb` oder `rrggbb`; sonst `null`. */
export function normalizeHexColor(hex: string | null | undefined): string | null {
  if (hex == null) return null;
  let s = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  return /^[0-9a-fA-F]{6}$/.test(s) ? `#${s.toLowerCase()}` : null;
}

export function finiteNumber(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function cleanText(v: unknown): string | undefined {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s || undefined;
}

/** Einfache Werte aus den Rohdaten, ohne die bereits ausgewerteten Schlüssel. */
export function primitiveProperties(
  raw: Record<string, unknown>,
  consumed: ReadonlySet<string>,
): Record<string, string | number | boolean> | undefined {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (consumed.has(k)) continue;
    if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Ring ohne wiederholten Schlusspunkt (der Export schließt ihn wieder). */
export function openRing(ring: VeitExportPoint[]): VeitExportPoint[] {
  if (ring.length < 2) return ring;
  const a = ring[0]!;
  const b = ring[ring.length - 1]!;
  return a.lat === b.lat && a.lon === b.lon ? ring.slice(0, -1) : ring;
}

/** Entfernt `undefined`-Felder, damit Ergebnisse vergleichbar bleiben. */
export function compact<T extends VeitImportFeature>(f: T): T {
  for (const k of Object.keys(f) as (keyof T)[]) if (f[k] === undefined) delete f[k];
  return f;
}

export function folderList(features: readonly VeitImportFeature[], first: readonly string[] = []): string[] {
  const out = [...first];
  for (const f of features) if (f.folder && !out.includes(f.folder)) out.push(f.folder);
  return [...new Set(out)];
}

// --- XML ---------------------------------------------------------------------------------------------------------

export function parseXml(text: string, opts: VeitXmlImportOptions | undefined, errorCode: 'gpx_invalid' | 'kml_invalid'): Document {
  const Parser = opts?.domParser ?? (globalThis as { DOMParser?: VeitXmlImportOptions['domParser'] }).DOMParser;
  if (!Parser) throw new VeitImportError('xml_parser_missing');
  let doc: Document;
  let failed = false;
  try {
    // Browser-DOMParser ignoriert das Argument; @xmldom/xmldom meldet Fehler darüber statt auf der Konsole.
    const ParserWithOptions = Parser as unknown as new (o: unknown) => { parseFromString(t: string, m: string): unknown };
    doc = new ParserWithOptions({
      onError: (level: string) => {
        if (level !== 'warning') failed = true;
      },
    }).parseFromString(text, 'text/xml') as Document;
  } catch (cause) {
    throw new VeitImportError(errorCode, { cause });
  }
  if (failed || !doc?.documentElement || doc.getElementsByTagName('parsererror').length > 0) {
    throw new VeitImportError(errorCode);
  }
  return doc;
}

export function localName(el: Element): string {
  return (el.localName ?? el.nodeName).replace(/^.*:/, '');
}

/** Direkte Kindelemente (ohne Namensraum-Prüfung). */
export function childElements(el: Element): Element[] {
  const out: Element[] = [];
  const nodes = el.childNodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    if (n.nodeType === 1) out.push(n as Element);
  }
  return out;
}

export function child(el: Element | null | undefined, name: string): Element | null {
  if (!el) return null;
  return childElements(el).find((c) => localName(c) === name) ?? null;
}

/** Alle Nachfahren mit diesem lokalen Namen, gleich welcher Namensraum. */
export function descendants(el: Element | Document, name: string): Element[] {
  const all = el.getElementsByTagName('*');
  const out: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const e = all[i]!;
    if (localName(e) === name) out.push(e);
  }
  return out;
}

export function textOf(el: Element | null | undefined): string {
  return el ? (el.textContent ?? '').trim() : '';
}

export function childText(el: Element | null | undefined, name: string): string | undefined {
  return cleanText(textOf(child(el, name)));
}
