import {
  BUILDINGS3D_ATTRIBUTION,
  BUILTIN_BASEMAPS,
  TERRAIN_ATTRIBUTION,
  attributionParts,
  basemapAttribution,
  bindMapConfig,
  createBasemapController,
  initialBasemapStyle,
  type BasemapController,
  type BasemapDefinition,
  type BasemapSwitchReason,
  type MapConfigPatch,
  type MapTheme,
} from '@veit/map';
import { ensureBuildings3dLayer, mapBuildings3dEnabled, removeBuildings3dLayer } from '../../map/src/buildings3d.js';
import { applyGlobe } from '../../map/src/globe.js';
import { applyMapTerrain, clearMapTerrain, mapTerrainEnabled } from '../../map/src/terrain.js';
import './maplibreAssets.js';
import { useVeitDockInset, VeitStage, type VeitStageProps } from '@veit/react-controls';
import * as maplibregl from 'maplibre-gl';
import type { LngLatBoundsLike, Map as MapLibreMap, MapOptions } from 'maplibre-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { VeitMapContext } from './MapContext.js';
import {
  VEIT_MAP_FRAME_MAX_ZOOM,
  veitMapFrameBounds,
  veitMapFrameFits,
  veitMapFramePadding,
  veitMapFrameSamples,
  veitMapFrameZoom,
  type VeitMapBounds,
  type VeitMapPadding,
} from './veitMapFrame.js';
import { VeitLocationMarker } from './VeitLocationMarker.js';
import { VeitMapControls } from './VeitMapControls.js';
import type { VeitGeoPosition } from './veitGeolocationLogic.js';
import { veitLocalizedBasemaps } from './veitBasemapTexts.js';
import { veitMapPadding, veitMapTextsFor, type VeitMapTexts } from './veitMapTexts.js';

/** What the map needs from a 3D world: attach on every style load, dispose on unmount. */
export type VeitMapWorld3d = {
  attach(map: MapLibreMap): void;
  dispose(map: MapLibreMap): void;
};

export type VeitMapView = {
  center?: [lng: number, lat: number];
  zoom?: number;
  pitch?: number;
  bearing?: number;
};

export type VeitMapProps = {
  /** Id of the active basemap. The host keeps it, so it decides where to persist it. */
  basemap: string;
  theme: MapTheme;
  /** Replaces the built-in basemaps (OSM, satellite, topography, official, cadastral). */
  basemaps?: readonly BasemapDefinition[];
  /** Added after the built-ins, e.g. a land use layer. */
  extraBasemaps?: readonly BasemapDefinition[];
  /** Camera at creation. Later changes are the host's job (`map.flyTo`, ...). */
  initialView?: VeitMapView;
  /**
   * Override snapped onto this map at creation. Merged over `configureMap`.
   * A later change rebinds this map only.
   */
  config?: MapConfigPatch;
  projection?: 'globe' | 'mercator';
  /** Shade the globe with the real sun position. Default true. Applied again when it changes. */
  liveSun?: boolean;
  /** Terrain from the configured DEM tiles. Default true. Applied again when it changes. */
  terrain?: boolean;
  /** Extruded OSM buildings. Default true. Applied again when it changes. */
  buildings3d?: boolean;
  /** Attached on style load and again when this value changes. */
  world3d?: VeitMapWorld3d | null;
  /** Knopf „Mein Standort“ (Browser-Standort über `requestVeitGeolocation`, fliegt hin und zeigt den Standort). */
  locate?: boolean;
  /** Nach „Mein Standort“, z. B. für einen eigenen Marker. */
  /** Nach „Mein Standort“ (die Karte zeigt dann selbst `VeitLocationMarker`), z. B. für eigene Logik. */
  onLocated?: (lngLat: [lng: number, lat: number], position: VeitGeoPosition) => void;
  /**
   * Mit diesem Rückruf zeigt die Karte einen Knopf für den Hintergrund: `BasemapSwitcher` im Glas-Feld mit Vorschau,
   * Name und Beschreibung, Flurkarten-Vorschau für die Kartenmitte. Speichern ist Sache des Hosts.
   */
  onBasemapChange?: (id: string) => void;
  /**
   * Weitere Overlays der Kartenfläche (`VeitStage`-Plätze): Suche, Legende, Zeitregler, Werkzeuge. `topEnd` steht
   * vor den eingebauten Knöpfen.
   */
  overlays?: Pick<VeitStageProps, 'topStart' | 'topCenter' | 'topEnd' | 'bottomStart' | 'bottomCenter' | 'bottomEnd' | 'tools'>;
  /**
   * Quellen der eigenen Ebenen (Radar, Pegel, …). Die Karte zeigt sie unten rechts im zugeklappten „i“ mit den
   * Quellen von Hintergrund, Gelände, 3D-Gebäuden und Kartenquellen (z. B. dem Land der Flurkarte). `false`: keine
   * Quellenangabe der Karte (nur wenn der Host sie selbst zeigt).
   */
  attribution?: readonly string[] | false;
  locale?: string;
  texts?: Partial<VeitMapTexts>;
  /** Passed to `new maplibregl.Map`. Overrides the defaults here, except container and style. */
  mapOptions?: Partial<Omit<MapOptions, 'container' | 'style'>>;
  /** Once, after the first style loaded and the scene is set up. */
  onMapReady?: (map: MapLibreMap) => void;
  /**
   * After every style load (first load, basemap switch, theme switch). Host layers survive a
   * switch; use this to re-ensure ones MapLibre cannot keep, such as images and custom layers.
   */
  onStyleReady?: (map: MapLibreMap, reason: BasemapSwitchReason) => void;
  /** Name under which the map is put on `window`, for console probes. Pass it in dev builds only. */
  devHandle?: string;
  className?: string;
  /** Rendered once the map exists; read it with `useMap()`. */
  children?: ReactNode;
};

