/**
 * Key-value store on the device, one per person. Values are strings (see `encodeOffline`), so the browser and the app
 * keep exactly the same bytes. Implementations: './browser' (IndexedDB), './sqlite' (Expo), `createMemoryStore` (tests).
 */
export interface OfflineStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** All keys that start with `prefix`. */
  keys(prefix?: string): Promise<string[]>;
  /** Removes everything of this person, e.g. on sign-out. */
  clear(): Promise<void>;
}

export function createMemoryStore(): OfflineStore {
  const items = new Map<string, string>();
  return {
    get: async (key) => items.get(key) ?? null,
    set: async (key, value) => void items.set(key, value),
    delete: async (key) => void items.delete(key),
    keys: async (prefix = '') => [...items.keys()].filter((key) => key.startsWith(prefix)),
    clear: async () => items.clear(),
  };
}
