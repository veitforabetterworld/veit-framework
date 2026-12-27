/**
 * Sprache ohne React: Wahl lesen und speichern, alte Keys übernehmen, Browser-Sprache und Kontosprache auf die
 * Sprachen der App abbilden, aktive Sprache für Code außerhalb von Komponenten.
 */

/** localStorage-Key in allen Projekten: die zuletzt gewählte oder vom Konto übernommene Sprache. */
export const VEIT_LOCALE_STORAGE_KEY = 'veit-locale';
/**
 * sessionStorage-Key: Wahl über den Schalter, solange jemand angemeldet ist. Sie gilt bis zum Schließen des Tabs vor
 * der Kontosprache; danach gilt wieder das Konto.
 */
export const VEIT_LOCALE_SESSION_KEY = 'veit-locale-session';
/**
 * Sprachen aller Apps, die erste ist die Standardsprache. `de` ist die Quelle der Texte (bestimmt die Schlüssel), `en`
 * liegt ebenfalls im Bundle; die übrigen kommen vom Textdienst im Konto.
 */
export const VEIT_LOCALES = ['de', 'en', 'fr', 'es', 'it', 'pl', 'nl', 'cs'] as const;
export type VeitLocale = (typeof VEIT_LOCALES)[number];
/** Sprachen, deren Texte jede App mitbringt: sofort da, nie eine Ladeanzeige. */
export const VEIT_BUNDLED_LOCALES = ['de', 'en'] as const;
/** @deprecated Alter Name für die gebündelten Sprachen; neue Apps nehmen `VEIT_LOCALES`. */
export const VEIT_DEFAULT_LOCALES = VEIT_BUNDLED_LOCALES;

/** Name jeder Sprache in ihr selbst, für den Sprachschalter (Daten, keine Übersetzung). */
export const VEIT_LOCALE_NAMES: Record<VeitLocale, string> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pl: 'Polski',
  nl: 'Nederlands',
  cs: 'Čeština',
};

/** Ob `locale` mit der App ausgeliefert wird (`de`, `en`). */
export function isVeitBundledLocale(locale: string): locale is (typeof VEIT_BUNDLED_LOCALES)[number] {
  return locale === 'de' || locale === 'en';
}

/**
 * Sprache für Texte, die es nur auf Deutsch und Englisch gibt (Texte der Framework-Komponenten): `de` bleibt `de`,
 * alles andere wird `en`.
 */
export function veitBaseLocale(locale: string): 'de' | 'en' {
  return locale.split('-')[0] === 'de' ? 'de' : 'en';
}

let active = 'de';

/** Sprache, die gerade gilt; für Formatierer, Fehlertexte und anderen Code außerhalb von Komponenten. */
export function getActiveLocale(): string {
  return active;
}

/** Setzt die aktive Sprache und `<html lang>`. Macht der Provider; Apps rufen das nicht selbst. */
export function setActiveLocale(locale: string): void {
  active = locale;
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

function store(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return typeof window !== 'undefined' ? window[kind] : null;
  } catch {
    return null; // gesperrter Speicher
  }
}

/**
 * Bildet eine Angabe (`de`, `de-AT`, `EN_us`, …) auf eine Sprache der App ab: erst genau, dann über die
 * Hauptsprache. `null`, wenn keine passt.
 */
export function matchVeitLocale<L extends string>(raw: unknown, locales: readonly L[]): L | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!code) return null;
  const exact = locales.find((locale) => locale.toLowerCase() === code);
  if (exact) return exact;
  const primary = code.split('-')[0];
  return locales.find((locale) => locale.toLowerCase() === primary) ?? locales.find((locale) => locale.toLowerCase().split('-')[0] === primary) ?? null;
}

/** Beste Sprache aus den Browser-Einstellungen, sonst `null`. */
export function browserVeitLocale<L extends string>(locales: readonly L[]): L | null {
  if (typeof navigator === 'undefined') return null;
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const candidate of candidates) {
    const match = matchVeitLocale(candidate, locales);
    if (match) return match;
  }
  return null;
}

