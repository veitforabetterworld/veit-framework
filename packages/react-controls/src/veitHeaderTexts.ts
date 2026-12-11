/** Texte von `VeitHeaderBar` und `VeitMenuBar` (Screenreader und Tooltips). */
export type VeitHeaderTexts = {
  menuOpen: string;
  menuClose: string;
  /** aria-label der Navigation. */
  navigation: string;
};

export type VeitHeaderLocale = 'de' | 'en';

export const veitHeaderTexts: Record<VeitHeaderLocale, VeitHeaderTexts> = {
  de: { menuOpen: 'Menü öffnen', menuClose: 'Menü schließen', navigation: 'Hauptnavigation' },
  en: { menuOpen: 'Open menu', menuClose: 'Close menu', navigation: 'Main navigation' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitHeaderTextsFor(locale: string | undefined): VeitHeaderTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitHeaderTexts.de : veitHeaderTexts.en;
}
