import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveVeitAnchoredPosition, VEIT_ANCHORED_SHEET_BELOW_PX, veitAnchoredAsSheet } from './anchoredPosition.js';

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

describe('veitAnchoredAsSheet', () => {
  it('is a sheet below the compact boundary (700 px)', () => {
    assert.equal(VEIT_ANCHORED_SHEET_BELOW_PX, 700);
    assert.equal(veitAnchoredAsSheet(375), true);
    assert.equal(veitAnchoredAsSheet(699), true);
    assert.equal(veitAnchoredAsSheet(700), false);
    assert.equal(veitAnchoredAsSheet(1280), false);
  });

  it('keeps the popover until more than 8 px below the boundary', () => {
    assert.equal(veitAnchoredAsSheet(695, false), false);
    assert.equal(veitAnchoredAsSheet(692, false), false);
    assert.equal(veitAnchoredAsSheet(691.9, false), true);
    assert.equal(veitAnchoredAsSheet(695, true), true);
    assert.equal(veitAnchoredAsSheet(700, true), false);
  });
});
