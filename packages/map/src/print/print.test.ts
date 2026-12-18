import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { jsPDF } from 'jspdf';
import {
  captureScaleForPage,
  cropRectForPageAspect,
  drawFooters,
  drawInfoBox,
  drawLegendBox,
  drawNorthAndScale,
  hexToRgb,
  pageDimensionsMm,
  pickScaleBar,
  printRegionFractions,
  sanitizePdfFileName,
  scaleBarForPage,
  scaleBarSegmentCount,
  veitMapPrintTextsFor,
} from './index.js';

describe('Seiten und Zuschnitt', () => {
  it('Formate und Ausrichtung', () => {
    assert.deepEqual(pageDimensionsMm('a4', 'landscape'), { widthMm: 297, heightMm: 210 });
    assert.deepEqual(pageDimensionsMm('a3', 'portrait'), { widthMm: 297, heightMm: 420 });
    const cv = pageDimensionsMm('current_view', 'landscape', { width: 96, height: 192 });
    assert.ok(Math.abs(cv.widthMm - 25.4) < 1e-9 && Math.abs(cv.heightMm - 50.8) < 1e-9);
    assert.deepEqual(pageDimensionsMm('current_view', 'landscape', null), { widthMm: 210, heightMm: 297 });
  });

  it('zentrierter Ausschnitt im Seitenverhältnis', () => {
    assert.deepEqual(cropRectForPageAspect(2000, 1000, 1), { sx: 500, sy: 0, sw: 1000, sh: 1000 });
    assert.deepEqual(cropRectForPageAspect(1000, 2000, 1), { sx: 0, sy: 500, sw: 1000, sh: 1000 });
    assert.deepEqual(printRegionFractions(2000, 1000, 1), [0.25, 0, 0.75, 1]);
  });

  it('Aufnahmeskala: 300 ppi, begrenzt durch die Kantenlänge', () => {
    const s = captureScaleForPage({ width: 1000, height: 707 }, { widthMm: 297, heightMm: 210 });
    assert.ok(s > 3.4 && s < 3.6, String(s));
    assert.equal(captureScaleForPage({ width: 1000, height: 707 }, { widthMm: 297, heightMm: 210 }, { maxEdgePx: 2000 }), 2);
  });
});

describe('Maßstab', () => {
  it('runde Strecke und ruhige Teilung', () => {
    assert.deepEqual(pickScaleBar(600), { meters: 500, label: '500 m', segmentCount: 5 });
    assert.deepEqual(pickScaleBar(2500), { meters: 2000, label: '2 km', segmentCount: 5 });
    assert.equal(scaleBarSegmentCount(25), 5);
    assert.equal(scaleBarSegmentCount(2), 2);
    assert.equal(scaleBarSegmentCount(0), 4);
    assert.equal(pickScaleBar(0.5).meters, 1);
  });

  it('Balkenbreite entspricht der Strecke', () => {
    const bar = scaleBarForPage({ west: 11, east: 11.1, centerLat: 49 }, 297);
    // 0,1° bei 49° ≈ 7,29 km auf 297 mm; Balken bis 45 mm ≈ 1,1 km → 1 km
    assert.equal(bar.label, '1 km');
    assert.ok(bar.widthMm > 40 && bar.widthMm <= 45, String(bar.widthMm));
  });
});

describe('Zeichnen mit jsPDF', () => {
  it('Kästen, Nordpfeil, Maßstab und Fußzeilen auf mehreren Seiten', () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    const infoBottom = drawInfoBox(doc, 297, { title: 'Plan', description: 'Zeile 1\nZeile 2', organization: 'Verein', author: 'Jemand' });
    assert.ok(infoBottom > 20);
    const legendBottom = drawLegendBox(doc, 6, 6, 58, [{ label: 'Absperrung', color: '#e11d48' }, { label: 'Umleitung', color: 'abc' }], 'Legende');
    assert.ok(legendBottom > 6);
    assert.equal(drawLegendBox(doc, 6, 6, 58, [], 'Legende'), 6);
    drawNorthAndScale(doc, 8, 202, { widthMm: 40, label: '1 km', segmentCount: 5 });
    doc.addPage('a4', 'p');
    drawFooters(doc, { footerPage: 'Seite {{n}} von {{m}}', footerGenerated: 'Erstellt mit Mapvesa' }, '© OpenStreetMap');
    assert.equal(doc.getNumberOfPages(), 2);
    const out = doc.output();
    assert.match(out, /Seite 2 von 2/);
    assert.match(out, /Plan/);
  });

  it('Hilfen', () => {
    assert.deepEqual(hexToRgb('#abc'), [170, 187, 204]);
    assert.deepEqual(hexToRgb('x'), [100, 116, 139]);
    assert.equal(sanitizePdfFileName(' a/b:c '), 'a_b_c');
    assert.equal(veitMapPrintTextsFor('en-GB').legendTitle, 'Legend');
    assert.equal(veitMapPrintTextsFor('de', { footerGenerated: 'X' }).footerGenerated, 'X');
  });
});
