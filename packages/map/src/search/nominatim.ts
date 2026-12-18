/**
 * Nominatim (OSM) als Rückfall, höchstens eine Anfrage je Sekunde
 * (https://operations.osmfoundation.org/policies/nominatim/). Quelle: Plenivo `utils/osmSearch.ts`.
 */
import { clampLimit, dedupeResults, VeitSearchError, type FetchLike, type VeitPlaceResult, type VeitPlaceSearchProvider } from './types.js';

export type NominatimRow = {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  type?: string;
  class?: string;
  /** `[south, north, west, east]` als Texte */
  boundingbox?: [string, string, string, string];
  address?: Record<string, string | undefined>;
};

export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const MIN_INTERVAL_MS = 1100;

function city(a: NominatimRow['address']): string {
  if (!a) return '';
  return (a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || '').trim();
}

function addressLabel(row: NominatimRow): string {
  const a = row.address;
  if (!a) return '';
  const road = a.road || a.pedestrian || a.footway || a.path;
  const street = road ? `${road}${a.house_number ? ` ${a.house_number.trim()}` : ''}` : '';
  const place = [a.postcode?.trim(), city(a) || a.city_district].filter(Boolean).join(' ');
  return [street, place].filter(Boolean).join(', ');
}

/** POI-Name (mit Ort), sonst Anschrift, sonst die ersten drei Teile von `display_name`. */
export function formatNominatimLabel(row: NominatimRow): string {
  const c = city(row.address);
  const poi = row.name?.trim() || row.address?.amenity?.trim();
  if (poi) return c && !poi.toLowerCase().includes(c.toLowerCase()) ? `${poi}, ${c}` : poi;
  const addr = addressLabel(row);
  if (addr) return addr;
  return row.display_name.split(',').map((p) => p.trim()).filter(Boolean).slice(0, 3).join(', ');
}

export function formatNominatimSubtitle(row: NominatimRow): string | undefined {
  const label = formatNominatimLabel(row);
  const road = row.address?.road?.trim();
  if (road && !label.includes(road)) return road;
  const rest = row.display_name.split(',').map((p) => p.trim()).filter((p) => p && !label.includes(p));
  return rest.length ? rest.slice(0, 2).join(', ') : undefined;
}

export function parseNominatimRows(rows: readonly NominatimRow[]): VeitPlaceResult[] {
  const out: VeitPlaceResult[] = [];
  for (const row of rows) {
    const lat = Number.parseFloat(row.lat);
    const lng = Number.parseFloat(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const r: VeitPlaceResult = { id: `nm-${row.place_id}`, label: formatNominatimLabel(row), lat, lng, source: 'nominatim' };
    const subtitle = formatNominatimSubtitle(row);
    if (subtitle) r.subtitle = subtitle;
    if (row.class) r.kind = row.type ? `${row.class}/${row.type}` : row.class;
    const bb = row.boundingbox?.map(Number);
    if (bb && bb.length === 4 && bb.every(Number.isFinite)) r.bbox = [bb[2]!, bb[0]!, bb[3]!, bb[1]!];
    out.push(r);
  }
  return dedupeResults(out);
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export type NominatimProviderOptions = {
  url?: string;
  lang?: string;
  /** Kontaktadresse nach den Nutzungsbedingungen (Parameter `email`). */
  email?: string;
  /** Abstand zwischen Anfragen in ms (Standard 1100). */
  minIntervalMs?: number;
  fetch?: FetchLike;
};

/** Anbieter für Nominatim mit eigener Drossel (je Anbieter-Instanz). */
export function nominatimProvider(opts: NominatimProviderOptions = {}): VeitPlaceSearchProvider {
  let last = 0;
  let chain: Promise<void> = Promise.resolve();
  const interval = opts.minIntervalMs ?? MIN_INTERVAL_MS;
  const throttle = (signal?: AbortSignal) => {
    const run = async () => {
      const wait = interval - (Date.now() - last);
      if (wait > 0) await delay(wait, signal);
      last = Date.now();
    };
    const next = chain.then(run, run);
    chain = next.catch(() => undefined);
    return next;
  };
  return {
    id: 'nominatim',
    async search(query, ctx) {
      const q = query.trim();
      if (q.length < 2) return [];
      await throttle(ctx.signal);
      const url = new URL(opts.url ?? NOMINATIM_URL);
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'json');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('limit', String(clampLimit(ctx.limit, 10)));
      if (opts.email) url.searchParams.set('email', opts.email);
      const b = ctx.bounds;
      if (b && [b.south, b.west, b.north, b.east].every(Number.isFinite)) {
        url.searchParams.set('viewbox', `${b.west},${b.north},${b.east},${b.south}`);
        url.searchParams.set('bounded', '0');
      }
      const lang = ctx.lang ?? opts.lang ?? 'de';
      const res = await (opts.fetch ?? fetch)(url.toString(), {
        headers: { Accept: 'application/json', 'Accept-Language': lang },
        signal: ctx.signal,
      });
      if (!res.ok) throw new VeitSearchError('http_error', 'nominatim', res.status);
      const rows = (await res.json()) as unknown;
      if (!Array.isArray(rows)) throw new VeitSearchError('invalid_response', 'nominatim');
      return parseNominatimRows(rows as NominatimRow[]);
    },
  };
}
