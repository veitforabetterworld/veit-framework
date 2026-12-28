# @veit/map

MapLibre toolkit without React. Source-exported like the other packages (`exports` point at `src`).

**Peer dependencies:** `maplibre-gl` (^6.4). `three` only for `@veit/map/world3d`. `jspdf` (^4.2) and `html2canvas` (^1.4) only for `buildMapPdf`/`captureMapCanvas` in `@veit/map/print` (optional, loaded on demand).

## What is in it

- **Basemaps, vector first.** `osm` (OpenFreeMap), `satellite` (Esri + vector labels), `topo` (OpenTopoMap raster), `official` (basemap.de vector, Germany only), `cadastral` (state cadastral maps on basemap.de). Add your own with `rasterBasemap({...})` or a `BasemapDefinition`.
- **`createBasemapController(map, options)`** switches the whole style for a basemap or theme change and carries host layers and sources, terrain, sky, light and projection into the new style. Custom layers are not carried; add them again after `style.load`.
- **Cadastral maps of the 16 states** with zoom tiers (overview / ALKIS) and state lookup by border polygon. Source: plenivo.
- **Globe, live sun light, terrain, 3D buildings, elevation profile** (`elevationProfile(map, line)` samples `queryTerrainElevation`).
- **`@veit/map/geo`, `/import`, `/export`, `/search`, `/routing`, `/print`:** Geometrie, Dateien, Ortssuche, Routen und PDF-Druck ohne UI (Abschnitte unten).
- **`@veit/map/world3d`:** three.js scene with trees, fences, hedges, power lines, roads and trains. Host content plugs in as `World3dPlugin`.

## Configure

`configureMap` sets the defaults for maps created afterwards. `<VeitMap>` snaps that config onto the map. A later `configureMap` does not change maps that already exist. Pass `config` on `<VeitMap>` when one map needs its own terrain, traffic or anchors.

```ts
import { configureMap } from '@veit/map';

configureMap({
  terrain: { exaggeration: 1.15 },
  world3d: { detailUrl: ([w, s, e, n]) => `/api/osm/barriers?west=${w}&south=${s}&east=${e}&north=${n}` },
  overlayAnchors: ['flood-depth-raster', 'stations-points'], // new layers (buildings) go below the first one on the map
  topLayers: ['stations-points'], // stay on top after the 3D world raised its layers
});
```

Without `detailUrl` the 3D world skips fences, hedges, single trees and power lines.

## Zoom

Leaflet zoom = MapLibre zoom + 1. `tileZoomOf(map.getZoom())` does that conversion for the state services.

## Known limits

- `official` and `cadastral` show data only inside Germany (basemap.de has no data elsewhere).
- No keyless vector style for topography exists, so `topo` stays a raster.

## `@veit/map/geo` – Geometrie

Ohne MapLibre und three.js. Tupel sind immer `[lng, lat]`; Messfunktionen nehmen zusätzlich `{ lat, lng }` und
`{ lat, lon }` (`LngLatInput`). Plenivo-Code mit `[lat, lng]`-Tupeln (`mapGeodesic`) wandelt mit `swapLngLat`.

- Distanz und Richtung: `haversineDistance` (6371 km), `bearing`, `geodesicDestination(origin, bearingDeg, m)`,
  `boundsFromCoordinates(coords, paddingM)`, `boundsToBbox`.
- Großkreise: `densifyLineGeodesic`, `densifyRingGeodesic`, `unwrapLongitudes`, `unwrapClosedRing`,
  `maxEdgeMetersForMapZoom(mapLibreZoom)`.
- Formen: `geodesicCircleToRing(center, radiusM)`, `geodesicRectangleToRing(center, w, h, rotationDeg)`,
  `circleToPolygon` (32 Ecken), `closeRing`.
- Maße (Kugel mit WGS84-Halbachse): `polygonAreaSphericalM2`, `polygonAreaPlanarM2`,
  `sphericalPolygonSignedSteradians`, `polylineLengthMeters`, `polylineLengthMetersSphere`,
  `polylineBandAreaApproxM2`, `geodesicDiskAreaM2`, `geodesicSphereOutsideDiskAreaM2`, `sphereSurfaceM2`.
