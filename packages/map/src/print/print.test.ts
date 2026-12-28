import assert from 'node:assert/strict';
import { it } from 'node:test';
import { fitMapAspect, mapAspect, printFileName, printHtml, printImageSize, printMarkPosition, printPage, printScale } from './index.js';

const bounds: [number, number, number, number] = [11, 49, 11.1, 49.05];

it('Seitenmaße, auch nach der Form des Ausschnitts', () => {
  assert.deepEqual(printPage('a4', 'landscape', bounds), { widthMm: 297, heightMm: 210 });
  assert.deepEqual(printPage('a3', 'portrait', bounds), { widthMm: 297, heightMm: 420 });
  const view = printPage('view', 'portrait', bounds);
  assert.equal(view.widthMm, 297);
  assert.ok(Math.abs(view.widthMm / view.heightMm - mapAspect(bounds)) < 1e-9);
  assert.deepEqual(printImageSize({ widthMm: 420, heightMm: 297 }), { width: 1600, height: 1131 });
});

it('bringt den Ausschnitt mittig in Form', () => {
  for (const aspect of [0.5, 2]) {
    const cropped = fitMapAspect(bounds, aspect, 'crop');
    const extended = fitMapAspect(bounds, aspect, 'extend');
    assert.ok(Math.abs(mapAspect(cropped) - aspect) < 1e-6 && Math.abs(mapAspect(extended) - aspect) < 1e-6);
    assert.ok(cropped[0] >= bounds[0] - 1e-9 && cropped[1] >= bounds[1] - 1e-9);
    assert.ok(extended[0] <= bounds[0] + 1e-9 && extended[1] <= bounds[1] + 1e-9);
    assert.ok(Math.abs(cropped[0] + cropped[2] - 22.1) < 1e-9);
  }
});

it('Maßstab über eine runde Strecke', () => {
  // 0,1° sind auf 49° rund 7,3 km auf 297 mm; auf 45 mm passt gut 1 km.
  const scale = printScale(bounds, 297);
  assert.deepEqual([scale.label, scale.parts], ['1 km', 5]);
  assert.ok(scale.widthMm > 38 && scale.widthMm < 45);
});

it('Marker nur im Ausschnitt', () => {
  assert.deepEqual(printMarkPosition(bounds, [12, 49]), null);
  const corner = printMarkPosition(bounds, [11, 49.05])!;
  assert.ok(Math.abs(corner.x) < 1e-9 && Math.abs(corner.y) < 1e-9);
});

it('maskiert fremden Text', () => {
  const html = printHtml({ locale: 'de', page: { widthMm: 297, heightMm: 210 }, image: 'data:,', info: { title: '<b>"A"</b>', author: 'B & C' }, legend: [{ label: '<i>', color: '"red' }], scale: printScale(bounds, 297), credits: ['© <x>'] });
  for (const bad of ['<b>', '"A"', '<i>&', '"red', '<x>', 'B & C']) assert.ok(!html.includes(bad), bad);
  assert.ok(html.includes('Legende') && html.includes('© B &#38; C'));
  assert.equal(printFileName(' a/b: c '), 'a b c.pdf');
});
