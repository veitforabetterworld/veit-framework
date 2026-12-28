import { veitAuthMessages } from '@veit/react-auth/core';

import { fillPlaceholders, getActiveLocale } from './core.js';
import { veitI18nTextsFor, type VeitI18nTexts } from './texts.js';

/** Was die App zu Fehlern beiträgt: Texte für ihre eigenen Codes und Feldnamen, bereits in der aktiven Sprache. */
export type VeitErrorCatalog = {
  /** Text zu einem Server-Code (`lamp.not_found` → „Die Lampe gibt es nicht.“); `undefined` für fremde Codes. */
  code?: (code: string) => string | undefined;
  /** Name eines Formularfelds, wie der Server es meldet (`interval_s` → „Intervall“). */
  field?: (name: string) => string | undefined;
  /** Sprache der Texte des Pakets und des Auth-Servers; Standard: die aktive Sprache. */
  locale?: string;
};

type CodedError = { code: string; status?: unknown; fields?: unknown };

/** Unser Code steht bei REST am Fehler selbst, bei oRPC in `data`; dort nennt `code` nur die Art (`BAD_REQUEST`). */
function coded(error: unknown): CodedError | null {
  if (typeof error !== 'object' || error === null) return null;
  const { data } = error as { data?: unknown };
  if (typeof (data as { code?: unknown } | null | undefined)?.code === 'string') return { status: (error as { status?: unknown }).status, ...(data as CodedError) };
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? (error as CodedError) : null;
}

function authText(code: string, locale: string): string | undefined {
  const table: Record<string, string> = (veitAuthMessages as Record<string, Record<string, string>>)[locale.split('-')[0] ?? ''] ?? veitAuthMessages.en;
  // Allgemeine Codes haben ihren Text hier im Paket, damit `network` & Co. überall gleich lauten.
  return code in veitI18nTextsFor('en') ? undefined : table[code];
}

/** Text des Pakets, außer die App hat für den Code einen eigenen. */
function generic(key: keyof VeitI18nTexts, catalog: VeitErrorCatalog, texts: VeitI18nTexts): string {
  return catalog.code?.(key) ?? texts[key];
}

/**
 * Ein lesbarer Satz für alles, was eine Anfrage werfen kann; nie der rohe Code. Reihenfolge:
 * 1. `validation` mit Feldern → „Bitte prüfe: Name, Intervall.“ (Feldnamen über `catalog.field`),
 * 2. eigener Text der App (`catalog.code`),
 * 3. Text des Auth-Servers (`auth.*`, `api_keys.*`, … aus `veitAuthMessages`),
 * 4. allgemeine Texte des Pakets: `validation`, `not_found`, `rate_limited`, `network` bzw. Status 0 und `TypeError`
 *    von fetch (offline), `http_5xx` (Server antwortet nicht), sonst `internal`.
 */
export function veitErrorText(error: unknown, catalog: VeitErrorCatalog = {}): string {
  const locale = catalog.locale ?? getActiveLocale();
  const texts = veitI18nTextsFor(locale);
  const err = coded(error);
  if (!err) return error instanceof TypeError ? generic('network', catalog, texts) : generic('internal', catalog, texts);
  const { code } = err;
  if (code === 'validation' && Array.isArray(err.fields) && err.fields.length > 0) {
    const fields = err.fields.map((name) => catalog.field?.(String(name)) ?? String(name));
    return fillPlaceholders(generic('validation_fields', catalog, texts), { fields: fields.join(', ') });
  }
  const own = catalog.code?.(code) ?? authText(code, locale);
  if (own) return own;
  if (code === 'validation' || code === 'not_found' || code === 'rate_limited') return texts[code];
  if (code === 'network' || err.status === 0) return generic('network', catalog, texts);
  if (/^http_5\d\d$/.test(code)) return generic('server_unavailable', catalog, texts);
  return generic('internal', catalog, texts);
}

/** Das technische Detail hinter einem Fehler (z. B. die Antwort des Mailservers); leer, wenn es keins gibt. */
export function veitErrorDetail(error: unknown): string {
  const detail = typeof error === 'object' && error !== null ? (error as { detail?: unknown }).detail : undefined;
  return typeof detail === 'string' ? detail : '';
}
