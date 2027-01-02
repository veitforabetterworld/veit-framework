import { createIdPool, type IdPool } from './idPool.js';
import { createSyncLock } from './lock.js';
import { createSyncQueue, isWaiting, type NewChange, type SyncEntry, type SyncQueue, type SyncSend, type SyncStore } from './queue.js';

/** All scopes together, for the indicator and the list of conflicts. */
export type SyncOverview<Kind extends string = string> = {
  /** Changes that are not on the server yet, without those that wait for a decision. */
  waiting: number;
  /** Changes that wait for a decision of the person. */
  problems: readonly { scope: string; entry: SyncEntry<Kind> }[];
  /** Scopes the person has lost access to; their changes can only be taken out or dropped. */
  lost: readonly string[];
};

export type SyncClient<Kind extends string = string, IdKind extends string = string> = {
  queue: SyncQueue<Kind>;
  ids: IdPool<IdKind>;
  /** Keeps the changes on the device and sends them as soon as possible. */
  save(scope: string, changes: readonly NewChange<Kind>[]): Promise<void>;
  /** Sends whatever waits in all scopes. Never throws: what does not go through stays. */
  flush(): Promise<void>;
  /** Somebody signed in or out: read the changes of this person. */
  restart(): Promise<void>;
  overview(): SyncOverview<Kind>;
  subscribe(listener: () => void): () => void;
  /** Codes of notes: applied, but not exactly as asked. */
  onNotes(listener: (codes: readonly string[]) => void): () => void;
};

/** Why sending failed. `lost`: no access any more; everything else is tried again later. */
export type SyncFailure = 'later' | 'lost';

export function createSyncClient<Kind extends string, IdKind extends string>({ store, name, sizes, reserve, send, beforeSend, failure }: {
  /** Store of the signed-in person, or null. */
  store: () => SyncStore | null;
  /** Distinguishes people on the same device. */
  name: () => string;
  /** How many ids to keep per kind. */
  sizes: Record<IdKind, number>;
  reserve: (counts: Partial<Record<IdKind, number>>) => Promise<Partial<Record<IdKind, number[]>>>;
  send: SyncSend<Kind>;
  /** Runs before the changes of a scope are sent, e.g. to upload files they refer to. */
  beforeSend?: (scope: string) => Promise<void>;
  failure: (error: unknown) => SyncFailure;
}): SyncClient<Kind, IdKind> {
  const lock = createSyncLock();
  const current = () => {
    const open = store();
    if (!open) throw new Error('offline-sync: nobody is signed in');
    return open;
  };
  const queue = createSyncQueue<Kind>({ store: current, name, lock, send });
  const ids = createIdPool<IdKind>({ store: current, name, lock, sizes, reserve });
  const lost = new Set<string>();
  const listeners = new Set<() => void>();
  const noteListeners = new Set<(codes: readonly string[]) => void>();
  let overview: SyncOverview<Kind> = { waiting: 0, problems: [], lost: [] };
  const update = () => {
    const scopes = [...queue.all()];
    overview = {
      waiting: scopes.reduce((sum, [, entries]) => sum + entries.filter(isWaiting).length, 0),
      problems: scopes.flatMap(([scope, entries]) => entries.filter((entry) => entry.problem).map((entry) => ({ scope, entry }))),
      lost: scopes.flatMap(([scope, entries]) => (lost.has(scope) && entries.length > 0 ? [scope] : [])),
    };
    listeners.forEach((listener) => listener());
  };
  queue.subscribe(update);

  let running: Promise<void> | null = null;
  let again = false;
  const run = async () => {
    do {
      again = false;
      if (!store()) return;
      for (const scope of await queue.scopes()) {
        try {
          if (!(await queue.load(scope)).some(isWaiting)) continue;
          await beforeSend?.(scope);
          const { notes } = await queue.flush(scope);
          if (lost.delete(scope)) update();
          if (notes.length > 0) noteListeners.forEach((listener) => listener([...new Set(notes)]));
        } catch (error) {
          if (failure(error) !== 'lost') return;
          lost.add(scope);
          update();
        }
      }
    } while (again);
  };
  const flush = () => {
    again = true;
    running ??= run()
      .catch(() => undefined)
      .finally(() => (running = null));
    return running;
  };
  return {
    queue,
    ids,
    save: async (scope, changes) => {
      await queue.add(scope, changes);
      void flush();
    },
    flush,
    restart: async () => {
      lost.clear();
      queue.reset();
      if (store()) await Promise.all((await queue.scopes()).map((scope) => queue.load(scope)));
    },
    overview: () => overview,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onNotes: (listener) => {
      noteListeners.add(listener);
      return () => void noteListeners.delete(listener);
    },
  };
}
