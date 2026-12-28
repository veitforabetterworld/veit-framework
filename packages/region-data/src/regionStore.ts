import { fileKind, WORLD_REGION, type RegionFile, type RegionListItem } from './regions.js';

/** Where a platform keeps the files. Parts of a file are written in order, each exactly once. */
export type RegionFiles = {
  readIndex(): Promise<string | null>;
  writeIndex(text: string): Promise<void>;
  writePart(file: string, part: number, bytes: Uint8Array<ArrayBuffer>, chunkBytes: number): Promise<void>;
  /** A piece of a finished file; shorter at its end. */
  read(file: string, chunkBytes: number, offset: number, length: number): Promise<Uint8Array<ArrayBuffer>>;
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

type RegionVersion = { version: string; files: RegionFile[] };
export type RegionLoad = RegionVersion & {
  wait: RegionWait | null;
  /** Mobile data is allowed for this download. */
  metered: boolean;
};

export type LocalRegion = {
  id: string;
  name: string;
  area?: [number, number][][];
  ready?: RegionVersion;
  load?: RegionLoad;
};

/** File on the device, whole when `parts * chunkBytes` reaches `bytes`. Neighbouring regions share some. */
export type LocalFile = { bytes: number; parts: number; chunkBytes: number };

export type RegionSnapshot = { opened: boolean; regions: readonly LocalRegion[]; files: Readonly<Record<string, LocalFile>> };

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

const wholeFile = (file: LocalFile | undefined): boolean => !!file && file.chunkBytes > 0 && file.parts * file.chunkBytes >= file.bytes;
const loadedBytes = (file: LocalFile | undefined): number => (file ? Math.min(file.bytes, file.parts * file.chunkBytes) : 0);

/** Bytes of a download that are on the device, and of all of it. */
export function regionBytes({ files }: RegionSnapshot, load: Pick<RegionVersion, 'files'>): { loaded: number; total: number } {
  return {
    loaded: load.files.reduce((sum, { file }) => sum + loadedBytes(files[file]), 0),
    total: load.files.reduce((sum, { file, bytes }) => sum + (files[file]?.bytes ?? bytes), 0),
  };
}

/** Whether the server offers something for the region that is not on the device. */
export const regionOutdated = (region: LocalRegion, build: RegionListItem['build']): boolean =>
  !!region.ready && !!build && build.files.some(({ file }) => !region.ready!.files.some((own) => own.file === file));

/** Space that stays free on the device. */
const RESERVE_BYTES = 300e6;
const RETRY_MS = 15_000;

type Index = { regions: LocalRegion[]; files: Record<string, LocalFile> };

/**
 * Regions on this device: downloads one after the other, in checked parts, and goes on after an interruption where it
 * stopped. An update is loaded next to the old files, which stay in use until everything new is complete.
 */
export function createRegionStore({ files, api, retryMs = RETRY_MS }: { files: RegionFiles; api: RegionApi; retryMs?: number }) {
  const regions = new Map<string, LocalRegion>();
  let device: Record<string, LocalFile> = {};
  const manifests = new Map<string, RegionManifest>();
  const listeners = new Set<() => void>();
  let snapshot: RegionSnapshot = { opened: false, regions: [], files: {} };
  let opening: Promise<void> | null = null;
  let running: { id: string; abort: AbortController; ended: Promise<void> } | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let saving = Promise.resolve();

  function changed(): void {
    snapshot = { opened: snapshot.opened, regions: [...regions.values()], files: device };
    for (const listener of listeners) listener();
  }

  /** Writes one after the other, so an older state never lands on top of a newer one. */
  function save(): Promise<void> {
    const text = () => JSON.stringify({ regions: [...regions.values()], files: device } satisfies Index);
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

  /** Removes files no region uses any more. Only while nothing is written. */
  async function tidy(): Promise<void> {
    const used = new Set([...regions.values()].flatMap(({ ready, load }) => [...(ready?.files ?? []), ...(load?.files ?? [])]).map(({ file }) => file));
    const gone = Object.keys(device).filter((file) => !used.has(file));
    device = Object.fromEntries(Object.entries(device).filter(([file]) => used.has(file)));
    changed();
    await save();
    for (const file of gone) await files.remove(file);
  }

  /** Reads what is on the device and goes on with open downloads. Safe to call again. */
  function open(): Promise<void> {
    opening ??= (async () => {
      const index = JSON.parse((await files.readIndex()) ?? '{}') as Partial<Index>;
      for (const region of index.regions ?? []) regions.set(region.id, region);
      device = index.files ?? {};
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
    const { version, files: wanted } = regions.get(id)!.load!;
    const { loaded, total } = regionBytes(snapshot, { files: wanted });
    const free = await files.freeBytes();
    if (free !== null && free - RESERVE_BYTES < total - loaded) throw new NoSpace();
    for (const { file } of wanted) {
      if (!wholeFile(device[file])) await loadFile(id, file, signal);
      if (signal.aborted) return;
    }
    put(id, { ready: { version, files: wanted }, load: undefined });
    await tidy();
  }

  async function loadFile(id: string, file: string, signal: AbortSignal): Promise<void> {
    const manifest = manifests.get(file) ?? (await api.manifest(file));
    manifests.set(file, manifest);
    if (signal.aborted) return;
    const { bytes, chunkBytes, sha256 } = manifest;
    for (let part = device[file]?.parts ?? 0; part < sha256.length; part++) {
      if (!regions.get(id)?.load?.metered && (await files.metered())) throw new Metered();
      const data = await loadPart(file, part, sha256[part]!, signal);
      if (signal.aborted) return;
      await files.writePart(file, part, data, chunkBytes);
      // Counts even when stopped meanwhile: the part is written.
      device = { ...device, [file]: { bytes, chunkBytes, parts: part + 1 } };
      changed();
      await save();
      if (signal.aborted) return;
    }
    manifests.delete(file);
  }

  async function loadPart(file: string, part: number, sha256: string, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    for (let attempt = 0; ; attempt++) {
      const bytes = await api.part(file, part, signal);
      if ((await files.sha256(bytes)) === sha256) return bytes;
      if (attempt === 2) throw new Error('checksum');
    }
  }

  async function enqueue({ id, name, area, build }: RegionListItem, metered: boolean): Promise<void> {
    if (!build) return;
    const known = regions.get(id);
    const same = (own?: RegionVersion) => !!own && own.files.map(({ file }) => file).join() === build.files.map(({ file }) => file).join();
    if (same(known?.load) || (same(known?.ready) && !known?.load)) return;
    await stop(id);
    regions.set(id, { ...regions.get(id), id, name, area, load: { version: build.version, files: build.files, wait: null, metered } });
  }

  /** Returns once nothing is written any more. */
  async function stop(id: string): Promise<void> {
    if (running?.id !== id) return;
    running.abort.abort();
    await running.ended;
  }

  /** Tidies up while no download is running; one that is interrupted for it goes on afterwards. */
  async function settle(): Promise<void> {
    if (running) await stop(running.id);
    await tidy();
    void work();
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
    /** Reads from a finished file. */
    read(file: string): (offset: number, length: number) => Promise<Uint8Array<ArrayBuffer>> {
      return (offset, length) => files.read(file, device[file]!.chunkBytes, offset, length);
    },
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
      if (!regions.has(id)) return;
      put(id, { load: undefined, ...(what === 'all' ? { ready: undefined } : {}) });
      // The overview is only useful next to a region.
      if (regions.size === 1 && regions.has(WORLD_REGION)) {
        await stop(WORLD_REGION);
        regions.delete(WORLD_REGION);
      }
      await settle();
    },
  };
}

/** Finished files of one kind, e.g. all routing tiles on the device, the newest of each name. */
export function readyFiles({ regions }: RegionSnapshot, kind: ReturnType<typeof fileKind>): string[] {
  return [...new Set(regions.flatMap((region) => region.ready?.files ?? []).map(({ file }) => file))].filter((file) => fileKind(file) === kind).sort();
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
