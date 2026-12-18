/**
 * Öffentliche Einbettungen (nur lesen) per Token: ein Dienst gibt ein Objekt (Karte, Kalender …) oder einen Teil davon
 * über einen zufälligen Token frei; fremde Seiten zeigen es im iframe unter `/embed/<token>`. Das Paket legt fest, wie
 * der Token mitkommt und wer einbetten darf; Tabelle und Rechte gehören dem Dienst.
 *
 * - Der Web-Client schickt den Token bei API-Aufrufen im Header `x-veit-embed-token`; Bilder und WebSockets, die keinen
 *   Header setzen können, als `?embed=<token>`.
 * - Mit Token gilt immer der Einbettungs-Modus (nur lesen, nur der freigegebene Teil), auch wenn im iframe zufällig
 *   eine Sitzung besteht.
 * - `allowed_origins` begrenzt die einbettenden Seiten; leer heißt: jede Seite. Durchgesetzt wird das vom Browser über
 *   `Content-Security-Policy: frame-ancestors` auf der Einbettungsseite, nicht über den Referer.
 */

export const EMBED_TOKEN_HEADER = 'x-veit-embed-token';
export const EMBED_TOKEN_QUERY = 'embed';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isEmbedToken(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** Token aus Header oder Query einer Anfrage; ungültige Formen ergeben null. */
export function embedTokenFromRequest(req: { headers: Record<string, string | string[] | undefined>; query?: unknown }): string | null {
  const raw = req.headers[EMBED_TOKEN_HEADER];
  const header = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (header) return isEmbedToken(header) ? header.toLowerCase() : null;
  const query = (req.query as Record<string, unknown> | undefined)?.[EMBED_TOKEN_QUERY];
  return isEmbedToken(query) ? query.toLowerCase() : null;
}

/** Kanonische Herkunft `https://host[:port]` oder null; ohne Schema wird `https://` angenommen. */
export function normalizeOrigin(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!url.hostname || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Eingaben (eine Herkunft je Zeile) bereinigt, ohne Doppelte, sortiert. */
export function normalizeAllowedOrigins(lines: readonly string[]): string[] {
  const out = new Set<string>();
  for (const line of lines) {
    const origin = normalizeOrigin(line);
    if (origin) out.add(origin);
  }
  return [...out].sort();
}

/** Gespeicherte Liste (jsonb) robust lesen. */
export function parseAllowedOrigins(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return normalizeAllowedOrigins(value.filter((x): x is string => typeof x === 'string'));
}

/**
 * `frame-ancestors` für die Einbettungsseite: die erlaubten Herkünfte, `*` ohne Einschränkung, `'none'` für unbekannte
 * Tokens (dann darf niemand die Seite einbetten).
 */
export function frameAncestors(origins: readonly string[] | null): string {
  if (origins == null) return "frame-ancestors 'none'";
  if (origins.length === 0) return 'frame-ancestors *';
  return `frame-ancestors ${origins.join(' ')}`;
}
