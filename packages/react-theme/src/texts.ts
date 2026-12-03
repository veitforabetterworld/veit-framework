/** Texte des Theme-Schalters. */
export type VeitThemeTexts = {
  /** Vor dem Modus, z. B. „Darstellung: System“. */
  label: string;
  system: string;
  light: string;
  dark: string;
};

export type VeitThemeLocale = 'de' | 'en';

export const veitThemeTexts: Record<VeitThemeLocale, VeitThemeTexts> = {
  de: { label: 'Darstellung', system: 'System', light: 'Hell', dark: 'Dunkel' },
  en: { label: 'Appearance', system: 'System', light: 'Light', dark: 'Dark' },
};
