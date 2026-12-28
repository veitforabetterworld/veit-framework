/** Verbindung zu `@veit/live-sync` ohne React: hält sie offen und meldet jede Revision des Servers. */
export type LiveConnectionOptions = {
  open: () => WebSocket;
  onRevision: (revision: number) => void;
  onConnected: (connected: boolean) => void;
};

const PING_MS = 25_000;
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;

/** Wartezeit vor dem nächsten Versuch: 1 s, 2 s, 4 s … bis 30 s. */
export const liveRetryMs = (attempt: number): number => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.min(attempt, 10));

/** Revision aus einer Nachricht (`hello`, `sync`), sonst `null`. */
export function liveRevision(data: unknown): number | null {
  try {
    const { type, revision } = JSON.parse(String(data)) as { type?: unknown; revision?: unknown };
    return (type === 'hello' || type === 'sync') && typeof revision === 'number' ? revision : null;
  } catch {
    return null;
  }
}

export type LiveConnection = {
  /** Sofort versuchen statt die Wartezeit abzuwarten, z. B. wenn die App wieder vorne ist. */
  wake: () => void;
  close: () => void;
};

export function openLiveConnection({ open, onRevision, onConnected }: LiveConnectionOptions): LiveConnection {
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let attempt = 0;
  let closed = false;

  const connect = () => {
    retry = undefined;
    const own = open();
    socket = own;
    own.onopen = () => {
      attempt = 0;
      onConnected(true);
      ping = setInterval(() => own.send(JSON.stringify({ type: 'ping' })), PING_MS);
    };
    own.onmessage = (event) => {
      const revision = liveRevision(event.data);
      if (revision !== null) onRevision(revision);
    };
    own.onclose = () => {
      clearInterval(ping);
      socket = null;
      if (closed) return;
      onConnected(false);
      retry = setTimeout(connect, liveRetryMs(attempt++));
    };
  };
  connect();
  return {
    wake: () => {
      if (closed || retry === undefined) return;
      clearTimeout(retry);
      attempt = 0;
      connect();
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket?.close();
    },
  };
}
