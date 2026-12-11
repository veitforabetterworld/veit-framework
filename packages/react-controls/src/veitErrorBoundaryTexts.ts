/** Texte von `VeitErrorBoundary` (Fehlerzustand nach einem Absturz des Inhalts). */
export type VeitErrorBoundaryTexts = {
  /** Titel des Fehlerzustands. */
  title: string;
  /** Text darunter. */
  description: string;
  /** Knopf, der den Inhalt neu aufbaut. */
  retry: string;
};

export type VeitErrorBoundaryLocale = 'de' | 'en';

export const veitErrorBoundaryTexts: Record<VeitErrorBoundaryLocale, VeitErrorBoundaryTexts> = {
  de: {
    title: 'Hier ist etwas schiefgelaufen',
    description: 'Dieser Bereich konnte nicht angezeigt werden. Der Rest der Seite funktioniert weiter.',
    retry: 'Erneut versuchen',
  },
  en: {
    title: 'Something went wrong here',
    description: 'This area could not be shown. The rest of the page keeps working.',
    retry: 'Try again',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitErrorBoundaryTextsFor(locale: string | undefined): VeitErrorBoundaryTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitErrorBoundaryTexts.de : veitErrorBoundaryTexts.en;
}

/** Haben sich die `resetKeys` geändert (dann baut die Fehlergrenze den Inhalt neu auf)? */
export function veitResetKeysChanged(prev: readonly unknown[] | undefined, next: readonly unknown[] | undefined): boolean {
  if (prev === next) return false;
  if (prev == null || next == null) return prev !== next;
  if (prev.length !== next.length) return true;
  return prev.some((value, i) => !Object.is(value, next[i]));
}
