import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import vm from 'node:vm';
import { serviceWorkerSource } from './source.mjs';

const ORIGIN = 'https://app.example';
const HASHED = /^\/assets\/.+-[\w-]{8}\.\w+$/;

/** Just enough of the Cache API: url → response, caches in the order of creation. */
function cacheStorage() {
  const stores = new Map();
  const urlOf = (request) => new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const items = stores.get(name);
    return {
      put: async (request, response) => void items.set(urlOf(request), response),
      match: async (request) => items.get(urlOf(request))?.clone(),
      keys: async () => [...items.keys()].map((url) => ({ url })),
      delete: async (request) => items.delete(urlOf(request)),
    };
  };
  return {
    stores,
    open: async (name) => open(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (request) => {
      for (const items of stores.values()) if (items.has(urlOf(request))) return items.get(urlOf(request)).clone();
      return undefined;
    },
  };
}

/** Runs a version of the worker: install, activate, then requests. `net` is the network. */
async function worker(caches, version, files, net) {
  const handlers = {};
  const self = {
    addEventListener: (type, handler) => (handlers[type] = handler),
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    location: { origin: ORIGIN, hostname: 'app.example' },
  };
  const loaded = [];
  const fetch = async (request) => {
    const url = new URL(typeof request === 'string' ? request : request.url, ORIGIN);
    loaded.push(url.pathname);
    return net(url);
  };
  const shell = { version, index: '/index.html', files, network: ['/api/', '/embed/'], keep: ['^/api/files/\\d+$'], hashed: HASHED };
  vm.runInNewContext(serviceWorkerSource({ api: '/api', icon: '/i.png', badge: '/i.png', shell }), {
    self, caches, fetch, URL, Response, Promise, setTimeout: (run, ms) => setTimeout(run, ms / 200), clearTimeout,
  });
  const lifecycle = async (type) => {
    let work;
    handlers[type]({ waitUntil: (promise) => (work = promise) });
    await work;
  };
  await lifecycle('install');
  await lifecycle('activate');
  return {
    loaded,
    /** null: the worker leaves the request to the browser. */
    get: async (path, mode = 'cors') => {
      let answer = null;
      const waits = [];
      handlers.fetch({
        request: { url: ORIGIN + path, method: 'GET', mode, headers: new Headers() },
        respondWith: (promise) => (answer = promise),
        waitUntil: (promise) => waits.push(promise),
      });
      const response = await answer;
      await Promise.all(waits);
      return response === null ? null : response.text();
    },
  };
}

const online = (tag) => (url) => {
  const response = new Response(`${tag}${url.pathname}`, { status: 200 });
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
};
const offline = () => {
  throw new TypeError('offline');
};

describe('service worker with app shell', () => {
  it('starts without a connection and leaves the API alone', async () => {
    let net = online('v1');
    const sw = await worker(cacheStorage(), 'one', ['/index.html', '/assets/app-aaaaaaaa.js'], (url) => net(url));
    net = offline;
    assert.equal(await sw.get('/maps/7', 'navigate'), 'v1/index.html');
    assert.equal(await sw.get('/assets/app-aaaaaaaa.js'), 'v1/assets/app-aaaaaaaa.js');
    assert.equal(await sw.get('/api/v1/auth/session'), null);
    assert.equal(await sw.get('/embed/abc', 'navigate'), null);
  });

  it('takes pages from the network, the copy when that is slow or the service is down', async () => {
    let net = online('v1');
    const sw = await worker(cacheStorage(), 'one', ['/index.html'], (url) => net(url));
    net = online('new');
    assert.equal(await sw.get('/maps', 'navigate'), 'new/maps');
    net = () => new Promise(() => {});
    assert.equal(await sw.get('/maps', 'navigate'), 'v1/index.html');
    net = () => new Response('bad gateway', { status: 502 });
    assert.equal(await sw.get('/maps', 'navigate'), 'v1/index.html');
  });

  it('keeps the files of the version before, loads only new ones, drops older versions', async () => {
    const caches = cacheStorage();
    await worker(caches, 'one', ['/index.html', '/assets/a-aaaaaaaa.js'], online('v1'));
    await worker(caches, 'two', ['/index.html', '/assets/b-bbbbbbbb.js'], online('v2'));
    const sw = await worker(caches, 'three', ['/index.html', '/assets/b-bbbbbbbb.js', '/assets/c-cccccccc.js'], online('v3'));
    assert.deepEqual(sw.loaded.sort(), ['/assets/c-cccccccc.js', '/index.html']);
    assert.deepEqual([...caches.stores.keys()], ['veit-shell-two', 'veit-shell-three']);
    assert.equal(await sw.get('/assets/b-bbbbbbbb.js'), 'v2/assets/b-bbbbbbbb.js');
  });

  it('keeps files of the API once they were loaded', async () => {
    let net = online('v1');
    const sw = await worker(cacheStorage(), 'one', ['/index.html'], (url) => net(url));
    assert.equal(await sw.get('/api/files/3'), 'v1/api/files/3');
    net = offline;
    assert.equal(await sw.get('/api/files/3'), 'v1/api/files/3');
    await assert.rejects(sw.get('/api/files/4'));
    assert.equal(await sw.get('/api/files/3?embed=x'), null);
  });
});

describe('push', () => {
  const load = () => {
    const handlers = {};
    const shown = [];
    const closed = [];
    const posts = [];
    const self = {
      addEventListener: (type, handler) => (handlers[type] = handler),
      location: { origin: ORIGIN, hostname: 'app.example' },
      registration: {
        showNotification: async (title, options) => void shown.push({ title, ...options }),
        getNotifications: async ({ tag }) => [{ close: () => closed.push(tag) }],
      },
    };
    vm.runInNewContext(serviceWorkerSource({ api: '/api', icon: '/i.png', badge: '/i.png' }), { self, URL, Promise, fetch: async (url, init) => void posts.push([init.method, url]) });
    const run = async (type, event) => {
      let work;
      handlers[type]({ ...event, waitUntil: (promise) => (work = promise) });
      await work;
    };
    return { shown, closed, posts, push: (data) => run('push', { data: { json: () => data } }), click: (event) => run('notificationclick', event) };
  };

  it('zeigt Knöpfe und ruft beim Drücken ihre Adresse auf, nie eine fremde', async () => {
    const sw = load();
    await sw.push({ title: 'T', actions: [{ id: 'yes', label: 'Ja', post: '/api/a' }, { id: 'evil', label: 'X', post: 'https://evil.example/a' }] });
    assert.deepEqual({ ...sw.shown[0].actions[0] }, { action: 'yes', title: 'Ja' });
    const notification = { close: () => undefined, data: sw.shown[0].data };
    await sw.click({ action: 'yes', notification });
    await sw.click({ action: 'evil', notification });
    assert.deepEqual(sw.posts, [['POST', `${ORIGIN}/api/a`]]);
  });

  it('räumt eine Mitteilung weg', async () => {
    const sw = load();
    await sw.push({ tag: 'n-1', close: true });
    assert.deepEqual(sw.closed, ['n-1']);
    assert.equal(sw.shown.length, 0);
  });
});
