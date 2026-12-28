import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import JSZip from 'jszip';
import { exportDocument, type VeitExportDocument } from '../export/index.js';
import {
  detectImportFormat,
  kmzToKml,
  parseGeoJson,
  parseGpx,
  parseImport,
  parseKml,
  readImportFile,
  sniffImportFormat,
  VeitImportError,
  type VeitXmlImportOptions,
} from './index.js';

const xml: VeitXmlImportOptions = { domParser: DOMParser as unknown as VeitXmlImportOptions['domParser'] };

const doc: VeitExportDocument = {
  name: 'Plan & Co',
  description: 'Beschreibung',
  features: [
    { kind: 'point', name: 'Start', color: '#e11d48', point: { lat: 49.5, lon: 10.8 }, folder: 'Ebene 1', properties: { plenivo_element_type: 'traffic_post' } },
    { kind: 'line', name: 'Weg', color: '#2563eb', lineWidth: 4, points: [{ lat: 49.5, lon: 10.8 }, { lat: 49.6, lon: 10.9 }] },
    { kind: 'polygon', name: 'Fläche', color: '#16a34a', fillOpacity: 0.4, ring: [{ lat: 49, lon: 10 }, { lat: 49, lon: 11 }, { lat: 50, lon: 11 }] },
    {
      kind: 'track',
      name: 'Fahrt',
      segments: [[{ lat: 49.1, lon: 10.1, alt: 300, time: '2026-11-09T10:00:00Z' }, { lat: 49.2, lon: 10.2, alt: 301, time: '2026-11-09T10:05:00Z' }]],
    },
  ],
};

describe('Rundreise Export → Import', () => {
  it('GeoJSON behält Art, Name, Farbe, Ordner, Eigenschaften und Zeiten', () => {
    const back = parseGeoJson(exportDocument(doc, 'geojson'));
    assert.equal(back.name, 'Plan & Co');
    assert.equal(back.description, 'Beschreibung');
    assert.deepEqual(back.folders, ['Ebene 1']);
    assert.deepEqual(back.features.map((f) => f.kind), ['point', 'line', 'polygon', 'track']);
    const [pt, line, poly, track] = back.features;
    assert.equal(pt!.color, '#e11d48');
    assert.equal(pt!.folder, 'Ebene 1');
    assert.equal(pt!.raw.plenivo_element_type, 'traffic_post');
    assert.deepEqual(pt!.properties, { plenivo_element_type: 'traffic_post' });
    assert.equal(line!.lineWidth, 4);
    assert.equal(poly!.kind === 'polygon' && poly!.ring.length, 3);
    assert.equal(poly!.fillOpacity, 0.4);
    assert.equal(track!.kind === 'track' && track!.segments[0]![1]!.time, '2026-11-09T10:05:00Z');
    assert.equal(track!.kind === 'track' && track!.segments[0]![0]!.alt, 300);
    // erneut exportierbar ohne Umbau
    assert.equal(exportDocument(back, 'geojson'), exportDocument(parseGeoJson(exportDocument(back, 'geojson')), 'geojson'));
  });

  it('GPX: Wegpunkt, Linie, Fläche als Linie, Track mit Zeit', () => {
    const back = parseGpx(exportDocument(doc, 'gpx'), xml);
    assert.equal(back.name, 'Plan & Co');
    assert.equal(back.creator, 'veit-framework');
    assert.deepEqual(back.features.map((f) => f.kind), ['point', 'line', 'line', 'track']);
    assert.equal(back.features[0]!.folder, 'Ebene 1');
    assert.equal(back.features[0]!.raw.plenivo_element_type, 'traffic_post');
    const track = back.features[3]!;
    assert.ok(track.kind === 'track');
    assert.equal(track.segments[0]![0]!.alt, 300);
  });

  it('KML: Ordner, Stil und ExtendedData', () => {
    const back = parseKml(exportDocument(doc, 'kml'), xml);
    assert.equal(back.name, 'Plan & Co');
    const start = back.features.find((f) => f.name === 'Start')!;
    assert.equal(start.kind, 'point');
    assert.equal(start.folder, 'Ebene 1');
    assert.equal(start.color, '#e11d48');
    assert.equal(start.raw.plenivo_element_type, 'traffic_post');
    const weg = back.features.find((f) => f.name === 'Weg')!;
    assert.equal(weg.lineWidth, 4);
    assert.equal(weg.color, '#2563eb');
    const flaeche = back.features.find((f) => f.name === 'Fläche')!;
    assert.ok(flaeche.kind === 'polygon');
    assert.equal(flaeche.ring.length, 3);
    assert.equal(flaeche.fillOpacity, 0.4);
    assert.equal(flaeche.ring[0]!.alt, undefined);
  });
});

describe('GPX', () => {
  it('liest Wegpunkte und Tracks ohne Namensraum, Extensions in raw', () => {
    const gpx = `<?xml version="1.0"?><gpx version="1.0"><name>Tour</name>
      <wpt lat="49.1" lon="11.1"><name>A</name><cmt>Notiz</cmt><extensions><plenivo_element_type>traffic_post</plenivo_element_type></extensions></wpt>
      <trk><name>T</name><trkseg><trkpt lat="49" lon="11"/><trkpt lat="49.1" lon="11.1"/></trkseg><trkseg><trkpt lat="50" lon="11"/><trkpt lat="50.1" lon="11.1"/></trkseg></trk>
      <rte><name>R</name><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>`;
    const d = parseGpx(gpx, xml);
    assert.equal(d.name, 'Tour');
    assert.deepEqual(
      d.features.map((f) => [f.kind, f.name]),
      [['point', 'A'], ['line', 'T 1'], ['line', 'T 2'], ['line', 'R']],
    );
    assert.equal(d.features[0]!.description, 'Notiz');
    assert.equal(d.features[0]!.raw.plenivo_element_type, 'traffic_post');
  });

  it('kaputtes XML → gpx_invalid', () => {
    assert.throws(() => parseGpx('<gpx><wpt', xml), (e) => e instanceof VeitImportError && e.code === 'gpx_invalid');
    assert.throws(() => parseGpx('<kml/>', xml), (e) => e instanceof VeitImportError && e.code === 'gpx_invalid');
  });
});

