import { Camera, GeoJSONSource, Layer, Map as NativeMap, RasterSource, VectorSource, type CameraRef, type LayerProps, type MapProps, type MapRef, type ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import { anchoredMapStyle, isVeitMapShapes, rankMapHits, VEIT_MAP_ANCHORS, type VeitMapContent, type VeitMapHit, type VeitMapPlace, type VeitMapPress, type VeitMapView } from '@veit/map';
import { createContext, useContext, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import { GlobeView, type GlobeHandle } from './globe/GlobeView.js';
import { GLOBE_LEAVE_ZOOM, GLOBE_PRELOAD_ZOOM, globeWanted } from './globe/protocol.js';
import type { MapSurfaceProps } from './mapSurface.types.js';
import { mountKeys } from './nativeOrder.js';

/** Trefferfläche um den Finger. */
const HIT = 22;
/** Freier Rand um einen Rahmen, wie im Browser. */
const FRAME_MARGIN = 48;
const MAX_ZOOM = 20;

const NativeMapContext = createContext<{ map: { current: MapRef | null } } | null>(null);
/** Für Marker: Stellen auf der Karte in Pixel umrechnen und zurück. */
export const useNativeMap = () => useContext(NativeMapContext)!.map;
/** Die Browserkarte gibt es in der App nicht. */
export const useVeitWebMap = () => null;

type Pressed = NativeSyntheticEvent<{ lngLat: [number, number]; point: [number, number] }>;

export function MapSurface({ ref, label, dark, style, content, globe, camera, inset, onView, onPress, onLongPress, children }: MapSurfaceProps) {
  const map = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const globeRef = useRef<GlobeHandle>(null);
  const view = useRef<VeitMapView | null>(null);
  /** Die flache Karte folgt dem Globus; ihre Meldungen dazu zählen nicht als eigene Bewegung. */
  const followsUntil = useRef(0);
  const [round, setRound] = useState({ near: globe && camera.zoom < GLOBE_PRELOAD_ZOOM, low: globe && globeWanted(camera.zoom, false), failed: false });
  const mapStyle = useMemo(() => anchoredMapStyle(style), [style]);
  const context = useMemo(() => ({ map }), []);

  const moved = (next: VeitMapView, settled: boolean) => {
    view.current = next;
    onView(next, settled);
    if (!globe) return;
    const near = round.near || next.zoom < GLOBE_PRELOAD_ZOOM;
    const low = settled ? globeWanted(next.zoom, round.low) : round.low && next.zoom < GLOBE_LEAVE_ZOOM;
    if (near !== round.near || low !== round.low) setRound({ ...round, near, low });
  };
  const fromNative = (event: NativeSyntheticEvent<ViewStateChangeEvent>, settled: boolean) => {
    if (Date.now() < followsUntil.current) return;
    const { center, zoom, bearing, pitch, bounds } = event.nativeEvent;
    const next: VeitMapView = { center: center as [number, number], zoom, bearing, pitch, bounds: bounds as VeitMapView['bounds'] };
    if (settled && zoom < GLOBE_PRELOAD_ZOOM) globeRef.current?.setCamera(next);
    moved(next, settled);
  };

  const pressable = content.filter((item) => isVeitMapShapes(item) && item.press);
  const hitsAt = async (at: [number, number], [x, y]: [number, number]): Promise<VeitMapHit[]> => {
    const query = async (radius: number) => {
      const found = await Promise.all(
        [...pressable].reverse().map(async (item) => {
          const features = await map.current!.queryRenderedFeatures([[x - radius, y - radius], [x + radius, y + radius]], { layers: item.layers.map((layer) => layer.id) });
          return features.map((feature): VeitMapHit => ({ id: item.id, properties: feature.properties ?? {}, geometry: feature.geometry }));
        }),
      );
      return found.flat();
    };
    if (!pressable.length || !map.current) return [];
    const [near, exact] = await Promise.all([query(HIT), query(1)]);
    return rankMapHits(near, exact, at);
  };
  const press = (event: Pressed, handler?: (press: VeitMapPress) => void) => {
    if (!handler) return;
    const { lngLat, point } = event.nativeEvent;
    void hitsAt(lngLat, point).then((hits) => handler({ lngLat, hits }));
  };

  useImperativeHandle(ref, () => ({
    move: ({ animate = true, center, ...to }) => {
      const now = view.current ?? camera;
      const target = { ...to, center: center ?? now.center, zoom: to.zoom ?? now.zoom, padding: inset };
      if (animate) cameraRef.current?.easeTo(target);
      else cameraRef.current?.jumpTo(target);
    },
    frame: (bounds, { maxZoom = 17, animate = true, ...to } = {}) => {
      // Ein einzelner Punkt hat keine Ausdehnung, an der sich der Zoom messen ließe.
      const [west, south, east, north] = bounds;
      const least = 0.0008 * 2 ** (17 - maxZoom);
      const [dx, dy] = [Math.max(0, least - (east - west)) / 2, Math.max(0, least - (north - south)) / 2];
      const padding = { top: inset.top + FRAME_MARGIN, right: inset.right + FRAME_MARGIN, bottom: inset.bottom + FRAME_MARGIN, left: inset.left + FRAME_MARGIN };
      cameraRef.current?.fitBounds([west - dx, south - dy, east + dx, north + dy], { ...to, padding, duration: animate ? 900 : 0 });
    },
  }), [camera, inset]);

  return (
    <NativeMapContext.Provider value={context}>
      <NativeMap
        ref={map}
        style={{ flex: 1 }}
        accessibilityLabel={label}
        mapStyle={mapStyle as MapProps['mapStyle']}
        contentInset={inset}
        attribution={false}
        logo={false}
        compass={false}
        onRegionIsChanging={(event) => fromNative(event, false)}
        onRegionDidChange={(event) => fromNative(event, true)}
        onDidFinishLoadingMap={() => {
          if (view.current) return;
          void map.current?.getViewState().then((state) => {
            if (!view.current) moved({ ...state, center: state.center as [number, number], bounds: state.bounds as VeitMapView['bounds'] }, true);
          });
        }}
        onPress={(event) => press(event as Pressed, onPress)}
        onLongPress={(event) => press(event as Pressed, onLongPress)}
      >
        <Camera ref={cameraRef} initialViewState={camera} maxZoom={MAX_ZOOM} />
        <Contents content={content} place="underLabels" beforeId={VEIT_MAP_ANCHORS.underLabels} />
        <Contents content={content} place="underContent" beforeId={VEIT_MAP_ANCHORS.underContent} />
        <Contents content={content} place="top" />
        {children}
      </NativeMap>
      {round.near && !round.failed ? (
        <GlobeView
          ref={globeRef}
          active={round.low}
          dark={dark}
          scene={{ style, content, globe: true, terrain: false }}
          camera={view.current ?? camera}
          inset={inset}
          onView={(next, settled) => {
            if (settled) {
              followsUntil.current = Date.now() + 400;
              cameraRef.current?.jumpTo({ center: next.center, zoom: next.zoom, bearing: next.bearing, pitch: next.pitch });
            }
            moved(next, settled);
          }}
          onPress={onPress}
          onLongPress={onLongPress}
          onFailed={() => setRound({ ...round, failed: true })}
        />
      ) : null}
    </NativeMapContext.Provider>
  );
}

function Contents({ content, place, beforeId }: { content: readonly VeitMapContent[]; place: VeitMapPlace; beforeId?: string }) {
  const items = content.filter((item) => (item.place ?? 'top') === place);
  // Quelle und Ebenen gehören zusammen: ändert sich eine davon im Kern, entsteht der Inhalt neu.
  const ids = items.map((item) => `${item.id}|${isVeitMapShapes(item) ? '' : JSON.stringify(item.source)}|${item.layers.map((layer) => `${layer.id}:${layer.type}`).join()}`);
  const keys = useRef<Map<string, number>>(new Map());
  if ([...keys.current.keys()].join() !== ids.join()) keys.current = mountKeys(keys.current, ids);
  return items.map((item, index) => {
    const layers = item.layers.map((layer) => <Layer key={layer.id} {...(layer as unknown as LayerProps)} beforeId={beforeId} />);
    const key = `${ids[index]}#${keys.current.get(ids[index]!)}`;
    if (isVeitMapShapes(item)) {
      const cluster = item.cluster ? { cluster: true, clusterRadius: item.cluster.radius, clusterMaxZoom: item.cluster.maxZoom } : null;
      return (
        <GeoJSONSource key={key} id={item.id} data={item.data} {...cluster}>
          {layers}
        </GeoJSONSource>
      );
    }
    const { type, ...source } = item.source;
    return type === 'raster' ? (
      <RasterSource key={key} id={item.id} {...(source as object)}>
        {layers}
      </RasterSource>
    ) : (
      <VectorSource key={key} id={item.id} {...(source as object)}>
        {layers}
      </VectorSource>
    );
  });
}
