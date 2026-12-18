import { maxEdgeMetersForMapZoom, type LngLat } from '@veit/map/geo';
import { useMemo } from 'react';

import { useMap } from './MapContext.js';
import type { VeitMapDrawState } from './useVeitMapDraw.js';
import { useVeitMapInteractionTick } from './useVeitMapInteractionTick.js';
import { VeitGeodesicPolygon, VeitGeodesicPolyline } from './VeitGeodesicShapes.js';
import { VEIT_DRAW_COLOR, VEIT_DRAW_FILL, veitDrawGeometryRing } from './veitMapDrawLogic.js';
import { VeitMarker, VeitPolygon } from './VeitShapes.js';

export type VeitDrawPreviewProps = {
  /** Rückgabe von `useVeitMapDraw`. */
  draw: Pick<VeitMapDrawState, 'mode' | 'preview' | 'finish' | 'addVertex' | 'vertices'>;
  /** Linienfarbe (Branding des Hosts); Standard `VEIT_DRAW_COLOR`. */
  color?: string;
};

const VERTEX_PX = 10;

/**
 * Live-Vorschau beim Zeichnen: bisheriger Linienzug, Gummiband zum Cursor (gestrichelt bei Linien), Polygonfläche,
 * Kreis bzw. Rechteck in Metern und die gesetzten Stützpunkte. Klick auf den ersten Stützpunkt schließt ein Polygon,
 * Klick auf den letzten eine Linie. Quelle: Plenivo `MapGeodesicPreviews.tsx` und die Vorschau in `MapViewCanvasBody`.
 */
export function VeitDrawPreview({ draw, color = VEIT_DRAW_COLOR }: VeitDrawPreviewProps) {
  const map = useMap();
  const { mode, preview } = draw;
  const tick = useVeitMapInteractionTick(map, preview.shape != null);
  const shapeRing = useMemo(() => {
    void tick;
    return preview.shape ? veitDrawGeometryRing(preview.shape, maxEdgeMetersForMapZoom(map.getZoom())) : null;
  }, [preview.shape, tick, map]);

  if (mode == null) return null;
  const last = preview.vertices.length - 1;

  const onVertexClick = (index: number, position: LngLat) => {
    if ((mode === 'polygon' && index === 0) || (mode === 'line' && index === last)) {
      draw.finish();
      return;
    }
    draw.addVertex(position, draw.vertices[index]?.snapId ?? null);
  };

  return (
    <>
      {preview.area ? (
        <VeitGeodesicPolygon positions={preview.area} paint={{ color, fillColor: color, fillOpacity: 0.15, weight: 0, opacity: 0 }} />
      ) : null}
      {preview.path ? <VeitGeodesicPolyline positions={preview.path} paint={{ color, weight: 3, opacity: 0.9 }} /> : null}
      {preview.rubber ? (
        <VeitGeodesicPolyline
          positions={preview.rubber}
          paint={{ color, weight: 2, opacity: 0.8, ...(mode === 'line' ? { dashArray: [2, 2] } : {}) }}
        />
      ) : null}
      {preview.closing ? (
        <VeitGeodesicPolyline positions={preview.closing} paint={{ color, weight: 2, opacity: 0.5, dashArray: [2, 2] }} />
      ) : null}
      {shapeRing ? <VeitPolygon positions={shapeRing} paint={{ color, fillColor: color, fillOpacity: 0.15, weight: 2 }} /> : null}
      {preview.vertices.map((position, index) => (
        <VeitMarker key={`${index}-${position[0]}-${position[1]}`} position={position} onClick={() => onVertexClick(index, position)}>
          <span
            style={{
              display: 'block',
              width: VERTEX_PX,
              height: VERTEX_PX,
              borderRadius: '50%',
              background: VEIT_DRAW_FILL,
              border: `2px solid ${color}`,
              boxSizing: 'border-box',
              cursor: 'pointer',
            }}
          />
        </VeitMarker>
      ))}
    </>
  );
}
