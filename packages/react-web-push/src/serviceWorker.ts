/** Service worker of the site, generated into the host's public folder by `veit-web-push-sw` (sw/cli.mjs). */
const SW_URL = '/sw.js';
/** Message the service worker posts to an open window when a notification is clicked. */
export const VEIT_WEB_PUSH_OPEN_MESSAGE = 'veit-web-push-open';

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/**
 * Keeps one file (its address must match `keep` of the Vite plugin), so it is there without a connection. Done here and
 * not left to the service worker, which does not see the requests of a page opened before it was installed.
 */
export async function keepVeitFile(url: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open('veit-files');
  if (await cache.match(url)) return;
  const response = await fetch(url, { credentials: 'same-origin' });
  if (response.status === 200) await cache.put(url, response);
}

const UNSENT = 'veit-unsent';

/**
 * Keeps a file made on this device under the address it will have on the server: to show it right away and, until
 * `dropVeitUnsentFile`, to send it. The copy to send is not subject to the limit of the service worker.
 */
export async function keepVeitUnsentFile(url: string, blob: Blob): Promise<void> {
  const put = async (name: string) => (await caches.open(name)).put(url, new Response(blob, { headers: { 'content-type': blob.type } }));
  await put(UNSENT);
  await put('veit-files');
}

/** A file kept with `keepVeitUnsentFile`; null if the device has none. */
export async function readVeitUnsentFile(url: string): Promise<Blob | null> {
  const kept = await (await caches.open(UNSENT)).match(url);
  return kept ? kept.blob() : null;
}

/** The server has it. */
export async function dropVeitUnsentFile(url: string): Promise<void> {
  await (await caches.open(UNSENT)).delete(url);
}

/** Removes the files kept on this device, unsent ones too, on sign-out. */
export async function clearVeitKeptFiles(): Promise<void> {
  if (typeof caches !== 'undefined') await Promise.all(['veit-files', UNSENT].map((name) => caches.delete(name).catch(() => false)));
}

/**
 * Asks the browser not to delete the data of this site when space runs low. Browsers decide on their own, mostly in
 * favour of installed apps; false means the data may go. The app keeps its data anyway.
 */
export async function keepVeitStorage(): Promise<boolean> {
  if (typeof document === 'undefined') return true;
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

/**
 * Registers the service worker (also what makes the app installable). Safe to call on every start; resolves to
 * null where service workers are not available.
 */
export async function registerVeitServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return null;
  try {
    return await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  } catch {
    return null;
  }
}
