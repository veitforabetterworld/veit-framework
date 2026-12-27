/** Texte von `VeitTabBar` (Überlauf „Mehr“). */
export type VeitTabBarTexts = {
  /** Beschriftung des Überlaufknopfs. */
  more: string;
  /** Titel bzw. aria-label der Liste der übrigen Reiter. */
  moreTitle: string;
  /** Schließen-Knopf der Liste auf kompaktem Container. */
  close: string;
  /** Ansage an Reitern mit `invalid`. */
  invalid: string;
};

export type VeitTabBarLocale = 'de' | 'en';

export const veitTabBarTexts: Record<VeitTabBarLocale, VeitTabBarTexts> = {
  de: { more: 'Mehr', moreTitle: 'Weitere Reiter', close: 'Schließen', invalid: 'enthält Fehler' },
  en: { more: 'More', moreTitle: 'More tabs', close: 'Close', invalid: 'has errors' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch, ohne Angabe Deutsch. */
export function veitTabBarTextsFor(locale: string | undefined): VeitTabBarTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitTabBarTexts.de : veitTabBarTexts.en;
}