- Fangen: `nearestWithin(cursor, candidates, radiusM)`, `snapToNearestPoint(cursor, [{ id, position }])`
  (`VERTEX_SNAP_RADIUS_M` = 20 m).
- Ringe aus `world3d`: `ringAreaM2`, `pointInRing`, `ringBbox`.
- Kacheln: `tileBoundsLngLat(z, x, y)` (Grad), `webMercatorTileBounds(z, x, y)` (EPSG:3857-Meter, z. B. WMS-BBOX),
  `lngLatToWebMercator`, `webMercatorToLngLat`, dazu `lngToTileX`, `latToTileY`, `coveringTiles` …

## `@veit/map/import` – Dateien lesen

Gegenstück zu `/export`: GeoJSON, GPX, KML und KMZ werden zu `VeitImportDocument`. Das ist das Exportmodell
(`VeitExportDocument`) plus `format`, `folders` und je Merkmal `raw`; Export → Import → Export geht ohne Umbau.

```ts
import { readImportFile, VeitImportError } from '@veit/map/import';

try {
  const doc = await readImportFile(file); // Format aus Name/MIME, sonst aus dem Inhalt
  for (const f of doc.features) {
    // f.kind: point | line | polygon | track; f.folder, f.color, f.lineWidth …
    // f.raw: alle Eigenschaften der Quelle, z. B. plenivo_element_type – liest der Host selbst
  }
} catch (e) {
  if (e instanceof VeitImportError) showError(t(`map.import_error.${e.code}`));
}
```

- Synchron: `parseGeoJson(text)`, `parseGpx(text, { domParser? })`, `parseKml(text, { domParser? })`,
  `parseImport(text, format)`; KMZ mit `kmzToKml(bytes)` (jszip). `detectImportFormat(file)`, `sniffImportFormat`,
  `VEIT_IMPORT_ACCEPT` für `<input accept>`.
- XML: im Browser `DOMParser`; `readImportFile` nimmt ohne `DOMParser` (Node, Worker) `@xmldom/xmldom`. Für die
  synchronen Leser in Node `domParser` übergeben.
- Fehlercodes: `unsupported_format`, `geojson_invalid`, `gpx_invalid`, `kml_invalid`, `kmz_no_kml`,
  `xml_parser_missing`.
- Abbildung: GPX-Tracks mit Zeit → `track`, ohne Zeit → `line` je Segment; GPX `type` ist der Ordner. KML-Ordner =
  innerster `Folder`, Merkmale direkt im `Document` haben keinen Ordner. Höhen aus KML nur bei
  `altitudeMode` absolute. Flächen nur mit Außenring, ohne wiederholten Schlusspunkt. Multi-Geometrien werden
  einzelne Merkmale (GeoJSON und GPX: Name mit Nummer). KML-Verläufe aus `toKml` kommen als Linie plus Punkte
  zurück, GPX-Flächen als Linie (die Formate kennen es nicht anders).

## `@veit/map/search` – Ortssuche

Anbieter-Schnittstelle `VeitPlaceSearchProvider` (`search(query, { signal, near, bounds, limit, lang })` →
`VeitPlaceResult[]` mit `label`, `subtitle`, `lat`, `lng`, optional `bbox`, `kind`, `data`).

```ts
import { createPlaceSearch, nominatimProvider, photonProvider, navigateMapToSearchTarget, searchTargetForResult } from '@veit/map/search';

const search = createPlaceSearch([photonProvider(), nominatimProvider({ email: 'kontakt@example.org' })]);
const results = await search('Rathaus Erl', { near: map.getCenter(), signal });
navigateMapToSearchTarget(map, searchTargetForResult(results[0]));
```

- `mode: 'fallback'` (Standard): erster Anbieter mit Treffern gewinnt, Fehler gehen zum nächsten (wie Plenivo:
  Photon, sonst Nominatim). `mode: 'merge'`: alle parallel. `createOsmPlaceSearch()` ist Photon + Nominatim.
- Eigener Anbieter (z. B. hochwasserdienst `/v1/search/suggest` mit Pegeln und Orten): Objekt mit `id` und `search`,
  das eigene Objekt kommt in `data`, die Art in `kind`.
