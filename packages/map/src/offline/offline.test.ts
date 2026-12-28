import assert from 'node:assert/strict';
import { it } from 'node:test';
import { bundledOsmBasemap, regionOsmStyle } from './osmStyle.js';

it('draws the standard map from the app itself, and natively every region with its own source', () => {
  const basemap = bundledOsmBasemap({ assets: 'https://x/map-assets', source: { type: 'vector', tiles: ['t'] } });
  const online = basemap.style('light');
  assert.ok(typeof online !== 'string' && !JSON.stringify(online).includes('__TILEJSON_DOMAIN__'));
  const regions = ['world', 'hessen', 'thueringen'].map((id) => ({ id, url: `pmtiles://${id}` }));
  for (const theme of ['light', 'dark'] as const) {
    const style = regionOsmStyle({ assets: 'asset://map-assets', theme, locale: 'de', regions });
    assert.ok(!JSON.stringify(style.layers).includes('name_en'));
    assert.equal(new Set(style.layers.map((l) => l.id)).size, style.layers.length);
    for (const layer of style.layers) {
      if (!('source' in layer)) continue;
      assert.ok(style.sources[layer.source as string], layer.id);
      if (layer.id.endsWith(':world')) assert.ok(layer.maxzoom! <= 6);
      else assert.ok(layer.minzoom! >= 6);
    }
  }
});
