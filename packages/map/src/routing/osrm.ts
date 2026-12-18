/**
 * OSRM-Client (Route und Distanzmatrix) mit Zeitlimit. Bei Fehler, Zeitüberschreitung oder CORS liefert er `null`
 * (der Host zeigt dann die Luftlinie). Quelle: Plenivo `components/map/routeService.ts`.
 */
import { toLngLat, type LngLat, type LngLatInput } from '../geo/coords.js';

export const OSRM_PUBLIC_URL = 'https://router.project-osrm.org';
/** Öffentliches OSRM kann hängen; ohne Zeitlimit bliebe eine Route „für immer“ in Berechnung. */
export const OSRM_TIMEOUT_MS = 18_000;

export type VeitRoute = {
  /** Straßengeometrie als `[lng, lat]`. */
  coordinates: LngLat[];
  distanceMeters: number;
  durationSeconds: number;
};

export type OsrmClientOptions = {
  /** Basis-URL ohne Pfad (Standard: öffentlicher Demo-Server). */
  baseUrl?: string;
  /** OSRM-Profil (Standard `driving`). */
  profile?: string;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
};

export type OsrmClient = {
  /** Route über alle Wegpunkte in der gegebenen Reihenfolge. */
  route(waypoints: readonly LngLatInput[], signal?: AbortSignal): Promise<VeitRoute | null>;
  /** Volle Matrix der Fahrstrecken in Metern (`matrix[i][j]` von i nach j). */
  table(waypoints: readonly LngLatInput[], signal?: AbortSignal): Promise<number[][] | null>;
  /** Eine Zeile der Matrix: von `source` zu `destinations` (Reihenfolge wie `destinations`). */
  tableRow(waypoints: readonly LngLatInput[], source: number, destinations: readonly number[], signal?: AbortSignal): Promise<number[] | null>;
};

/** `fetch` mit Zeitlimit; `null` bei Netzfehler, Abbruch oder Zeitüberschreitung. */
export async function fetchWithTimeout(
  url: string,
  timeoutMs = OSRM_TIMEOUT_MS,
  signal?: AbortSignal,
  fetchImpl: OsrmClientOptions['fetch'] = fetch,
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetchImpl(url, { signal: controller.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function coordPath(waypoints: readonly LngLatInput[]): string {
  return waypoints.map((p) => toLngLat(p).join(',')).join(';');
}

async function okJson<T extends { code?: string }>(res: Response | null): Promise<T | null> {
  if (!res?.ok) return null;
  try {
    const data = (await res.json()) as T;
    return data.code === 'Ok' ? data : null;
  } catch {
    return null;
  }
}

export function createOsrmClient(options: OsrmClientOptions = {}): OsrmClient {
  const base = (options.baseUrl ?? OSRM_PUBLIC_URL).replace(/\/+$/, '');
  const profile = options.profile ?? 'driving';
  const get = (url: string, signal?: AbortSignal) => fetchWithTimeout(url, OSRM_TIMEOUT_MS, signal, options.fetch);
  return {
    async route(waypoints, signal) {
      if (waypoints.length < 2) return null;
      const data = await okJson<{
        code?: string;
        routes?: { geometry?: { coordinates?: [number, number][] }; distance?: number; duration?: number }[];
      }>(await get(`${base}/route/v1/${profile}/${coordPath(waypoints)}?overview=full&geometries=geojson`, signal));
      const r = data?.routes?.[0];
      if (!r?.geometry?.coordinates) return null;
      return {
        coordinates: r.geometry.coordinates.map(([lng, lat]) => [lng, lat]),
        distanceMeters: r.distance ?? 0,
        durationSeconds: r.duration ?? 0,
      };
    },
    async table(waypoints, signal) {
      if (waypoints.length < 2) return null;
      const data = await okJson<{ code?: string; distances?: number[][] }>(
        await get(`${base}/table/v1/${profile}/${coordPath(waypoints)}?annotations=distance`, signal),
      );
      return data?.distances ?? null;
    },
    async tableRow(waypoints, source, destinations, signal) {
      if (waypoints.length === 0 || destinations.length === 0) return null;
      const url = `${base}/table/v1/${profile}/${coordPath(waypoints)}?annotations=distance&sources=${source}&destinations=${destinations.join(';')}`;
      const data = await okJson<{ code?: string; distances?: number[][] }>(await get(url, signal));
      return data?.distances?.[0] ?? null;
    },
  };
}
