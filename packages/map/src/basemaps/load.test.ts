import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { StyleSpecification } from 'maplibre-gl';
import { osmBasemap, satelliteBasemap } from './builtin.js';
import { loadBasemapStyle } from './load.js';
import type { BasemapDefinition } from './types.js';

const raw: StyleSpecification = {
  version: 8,
  glyphs: 'fonts/{fontstack}/{range}.pbf',
  sprite: '../sprites/ofm',
  sources: { a: { type: 'vector', url: 'tiles.json' }, b: { type: 'raster', tiles: ['https://x.test/{z}/{x}/{y}.png'] } },
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#000' } }],
};
const answer = (body: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 503, json: async () => body })) as unknown as typeof fetch;
const url = (address: string): BasemapDefinition => ({ id: 't', label: 't', attribution: '', style: () => address });

it('löst relative Adressen auf und lässt Platzhalter stehen', async () => {
  const style = await loadBasemapStyle(url('https://k.test/styles/dark/style.json'), 'dark', 'de', answer(raw));
  assert.equal(style.glyphs, 'https://k.test/styles/dark/fonts/{fontstack}/{range}.pbf');
  assert.equal(style.sprite, 'https://k.test/styles/sprites/ofm');
  assert.deepEqual(style.sources.a, { type: 'vector', url: 'https://k.test/styles/dark/tiles.json' });
  assert.deepEqual(style.sources.b, raw.sources.b);
});

it('versucht es nach einem Fehlschlag erneut', async () => {
  const basemap = url('https://k.test/spaeter.json');
  await assert.rejects(loadBasemapStyle(basemap, 'light', 'de', answer(null, false)));
  assert.equal((await loadBasemapStyle(basemap, 'light', 'de', answer(raw))).layers.length, 1);
});

it('färbt nur die dunkle Standardkarte um und lässt die Vorlage unverändert', async () => {
  const basemap = { ...osmBasemap, style: () => raw };
  const color = async (theme: 'light' | 'dark') => {
    const [layer] = (await loadBasemapStyle(basemap, theme, 'de')).layers;
    return layer?.type === 'background' ? layer.paint?.['background-color'] : null;
  };
  assert.equal(await color('dark'), '#10141a');
  assert.equal(await color('light'), '#000');
});

it('beschriftet in der Sprache der Person, auch über dem Satellitenbild', async () => {
  const { layers } = await loadBasemapStyle(satelliteBasemap, 'light', 'pt-BR');
  const fields = layers.flatMap((layer) => (layer.type === 'symbol' ? [JSON.stringify(layer.layout?.['text-field'])] : []));
  assert.ok(fields.length > 3 && fields.every((field) => field.includes('"name:pt"') && !field.includes('name_en')));
});
