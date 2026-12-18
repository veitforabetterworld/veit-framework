import { densifyLineGeodesic, densifyRingGeodesic, maxEdgeMetersForMapZoom, type LngLatInput } from '@veit/map/geo';
import { useMemo } from 'react';

import { useMap } from './MapContext.js';
import { useVeitMapInteractionTick } from './useVeitMapInteractionTick.js';
import { VeitPolygon, VeitPolyline, type VeitPaint } from './VeitShapes.js';

export type VeitGeodesicShapeProps = {
  /** Stützpunkte `[lng, lat]` oder `{ lat, lng }`. */
  positions: readonly LngLatInput[];
  paint?: VeitPaint;
};

/** Linie entlang von Großkreisen, verdichtet nach Zoomstufe (lange Strecken biegen sich wie auf dem Globus). */
export function VeitGeodesicPolyline({ positions, paint }: VeitGeodesicShapeProps) {
  const map = useMap();
  const tick = useVeitMapInteractionTick(map);
  const dense = useMemo(() => {
    void tick;
    return densifyLineGeodesic(positions, maxEdgeMetersForMapZoom(map.getZoom()));
  }, [positions, tick, map]);
  if (dense.length < 2) return null;
  return <VeitPolyline positions={dense} paint={paint} />;
}

/** Fläche mit Großkreis-Kanten, verdichtet nach Zoomstufe. */
export function VeitGeodesicPolygon({ positions, paint }: VeitGeodesicShapeProps) {
  const map = useMap();
  const tick = useVeitMapInteractionTick(map);
  const dense = useMemo(() => {
    void tick;
    return densifyRingGeodesic(positions, maxEdgeMetersForMapZoom(map.getZoom()));
  }, [positions, tick, map]);
  if (dense.length < 4) return null;
  return <VeitPolygon positions={dense} paint={paint} />;
}
