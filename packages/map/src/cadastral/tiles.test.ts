import assert from 'node:assert/strict';
import { it } from 'node:test';
import { cadastralTiles } from './tiles.js';

it('nimmt die Flurkarte des Landes und wechselt mit dem Zoom', () => {
  const [near] = cadastralTiles([13.405, 52.52], 17);
  const [far] = cadastralTiles([13.405, 52.52], 11);
  assert.ok(near && far && near.id !== far.id);
  assert.match((near.source as { tiles: string[] }).tiles[0]!, /LAYERS=a_alkis_raster.*BBOX=\{bbox-epsg-3857\}$/);
  assert.equal(cadastralTiles([13.41, 52.53], 17)[0]!.id, near.id);
});

it('zeigt außerhalb Deutschlands nichts', () => assert.deepEqual(cadastralTiles([2.352, 48.856], 17), []));
