import { nominatimProvider } from './nominatim.js';
import { photonProvider } from './photon.js';
import { isAbortError, type VeitPlaceResult, type VeitPlaceSearchContext, type VeitPlaceSearchProvider } from './types.js';

export type VeitPlaceSearchOptions = {
  /**
   * `fallback` (Standard): Anbieter der Reihe nach, der erste mit Treffern gewinnt; ein Fehler (HTTP, Netz) geht zum
   * nächsten. `merge`: alle parallel, Treffer in Anbieter-Reihenfolge hintereinander.
   */
  mode?: 'fallback' | 'merge';
  /** Kürzere Suchbegriffe liefern sofort nichts (Standard 2). */
  minQueryLength?: number;
};

export type VeitPlaceSearch<T = unknown> = (query: string, ctx?: VeitPlaceSearchContext) => Promise<VeitPlaceResult<T>[]>;

/**
 * Suchfunktion über mehrere Anbieter. Abbruch über `ctx.signal` wird weitergereicht (AbortError), sonst wirft sie nur,
 * wenn alle Anbieter fehlschlagen (letzter Fehler).
 */
export function createPlaceSearch<T = unknown>(
  providers: readonly VeitPlaceSearchProvider<T>[],
  options: VeitPlaceSearchOptions = {},
): VeitPlaceSearch<T> {
  const minLen = options.minQueryLength ?? 2;
  return async (query, ctx = {}) => {
    const q = query.trim();
    if (q.length < minLen || providers.length === 0) return [];
    if (options.mode === 'merge') {
      const settled = await Promise.allSettled(providers.map((p) => p.search(q, ctx)));
      const ok = settled.filter((s): s is PromiseFulfilledResult<VeitPlaceResult<T>[]> => s.status === 'fulfilled');
      const failed = settled.filter((s): s is PromiseRejectedResult => s.status === 'rejected');
      if (ctx.signal?.aborted || failed.some((f) => isAbortError(f.reason))) throw failed[0]?.reason ?? ctx.signal?.reason;
      if (ok.length === 0) throw failed[failed.length - 1]!.reason;
      return ok.flatMap((s) => s.value);
    }
    let lastError: unknown = null;
    let anyOk = false;
    for (const p of providers) {
      try {
        const results = await p.search(q, ctx);
        anyOk = true;
        if (results.length > 0) return results;
      } catch (e) {
        if (isAbortError(e) || ctx.signal?.aborted) throw e;
        lastError = e;
      }
    }
    if (!anyOk && lastError) throw lastError;
    return [];
  };
}

/** Standard wie in Plenivo: Photon, ohne Treffer Nominatim. */
export function createOsmPlaceSearch(opts: { lang?: string; email?: string } = {}): VeitPlaceSearch {
  return createPlaceSearch([photonProvider({ lang: opts.lang }), nominatimProvider({ lang: opts.lang, email: opts.email })]);
}

/**
 * Bewertung eines Textes für lokale Suche (eigene Kartenobjekte): Anfang des Namens > im Namen > in der Beschreibung;
 * 0 = kein Treffer. Quelle: Plenivo `scoreMapElementMatch`.
 */
export function scoreTextMatch(name: string | null | undefined, description: string | null | undefined, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const n = (name ?? '').trim().toLowerCase();
  const d = (description ?? '').trim().toLowerCase();
  let score = 0;
  if (n.startsWith(q)) score += 100 - Math.min(n.length, 50);
  else if (n.includes(q)) score += 50 - Math.min(n.length, 50);
  if (d.includes(q)) score += 20;
  return score;
}
