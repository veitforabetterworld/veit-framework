import { formatDecimalNumber, formatLocalizedDateTime } from '@veit/intl';
import { VeitSpinner } from '@veit/react-controls';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import { VEIT_LOCALES, fillPlaceholders, getActiveLocale, isVeitBundledLocale, matchVeitLocale, veitBaseLocale, type VeitLocale } from './core.js';
import { veitErrorText } from './errors.js';
import { VEIT_I18N_LOAD_TIMEOUT_MS, VEIT_I18N_SERVICE_URL, createVeitI18nRemote } from './remote.js';
import { veitI18nTextsFor } from './texts.js';
import { VeitLocaleProvider, useVeitLocale, type VeitLocaleProviderProps } from './VeitLocaleProvider.js';

export type VeitI18nApi<K extends string> = {
  /** Gewählte Sprache. */
  locale: VeitLocale;
  /** Sprachen, in denen es die App gibt (`de`, `en` und die fertig übersetzten). */
  locales: readonly VeitLocale[];
  setLocale: (locale: VeitLocale) => void;
  /** Sprache für Framework-Komponenten, die nur `de`/`en` kennen (`locale`-Props): `de` oder `en`. */
  baseLocale: 'de' | 'en';
  t: (key: K) => string;
  /** Text mit `{name}`- bzw. `{{name}}`-Platzhaltern. */
  tf: (key: K, values: Record<string, string | number>) => string;
  /** Datum und Uhrzeit eines ISO-Zeitstempels, kurz. */
  formatTime: (iso: string) => string;
  /** Datum eines ISO-Zeitstempels, mittel. */
  formatDate: (iso: string) => string;
  /** Zahl mit dem Dezimaltrennzeichen der Sprache, höchstens `digits` Nachkommastellen (Standard 1). */
  formatNumber: (value: number, digits?: number) => string;
};

export type VeitI18nOptions<K extends string> = {
  /** Kennung der App beim Textdienst, `key` aus `veit-konto/config/services.json` (z. B. `tracker`). */
  app: string;
  /**
   * Gebündelte Kataloge, flach (`bereich.name`). `de` ist die Quelle und bestimmt die Schlüssel; verschachtelte
   * JSON-Kataloge vorher mit `flattenVeitCatalog` flach machen.
   */
  catalogs: { de: Record<K, string>; en: NoInfer<Record<K, string>> };
  /**
   * Zusammengelegte Texte: Schlüssel oder Server-Code → Schlüssel im Katalog. Für Codes, die der Server meldet oder
   * gespeichert hat, und für zusammengesetzte Schlüssel; feste Aufrufe nehmen gleich den gemeinsamen Schlüssel.
   */
  aliases?: Readonly<Record<string, string>>;
  /** Alte localStorage-Keys der App (z. B. `['tracker-locale']`), werden einmal nach `veit-locale` übernommen. */
  legacyStorageKeys?: readonly string[];
  /** Textdienst; Standard `https://account.plenivo.de/api/v1/i18n`. `null`: nur die gebündelten Texte (Tests). */
  serviceUrl?: string | null;
};

export type VeitI18nErrorTable<K extends string> = {
  /** Server-Code → Schlüssel im Katalog. Allgemeine Codes (`internal`, `validation`, `auth.*`, …) nicht eintragen. */
  codes?: Partial<Record<string, K>>;
  /** Feldname, wie der Server ihn meldet → Schlüssel im Katalog. */
  fields?: Partial<Record<string, K>>;
};

