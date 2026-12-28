import type { VeitMapLngLat } from '@veit/map';
import type { ReactNode } from 'react';

export type VeitMapMarkerProps = {
  position: VeitMapLngLat;
  /** Name für Screenreader; ohne `onPress` und ohne Ziehen ist der Marker nur Schmuck. */
  label?: string;
  /** Punkt des Bildes, der auf der Stelle steht. */
  anchor?: 'center' | 'bottom';
  onPress?: () => void;
  /** Mit `onMove` lässt sich der Marker ziehen; `onDrag` meldet die Stelle unterwegs. */
  onMove?: (to: VeitMapLngLat) => void;
  onDrag?: (at: VeitMapLngLat) => void;
  children: ReactNode;
};
