/** `@veit/brouter/browser`: Router und seine Dateien im Browser, in einem Worker. */
import { RouteError, type OfflineRoute, type RouteErrorParts } from './result.js';
import type { RouteJob } from './router.js';

export type WorkerCall =
  | { do: 'route'; job: RouteJob }
  | { do: 'write'; file: string; offset: number; bytes: Uint8Array<ArrayBuffer> }
  | { do: 'remove'; file: string };

export type BrowserRouter = {
  route(job: RouteJob): Promise<OfflineRoute>;
  write(file: string, offset: number, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  remove(file: string): Promise<void>;
};

/** WebAssembly mit Speicherbereinigung (Chrome 119, Firefox 120, Safari 18.2) und private Dateien für Worker. */
export const browserRouterSupported = (): boolean =>
  typeof Worker !== 'undefined' &&
  typeof navigator.storage?.getDirectory === 'function' &&
  // Modul mit einem Struct-Typ, die kleinste Probe auf die Erweiterung.
  WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 120, 0]));

/**
 * Die Dateien liegen im privaten Dateisystem der Seite: nur dort darf ein Worker synchron lesen, und das braucht die
 * Engine. Der Worker startet beim ersten Aufruf.
 */
export function createBrowserRouter(directory = 'veit-routing'): BrowserRouter {
  let worker: Worker | null = null;
  let next = 0;
  const open = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();

  function start(): Worker {
    if (worker) return worker;
    const own = new Worker(new URL('./browserWorker.js', import.meta.url), { type: 'module' });
    own.onmessage = ({ data }: MessageEvent<{ id: number; value?: never; error?: RouteErrorParts }>) => {
      const call = open.get(data.id);
      open.delete(data.id);
      if (data.error) call?.reject(new RouteError(data.error.code, data.error.detail, data.error.segment));
      else call?.resolve(data.value as never);
    };
    own.onerror = (event) => {
      worker = null;
      own.terminate();
      for (const call of open.values()) call.reject(new RouteError('failed', event.message));
      open.clear();
    };
    return (worker = own);
  }

  const send = <T>(call: WorkerCall): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const id = next++;
      open.set(id, { resolve, reject });
      start().postMessage({ id, directory, call });
    });

  return {
    route: (job) => send({ do: 'route', job }),
    write: (file, offset, bytes) => send({ do: 'write', file, offset, bytes }),
    remove: (file) => send({ do: 'remove', file }),
  };
}
