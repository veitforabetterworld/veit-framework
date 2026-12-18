import type { BasemapDefinition, MapTheme } from '@veit/map';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { createContext, useContext } from 'react';

export type VeitMapContextValue = {
  map: MapLibreMap;
  basemaps: readonly BasemapDefinition[];
  basemap: string;
  theme: MapTheme;
  /** Wie `VeitMapHandle.frame`: Punkte bzw. Rahmen im freien Teil zeigen (Dock-Rand, fester Randabstand, Neigung). */
  frame: (
    target: readonly (readonly [number, number])[] | [[number, number], [number, number]],
    options?: { pitch?: number; bearing?: number; maxZoom?: number; animate?: boolean },
  ) => void;
};

export const VeitMapContext = createContext<VeitMapContextValue | null>(null);

/** The map and current basemap state. Only valid below `<VeitMap>`; children render once the map exists. */
export function useVeitMap(): VeitMapContextValue {
  const value = useContext(VeitMapContext);
  if (!value) throw new Error('useVeitMap must be used inside <VeitMap>');
  return value;
}

export function useMap(): MapLibreMap {
  return useVeitMap().map;
}

/** Wie `useVeitMap`, aber `null` außerhalb von `<VeitMap>` und solange die Karte noch nicht steht (z. B. in Overlays). */
export function useVeitMapOptional(): VeitMapContextValue | null {
  return useContext(VeitMapContext);
}
