import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  OVERLAY_Z_STEP,
  acquireOverlayLayer,
  releaseOverlayLayer,
} from './overlayLayerStack.js';

describe('overlayLayerStack', () => {
  it('assigns increasing bases and resets when empty', () => {
    const a = {};
    const b = {};
    const baseA = acquireOverlayLayer(a);
    const baseB = acquireOverlayLayer(b);
    assert.equal(baseB, baseA + OVERLAY_Z_STEP);
    releaseOverlayLayer(a);
    releaseOverlayLayer(b);
    const baseC = acquireOverlayLayer({});
    assert.equal(baseC, 200 + OVERLAY_Z_STEP);
  });
});