describe('GeoJSON', () => {
  it('Multi-Geometrien werden einzeln, Namen nummeriert; layer als Ordner', () => {
    const d = parseGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        properties: { name: 'Doc' },
        features: [
          { type: 'Feature', properties: { name: 'M', layer: 'L1', color: '#abc' }, geometry: { type: 'MultiPoint', coordinates: [[1, 2], [3, 4]] } },
          { type: 'Feature', properties: null, geometry: { type: 'MultiPolygon', coordinates: [[[[0, 0], [1, 0], [1, 1], [0, 0]]]] } },
          { type: 'Feature', properties: {}, geometry: null },
        ],
      }),
    );
    assert.equal(d.name, 'Doc');
    assert.deepEqual(d.features.map((f) => f.name ?? null), ['M 1', 'M 2', null]);
    assert.equal(d.features[0]!.color, '#aabbcc');
    assert.deepEqual(d.folders, ['L1']);
    assert.equal(d.features[2]!.kind, 'polygon');
  });

  it('kein JSON / kein GeoJSON → geojson_invalid', () => {
    for (const t of ['{', '[]', '{"type":"Foo"}']) {
      assert.throws(() => parseGeoJson(t), (e) => e instanceof VeitImportError && e.code === 'geojson_invalid');
    }
  });
});

describe('KML', () => {
  it('StyleMap, MultiGeometry, Placemark außerhalb von Document, gx:Track', () => {
    const kml = `<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document><name>D</name>
      <Style id="s"><LineStyle><color>ff0000ff</color><width>2</width></LineStyle></Style>
      <StyleMap id="m"><Pair><key>normal</key><styleUrl>#s</styleUrl></Pair></StyleMap>
      <Folder><name>F</name><Folder><name>G</name>
        <Placemark><name>MG</name><styleUrl>#m</styleUrl><MultiGeometry><Point><coordinates>1,2</coordinates></Point><LineString><coordinates>1,2 3,4</coordinates></LineString></MultiGeometry></Placemark>
      </Folder></Folder>
      <Placemark><name>Tr</name><gx:Track><when>2026-01-01T00:00:00Z</when><when>2026-01-01T00:01:00Z</when><gx:coord>1 2 3</gx:coord><gx:coord>1.1 2.1 4</gx:coord></gx:Track></Placemark>
      </Document></kml>`;
    const d = parseKml(kml, xml);
    assert.equal(d.name, 'D');
    assert.deepEqual(d.folders, ['F', 'G']);
    assert.deepEqual(d.features.map((f) => [f.kind, f.folder ?? null, f.color ?? null]), [
      ['point', 'G', '#ff0000'],
      ['line', 'G', '#ff0000'],
      ['track', null, null],
    ]);
    assert.equal(d.features[1]!.lineWidth, 2);
  });

  it('kein KML → kml_invalid', () => {
    assert.throws(() => parseKml('<gpx/>', xml), (e) => e instanceof VeitImportError && e.code === 'kml_invalid');
  });
});

describe('Dateien', () => {
  it('erkennt Format aus Name, MIME und Inhalt', () => {
    assert.equal(detectImportFormat({ name: 'a.KMZ' }), 'kmz');
    assert.equal(detectImportFormat({ name: 'a.json' }), 'geojson');
    assert.equal(detectImportFormat({ name: 'x', type: 'application/gpx+xml' }), 'gpx');
    assert.equal(detectImportFormat({ name: 'x.txt' }), null);
    assert.equal(sniffImportFormat('<?xml version="1.0"?>\n<gpx version="1.1">'), 'gpx');
    assert.equal(sniffImportFormat(new Uint8Array([0x50, 0x4b, 3, 4])), 'kmz');
    assert.equal(parseImport('{"type":"FeatureCollection","features":[]}', 'geojson').features.length, 0);
  });

  it('KML: was ohne Farbe exportiert wurde, bleibt ohne Farbe', async () => {
    const line = { kind: 'line' as const, points: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] };
    const kml = exportDocument({ name: 'x', features: [line, { ...line, color: '#808080' }] }, 'kml');
    const { features } = await readImportFile(Object.assign(new Blob([kml]), { name: 'x.kml' }));
    assert.deepEqual(features.map(({ color }) => color), [undefined, '#808080']);
  });

  it('KMZ entpacken und lesen (Fallback auf @xmldom/xmldom ohne DOMParser)', async () => {
    const zip = new JSZip();
    zip.file('doc.kml', exportDocument(doc, 'kml'));
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    assert.match(await kmzToKml(bytes), /<kml/);
    const file = Object.assign(new Blob([new Uint8Array(bytes)]), { name: 'plan.kmz' });
    const d = await readImportFile(file);
    assert.equal(d.format, 'kmz');
    assert.equal(d.name, 'Plan & Co');
    await assert.rejects(readImportFile(Object.assign(new Blob(['hallo']), { name: 'x.txt' })), (e) => e instanceof VeitImportError && e.code === 'unsupported_format');
    const empty = new JSZip();
    empty.file('a.txt', 'x');
    await assert.rejects(kmzToKml(await empty.generateAsync({ type: 'uint8array' })), (e) => e instanceof VeitImportError && e.code === 'kmz_no_kml');
  });
});
