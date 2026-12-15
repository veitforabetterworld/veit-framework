import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bindMapConfig, configureMap, getMapConfig } from './config.js';

describe('map config', () => {
  it('snaps each owner to its own values', () => {
    const before = getMapConfig();
    const left = {};
    const right = {};
    try {
      bindMapConfig(left, { terrain: { exaggeration: 2 } });
      bindMapConfig(right, { terrain: { exaggeration: 4 }, world3d: { traffic: false } });
      configureMap({ terrain: { exaggeration: 9 } });
      assert.equal(getMapConfig(left).terrain.exaggeration, 2);
      assert.equal(getMapConfig(right).terrain.exaggeration, 4);
      assert.equal(getMapConfig(right).world3d.traffic, false);
      assert.equal(getMapConfig(left).world3d.traffic, before.world3d.traffic);
      assert.equal(getMapConfig().terrain.exaggeration, 9);
    } finally {
      configureMap({
        terrain: { ...before.terrain },
        buildings3d: before.buildings3d,
        waterEmphasis: before.waterEmphasis,
        world3d: { ...before.world3d },
        overlayAnchors: before.overlayAnchors,
        topLayers: before.topLayers,
      });
    }
  });

  it('leaves water emphasis off unless the app or the map turns it on', () => {
    assert.equal(getMapConfig().waterEmphasis, false);
    const plain = {};
    const river = {};
    bindMapConfig(plain);
    bindMapConfig(river, { waterEmphasis: true });
    assert.equal(getMapConfig(plain).waterEmphasis, false);
    assert.equal(getMapConfig(river).waterEmphasis, true);
  });
});
