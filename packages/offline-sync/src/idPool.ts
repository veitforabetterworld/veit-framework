import type { SyncLock } from './lock.js';
import type { SyncStore } from './queue.js';

/**
 * Ids for new objects, reserved on the server while there is a connection. An object created offline so has its final
 * id from the start and nothing has to be renamed later.
 */
export type IdPool<Kind extends string> = {
  /** `count` unused ids. Throws the error of `reserve` if none are left and the server cannot be reached. */
  take(kind: Kind, count?: number): Promise<number[]>;
  /** Fills up what is running low; call it while there is a connection. */
  refill(): Promise<void>;
};

/** What a server hands out at once at most. */
const PER_REQUEST = 1000;

export function createIdPool<Kind extends string>({ store, lock, name, sizes, reserve }: {
  store: () => SyncStore;
  lock: SyncLock;
  /** Distinguishes people on the same device. */
  name: () => string;
  /** How many ids to keep per kind. */
  sizes: Record<Kind, number>;
  reserve: (counts: Partial<Record<Kind, number>>) => Promise<Partial<Record<Kind, number[]>>>;
}): IdPool<Kind> {
  type Pool = Partial<Record<Kind, number[]>>;
  const KEY = 'ids';
  const read = async () => JSON.parse((await store().get(KEY)) ?? '{}') as Pool;
  const locked = <T>(action: () => Promise<T>) => lock(`${name()}/${KEY}`, action);
  const fill = async (pool: Pool, counts: Partial<Record<Kind, number>>) => {
    const kinds = Object.keys(counts) as Kind[];
    // A big import needs more than one request may ask for.
    for (let open = { ...counts }; kinds.some((kind) => open[kind]! > 0); ) {
      const part = Object.fromEntries(kinds.filter((kind) => open[kind]! > 0).map((kind) => [kind, Math.min(open[kind]!, PER_REQUEST)])) as Partial<Record<Kind, number>>;
      const fresh = await reserve(part);
      for (const kind of Object.keys(part) as Kind[]) {
        pool[kind] = [...(pool[kind] ?? []), ...(fresh[kind] ?? [])];
        open = { ...open, [kind]: open[kind]! - part[kind]! };
      }
      await store().set(KEY, JSON.stringify(pool));
    }
  };
  return {
    take: (kind, count = 1) =>
      locked(async () => {
        const pool = await read();
        const missing = count - (pool[kind]?.length ?? 0);
        if (missing > 0) await fill(pool, { [kind]: missing + sizes[kind] } as Partial<Record<Kind, number>>);
        const taken = pool[kind]!.slice(0, count);
        pool[kind] = pool[kind]!.slice(count);
        await store().set(KEY, JSON.stringify(pool));
        return taken;
      }),
    refill: () =>
      locked(async () => {
        const pool = await read();
        const counts: Partial<Record<Kind, number>> = {};
        for (const kind of Object.keys(sizes) as Kind[]) {
          const left = pool[kind]?.length ?? 0;
          if (left < sizes[kind] / 2) counts[kind] = sizes[kind] - left;
        }
        if (Object.keys(counts).length > 0) await fill(pool, counts);
      }),
  };
}
