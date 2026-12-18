# @veit/react-map

`<VeitMap>` on top of `@veit/map`.

**Peer dependencies:** `react`, `maplibre-gl`, `@veit/map`, `@veit/react-controls` (for `BasemapSwitcher`, search and print form). Printing needs `jspdf` and `html2canvas`, the optional peers of `@veit/map/print`.

```tsx
<VeitMap
  basemap={basemap}            // controlled, the host persists it
  extraBasemaps={[landuse]}    // after the built-ins
  theme={theme}                // 'light' | 'dark', switching keeps camera and host layers
  projection="globe"
  initialView={{ center: [10.45, 51.16], zoom: 6.2, pitch: 40 }}
  world3d={world3d}            // anything with attach(map) / dispose(map); a later value is attached
  config={{ terrain: { exaggeration: 1.4 } }} // this map only, over configureMap
  mapOptions={{ maxZoom: 20 }} // passed to new maplibregl.Map
  onStyleReady={(map, reason) => { /* add host layers; runs after every style load */ }}
  onMapReady={(map) => { /* once */ }}
>
  <MyOverlay />                {/* useMap() / useMapLayer() inside */}
</VeitMap>
```

- `projection`, `terrain`, `buildings3d`, `liveSun` and `world3d` apply on style load and again when the prop changes.
- `onStyleReady` runs after the first load and after every basemap or theme switch. Ordinary layers and sources survive a switch. Image sources and custom layers do not; put those in `useMapLayer`.
- `useMap()` / `useVeitMap()` / `useMapEvent()` / `useMapLayer()` for children, `ref.getMap()` from outside. Overlays use `useVeitMapOptional()` (null until the map exists).
- `VeitMarker` follows a changed `position` (not while dragged). Shapes remove their layers on unmount.
- `devHandle` is removed from `window` when the map unmounts.
## BasemapSwitcher

`BasemapSwitcher` is a button group, one button per entry in `basemaps` plus `extraBasemaps`. It is controlled: pass the current id and `onChange`. The switcher does not call `setStyle`. `<VeitMap basemap={id}>` owns the style change and keeps the camera and host layers.

## Search

`VeitMapSearch` is the map search box. It searches places through `@veit/map/search` and the host's own objects.

```tsx
const search = useMemo(() => createPlaceSearch([stationProvider, photonProvider()], { mode: 'merge' }), []);

<VeitMap overlays={{ topStart: (
  <VeitMapSearch
    search={search}                     // default: OpenStreetMap (Photon, then Nominatim); null = local only
    local={(q) => veitLocalSearch(elements, q, {
      name: (e) => e.name,
      description: (e) => e.description,
      hit: (e) => ({ id: `el-${e.id}`, subtitle: typeLabel(e), target: searchTargetForCoordinates(e.coordinates, 20) }),
    })}
    onSelect={(hit) => hit.group === 'local' && openElement(hit.data)}
    locale={locale}
  />
) }} />
```

- `variant="floating"` (default) is a glass button that opens into a field. `variant="field"` is an open field, for example in a header. Outside `<VeitMap>`, pass `map`.
- Results are grouped: own objects (`local`) first, then places, then any other `group` a host provider sets (`groupLabels`). Arrow keys move, Enter picks the active or first hit, Escape closes.
- Picking a hit moves the map with `frame` (dock inset, tilt). Without a map context it uses `navigateMapToSearchTarget`. A hit with `target: null` does not move the map.
- The active point hit shows as a dot on the map (`preview`). OSM hits get the attribution line.
- `renderHit` draws a custom row (badges). Texts: `texts` over `veitMapSearchTexts.de/en`.
- `useVeitMapSearch` is the state without UI (debounce, abort, loading, `failed`). `VeitMapSearchPreview` shows a result list on the map, with an optional search radius (POI category search).

## Location

The `locate` button of `<VeitMap>` uses `requestVeitGeolocation`: first coarse (network), then precise (GPS), then a short watch. It flies there and shows `VeitLocationMarker`. A denial stops at once. `onLocated(lngLat, position)` gets accuracy and heading.

```tsx
const geo = useVeitGeolocation({ watch: editingPoint, heading: editingPoint, paused: dragging });
<VeitLocationMarker position={geo.position} heading={geo.heading} />
<button onClick={() => geo.locate()}>…</button>
```

The marker is a blue dot, or an arrow when a heading is known, plus an accuracy circle in metres (at most 5 km). Hosts do not call `navigator.geolocation` themselves.

## Drawing

`useVeitMapDraw` draws without the host's element model. The result is a geometry in `[lng, lat]`; form, layer and saving stay in the host.

```tsx
const draw = useVeitMapDraw({
  mode,                                   // 'point' | 'line' | 'polygon' | 'circle' | 'rectangle' | null
  snapPoints: points.map((p) => ({ id: p.id, position: p.coordinates[0] })),
  onComplete: (g) => createElement(g),    // mode stays active; set it to null when done
  onCancel: () => setMode(null),
});
<VeitDrawPreview draw={draw} />
<button disabled={!draw.canFinish} onClick={draw.finish}>…</button>
```

- Point: every click is done. Line and polygon: clicks add vertices, Enter or a click on the last (line) or first (polygon) vertex finishes, Backspace undoes, Escape cancels.
- Circle and rectangle: first click centre or corner, second click edge or opposite corner (live preview, geodesic, metres). Enter after one click gives 100 m or 100 × 50 m, like Plenivo.
- Vertices snap to `snapPoints` within 20 m (`VERTEX_SNAP_RADIUS_M`); the geometry carries the `snapIds`.
- Editing: `VeitVertexHandles` drags vertices (snap on drop) and `veitMoveVertex` applies the move. `veitDrawGeometryRing` gives the densified ring of a polygon, circle or rectangle.
- `VeitMaskPolygon` fills everything outside a hole (inverted shapes). `VeitGeodesicPolyline`/`VeitGeodesicPolygon` follow great circles per zoom. `VeitPixelDot` is a dot of fixed pixel size.

## Print

The PDF comes from `@veit/map/print` (`buildMapPdf`). react-map adds the form, the action and a preview of the printed area. The dialog itself is the host's (`VeitOverlayActionDialog` from `@veit/react-dialog`).

```tsx
const [settings, setSettings] = useState(() => veitMapPrintInitial({ organization, author }));
const pdf = useVeitMapPrint({ fallbackTitle: mapName, legend: (bbox) => legendRows(bbox), attribution, extraPages: addTrafficAnnex });

<VeitOverlayActionDialog binding={binding} title={t('map.print')} footerProps={{ onSave: () => pdf.print(settings), busy: pdf.busy, saveLabel: t('map.pdf_generate'), cancelLabel: t('common.cancel') }}>
  <VeitMapPrintForm value={settings} onChange={setSettings} failed={pdf.failed} locale={locale} />
</VeitOverlayActionDialog>
{open ? <VeitMapPrintRegion paper={settings.paper} orientation={settings.orientation} /> : null}  {/* inside <VeitMap> */}
```

Fields: format (A4, A3, current view), orientation, title, description, organisation, author, legend. `extraPages` adds host annexes. The legend rows may depend on the printed area.

## Notes

- `BasemapSwitcher` is an optional button group; hosts can build their own from `basemaps`.
- `devHandle="__myMap"` puts the map on `window` for console probes. Pass it in dev builds only.
