import { toLngLat, type LngLatInput } from '@veit/map/geo';
import type { ReactNode } from 'react';

import { VEIT_DRAW_COLOR, VEIT_DRAW_FILL, veitDrawSnap, type VeitDrawVertex, type VeitSnapPoint } from './veitMapDrawLogic.js';
import { VeitMarker, VeitPopup } from './VeitShapes.js';

export type VeitVertexHandlesProps = {
  /** Stützpunkte der Form, die bearbeitet wird. */
  coordinates: readonly LngLatInput[];
  /** Losgelassen: neue Position, gefangen an `snapPoints` (dann mit deren ID). Mit `veitMoveVertex` übernehmen. */
  onMove: (index: number, vertex: VeitDrawVertex) => void;
  /** Während des Ziehens (ungefangen), z. B. für eine Live-Vorschau der Form. */
  onDrag?: (index: number, vertex: VeitDrawVertex) => void;
  onDragStart?: (index: number) => void;
  onDragEnd?: (index: number) => void;
  snapPoints?: readonly VeitSnapPoint[];
  /** Linienfarbe; Standard `VEIT_DRAW_COLOR`. */
  color?: string;
  /** Popup an einem Stützpunkt (z. B. Werkzeuge der Form). */
  popupAt?: number;
  popup?: ReactNode;
};

const HANDLE_PX = 14;

/**
 * Ziehbare Griffe an den Stützpunkten einer Linie oder Fläche; beim Loslassen fängt der Punkt an `snapPoints`.
 * Quelle: Plenivo `VertexHandle`/`VertexEditHandles` in `components/map/MapElements.tsx`.
 */
export function VeitVertexHandles({
  coordinates,
  onMove,
  onDrag,
  onDragStart,
  onDragEnd,
  snapPoints,
  color = VEIT_DRAW_COLOR,
  popupAt,
  popup,
}: VeitVertexHandlesProps) {
  return (
    <>
      {coordinates.map((c, i) => {
        const v = toLngLat(c);
        return (
          <VeitMarker
            key={`vtx-${i}`}
            position={v}
            draggable
            onDragStart={() => onDragStart?.(i)}
            onDrag={(p) => onDrag?.(i, { position: [p.lng, p.lat], snapId: null })}
            onDragEnd={(p) => {
              onDragEnd?.(i);
              onMove(i, veitDrawSnap([p.lng, p.lat], snapPoints));
            }}
          >
            <span
              style={{
                display: 'block',
                width: HANDLE_PX,
                height: HANDLE_PX,
                borderRadius: '50%',
                background: VEIT_DRAW_FILL,
                border: `2px solid ${color}`,
                boxShadow: '0 1px 4px rgb(0 0 0 / 0.35)',
                boxSizing: 'border-box',
                cursor: 'grab',
              }}
            />
            {i === popupAt && popup != null ? <VeitPopup>{popup}</VeitPopup> : null}
          </VeitMarker>
        );
      })}
    </>
  );
}
