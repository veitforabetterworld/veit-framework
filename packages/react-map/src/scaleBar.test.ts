import assert from 'node:assert/strict';
import { it } from 'node:test';
import { scaleBar } from './scaleBar.ts';

it('nimmt runde Längen und passt in den Platz', () => {
  assert.deepEqual(scaleBar(14, 50), { width: 65, label: '200 m' });
  assert.equal(scaleBar(10, 50).label, '2 km');
  assert.equal(scaleBar(23, 0).label, '50 cm');
  for (let zoom = 1; zoom < 22; zoom += 0.7) {
    const { width } = scaleBar(zoom, 51);
    assert.ok(width > 30 && width <= 96, `${zoom}: ${width}`);
  }
});