function isDev(): boolean {
  return (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true;
}

/**
 * Sprache einer App: `de`/`en` gebündelt, die übrigen Sprachen aus `VEIT_LOCALES` vom Textdienst im Konto. Einmal im
 * Host (`src/i18n/index.ts`) aufrufen:
 *
 * ```ts
 * export const { I18nProvider, useI18n, tr, trFormat, errorTexts } = createVeitI18n({ app: 'tracker', catalogs: { de, en } });
 * ```
 *
 * Texte: gewählte Sprache → `en` → `de`; ein fehlender Text ist leer, nie der Schlüssel (in der Entwicklung einmal
 * `console.error` je Schlüssel).
 */
export function createVeitI18n<K extends string>({ app, catalogs, aliases = {}, legacyStorageKeys, serviceUrl = VEIT_I18N_SERVICE_URL }: VeitI18nOptions<K>) {
  if (typeof app !== 'string' || !app.trim()) throw new Error('createVeitI18n needs app'); // i18n-ignore: Entwicklerfehler
  const remote = createVeitI18nRemote({ app, serviceUrl });
  const bundled: Record<'de' | 'en', Record<string, string>> = { de: catalogs.de, en: catalogs.en };
  for (const [from, to] of Object.entries(aliases)) {
    if (!(to in bundled.de)) throw new Error(`createVeitI18n: alias ${from} points to unknown key ${to}`); // i18n-ignore: Entwicklerfehler
  }
  const I18nContext = createContext<VeitI18nApi<K> | null>(null);
  const reported = new Set<string>();
  /** Sprache, deren Texte gerade zu sehen sind (setzt der Provider beim Rendern); `null` vor dem ersten Rendern. */
  let shownLocale: VeitLocale | null = null;

  /** Text einer Sprache ohne Rückfall: Überschreibung aus der Pflege, bei `de`/`en` sonst der gebündelte. */
  function own(locale: VeitLocale, key: string): string | undefined {
    const value = remote.messages(locale)?.[key] ?? (isVeitBundledLocale(locale) ? bundled[locale][key] : undefined);
    return typeof value === 'string' && value !== '' ? value : undefined;
  }

  /** Rückfallkette Sprache → en → de; danach der (leere) de-Text oder ''. Nie der Schlüssel. */
  function lookup(locale: VeitLocale, requested: string): string {
    const key = (Object.hasOwn(aliases, requested) ? aliases[requested] : undefined) ?? requested;
    for (const candidate of [locale, 'en', 'de'] as const) {
      const text = own(candidate, key);
      if (text !== undefined) return text;
    }
    const empty = bundled.de[key];
    if (typeof empty === 'string') return empty;
    if (isDev() && !reported.has(key)) {
      reported.add(key);
      console.error(`[veit-i18n] ${app}: no text for "${key}"`); // i18n-ignore: Entwicklerhinweis
    }
    return '';
  }

  function Inner({ children }: { children: ReactNode }) {
    const { locale, locales, setLocale } = useVeitLocale<VeitLocale>();
    const revision = useSyncExternalStore(remote.subscribe, remote.revision, remote.revision);
    // Cache vor dem ersten Bild lesen: mit Cache erscheint die Sprache sofort, ohne Ladeanzeige.
    remote.prime(locale);
    const state = isVeitBundledLocale(locale) ? 'ready' : remote.state(locale);
    const [expired, setExpired] = useState<VeitLocale | null>(null);
    const waiting = state === 'loading' && expired !== locale;

    useEffect(() => {
      remote.load(locale);
    }, [locale]);

    useEffect(() => {
      if (!waiting) return;
      const timer = setTimeout(() => setExpired(locale), VEIT_I18N_LOAD_TIMEOUT_MS);
      return () => clearTimeout(timer);
    }, [locale, waiting]);

    // Texte: die gewählte Sprache, sobald sie da ist; beim Warten nach einem Wechsel die bisherige; sonst Englisch.
    // Während des Renderns gesetzt (wie die aktive Sprache), damit tr() in derselben Runde dieselben Texte liefert.
    const textLocale: VeitLocale | null = state === 'ready' ? locale : waiting ? shownLocale : 'en';
    shownLocale = textLocale;

    // `<html lang>` folgt den sichtbaren Texten (VeitLocaleProvider setzt die gewählte Sprache).
    useEffect(() => {
      if (textLocale && textLocale !== locale) document.documentElement.lang = textLocale;
    });

    const api = useMemo<VeitI18nApi<K>>(() => {
      const texts = textLocale ?? locale;
      return {
        locale,
        locales,
        setLocale,
        baseLocale: veitBaseLocale(texts),
        t: (key) => lookup(texts, key),
        tf: (key, values) => fillPlaceholders(lookup(texts, key), values),
        formatTime: (iso) => formatLocalizedDateTime(locale, iso, { dateStyle: 'short', timeStyle: 'short' }),
        formatDate: (iso) => formatLocalizedDateTime(locale, iso, { dateStyle: 'medium' }),
        formatNumber: (value, digits = 1) => formatDecimalNumber(locale, value, { maximumFractionDigits: digits }),
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- revision: neue Texte vom Textdienst
    }, [locale, locales, textLocale, setLocale, revision]);

    if (!textLocale) {
      // Erster Start in einer Sprache ohne Cache: kurz warten statt Schlüssel oder eine andere Sprache zu zeigen.
      return (
        <div className="flex min-h-dvh items-center justify-center">
          <VeitSpinner size="lg" label={veitI18nTextsFor(locale).loading} />
        </div>
      );
    }
    return (
      <I18nContext.Provider value={api}>
        {waiting ? (
          // Wechsel zur Laufzeit: die App bleibt stehen, bis die Texte da sind.
          <div className="pointer-events-none fixed inset-x-0 top-2 z-1000 flex justify-center">
            <VeitSpinner size="sm" label={veitI18nTextsFor(locale).loading} />
          </div>
        ) : null}
        {children}
      </I18nContext.Provider>
    );
  }

  /**
   * Sprache und Texte der App; innerhalb des `AuthProvider` legen, damit die Kontosprache gilt. `accountLocale` für
   * Apps, die die Kontosprache anders kennen (eigene Nutzerverwaltung, veit-konto).
   */
  function I18nProvider({ children, accountLocale }: { children: ReactNode } & Pick<VeitLocaleProviderProps<VeitLocale>, 'accountLocale'>) {
    // Nur Sprachen anbieten, in die die App übersetzt ist.
    const { list } = useSyncExternalStore(remote.subscribe, remote.locales, remote.locales);
    useEffect(() => {
      remote.loadLocales();
    }, []);
    return (
      <VeitLocaleProvider locales={list} legacyStorageKeys={legacyStorageKeys} accountLocale={accountLocale}>
        <Inner>{children}</Inner>
      </VeitLocaleProvider>
    );
  }

  function useI18n(): VeitI18nApi<K> {
    const api = useContext(I18nContext);
    if (!api) throw new Error('useI18n needs <I18nProvider>'); // i18n-ignore: Entwicklerfehler
    return api;
  }

  /** Sprache der sichtbaren Texte für Code außerhalb von Komponenten. */
  function textLocaleNow(): VeitLocale {
    return shownLocale ?? matchVeitLocale(getActiveLocale(), VEIT_LOCALES) ?? 'de';
  }

  /** Text in der aktiven Sprache für Code außerhalb von Komponenten (Formatierer, Karten, Fehlertexte). */
  function tr(key: K): string {
    return lookup(textLocaleNow(), key);
  }

  function trFormat(key: K, values: Record<string, string | number>): string {
    return fillPlaceholders(tr(key), values);
  }

  /**
   * Fehlertexte der App: `errorText(error)` mit den eigenen Codes und Feldnamen, sonst den Texten des Auth-Servers und
   * des Pakets (siehe `veitErrorText`).
   */
  function errorTexts(table: VeitI18nErrorTable<K> = {}) {
    const code = (value: string) => {
      const key = table.codes?.[value];
      return key ? tr(key) : undefined;
    };
    const field = (value: string) => {
      const key = table.fields?.[value];
      return key ? tr(key) : undefined;
    };
    return {
      errorText: (error: unknown) => veitErrorText(error, { code, field }),
      codeText: (value: string) => veitErrorText({ code: value }, { code, field }),
    };
  }

  return {
    I18nProvider,
    useI18n,
    tr,
    trFormat,
    errorTexts,
    /** Gewählte Sprache, typisiert auf `VEIT_LOCALES` (für Formatierer außerhalb von Komponenten). */
    getActiveLocale: () => (matchVeitLocale(getActiveLocale(), VEIT_LOCALES) ?? 'de') as VeitLocale,
    /** Sprache für Framework-Texte, die es nur auf `de`/`en` gibt (z. B. `VeitThemeSwitch locale`). */
    getBaseLocale: () => veitBaseLocale(textLocaleNow()),
  };
}
