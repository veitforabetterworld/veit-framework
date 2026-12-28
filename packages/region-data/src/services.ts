import { errorParts, RouteError, type OfflineRoute, type RouteJob, type RouteMode, type RoutePoint } from '@veit/brouter';
import { featuresNear, type NearbyFeature } from './nearby.js';
import { openPlaceIndex, type PlaceIndex, type ReadBytes } from './placeIndex.js';
import { regionContains, regionTouches, type LngLat, type RegionListItem } from './regions.js';
import { mergePlaces, searchPlaces, type FoundPlace, type PlaceQuery } from './search.js';
import { words } from './text.js';
import { openTiles, type RegionTiles } from './tiles.js';

/** Everything the map can answer besides drawing. The same on the device and on the server. */
export type MapServices = {
  search(query: PlaceQuery): Promise<FoundPlace[]>;
  /** Roads and buildings around a point; null when there is no data for the place. */
  surroundings(at: { lat: number; lng: number }, meters: number): Promise<NearbyFeature[] | null>;
  /** Throws `RouteError`. */
  route(points: readonly RoutePoint[], mode: RouteMode): Promise<OfflineRoute>;
};

type Source = { file: string; read: ReadBytes };
export type RegionSource = Pick<RegionListItem, 'area'> & { map?: Source; places?: Source };

export type RegionServicesOptions = {
  regions(): readonly RegionSource[] | Promise<readonly RegionSource[]>;
  /** Towns of all regions. With it only regions that can matter are searched, else all of them. */
  towns?(): Promise<Source | null>;
  router(points: readonly RoutePoint[], mode: RouteMode): Promise<OfflineRoute>;
};

const MAX_OPEN = 24;
const MAX_SEARCHED = 8;

/** Keeps what was opened last. */
function kept<T>(open: (source: Source) => Promise<T>): (source: Source) => Promise<T> {
  const all = new Map<string, Promise<T>>();
  return (source) => {
    let known = all.get(source.file);
    if (known) all.delete(source.file);
    else {
      known = open(source);
      known.catch(() => all.delete(source.file));
    }
    all.set(source.file, known);
    if (all.size > MAX_OPEN) all.delete(all.keys().next().value!);
    return known;
  };
}

export function createRegionServices({ regions, towns, router }: RegionServicesOptions): MapServices {
  const index = kept<PlaceIndex>(({ read }) => openPlaceIndex(read));
  const tiles = kept<RegionTiles>(async ({ file, read }) => openTiles(file, read));

  /** Regions around the person and around every town that is named in the query. */
  async function relevant(all: readonly RegionSource[], list: PlaceIndex, { text, near }: PlaceQuery): Promise<RegionSource[]> {
    const chosen = new Set<RegionSource>();
    const add = (at: LngLat, reach: number) => {
      for (const region of all) if (regionTouches(region, [at[0] - reach, at[1] - reach, at[0] + reach, at[1] + reach])) chosen.add(region);
    };
    if (near) add([near.lng, near.lat], 0.2);
    const wanted = words(text);
    const found = await Promise.all([text, ...(wanted.length > 1 ? wanted.filter((word) => word.length > 2) : [])].map((part) => searchPlaces(list, { text: part, near, limit: 4 })));
    for (const town of found.flat().filter((place) => words(place.name).every((word) => wanted.includes(word))).slice(0, 8)) add([town.lng, town.lat], 0.05);
    return [...chosen].slice(0, MAX_SEARCHED);
  }

  return {
    async search(query) {
      if (!words(query.text).length) return [];
      const all = (await regions()).filter((region) => region.places);
      const source = await towns?.();
      const list = source ? await index(source) : null;
      const chosen = list ? await relevant(all, list, query) : all;
      const results = await Promise.all([
        ...(list ? [searchPlaces(list, query)] : []),
        ...chosen.map(async (region) => searchPlaces(await index(region.places!), query)),
      ]);
      return mergePlaces(results, query.limit);
    },

    async surroundings(at, meters) {
      for (const region of await regions()) {
        if (!region.map || !regionContains(region, [at.lng, at.lat])) continue;
        const features = await featuresNear(await tiles(region.map), at, meters);
        if (features) return withRoadTags(features, at, router);
      }
      return null;
    },

    route: router,
  };
}

