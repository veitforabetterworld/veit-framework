/**
 * True for a request that got no answer from the service: no connection (fetch's TypeError, status 0), or a gateway in
 * front of it that could not reach it (502, 503, 504). Everything else is an answer and must not be replaced by a copy.
 */
export function isOfflineError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const status = (error as { status?: unknown } | null)?.status;
  return status === 0 || status === 502 || status === 503 || status === 504;
}

/** Whether the last request reached the server. Shared by the client and the interface (`useSyncExternalStore`). */
export type OfflineStatus = {
  get(): boolean;
  set(offline: boolean): void;
  subscribe(listener: () => void): () => void;
};

export function createOfflineStatus(): OfflineStatus {
  let offline = false;
  const listeners = new Set<() => void>();
  return {
    get: () => offline,
    set: (next) => {
      if (next === offline) return;
      offline = next;
      listeners.forEach((notify) => notify());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
