/** Zeitregler ohne React: Tastatur, Abspielen, Zeigerposition, Texte. Tests in `veitChartTime.test.ts`. */

/** Ein Zeitpunkt des Reglers (Radarbild, Temperaturkarte …). */
export type VeitTimeFrame = {
  time: Date | number | string;
  kind: 'observed' | 'forecast';
};

/** Anzeigedauer eines Bildes beim Abspielen (ms, fest). */
export const VEIT_TIME_SCRUBBER_FRAME_MS = 600;
/** Das letzte Bild bleibt länger stehen, bevor es von vorn beginnt (ms, fest). */
export const VEIT_TIME_SCRUBBER_END_HOLD_MS = 1500;

/** Nächstes Bild beim Abspielen: am Ende wieder von vorn. */
export function veitScrubberNextIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return index >= count - 1 ? 0 : Math.max(0, index + 1);
}

/** Wie lange das Bild `index` beim Abspielen steht. */
export function veitScrubberHoldMs(index: number, count: number): number {
  return index >= count - 1 ? VEIT_TIME_SCRUBBER_END_HOLD_MS : VEIT_TIME_SCRUBBER_FRAME_MS;
}

export function clampVeitScrubberIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(index)));
}

export type VeitScrubberKeyAction = { type: 'index'; index: number } | { type: 'toggle' } | null;

/** Tastatur am Regler: ←/→ ein Bild, Bild ↑/↓ fünf, Pos1/Ende, Leertaste spielt/hält an. */
export function veitScrubberKey(key: string, index: number, count: number): VeitScrubberKeyAction {
  if (count <= 0) return null;
  const go = (next: number): VeitScrubberKeyAction => ({ type: 'index', index: clampVeitScrubberIndex(next, count) });
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return go(index - 1);
    case 'ArrowRight':
    case 'ArrowUp':
      return go(index + 1);
    case 'PageDown':
      return go(index - 5);
    case 'PageUp':
      return go(index + 5);
    case 'Home':
      return go(0);
    case 'End':
      return go(count - 1);
    case ' ':
    case 'Spacebar':
      return { type: 'toggle' };
    default:
      return null;
  }
}

/** Bild unter dem Zeiger: `x` relativ zur Spur, jedes Bild ein gleich breiter Abschnitt. */
export function veitScrubberIndexAt(x: number, width: number, count: number): number {
  if (count <= 1 || !(width > 0)) return 0;
  return clampVeitScrubberIndex(Math.floor((x / width) * count), count);
}

/** Mitte des Bildes `index` auf der Spur in Prozent (für Knopf und „jetzt“-Marke). */
export function veitScrubberPercent(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((clampVeitScrubberIndex(index, count) + 0.5) / count) * 100;
}

/** Jetzt = letztes beobachtetes Bild (davor nur Vorhersage: das erste); `-1` ohne Bilder. */
export function veitScrubberLiveIndex(frames: readonly VeitTimeFrame[]): number {
  if (frames.length === 0) return -1;
  for (let i = frames.length - 1; i >= 0; i -= 1) {
    if (frames[i]?.kind === 'observed') return i;
  }
  return 0;
}

/** Texte von `VeitTimeScrubber`. */
export type VeitTimeScrubberTexts = {
  timeline: string;
  previous: string;
  next: string;
  play: string;
  pause: string;
  live: string;
  now: string;
  observed: string;
  forecast: string;
};

export const veitTimeScrubberTexts: Record<'de' | 'en', VeitTimeScrubberTexts> = {
  de: {
    timeline: 'Zeitpunkt',
    previous: 'Vorheriges Bild',
    next: 'Nächstes Bild',
    play: 'Abspielen',
    pause: 'Anhalten',
    live: 'Live',
    now: 'jetzt',
    observed: 'Beobachtung',
    forecast: 'Vorhersage',
  },
  en: {
    timeline: 'Point in time',
    previous: 'Previous frame',
    next: 'Next frame',
    play: 'Play',
    pause: 'Pause',
    live: 'Live',
    now: 'now',
    observed: 'Observed',
    forecast: 'Forecast',
  },
};

export function veitTimeScrubberTextsFor(locale: string | undefined): VeitTimeScrubberTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitTimeScrubberTexts.de : veitTimeScrubberTexts.en;
}
