import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveVeitAnchoredPosition } from './anchoredPosition.js';

const viewport = { width: 1000, height: 800 };
const panel = { width: 300, height: 200 };

describe('resolveVeitAnchoredPosition', () => {
  it('opens below a click point', () => {
    assert.deepEqual(resolveVeitAnchoredPosition({ x: 100, y: 100, width: 0, height: 0 }, panel, viewport), {
      left: 100,
      top: 108,
    });
  });

  it('opens below an element', () => {
    assert.deepEqual(resolveVeitAnchoredPosition({ x: 100, y: 100, width: 80, height: 40 }, panel, viewport), {
      left: 100,
      top: 148,
    });
  });

  it('flips above when there is no room below', () => {
    assert.deepEqual(resolveVeitAnchoredPosition({ x: 100, y: 700, width: 0, height: 0 }, panel, viewport), {
      left: 100,
      top: 492,
    });
  });

  it('stays inside the window on the right and when neither side fits', () => {
    assert.deepEqual(
      resolveVeitAnchoredPosition({ x: 950, y: 300, width: 0, height: 0 }, { width: 300, height: 700 }, viewport),
      { left: 692, top: 92 },
    );
    assert.deepEqual(
      resolveVeitAnchoredPosition({ x: 0, y: 0, width: 0, height: 0 }, { width: 1200, height: 900 }, viewport),
      { left: 8, top: 8 },
    );
  });
});
