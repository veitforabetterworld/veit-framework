/**
 * Texte und feste Werte von `VeitAuthLayout` (ohne React, getestet in `veitAuthLayoutTexts.test.ts`). Wie
 * `veitHeaderTexts`: de/en im Paket, Hosts überschreiben einzelne Einträge über `texts`.
 */

/** Ab dieser Breite (px) der Seite steht die Anmeldung als Karte mittig, darunter randlos in voller Breite. */
export const VEIT_AUTH_CARD_FRAMED_FROM_PX = 480;

/** Wartezeit (s) für „Code erneut senden“, „Link erneut senden“ (`VeitButton cooldownSeconds`). Fest (Grundregel 6). */
export const VEIT_AUTH_RESEND_COOLDOWN_SECONDS = 60;

/** Stellen eines Einmal-Codes (Zwei-Faktor, E-Mail-Code). */
export const VEIT_AUTH_CODE_LENGTH = 6;

export type VeitAuthLayoutTexts = {
  /** Ziel-Zeile in der Karte: „Weiter zu“ + Name des Dienstes (fett). */
  continueTo: string;
  /** Knopf im Identitäts-Chip. */
  identityChange: string;
  /** Zugänglicher Name des Knopfs, z. B. „Andere Adresse statt anna@example.de“. */
  identityChangeLabel: (identity: string) => string;
  /** aria-label der Rechtstext-Links. */
  legal: string;
  imprint: string;
  privacy: string;
  /** Sprunglink für Tastaturnutzer. */
  skipToMain: string;
};

export type VeitAuthLayoutLocale = 'de' | 'en';

export const veitAuthLayoutTexts: Record<VeitAuthLayoutLocale, VeitAuthLayoutTexts> = {
  de: {
    continueTo: 'Weiter zu',
    identityChange: 'Ändern',
    identityChangeLabel: (identity) => `Andere Adresse statt ${identity}`,
    legal: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    skipToMain: 'Zum Inhalt springen',
  },
  en: {
    continueTo: 'Continue to',
    identityChange: 'Change',
    identityChangeLabel: (identity) => `Use another address instead of ${identity}`,
    legal: 'Legal',
    imprint: 'Legal notice',
    privacy: 'Privacy',
    skipToMain: 'Skip to content',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; ohne Angabe die Sprache des Dokuments, unbekannt → Englisch. */
export function veitAuthLayoutTextsFor(locale: string | undefined): VeitAuthLayoutTexts {
  const resolved = locale || (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  return resolved.split('-')[0]?.toLowerCase() === 'de' ? veitAuthLayoutTexts.de : veitAuthLayoutTexts.en;
}
