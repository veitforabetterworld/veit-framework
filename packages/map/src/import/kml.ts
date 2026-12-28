/**
 * KML 2.2 lesen: Punkte, Linien, Flächen (Außenring), MultiGeometry, gx:Track, Ordner und Stile (Style, StyleMap,
 * Inline-Style). `ExtendedData` landet in
 * `raw`. Höhen nur bei `altitudeMode` absolute (sonst sind sie keine Meereshöhe).
 */
import type { VeitExportPoint } from '../export/types.js';
import {
  child,
  childElements,
  childText,
  compact,
  descendants,
  folderList,
  localName,
  normalizeHexColor,
  openRing,
  parseXml,
  primitiveProperties,
  textOf,
} from './common.js';
import { VeitImportError, type VeitImportDocument, type VeitImportFeature, type VeitXmlImportOptions } from './types.js';

type KmlStyle = { icon?: string; line?: string; poly?: string; label?: string; width?: number; fillOpacity?: number };

/** KML-Farbe aabbggrr → `#rrggbb` und Deckkraft 0..1. */
export function kmlColorToHex(kmlColor: string): { color: string | null; opacity: number } {
  const s = kmlColor.replace(/\s/g, '').replace(/^#/, '');
  if (/^[0-9a-fA-F]{8}$/.test(s)) {
    return {
      color: normalizeHexColor(`${s.slice(6, 8)}${s.slice(4, 6)}${s.slice(2, 4)}`),
      opacity: Number.parseInt(s.slice(0, 2), 16) / 255,
    };
  }
  return { color: normalizeHexColor(s), opacity: 1 };
}

function readStyle(styleEl: Element): KmlStyle {
  const st: KmlStyle = {};
  const color = (tag: string) => {
    const raw = textOf(child(child(styleEl, tag), 'color'));
    return raw ? kmlColorToHex(raw) : null;
  };
  st.icon = color('IconStyle')?.color ?? undefined;
  st.line = color('LineStyle')?.color ?? undefined;
  st.label = color('LabelStyle')?.color ?? undefined;
  const poly = color('PolyStyle');
  if (poly) {
    st.poly = poly.color ?? undefined;
    st.fillOpacity = Math.round(poly.opacity * 100) / 100;
  }
  const width = Number.parseFloat(textOf(child(child(styleEl, 'LineStyle'), 'width')));
  if (Number.isFinite(width) && width > 0) st.width = width;
  return st;
}

function styleId(url: string): string {
  const t = url.trim();
  const hash = t.indexOf('#');
  return hash >= 0 ? t.slice(hash + 1).trim() : t;
}

/** Stile nach ID; StyleMap-IDs zeigen auf ihren `normal`-Stil. */
function collectStyles(doc: Document): Map<string, KmlStyle> {
  const byId = new Map<string, KmlStyle>();
  for (const s of descendants(doc, 'Style')) {
    const id = s.getAttribute('id');
    if (id) byId.set(id, readStyle(s));
  }
  const maps = descendants(doc, 'StyleMap');
  for (let round = 0; round < 12; round++) {
    let changed = false;
    for (const sm of maps) {
      const id = sm.getAttribute('id');
      if (!id || byId.has(id)) continue;
      const pairs = childElements(sm).filter((c) => localName(c) === 'Pair');
      const normal = pairs.find((p) => textOf(child(p, 'key')) === 'normal') ?? pairs[0];
      const inline = child(normal, 'Style');
      const target = inline ? readStyle(inline) : byId.get(styleId(textOf(child(normal, 'styleUrl'))));
      if (target) {
        byId.set(id, target);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return byId;
}

function parseCoordinates(text: string, withAlt: boolean): VeitExportPoint[] {
  const out: VeitExportPoint[] = [];
  for (const tuple of text.trim().split(/\s+/).filter(Boolean)) {
    const [lon, lat, alt] = tuple.split(',').map((s) => Number.parseFloat(s));
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const p: VeitExportPoint = { lat: lat!, lon: lon! };
    if (withAlt && Number.isFinite(alt)) p.alt = alt!;
    out.push(p);
  }
  return out;
}

function coordsOf(geom: Element): VeitExportPoint[] {
  const absolute = textOf(child(geom, 'altitudeMode')) === 'absolute';
  return parseCoordinates(textOf(child(geom, 'coordinates')), absolute);
}

function extendedData(pm: Element): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  const ext = child(pm, 'ExtendedData');
  if (!ext) return raw;
  for (const d of descendants(ext, 'Data')) {
    const n = (d.getAttribute('name') ?? '').trim();
    if (n) raw[n] = textOf(child(d, 'value'));
  }
  for (const d of descendants(ext, 'SimpleData')) {
    const n = (d.getAttribute('name') ?? '').trim();
    if (n) raw[n] = textOf(d);
  }
  return raw;
}

type Geometry =
  | { kind: 'point'; point: VeitExportPoint }
  | { kind: 'line'; points: VeitExportPoint[] }
  | { kind: 'polygon'; ring: VeitExportPoint[] }
  | { kind: 'track'; segments: VeitExportPoint[][] };

function gxTrack(el: Element): VeitExportPoint[] {
  const whens = childElements(el).filter((c) => localName(c) === 'when').map(textOf);
  const coords = childElements(el).filter((c) => localName(c) === 'coord').map(textOf);
  const out: VeitExportPoint[] = [];
  coords.forEach((c, i) => {
    const [lon, lat, alt] = c.split(/\s+/).map((s) => Number.parseFloat(s));
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    const p: VeitExportPoint = { lat: lat!, lon: lon! };
    if (Number.isFinite(alt)) p.alt = alt!;
    if (whens[i]) p.time = whens[i]!;
    out.push(p);
  });
  return out;
}

function geometries(el: Element): Geometry[] {
  const out: Geometry[] = [];
  for (const g of childElements(el)) {
    switch (localName(g)) {
      case 'Point': {
        const p = coordsOf(g)[0];
        if (p) out.push({ kind: 'point', point: p });
        break;
      }
      case 'LineString': {
        const pts = coordsOf(g);
        if (pts.length >= 2) out.push({ kind: 'line', points: pts });
        break;
      }
      case 'LinearRing':
      case 'Polygon': {
        const ring = localName(g) === 'Polygon' ? child(child(g, 'outerBoundaryIs'), 'LinearRing') : g;
        const pts = ring ? openRing(coordsOf(ring)) : [];
        if (pts.length >= 3) out.push({ kind: 'polygon', ring: pts });
        break;
      }
      case 'Track': {
        const pts = gxTrack(g);
        if (pts.length >= 2) out.push({ kind: 'track', segments: [pts] });
        break;
      }
      case 'MultiTrack': {
        const segments = childElements(g).filter((c) => localName(c) === 'Track').map(gxTrack).filter((s) => s.length >= 2);
        if (segments.length) out.push({ kind: 'track', segments });
        break;
      }
      case 'MultiGeometry':
        out.push(...geometries(g));
        break;
    }
  }
  return out;
}

function placemark(pm: Element, folder: string | undefined, styles: Map<string, KmlStyle>): VeitImportFeature[] {
  const inline = child(pm, 'Style');
  const shared = styleId(textOf(child(pm, 'styleUrl')));
  const st: KmlStyle = inline ? readStyle(inline) : (styles.get(shared) ?? {});
  // Eigener Export: das Grau steht für „keine Farbe“.
  const uncolored = !inline && shared.startsWith('veit_none_');
  const raw = extendedData(pm);
  const name = childText(pm, 'name');
  const description = childText(pm, 'description');
  const when = childText(child(pm, 'TimeStamp'), 'when');
  const properties = primitiveProperties(raw, new Set());
  return geometries(pm).map((g) => {
    const color =
      g.kind === 'point'
        ? (st.icon ?? st.label ?? st.line ?? st.poly)
        : g.kind === 'polygon'
          ? (st.line ?? st.poly ?? st.icon)
          : (st.line ?? st.poly ?? st.icon);
    const f: VeitImportFeature =
      g.kind === 'point'
        ? { ...g, point: when && !g.point.time ? { ...g.point, time: when } : g.point, raw }
        : { ...g, raw };
    f.name = name;
    f.description = description;
    f.folder = folder;
    f.color = uncolored ? undefined : color;
    f.properties = properties;
    if (g.kind !== 'point') f.lineWidth = st.width;
    if (g.kind === 'polygon') f.fillOpacity = st.fillOpacity;
    return compact(f);
  });
}

/** KML-Text → neutrales Dokument. Wirft `VeitImportError('kml_invalid' | 'xml_parser_missing')`. */
export function parseKml(text: string, opts?: VeitXmlImportOptions): VeitImportDocument {
  const xml = parseXml(text, opts, 'kml_invalid');
  const root = xml.documentElement;
  if (localName(root) !== 'kml') throw new VeitImportError('kml_invalid');
  const styles = collectStyles(xml);
  const features: VeitImportFeature[] = [];
  const folders: string[] = [];
  const top = childElements(root).find((c) => localName(c) === 'Document' || localName(c) === 'Folder');
  const name = childText(top, 'name') ?? '';
  const description = childText(top, 'description');

  const walk = (container: Element, folder: string | undefined) => {
    for (const el of childElements(container)) {
      const tag = localName(el);
      if (tag === 'Folder' || tag === 'Document') {
        const sub = childText(el, 'name') ?? folder;
        if (tag === 'Folder' && sub && !folders.includes(sub)) folders.push(sub);
        walk(el, sub);
      } else if (tag === 'Placemark') {
        features.push(...placemark(el, folder, styles));
      }
    }
  };
  if (top) {
    // Merkmale direkt im obersten Document/Folder haben keinen Ordner (der Host nimmt z. B. den Dokumentnamen).
    for (const el of childElements(top)) {
      const tag = localName(el);
      if (tag === 'Placemark') features.push(...placemark(el, undefined, styles));
      else if (tag === 'Folder' || tag === 'Document') {
        const sub = childText(el, 'name');
        if (tag === 'Folder' && sub && !folders.includes(sub)) folders.push(sub);
        walk(el, sub);
      }
    }
  }
  for (const el of childElements(root)) if (localName(el) === 'Placemark') features.push(...placemark(el, undefined, styles));

  const doc: VeitImportDocument = { format: 'kml', name, features, folders: folderList(features, folders) };
  if (description) doc.description = description;
  return doc;
}
