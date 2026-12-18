/** Texte im Kartendruck. Platzhalter `{n}` (Seite) und `{m}` (Seitenzahl) in `footerPage`. */
export type VeitMapPrintTexts = {
  legendTitle: string;
  footerPage: string;
  /** Zeile über der Quellenangabe, z. B. „Erstellt mit Mapvesa“; leer = keine Zeile. */
  footerGenerated: string;
  /** Buchstabe am Nordpfeil. */
  north: string;
  meters: string;
  kilometers: string;
};

export type VeitMapPrintLocale = 'de' | 'en';

export const veitMapPrintTexts: Record<VeitMapPrintLocale, VeitMapPrintTexts> = {
  de: { legendTitle: 'Legende', footerPage: 'Seite {n} von {m}', footerGenerated: '', north: 'N', meters: 'm', kilometers: 'km' },
  en: { legendTitle: 'Legend', footerPage: 'Page {n} of {m}', footerGenerated: '', north: 'N', meters: 'm', kilometers: 'km' },
};

export function veitMapPrintTextsFor(locale: string | undefined, overrides?: Partial<VeitMapPrintTexts>): VeitMapPrintTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return { ...(short === 'de' ? veitMapPrintTexts.de : veitMapPrintTexts.en), ...overrides };
}
