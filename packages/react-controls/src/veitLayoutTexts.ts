/** Texte von `VeitSplitView` und `VeitSectionLayout` (Zurück-Knopf, Screenreader). */
export type VeitLayoutTexts = {
  /** Zurück zur Liste (`VeitSplitView` kompakt). */
  back: string;
  /** Zurück zur Übersicht (`VeitSectionLayout` kompakt, Modus `hub`). */
  backToOverview: string;
  /** aria-label der Liste in `VeitSplitView`, wenn kein eigener Name gesetzt ist. */
  list: string;
  /** aria-label des Details in `VeitSplitView`. */
  detail: string;
  /** aria-label der Abschnittsnavigation, wenn kein eigener Name gesetzt ist. */
  sections: string;
  /** Beschriftung der Abschnittsauswahl (`VeitSectionLayout` kompakt, Modus `select`). */
  sectionSelect: string;
};

export type VeitLayoutLocale = 'de' | 'en';

export const veitLayoutTexts: Record<VeitLayoutLocale, VeitLayoutTexts> = {
  de: {
    back: 'Zurück',
    backToOverview: 'Zurück zur Übersicht',
    list: 'Liste',
    detail: 'Details',
    sections: 'Abschnitte',
    sectionSelect: 'Abschnitt',
  },
  en: {
    back: 'Back',
    backToOverview: 'Back to overview',
    list: 'List',
    detail: 'Details',
    sections: 'Sections',
    sectionSelect: 'Section',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitLayoutTextsFor(locale: string | undefined, overrides?: Partial<VeitLayoutTexts>): VeitLayoutTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  const base = short === 'de' ? veitLayoutTexts.de : veitLayoutTexts.en;
  return overrides ? { ...base, ...overrides } : base;
}
