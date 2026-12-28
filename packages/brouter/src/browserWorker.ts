/// <reference lib="webworker" />
// @ts-expect-error Laufzeit von TeaVM, ohne Typen
import * as runtime from '../assets/wasm-runtime.js';
import { errorParts } from './result.js';
import { createOfflineRouter, type OfflineRouter, type RouterFile, type RouterRuntime } from './router.js';
import type { WorkerCall } from './browser.js';

const PROFILES: Record<string, URL> = {
  'lookups.dat': new URL('../assets/profiles/lookups.dat', import.meta.url),
  'car-vario.brf': new URL('../assets/profiles/car-vario.brf', import.meta.url),
  'trekking.brf': new URL('../assets/profiles/trekking.brf', import.meta.url),
  'hiking-mountain.brf': new URL('../assets/profiles/hiking-mountain.brf', import.meta.url),
};

let loading: Promise<{ router: OfflineRouter; profiles: Record<string, Uint8Array> }> | null = null;
function engine() {
  loading ??= (async () => {
    const get = async (url: URL) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url.pathname}: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    };
    const wasm = await get(new URL('../assets/router.wasm', import.meta.url));
    const profiles = Object.fromEntries(await Promise.all(Object.entries(PROFILES).map(async ([name, url]) => [name, await get(url)] as const)));
    return { router: await createOfflineRouter({ runtime: runtime as RouterRuntime, wasm }), profiles };
  })();
  loading.catch(() => (loading = null));
  return loading;
}

const folder = async (name: string) => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });

/** Eine Datei hat immer nur einen Leser oder Schreiber, auch über Tabs hinweg: kurz warten statt scheitern. */
async function access(directory: string, file: string, create = false): Promise<FileSystemSyncAccessHandle> {
  const handle = await (await folder(directory)).getFileHandle(file, { create });
  for (let attempt = 0; ; attempt++) {
    try {
      return await handle.createSyncAccessHandle();
    } catch (error) {
      if (attempt === 40) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

const memory = (data: Uint8Array): RouterFile => ({
  size: data.length,
  read(target, position) {
    const part = data.subarray(position, position + target.length);
    target.set(part);
    return part.length;
  },
});

async function answer(directory: string, call: WorkerCall): Promise<unknown> {
  if (call.do === 'write') {
    const handle = await access(directory, call.file, true);
    try {
      handle.write(call.bytes, { at: call.offset });
      handle.flush();
    } finally {
      handle.close();
    }
    return;
  }
  if (call.do === 'remove') {
    await (await folder(directory)).removeEntry(call.file).catch((error: DOMException) => {
      if (error.name !== 'NotFoundError') throw error;
    });
    return;
  }
  const { router, profiles } = await engine();
  // Die Engine öffnet und liest synchron, die Dateien gibt es nur asynchron: alle in Frage kommenden vorher öffnen.
  const open = new Map<string, FileSystemSyncAccessHandle>();
  try {
    for (const [name, file] of Object.entries(call.job.segments)) {
      const handle = await access(directory, file).catch((error: DOMException) => {
        if (error.name === 'NotFoundError') return null;
        throw error;
      });
      if (handle) open.set(name, handle);
    }
    return router.route(call.job.points, call.job.mode, (path) => {
      const [kind, name = ''] = path.split('/');
      if (kind === 'profiles') return profiles[name] ? memory(profiles[name]) : null;
      const handle = open.get(name);
      return handle ? { size: handle.getSize(), read: (target, position) => handle.read(target, { at: position }) } : null;
    });
  } finally {
    for (const handle of open.values()) handle.close();
  }
}

let last = Promise.resolve();
addEventListener('message', ({ data }: MessageEvent<{ id: number; directory: string; call: WorkerCall }>) => {
  last = last.then(async () => {
    try {
      postMessage({ id: data.id, value: await answer(data.directory, data.call) });
    } catch (error) {
      postMessage({ id: data.id, error: errorParts(error) });
    }
  });
});
