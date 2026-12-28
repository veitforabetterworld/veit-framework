import * as Location from 'expo-location';
import type { DeviceLocation } from './location.types.js';
import { mapPosition } from './locationLogic.js';

const FRESH_MS = 8000;

/** Startet nach der Erlaubnis; ein Ende davor zählt auch. */
function watching(start: () => Promise<Location.LocationSubscription>, onDenied?: () => void): () => void {
  let stopped = false;
  let subscription: Location.LocationSubscription | undefined;
  void (async () => {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return onDenied?.();
    if (stopped) return;
    subscription = await start();
    if (stopped) subscription.remove();
  })().catch((error: unknown) => console.warn('[map] Standort:', error));
  return () => {
    stopped = true;
    subscription?.remove();
  };
}

export const deviceLocation: DeviceLocation = {
  current: async () => {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return 'denied';
    // Manche Geräte liefern ohne neues Signal nichts; dann zählt die letzte bekannte Stelle.
    const fresh = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), FRESH_MS)),
    ]);
    const position = fresh ?? (await Location.getLastKnownPositionAsync().catch(() => null));
    return position && mapPosition(position);
  },
  watch: (onPosition, onDenied) => watching(() => Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 1 }, (position) => onPosition(mapPosition(position))), onDenied),
  watchHeading: (onHeading) => watching(() => Location.watchHeadingAsync(({ trueHeading, magHeading }) => onHeading(trueHeading >= 0 ? trueHeading : magHeading))),
};
