import type { GeoJSONSource, LineLayerSpecification, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import { useEffect, useId, useRef } from 'react';

import { useMap } from './MapContext.js';
import { useMapLayer } from './useMapLayer.js';
import { VEIT_DRAW_COLOR, VEIT_WORLD_RING } from './veitMapDrawLogic.js';
import type { VeitPaint } from './VeitShapes.js';

type Pair = readonly [number, number];

function closed(ring: readonly Pair[]): [number, number][] {
  const out = ring.map((p) => [p[0], p[1]] as [number, number]);
  const first = out[0];
  const last = out[out.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) out.push([first[0], first[1]]);
  return out;
}

export type VeitMaskPolygonProps = {
  /** Loch `[lng, lat]`: der freie Bereich (z. B. `veitDrawGeometryRing(circle, …)`). */
  hole: readonly Pair[];
  /** Äußerer Ring; Standard: die ganze Welt (`VEIT_WORLD_RING`). */
  outer?: readonly Pair[];
  /** Standard: Füllung in `VEIT_DRAW_COLOR`, Deckkraft 0,35, keine Kontur. */
  paint?: VeitPaint;
  onClick?: () => void;
};

/**
 * Umgekehrte Fläche: alles außerhalb von `hole` gefüllt (Sperrgebiet, „nur hier“, Druckausschnitt). Quelle: Plenivo
 * `MapMaskPolygon.tsx`.
 */
export function VeitMaskPolygon({ hole, outer = VEIT_WORLD_RING, paint = {}, onClick }: VeitMaskPolygonProps) {
  const map = useMap();
  const sourceId = `veit-mask-${useId().replace(/:/g, '')}`;
  const fillId = `${sourceId}-fill`;
  const lineId = `${sourceId}-line`;
  const latest = useRef({ hole, outer, paint, onClick });
  latest.current = { hole, outer, paint, onClick };

  const sync = (target: MapLibreMap) => {
    if (!target.getStyle()) return;
    const { hole: h, outer: o, paint: p } = latest.current;
    const data = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Polygon' as const, coordinates: [closed(o), closed(h)] },
    };
    const existing = target.getSource(sourceId) as GeoJSONSource | undefined;
    if (existing) void existing.setData(data);
    else target.addSource(sourceId, { type: 'geojson', data });

    const fillColor = p.fillColor ?? p.color ?? VEIT_DRAW_COLOR;
    const fillOpacity = p.fillOpacity ?? 0.35;
    if (target.getLayer(fillId)) {
      target.setPaintProperty(fillId, 'fill-color', fillColor);
      target.setPaintProperty(fillId, 'fill-opacity', fillOpacity);
    } else {
      target.addLayer({ id: fillId, type: 'fill', source: sourceId, paint: { 'fill-color': fillColor, 'fill-opacity': fillOpacity } });
    }
    const linePaint: NonNullable<LineLayerSpecification['paint']> = {
      'line-color': p.color ?? 'transparent',
      'line-width': p.weight ?? 0,
      'line-opacity': p.opacity ?? 1,
      ...(p.dashArray && p.dashArray.length > 0
        ? { 'line-dasharray': [...p.dashArray] as NonNullable<LineLayerSpecification['paint']>['line-dasharray'] }
        : {}),
    };
    // Strichmuster lässt sich nicht zurücksetzen: Linie neu anlegen.
    if (target.getLayer(lineId)) target.removeLayer(lineId);
    target.addLayer({ id: lineId, type: 'line', source: sourceId, paint: linePaint });
  };

  useMapLayer(sync);

  const dataKey = JSON.stringify({ hole, outer, paint });
  useEffect(() => {
    sync(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dataKey deckt hole/outer/paint ab
  }, [map, dataKey, sourceId]);

  useEffect(
    () => () => {
      try {
        if (!map.getStyle()) return;
        if (map.getLayer(lineId)) map.removeLayer(lineId);
        if (map.getLayer(fillId)) map.removeLayer(fillId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        /* Karte schon abgebaut */
      }
    },
    [map, sourceId, fillId, lineId],
  );

  useEffect(() => {
    const onLayerClick = (event: MapLayerMouseEvent) => {
      if (!latest.current.onClick) return;
      event.originalEvent.stopPropagation();
      latest.current.onClick();
    };
    const arm = () => {
      for (const id of [fillId, lineId]) if (map.getLayer(id)) map.on('click', id, onLayerClick);
    };
    const disarm = () => {
      for (const id of [fillId, lineId]) map.off('click', id, onLayerClick);
    };
    const onStyle = () => {
      disarm();
      arm();
    };
    arm();
    map.on('style.load', onStyle);
    return () => {
      map.off('style.load', onStyle);
      disarm();
    };
  }, [map, fillId, lineId, dataKey]);

  return null;
}
