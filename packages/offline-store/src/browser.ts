import type { OfflineStore } from './store';

const TABLE = 'items';

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexeddb')); // i18n-ignore: nur intern
  });
}

/**
 * Store in IndexedDB, one database per name. The connection is opened on first use, closed when another tab wants to
 * delete the database, and opened again afterwards (Safari also drops it while the page is in the background).
 */
export function createIndexedDbStore(name: string): OfflineStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => {
    if (opened) return opened;
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
    const current = done(request).then((db) => {
      const forget = () => {
        if (opened === current) opened = null;
      };
      db.onclose = forget;
      db.onversionchange = () => {
        db.close();
        forget();
      };
      return db;
    });
    current.catch(() => {
      if (opened === current) opened = null;
    });
    opened = current;
    return current;
  };
  const run = async <T>(mode: IDBTransactionMode, action: (table: IDBObjectStore) => IDBRequest<T>, retry = true): Promise<T> => {
    const db = await open();
    try {
      return await done(action(db.transaction(TABLE, mode).objectStore(TABLE)));
    } catch (error) {
      if (!retry || (error as DOMException | null)?.name !== 'InvalidStateError') throw error;
      opened = null;
      return run(mode, action, false);
    }
  };
  return {
    get: async (key) => ((await run('readonly', (table) => table.get(key))) as string | undefined) ?? null,
    set: async (key, value) => void (await run('readwrite', (table) => table.put(value, key))),
    delete: async (key) => void (await run('readwrite', (table) => table.delete(key))),
    keys: async (prefix = '') =>
      (await run('readonly', (table) => table.getAllKeys(prefix === '' ? undefined : IDBKeyRange.bound(prefix, `${prefix}\uffff`)))) as string[],
    clear: async () => void (await run('readwrite', (table) => table.clear())),
  };
}
