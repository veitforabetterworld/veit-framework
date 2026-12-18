/**
 * GPX 1.0/1.1 lesen: Wegpunkte, Tracks (mit Zeit → `track`, ohne Zeit → `line` je Segment) und Routen.
 * Quelle: Plenivo `components/map/mapGpxImport.ts` ohne Plenivo-Metadaten; `<extensions>` landen in `raw`.
 */
import type { VeitExportPoint } from '../export/types.js';
import {
  childElements,
  childText,
  cleanText,
  compact,
  descendants,
  finiteNumber,
  folderList,
  localName,
  normalizeHexColor,
  parseXml,
  primitiveProperties,
  textOf,
} from './common.js';
import { VeitImportError, type VeitImportDocument, type VeitImportFeature, type VeitXmlImportOptions } from './types.js';

/** Blätter unter `<extensions>` als `localName → Text` (verschachtelte Erweiterungen werden flach gelesen). */
function extensions(el: Element): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const ext = childElements(el).find((c) => localName(c) === 'extensions');
  if (!ext) return out;
  const walk = (node: Element) => {
    for (const c of childElements(node)) {
      if (childElements(c).length > 0) walk(c);
      else out[localName(c)] = textOf(c);
    }
  };
  walk(ext);
  return out;
}

function point(el: Element): VeitExportPoint | null {
  const lat = Number.parseFloat(el.getAttribute('lat') ?? '');
  const lon = Number.parseFloat(el.getAttribute('lon') ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const p: VeitExportPoint = { lat, lon };
  const alt = finiteNumber(childText(el, 'ele'));
  if (alt !== undefined) p.alt = alt;
  const time = childText(el, 'time');
  if (time) p.time = time;
  return p;
}

function points(el: Element, tag: string): VeitExportPoint[] {
  return childElements(el)
    .filter((c) => localName(c) === tag)
    .map(point)
    .filter((p): p is VeitExportPoint => p !== null);
}

const COLOR_KEYS = ['color', 'DisplayColor'];

function meta(el: Element) {
  const raw = extensions(el);
  const used = new Set<string>();
  let color: string | undefined;
  for (const k of COLOR_KEYS) {
    const c = normalizeHexColor(raw[k] as string | undefined);
    if (c) {
      color = c;
      used.add(k);
      break;
    }
  }
  return {
    name: childText(el, 'name'),
    description: childText(el, 'desc') ?? childText(el, 'cmt'),
    folder: childText(el, 'type'),
    color,
    raw,
    properties: primitiveProperties(raw, used),
  };
}

/** GPX-Text → neutrales Dokument. Wirft `VeitImportError('gpx_invalid' | 'xml_parser_missing')`. */
export function parseGpx(text: string, opts?: VeitXmlImportOptions): VeitImportDocument {
  const xml = parseXml(text, opts, 'gpx_invalid');
  const gpx = xml.documentElement;
  if (localName(gpx) !== 'gpx') throw new VeitImportError('gpx_invalid');
  const metadata = childElements(gpx).find((c) => localName(c) === 'metadata');
  // GPX 1.0 hat name/desc direkt unter <gpx>
  const name = childText(metadata, 'name') ?? childText(gpx, 'name') ?? '';
  const description = childText(metadata, 'desc') ?? childText(gpx, 'desc');
  const features: VeitImportFeature[] = [];

  for (const wpt of descendants(gpx, 'wpt')) {
    const p = point(wpt);
    if (p) features.push(compact({ ...meta(wpt), kind: 'point', point: p }));
  }

  for (const trk of descendants(gpx, 'trk')) {
    const m = meta(trk);
    const segEls = childElements(trk).filter((c) => localName(c) === 'trkseg');
    const segments = (segEls.length ? segEls.map((s) => points(s, 'trkpt')) : [points(trk, 'trkpt')]).filter((s) => s.length >= 2);
    if (segments.length === 0) continue;
    if (segments.some((s) => s.some((p) => p.time))) {
      features.push(compact({ ...m, kind: 'track', segments }));
    } else {
      segments.forEach((pts, i) =>
        features.push(compact({ ...m, kind: 'line', name: m.name && segments.length > 1 ? `${m.name} ${i + 1}` : m.name, points: pts })),
      );
    }
  }

  for (const rte of descendants(gpx, 'rte')) {
    const pts = points(rte, 'rtept');
    if (pts.length >= 2) features.push(compact({ ...meta(rte), kind: 'line', points: pts }));
  }

  const doc: VeitImportDocument = { format: 'gpx', name, features, folders: folderList(features) };
  const creator = cleanText(gpx.getAttribute('creator'));
  if (creator) doc.creator = creator;
  if (description) doc.description = description;
  return doc;
}