function read(kind: 'localStorage' | 'sessionStorage', key: string): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(kind: 'localStorage' | 'sessionStorage', key: string, value: string | null): void {
  try {
    const target = store(kind);
    if (!target) return;
    if (value === null) target.removeItem(key);
    else target.setItem(key, value);
  } catch {
    /* privates Fenster: gilt nur bis zum Neuladen */
  }
}

/** Sprach-Tag (`de`, `pt-br`, …), kleingeschrieben; `null`, wenn es keins ist. */
export function normalizeVeitLocaleTag(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const tag = raw.trim().replace(/_/g, '-').toLowerCase();
  return /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/.test(tag) ? tag : null;
}

/**
 * Übernimmt alte Keys einmalig: Der erste Wert, der ein Sprach-Tag ist, landet unter `veit-locale`, wenn dort noch
 * keins steht. Alle alten Keys werden danach gelöscht. Ob die App die Sprache kennt, zählt erst beim Lesen (die
 * Sprachen können vom Server nachkommen).
 */
export function migrateVeitLocaleLegacyKeys(legacyStorageKeys: readonly string[]): void {
  const local = store('localStorage');
  if (!local || legacyStorageKeys.length === 0) return;
  try {
    let current = normalizeVeitLocaleTag(local.getItem(VEIT_LOCALE_STORAGE_KEY));
    for (const raw of legacyStorageKeys) {
      const key = raw.trim();
      if (!key || key === VEIT_LOCALE_STORAGE_KEY) continue;
      const old = local.getItem(key);
      if (old === null) continue;
      const match = normalizeVeitLocaleTag(old);
      if (!current && match) {
        local.setItem(VEIT_LOCALE_STORAGE_KEY, match);
        current = match;
      }
      local.removeItem(key);
    }
  } catch {
    /* Speicher nicht nutzbar */
  }
}

/** Gespeicherte Wahl dieses Browsers, `null` ohne gültigen Eintrag. */
export function readVeitStoredLocale<L extends string>(locales: readonly L[]): L | null {
  return matchVeitLocale(read('localStorage', VEIT_LOCALE_STORAGE_KEY), locales);
}

export function storeVeitLocale(locale: string): void {
  write('localStorage', VEIT_LOCALE_STORAGE_KEY, locale);
}

/** Wahl über den Schalter in diesem Tab, solange jemand angemeldet ist; `null` ohne. */
export function readVeitSessionLocale<L extends string>(locales: readonly L[]): L | null {
  return matchVeitLocale(read('sessionStorage', VEIT_LOCALE_SESSION_KEY), locales);
}

export function storeVeitSessionLocale(locale: string | null): void {
  write('sessionStorage', VEIT_LOCALE_SESSION_KEY, locale);
}

/**
 * Sprache beim Start: Wahl im Tab, sonst gespeicherte Wahl, sonst Browser, sonst die erste Sprache. Wer eine Sprache
 * eingestellt hat, die es in dieser App (noch) nicht gibt, bekommt Englisch statt Deutsch.
 */
export function initialVeitLocale<L extends string>(locales: readonly L[]): L {
  const match = readVeitSessionLocale(locales) ?? readVeitStoredLocale(locales) ?? browserVeitLocale(locales);
  if (match) return match;
  const wanted = readVeitStoredLocale(VEIT_LOCALES) ?? browserVeitLocale(VEIT_LOCALES);
  return (wanted && matchVeitLocale('en', locales)) || locales[0]!;
}

/** Nächste Sprache für den Schalter (bei zwei Sprachen: die andere). */
export function nextVeitLocale<L extends string>(locale: L, locales: readonly L[]): L {
  const index = locales.indexOf(locale);
  return locales[(index + 1) % locales.length] ?? locale;
}

/** Ersetzt `{name}` und `{{name}}` durch den Wert; unbekannte Platzhalter bleiben stehen. */
export function fillPlaceholders(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}|\{(\w+)\}/g, (match, double: string | undefined, single: string | undefined) => {
    const name = double ?? single ?? '';
    return name in values ? String(values[name]) : match;
  });
}
