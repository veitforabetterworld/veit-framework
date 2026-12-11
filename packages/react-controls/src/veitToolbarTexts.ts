/** Texte von `VeitToolbar` (Überlauf „Mehr“). */
export type VeitToolbarTexts = {
  /** aria-label und Tooltip des Überlaufknopfs. */
  more: string;
  /** Titel bzw. aria-label der Liste der übrigen Werkzeuge. */
  moreTitle: string;
  /** Schließen-Knopf der Liste auf kompaktem Container. */
  close: string;
};

export type VeitToolbarLocale = 'de' | 'en';

export const veitToolbarTexts: Record<VeitToolbarLocale, VeitToolbarTexts> = {
  de: { more: 'Mehr', moreTitle: 'Weitere Werkzeuge', close: 'Schließen' },
  en: { more: 'More', moreTitle: 'More tools', close: 'Close' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch, ohne Angabe Deutsch. */
export function veitToolbarTextsFor(locale: string | undefined): VeitToolbarTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitToolbarTexts.de : veitToolbarTexts.en;
}