- Nominatim gedrosselt auf eine Anfrage je 1,1 s (je Anbieter-Instanz).
- POIs: `searchPoisAround(category, center, radiusKm)` über Overpass, `VEIT_POI_CATEGORIES`,
  `veitPoiCategoryTexts` (de/en). Unbenannte POIs haben `label` leer.
- `scoreTextMatch` für die lokale Suche in eigenen Kartenobjekten; `searchTargetForCoordinates(coords, paddingM)`.
- Fehler: `VeitSearchError` (`http_error`, `invalid_response`).

## `@veit/map/routing` – Routen

- `createOsrmClient({ baseUrl?, profile? })` → `route(waypoints)`, `table(waypoints)`, `tableRow(…)`; Zeitlimit 18 s,
  bei Fehler `null` (der Host zeigt die Luftlinie). Geometrie als `[lng, lat]`.
- Reihenfolge: `solveTsp(matrix)` (bis 9 Punkte exakt, sonst Nearest Neighbor + 2-Opt), `solveTspOnSparseGraph`,
  `getKNearestNeighbors`, `ensureConnectedNeighbors`, `orderByNearestNeighbor`, `orderByIndices`.
- `planRoundTrip(points, { router? })`: Rundtour aus OSRM-Teilstrecken (bis 5 Punkte voller Graph, sonst 4 Nachbarn);
  Punktobjekte bleiben erhalten (`orderedPoints`).

## `@veit/map/offline` – Offlinekarten

Regions of the world on the device, built and served by `@veit/map-regions`.

- `createRegionStore({ files, api })`: downloads one after the other in checked parts, goes on after an interruption,
  waits on mobile data. `RegionFiles` is the only thing a platform brings along; `createBrowserRegionFiles` for browsers.
- Browser: `registerRegionTiles(addProtocol, store, files)` once, then `bundledOsmBasemap({ assets, source: REGION_SOURCE })`
  as a basemap: tiles on the device first, OpenFreeMap otherwise. `refreshRegionTiles(map, store)` per map.
- MapLibre Native reads PMTiles itself: `regionOsmStyle({ assets, theme, regions })` with one file per region.
- Fonts and symbols (`assets/`, licences in `NOTICE.md`): `veitMapAssets()` for Vite, `copyMapAssets(dir)` for apps.

## `@veit/map/print` – PDF-Druck

```ts
import { buildMapPdf, savePdf, veitMapPrintTextsFor } from '@veit/map/print';

const doc = await buildMapPdf({
  map,
  format: 'a4', // 'a4' | 'a3' | 'current_view'
  orientation: 'landscape',
  info: { title, description, organization, author },
  legend: (bbox) => rowsVisibleIn(bbox), // [{ label, color }]
  attribution: basemapAttributionText,
  texts: veitMapPrintTextsFor(locale, { footerGenerated: t('map.pdf_generated') }),
  extraPages: async ({ doc, bounds }) => {
    // Anhänge des Hosts, z. B. Plenivo-Verkehrszeichen: doc.addPage('a4', 'p') …
  },
});
savePdf(doc, title);
```

- Seite 1: Kartenbild (300 ppi, zentriert im Seitenverhältnis), Legende oben links, Titelkasten oben rechts,
  Nordpfeil und Maßstab unten links; danach `extraPages`, zuletzt Fußzeilen auf allen Seiten.
- Die Aufnahme setzt moderne Farbwerte (Tailwind 4: `oklch`, `color-mix` …) in der Kopie als `rgba()` ein
  (`inlineLegacyColors`), sonst bricht html2canvas bei HTML-Markern mit Theme-Farben ab.
- Bausteine einzeln: `captureMapCanvas`, `cropCanvasToPageAspect`, `printRegionBounds`, `drawInfoBox`,
  `drawLegendBox`, `drawNorthAndScale`, `drawScaleBar`, `drawNorthArrow`, `drawFooters`; Rechnungen ohne DOM:
  `pageDimensionsMm`, `cropRectForPageAspect`, `captureScaleForPage`, `pickScaleBar`, `scaleBarForPage`.
- Der Maßstabsbalken hat die Breite der beschrifteten Strecke (Plenivo beschriftete den festen Balken mit einer
  gerundeten Strecke).
- Texte: `veitMapPrintTexts` (de/en), `footerPage` mit `{n}`/`{m}` (auch `{{n}}`/`{{m}}`).
