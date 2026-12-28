import { LngLat, Map as MapLibreMap, type MapMouseEvent, type PointLike, type StyleSpecification } from 'maplibre-gl';
import { anchoredMapStyle, isVeitMapShapes, mapStyleWithContent, type VeitMapContent } from '../content.js';
import { getMapConfig } from '../config.js';
import { rankMapHits, type VeitMapHit } from '../hits.js';
import { mapLight } from '../sunLight.js';
import { TERRAIN_DEM_SOURCE_ID, terrainDemSource } from '../terrain.js';
import type { VeitMapCamera, VeitMapFrame, VeitMapInset, VeitMapMove, VeitMapPress, VeitMapView } from '../view.js';
import { updateMapContent } from './content.js';
import { VEIT_MAP_FRAME_MAX_ZOOM, veitMapFrameFits, veitMapFramePadding, veitMapFrameSamples, veitMapFrameZoom } from './frame.js';

/** Was die Karte zeigt. Reine Daten, damit auch der Globus der App sie über eine Nachricht bekommt. */
export type WebMapScene = { style: StyleSpecification; content: readonly VeitMapContent[]; globe: boolean; terrain: boolean };

export type WebMapEvents = {
  onReady?: (map: MapLibreMap) => void;
  /** `settled`: die Bewegung ist zu Ende. */
  onView?: (view: VeitMapView, settled: boolean) => void;
  onPress?: (press: VeitMapPress) => void;
  /** Rechte Maustaste oder langer Druck. */
  onLongPress?: (press: VeitMapPress) => void;
  onHover?: (lngLat: [number, number] | null) => void;
};

export type WebMap = {
  readonly map: MapLibreMap;
  show(scene: WebMapScene): void;
  move(to: VeitMapMove): void;
  frame(bounds: VeitMapView['bounds'], options?: VeitMapFrame): void;
  setInset(inset: VeitMapInset): void;
  view(): VeitMapView;
  destroy(): void;
};

/** Trefferfläche um Finger und Mauszeiger. */
const TOUCH_PX = 22;
const MOUSE_PX = 5;
const LONG_PRESS_MS = 500;
const SUN_REFRESH_MS = 60_000;

