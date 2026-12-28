import type { FastifyInstance, FastifyRequest } from 'fastify';
import { open, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { RegionListItem } from '@veit/region-data';
import { CHUNK_BYTES, placesFile, readState, regionFile, regionFiles, type RegionState } from './store.js';
import { regionName } from './tree.js';

export type MapRegionsRouteOptions = {
  dir: string;
  prefix?: string;
  /** Who may download; throws (or sends) otherwise. The list is a lot of data, so it is guarded as well. */
  authorize: (request: FastifyRequest) => void | Promise<void>;
};


/**
 * - `GET <prefix>/map-regions?locale=de`: the tree with names in that language
 * - `GET <prefix>/map-regions/:file.json`: size and checksums of the parts
 * - `GET <prefix>/map-regions/:file/:part`: one part (`CHUNK_BYTES`), never changes
 */
export function registerMapRegions(app: FastifyInstance, { dir, prefix = '', authorize }: MapRegionsRouteOptions): void {
  let cached: { mtime: number; state: RegionState; lists: Map<string, RegionListItem[]> } | null = null;

  let names: Set<string> | null = null;
  async function current() {
    const mtime = await stat(join(dir, 'state.json')).then((s) => s.mtimeMs, () => 0);
    if (cached?.mtime !== mtime) {
      names = null;
      cached = { mtime, state: await readState(dir), lists: new Map() };
    }
    return cached;
  }

  app.get<{ Querystring: { locale?: string } }>(`${prefix}/map-regions`, async (request, reply) => {
    await authorize(request);
    const now = await current();
    const locale = String(request.query.locale ?? 'en').slice(0, 20);
    const etag = `"${now.mtime}-${encodeURIComponent(locale)}"`;
    reply.header('cache-control', 'private, no-cache').header('etag', etag);
    if (request.headers['if-none-match'] === etag) return reply.code(304).send();
    let list = now.lists.get(locale);
    if (!list) {
      list = now.state.tree.map(({ id, parent, name, iso, area }) => {
        const files = regionFiles(now.state, { id, area });
        return {
          id,
          parent,
          name: regionName({ name, iso }, locale),
          ...(area ? { area } : {}),
          ...(files ? { build: { version: now.state.builds[id]!.version, bytes: files.reduce((sum, file) => sum + file.bytes, 0), files } } : {}),
        };
      });
      if (now.lists.size < 60) now.lists.set(locale, list);
    }
    return list;
  });

  /** Only names that belong to a known region, never a path from the request. */
  async function known(file: string): Promise<string | null> {
    const { state } = await current();
    names ??= new Set([
      ...Object.entries(state.builds).flatMap(([id, build]) => [regionFile(id, build.version), placesFile(id, build.version)]),
      ...Object.values(state.segments).flatMap((segment) => segment.file ?? []),
      ...state.old.map((entry) => entry.file),
    ]);
    return names.has(file) ? join(dir, file) : null;
  }

  app.get<{ Params: { file: string } }>(`${prefix}/map-regions/:file.json`, async (request, reply) => {
    await authorize(request);
    const path = await known(request.params.file);
    if (!path) return reply.code(404).send({ error: 'not_found', code: 'not_found' });
    return reply.type('application/json').header('cache-control', 'private, max-age=31536000, immutable').send(await readFile(`${path}.json`));
  });

  app.get<{ Params: { file: string; part: string } }>(`${prefix}/map-regions/:file/:part`, async (request, reply) => {
    await authorize(request);
    const path = await known(request.params.file);
    const part = /^\d{1,6}$/.test(request.params.part) ? Number(request.params.part) : -1;
    const handle = path && part >= 0 ? await open(path).catch(() => null) : null;
    if (!handle) return reply.code(404).send({ error: 'not_found', code: 'not_found' });
    const start = part * CHUNK_BYTES;
    const { size } = await handle.stat();
    if (start >= size) {
      await handle.close();
      return reply.code(404).send({ error: 'not_found', code: 'not_found' });
    }
    const end = Math.min(size, start + CHUNK_BYTES);
    return reply
      .type('application/octet-stream')
      .header('content-length', end - start)
      // Already compressed, and not kept twice: the client stores the part itself.
      .header('cache-control', 'private, no-store, no-transform')
      .send(handle.createReadStream({ start, end: end - 1 }));
  });
}
