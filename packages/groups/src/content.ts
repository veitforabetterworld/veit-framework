import { createHash, timingSafeEqual } from 'node:crypto';

import type { VeitGroupContentItem } from './types.js';

/**
 * Inhalte je Gruppe: Das Konto fragt jeden angebundenen Dienst, welche seiner Inhalte für eine Gruppe freigegeben sind
 * und von einer bestimmten Person gesehen werden dürfen.
 *
 *   GET <dienst><groupsContentPath>?sub=<viewer-sub>      (Standard: /api/v1/veit/groups/:groupId/content)
 *   Authorization: Bearer <groups-api-key>                 (gleicher Schlüssel wie beim Webhook)
 *   Accept-Language: de
 *   → { items: VeitGroupContentItem[] }
 */

/** Standardpfad beim Dienst (`groupsContentPath` in `services.json`); `:groupId` wird ersetzt. */
export const VEIT_GROUPS_CONTENT_PATH = '/api/v1/veit/groups/:groupId/content';
/** Zeitlimit des Kontos je Dienst (ms). */
export const VEIT_GROUPS_CONTENT_TIMEOUT_MS = 5_000;
/** Höchstens so viele Einträge je Dienst übernimmt das Konto (der Rest fällt weg). */
export const VEIT_GROUPS_CONTENT_MAX_ITEMS = 200;

export type VeitGroupContentResult = {
  items: VeitGroupContentItem[];
  /** Dienst nicht erreichbar, Zeitlimit, Fehlerstatus oder unpassende Antwort; `items` ist dann leer. */
  error: boolean;
};

export type VeitGroupContentFetchOptions = {
  /** Eigenes `fetch` (Tests); Standard: globales `fetch`. */
  fetch?: typeof fetch;
  /** Standard `VEIT_GROUPS_CONTENT_TIMEOUT_MS`. */
  timeoutMs?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Nur absolute http(s)-URLs (kein `javascript:` o. Ä., die Oberfläche setzt sie als Link). */
function httpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Ein Eintrag aus der Antwort eines Dienstes; `null`, wenn er nicht zur Schnittstelle passt. */
export function parseVeitGroupContentItem(value: unknown): VeitGroupContentItem | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'number' ? String(value.id) : text(value.id, 200);
  const title = text(value.title, 300);
  const kind = text(value.kind, 80);
  const url = httpUrl(value.url);
  if (!id || !title || !kind || !url) return null;
  const relation = value.relation === 'home' ? 'home' : 'shared';
  const updatedAt = typeof value.updatedAt === 'string' && !Number.isNaN(Date.parse(value.updatedAt)) ? value.updatedAt : undefined;
  return { id, title, kind, url, relation, ...(updatedAt ? { updatedAt } : {}) };
}

/** Liest `{ items }`; ungültige Einträge fallen weg, höchstens `VEIT_GROUPS_CONTENT_MAX_ITEMS`. `null` = Form falsch. */
export function parseVeitGroupContent(body: unknown): VeitGroupContentItem[] | null {
  if (!isRecord(body) || !Array.isArray(body.items)) return null;
  const out: VeitGroupContentItem[] = [];
  for (const raw of body.items) {
    const item = parseVeitGroupContentItem(raw);
    if (item) out.push(item);
    if (out.length >= VEIT_GROUPS_CONTENT_MAX_ITEMS) break;
  }
  return out;
}

/** URL des Endpunkts beim Dienst: Ursprung + Pfad (`:groupId` ersetzt) + `?sub=`. */
export function veitGroupContentUrl(serviceBaseUrl: string, path: string, groupId: string, sub: string): string {
  const base = serviceBaseUrl.trim().replace(/\/+$/, '');
  const p = (path || VEIT_GROUPS_CONTENT_PATH).replace(':groupId', encodeURIComponent(groupId));
  return `${base}${p.startsWith('/') ? p : `/${p}`}?sub=${encodeURIComponent(sub)}`;
}

/**
 * Für das Konto: fragt einen Dienst nach den Inhalten einer Gruppe, die `sub` sehen darf. Wirft nie: Fehler, Zeitlimit
 * (5 s) oder unpassende Antwort ergeben `{ items: [], error: true }`. 404 heißt „Dienst kennt den Endpunkt oder die
 * Gruppe nicht“ und ergibt `{ items: [], error: false }`.
 *
 *   const { items, error } = await fetchVeitGroupContent(service.url, service.groupsContentPath, key, groupId, sub, 'de');
 */
export async function fetchVeitGroupContent(
  serviceBaseUrl: string,
  path: string | undefined,
  apiKey: string,
  groupId: string,
  sub: string,
  locale: string,
  options: VeitGroupContentFetchOptions = {},
): Promise<VeitGroupContentResult> {
  const failed: VeitGroupContentResult = { items: [], error: true };
  if (!/^https?:\/\//.test(serviceBaseUrl.trim()) || !apiKey || !groupId || !sub) return failed;
  const doFetch = options.fetch ?? globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? VEIT_GROUPS_CONTENT_TIMEOUT_MS);
  try {
    const response = await doFetch(veitGroupContentUrl(serviceBaseUrl, path ?? VEIT_GROUPS_CONTENT_PATH, groupId, sub), {
      method: 'GET',
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json', 'accept-language': locale || 'de' },
      signal: controller.signal,
      redirect: 'error',
    });
    if (response.status === 404) {
      await response.body?.cancel().catch(() => undefined);
      return { items: [], error: false };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return failed;
    }
    const items = parseVeitGroupContent(JSON.parse(await response.text()));
    return items ? { items, error: false } : failed;
  } catch {
    return failed;
  } finally {
    clearTimeout(timer);
  }
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Für Dienste: passt `Authorization: Bearer …` zum Schlüssel? Vergleich in konstanter Zeit. */
export function veitGroupsBearerMatches(header: string | string[] | undefined, apiKey: string): boolean {
  if (!apiKey || typeof header !== 'string') return false;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return m != null && timingSafeEqual(digest(m[1]!), digest(apiKey));
}

/** Für Dienste: erste Sprache aus `Accept-Language` (nur der Hauptteil, klein, z. B. `de`); Standard `de`. */
export function veitGroupsContentLocale(header: string | string[] | undefined): string {
  const raw = Array.isArray(header) ? header[0] : header;
  const first = raw?.split(',')[0]?.split(';')[0]?.trim().toLowerCase() ?? '';
  const primary = first.split('-')[0] ?? '';
  return /^[a-z]{2,3}$/.test(primary) ? primary : 'de';
}
