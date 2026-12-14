/** Texte von `VeitPageHeader` und `VeitPage` (Screenreader). */
export type VeitPageTexts = {
  /** aria-label der Brotkrumen-Navigation. */
  breadcrumbs: string;
  /** Zurück-Knopf zur Elternseite (kompakt), `{label}` wird ersetzt. */
  backTo: string;
};

export type VeitPageLocale = 'de' | 'en';

export const veitPageTexts: Record<VeitPageLocale, VeitPageTexts> = {
  de: { breadcrumbs: 'Navigationspfad', backTo: 'Zurück zu {label}' },
  en: { breadcrumbs: 'Breadcrumb', backTo: 'Back to {label}' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitPageTextsFor(locale: string | undefined): VeitPageTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitPageTexts.de : veitPageTexts.en;
}
