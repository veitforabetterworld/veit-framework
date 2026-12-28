/** `@veit/brouter/node`: derselbe Router auf dem Server, liest Kacheln stückweise von der Platte. In einem Worker nutzen. */
import { closeSync, fstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { createOfflineRouter, type OfflineRouter, type OpenRouterFile, type RouterRuntime } from './router.js';

const assets = new URL('../assets/', import.meta.url);

/** Öffnet Profile aus dem Paket und Kacheln aus `segmentDir`. */
export function openNodeFiles(segmentDir: string): OpenRouterFile {
  return (path) => {
    const [folder, name] = path.split('/');
    // Die Engine fragt auch nach Diagnosedateien im Hauptordner; die gibt es nicht.
    if (!name || (folder !== 'profiles' && folder !== 'segments')) return null;
    const full = folder === 'profiles' ? fileURLToPath(new URL(path, assets)) : join(segmentDir, name);
    let fd: number;
    try {
      fd = openSync(full, 'r');
    } catch {
      return null;
    }
    const { size } = fstatSync(fd);
    if (folder === 'profiles') closeSync(fd);
    const profile = folder === 'profiles' ? readFileSync(full) : null;
    return {
      size,
      read(target, position) {
        const view = new Uint8Array(target.buffer, target.byteOffset, target.length);
        return profile ? profile.copy(view, 0, position) : readSync(fd, view, 0, view.length, position);
      },
    };
  };
}

export async function createNodeRouter(segmentDir: string): Promise<OfflineRouter> {
  // Der Optimierer von V8 12 (Node 22) läuft bei diesem Modul endlos und füllt den Speicher; ab Node 24 behoben.
  if (Number(process.versions.node.split('.')[0]) < 24) setFlagsFromString('--liftoff-only');
  const runtime = (await import(new URL('wasm-runtime.js', assets).href)) as RouterRuntime;
  return createOfflineRouter({ runtime, wasm: readFileSync(new URL('router.wasm', assets)), open: openNodeFiles(segmentDir) });
}
