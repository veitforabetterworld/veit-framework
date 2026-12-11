/**
 * Reine Logik von `useVeitWakeLock` und `VeitFullscreenView` (ohne DOM testbar): Unterstützung, wann eine Sperre
 * gehalten werden soll, Texte de/en.
 */

/** Was der Hook vom `navigator` braucht (Screen Wake Lock API). */
export type VeitWakeLockNavigator = { wakeLock?: { request?: (type: 'screen') => Promise<unknown> } };

/** Gibt es die Screen Wake Lock API? */
export function veitWakeLockSupported(nav: VeitWakeLockNavigator | undefined | null): boolean {
  return typeof nav?.wakeLock?.request === 'function';
}

/**
 * Soll gerade eine Sperre bestehen? Nur, solange der Aufrufer sie will und die Seite sichtbar ist (verdeckte Seiten
 * verlieren die Sperre; beim Zurückkehren wird sie neu angefordert).
 */
export function veitWakeLockWanted(active: boolean, visibility: DocumentVisibilityState | undefined): boolean {
  return active && visibility !== 'hidden';
}

/** Texte von `VeitFullscreenView`. */
export type VeitFullscreenTexts = {
  /** Knopf zum Schließen der Vollbild-Ansicht. */
  close: string;
};

export type VeitFullscreenLocale = 'de' | 'en';

export const veitFullscreenTexts: Record<VeitFullscreenLocale, VeitFullscreenTexts> = {
  de: { close: 'Vollbild schließen' },
  en: { close: 'Exit full screen' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitFullscreenTextsFor(locale: string | undefined): VeitFullscreenTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitFullscreenTexts.de : veitFullscreenTexts.en;
}
