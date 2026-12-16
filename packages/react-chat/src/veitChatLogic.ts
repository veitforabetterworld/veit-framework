/**
 * Chat ohne React: Kleben am Ende des Verlaufs, Gruppierung, Eingabefeld-Höhe und -Tasten, Tipp-Ansage, Zeilen der
 * Werkzeugaufrufe und Zeitangaben. Feste Werte (Grundregel 6) stehen hier. Tests in `veitChatLogic.test.ts`.
 */
import { veitChatFormat, veitChatIntlLocale, type VeitChatTexts } from './veitChatTexts.js';

/** So nah am Ende (px) gilt der Verlauf noch als „unten“ und folgt neuem Inhalt. */
export const VEIT_CHAT_STICK_TOLERANCE_PX = 48;
/** Nachrichten desselben Absenders mit höchstens diesem Abstand (ms) bilden eine Gruppe. */
export const VEIT_CHAT_GROUP_GAP_MS = 5 * 60 * 1000;
/** Das Eingabefeld wächst bis zu so vielen Zeilen, danach scrollt es. */
export const VEIT_CHAT_COMPOSER_MAX_LINES = 5;
/** Nach so vielen ms wechselt der Tipp-Indikator auf die zweite Warteansage. */
export const VEIT_CHAT_TYPING_STILL_MS = 8000;

// ---------------------------------------------------------------------------------------------------------------
// Kleben am Ende

export type VeitChatScrollMetrics = { scrollTop: number; scrollHeight: number; clientHeight: number };

/** Abstand (px) vom sichtbaren Ende bis zum Ende des Inhalts; nie negativ. */
export function veitChatDistanceToEnd(m: VeitChatScrollMetrics): number {
  return Math.max(0, m.scrollHeight - m.clientHeight - m.scrollTop);
}

export function veitChatIsAtEnd(m: VeitChatScrollMetrics): boolean {
  return veitChatDistanceToEnd(m) <= VEIT_CHAT_STICK_TOLERANCE_PX;
}

/**
 * Zustand des Verlaufs:
 * - `stuck`: folgt neuem Inhalt (war zuletzt unten),
 * - `unseen`: unterhalb liegt Neues, das man nicht gesehen hat („Neue Nachrichten ↓“),
 * - `following`: ein vom Baustein ausgelöstes Scrollen ans Ende läuft (weich); Zwischenstände lösen nicht.
 */
export type VeitChatStickState = { stuck: boolean; unseen: boolean; following: boolean };

export const VEIT_CHAT_STICK_INITIAL: VeitChatStickState = { stuck: true, unseen: false, following: false };

export type VeitChatStickEvent =
  /** Scroll-Ereignis mit den aktuellen Maßen. */
  | { type: 'scroll'; metrics: VeitChatScrollMetrics }
  /**
   * Der Inhalt ist gewachsen oder die Fläche kleiner geworden. `atEnd: false`, wenn das Neue nicht am Ende liegt
   * (z. B. eine Werkzeugkarte weiter oben aufgeklappt): dann kein „Neue Nachrichten“.
   */
  | { type: 'grow'; atEnd?: boolean }
  /** Ans Ende springen: eigene Nachricht gesendet, Knopf „Neue Nachrichten“ gedrückt. */
  | { type: 'follow' }
  /** Nutzer greift selbst ein (Rad, Touch, Taste): ein laufendes Folgen endet. */
  | { type: 'intent' };

export type VeitChatStickResult = { state: VeitChatStickState; scrollToEnd: boolean };

