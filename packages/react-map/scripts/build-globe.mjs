#!/usr/bin/env node
// Packt die Globus-Seite (src/globe/page.ts) mit MapLibre GL, dessen Worker und CSS in eine Zeichenkette, damit die
// WebView der App nichts nachladen muss. Läuft vor `expo start` und `expo prebuild`.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = dirname(createRequire(import.meta.url).resolve('maplibre-gl/dist/maplibre-gl.css'));
const options = { bundle: true, minify: true, write: false, format: 'iife', platform: 'browser', target: 'chrome100', legalComments: 'none', logLevel: 'warning' };

const worker = await build({ ...options, entryPoints: [join(dist, 'maplibre-gl-worker.mjs')] });
const page = await build({ ...options, entryPoints: [join(root, 'src/globe/page.ts')], define: { GLOBE_WORKER: JSON.stringify(worker.outputFiles[0].text) } });
const css = await readFile(join(dist, 'maplibre-gl.css'), 'utf8');
const script = page.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>${css}
html,body,#map{margin:0;height:100%;overflow:hidden;background:#05070c}</style></head><body><div id="map"></div><script>${script}</script></body></html>`;
await writeFile(join(root, 'src/globe/page.generated.js'), `export const GLOBE_HTML = ${JSON.stringify(html)};\n`);
console.log(`Globus-Seite: ${Math.round(html.length / 1024)} KB`);
