import type { VeitMapView } from '@veit/map';
import { useState, useSyncExternalStore } from 'react';
import { VeitMapController } from './controller.js';

/** Eine Karte steuern: an `VeitMap`, `VeitMapControls` und `VeitMapSearch` geben. */
export function useVeitMapController(): VeitMapController {
  return useState(() => new VeitMapController())[0];
}

/** Ausschnitt nach jeder Bewegung; vor dem Laden `null`. */
export const useVeitMapView = (map: VeitMapController): VeitMapView | null => useSyncExternalStore(map.onRest, map.restingView, map.restingView);

/** Ausschnitt auch während der Bewegung, für Kompass und Maßstab. */
export function useMovingMap<T extends string | number>(map: VeitMapController, read: (view: VeitMapView | null) => T): T {
  const get = () => read(map.view());
  return useSyncExternalStore(map.onMoving, get, get);
}