/** Was `frame` zeigen soll: Punkte `[lng, lat]` oder ein Rahmen `[[west, south], [east, north]]`. */
export type VeitMapFrameTarget = readonly (readonly [number, number])[] | VeitMapBounds;

/** Inhalt des Kamerasprungs von `frame`; Randabstand, Dauer und Ablauf legt die Karte fest. */
export type VeitMapFrameOptions = {
  /** Neigung am Ziel (Standard: die aktuelle). */
  pitch?: number;
  /** Drehung am Ziel (Standard: die aktuelle). */
  bearing?: number;
  /** Höchster Zoom, z. B. für einen einzelnen Punkt (Standard 17; höher geht nicht). */
  maxZoom?: number;
  /** `false`: springen statt gleiten. */
  animate?: boolean;
};

export type VeitMapHandle = {
  getMap(): MapLibreMap | null;
  /**
   * Zeigt Punkte bzw. einen Rahmen im freien Teil der Karte: hält den verdeckten Rand (Dock, Sheet) und einen festen
   * Randabstand von 48 px frei, auch mit Neigung. Läuft gerade die Gleitbewegung eines einrastenden Panels, wartet
   * der Sprung, bis sie fertig ist (die Bewegung wird nicht abgebrochen); ändert sich der Rand während des Sprungs,
   * wird danach mit dem neuen Rand neu gerahmt.
   */
  frame(target: VeitMapFrameTarget, options?: VeitMapFrameOptions): void;
};

const DEFAULT_CENTER: [number, number] = [10.45, 51.16];

function isBounds(target: VeitMapFrameTarget): target is VeitMapBounds {
  return (
    target.length === 2 &&
    Array.isArray(target[0]) &&
    Array.isArray(target[1]) &&
    target[0].length === 2 &&
    target[1].length === 2 &&
    target[0][0] <= target[1][0] &&
    target[0][1] <= target[1][1]
  );
}

