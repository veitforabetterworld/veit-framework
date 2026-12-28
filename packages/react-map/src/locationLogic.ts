export type VeitMapPosition = {
  lngLat: [lng: number, lat: number];
  /** Genauigkeit in Metern (Radius). */
  accuracy: number | null;
  /** Bewegungsrichtung in Grad (0 = Nord), im Stand `null`. */
  heading: number | null;
  /** m/s, im Stand oft `null`. */
  speed: number | null;
  timestamp: number;
};

type RawPosition = { coords: { latitude: number; longitude: number; accuracy: number | null; heading: number | null; speed: number | null }; timestamp: number };

/** Ortung von Browser und App in einer Form. Android meldet im Stand die Richtung -1. */
export function mapPosition({ coords, timestamp }: RawPosition): VeitMapPosition {
  const known = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);
  return { lngLat: [coords.longitude, coords.latitude], accuracy: known(coords.accuracy), heading: known(coords.heading), speed: known(coords.speed), timestamp };
}

/** Der Reihe nach, bis einer klappt: erst schnell über das Netz, dann genau. */
const ATTEMPTS: readonly PositionOptions[] = [
  { enableHighAccuracy: false, maximumAge: 60_000, timeout: 6_000 },
  { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 },
];
/** Rechner ohne GPS antworten oft nur beim Beobachten. */
const WATCH_MS = 8_000;
const DENIED = 1;

/** Standort im Browser einmal bestimmen; `null` ohne Signal. Nach einer Absage fragt der Browser nicht erneut. */
export async function browserPosition(geo: Geolocation): Promise<VeitMapPosition | 'denied' | null> {
  for (const options of ATTEMPTS) {
    const result = await new Promise<GeolocationPosition | number>((resolve) => geo.getCurrentPosition(resolve, (error) => resolve(error.code), options));
    if (result === DENIED) return 'denied';
    if (typeof result !== 'number') return mapPosition(result);
  }
  return new Promise((resolve) => {
    let watch: number | undefined;
    const finish = (result: VeitMapPosition | 'denied' | null) => {
      clearTimeout(timer);
      if (watch !== undefined) geo.clearWatch(watch);
      resolve(result);
    };
    const timer = setTimeout(() => finish(null), WATCH_MS);
    watch = geo.watchPosition((position) => finish(mapPosition(position)), (error) => finish(error.code === DENIED ? 'denied' : null), { enableHighAccuracy: true, maximumAge: 0 });
  });
}

/**
 * Kompassrichtung der oberen Bildschirmkante. iOS liefert `webkitCompassHeading`, andere Browser `alpha` gegen den
 * Uhrzeigersinn; ohne `absolute` ist dessen Nullpunkt beliebig und nicht Nord.
 */
export function browserHeading(event: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number }, screenAngle: number): number | null {
  const turn = (degrees: number) => ((degrees % 360) + 360) % 360;
  if (Number.isFinite(event.webkitCompassHeading)) return turn(event.webkitCompassHeading! + screenAngle);
  return event.absolute && Number.isFinite(event.alpha) ? turn(screenAngle - event.alpha!) : null;
}
