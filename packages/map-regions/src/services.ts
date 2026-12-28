import type { FastifyInstance, FastifyRequest } from 'fastify';
import { open, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { errorParts, type RouteMode } from '@veit/brouter';
import { createNodeRouter } from '@veit/brouter/node';
import { createRegionServices, type MapServices, type RegionSource, type RoutePoint } from '@veit/region-data';
import { fileReader } from './read.js';
import { placesFile, readState, regionFile } from './store.js';

/** Search, surroundings and routes over everything that is built in `dir`. */
export function createServerServices(dir: string): MapServices & { close(): Promise<void> } {
  const router = createNodeRouter();
  const handles = new Map<string, Promise<FileHandle>>();
  let cached: { mtime: number; regions: RegionSource[]; towns: string | null; segments: Record<string, string> } | null = null;

  /** Opens on the first read and closes what was not used for long. */
  const source = (file: string) => ({
    file,
    read: async (offset: number, length: number) => {
      let handle = handles.get(file);
      if (handle) handles.delete(file);
      else {
        handle = open(join(dir, file));
        handle.catch(() => handles.delete(file));
      }
      handles.set(file, handle);
      if (handles.size > 64) {
        const [oldest, unused] = handles.entries().next().value!;
        handles.delete(oldest);
        // A read that is still running ends first.
        setTimeout(() => void unused.then((one) => one.close(), () => undefined), 30_000).unref();
      }
      return fileReader(await handle)(offset, length);
    },
  });

  async function current() {
    const mtime = await stat(join(dir, 'state.json')).then((s) => s.mtimeMs, () => 0);
    if (cached?.mtime !== mtime) {
      const { tree, builds, segments, towns } = await readState(dir);
      cached = {
        mtime,
        regions: tree.flatMap(({ id, area }) => {
          const build = builds[id];
          if (!area || !build) return [];
          return [{ area, map: source(regionFile(id, build.version)), places: build.places === undefined ? undefined : source(placesFile(id, build.version)) }];
        }),
        towns: towns?.file ?? null,
        segments: Object.fromEntries(Object.entries(segments).flatMap(([name, { file }]) => (file ? [[name, join(dir, file)]] : []))),
      };
    }
    return cached;
  }

  const services = createRegionServices({
    regions: async () => (await current()).regions,
    towns: async () => {
      const { towns } = await current();
      return towns ? source(towns) : null;
    },
    router: async (points, mode) => router.route({ points, mode, segments: (await current()).segments }),
  });
  return { ...services, close: () => router.close() };
}

export type MapServicesRouteOptions = {
  services: MapServices;
  prefix?: string;
  /** Who may ask, and how often; throws (or sends) otherwise. */
  authorize: (request: FastifyRequest, service: 'places' | 'surroundings' | 'route') => void | Promise<void>;
};

const number = { type: 'number' } as const;
const MODES: readonly RouteMode[] = ['car', 'bike', 'foot'];
const MAX_POINTS = 60;

/**
 * For devices that do not have the region:
 * - `GET <prefix>/map-services/places?q=&lng=&lat=&limit=`
 * - `GET <prefix>/map-services/surroundings?lng=&lat=&meters=`
 * - `GET <prefix>/map-services/route?points=lng,lat;lng,lat&mode=car`
 */
export function registerMapServices(app: FastifyInstance, { services, prefix = '', authorize }: MapServicesRouteOptions): void {
  const path = `${prefix}/map-services`;

  app.get<{ Querystring: { q: string; lng?: number; lat?: number; limit?: number } }>(
    `${path}/places`,
    { schema: { querystring: { type: 'object', required: ['q'], properties: { q: { type: 'string', maxLength: 200 }, lng: number, lat: number, limit: { type: 'integer', minimum: 1, maximum: 20 } } } } },
    async (request) => {
      await authorize(request, 'places');
      const { q, lng, lat, limit } = request.query;
      return { places: await services.search({ text: q, near: lng !== undefined && lat !== undefined ? { lng, lat } : null, limit }) };
    },
  );

  app.get<{ Querystring: { lng: number; lat: number; meters: number } }>(
    `${path}/surroundings`,
    { schema: { querystring: { type: 'object', required: ['lng', 'lat', 'meters'], properties: { lng: number, lat: number, meters: { type: 'number', minimum: 1, maximum: 300 } } } } },
    async (request) => {
      await authorize(request, 'surroundings');
      const { lng, lat, meters } = request.query;
      return { features: await services.surroundings({ lng, lat }, meters) };
    },
  );

  app.get<{ Querystring: { points: string; mode: RouteMode } }>(
    `${path}/route`,
    { schema: { querystring: { type: 'object', required: ['points', 'mode'], properties: { points: { type: 'string', maxLength: 3000, pattern: '^-?[\\d.]+,-?[\\d.]+(;-?[\\d.]+,-?[\\d.]+)+$' }, mode: { enum: MODES } } } } },
    async (request, reply) => {
      await authorize(request, 'route');
      const points = request.query.points.split(';').map((point) => point.split(',').map(Number)) as unknown as RoutePoint[];
      if (points.length > MAX_POINTS || points.some(([lng, lat]) => !(Math.abs(lng) <= 180 && Math.abs(lat) <= 85))) return reply.code(400).send({ error: 'bad_request', code: 'bad_request' });
      try {
        return await services.route(points, request.query.mode);
      } catch (error) {
        const parts = errorParts(error);
        if (parts.code === 'failed') request.log.error(error);
        return reply.code(parts.code === 'busy' ? 503 : 422).send({ route_error: parts });
      }
    },
  );
}
