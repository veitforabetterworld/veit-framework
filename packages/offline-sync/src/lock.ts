/** Runs actions with the same name one after another, in the browser across all tabs. */
export type SyncLock = <T>(name: string, action: () => Promise<T>) => Promise<T>;

type WebLocks = { request<T>(name: string, action: () => Promise<T>): Promise<T> };

export function createSyncLock(): SyncLock {
  const locks = (globalThis as { navigator?: { locks?: WebLocks } }).navigator?.locks;
  if (locks) return (name, action) => locks.request(name, action);
  const tails = new Map<string, Promise<unknown>>();
  return (name, action) => {
    const run = (tails.get(name) ?? Promise.resolve()).then(action, action);
    tails.set(name, run.catch(() => undefined));
    return run;
  };
}
