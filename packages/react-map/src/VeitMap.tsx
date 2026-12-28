import { attributionParts, basemapAttribution, buildings3dTiles, BUILDINGS3D_ATTRIBUTION, BUILTIN_BASEMAPS, mapContentAttribution, TERRAIN_ATTRIBUTION, type BasemapDefinition, type VeitMapCamera, type VeitMapContent, type VeitMapPress, type VeitMapTiles } from '@veit/map';
import { useVeitDockInset, useVeitTheme, useVeitUiLocale, VeitLoading } from '@veit/ui';
import type { StyleSpecification } from 'maplibre-gl';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import type { MapSurfaceHandle, VeitMapController } from './controller.js';
import { MapFurniture } from './MapFurniture.js';
import { MapSurface } from './MapSurface';
import { mapTexts } from './texts.js';
import { useBasemapStyle } from './useBasemapStyle.js';
import { useVeitMapView } from './useMapController.js';

export type VeitMapProps = {
  /** Aus `useVeitMapController()`. */
  map: VeitMapController;
  /** `id` des Hintergrunds. */
  basemap: string;
  /** Hintergründe der App; Standard die eingebauten. */
  basemaps?: readonly BasemapDefinition[];
  /** Eigener Stil statt des Hintergrunds, z. B. aus Offlinekarten auf dem Gerät. */
  style?: StyleSpecification | null;
  /** Alles auf der Karte, von unten nach oben. Unverändertes behält sein Objekt (`useMemo`). */
  content?: readonly VeitMapContent[];
  /** Kamera beim Öffnen; danach `map.move` und `map.frame`. */
  initialCamera?: Partial<VeitMapCamera>;
  /** Weit draußen als Globus. */
  globe?: boolean;
  /** Gelände, im Browser. */
  terrain?: boolean;
  /** 3D-Gebäude. */
  buildings?: boolean;
  onPress?: (press: VeitMapPress) => void;
  onLongPress?: (press: VeitMapPress) => void;
  /** Mauszeiger über der Karte, `null` beim Verlassen; mit dem Finger nie. */
  onHover?: (lngLat: [number, number] | null) => void;
  /** Quellen der eigenen Ebenen, neben denen von Hintergrund und Kacheln. */
  credits?: readonly string[];
  /** `VeitMapMarker` und `VeitMapHandles`. */
  children?: ReactNode;
};

const START: VeitMapCamera = { center: [10.45, 51.16], zoom: 5, bearing: 0, pitch: 0 };
const NONE: readonly never[] = [];

/** Die Karte, im Browser und in der App dieselbe. Füllt ihre Fläche, z. B. `surface` von `VeitWorkspace`. */
export function VeitMap({ map, basemap, basemaps = BUILTIN_BASEMAPS, style: ownStyle, content = NONE, initialCamera, globe = true, terrain = true, buildings = true, onPress, onLongPress, onHover, credits = NONE, children }: VeitMapProps) {
  const { scheme, colors } = useVeitTheme();
  const locale = useVeitUiLocale();
  const texts = mapTexts(locale);
  const inset = useVeitDockInset();
  const chosen = basemaps.find((item) => item.id === basemap) ?? basemaps[0]!;
  const loaded = useBasemapStyle(chosen, scheme, locale, ownStyle != null);
  const style = ownStyle ?? loaded;
  const camera = useRef({ ...START, ...initialCamera }).current;
  const view = useVeitMapView(map) ?? camera;

  const tiles = useMemo(() => (ownStyle ? NONE : (chosen.tilesAt?.(view) ?? NONE)), [ownStyle, chosen, view]);
  const steady = useSteadyTiles(tiles);
  const houses = useMemo(buildings3dTiles, []);
  const all = useMemo(() => [...steady, ...(buildings && !ownStyle ? [houses] : []), ...content], [steady, houses, buildings, ownStyle, content]);
  const sources = useMemo(
    () => attributionParts([basemapAttribution(chosen), ...mapContentAttribution(all), terrain && Platform.OS === 'web' && TERRAIN_ATTRIBUTION, buildings && !ownStyle && BUILDINGS3D_ATTRIBUTION, ...credits]),
    [chosen, all, terrain, buildings, ownStyle, credits],
  );
  const ref = useCallback((surface: MapSurfaceHandle | null) => map.attach(surface), [map]);
  const onView = useCallback<VeitMapController['report']>((next, settled) => map.report(next, settled), [map]);

  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.muted }}>
      {style ? (
        <MapSurface ref={ref} label={texts.map} dark={scheme === 'dark'} style={style} content={all} globe={globe} terrain={terrain} camera={camera} inset={inset} onView={onView} onPress={onPress} onLongPress={onLongPress} onHover={onHover}>
          {children}
        </MapSurface>
      ) : (
        <VeitLoading />
      )}
      <MapFurniture map={map} credits={sources} />
    </View>
  );
}

/** Dieselben Kacheln behalten ihr Objekt, auch wenn sich der Ausschnitt bewegt. */
function useSteadyTiles(tiles: readonly VeitMapTiles[]): readonly VeitMapTiles[] {
  const last = useRef(tiles);
  const ids = (list: readonly VeitMapTiles[]) => list.map((item) => item.id).join();
  if (ids(last.current) !== ids(tiles)) last.current = tiles;
  return last.current;
}
