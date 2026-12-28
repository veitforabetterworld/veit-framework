import { closeSync, fstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { parentPort } from 'node:worker_threads';
// @ts-expect-error Laufzeit von TeaVM, ohne Typen
import * as runtime from '../assets/wasm-runtime.js';
import { errorParts } from './result.js';
import { createOfflineRouter, type OpenRouterFile, type RouteJob, type RouterRuntime } from './router.js';

const assets = new URL('../assets/', import.meta.url);
const router = createOfflineRouter({ runtime: runtime as RouterRuntime, wasm: readFileSync(new URL('router.wasm', assets)) });

const opener =
  (segments: Record<string, string>): OpenRouterFile =>
  (path) => {
    const [folder, name] = path.split('/');
    if (folder === 'profiles' && name) {
      let data: Buffer;
      try {
        data = readFileSync(new URL(path, assets));
      } catch {
        return null;
      }
      return { size: data.length, read: (target, position) => data.copy(new Uint8Array(target.buffer, target.byteOffset, target.length), 0, position) };
    }
    // Die Engine fragt auch nach Diagnosedateien; die gibt es nicht.
    const file = folder === 'segments' && name ? segments[name] : undefined;
    if (!file) return null;
    let fd: number;
    try {
      fd = openSync(file, 'r');
    } catch {
      return null;
    }
    return { size: fstatSync(fd).size, read: (target, position) => readSync(fd, target, 0, target.length, position), close: () => closeSync(fd) };
  };

parentPort!.on('message', async ({ points, mode, segments }: RouteJob) => {
  try {
    parentPort!.postMessage({ route: (await router).route(points, mode, opener(segments)) });
  } catch (error) {
    parentPort!.postMessage({ error: errorParts(error) });
  }
});
