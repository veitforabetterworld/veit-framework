import { decodeOffline, encodeOffline } from './codec';
import { isOfflineError, type OfflineStatus } from './offlineStatus';
import type { OfflineStore } from './store';

/** What an oRPC `ClientLink` looks like from here; no dependency on oRPC. */
type Link = { call: (path: readonly string[], input: never, options: never) => Promise<unknown> };

export type OfflineLinkOptions = {
  /** Store of the signed-in person; null: nothing is kept and nothing is answered from it (signed out, embeds). */
  store: () => OfflineStore | null;
  /** Under which key an answer is kept; null for everything that is not a plain read. */
  key: (path: readonly string[], input: unknown) => string | null;
  status?: OfflineStatus;
  /** With a copy at hand, how long to wait for a slow connection before showing the copy. Default 4 s. */
  patienceMs?: number;
};

const LATE = Symbol('late');

/**
 * Wraps the link of an RPC client: answers of reads are kept in the store, and without a connection the kept answer is
 * returned instead of the error. The server always comes first. On a very slow connection the copy is shown after
 * `patienceMs`; the late answer still replaces it in the store. Refusals (401, 403, 404, …) are passed on, and the copy
 * is removed, so revoked access also ends on the device.
 */
export function createOfflineLink<T extends Link>(link: T, options: OfflineLinkOptions): T {
  const { status, patienceMs = 4000 } = options;
  const call = async (path: readonly string[], input: unknown, callOptions: unknown): Promise<unknown> => {
    const store = options.store();
    const key = store ? options.key(path, input) : null;
    const request = link.call(path, input as never, callOptions as never).then(
      (value) => {
        status?.set(false);
        // Keeping it must neither delay the answer nor fail it (storage full); after signing out it is not kept.
        if (store && key !== null && options.store() === store) void store.set(key, encodeOffline(value)).catch(() => undefined);
        return value;
      },
      (error: unknown) => {
        const offline = isOfflineError(error);
        status?.set(offline);
        const code = (error as { status?: unknown } | null)?.status;
        if (store && key !== null && (code === 403 || code === 404)) void store.delete(key).catch(() => undefined);
        throw error;
      },
    );
    if (!store || key === null) return request;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<typeof LATE>((resolve) => {
      timer = setTimeout(() => resolve(LATE), patienceMs);
    });
    try {
      const first = await Promise.race([request, late]);
      if (first !== LATE) return first;
      const copy = await store.get(key).catch(() => null);
      if (copy === null) return await request;
      request.catch(() => undefined);
      return decodeOffline(copy);
    } catch (error) {
      if (!isOfflineError(error)) throw error;
      const copy = await store.get(key).catch(() => null);
      if (copy === null) throw error;
      return decodeOffline(copy);
    } finally {
      clearTimeout(timer);
    }
  };
  return { call } as unknown as T;
}
