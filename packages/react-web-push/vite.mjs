/**
 * Vite plugin: the service worker of the build, with the app shell. All files of the build are kept in the browser, so
 * the app starts without a connection. In the dev server the worker of `veit-web-push-sw` in public/ stays (push only).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { serviceWorkerSource } from './sw/source.mjs';

/** Vite's names: assets/<name>-<hash>.<ext> */
const HASHED = /^\/assets\/.+-[\w-]{8}\.\w+$/;

function list(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? list(path.join(dir, entry.name), `${prefix}/${entry.name}`) : [`${prefix}/${entry.name}`],
  );
}

/** @param {import('./vite.d.mts').VeitServiceWorkerOptions} options */
export function veitServiceWorker({ api, icon = '/icon-192.png', badge = icon, network = [], keep = [], skip = [], file = 'sw.js' }) {
  let outDir = '';
  return {
    name: 'veit-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    // After everything is written, files of public/ included.
    closeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        if (!existsSync(path.join(outDir, 'index.html'))) return;
        const files = list(outDir)
          .filter((name) => name !== `/${file}` && !name.endsWith('.map') && !skip.some((pattern) => pattern.test(name)))
          .sort();
        const hash = createHash('sha256');
        for (const name of files) hash.update(name).update(readFileSync(path.join(outDir, name)));
        const shell = { version: hash.digest('hex').slice(0, 16), index: '/index.html', files, network: [`${api}/`, ...network], keep: keep.map((pattern) => pattern.source), hashed: HASHED };
        writeFileSync(path.join(outDir, file), serviceWorkerSource({ api, icon, badge, shell }), 'utf8');
      },
    },
  };
}
