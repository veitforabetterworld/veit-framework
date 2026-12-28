import type { VeitMapContent } from '@veit/map';
import { geodesicCircleToRing } from '@veit/map/geo';
import { useVeitToast, useVeitUiLocale } from '@veit/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { VeitMapController } from './controller.js';
import { deviceLocation } from './location';
import type { VeitMapPosition } from './locationLogic.js';
import { mapTexts } from './texts.js';

const COLOR = '#1a73e8';
/** Näher heran geht es beim Orten nicht von selbst wieder weg. */
const LOCATE_ZOOM = 15;
/** Grobe Ortung über das Netz füllte sonst den Bildschirm. */
const MAX_ACCURACY_M = 5000;

export type VeitMapLocation = {
  position: VeitMapPosition | null;
  /** Blickrichtung des Geräts, sonst die der Bewegung. */
  heading: number | null;
  locating: boolean;
  /** Einmal orten und hinfliegen (`stay`: ohne). Klappt es nicht, sagt eine Meldung warum, außer mit `quiet`. */
  locate: (options?: { stay?: boolean; quiet?: boolean }) => Promise<VeitMapPosition | null>;
  /** Punkt, Blickrichtung und Genauigkeit für `content`. */
  content: VeitMapContent;
};

/** Eigener Standort ohne Karte. Klappt es nicht, sagt eine Meldung warum, außer mit `quiet`. */
export function useVeitPosition(): { locate: (options?: { quiet?: boolean }) => Promise<VeitMapPosition | null>; locating: boolean } {
  const toast = useVeitToast();
  const texts = mapTexts(useVeitUiLocale());
  const [locating, setLocating] = useState(false);
  const locate = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      setLocating(true);
      const found = await deviceLocation.current().finally(() => setLocating(false));
      if (found !== null && found !== 'denied') return found;
      if (!quiet) toast({ message: found ? texts.locateDenied : texts.locateFailed, tone: 'error' });
      return null;
    },
    [toast, texts],
  );
  return { locate, locating };
}

/** Eigener Standort auf der Karte: auf Knopfdruck oder mit `watch` laufend samt Blickrichtung. */
export function useVeitMapLocation(map: VeitMapController, { watch = false }: { watch?: boolean } = {}): VeitMapLocation {
  const { locate: find, locating } = useVeitPosition();
  const [position, setPosition] = useState<VeitMapPosition | null>(null);
  const [compass, setCompass] = useState<number | null>(null);

  const locate = useCallback<VeitMapLocation['locate']>(async ({ stay = false, quiet = false } = {}) => {
    const found = await find({ quiet });
    if (!found) return null;
    setPosition(found);
    if (!stay) map.move({ center: found.lngLat, zoom: Math.max(map.view()?.zoom ?? 0, LOCATE_ZOOM) });
    return found;
  }, [map, find]);

  useEffect(() => {
    if (!watch) return setCompass(null);
    const stops = [deviceLocation.watch(setPosition, () => setPosition(null)), deviceLocation.watchHeading(setCompass)];
    return () => stops.forEach((stop) => stop());
  }, [watch]);

  const heading = compass ?? position?.heading ?? null;
  const content = useMemo(() => locationContent(position, heading), [position, heading]);
  return { position, heading, locating, locate, content };
}

function locationContent(position: VeitMapPosition | null, heading: number | null): VeitMapContent {
  const features: GeoJSON.Feature[] = [];
  if (position) {
    const { lngLat, accuracy } = position;
    const area = (kind: string, ring: [number, number][]) => features.push({ type: 'Feature', properties: { kind }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]!]] } });
    if (accuracy) area('accuracy', geodesicCircleToRing(lngLat, Math.min(accuracy, MAX_ACCURACY_M), { maxSegmentMeters: 500 }));
    features.push({ type: 'Feature', properties: { heading: heading ?? 0, turned: heading !== null }, geometry: { type: 'Point', coordinates: lngLat } });
  }
  const dot = ['==', ['geometry-type'], 'Point'];
  return {
    id: 'veit-location',
    data: { type: 'FeatureCollection', features },
    layers: [
      { id: 'veit-location-accuracy', type: 'fill', filter: ['==', ['get', 'kind'], 'accuracy'], paint: { 'fill-color': COLOR, 'fill-opacity': 0.12 } },
      {
        id: 'veit-location-heading',
        type: 'symbol',
        filter: ['all', dot, ['get', 'turned']],
        layout: { 'text-field': '▲', 'text-font': ['Noto Sans Regular'], 'text-size': 18, 'text-offset': [0, -0.85], 'text-rotate': ['get', 'heading'], 'text-rotation-alignment': 'map', 'text-allow-overlap': true, 'text-ignore-placement': true },
        paint: { 'text-color': COLOR, 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
      },
      { id: 'veit-location-dot', type: 'circle', filter: dot, paint: { 'circle-color': COLOR, 'circle-radius': 7, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
    ],
  };
}
