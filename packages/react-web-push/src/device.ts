import type { VeitPushSubscription } from './client.js';
import type { PushDevice } from './device.types.js';
import { isIos, isStandalone, registerVeitServiceWorker, VEIT_WEB_PUSH_OPEN_MESSAGE } from './serviceWorker.js';

const toWire = (subscription: PushSubscription): VeitPushSubscription => ({ endpoint: subscription.endpoint, keys: subscription.toJSON().keys });

async function current(): Promise<PushSubscription | null> {
  const registration = await registerVeitServiceWorker();
  return registration && 'pushManager' in registration ? registration.pushManager.getSubscription() : null;
}

function serverKey(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
  return a !== null && a.byteLength === b.byteLength && new Uint8Array(a).every((byte, i) => byte === b[i]);
}

export const device: PushDevice = {
  obstacle: async (status) => {
    if (!window.isSecureContext) return 'insecure';
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
    if (!status.public_key) return 'not-configured';
    return Notification.permission === 'denied' ? 'denied' : null;
  },
  current: async () => {
    const subscription = await current();
    return subscription && toWire(subscription);
  },
  subscribe: async (status) => {
    // Zuerst die Erlaubnis, solange das Tippen noch als Aktion der Person gilt.
    if ((await Notification.requestPermission()) !== 'granted') return null;
    const registration = await registerVeitServiceWorker();
    if (!registration || !status.public_key) throw new Error('no service worker');
    await navigator.serviceWorker.ready;
    const key = serverKey(status.public_key);
    const existing = await registration.pushManager.getSubscription();
    if (existing && sameKey(existing.options.applicationServerKey, key)) return toWire(existing);
    // Eine Anmeldung mit anderem Serverschlüssel bekommt unsere Mitteilungen nicht.
    await existing?.unsubscribe();
    return toWire(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  },
  unsubscribe: async () => {
    await (await current())?.unsubscribe();
  },
  onOpen: (open) => {
    if (!('serviceWorker' in navigator)) return () => undefined;
    const listener = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; url?: unknown } | null;
      if (data?.type !== VEIT_WEB_PUSH_OPEN_MESSAGE || typeof data.url !== 'string') return;
      const url = new URL(data.url, window.location.origin);
      if (url.origin === window.location.origin) open(`${url.pathname}${url.search}${url.hash}`);
    };
    navigator.serviceWorker.addEventListener('message', listener);
    return () => navigator.serviceWorker.removeEventListener('message', listener);
  },
};
