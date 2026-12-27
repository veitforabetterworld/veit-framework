import { useCallback, useEffect, useRef, useState } from 'react';

import {
  VEIT_GEO_LOW_ACCURACY_WATCH_OPTIONS,
  VEIT_GEO_WATCH_OPTIONS,
  VEIT_HEADING_THROTTLE_MS,
  isVeitGeoPermissionDenied,
  requestVeitGeolocation,
  veitGeoPositionFrom,
  veitHeadingFromOrientation,
  type VeitGeoPosition,
  type VeitGeolocationMode,
} from './veitGeolocationLogic.js';

export type UseVeitGeolocationOptions = {
  /** Standort laufend beobachten (z. B. beim Bearbeiten eines Punkts, Foto-Modus). Standard `false`. */
  watch?: boolean;
  /** Beim Beobachten grob statt genau (Netz statt GPS). */
  lowAccuracy?: boolean;
  /** Kompassrichtung des Geräts mitlesen (`deviceorientation`, auf Android `deviceorientationabsolute`). Standard `false`. */
  heading?: boolean;
  /** Updates verwerfen, solange z. B. ein Marker gezogen wird. */
  paused?: boolean;
};

export type VeitGeolocationState = {
  /** Letzte bekannte Position (aus `locate` oder der Beobachtung). */
  position: VeitGeoPosition | null;
  /** Kompassrichtung des Geräts in Grad, sonst die GPS-Richtung, sonst `null`. */
  heading: number | null;
  /** `locate` läuft. */
  locating: boolean;
  /** Der Nutzer hat den Standort verweigert. */
  denied: boolean;
  /** Einmal abfragen (`interactive`: kurze Zeiten für Knöpfe). Setzt `position`. */
  locate: (mode?: VeitGeolocationMode) => Promise<VeitGeoPosition | null>;
  clear: () => void;
};

/**
 * Standort für Karten ohne eigenes `navigator.geolocation` im Host: einmalig (`locate`) oder laufend (`watch`),
 * optional mit Kompass. Quelle: Plenivo `lib/mapGeolocation.ts` und die Watch-Teile von `useMapElementDrawing`.
 */
export function useVeitGeolocation(options: UseVeitGeolocationOptions = {}): VeitGeolocationState {
  const { watch = false, lowAccuracy = false, heading: withHeading = false, paused = false } = options;
  const [position, setPosition] = useState<VeitGeoPosition | null>(null);
  const [compass, setCompass] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const locate = useCallback(async (mode: VeitGeolocationMode = 'interactive') => {
    setLocating(true);
    try {
      const next = await requestVeitGeolocation(mode);
      if (mounted.current && next) {
        setPosition(next);
        setDenied(false);
      }
      return next;
    } finally {
      if (mounted.current) setLocating(false);
    }
  }, []);

  useEffect(() => {
    if (!watch || typeof navigator === 'undefined' || !navigator.geolocation) return;
    const geo = navigator.geolocation;
    const id = geo.watchPosition(
      (pos) => {
        if (pausedRef.current) return;
        setPosition(veitGeoPositionFrom(pos));
        setDenied(false);
      },
      (error) => {
        // Zeitüberschreitung oder kein Signal: letzte Position behalten. Nur eine Verweigerung löscht sie.
        if (pausedRef.current || !isVeitGeoPermissionDenied(error)) return;
        setDenied(true);
        setPosition(null);
      },
      lowAccuracy ? VEIT_GEO_LOW_ACCURACY_WATCH_OPTIONS : VEIT_GEO_WATCH_OPTIONS,
    );
    return () => geo.clearWatch(id);
  }, [watch, lowAccuracy]);

  useEffect(() => {
    if (!withHeading || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setCompass(null);
      return;
    }
    let last = 0;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (pausedRef.current) return;
      const now = Date.now();
      if (now - last < VEIT_HEADING_THROTTLE_MS) return;
      const next = veitHeadingFromOrientation(
        event as DeviceOrientationEvent & { webkitCompassHeading?: number },
        window.screen?.orientation?.angle ?? 0,
      );
      if (next == null) return;
      last = now;
      setCompass(next);
    };
    // Chrome auf Android meldet Nord nur über `deviceorientationabsolute`, iOS nur über `deviceorientation`.
    window.addEventListener('deviceorientationabsolute', onOrientation as EventListener);
    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      window.removeEventListener('deviceorientationabsolute', onOrientation as EventListener);
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, [withHeading]);

  const clear = useCallback(() => setPosition(null), []);

  return { position, heading: compass ?? position?.heading ?? null, locating, denied, locate, clear };
}