/** Ein Schritt des Klebe-Automaten. `scrollToEnd` heißt: jetzt ans Ende scrollen. */
export function veitChatStick(state: VeitChatStickState, event: VeitChatStickEvent): VeitChatStickResult {
  switch (event.type) {
    case 'scroll': {
      if (veitChatIsAtEnd(event.metrics)) {
        return { state: { stuck: true, unseen: false, following: false }, scrollToEnd: false };
      }
      if (state.following) return { state, scrollToEnd: false };
      return { state: { ...state, stuck: false }, scrollToEnd: false };
    }
    case 'grow':
      if (state.stuck || state.following) return { state, scrollToEnd: true };
      if (event.atEnd === false) return { state, scrollToEnd: false };
      return { state: state.unseen ? state : { ...state, unseen: true }, scrollToEnd: false };
    case 'follow':
      return { state: { stuck: true, unseen: false, following: true }, scrollToEnd: true };
    case 'intent':
      return { state: state.following ? { ...state, following: false } : state, scrollToEnd: false };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Gruppierung

export type VeitChatTime = Date | number | string;

/** Stelle einer Nachricht in ihrer Gruppe: Avatar und Zeit stehen an der letzten, der Name an der ersten. */
export type VeitChatPosition = 'single' | 'first' | 'middle' | 'last';

function toMs(time: VeitChatTime | undefined | null): number | null {
  if (time == null) return null;
  const ms = time instanceof Date ? time.getTime() : typeof time === 'number' ? time : Date.parse(time);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Stellen für eine Folge von Nachrichten: aufeinanderfolgende Nachrichten desselben `author` (bzw. derselben `role`,
 * wenn kein `author` da ist) mit höchstens `VEIT_CHAT_GROUP_GAP_MS` Abstand gehören zusammen. Fehlt eine Zeit,
 * entscheidet nur der Absender. `break: true` beginnt immer eine neue Gruppe (z. B. nach Werkzeugaufrufen).
 */
export function veitChatGroupPositions(
  items: readonly { author?: string | null; role?: string; time?: VeitChatTime | null; break?: boolean }[],
): VeitChatPosition[] {
  const joins = items.map((item, index) => {
    if (index === 0 || item.break) return false;
    const prev = items[index - 1]!;
    const a = item.author ?? `role:${item.role ?? ''}`;
    const b = prev.author ?? `role:${prev.role ?? ''}`;
    if (a !== b) return false;
    const t = toMs(item.time);
    const p = toMs(prev.time);
    if (t == null || p == null) return true;
    return Math.abs(t - p) <= VEIT_CHAT_GROUP_GAP_MS;
  });
  return items.map((_, index) => {
    const withPrev = joins[index] ?? false;
    const withNext = joins[index + 1] ?? false;
    if (withPrev && withNext) return 'middle';
    if (withPrev) return 'last';
    if (withNext) return 'first';
    return 'single';
  });
}

/** Name über der Nachricht nur am Anfang einer Gruppe, Avatar und Zeit nur am Ende. */
export function veitChatPositionShows(position: VeitChatPosition): { author: boolean; avatar: boolean; time: boolean } {
  return {
    author: position === 'single' || position === 'first',
    avatar: position === 'single' || position === 'last',
    time: position === 'single' || position === 'last',
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Eingabefeld

export type VeitChatComposerKey = {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** IME-Eingabe läuft (z. B. Japanisch): Enter bestätigt die Umwandlung, sendet nicht. */
  isComposing: boolean;
};

/** Enter sendet, Umschalt/Alt+Enter bricht um, Strg/Cmd+Enter sendet ebenfalls; während IME-Eingabe nichts. */
export function veitChatComposerKeyAction(event: VeitChatComposerKey): 'send' | 'newline' | null {
  if (event.key !== 'Enter' || event.isComposing) return null;
  if (event.shiftKey || event.altKey) return 'newline';
  return 'send';
}

/** Senden nur mit Text, der nicht nur aus Leerraum besteht, oder mit Anhang (`hasAttachment`) auch ohne Text. */
export function veitChatCanSend(text: string, disabled = false, hasAttachment = false): boolean {
  return !disabled && (hasAttachment || text.trim().length > 0);
}

/**
 * Höhe des Eingabefelds: so hoch wie der Inhalt, höchstens `VEIT_CHAT_COMPOSER_MAX_LINES` Zeilen. `scrollHeight` ist
 * die Höhe des Inhalts samt Innenabstand (bei `height: auto` gemessen), `paddingBlock` die Summe aus oben und unten.
 */
export function veitChatComposerHeight(input: {
  scrollHeight: number;
  lineHeight: number;
  paddingBlock: number;
  borderBlock: number;
}): { height: number; overflow: boolean } {
  const max = input.lineHeight * VEIT_CHAT_COMPOSER_MAX_LINES + input.paddingBlock;
  const min = input.lineHeight + input.paddingBlock;
  const content = Math.max(min, input.scrollHeight);
  const overflow = content > max + 1;
  return { height: Math.min(content, max) + input.borderBlock, overflow };
}

// ---------------------------------------------------------------------------------------------------------------
// Tipp-Indikator

/** Ansage des Tipp-Indikators: erst `phrase`, nach `VEIT_CHAT_TYPING_STILL_MS` `stillPhrase` (falls gesetzt). */
export function veitChatTypingPhrase(
  elapsedMs: number,
  phrase: string | undefined,
  stillPhrase: string | undefined,
  texts: Pick<VeitChatTexts, 'typing'>,
): string {
  const first = phrase?.trim() ? phrase : texts.typing;
  if (elapsedMs >= VEIT_CHAT_TYPING_STILL_MS && stillPhrase?.trim()) return stillPhrase;
  return first;
}

// ---------------------------------------------------------------------------------------------------------------
// Werkzeugaufrufe

export type VeitChatToolStatus = 'ok' | 'error' | 'running';

/** Zusammenfassung der eingeklappten Zeile: „2 Aktionen“ und die Namen; Fehler/Laufend gewinnen vor ok. */
export function veitChatToolSummary(
  calls: readonly { name: string; status?: VeitChatToolStatus }[],
  texts: Pick<VeitChatTexts, 'toolCallsOne' | 'toolCallsMany'>,
): { label: string; names: string; status: VeitChatToolStatus } {
  const label = calls.length === 1 ? texts.toolCallsOne : veitChatFormat(texts.toolCallsMany, { count: calls.length });
  const unique = [...new Set(calls.map((call) => call.name.trim()).filter(Boolean))];
  const status: VeitChatToolStatus = calls.some((call) => call.status === 'error')
    ? 'error'
    : calls.some((call) => call.status === 'running')
      ? 'running'
      : 'ok';
  return { label, names: unique.join(', '), status };
}

export type VeitChatRunMeta = {
  steps?: number | null;
  tokens?: number | null;
  durationMs?: number | null;
};

/** Lauf-Daten als Teile („4 Schritte“, „1 240 Tokens“, „1,8 s“), Zahlen je Sprache; leere Angaben fehlen. */
export function veitChatRunMetaParts(
  meta: VeitChatRunMeta | null | undefined,
  texts: Pick<VeitChatTexts, 'runStepsOne' | 'runStepsMany' | 'runTokens' | 'runSeconds' | 'runMilliseconds'>,
  locale?: string,
): string[] {
  if (!meta) return [];
  const intl = veitChatIntlLocale(locale);
  const integer = new Intl.NumberFormat(intl, { maximumFractionDigits: 0 });
  const parts: string[] = [];
  if (meta.steps != null && Number.isFinite(meta.steps)) {
    parts.push(meta.steps === 1 ? texts.runStepsOne : veitChatFormat(texts.runStepsMany, { count: integer.format(meta.steps) }));
  }
  if (meta.tokens != null && Number.isFinite(meta.tokens)) {
    parts.push(veitChatFormat(texts.runTokens, { count: integer.format(meta.tokens) }));
  }
  if (meta.durationMs != null && Number.isFinite(meta.durationMs)) {
    parts.push(veitChatDuration(meta.durationMs, texts, locale));
  }
  return parts;
}

/** Dauer: unter einer Sekunde in ms, sonst Sekunden mit einer Nachkommastelle (ab 10 s ganze Sekunden). */
export function veitChatDuration(
  ms: number,
  texts: Pick<VeitChatTexts, 'runSeconds' | 'runMilliseconds'>,
  locale?: string,
): string {
  const intl = veitChatIntlLocale(locale);
  if (ms < 1000) {
    return veitChatFormat(texts.runMilliseconds, { ms: new Intl.NumberFormat(intl).format(Math.round(ms)) });
  }
  const seconds = ms / 1000;
  const digits = seconds < 10 ? 1 : 0;
  const formatted = new Intl.NumberFormat(intl, { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(seconds);
  return veitChatFormat(texts.runSeconds, { seconds: formatted });
}

/** Daten eines Aufrufs als Text: Zeichenketten unverändert, sonst eingerücktes JSON (zyklisch → `String`). */
export function veitChatFormatData(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Zeit

/**
 * Zeit an der Nachricht: heute nur Uhrzeit („14:05“), sonst Datum und Uhrzeit, in einem anderen Jahr mit Jahr.
 * Gibt auch den Maschinenwert für `<time dateTime>` zurück. Ungültig → `null`.
 */
export function veitChatTimeLabel(
  time: VeitChatTime | null | undefined,
  locale?: string,
  now: Date = new Date(),
): { label: string; iso: string } | null {
  const ms = toMs(time);
  if (ms == null) return null;
  const date = new Date(ms);
  const intl = veitChatIntlLocale(locale);
  const sameDay =
    date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  const sameYear = date.getFullYear() === now.getFullYear();
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: '2-digit', minute: '2-digit' }
    : sameYear
      ? { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  return { label: new Intl.DateTimeFormat(intl, options).format(date), iso: date.toISOString() };
}
