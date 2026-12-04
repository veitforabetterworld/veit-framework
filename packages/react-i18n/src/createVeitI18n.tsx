import { formatDecimalNumber, formatLocalizedDateTime } from '@veit/intl';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { fillPlaceholders, getActiveLocale } from './core.js';
import { veitErrorText } from './errors.js';
import { VeitLocaleProvider, useVeitLocale, type VeitLocaleProviderProps } from './VeitLocaleProvider.js';

export type VeitI18nApi<L extends string, K extends string> = {
  locale: L;
  locales: readonly L[];
  setLocale: (locale: L) => void;
  t: (key: K) => string;
  /** Text mit `{name}`-Platzhaltern. */
  tf: (key: K, values: Record<string, string | number>) => string;
  /** Datum und Uhrzeit eines ISO-Zeitstempels, kurz. */
  formatTime: (iso: string) => string;
  /** Datum eines ISO-Zeitstempels, mittel. */
  formatDate: (iso: string) => string;
  /** Zahl mit dem Dezimaltrennzeichen der Sprache, höchstens `digits` Nachkommastellen (Standard 1). */
  formatNumber: (value: number, digits?: number) => string;
};

export type VeitI18nOptions<L extends string, K extends string> = {
  /** Kataloge je Sprache; der erste Eintrag (meist `de`) ist die Standardsprache und bestimmt die Schlüssel. */
  catalogs: Record<L, Record<K, string>>;
  /** Alte localStorage-Keys der App (z. B. `['tracker-locale']`), werden einmal nach `veit-locale` übernommen. */
  legacyStorageKeys?: readonly string[];
};

export type VeitI18nErrorTable<K extends string> = {
  /** Server-Code → Schlüssel im Katalog. Allgemeine Codes (`internal`, `validation`, `auth.*`, …) nicht eintragen. */
  codes?: Partial<Record<string, K>>;
  /** Feldname, wie der Server ihn meldet → Schlüssel im Katalog. */
  fields?: Partial<Record<string, K>>;
};

/**
 * Sprache einer App mit typisierten Katalogen. Einmal im Host (`src/i18n/index.ts`) aufrufen:
 *
 * ```ts
 * export const { I18nProvider, useI18n, tr, trFormat, errorTexts } = createVeitI18n({ catalogs: { de, en } });
 * ```
 */
export function createVeitI18n<L extends string, K extends string>({ catalogs, legacyStorageKeys }: VeitI18nOptions<L, K>) {
  const locales = Object.keys(catalogs) as L[];
  const I18nContext = createContext<VeitI18nApi<L, K> | null>(null);

  function catalogFor(locale: string): Record<K, string> {
    return catalogs[locale as L] ?? catalogs[locales[0]!];
  }

  function Inner({ children }: { children: ReactNode }) {
    const { locale, setLocale } = useVeitLocale<L>();
    const api = useMemo<VeitI18nApi<L, K>>(() => {
      const catalog = catalogFor(locale);
      return {
        locale,
        locales,
        setLocale,
        t: (key) => catalog[key],
        tf: (key, values) => fillPlaceholders(catalog[key], values),
        formatTime: (iso) => formatLocalizedDateTime(locale, iso, { dateStyle: 'short', timeStyle: 'short' }),
        formatDate: (iso) => formatLocalizedDateTime(locale, iso, { dateStyle: 'medium' }),
        formatNumber: (value, digits = 1) => formatDecimalNumber(locale, value, { maximumFractionDigits: digits }),
      };
    }, [locale, setLocale]);
    return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>;
  }

  /** Sprache und Texte der App; innerhalb des `AuthProvider` legen, damit die Kontosprache gilt. */
  function I18nProvider({ children, accountLocale }: { children: ReactNode } & Pick<VeitLocaleProviderProps<L>, 'accountLocale'>) {
    return (
      <VeitLocaleProvider locales={locales} legacyStorageKeys={legacyStorageKeys} accountLocale={accountLocale}>
        <Inner>{children}</Inner>
      </VeitLocaleProvider>
    );
  }

  function useI18n(): VeitI18nApi<L, K> {
    const api = useContext(I18nContext);
    if (!api) throw new Error('useI18n needs <I18nProvider>'); // i18n-ignore: Entwicklerfehler
    return api;
  }

  /** Text in der aktiven Sprache für Code außerhalb von Komponenten (Formatierer, Karten, Fehlertexte). */
  function tr(key: K): string {
    return catalogFor(getActiveLocale())[key];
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
    locales,
    /** Aktive Sprache, typisiert auf die Sprachen der App. */
    getActiveLocale: () => getActiveLocale() as L,
  };
}