const SKY: StyleSpecification['sky'] = {
  'sky-color': '#0b2a4a',
  'horizon-color': '#9cc4e8',
  'fog-color': '#cfe3f5',
  'sky-horizon-blend': 0.5,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.2,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Karte im Browser: Webseite und Globus der App. */
export function createWebMap(container: HTMLElement, scene: WebMapScene, camera: VeitMapCamera, inset: VeitMapInset, events: () => WebMapEvents): WebMap {
  let shown = scene;
  /** Was die Karte gerade zeichnet; während ein Stil lädt, das, was er mitbringt. */
  let drawn = scene.content;
  let loading = true;

  const full = (next: WebMapScene): StyleSpecification => {
    const style = mapStyleWithContent(anchoredMapStyle(next.style), next.content);
    return {
      ...style,
      projection: { type: next.globe ? 'globe' : 'mercator' },
      ...(next.globe ? { sky: SKY } : {}),
      ...(next.terrain
        ? { sources: { ...style.sources, [TERRAIN_DEM_SOURCE_ID]: terrainDemSource() }, terrain: { source: TERRAIN_DEM_SOURCE_ID, exaggeration: getMapConfig().terrain.exaggeration } }
        : {}),
      light: mapLight(map?.getZoom() ?? camera.zoom, new Date()),
    };
  };

  let map: MapLibreMap | null = null;
  const m = new MapLibreMap({
    container,
    style: full(scene),
    ...camera,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    maxTileCacheSize: 80,
    fadeDuration: 0,
    maxPitch: 85,
    // Drehen und Neigen um den Punkt unter dem Zeiger, der bleibt unter der Maus.
    dragRotate: { around: 'pointer' },
    attributionControl: false,
  });
  map = m;
  m.setPadding(inset);

  const view = (): VeitMapView => {
    const center = m.getCenter().wrap();
    const bounds = m.getBounds();
    return { center: [center.lng, center.lat], zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch(), bounds: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()] };
  };

  const hitsAt = (event: MapMouseEvent, radius: number): VeitMapHit[] => {
    const layers = shown.content.filter((item) => isVeitMapShapes(item) && item.press).flatMap((item) => item.layers.map((layer) => layer.id)).filter((id) => m.getLayer(id));
    if (!layers.length) return [];
    const { x, y } = event.point;
    const query = (at: PointLike | [PointLike, PointLike]) => m.queryRenderedFeatures(at, { layers }).map((f): VeitMapHit => ({ id: f.source, properties: f.properties, geometry: f.geometry }));
    return rankMapHits(query([[x - radius, y - radius], [x + radius, y + radius]]), query([x, y]), event.lngLat.toArray());
  };
  const isTouch = (event: MapMouseEvent) => (event.originalEvent as PointerEvent).pointerType === 'touch';
  const pressOf = (event: MapMouseEvent): VeitMapPress => ({ lngLat: event.lngLat.wrap().toArray(), hits: hitsAt(event, isTouch(event) ? TOUCH_PX : MOUSE_PX) });

  const light = () => {
    if (!loading) m.setLight(mapLight(m.getZoom(), new Date()));
  };
  let low = m.getZoom() < 7;
  let ready = false;

  m.on('style.load', () => {
    loading = false;
    updateMapContent(m, drawn, shown.content);
    drawn = shown.content;
    if (ready) return;
    ready = true;
    events().onReady?.(m);
    events().onView?.(view(), true);
  });
  m.on('error', (event) => {
    // Fehlende Kacheln und Schriften meldet MapLibre einzeln; die Karte selbst steht.
    if (!('sourceId' in event) && !('tile' in event)) console.warn('[map]', event.error.message);
  });
  m.on('move', () => events().onView?.(view(), false));
  m.on('moveend', () => events().onView?.(view(), true));
  m.on('zoom', () => {
    if (low === m.getZoom() < 7) return;
    low = !low;
    light();
  });

  let heldAt = 0;
  m.on('click', (event) => {
    if (Date.now() - heldAt < 700) return;
    events().onPress?.(pressOf(event));
  });
  m.on('contextmenu', (event) => {
    if (Date.now() - heldAt < 700) return;
    heldAt = Date.now();
    events().onLongPress?.(pressOf(event));
  });
  // iOS meldet langes Drücken nicht als Kontextmenü.
  let hold: ReturnType<typeof setTimeout> | undefined;
  const release = () => clearTimeout(hold);
  m.on('touchstart', (event) => {
    release();
    if (event.points.length > 1) return;
    hold = setTimeout(() => {
      if (Date.now() - heldAt < 700) return;
      heldAt = Date.now();
      events().onLongPress?.({ lngLat: event.lngLat.wrap().toArray(), hits: hitsAt(event as unknown as MapMouseEvent, TOUCH_PX) });
    }, LONG_PRESS_MS);
  });
  for (const type of ['touchend', 'touchcancel', 'movestart'] as const) m.on(type, release);

  let frame = 0;
  m.on('mousemove', (event) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { onHover, onPress } = events();
      onHover?.(event.lngLat.toArray());
      if (!m.isMoving() && !loading) m.getCanvas().style.cursor = onPress && hitsAt(event, MOUSE_PX).length ? 'pointer' : onHover ? 'crosshair' : '';
    });
  });
  m.on('mouseout', () => events().onHover?.(null));

  const sun = setInterval(() => {
    if (low) light();
  }, SUN_REFRESH_MS);
  const observer = new ResizeObserver(() => m.resize());
  observer.observe(container);

  /** Der letzte Rahmen wird wiederholt, wenn sich der verdeckte Rand noch während des Flugs ändert. */
  let framing: (() => void) | null = null;
  const run = (go: () => void, again: (() => void) | null) => {
    go();
    framing = again;
    if (again) m.once('moveend', () => (framing = framing === again ? null : framing));
  };

  return {
    map: m,
    view,
    show(next) {
      const before = shown;
      shown = next;
      if (before.style !== next.style || before.globe !== next.globe || before.terrain !== next.terrain) {
        loading = true;
        drawn = next.content;
        m.setStyle(full(next), { diff: false });
      } else if (!loading) {
        updateMapContent(m, drawn, next.content);
        drawn = next.content;
      }
    },
    move({ animate = true, ...to }) {
      framing = null;
      if (animate && !reducedMotion()) m.easeTo({ ...to, essential: true });
      else m.jumpTo(to);
    },
    frame(bounds, options = {}) {
      const go = () => {
        const to = frameCamera(m, bounds, inset, options);
        if (!to) return;
        if (options.animate !== false && !reducedMotion()) m.flyTo({ ...to, essential: true });
        else m.jumpTo(to);
      };
      run(go, options.animate === false ? null : go);
    },
    setInset(next) {
      if (JSON.stringify(next) === JSON.stringify(inset)) return;
      inset = next;
      const again = framing;
      m.easeTo({ padding: next, duration: reducedMotion() ? 0 : 240 });
      if (again) m.once('moveend', again);
    },
    destroy() {
      clearInterval(sun);
      release();
      cancelAnimationFrame(frame);
      observer.disconnect();
      m.remove();
    },
  };
}

type Projection = {
  width: number;
  height: number;
  setPadding(padding: VeitMapInset): void;
  setBearing(bearing: number): void;
  setPitch(pitch: number): void;
  setCenter(center: LngLat): void;
  setZoom(zoom: number): void;
  locationToScreenPoint(lngLat: LngLat): { x: number; y: number };
};

/** MapLibre rechnet `cameraForBounds` ohne Neigung; hier geht es mit Neigung so weit heraus, bis alles frei liegt. */
function frameCamera(map: MapLibreMap, [west, south, east, north]: VeitMapView['bounds'], inset: VeitMapInset, options: VeitMapFrame) {
  const padding = veitMapFramePadding(inset);
  const bearing = options.bearing ?? map.getBearing();
  const pitch = options.pitch ?? map.getPitch();
  const camera = map.cameraForBounds([west, south, east, north], { padding, absolutePadding: true, bearing, maxZoom: Math.min(options.maxZoom ?? VEIT_MAP_FRAME_MAX_ZOOM, 20) });
  if (!camera?.center || camera.zoom === undefined) return null;
  const center = LngLat.convert(camera.center);
  let { zoom } = camera;
  const projection = pitch > 0 ? (map as unknown as { transform: { clone(): Projection } }).transform.clone() : null;
  if (projection) {
    const samples = veitMapFrameSamples([[west, south], [east, north]]).map(([lng, lat]) => new LngLat(lng, lat));
    projection.setPadding(inset);
    projection.setBearing(bearing);
    projection.setPitch(pitch);
    projection.setCenter(center);
    zoom = veitMapFrameZoom(zoom, (z) => {
      projection.setZoom(z);
      return veitMapFrameFits(samples.map((p) => projection.locationToScreenPoint(p)), projection, padding);
    });
  }
  return { center, zoom, bearing, pitch };
}
