import { fileKind } from './regions.js';
import type { RegionFiles } from './regionStore.js';

const PARTS = 'parts';
const INDEX = 'index';

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexeddb'));
  });
}

/** Resolves once the data is on the disk, not just accepted. */
function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('indexeddb'));
  });
}

/** Where the routing tiles go: its engine needs them in a place of its own (`createBrowserRouter`). */
export type RoutingFiles = { write(file: string, offset: number, bytes: Uint8Array<ArrayBuffer>): Promise<void>; remove(file: string): Promise<void> };

/**
 * Files in IndexedDB, one blob per part: works in every browser, also in the installed web app on the iPhone, and a
 * read only loads the bytes it needs.
 */
export function createBrowserRegionFiles(routing: RoutingFiles, name = 'veit-map-regions'): RegionFiles {
  let opened: Promise<IDBDatabase> | null = null;
  const blobs = new Map<string, Blob>();

  function open(): Promise<IDBDatabase> {
    if (opened) return opened;
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(PARTS);
      request.result.createObjectStore(INDEX);
    };
    opened = done(request).then((db) => {
      const forget = () => {
        opened = null;
        blobs.clear();
      };
      db.onclose = forget;
      db.onversionchange = () => {
        db.close();
        forget();
      };
      return db;
    });
    opened.catch(() => (opened = null));
    return opened;
  }

  async function write(table: string, action: (store: IDBObjectStore) => void): Promise<void> {
    const transaction = (await open()).transaction(table, 'readwrite');
    const finished = committed(transaction);
    action(transaction.objectStore(table));
    await finished;
  }

  const partKey = (file: string, part: number) => [file, part];

  async function partBlob(file: string, part: number): Promise<Blob> {
    const key = `${file}/${part}`;
    const known = blobs.get(key);
    if (known) return known;
    const store = (await open()).transaction(PARTS).objectStore(PARTS);
    const blob = (await done(store.get(partKey(file, part)))) as Blob | undefined;
    if (!blob) throw new Error(`part ${key}`);
    if (blobs.size > 500) blobs.clear();
    blobs.set(key, blob);
    return blob;
  }

  return {
    readIndex: async () => ((await done((await open()).transaction(INDEX).objectStore(INDEX).get(INDEX))) as string | undefined) ?? null,
    writeIndex: (text) => write(INDEX, (store) => store.put(text, INDEX)),
    writePart: (file, part, bytes, chunkBytes) =>
      fileKind(file) === 'rd5' ? routing.write(file, part * chunkBytes, bytes) : write(PARTS, (store) => store.put(new Blob([bytes]), partKey(file, part))),
    remove: async (file) => {
      if (fileKind(file) === 'rd5') return routing.remove(file);
      for (const key of blobs.keys()) if (key.startsWith(`${file}/`)) blobs.delete(key);
      await write(PARTS, (store) => store.delete(IDBKeyRange.bound([file, 0], [file, Infinity])));
    },
    freeBytes: async () => {
      const { quota, usage } = (await navigator.storage?.estimate?.()) ?? {};
      return quota === undefined ? null : quota - (usage ?? 0);
    },
    sha256: async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join(''),
    metered: async () => {
      const connection = (navigator as { connection?: { type?: string; saveData?: boolean } }).connection;
      return connection?.type === 'cellular' || connection?.saveData === true;
    },
    read: async (file, chunkBytes, offset, length) => {
      const first = Math.floor(offset / chunkBytes);
      const last = Math.floor((offset + length - 1) / chunkBytes);
      const slices: Blob[] = [];
      for (let part = first; part <= last; part++) {
        const start = part * chunkBytes;
        slices.push((await partBlob(file, part)).slice(Math.max(0, offset - start), offset + length - start));
      }
      return new Uint8Array(await new Blob(slices).arrayBuffer());
    },
  };
}
