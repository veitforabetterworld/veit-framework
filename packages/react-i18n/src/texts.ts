/**
 * Texte des Pakets: Sprachschalter und die allgemeinen Fehlertexte, die jede App braucht. Apps nehmen sie nicht in
 * ihren Katalog auf; wer anders formulieren will, ordnet den Code in `codes` von `veitErrorText` einem eigenen Text zu.
 */
export type VeitI18nTexts = {
  /** Beschriftung des Sprachschalters (Screenreader und Tooltip), `{locale}` ist der Name der Zielsprache. */
  switchLocale: string;
  /** Fehler ohne eigenen Text. */
  internal: string;
  /** Keine Antwort vom Server (offline, DNS, CORS). */
  network: string;
  /** Der Server antwortet mit 5xx ohne Code. */
  server_unavailable: string;
  validation: string;
  /** `{fields}`: Namen der Felder, durch Komma getrennt. */
  validation_fields: string;
  not_found: string;
  rate_limited: string;
};

export const veitI18nTexts: Record<string, VeitI18nTexts> = {
  de: {
    switchLocale: 'Sprache wechseln: {locale}',
    internal: 'Etwas ist schiefgegangen. Bitte versuche es noch einmal.',
    network: 'Keine Verbindung zum Server. Bist du online?',
    server_unavailable: 'Der Server antwortet gerade nicht. Bitte versuche es gleich noch einmal.',
    validation: 'Bitte prüfe deine Eingaben.',
    validation_fields: 'Bitte prüfe: {fields}.',
    not_found: 'Nicht gefunden.',
    rate_limited: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
  },
  en: {
    switchLocale: 'Switch language: {locale}',
    internal: 'Something went wrong. Please try again.',
    network: 'No connection to the server. Are you online?',
    server_unavailable: 'The server is not answering right now. Please try again shortly.',
    validation: 'Please check your input.',
    validation_fields: 'Please check: {fields}.',
    not_found: 'Not found.',
    rate_limited: 'Too many attempts. Please wait a few minutes.',
  },
};

/** Texte für eine Sprache; Sprachen ohne eigene Texte bekommen Englisch. */
export function veitI18nTextsFor(locale: string): VeitI18nTexts {
  return veitI18nTexts[locale] ?? veitI18nTexts[locale.split('-')[0] ?? ''] ?? veitI18nTexts.en!;
}
