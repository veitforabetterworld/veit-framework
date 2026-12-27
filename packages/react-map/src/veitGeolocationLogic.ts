/**
 * Standort des Geräts ohne React: einmal abfragen (erst schnell über Netz/WLAN, dann genau über GPS, danach kurz
 * beobachten), Optionen für die Live-Beobachtung, Kompassrichtung aus `deviceorientation` und der Genauigkeitskreis.
 * Quelle: Plenivo `lib/mapGeolocation.ts`. Stufen und Zeiten legt das Framework fest.
 */

export type VeitGeoPosition = {
  lng: number;
  lat: number;
  /** Genauigkeit in Metern (Radius), `null` wenn unbekannt. */
  accuracy: number | null;
  /** Bewegungsrichtung laut GPS in Grad (0 = Nord), `null` wenn unbekannt oder im Stand. */
  heading: number | null;
  timestamp: number;
};

export type VeitGeolocationMode = 'default' | 'interactive';

/** Live-Beobachtung (ohne Timeout, der Browser darf für GPS nachjustieren). */
export const VEIT_GEO_WATCH_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 5000 };

/** Live-Beobachtung, wenn grob reicht (spart Akku). */
export const VEIT_GEO_LOW_ACCURACY_WATCH_OPTIONS: PositionOptions = { enableHighAccuracy: false, maximumAge: 30_000 };

/** Versuche mit `getCurrentPosition`, der Reihe nach. `interactive` (Knopf): kürzere Zeiten. */
export const VEIT_GEO_ATTEMPTS: Record<VeitGeolocationMode, readonly PositionOptions[]> = {
  default: [
    { enableHighAccuracy: false, maximumAge: 300_000, timeout: 12_000 },
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
  ],
  interactive: [
    { enableHighAccuracy: false, maximumAge: 60_000, timeout: 6_000 },
    { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 },
  ],
};

/** Danach kurz `watchPosition` (hilft am Desktop ohne GPS): Optionen und Wartezeit in ms. */
export const VEIT_GEO_WATCH_ATTEMPTS: Record<VeitGeolocationMode, readonly (readonly [PositionOptions, number])[]> = {
  default: [
    [{ enableHighAccuracy: false, maximumAge: 300_000 }, 15_000],
    [{ enableHighAccuracy: true, maximumAge: 0 }, 20_000],
  ],
  interactive: [
    [{ enableHighAccuracy: false, maximumAge: 60_000 }, 6_000],
    [{ enableHighAccuracy: true, maximumAge: 0 }, 8_000],
  ],
};

/** Kompass höchstens alle 100 ms übernehmen. */
export const VEIT_HEADING_THROTTLE_MS = 100;

/** „Mein Standort“ zoomt mindestens so weit hinein. */
export const VEIT_LOCATE_MIN_ZOOM = 14;

/** Genauigkeitskreis höchstens so groß (m); grobe IP-Ortung sonst bildschirmfüllend. */
export const VEIT_ACCURACY_MAX_RADIUS_M = 5000;

/** Feste Farbe des eigenen Standorts (wie in Karten-Apps üblich), unabhängig vom Branding. */
export const VEIT_LOCATION_COLOR = '#1a73e8';

export function veitGeoPositionFrom(pos: GeolocationPosition): VeitGeoPosition {
  const { coords } = pos;
  const finite = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    lng: coords.longitude,
    lat: coords.latitude,
    accuracy: finite(coords.accuracy),
    heading: finite(coords.heading),
    timestamp: pos.timestamp,
  };
}

/** `PERMISSION_DENIED` (Code 1); andere Fehler (Zeit, kein Signal) sind vorübergehend. */
export function isVeitGeoPermissionDenied(error: { code?: number } | null | undefined): boolean {
  return error?.code === 1;
}

function browserGeolocation(): Geolocation | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator.geolocation;
}

function currentOnce(geo: Geolocation, options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => geo.getCurrentPosition(resolve, reject, options));
}

function watchOnce(geo: Geolocation, options: PositionOptions, maxWaitMs: number): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let watchId: number | null = null;
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (watchId != null) geo.clearWatch(watchId);
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), maxWaitMs);
    watchId = geo.watchPosition(
      (pos) => finish(() => resolve(pos)),
      (err) => finish(() => reject(err)),
      options,
    );
    if (settled) geo.clearWatch(watchId);
  });
}

/**
 * Standort einmal abfragen; `null`, wenn der Browser keinen liefert oder alle Versuche scheitern. Eine Verweigerung
 * bricht sofort ab (weitere Versuche fragen nicht erneut). `geo` nur für Tests.
 */
export async function requestVeitGeolocation(
  mode: VeitGeolocationMode = 'default',
  geo: Geolocation | undefined = browserGeolocation(),
): Promise<VeitGeoPosition | null> {
  if (!geo) return null;
  for (const options of VEIT_GEO_ATTEMPTS[mode]) {
    try {
      return veitGeoPositionFrom(await currentOnce(geo, options));
    } catch (error) {
      if (isVeitGeoPermissionDenied(error as { code?: number })) return null;
    }
  }
  for (const [options, maxWaitMs] of VEIT_GEO_WATCH_ATTEMPTS[mode]) {
    try {
      return veitGeoPositionFrom(await watchOnce(geo, options, maxWaitMs));
    } catch (error) {
      if (isVeitGeoPermissionDenied(error as { code?: number })) return null;
    }
  }
  return null;
}

/**
 * Kompassrichtung der Bildschirm-Oberkante (0 = Nord, im Uhrzeigersinn) aus `deviceorientation` oder
 * `deviceorientationabsolute`. iOS liefert `webkitCompassHeading`, andere Browser `alpha` gegen den Uhrzeigersinn.
 * `alpha` zählt nur mit `absolute`: sonst ist der Nullpunkt beliebig (Chrome auf Android) und nicht Nord.
 * `screenAngle`: `screen.orientation.angle`, damit die Richtung auch im Querformat stimmt.
 */
export function veitHeadingFromOrientation(
  event: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number },
  screenAngle = 0,
): number | null {
  const normalize = (deg: number) => ((deg % 360) + 360) % 360;
  const compass = event.webkitCompassHeading;
  if (typeof compass === 'number' && Number.isFinite(compass)) return normalize(compass + screenAngle);
  const alpha = event.alpha;
  if (!event.absolute || typeof alpha !== 'number' || !Number.isFinite(alpha)) return null;
  return normalize(screenAngle - alpha);
}

/** Radius des Genauigkeitskreises in Metern oder `null` (unbekannt). Begrenzung siehe `VEIT_ACCURACY_MAX_RADIUS_M`. */
export function veitAccuracyRadius(accuracy: number | null | undefined): number | null {
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy <= 0) return null;
  return Math.min(accuracy, VEIT_ACCURACY_MAX_RADIUS_M);
}

export type VeitGeolocationTexts = {
  /** Tooltip und Name des Standort-Markers. */
  yourLocation: string;
};

export const veitGeolocationTexts: Record<'de' | 'en', VeitGeolocationTexts> = {
  de: { yourLocation: 'Ihr Standort' },
  en: { yourLocation: 'Your location' },
};

export function veitGeolocationTextsFor(locale: string | undefined): VeitGeolocationTexts {
  return (locale ?? 'de').split('-')[0]?.toLowerCase() === 'de' ? veitGeolocationTexts.de : veitGeolocationTexts.en;
}
