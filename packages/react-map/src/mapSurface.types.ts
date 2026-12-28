import type { VeitMapCamera, VeitMapContent, VeitMapInset, VeitMapPress, VeitMapView } from '@veit/map';
import type { StyleSpecification } from 'maplibre-gl';
import type { ReactNode, Ref } from 'react';
import type { MapSurfaceHandle } from './controller.js';

export type MapSurfaceProps = {
  ref: Ref<MapSurfaceHandle>;
  label: string;
  dark: boolean;
  style: StyleSpecification;
  content: readonly VeitMapContent[];
  globe: boolean;
  terrain: boolean;
  camera: VeitMapCamera;
  inset: VeitMapInset;
  onView: (view: VeitMapView, settled: boolean) => void;
  onPress?: (press: VeitMapPress) => void;
  onLongPress?: (press: VeitMapPress) => void;
  onHover?: (lngLat: [number, number] | null) => void;
  /** Marker, sobald die Karte steht. */
  children?: ReactNode;
};
