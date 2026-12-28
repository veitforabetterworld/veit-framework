import type { FoundPlace } from './search.js';
import type { MapServices, RouteMode } from './services.js';

/** Half the height of the map section in degrees; everything else is shown as a point. */
const EXTENT: Partial<Record<FoundPlace['kind'], number>> = { city: 0.08, town: 0.03, village: 0.015, suburb: 0.012, hamlet: 0.006, airport: 0.02, water: 0.01, park: 0.006 };

type Result = { id: string; label: string; subtitle?: string; lat: number; lng: number; bbox?: [number, number, number, number]; kind: string; source: string };

/** Place search for `VeitMapSearch` and everything else that takes a `VeitPlaceSearch` of `@veit/map/search`. */
export const createRegionPlaceSearch =
  (services: Pick<MapServices, 'search'>) =>
  async (query: string, context: { near?: { lat: number; lng: number } | null; limit?: number } = {}): Promise<Result[]> =>
    (await services.search({ text: query, near: context.near, limit: context.limit })).map(({ id, kind, name, context: subtitle, lng, lat }) => {
      const half = EXTENT[kind];
      const width = half ? half / Math.cos((lat * Math.PI) / 180) : 0;
      return { id, label: name, ...(subtitle ? { subtitle } : {}), lng, lat, ...(half ? { bbox: [lng - width, lat - half, lng + width, lat + half] as Result['bbox'] } : {}), kind, source: 'regions' };
    });

type Point = readonly [number, number] | { lng: number; lat: number };

/** Router for `planRoundTrip` of `@veit/map/routing`; without a route it draws the air line. */
export const createRegionTripRouter = (services: Pick<MapServices, 'route'>, mode: RouteMode = 'car') => ({
  route: async (points: readonly Point[]) => {
    try {
      const { coordinates, distanceMeters, durationSeconds } = await services.route(points.map((p) => ('lng' in p ? [p.lng, p.lat] : [p[0], p[1]])), mode);
      return { coordinates: coordinates.map(([lng, lat]): [number, number] => [lng, lat]), distanceMeters, durationSeconds };
    } catch {
      return null;
    }
  },
});
