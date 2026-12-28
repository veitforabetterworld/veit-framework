const veitChatTexts = {
  de: {
    transcript: 'Verlauf',
    newMessages: 'Neue Nachrichten',
    composerPlaceholder: 'Nachricht schreiben …',
    send: 'Senden',
    typing: 'Schreibt …',
    toolCallsOne: '1 Aktion',
    toolCallsMany: '{count} Aktionen',
    toolOk: 'ok',
    toolError: 'Fehler',
    toolRunning: 'läuft',
    toolShowData: 'Daten zeigen',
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
    composerPlaceholder: 'Write a message …',
    send: 'Send',
    typing: 'Typing …',
    toolCallsOne: '1 action',
    toolCallsMany: '{count} actions',
    toolOk: 'ok',
    toolError: 'Error',
    toolRunning: 'running',
    toolShowData: 'Show data',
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

export type VeitChatTexts = (typeof veitChatTexts)['de'];

export const chatTexts = (locale: string): VeitChatTexts => veitChatTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];

/** `{name}`-Platzhalter ersetzen. */
export function veitChatFormat(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
