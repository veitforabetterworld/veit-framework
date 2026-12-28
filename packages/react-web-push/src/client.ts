import { veitFetchJson } from '@veit/react-auth/core';

/** Stand der angemeldeten Person, wie `GET /me/push` von `@veit/web-push/fastify` ihn schickt. */
export type VeitPushStatus = {
  /** Schlüssel für die Anmeldung von Browsern; `null`: auf dem Server nicht eingerichtet. */
  public_key: string | null;
  /** Der Server kann an die Android-App zustellen. */
  app: boolean;
  /** Schalter der Person für alle Geräte. */
  enabled: boolean;
  /** Zahl der angemeldeten Geräte. */
  devices: number;
};

/** Anmeldung eines Geräts: vom Browser mit Schlüsseln, von der App `fcm:` und das Token. */
export type VeitPushSubscription = { endpoint: string; keys?: Record<string, string> };

export type VeitPushClient = {
  status: () => Promise<VeitPushStatus>;
  setEnabled: (enabled: boolean) => Promise<VeitPushStatus>;
  subscribe: (subscription: VeitPushSubscription) => Promise<unknown>;
  unsubscribe: (endpoint: string) => Promise<unknown>;
  /** Test an ein Gerät. */
  test: (endpoint: string) => Promise<unknown>;
};

export function createRestPushClient(baseUrl: string): VeitPushClient {
  const base = `${baseUrl}/me/push`;
  return {
    status: () => veitFetchJson(base),
    setEnabled: (enabled) => veitFetchJson(base, { method: 'PUT', body: { enabled } }),
    subscribe: (body) => veitFetchJson(`${base}/subscriptions`, { method: 'POST', body }),
    unsubscribe: (endpoint) => veitFetchJson(`${base}/subscriptions`, { method: 'DELETE', body: { endpoint } }),
    test: (endpoint) => veitFetchJson(`${base}/test`, { method: 'POST', body: { endpoint } }),
  };
}
