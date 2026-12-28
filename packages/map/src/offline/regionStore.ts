import { WORLD_REGION, type RegionListItem } from './regions.js';

/** Where a platform keeps the files. Parts of a file are written in order, each exactly once. */
export type RegionFiles = {
  readIndex(): Promise<string | null>;
  writeIndex(text: string): Promise<void>;
  writePart(file: string, part: number, bytes: Uint8Array<ArrayBuffer>, chunkBytes: number): Promise<void>;
  remove(file: string): Promise<void>;
  /** Null when the platform does not say. */
  freeBytes(): Promise<number | null>;
  sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
  /** Mobile data: downloads wait until the person agrees. */
  metered(): Promise<boolean>;
};

export type RegionManifest = { bytes: number; chunkBytes: number; sha256: string[] };

export type RegionApi = {
  list(): Promise<RegionListItem[]>;
  manifest(file: string): Promise<RegionManifest>;
  part(file: string, part: number, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>>;
};

/** Why a download is not running: stopped by the person, mobile data, no connection, no space, or something else. */
export type RegionWait = 'paused' | 'metered' | 'offline' | 'space' | 'failed';

export type RegionLoad = {
  version: string;
  file: string;
  bytes: number;
  /** Parts that are on the device. */
  parts: number;
  chunkBytes: number;
  wait: RegionWait | null;
  /** Mobile data is allowed for this download. */
  metered: boolean;
};

export type LocalRegion = {
  id: string;
  name: string;
  area?: [number, number][][];
  ready?: { version: string; file: string; bytes: number; chunkBytes: number };
  load?: RegionLoad;
};

export type RegionSnapshot = { opened: boolean; regions: readonly LocalRegion[] };

export type RegionStore = ReturnType<typeof createRegionStore>;

export class RegionRequestError extends Error {
  constructor(readonly status: number) {
    super(`region: ${status}`);
  }
}

/** Client of the routes of `@veit/map-regions`. `fetch` adds what signs the person in. */
export function createRegionApi(base: string, request: (url: string, init: { signal?: AbortSignal }) => Promise<Response>, locale: () => string): RegionApi {
  const get = async (path: string, signal?: AbortSignal) => {
    const response = await request(`${base}/map-regions${path}`, { signal });
    if (!response.ok) throw new RegionRequestError(response.status);
    return response;
  };
  return {
    list: async () => (await get(`?locale=${encodeURIComponent(locale())}`)).json() as Promise<RegionListItem[]>,
    manifest: async (file) => (await get(`/${encodeURIComponent(file)}.json`)).json() as Promise<RegionManifest>,
    part: async (file, part, signal) => new Uint8Array(await (await get(`/${encodeURIComponent(file)}/${part}`, signal)).arrayBuffer()),
  };
}

export const regionFileName = (id: string, version: string) => `${id.replaceAll('/', '~')}-${version}.pmtiles`;

/** Space that stays free on the device. */
const RESERVE_BYTES = 300e6;
const RETRY_MS = 15_000;

/**
 * Regions on this device: downloads one after the other, in checked parts, and goes on after an interruption where it
 * stopped. An update is loaded next to the old file, which stays in use until the new one is complete.
 */
export function createRegionStore({ files, api, retryMs = RETRY_MS }: { files: RegionFiles; api: RegionApi; retryMs?: number }) {
  const regions = new Map<string, LocalRegion>();
  const manifests = new Map<string, RegionManifest>();
  const listeners = new Set<() => void>();
  let snapshot: RegionSnapshot = { opened: false, regions: [] };
  let opening: Promise<void> | null = null;
  let running: { id: string; abort: AbortController; ended: Promise<void> } | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let saving = Promise.resolve();

  function changed(): void {
    snapshot = { opened: snapshot.opened, regions: [...regions.values()] };
    for (const listener of listeners) listener();
  }

  /** Writes one after the other, so an older state never lands on top of a newer one. */
  function save(): Promise<void> {
    const text = () => JSON.stringify([...regions.values()]);
    saving = saving.catch(() => undefined).then(() => files.writeIndex(text()));
    return saving;
  }

  function put(id: string, patch: Partial<LocalRegion>): void {
    const next = { ...regions.get(id)!, ...patch };
    if (!next.ready && !next.load) regions.delete(id);
    else regions.set(id, next);
    changed();
  }

  function wait(id: string, reason: RegionWait | null): void {
    const load = regions.get(id)?.load;
    if (load) put(id, { load: { ...load, wait: reason } });
  }

  /** Reads what is on the device and goes on with open downloads. Safe to call again. */
  function open(): Promise<void> {
    opening ??= (async () => {
      const text = await files.readIndex();
      for (const region of JSON.parse(text ?? '[]') as LocalRegion[]) regions.set(region.id, region);
      snapshot = { ...snapshot, opened: true };
      changed();
      wake();
    })().catch((error: unknown) => {
      opening = null;
      throw error;
    });
    return opening;
  }

  /** Goes on with everything that only waited for the connection, e.g. when the device is online again. */
  function wake(): void {
    clearTimeout(retry);
    for (const { id, load } of regions.values()) if (load && (load.wait === 'offline' || load.wait === 'metered')) wait(id, null);
    void work();
  }

  async function work(): Promise<void> {
    if (running) return;
    const next = [...regions.values()].find((region) => region.load && !region.load.wait);
    if (!next) return;
    const { id } = next;
    const abort = new AbortController();
    let end: () => void = () => undefined;
    running = { id, abort, ended: new Promise((resolve) => (end = resolve)) };
    try {
      await loadRegion(id, abort.signal);
    } catch (error) {
      if (!abort.signal.aborted) {
        const reason = reasonOf(error);
        wait(id, reason);
        if (reason === 'offline') {
          clearTimeout(retry);
          retry = setTimeout(wake, retryMs);
        }
      }
    } finally {
      running = null;
      end();
    }
    await save().catch(() => undefined);
    void work();
  }

  async function loadRegion(id: string, signal: AbortSignal): Promise<void> {
    const load = () => regions.get(id)?.load;
    const start = load()!;
    const { file } = start;
    let manifest = manifests.get(file);
    if (!manifest) {
      manifest = await api.manifest(file);
      manifests.set(file, manifest);
      if (signal.aborted) return;
      put(id, { load: { ...load()!, bytes: manifest.bytes, chunkBytes: manifest.chunkBytes } });
    }
    const free = await files.freeBytes();
    if (free !== null && free - RESERVE_BYTES < manifest.bytes - start.parts * manifest.chunkBytes) throw new NoSpace();
    for (let part = start.parts; part < manifest.sha256.length; part++) {
      if (!load()?.metered && (await files.metered())) throw new Metered();
      const bytes = await loadPart(file, part, manifest.sha256[part]!, signal);
      if (signal.aborted) return;
      await files.writePart(file, part, bytes, manifest.chunkBytes);
      // Stopped or deleted while writing.
      if (signal.aborted) return;
      put(id, { load: { ...load()!, parts: part + 1 } });
      await save();
    }
    const old = regions.get(id)?.ready;
    put(id, { ready: { version: start.version, file, bytes: manifest.bytes, chunkBytes: manifest.chunkBytes }, load: undefined });
    manifests.delete(file);
    await save();
    if (old && old.file !== file) await files.remove(old.file);
  }

  async function loadPart(file: string, part: number, sha256: string, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    for (let attempt = 0; ; attempt++) {
      const bytes = await api.part(file, part, signal);
      if ((await files.sha256(bytes)) === sha256) return bytes;
      if (attempt === 2) throw new Error('checksum');
    }
  }

  async function enqueue(item: RegionListItem, metered: boolean): Promise<void> {
    const { id, name, area, build } = item;
    if (!build) return;
    const known = regions.get(id);
    if (known?.ready?.version === build.version || known?.load?.version === build.version) return;
    if (known?.load) {
      await stop(id);
      await files.remove(known.load.file);
    }
    regions.set(id, {
      ...regions.get(id),
      id,
      name,
      area,
      load: { version: build.version, file: regionFileName(id, build.version), bytes: build.bytes, parts: 0, chunkBytes: 0, wait: null, metered },
    });
  }

  /** Returns once nothing is written any more. */
  async function stop(id: string): Promise<void> {
    if (running?.id !== id) return;
    running.abort.abort();
    await running.ended;
  }

  return {
    get: () => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open,
    wake,
    list: () => api.list(),
    metered: () => files.metered(),
    /** Downloads (or updates) regions; the overview of the world comes along. */
    async download(items: readonly RegionListItem[], list: readonly RegionListItem[], options: { metered?: boolean } = {}): Promise<void> {
      await open();
      const metered = options.metered ?? false;
      const world = list.find((region) => region.id === WORLD_REGION);
      if (world) await enqueue(world, metered);
      for (const item of items) await enqueue(item, metered);
      changed();
      await save();
      void work();
    },
    async pause(id: string): Promise<void> {
      wait(id, 'paused');
      await stop(id);
      await save();
    },
    async resume(id: string, options: { metered?: boolean } = {}): Promise<void> {
      const load = regions.get(id)?.load;
      if (!load) return;
      put(id, { load: { ...load, wait: null, metered: load.metered || (options.metered ?? false) } });
      await save();
      void work();
    },
    /** Deletes the region, or only the running update of one that is there. */
    async remove(id: string, what: 'all' | 'load' = 'all'): Promise<void> {
      await stop(id);
      const region = regions.get(id);
      if (!region) return;
      const gone = [region.load?.file, ...(what === 'all' ? [region.ready?.file] : [])].filter((file) => file !== undefined);
      put(id, { load: undefined, ...(what === 'all' ? { ready: undefined } : {}) });
      // The overview is only useful next to a region.
      const world = regions.get(WORLD_REGION);
      if (world && regions.size === 1) {
        await stop(WORLD_REGION);
        const last = regions.get(WORLD_REGION);
        gone.push(...[last?.load?.file, last?.ready?.file].filter((file) => file !== undefined));
        regions.delete(WORLD_REGION);
        changed();
      }
      await save();
      for (const file of gone) await files.remove(file);
    },
  };
}

class NoSpace extends Error {}
class Metered extends Error {}

function reasonOf(error: unknown): RegionWait {
  if (error instanceof NoSpace || (error as { name?: string } | null)?.name === 'QuotaExceededError') return 'space';
  if (error instanceof Metered) return 'metered';
  if (error instanceof RegionRequestError) return error.status === 429 || error.status >= 502 ? 'offline' : 'failed';
  // `fetch` fails with a TypeError without a connection; everything from the storage is an error of its own.
  return error instanceof TypeError ? 'offline' : 'failed';
}

/** Share that is loaded, 0 to 1. */
export function regionProgress(load: RegionLoad): number {
  return load.bytes === 0 ? 0 : Math.min(1, (load.parts * load.chunkBytes) / load.bytes);
}
