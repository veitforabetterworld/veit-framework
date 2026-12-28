/** Fonts and symbols of the bundled OSM style, for hosts to serve (Vite plugin below, Expo config plugin in the host). */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./assets/', import.meta.url));
const COMPLETE = 'Noto Sans Regular';

/** `{ 'fonts/Noto Sans Bold/0-255.pbf': '/abs/path', … }`; styles without a script use the regular one for it. */
export function mapAssetFiles() {
  const files = {};
  for (const name of readdirSync(path.join(ROOT, 'sprites'))) files[`sprites/${name}`] = path.join(ROOT, 'sprites', name);
  for (const stack of readdirSync(path.join(ROOT, 'fonts'))) {
    for (const range of readdirSync(path.join(ROOT, 'fonts', COMPLETE))) {
      const own = path.join(ROOT, 'fonts', stack, range);
      files[`fonts/${stack}/${range}`] = existsSync(own) ? own : path.join(ROOT, 'fonts', COMPLETE, range);
    }
  }
  return files;
}

export function copyMapAssets(target) {
  for (const [name, source] of Object.entries(mapAssetFiles())) {
    mkdirSync(path.dirname(path.join(target, name)), { recursive: true });
    cpSync(source, path.join(target, name));
  }
}

/** Vite plugin: serves the files below `/map-assets/` and puts them into the build, with their names in `/map-assets/files.json`. */
export function veitMapAssets() {
  const files = mapAssetFiles();
  const list = JSON.stringify(Object.keys(files));
  return {
    name: 'veit-map-assets',
    configureServer(server) {
      server.middlewares.use('/map-assets', (request, response, next) => {
        const name = decodeURIComponent((request.url ?? '').split('?')[0]).slice(1);
        if (name === 'files.json') return response.end(list);
        const file = files[name];
        if (!file) return next();
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'map-assets/files.json', source: list });
      for (const [name, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `map-assets/${name}`, source: readFileSync(source) });
    },
  };
}
