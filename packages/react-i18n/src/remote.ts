import { VEIT_LOCALES, isVeitBundledLocale, matchVeitLocale, type VeitLocale } from './core.js';

/**
 * Texte vom Textdienst im Konto (`GET <serviceUrl>/<app>/<locale>` → `{ version, messages }`): für `de`/`en` die
 * Überschreibungen aus der Pflege, für die übrigen Sprachen alle Übersetzungen. Ohne React, eine Instanz je App.
 *
 * - Cache im Browser unter `veit-i18n:<app>:<locale>` (`{ version, messages }`), beim Start sofort nutzbar.
 * - Je Seitenaufruf und Sprache genau ein Abruf mit `If-None-Match` (stale-while-revalidate): `304` lässt den Cache
 *   stehen, `200` ersetzt ihn, Fehler ändern nichts.
 * - Ohne Cache und ohne Antwort gilt die Sprache als fehlgeschlagen; die Texte kommen dann über die Rückfallkette.
 */

/** Öffentlicher Textdienst im Konto. */
export const VEIT_I18N_SERVICE_URL = 'https://account.plenivo.de/api/v1/i18n';
/** Längste Wartezeit auf die Texte einer nicht gebündelten Sprache ohne Cache, danach gilt Englisch. */
export const VEIT_I18N_LOAD_TIMEOUT_MS = 4000;

export type VeitI18nMessages = Record<string, string>;
/** `ready`: Texte da (Cache oder Abruf); `loading`: Abruf läuft, kein Cache; `failed`: kein Cache, Abruf gescheitert. */
export type VeitI18nLoadState = 'ready' | 'loading' | 'failed';

type Entry = { version: string; messages: VeitI18nMessages };

export type VeitI18nRemote = {
  /** Geladene Texte einer Sprache (Cache oder Abruf), sonst `undefined`. */
  messages: (locale: string) => VeitI18nMessages | undefined;
  state: (locale: string) => VeitI18nLoadState;
  /** Liest den Cache (synchron, ohne Benachrichtigung). Darf während des Renderns laufen. */
  prime: (locale: string) => void;
  /** Cache lesen und einmal je Seitenaufruf im Hintergrund abrufen. */
  load: (locale: string) => void;
  /**
   * Sprachen, in denen es die App gibt: `de`, `en` und jede, die der Textdienst als übersetzt meldet
   * (`GET <serviceUrl>/<app>`). Bis zur ersten Antwort alle (`known: false`); ohne Antwort und Cache
   * `de`, `en` und Sprachen, deren Texte dieser Browser schon hat.
   */
  locales: () => { list: readonly VeitLocale[]; known: boolean };
  /** Cache lesen und die Sprachen einmal je Seitenaufruf abrufen. */
  loadLocales: () => void;
  subscribe: (listener: () => void) => () => void;
  /** Zähler, der bei jeder Änderung steigt (für `useSyncExternalStore`). */
  revision: () => number;
};

/** localStorage-Key des Caches. */
export function veitI18nCacheKey(app: string, locale: string): string {
  return `veit-i18n:${app}:${locale}`;
}

/** localStorage-Key der angebotenen Sprachen. */
export function veitI18nLocalesCacheKey(app: string): string {
  return `veit-i18n:${app}:locales`;
}

const BUNDLED = VEIT_LOCALES.filter((locale) => isVeitBundledLocale(locale));

/** Angebotene Sprachen aus einer Antwort, in der Reihenfolge von `VEIT_LOCALES`; `de` und `en` immer. */
function parseLocales(raw: unknown): readonly VeitLocale[] | null {
  if (!Array.isArray(raw)) return null;
  const found = new Set(raw.map((value) => (typeof value === 'string' ? matchVeitLocale(value, VEIT_LOCALES) : null)));
  return VEIT_LOCALES.filter((locale) => isVeitBundledLocale(locale) || found.has(locale));
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null; // gesperrter Speicher
  }
}

/** Nur Texte übernehmen; alles andere (Zahlen, Objekte, null) fällt weg. */
function cleanMessages(raw: unknown): VeitI18nMessages | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const out: VeitI18nMessages = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

function parseEntry(raw: unknown): Entry | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { version, messages } = raw as { version?: unknown; messages?: unknown };
  const clean = cleanMessages(messages);
  if (!clean || (typeof version !== 'string' && typeof version !== 'number')) return null;
  return { version: String(version), messages: clean };
}

