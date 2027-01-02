/**
 * Source of the service worker. `veit-web-push-sw` (cli.mjs) writes it without `shell`: push only, no fetch handler.
 * The Vite plugin (../vite.mjs) writes it into the build with the list of files, then the app also starts without a
 * connection.
 */

const START = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
`;

/**
 * App shell. Pages come from the network first, so a new version shows on the next load; without an answer in time the
 * kept index.html is used. Files with a hash in their name come from the cache. The files of the version before stay,
 * so an open page can still load its parts after a deploy.
 */
const SHELL = `const SHELL_PREFIX = 'veit-shell-';
const SHELL_CACHE = SHELL_PREFIX + CONFIG.shell.version;
const DATA_CACHE = 'veit-files';
const SHELL_FILES = new Set(CONFIG.shell.files);
const DATA_FILES = CONFIG.shell.keep.map((source) => new RegExp(source));
const PAGE_PATIENCE_MS = 4000;
const DATA_LIMIT = 600;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const before = await caches.keys();
      await Promise.all(
        CONFIG.shell.files.map(async (file) => {
          // Unchanged files (hash in the name) are taken over instead of being loaded again.
          const known = CONFIG.shell.hashed.test(file) && before.length > 1 ? await caches.match(file) : undefined;
          if (known) return cache.put(file, known);
          const response = await fetch(file, { cache: 'no-cache', credentials: 'same-origin' });
          if (!response.ok) throw new Error(file + ' ' + response.status);
          return cache.put(file, response);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // caches.keys() is in the order of creation: this version and the one before stay.
      const shells = (await caches.keys()).filter((name) => name.startsWith(SHELL_PREFIX) && name !== SHELL_CACHE);
      await Promise.all(shells.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

async function page(request) {
  const kept = async () => (await caches.open(SHELL_CACHE)).match(CONFIG.shell.index);
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(async () => resolve(await kept()), PAGE_PATIENCE_MS);
  });
  try {
    const response = await Promise.race([fetch(request), late.then((copy) => copy || new Promise(() => {}))]);
    // A gateway without its service is as good as no connection.
    if (response.status >= 502 && response.status <= 504) return (await kept()) || response;
    return response;
  } catch (error) {
    const copy = await kept();
    if (copy) return copy;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function shellFile(request, path) {
  const cache = await caches.open(SHELL_CACHE);
  return (await cache.match(path)) || (await caches.match(path)) || fetch(request);
}

async function dataFile(request, event) {
  const cache = await caches.open(DATA_CACHE);
  const known = await cache.match(request.url);
  if (known) return known;
  const response = await fetch(request);
  if (response.status === 200 && response.type === 'basic') {
    const copy = response.clone();
    event.waitUntil(
      (async () => {
        await cache.put(request.url, copy);
        const keys = await cache.keys();
        if (keys.length <= DATA_LIMIT) return;
        // Oldest first; small vector graphics stay, they are what drawings are made of.
        let surplus = keys.length - DATA_LIMIT;
        for (const key of keys) {
          if (surplus <= 0) return;
          const entry = await cache.match(key);
          if (entry && (entry.headers.get('content-type') || '').includes('svg')) continue;
          await cache.delete(key);
          surplus -= 1;
        }
      })().catch(() => undefined),
    );
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (DATA_FILES.some((pattern) => pattern.test(path + url.search))) return event.respondWith(dataFile(request, event));
  if (CONFIG.shell.network.some((prefix) => path.startsWith(prefix))) return;
  if (request.mode === 'navigate') return event.respondWith(page(request));
  if (SHELL_FILES.has(path) || CONFIG.shell.hashed.test(path)) return event.respondWith(shellFile(request, path));
});
`;

const PUSH = `
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : '' };
  }
  if (data.close) {
    event.waitUntil(
      self.registration.getNotifications({ tag: data.tag }).then((shown) => shown.forEach((notification) => notification.close())),
    );
    return;
  }
  const actions = Array.isArray(data.actions) ? data.actions : [];
  const title = data.title || self.location.hostname;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: data.icon || CONFIG.icon,
      badge: data.badge || CONFIG.badge,
      tag: data.tag,
      renotify: Boolean(data.tag),
      requireInteraction: Boolean(data.requireInteraction),
      timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
      actions: actions.map(({ id, label }) => ({ action: id, title: label })),
      data: { ...(data.data || {}), url: data.url || '/', actions },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const chosen = event.action && (event.notification.data.actions || []).find((action) => action.id === event.action);
  if (chosen) {
    const path = new URL(chosen.post, self.location.origin);
    if (path.origin === self.location.origin) event.waitUntil(fetch(path.href, { method: 'POST' }));
    return;
  }
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        open.postMessage({ type: 'veit-web-push-open', url: target });
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(
    (async () => {
      const subscription = await self.registration.pushManager.subscribe(options);
      await fetch(CONFIG.api + '/me/push/subscriptions', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });
    })(),
  );
});
`;

const literal = (value) => JSON.stringify(value);

/**
 * @param {{ api: string; icon: string; badge: string;
 *   shell?: { version: string; index: string; files: string[]; network: string[]; keep: string[]; hashed: RegExp } }} config
 */
export function serviceWorkerSource({ api, icon, badge, shell }) {
  const parts = [`api: ${literal(api)}`, `icon: ${literal(icon)}`, `badge: ${literal(badge)}`];
  if (shell) {
    const { hashed, ...rest } = shell;
    parts.push(`shell: { ...${literal(rest)}, hashed: ${String(hashed)} }`);
  }
  const head = `/* Generated by @veit/react-web-push. Do not edit. */\nconst CONFIG = { ${parts.join(', ')} };\n`;
  return `${head}\n${shell ? SHELL : START}\n${PUSH}`;
}
