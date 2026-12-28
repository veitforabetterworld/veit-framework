# @veit/map

MapLibre toolkit without React. Source-exported like the other packages (`exports` point at `src`).

**Peer dependencies:** `maplibre-gl` (^6.4; apps use only its types). `three` only for `@veit/map/world3d`.

## What is in it

- **A map is data.** A basemap style plus an ordered list of `VeitMapContent`: shapes (`data`, `layers`, `press`, `cluster`) or tiles (`source`, `layers`), each on top, `underLabels` or `underContent`. Website, app, globe and print draw the same list.
- **Basemaps, vector first.** `osm` (OpenFreeMap), `satellite` (Esri + vector labels), `topo` (OpenTopoMap raster), `official` (basemap.de vector, Germany only), `cadastral` (state cadastral maps on basemap.de; `tilesAt` picks the state). Add your own with `rasterBasemap({...})` or a `BasemapDefinition`.
- **`@veit/map/web`:** `createWebMap` shows such a scene with MapLibre GL, with globe, live sun light, terrain and sky; `webMapImage` renders it off screen. `@veit/react-map` uses both, apps do not need them.
- **`@veit/map/geo`, `/import`, `/export`, `/search`, `/routing`, `/print`:** Geometrie, Dateien, Ortssuche, Routen und Druckseite ohne UI (Abschnitte unten).
- **`@veit/map/world3d`:** three.js scene with trees, fences, hedges, power lines, roads and trains. Host content plugs in as `World3dPlugin`.

## Configure

`configureMap` applies to every map of the app; call it once at start.

```ts
import { configureMap } from '@veit/map';

configureMap({
  appUrl: 'https://example.org/', // sent along by the Android app; some tile servers refuse requests without it
  terrain: { exaggeration: 1.15 },
  world3d: { detailUrl: ([w, s, e, n]) => `/api/osm/barriers?west=${w}&south=${s}&east=${e}&north=${n}` },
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
import { createPlaceSearch, nominatimProvider, photonProvider } from '@veit/map/search';

const search = createPlaceSearch([photonProvider(), nominatimProvider({ email: 'kontakt@example.org' })]);
const results = await search('Rathaus Erl', { near, signal });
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

## `@veit/map/print` – Druckseite

`printHtml` baut die Seite: Kartenbild, Legende, Titelkasten, Nordpfeil, Maßstab, Quellen, dazu `marks` (HTML an einer
Stelle der Karte, Lage aus `printMarkPosition`) und `sheets` (weitere Seiten der App). `printPage`, `fitMapAspect` und
`printScale` rechnen Format, Ausschnitt und Maßstab. Das Popup dazu ist `VeitMapPrint` in `@veit/react-map`.
