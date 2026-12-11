/** Texte aller `VeitChat*`-Teile (de/en). `{count}`, `{names}` usw. werden ersetzt. */
export type VeitChatTexts = {
  /** Name des Verlaufs für Screenreader (`role="log"`). */
  transcript: string;
  /** Knopf unten im Verlauf, wenn unterhalb Neues steht und man hochgescrollt hat. */
  newMessages: string;
  /** Name und Platzhalter des Eingabefelds. */
  composerLabel: string;
  composerPlaceholder: string;
  send: string;
  /** Tipp-Indikator ohne eigene Warteansage. */
  typing: string;
  /** Zeile „n Aktionen“ über den Werkzeugaufrufen. */
  toolCallsOne: string;
  toolCallsMany: string;
  toolOk: string;
  toolError: string;
  toolRunning: string;
  toolShowData: string;
  toolHideData: string;
  toolInput: string;
  toolOutput: string;
  /** Lauf-Daten in der aufgeklappten Zeile „n Aktionen“. */
  runStepsOne: string;
  runStepsMany: string;
  runTokens: string;
  runSeconds: string;
  runMilliseconds: string;
  /** Vor dem Namen einer fremden Nachricht für Screenreader, wenn kein `author` sichtbar ist. */
  you: string;
  assistant: string;
};

export type VeitChatLocale = 'de' | 'en';

export const veitChatTexts: Record<VeitChatLocale, VeitChatTexts> = {
  de: {
    transcript: 'Verlauf',
    newMessages: 'Neue Nachrichten',
    composerLabel: 'Nachricht',
    composerPlaceholder: 'Nachricht schreiben …',
    send: 'Senden',
    typing: 'Schreibt …',
    toolCallsOne: '1 Aktion',
    toolCallsMany: '{count} Aktionen',
    toolOk: 'ok',
    toolError: 'Fehler',
    toolRunning: 'läuft',
    toolShowData: 'Daten zeigen',
    toolHideData: 'Daten ausblenden',
    toolInput: 'Eingabe',
    toolOutput: 'Ergebnis',
    runStepsOne: '1 Schritt',
    runStepsMany: '{count} Schritte',
    runTokens: '{count} Tokens',
    runSeconds: '{seconds} s',
    runMilliseconds: '{ms} ms',
    you: 'Du',
    assistant: 'Assistent',
  },
  en: {
    transcript: 'Conversation',
    newMessages: 'New messages',
    composerLabel: 'Message',
    composerPlaceholder: 'Write a message …',
    send: 'Send',
    typing: 'Typing …',
    toolCallsOne: '1 action',
    toolCallsMany: '{count} actions',
    toolOk: 'ok',
    toolError: 'Error',
    toolRunning: 'running',
    toolShowData: 'Show data',
    toolHideData: 'Hide data',
    toolInput: 'Input',
    toolOutput: 'Result',
    runStepsOne: '1 step',
    runStepsMany: '{count} steps',
    runTokens: '{count} tokens',
    runSeconds: '{seconds} s',
    runMilliseconds: '{ms} ms',
    you: 'You',
    assistant: 'Assistant',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; ohne Angabe Deutsch, unbekannt → Englisch. */
export function veitChatTextsFor(locale: string | undefined): VeitChatTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitChatTexts.de : veitChatTexts.en;
}

/** Sprach-Tag für `Intl` aus `locale` (ohne Angabe Deutsch). */
export function veitChatIntlLocale(locale: string | undefined): string {
  return locale && locale.length > 0 ? locale : 'de';
}

/** `{name}`-Platzhalter ersetzen. */
export function veitChatFormat(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
