import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveAnchoredPosition, POPUP_SHEET_BELOW_PX, popupAsSheet } from './anchoredPosition.js';

const viewport = { width: 1000, height: 800 };
const panel = { width: 300, height: 200 };

describe('resolveAnchoredPosition', () => {
  it('opens below a click point', () => {
    assert.deepEqual(resolveAnchoredPosition({ x: 100, y: 100, width: 0, height: 0 }, panel, viewport), {
      left: 100,
      top: 108,
    });
  });

  it('opens below an element', () => {
    assert.deepEqual(resolveAnchoredPosition({ x: 100, y: 100, width: 80, height: 40 }, panel, viewport), {
      left: 100,
      top: 148,
    });
  });

  it('flips above when there is no room below', () => {
    assert.deepEqual(resolveAnchoredPosition({ x: 100, y: 700, width: 0, height: 0 }, panel, viewport), {
      left: 100,
      top: 492,
    });
  });

  it('stays inside the window on the right and when neither side fits', () => {
    assert.deepEqual(
      resolveAnchoredPosition({ x: 950, y: 300, width: 0, height: 0 }, { width: 300, height: 700 }, viewport),
      { left: 692, top: 92 },
    );
    assert.deepEqual(
      resolveAnchoredPosition({ x: 0, y: 0, width: 0, height: 0 }, { width: 1200, height: 900 }, viewport),
      { left: 8, top: 8 },
    );
  });
});

describe('popupAsSheet', () => {
  it('is a sheet below the compact boundary (700 px)', () => {
    assert.equal(POPUP_SHEET_BELOW_PX, 700);
    assert.equal(popupAsSheet(375), true);
    assert.equal(popupAsSheet(699), true);
    assert.equal(popupAsSheet(700), false);
    assert.equal(popupAsSheet(1280), false);
  });

  it('keeps the popover until more than 8 px below the boundary', () => {
    assert.equal(popupAsSheet(695, false), false);
    assert.equal(popupAsSheet(692, false), false);
    assert.equal(popupAsSheet(691.9, false), true);
    assert.equal(popupAsSheet(695, true), true);
    assert.equal(popupAsSheet(700, true), false);
  });
});
