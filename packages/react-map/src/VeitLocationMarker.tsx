import { VeitCircle, VeitMarker, type VeitLngLat } from './VeitShapes.js';
import { VEIT_LOCATION_COLOR, veitAccuracyRadius, veitGeolocationTextsFor } from './veitGeolocationLogic.js';

export type VeitLocationMarkerProps = {
  /** Position; `null` zeigt nichts. `accuracy` und `heading` einer `VeitGeoPosition` werden genutzt. */
  position: (VeitLngLat & { accuracy?: number | null; heading?: number | null }) | null;
  /** Richtung in Grad (0 = Nord); überschreibt `position.heading`. Mit Richtung ein Pfeil, sonst ein Punkt. */
  heading?: number | null;
  /** Genauigkeit in Metern; überschreibt `position.accuracy`. */
  accuracy?: number | null;
  /** Tooltip; Standard „Ihr Standort“ / „Your location“. */
  label?: string;
  locale?: string;
};

const DOT_PX = 20;
const ARROW_W = 24;
const ARROW_H = 28;
/** Der Pfeil dreht um die Position, nicht um seine Bildmitte. */
const ARROW_SHIFT_PX = ARROW_H - 2 - ARROW_H / 2;

/**
 * Eigener Standort: blauer Punkt (oder Pfeil mit Richtung) und Genauigkeitskreis in Metern auf dem Boden.
 * Quelle: Plenivo `MyLocationMarker.tsx`.
 */
export function VeitLocationMarker({ position, heading, accuracy, label, locale }: VeitLocationMarkerProps) {
  if (!position) return null;
  const dir = heading !== undefined ? heading : (position.heading ?? null);
  const radius = veitAccuracyRadius(accuracy !== undefined ? accuracy : position.accuracy);
  const arrow = dir != null && Number.isFinite(dir);
  const title = label ?? veitGeolocationTextsFor(locale).yourLocation;
  return (
    <>
      {radius != null ? (
        <VeitCircle
          center={position}
          radiusMeters={radius}
          paint={{ color: VEIT_LOCATION_COLOR, weight: 1, opacity: 0.5, fillOpacity: 0.12 }}
        />
      ) : null}
      <VeitMarker position={position}>
        <span
          role="img"
          aria-label={title}
          title={title}
          style={{
            display: 'block',
            lineHeight: 0,
            filter: 'drop-shadow(0 1px 3px rgb(0 0 0 / 0.35))',
            transform: arrow ? `rotate(${dir}deg) translateY(-${ARROW_SHIFT_PX}px)` : undefined,
          }}
        >
          {arrow ? (
            <svg viewBox="0 0 24 28" width={ARROW_W} height={ARROW_H} aria-hidden>
              <path d="M12 2 L6 26 L18 26 Z" fill={VEIT_LOCATION_COLOR} stroke="#fff" strokeWidth={2} strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width={DOT_PX} height={DOT_PX} aria-hidden>
              <circle cx="12" cy="12" r="9" fill={VEIT_LOCATION_COLOR} stroke="#fff" strokeWidth={3} />
            </svg>
          )}
        </span>
      </VeitMarker>
    </>
  );
}
