import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasModernColor, replaceModernColors } from './index.js';

describe('Farben für html2canvas', () => {
  it('erkennt moderne Farbfunktionen', () => {
    assert.ok(hasModernColor('oklch(0.7 0.1 20)'));
    assert.ok(hasModernColor('color-mix(in oklab, red 95%, transparent)'));
    assert.ok(!hasModernColor('rgb(1, 2, 3)'));
    assert.ok(!hasModernColor('#fff'));
  });

  it('ersetzt verschachtelte Funktionen als Ganzes, auch in Schatten', () => {
    const seen: string[] = [];
    const out = replaceModernColors('0 1px 2px oklch(0 0 0 / 0.1), 0 0 0 1px color-mix(in oklab, oklch(1 0 0) 50%, transparent)', (c) => {
      seen.push(c);
      return 'rgba(0, 0, 0, 1)';
    });
    assert.equal(out, '0 1px 2px rgba(0, 0, 0, 1), 0 0 0 1px rgba(0, 0, 0, 1)');
    assert.deepEqual(seen, ['oklch(0 0 0 / 0.1)', 'color-mix(in oklab, oklch(1 0 0) 50%, transparent)']);
  });
});
