import { VeitCodeBlock, VeitSpinner, VeitStatusBadge, type VeitStatusBadgeVariant } from '@veit/react-controls';
import { AlertTriangle, ChevronDown, Wrench } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { useVeitChatTexts } from './VeitChat.js';
import {
  veitChatFormatData,
  veitChatRunMetaParts,
  veitChatToolSummary,
  type VeitChatRunMeta,
  type VeitChatToolStatus,
} from './veitChatLogic.js';
import type { VeitChatTexts } from './veitChatTexts.js';

export type VeitChatToolCall = {
  id: string;
  /** Lesbarer Name („Einschalten“, „Termine“), wie in der Werkzeugliste der App. */
  name: string;
  /** Standard `ok`. */
  status?: VeitChatToolStatus;
  /** Kurze Angabe rechts im Kopf, z. B. „Kalender · 240 ms“. */
  detail?: ReactNode;
  /** Eingabe und Ergebnis; Zeichenketten unverändert, sonst als JSON. Erst nach „Daten zeigen“ sichtbar. */
  input?: unknown;
  output?: unknown;
};

export type VeitChatToolCallsProps = {
  calls: readonly VeitChatToolCall[];
  /** Lauf-Daten (Schritte, Tokens, Dauer); stehen aufgeklappt über den Aufrufen. */
  run?: VeitChatRunMeta | null;
  /** Anfangs aufgeklappt (z. B. bei einem Fehler); danach bestimmt der Nutzer. */
  defaultOpen?: boolean;
  locale?: string;
  texts?: Partial<VeitChatTexts>;
  className?: string;
};

const STATUS_VARIANT: Record<VeitChatToolStatus, VeitStatusBadgeVariant> = {
  ok: 'success',
  error: 'destructive',
  running: 'neutral',
};

/**
 * Werkzeugaufrufe eines Assistenten zwischen Frage und Antwort: eingeklappt eine Zeile „2 Aktionen · Einschalten,
 * Termine“, aufgeklappt Lauf-Daten und je Aufruf eine Karte mit Name, Status und (eingeklappt) Eingabe/Ergebnis.
 */
export function VeitChatToolCalls({ calls, run, defaultOpen = false, locale, texts, className = '' }: VeitChatToolCallsProps) {
  const { locale: resolvedLocale, texts: t } = useVeitChatTexts(locale, texts);
  const [open, setOpen] = useState(defaultOpen);
  const regionId = useId();
  if (calls.length === 0) return null;
  const summary = veitChatToolSummary(calls, t);
  const runParts = veitChatRunMetaParts(run, t, resolvedLocale);

  return (
    <div className={`mt-4 flex min-w-0 flex-col items-start gap-2 first:mt-0 ${className}`.trim()}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-xs text-muted-foreground outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11 motion-reduce:transition-none"
      >
        {summary.status === 'running' ? (
          <VeitSpinner size="sm" />
        ) : summary.status === 'error' ? (
          <AlertTriangle className="size-3.5 shrink-0 text-destructive" aria-hidden />
        ) : (
          <Wrench className="size-3.5 shrink-0" aria-hidden />
        )}
        <span className="shrink-0 font-medium">{summary.label}</span>
        {summary.names ? (
          <span className="min-w-0 truncate text-foreground/80">
            <span aria-hidden className="pr-1.5 opacity-60">
              ·
            </span>
            {summary.names}
          </span>
        ) : null}
        <ChevronDown
          className={`size-3.5 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div id={regionId} className="flex w-full max-w-chat-bubble flex-col gap-2">
          {runParts.length > 0 ? (
            <p className="m-0 px-1 text-xs tabular-nums text-muted-foreground">{runParts.join(' · ')}</p>
          ) : null}
          {calls.map((call) => (
            <VeitChatToolCallCard key={call.id} call={call} texts={t} locale={resolvedLocale} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function VeitChatToolCallCard({
  call,
  texts: t,
  locale,
}: {
  call: VeitChatToolCall;
  texts: VeitChatTexts;
  locale: string | undefined;
}) {
  const [showData, setShowData] = useState(false);
  const dataId = useId();
  const status = call.status ?? 'ok';
  const input = veitChatFormatData(call.input);
  const output = veitChatFormatData(call.output);
  const hasData = input.length > 0 || output.length > 0;
  const statusLabel = status === 'ok' ? t.toolOk : status === 'error' ? t.toolError : t.toolRunning;

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 text-sm">
        <span className="min-w-0 truncate font-medium text-foreground">{call.name}</span>
        <VeitStatusBadge variant={STATUS_VARIANT[status]} size="md">
          {statusLabel}
        </VeitStatusBadge>
        {call.detail ? <span className="ml-auto text-xs text-muted-foreground">{call.detail}</span> : null}
      </div>
      {hasData ? (
        <>
          <button
            type="button"
            aria-expanded={showData}
            aria-controls={dataId}
            onClick={() => setShowData((value) => !value)}
            className="flex min-h-8 w-full items-center gap-1 border-t border-border px-3 text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <ChevronDown
              className={`size-3.5 shrink-0 transition-transform motion-reduce:transition-none ${showData ? 'rotate-180' : ''}`}
              aria-hidden
            />
            {showData ? t.toolHideData : t.toolShowData}
          </button>
          {showData ? (
            <div id={dataId} className="flex flex-col gap-2 px-2 pb-2">
              {input ? <VeitCodeBlock label={t.toolInput} code={input} locale={locale} /> : null}
              {output ? <VeitCodeBlock label={t.toolOutput} code={output} locale={locale} /> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
