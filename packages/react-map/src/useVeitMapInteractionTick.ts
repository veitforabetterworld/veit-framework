import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useState } from 'react';

/**
 * Zähler, der sich während Verschieben, Zoomen und Pinch je Animationsframe erhöht (`move`/`zoom`, nicht erst
 * `moveend`). Für zoom- oder pixelabhängige Overlays, die sonst hinter der Karte herhinken. Quelle: Plenivo
 * `useMapInteractionTick`.
 */
export function useVeitMapInteractionTick(map: MapLibreMap, enabled = true): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const bump = () => {
      if (raf !== 0) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setTick((k) => k + 1);
      });
    };
    const events = ['move', 'zoom', 'moveend', 'zoomend'] as const;
    for (const e of events) map.on(e, bump);
    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      for (const e of events) map.off(e, bump);
    };
  }, [map, enabled]);
  return tick;
}
