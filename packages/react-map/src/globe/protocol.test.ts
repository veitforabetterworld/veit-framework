import assert from 'node:assert/strict';
import { it } from 'node:test';
import { globeWanted, toGlobeScript } from './protocol.ts';

it('wechselt ohne Flackern zwischen Globus und Karte', () => {
  assert.deepEqual([globeWanted(5.7, false), globeWanted(5.7, true), globeWanted(5.4, false), globeWanted(6, true)], [false, true, true, false]);
});

it('maskiert spitze Klammern', () => {
  const script = toGlobeScript({ type: 'camera', camera: { center: [0, 0], zoom: 1, bearing: 0, pitch: 0, note: '</script>' } as never });
  assert.ok(!script.includes('<'));
});
