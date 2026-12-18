import type { GeoBounds } from '../geo/coords.js';

/** Ein Treffer der Ortssuche. `data` trägt beim Host-Anbieter dessen eigenes Objekt (z. B. einen Pegel). */
export type VeitPlaceResult<T = unknown> = {
  id: string;
  /** Anzeigetext; bei unbenannten POIs leer (der Host setzt z. B. „Ohne Namen“). */
  label: string;
  subtitle?: string;
  lat: number;
  lng: number;
  /** Ausdehnung `[west, south, east, north]`, wenn der Dienst sie liefert (Orte, Gewässer). */
  bbox?: [number, number, number, number];
  /** Art des Treffers, z. B. `place`, `station`, `poi:bakery`, OSM `class/type`. */
  kind?: string;
  /** Anbieter-ID (`photon`, `nominatim`, `overpass`, eigener Anbieter). */
  source: string;
  data?: T;
};

export type VeitPlaceSearchContext = {
  signal?: AbortSignal;
  /** Ergebnisse in der Nähe bevorzugen (Kartenmitte). */
  near?: { lat: number; lng: number } | null;
  /** Sichtbarer Kartenausschnitt (bevorzugt, nicht begrenzt). */
  bounds?: GeoBounds | null;
  limit?: number;
  /** Sprache der Ergebnisse (`de`, `en` …); Standard des Anbieters sonst. */
  lang?: string;
};

/** Ein Suchdienst. Hosts liefern eigene Anbieter (z. B. hochwasserdienst `/v1/search/suggest`). */
export interface VeitPlaceSearchProvider<T = unknown> {
  id: string;
  search(query: string, ctx: VeitPlaceSearchContext): Promise<VeitPlaceResult<T>[]>;
}

export type VeitSearchErrorCode = 'http_error' | 'invalid_response';

/** Fehler eines Anbieters mit festem Code (kein UI-Text). */
export class VeitSearchError extends Error {
  readonly code: VeitSearchErrorCode;
  readonly provider: string;
  readonly status?: number;
  constructor(code: VeitSearchErrorCode, provider: string, status?: number) {
    super(`${provider}: ${code}${status ? ` ${status}` : ''}`);
    this.name = 'VeitSearchError';
    this.code = code;
    this.provider = provider;
    this.status = status;
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function isAbortError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError';
}

/** Gleicher Text an gleicher Stelle nur einmal. */
export function dedupeResults<T>(results: VeitPlaceResult<T>[]): VeitPlaceResult<T>[] {
  const seen = new Set<string>();
  return results.filter((r) => {
    const key = `${r.label}|${r.lat.toFixed(5)}|${r.lng.toFixed(5)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function clampLimit(limit: number | undefined, max: number, fallback = 8): number {
  return Math.min(Math.max(Math.round(limit ?? fallback), 1), max);
}
