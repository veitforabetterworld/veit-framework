/** `@veit/brouter/node`: derselbe Router auf dem Server, in einem eigenen Thread. */
import { setFlagsFromString } from 'node:v8';
import { Worker } from 'node:worker_threads';
import { RouteError, type OfflineRoute, type RouteErrorParts } from './result.js';
import type { RouteJob } from './router.js';

export type NodeRouter = { route(job: RouteJob): Promise<OfflineRoute>; close(): Promise<void> };

/** Rechnet eine Route nach der anderen; ist die Schlange voll oder dauert es zu lange, kommt `busy` bzw. `too_complex`. */
export function createNodeRouter({ maxWaiting = 8, timeoutMs = 45_000, idleMs = 5 * 60_000 } = {}): NodeRouter {
  // Der Optimierer von V8 12 (Node 22) läuft bei diesem Modul endlos und füllt den Speicher; ab Node 24 behoben. Gilt
  // für den ganzen Prozess und muss vor dem Start des Threads stehen.
  if (Number(process.versions.node.split('.')[0]) < 24) setFlagsFromString('--liftoff-only');
  let worker: Worker | null = null;
  let idle: NodeJS.Timeout | undefined;
  let waiting = 0;
  let last: Promise<unknown> = Promise.resolve();

  async function stop(): Promise<void> {
    clearTimeout(idle);
    const old = worker;
    worker = null;
    await old?.terminate();
  }

  type Answer = { route?: OfflineRoute; error?: RouteErrorParts };
  /** Beendet den laufenden Auftrag; `broken`: der Thread ist nicht mehr zu gebrauchen. */
  let done: (answer: Answer, broken?: boolean) => void = () => undefined;

  function start(): Worker {
    const own = new Worker(new URL(import.meta.url.endsWith('.ts') ? './nodeWorker.ts' : './nodeWorker.js', import.meta.url));
    const broken = (detail: string) => own === worker && done({ error: { code: 'failed', detail } }, true);
    own.on('message', (answer: Answer) => own === worker && done(answer));
    own.on('error', (error) => broken(String(error)));
    own.on('exit', () => broken('worker ended'));
    return own;
  }

  function run(job: RouteJob): Promise<OfflineRoute> {
    clearTimeout(idle);
    const own = (worker ??= start());
    own.ref();
    return new Promise<OfflineRoute>((resolve, reject) => {
      const timer = setTimeout(() => done({ error: { code: 'too_complex', detail: 'timeout' } }, true), timeoutMs);
      done = ({ route, error }, broken) => {
        clearTimeout(timer);
        done = () => undefined;
        own.unref();
        // Der Speicher der Engine geht erst mit dem Thread an das System zurück.
        if (broken) void stop();
        else idle = setTimeout(() => void stop(), idleMs).unref();
        if (route) resolve(route);
        else reject(new RouteError(error!.code, error!.detail, error!.segment));
      };
      own.postMessage(job);
    });
  }

  return {
    route(job) {
      if (waiting >= maxWaiting) return Promise.reject(new RouteError('busy', 'queue'));
      waiting++;
      const result = last.then(() => run(job)).finally(() => waiting--);
      last = result.catch(() => undefined);
      return result;
    },
    close: stop,
  };
}
