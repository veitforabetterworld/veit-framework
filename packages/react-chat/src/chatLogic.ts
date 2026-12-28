/** Reine Logik des Chats, ohne Oberfläche getestet. */
import { veitChatFormat, type VeitChatTexts } from './texts.js';

/** Nachrichten desselben Absenders mit höchstens diesem Abstand (ms) bilden eine Gruppe. */
const GROUP_GAP_MS = 5 * 60 * 1000;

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
 * wenn kein `author` da ist) mit höchstens `GROUP_GAP_MS` Abstand gehören zusammen. Fehlt eine Zeit,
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
    return Math.abs(t - p) <= GROUP_GAP_MS;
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
  locale: string,
): string[] {
  if (!meta) return [];
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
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
  locale: string,
): string {
  if (ms < 1000) {
    return veitChatFormat(texts.runMilliseconds, { ms: new Intl.NumberFormat(locale).format(Math.round(ms)) });
  }
  const seconds = ms / 1000;
  const digits = seconds < 10 ? 1 : 0;
  const formatted = new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(seconds);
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

/**
 * Zeit an der Nachricht: heute nur Uhrzeit („14:05“), sonst Datum und Uhrzeit, in einem anderen Jahr mit Jahr. Ungültig → `null`.
 */
export function veitChatTimeLabel(
  time: VeitChatTime | null | undefined,
  locale: string,
  now: Date = new Date(),
): string | null {
  const ms = toMs(time);
  if (ms == null) return null;
  const date = new Date(ms);
  const sameDay =
    date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  const sameYear = date.getFullYear() === now.getFullYear();
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: '2-digit', minute: '2-digit' }
    : sameYear
      ? { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  return new Intl.DateTimeFormat(locale, options).format(date);
}