/** Speed limits are not in the map, only in the routing data: asks for a few meters along the nearest road. */
async function withRoadTags(features: NearbyFeature[], at: { lat: number; lng: number }, router: RegionServicesOptions['router']): Promise<NearbyFeature[]> {
  const scale = Math.cos((at.lat * Math.PI) / 180);
  let nearest: { feature: NearbyFeature; from: RoutePoint; to: RoutePoint } | null = null;
  let least = Infinity;
  for (const feature of features) {
    if (!feature.tags.highway) continue;
    feature.points.forEach((b, i) => {
      const a = feature.points[i - 1];
      if (!a) return;
      const [dx, dy] = [(b.lng - a.lng) * scale, b.lat - a.lat];
      const length = Math.hypot(dx, dy);
      const t = Math.max(0, Math.min(1, (((at.lng - a.lng) * scale * dx + (at.lat - a.lat) * dy) / (length * length || 1))));
      const point = (share: number): RoutePoint => [a.lng + (b.lng - a.lng) * share, a.lat + (b.lat - a.lat) * share];
      const [lng, lat] = point(t);
      const distance = Math.hypot((lng - at.lng) * scale, lat - at.lat);
      if (distance >= least) return;
      least = distance;
      // About 15 m, or the whole piece when it is shorter.
      const step = Math.min(1, 0.00014 / (length || 1));
      nearest = { feature, from: point(t > 0.5 ? t - Math.min(step, t) : t), to: point(t > 0.5 ? t : Math.min(1, t + step)) };
    });
  }
  if (!nearest) return features;
  const { feature, from, to } = nearest as { feature: NearbyFeature; from: RoutePoint; to: RoutePoint };
  const tags = await router([from, to], 'car').then(
    ({ ways }) => ways.find((way) => way.tags.highway)?.tags,
    () => undefined,
  );
  // Another road is closer for cars, e.g. next to a path: then these tags do not belong here.
  if (!tags || (tags.highway !== feature.tags.highway && feature.tags.highway !== 'unclassified')) return features;
  return features.map((one) => (one === feature ? { ...one, tags: { ...one.tags, ...tags } } : one));
}

/** Client of `registerMapServices` of `@veit/map-regions`. `request` adds what signs the person in. */
export function createRemoteServices(base: string, request: (url: string, init: { signal: AbortSignal }) => Promise<Response>): MapServices {
  let running = 0;
  const waiting: Array<() => void> = [];

  async function get<T>(path: string, params: Record<string, string | number | undefined>, timeoutMs: number): Promise<T> {
    // The server computes one route after the other; more at once would only be refused.
    if (running >= 2) await new Promise<void>((resolve) => waiting.push(resolve));
    running++;
    try {
      const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])));
      const response = await request(`${base}/map-services/${path}?${query}`, { signal: AbortSignal.timeout(timeoutMs) });
      const body = (await response.json().catch(() => null)) as (T & { route_error?: { code: RouteError['code']; detail: string; segment?: string } }) | null;
      if (body?.route_error) throw new RouteError(body.route_error.code, body.route_error.detail, body.route_error.segment);
      if (!response.ok || body === null) throw new Error(`map-services: ${response.status}`);
      return body;
    } finally {
      running--;
      waiting.shift()?.();
    }
  }

  return {
    search: async ({ text, near, limit }) => (await get<{ places: FoundPlace[] }>('places', { q: text, lng: near?.lng, lat: near?.lat, limit }, 5000)).places,
    surroundings: async ({ lat, lng }, meters) => (await get<{ features: NearbyFeature[] | null }>('surroundings', { lat, lng, meters }, 15_000)).features,
    route: (points, mode) => get<OfflineRoute>('route', { points: points.map(([lng, lat]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(';'), mode }, 60_000),
  };
}

/** Answers from the device where the region is there, everything else from the server while there is a connection. */
export function createDeviceServices({ local, remote, online }: { local: MapServices; remote: MapServices; online: () => boolean }): MapServices {
  return {
    async search(query) {
      const own = local.search(query);
      const other = online() ? remote.search(query) : Promise.reject(new Error('offline'));
      const [a, b] = await Promise.allSettled([own, other]);
      if (a.status === 'rejected' && b.status === 'rejected') throw a.reason;
      return mergePlaces([a.status === 'fulfilled' ? a.value : [], b.status === 'fulfilled' ? b.value : []], query.limit);
    },
    async surroundings(at, meters) {
      const own = await local.surroundings(at, meters).catch(() => null);
      return own ?? (online() ? remote.surroundings(at, meters) : null);
    },
    async route(points, mode) {
      try {
        return await local.route(points, mode);
      } catch (error) {
        // Nothing to gain from the server: it has the same data and engine.
        if (error instanceof RouteError && (error.code === 'point_off_road' || error.code === 'no_route')) throw error;
        if (!online()) throw error instanceof RouteError ? error : new RouteError('failed', errorParts(error).detail);
        return remote.route(points, mode);
      }
    },
  };
}

export type { OfflineRoute, RouteJob, RouteMode, RoutePoint };
