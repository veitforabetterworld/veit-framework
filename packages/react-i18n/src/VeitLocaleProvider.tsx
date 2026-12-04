import { useOptionalAuth } from '@veit/react-auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  VEIT_DEFAULT_LOCALES,
  VEIT_LOCALE_STORAGE_KEY,
  initialVeitLocale,
  matchVeitLocale,
  migrateVeitLocaleLegacyKeys,
  readVeitSessionLocale,
  readVeitStoredLocale,
  setActiveLocale,
  storeVeitLocale,
  storeVeitSessionLocale,
} from './core.js';

export type VeitLocaleApi<L extends string = string> = {
  /** Sprache, die gerade gilt. */
  locale: L;
  /** Sprachen der App, die erste ist die Standardsprache. */
  locales: readonly L[];
  /**
   * Wahl über den Schalter: gilt sofort. Ohne Anmeldung merkt sich der Browser sie; angemeldet gilt sie für diesen Tab
   * vor der Kontosprache (das Konto ändert sie nicht, Apps haben dort kein Schreibrecht).
   */
  setLocale: (locale: L) => void;
  /** Sprache des zentralen Kontos, wenn jemand angemeldet ist und das Konto eine passende hat; sonst `null`. */
  accountLocale: L | null;
  /**
   * Kontosprache von Hand setzen, für Apps ohne `AuthProvider` (veit-konto) oder direkt nach dem Speichern im Konto.
   * `null`: niemand angemeldet.
   */
  setAccountLocale: (raw: string | null | undefined) => void;
};

export type VeitLocaleProviderProps<L extends string = string> = {
  children: ReactNode;
  /** Sprachen der App; Standard `['de', 'en']`. Die erste gilt, wenn weder Konto noch Browser passen. */
  locales?: readonly L[];
  /** Alte localStorage-Keys des Projekts; ihr Wert wird einmal nach `veit-locale` übernommen und gelöscht. */
  legacyStorageKeys?: readonly string[];
  /** Kontosprache von außen (statt `user.locale` aus `useAuth`), z. B. bei eigener Nutzerverwaltung. */
  accountLocale?: string | null;
};

const VeitLocaleContext = createContext<VeitLocaleApi | null>(null);

/** `user.locale` aus dem `AuthProvider` von `@veit/react-auth`; `null` abgemeldet, `undefined` ohne Provider oder beim Laden. */
function useAuthLocale(): string | null | undefined {
  const auth = useOptionalAuth<{ locale?: unknown } | null>();
  if (!auth || auth.loading) return undefined; // noch unbekannt, ob jemand angemeldet ist
  const value = auth.user?.locale;
  return typeof value === 'string' ? value : null;
}

/**
 * Sprache der ganzen App. Einmal außen um die App legen, innerhalb des `AuthProvider` (falls es einen gibt). Regeln:
 * - Ohne Anmeldung: Wahl dieses Browsers (`veit-locale`), sonst Browser-Sprache, sonst die erste Sprache.
 * - Angemeldet: die Sprache des Kontos (`user.locale`, beim Login aus dem Claim `locale` übernommen). Sie wird auch im
 *   Browser gespeichert, damit der nächste Start ohne Umspringen in ihr beginnt.
 * - Der Schalter wirkt sofort; angemeldet nur für diesen Tab, danach gilt wieder das Konto.
 */
export function VeitLocaleProvider<L extends string = string>({
  children,
  locales = VEIT_DEFAULT_LOCALES as unknown as readonly L[],
  legacyStorageKeys,
  accountLocale: accountLocaleProp,
}: VeitLocaleProviderProps<L>) {
  const [locale, setLocaleState] = useState<L>(() => {
    migrateVeitLocaleLegacyKeys(legacyStorageKeys ?? []);
    return initialVeitLocale(locales);
  });
  const authLocale = useAuthLocale();
  const [manualAccount, setManualAccount] = useState<string | null | undefined>(undefined);
  const rawAccount = accountLocaleProp !== undefined ? accountLocaleProp : manualAccount !== undefined ? manualAccount : authLocale;
  const accountLocale = matchVeitLocale(rawAccount, locales);
  const signedIn = rawAccount !== null && rawAccount !== undefined;

  // Während des Renderns, damit tr() und Formatierer in derselben Runde die neue Sprache sehen.
  setActiveLocale(locale);

  // Neu bestimmen, wenn das Konto geladen ist oder die Sprachen der App sich ändern (z. B. vom Server nachgeladen):
  // Wahl im Tab, sonst Kontosprache, sonst Wahl des Browsers, sonst Browser-Sprache. Die Kontosprache wird gespeichert.
  const localesKey = locales.join(',');
  useEffect(() => {
    const session = readVeitSessionLocale(locales);
    if (!session && accountLocale) storeVeitLocale(accountLocale);
    setLocaleState(session ?? accountLocale ?? initialVeitLocale(locales));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- locales über localesKey
  }, [accountLocale, localesKey]);

  // Abgemeldet: die Wahl für den Tab gilt nicht mehr.
  useEffect(() => {
    if (rawAccount === null) storeVeitSessionLocale(null);
  }, [rawAccount]);

  // Wahl aus einem anderen Tab übernehmen (nur ohne eigene Wahl im Tab).
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== VEIT_LOCALE_STORAGE_KEY || readVeitSessionLocale(locales)) return;
      const next = readVeitStoredLocale(locales);
      if (next) setLocaleState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [locales]);

  const setLocale = useCallback(
    (next: L) => {
      if (!locales.includes(next)) return;
      storeVeitLocale(next);
      if (signedIn) storeVeitSessionLocale(next);
      setActiveLocale(next);
      setLocaleState(next);
    },
    [locales, signedIn],
  );

  const setAccountLocale = useCallback((raw: string | null | undefined) => {
    storeVeitSessionLocale(null);
    setManualAccount(raw ?? null);
  }, []);

  const api = useMemo<VeitLocaleApi<L>>(
    () => ({ locale, locales, setLocale, accountLocale, setAccountLocale }),
    [locale, locales, setLocale, accountLocale, setAccountLocale],
  );
  return <VeitLocaleContext.Provider value={api as unknown as VeitLocaleApi}>{children}</VeitLocaleContext.Provider>;
}

/** Sprachzustand; nur innerhalb von `VeitLocaleProvider` (bzw. dem `I18nProvider` aus `createVeitI18n`). */
export function useVeitLocale<L extends string = string>(): VeitLocaleApi<L> {
  const api = useContext(VeitLocaleContext);
  if (!api) throw new Error('useVeitLocale needs <VeitLocaleProvider>'); // i18n-ignore: Entwicklerfehler
  return api as unknown as VeitLocaleApi<L>;
}
