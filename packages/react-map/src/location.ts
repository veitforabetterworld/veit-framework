import type { DeviceLocation } from './location.types.js';
import { browserHeading, browserPosition, mapPosition } from './locationLogic.js';

const HEADING_MS = 100;
const geo = (): Geolocation | undefined => navigator.geolocation;

export const deviceLocation: DeviceLocation = {
  current: async () => {
    const service = geo();
    return service ? browserPosition(service) : null;
  },
  watch: (onPosition, onDenied) => {
    const service = geo();
    const id = service?.watchPosition((position) => onPosition(mapPosition(position)), (error) => error.code === error.PERMISSION_DENIED && onDenied(), { enableHighAccuracy: true, maximumAge: 5000 });
    return () => void (id !== undefined && service!.clearWatch(id));
  },
  watchHeading: (onHeading) => {
    let last = 0;
    const listen = (event: Event) => {
      const now = Date.now();
      if (now - last < HEADING_MS) return;
      const heading = browserHeading(event as DeviceOrientationEvent, window.screen.orientation?.angle ?? 0);
      if (heading === null) return;
      last = now;
      onHeading(heading);
    };
    // Android meldet Nord nur über das erste, iOS nur über das zweite Ereignis.
    const types = ['deviceorientationabsolute', 'deviceorientation'];
    for (const type of types) window.addEventListener(type, listen);
    return () => {
      for (const type of types) window.removeEventListener(type, listen);
    };
  },
};
