import type { ReactNode } from 'react';

import { VeitMarker, VeitPopup, type VeitLngLatInput } from './VeitShapes.js';

export type VeitPixelDotProps = {
  position: VeitLngLatInput;
  /** Radius in Bildschirmpixeln (bleibt beim Zoomen gleich groß). */
  radius: number;
  color: string;
  fillColor: string;
  weight?: number;
  title?: string;
  onClick?: () => void;
  popup?: ReactNode;
};

/** Punkt mit fester Pixelgröße (wie Leaflets `CircleMarker`). Quelle: Plenivo `MapPixelDot.tsx`. */
export function VeitPixelDot({ position, radius, color, fillColor, weight = 2, title, onClick, popup }: VeitPixelDotProps) {
  const size = radius * 2;
  return (
    <VeitMarker position={position} onClick={onClick ? () => onClick() : undefined}>
      <span
        title={title}
        style={{
          display: 'block',
          width: size,
          height: size,
          borderRadius: '50%',
          background: fillColor,
          border: `${weight}px solid ${color}`,
          boxSizing: 'border-box',
          cursor: onClick ? 'pointer' : undefined,
        }}
      />
      {popup != null ? <VeitPopup>{popup}</VeitPopup> : null}
    </VeitMarker>
  );
}
