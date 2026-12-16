import type { CadastralSource } from '../cadastral/sources.js';
import type { BasemapDefinition } from './types.js';

/**
 * Quellenangabe eines Hintergrunds: kurz für die Karte, `long` für Exporte (PDF). Bei der Flurkarte nennt sich das
 * Land der Kartenmitte (`cadastralSource`) statt des Grundgerüsts.
 */
export function basemapAttribution(
  basemap: BasemapDefinition | undefined,
  options: { cadastralSource?: CadastralSource | null; long?: boolean } = {},
): string {
  const { cadastralSource, long = false } = options;
  if (basemap?.id === 'cadastral' && cadastralSource) {
    return long ? cadastralSource.attribution.pdf : cadastralSource.attribution.short;
  }
  if (!basemap) return '';
  return long ? (basemap.attributionLong ?? basemap.attribution) : basemap.attribution;
}

/** Einzelne Quellen ohne Leere und Doppelte, in der gegebenen Reihenfolge. */
export function attributionParts(parts: readonly (string | null | undefined | false)[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const text = typeof part === 'string' ? part.trim() : '';
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

/** Quellen als eine Zeile, getrennt mit „ · “. */
export function joinAttribution(parts: readonly (string | null | undefined | false)[]): string {
  return attributionParts(parts).join(' · ');
}