export function createVeitI18nRemote({ app, serviceUrl }: { app: string; serviceUrl: string | null }): VeitI18nRemote {
  const entries = new Map<string, Entry>();
  const primed = new Set<string>();
  const requested = new Set<string>();
  const failed = new Set<string>();
  const listeners = new Set<() => void>();
  let revision = 0;
  let offered: { list: readonly VeitLocale[]; known: boolean } = serviceUrl ? { list: VEIT_LOCALES, known: false } : { list: BUNDLED, known: true };
  let localesRequested = false;

  const notify = () => {
    revision += 1;
    for (const listener of listeners) listener();
  };

  const offer = (list: readonly VeitLocale[]) => {
    if (offered.known && offered.list.join() === list.join()) return;
    offered = { list, known: true };
    notify();
  };

  try {
    const cached = serviceUrl ? parseLocales(JSON.parse(storage()?.getItem(veitI18nLocalesCacheKey(app)) ?? 'null')) : null;
    if (cached) offered = { list: cached, known: true };
  } catch {
    /* kaputter Cache: wie keiner */
  }

  const hasTexts = (locale: string) => {
    prime(locale);
    return entries.has(locale);
  };

  const fetchLocales = async () => {
    if (!serviceUrl) return;
    try {
      if (typeof fetch !== 'function') throw new Error('no fetch'); // i18n-ignore: nur intern
      const response = await fetch(`${serviceUrl.replace(/\/+$/, '')}/${encodeURIComponent(app)}`, { headers: { Accept: 'application/json' } });
      const list = response.ok ? parseLocales(((await response.json()) as { locales?: unknown } | null)?.locales) : null;
      if (!list) throw new Error('no locales'); // i18n-ignore: nur intern
      try {
        storage()?.setItem(veitI18nLocalesCacheKey(app), JSON.stringify(list));
      } catch {
        /* Speicher voll oder gesperrt */
      }
      offer(list);
    } catch {
      // Ohne Antwort bleibt jede Sprache, deren Texte schon da sind.
      if (!offered.known) offer(VEIT_LOCALES.filter((locale) => isVeitBundledLocale(locale) || hasTexts(locale)));
    }
  };

  const prime = (locale: string) => {
    if (primed.has(locale)) return;
    primed.add(locale);
    try {
      const raw = storage()?.getItem(veitI18nCacheKey(app, locale));
      const entry = raw ? parseEntry(JSON.parse(raw)) : null;
      if (entry && !entries.has(locale)) entries.set(locale, entry);
    } catch {
      /* kaputter Cache: wie keiner */
    }
  };

  const store = (locale: string, entry: Entry) => {
    entries.set(locale, entry);
    failed.delete(locale);
    try {
      storage()?.setItem(veitI18nCacheKey(app, locale), JSON.stringify(entry));
    } catch {
      /* Speicher voll oder gesperrt: gilt bis zum Neuladen */
    }
    notify();
  };

  const fail = (locale: string) => {
    if (entries.has(locale) || failed.has(locale)) return;
    failed.add(locale);
    notify();
  };

  const fetchLocale = async (locale: string) => {
    if (!serviceUrl || typeof fetch !== 'function') {
      fail(locale);
      return;
    }
    const cached = entries.get(locale);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (cached) headers['If-None-Match'] = `"${cached.version}"`;
    try {
      const url = `${serviceUrl.replace(/\/+$/, '')}/${encodeURIComponent(app)}/${encodeURIComponent(locale)}`;
      const response = await fetch(url, { headers });
      if (response.status === 304) return;
      if (!response.ok) {
        fail(locale);
        return;
      }
      const body = parseEntry(await response.json());
      if (!body) {
        fail(locale);
        return;
      }
      if (cached && cached.version === body.version) return;
      store(locale, body);
    } catch {
      fail(locale); // offline, CORS, kaputtes JSON
    }
  };

  return {
    messages: (locale) => entries.get(locale)?.messages,
    state: (locale) => (entries.has(locale) ? 'ready' : failed.has(locale) ? 'failed' : 'loading'),
    prime,
    load: (locale) => {
      prime(locale);
      if (requested.has(locale)) return;
      requested.add(locale);
      void fetchLocale(locale);
    },
    locales: () => offered,
    loadLocales: () => {
      if (localesRequested) return;
      localesRequested = true;
      void fetchLocales();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    revision: () => revision,
  };
}
