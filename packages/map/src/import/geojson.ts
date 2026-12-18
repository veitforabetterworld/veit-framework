/**
 * GeoJSON lesen (FeatureCollection, Feature oder nackte Geometrie). Versteht die simplestyle-Eigenschaften und
 * `coordTimes`, die `toGeoJson` schreibt. Quelle: Plenivo `components/map/mapGeoJsonImport.ts` ohne Plenivo-Metadaten.
 */
import type { VeitExportPoint } from '../export/types.js';
import { cleanText, compact, finiteNumber, folderList, normalizeHexColor, openRing, primitiveProperties } from './common.js';
import { VeitImportError, type VeitImportDocument, type VeitImportFeature } from './types.js';

type Json = Record<string, unknown>;

function isObj(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toPoint(pos: unknown, time?: unknown): VeitExportPoint | null {
  if (!Array.isArray(pos) || pos.length < 2) return null;
  const lon = Number(pos[0]);
  const lat = Number(pos[1]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  const p: VeitExportPoint = { lat, lon };
  const alt = finiteNumber(pos[2]);
  if (alt !== undefined) p.alt = alt;
  if (typeof time === 'string' && time) p.time = time;
  return p;
}

function toPoints(list: unknown, times?: unknown): VeitExportPoint[] {
  if (!Array.isArray(list)) return [];
  const t = Array.isArray(times) ? times : [];
  return list.map((pos, i) => toPoint(pos, t[i])).filter((p): p is VeitExportPoint => p !== null);
}

/** Erstes vorhandene Feld; merkt sich den Schlüssel als ausgewertet. */
function pick(props: Json, keys: string[], used: Set<string>): unknown {
  for (const k of keys) {
    if (props[k] !== undefined && props[k] !== null && props[k] !== '') {
      used.add(k);
      return props[k];
    }
  }
  return undefined;
}

function featureParts(geom: unknown, props: Json): VeitImportFeature[] {
  if (!isObj(geom)) return [];
  const used = new Set<string>();
  const name = cleanText(pick(props, ['name', 'title'], used));
  const description = cleanText(pick(props, ['description', 'desc'], used));
  const folder = cleanText(pick(props, ['folder', 'layer'], used));
  const color = normalizeHexColor(pick(props, ['stroke', 'color', 'marker-color', 'fill'], used) as string) ?? undefined;
  for (const k of ['stroke', 'color', 'marker-color', 'fill']) if (props[k] !== undefined) used.add(k);
  const lineWidth = finiteNumber(pick(props, ['stroke-width'], used));
  const fillOpacity = finiteNumber(pick(props, ['fill-opacity'], used));
  const time = pick(props, ['time'], used);
  const coordTimes = pick(props, ['coordTimes'], used);
  const base = { description, folder, color, raw: props, properties: primitiveProperties(props, used) };
  const coords = geom.coordinates;
  const partName = (i: number, n: number) => (name && n > 1 ? `${name} ${i + 1}` : name);

  switch (geom.type) {
    case 'Point': {
      const p = toPoint(coords, time);
      return p ? [compact({ ...base, kind: 'point', name, point: p })] : [];
    }
    case 'MultiPoint': {
      const pts = toPoints(coords);
      return pts.map((p, i) => compact({ ...base, kind: 'point', name: partName(i, pts.length), point: p }));
    }
    case 'LineString': {
      const pts = toPoints(coords, coordTimes);
      if (pts.length < 2) return [];
      if (Array.isArray(coordTimes) && coordTimes.some((t) => typeof t === 'string' && t)) {
        return [compact({ ...base, kind: 'track', name, lineWidth, segments: [pts] })];
      }
      return [compact({ ...base, kind: 'line', name, lineWidth, points: pts })];
    }
    case 'MultiLineString': {
      const lines = Array.isArray(coords) ? coords : [];
      const times = Array.isArray(coordTimes) ? coordTimes : [];
      if (times.some((t) => Array.isArray(t))) {
        const segments = lines.map((l, i) => toPoints(l, times[i])).filter((s) => s.length >= 2);
        return segments.length ? [compact({ ...base, kind: 'track', name, lineWidth, segments })] : [];
      }
      const parts = lines.map((l) => toPoints(l)).filter((s) => s.length >= 2);
      return parts.map((points, i) => compact({ ...base, kind: 'line', name: partName(i, parts.length), lineWidth, points }));
    }
    case 'Polygon':
    case 'MultiPolygon': {
      const polys = geom.type === 'Polygon' ? [coords] : Array.isArray(coords) ? coords : [];
      const rings = polys
        .map((poly) => (Array.isArray(poly) ? openRing(toPoints(poly[0])) : []))
        .filter((r) => r.length >= 3);
      return rings.map((ring, i) =>
        compact({ ...base, kind: 'polygon', name: partName(i, rings.length), lineWidth, fillOpacity, ring }),
      );
    }
    case 'GeometryCollection': {
      const geoms = Array.isArray(geom.geometries) ? geom.geometries : [];
      return geoms.flatMap((g) => featureParts(g, props));
    }
    default:
      return [];
  }
}

/** GeoJSON-Text → neutrales Dokument. Wirft `VeitImportError('geojson_invalid')`. */
export function parseGeoJson(text: string): VeitImportDocument {
  let root: unknown;
  try {
    root = JSON.parse(text.replace(/^﻿/, ''));
  } catch (cause) {
    throw new VeitImportError('geojson_invalid', { cause });
  }
  if (!isObj(root) || typeof root.type !== 'string') throw new VeitImportError('geojson_invalid');

  const rootProps = isObj(root.properties) ? root.properties : {};
  const name = cleanText(root.name) ?? cleanText(rootProps.name) ?? '';
  const description = cleanText(root.description) ?? cleanText(rootProps.description);
  const features: VeitImportFeature[] = [];

  if (root.type === 'FeatureCollection') {
    if (!Array.isArray(root.features)) throw new VeitImportError('geojson_invalid');
    for (const f of root.features) {
      if (isObj(f) && f.type === 'Feature') features.push(...featureParts(f.geometry, isObj(f.properties) ? f.properties : {}));
    }
  } else if (root.type === 'Feature') {
    features.push(...featureParts(root.geometry, rootProps));
  } else if ('coordinates' in root || root.type === 'GeometryCollection') {
    features.push(...featureParts(root, {}));
  } else {
    throw new VeitImportError('geojson_invalid');
  }

  const doc: VeitImportDocument = { format: 'geojson', name, features, folders: folderList(features) };
  if (description) doc.description = description;
  return doc;
}
