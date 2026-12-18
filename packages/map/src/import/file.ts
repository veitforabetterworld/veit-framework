/**
 * Format erkennen, KMZ entpacken und Dateien lesen. Quelle: Plenivo `components/map/mapImportFile.ts` und
 * `readKmlOrKmzFromFile`.
 */
import { parseGeoJson } from './geojson.js';
import { parseGpx } from './gpx.js';
import { parseKml } from './kml.js';
import { VeitImportError, type VeitImportDocument, type VeitImportFormat, type VeitXmlImportOptions } from './types.js';

/** Dateiendungen für `<input accept>`. */
export const VEIT_IMPORT_ACCEPT = '.kml,.kmz,.gpx,.geojson,.json';

/** Format aus Dateiname und MIME-Typ (wie ein `File`), sonst `null`. */
export function detectImportFormat(file: { name?: string; type?: string }): VeitImportFormat | null {
  const name = (file.name ?? '').toLowerCase();
  const mime = (file.type ?? '').toLowerCase();
  if (name.endsWith('.kmz') || mime.includes('google-earth.kmz')) return 'kmz';
  if (name.endsWith('.kml') || mime.includes('google-earth.kml') || mime.includes('vnd.google-earth')) return 'kml';
  if (name.endsWith('.gpx') || mime.includes('gpx')) return 'gpx';
  if (name.endsWith('.geojson') || name.endsWith('.json') || mime.includes('geo+json') || mime.includes('application/json')) {
    return 'geojson';
  }
  return null;
}

/** Format aus dem Inhalt (für Dateien ohne passende Endung): ZIP → KMZ, `<gpx`, `<kml`, `{` → GeoJSON. */
export function sniffImportFormat(head: string | Uint8Array): VeitImportFormat | null {
  if (head instanceof Uint8Array) {
    if (head[0] === 0x50 && head[1] === 0x4b) return 'kmz';
    head = new TextDecoder().decode(head.subarray(0, 2048));
  }
  const s = head.replace(/^﻿/, '').trimStart().slice(0, 2048);
  if (s.startsWith('{')) return 'geojson';
  if (/<gpx[\s>]/.test(s)) return 'gpx';
  if (/<kml[\s>]/.test(s)) return 'kml';
  return null;
}

type ZipInput = ArrayBuffer | Uint8Array | Blob;

/** KML-Text aus einem KMZ-Archiv: `doc.kml`, sonst die erste `.kml`. Wirft `VeitImportError('kmz_no_kml')`. */
export async function kmzToKml(data: ZipInput): Promise<string> {
  const JSZip = (await import('jszip')).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(data instanceof Blob ? await data.arrayBuffer() : data);
  } catch (cause) {
    throw new VeitImportError('kmz_no_kml', { cause });
  }
  const entry = zip.file('doc.kml') ?? zip.file(/\.kml$/i).sort((a, b) => a.name.split('/').length - b.name.split('/').length)[0];
  if (!entry) throw new VeitImportError('kmz_no_kml');
  return entry.async('string');
}

/** Text eines bekannten Formats lesen (synchron; KMZ vorher mit `kmzToKml` entpacken). */
export function parseImport(text: string, format: Exclude<VeitImportFormat, 'kmz'>, opts?: VeitXmlImportOptions): VeitImportDocument {
  switch (format) {
    case 'kml':
      return parseKml(text, opts);
    case 'gpx':
      return parseGpx(text, opts);
    case 'geojson':
      return parseGeoJson(text);
  }
}

/** DOMParser des Browsers, sonst `@xmldom/xmldom` (Node, Worker ohne DOM). */
async function xmlOptions(opts?: VeitXmlImportOptions): Promise<VeitXmlImportOptions | undefined> {
  if (opts?.domParser || typeof (globalThis as { DOMParser?: unknown }).DOMParser === 'function') return opts;
  const { DOMParser } = await import('@xmldom/xmldom');
  return { ...opts, domParser: DOMParser as unknown as VeitXmlImportOptions['domParser'] };
}

/**
 * Datei lesen und parsen: Format aus Name/MIME, sonst aus dem Inhalt. Wirft `VeitImportError` mit Code.
 */
export async function readImportFile(
  file: Blob & { name?: string },
  opts?: VeitXmlImportOptions & { format?: VeitImportFormat },
): Promise<VeitImportDocument> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = opts?.format ?? detectImportFormat(file) ?? sniffImportFormat(bytes);
  if (!format) throw new VeitImportError('unsupported_format');
  const xml = await xmlOptions(opts);
  if (format === 'kmz' || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const doc = parseKml(await kmzToKml(bytes), xml);
    return { ...doc, format: 'kmz' };
  }
  return parseImport(new TextDecoder().decode(bytes), format, xml);
}