/** Was `frame` von der kopierten Projektion braucht. */
type FrameTransform = {
  width: number;
  height: number;
  setPadding(padding: VeitMapPadding): void;
  setBearing(bearing: number): void;
  setPitch(pitch: number): void;
  setCenter(center: maplibregl.LngLat): void;
  setZoom(zoom: number): void;
  locationToScreenPoint(lngLat: maplibregl.LngLat): { x: number; y: number };
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/**
 * Kamera für `frame`: flach mit `cameraForBounds` (Dock + Randabstand), bei Neigung mit einer Kopie der Projektion
 * so weit heraus, bis alle Prüfpunkte im freien Teil liegen (MapLibre rechnet `cameraForBounds` ohne Neigung).
 */
function frameCamera(map: MapLibreMap, bounds: VeitMapBounds, dock: VeitMapPadding, options: VeitMapFrameOptions) {
  const padding = veitMapFramePadding(dock);
  const bearing = options.bearing ?? map.getBearing();
  const pitch = options.pitch ?? map.getPitch();
  const maxZoom = Math.min(options.maxZoom ?? VEIT_MAP_FRAME_MAX_ZOOM, VEIT_MAP_FRAME_MAX_ZOOM);
  const camera = map.cameraForBounds(bounds as LngLatBoundsLike, { padding, absolutePadding: true, bearing, maxZoom });
  if (camera?.center == null || camera.zoom == null) return null;
  const center = maplibregl.LngLat.convert(camera.center);
  let zoom = camera.zoom;
  // Kopie der Projektion (MapLibre-intern, zur Laufzeit vorhanden); fehlt sie, bleibt es bei der flachen Rechnung.
  const tr = pitch > 0 ? (map as unknown as { transform?: { clone?: () => FrameTransform } }).transform?.clone?.() : undefined;
  if (tr != null) {
    const samples = veitMapFrameSamples(bounds).map(([lng, lat]) => new maplibregl.LngLat(lng, lat));
    tr.setPadding(dock);
    tr.setBearing(bearing);
    tr.setPitch(pitch);
    tr.setCenter(center);
    const size = { width: tr.width, height: tr.height };
    zoom = veitMapFrameZoom(zoom, (z) => {
      tr.setZoom(z);
      return veitMapFrameFits(
        samples.map((p) => tr.locationToScreenPoint(p)),
        size,
        padding,
      );
    });
  }
  return { center, zoom, bearing, pitch };
}

function applyScene(map: MapLibreMap, current: VeitMapProps, worldRef: { current: VeitMapWorld3d | null }): void {
  if (typeof map.setProjection !== 'function' || !map.getStyle()) return;
  if ((current.projection ?? 'mercator') === 'globe') {
    applyGlobe(map, { liveSun: current.liveSun ?? true });
  } else {
    map.setProjection({ type: 'mercator' });
  }
  if (current.terrain ?? true) applyMapTerrain(map);
  else clearMapTerrain(map);
  if (current.buildings3d ?? true) ensureBuildings3dLayer(map);
  else removeBuildings3dLayer(map);
  const nextWorld = current.world3d ?? null;
  if (worldRef.current !== nextWorld) {
    worldRef.current?.dispose(map);
    worldRef.current = nextWorld;
  }
  nextWorld?.attach(map);
}

export const VeitMap = forwardRef<VeitMapHandle, VeitMapProps>(function VeitMap(props, ref) {
  const {
    basemap,
    theme,
    basemaps,
    extraBasemaps,
    className = 'h-full w-full',
    children,
    projection,
    terrain,
    buildings3d,
    liveSun,
    world3d,
    config,
    locate = false,
    onLocated,
    onBasemapChange,
    overlays,
    attribution,
    locale,
    texts: textsProp,
  } = props;
  const texts = { ...veitMapTextsFor(locale), ...textsProp };
  const inset = useVeitDockInset();
  const padding = useMemo(() => veitMapPadding(inset), [inset]);
  const paddingRef = useRef(padding);
  paddingRef.current = padding;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const controllerRef = useRef<BasemapController | null>(null);
  const worldRef = useRef<VeitMapWorld3d | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [located, setLocated] = useState<VeitGeoPosition | null>(null);

  // Eingebaute Hintergründe heißen in der Sprache der Karte; eigene Namen des Hosts bleiben.
  const allBasemaps = useMemo(
    () => veitLocalizedBasemaps(basemaps ?? [...BUILTIN_BASEMAPS, ...(extraBasemaps ?? [])], locale),
    [basemaps, extraBasemaps, locale],
  );
  const basemapsRef = useRef(allBasemaps);
  basemapsRef.current = allBasemaps;

  // `frame`: wartet auf eine laufende Padding-Bewegung und rahmt neu, wenn sich der Rand während des Sprungs ändert.
  const paddingMoving = useRef(false);
  const pendingFrame = useRef<{ bounds: VeitMapBounds; options: VeitMapFrameOptions } | null>(null);
  const activeFrame = useRef<{ bounds: VeitMapBounds; options: VeitMapFrameOptions } | null>(null);

  const runFrame = useCallback((request: { bounds: VeitMapBounds; options: VeitMapFrameOptions }) => {
    const instance = mapRef.current;
    if (instance == null) return;
    if (paddingMoving.current) {
      pendingFrame.current = request;
      return;
    }
    const dock = paddingRef.current;
    const camera = frameCamera(instance, request.bounds, dock, request.options);
    if (camera == null) return;
    const animate = request.options.animate !== false && !prefersReducedMotion();
    if (!animate) {
      instance.jumpTo({ ...camera, padding: dock });
      return;
    }
    // Erst bewegen, dann lauschen: `flyTo` beendet eine vorige Bewegung mit deren eigenem `moveend`.
    instance.flyTo({ ...camera, padding: dock, essential: true });
    if (!instance.isMoving()) return;
    activeFrame.current = request;
    instance.once('moveend', () => {
      if (activeFrame.current === request) activeFrame.current = null;
    });
  }, []);

  const frame = useCallback(
    (target: VeitMapFrameTarget, options: VeitMapFrameOptions = {}) => {
      const bounds = isBounds(target) ? target : veitMapFrameBounds(target);
      if (bounds == null) return;
      runFrame({ bounds, options });
    },
    [runFrame],
  );

  useImperativeHandle(ref, () => ({ getMap: () => mapRef.current, frame }), [frame]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const initial = propsRef.current;
    const view = initial.initialView ?? {};
    const instance = new maplibregl.Map({
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      maxTileCacheSize: 80,
      fadeDuration: 0,
      maxPitch: 85,
      // Strg+Ziehen / rechte Maustaste: drehen und neigen um den Punkt unter dem Zeiger, der bleibt unter der Maus
      // (MapLibre dreht sonst um die Kartenmitte, die Drehung wirkt dann von der Karte entkoppelt).
      dragRotate: { around: 'pointer' },
      ...initial.mapOptions,
      container,
      style: initialBasemapStyle(basemapsRef.current, initial.basemap, initial.theme),
      center: view.center ?? DEFAULT_CENTER,
      zoom: view.zoom ?? 5,
      pitch: view.pitch ?? 0,
      bearing: view.bearing ?? 0,
      attributionControl: initial.mapOptions?.attributionControl ?? false,
    });
    mapRef.current = instance;
    bindMapConfig(instance, initial.config);
    const devHandle = initial.devHandle;
    if (devHandle) Reflect.set(window, devHandle, instance);

    // Verdeckter Rand (Panels, Sheet) als Kamera-padding: flyTo/easeTo zentrieren im freien Teil, fitBounds hält ihn frei.
    instance.setPadding(paddingRef.current);

    let first = true;
    const controller = createBasemapController(instance, {
      basemaps: basemapsRef.current,
      basemap: initial.basemap,
      theme: initial.theme,
      onStyleReady: (m, reason) => {
        const current = propsRef.current;
        applyScene(m, current, worldRef);
        current.onStyleReady?.(m, reason);
        if (first) {
          first = false;
          current.onMapReady?.(m);
          setMap(m);
        }
      },
    });
    controllerRef.current = controller;

    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      controller.dispose();
      controllerRef.current = null;
      worldRef.current?.dispose(instance);
      worldRef.current = null;
      instance.remove();
      mapRef.current = null;
      if (devHandle && Reflect.get(window, devHandle) === instance) Reflect.deleteProperty(window, devHandle);
      setMap(null);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getStyle()) return;
    if (config) bindMapConfig(map, config);
    applyScene(map, propsRef.current, worldRef);
  }, [projection, terrain, buildings3d, liveSun, world3d, config, map]);

  useEffect(() => {
    controllerRef.current?.setBasemap(basemap);
  }, [basemap]);

  // Panel rastet ein / klappt ein: Kamera gleitet so, dass der freie Teil dieselbe Mitte zeigt.
  const appliedPadding = useRef(padding);
  const paddingToken = useRef<object | null>(null);
  useEffect(() => {
    const instance = mapRef.current;
    if (instance == null) return;
    const prev = appliedPadding.current;
    appliedPadding.current = padding;
    if (prev.top === padding.top && prev.right === padding.right && prev.bottom === padding.bottom && prev.left === padding.left) return;
    // Ein laufender `frame`-Sprung wird von dieser Bewegung abgelöst und danach mit dem neuen Rand wiederholt.
    if (activeFrame.current != null && pendingFrame.current == null) pendingFrame.current = activeFrame.current;
    activeFrame.current = null;
    if (prefersReducedMotion()) {
      instance.easeTo({ padding, duration: 0 });
      const next = pendingFrame.current;
      pendingFrame.current = null;
      if (next) runFrame(next);
      return;
    }
    const token = {};
    paddingToken.current = token;
    // Erst bewegen, dann lauschen: `easeTo` beendet eine vorige Bewegung mit deren eigenem `moveend`.
    instance.easeTo({ padding, duration: 240 });
    paddingMoving.current = true;
    instance.once('moveend', () => {
      if (paddingToken.current !== token) return;
      paddingMoving.current = false;
      const next = pendingFrame.current;
      pendingFrame.current = null;
      if (next) runFrame(next);
    });
  }, [padding, map, runFrame]);

  useEffect(() => {
    controllerRef.current?.setTheme(theme);
  }, [theme]);

  // Quellenangabe: Hintergrund, Gelände, 3D-Gebäude und Host-Ebenen; Kartenquellen nennt MapLibre selbst dazu.
  const activeBasemap = allBasemaps.find((b) => b.id === basemap);
  const credits =
    attribution === false
      ? null
      : attributionParts([
          basemapAttribution(activeBasemap),
          (terrain ?? true) && map != null && mapTerrainEnabled(map) && TERRAIN_ATTRIBUTION,
          (buildings3d ?? true) && map != null && mapBuildings3dEnabled(map) && BUILDINGS3D_ATTRIBUTION,
          ...(attribution ?? []),
        ]);
  const creditsKey = credits?.join('\n') ?? null;
  useEffect(() => {
    const instance = map;
    // Eigene MapLibre-Quellenangabe über `mapOptions.attributionControl`: dann bleibt es bei der.
    if (instance == null || creditsKey == null || propsRef.current.mapOptions?.attributionControl !== undefined) return;
    const control = new maplibregl.AttributionControl({ compact: true, customAttribution: creditsKey.split('\n') });
    instance.addControl(control, 'bottom-right');
    // MapLibre klappt sie auf schmalen Karten auf; zugeklappt lassen, der Knopf „i“ bleibt.
    const node = instance.getContainer().querySelector('.maplibregl-ctrl-attrib');
    if (node instanceof HTMLElement) {
      node.classList.remove('maplibregl-compact-show');
      node.removeAttribute('open');
    }
    return () => {
      try {
        instance.removeControl(control);
      } catch {
        /* Karte schon abgebaut */
      }
    };
  }, [map, creditsKey]);

  const context = useMemo(
    () => (map ? { map, basemaps: allBasemaps, basemap, theme, frame } : null),
    [map, allBasemaps, basemap, theme, frame],
  );

  const controls = (
    <VeitMapControls
      map={map}
      locate={locate}
      onLocated={(lngLat, position) => {
        setLocated(position);
        onLocated?.(lngLat, position);
      }}
      basemaps={allBasemaps}
      basemap={basemap}
      onBasemapChange={onBasemapChange}
      texts={texts}
    />
  );

  // Overlays (Suche, Werkzeuge) lesen die Karte mit `useVeitMapOptional`; Kinder erst, wenn die Karte steht.
  return (
    <VeitMapContext.Provider value={context}>
      <VeitStage
        surface="map"
        className={className}
        locale={locale}
        topStart={overlays?.topStart}
        topCenter={overlays?.topCenter}
        topEnd={
          <>
            {overlays?.topEnd}
            {controls}
          </>
        }
        bottomStart={overlays?.bottomStart}
        bottomCenter={overlays?.bottomCenter}
        bottomEnd={overlays?.bottomEnd}
        tools={overlays?.tools}
      >
        <div ref={containerRef} className="h-full w-full" />
        {context ? (
          <>
            {children}
            {locate ? <VeitLocationMarker position={located} locale={locale} /> : null}
          </>
        ) : null}
      </VeitStage>
    </VeitMapContext.Provider>
  );
});
