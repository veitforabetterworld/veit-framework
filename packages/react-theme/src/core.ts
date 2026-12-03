/**
 * Theme-Logik ohne React: Wahl lesen und speichern, alte Keys übernehmen, Systemeinstellung auflösen, am Dokument setzen.
 * Das Boot-Skript `boot/veit-theme-boot.js` macht vor React dasselbe mit denselben Werten; `core.test.ts` prüft, dass
 * beide übereinstimmen. Wer hier etwas ändert, ändert das Boot-Skript mit.
 */

/** Wahl im Header: `system` folgt der Systemeinstellung (kein Eintrag im Speicher). */
export type VeitThemeChoice = 'system' | 'light' | 'dark';
/** Tatsächliche Darstellung. */
export type VeitResolvedTheme = 'light' | 'dark';
/** Farben für `<meta name="theme-color">` je Darstellung. */
export type VeitThemeColors = { light: string; dark: string };

/** localStorage-Key in allen Projekten. Werte `light` oder `dark`; System = kein Eintrag. */
export const VEIT_THEME_STORAGE_KEY = 'veit-theme';
/** Attribut an `<html>`, immer gesetzt: `light` oder `dark`. `color-scheme` setzt theme.css daran. */
export const VEIT_THEME_ATTRIBUTE = 'data-theme';
/** Trifft die Abfrage zu, ist die Systemeinstellung hell; sonst dunkel (wie der dunkle Standard in theme.css). */
export const VEIT_THEME_MEDIA_QUERY = '(prefers-color-scheme: light)';
/** Selektor der Meta-Angabe; ihre Attribute `data-light`/`data-dark` tragen die Farben für das Boot-Skript. */
export const VEIT_THEME_COLOR_META = 'meta[name="theme-color"]';
export const VEIT_THEME_COLOR_ATTRIBUTES = { light: 'data-light', dark: 'data-dark' } as const;
/** Attribut am Boot-Skript-Tag: alte Keys, durch Komma getrennt. */
export const VEIT_THEME_LEGACY_ATTRIBUTE = 'data-legacy-keys';
/** Reihenfolge beim Durchschalten. */
export const VEIT_THEME_CYCLE: readonly VeitThemeChoice[] = ['system', 'light', 'dark'];

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null; // z. B. gesperrter Speicher
  }
}

function isResolved(value: unknown): value is VeitResolvedTheme {
  return value === 'light' || value === 'dark';
}

/**
 * Übernimmt alte Keys einmalig: Der erste gültige Wert (`light`/`dark`) landet unter `veit-theme`, wenn dort noch
 * nichts steht. Alle alten Keys werden danach gelöscht, auch ungültige (z. B. `system`).
 */
export function migrateVeitThemeLegacyKeys(legacyStorageKeys: readonly string[] = []): void {
  const store = storage();
  if (!store || legacyStorageKeys.length === 0) return;
  try {
    let current = store.getItem(VEIT_THEME_STORAGE_KEY);
    for (const raw of legacyStorageKeys) {
      const key = raw.trim();
      if (!key || key === VEIT_THEME_STORAGE_KEY) continue;
      const old = store.getItem(key);
      if (old === null) continue;
      if (!isResolved(current) && isResolved(old)) {
        store.setItem(VEIT_THEME_STORAGE_KEY, old);
        current = old;
      }
      store.removeItem(key);
    }
  } catch {
    /* Speicher nicht nutzbar: dann eben ohne Übernahme */
  }
}

/** Gespeicherte Wahl; ohne gültigen Eintrag `system`. */
export function readVeitThemeChoice(): VeitThemeChoice {
  try {
    const value = storage()?.getItem(VEIT_THEME_STORAGE_KEY);
    return isResolved(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/** Speichert die Wahl; `system` löscht den Eintrag. */
export function storeVeitThemeChoice(choice: VeitThemeChoice): void {
  const store = storage();
  if (!store) return;
  try {
    if (choice === 'system') store.removeItem(VEIT_THEME_STORAGE_KEY);
    else store.setItem(VEIT_THEME_STORAGE_KEY, choice);
  } catch {
    /* privates Fenster: gilt nur bis zum Neuladen */
  }
}

/** MediaQueryList der Systemeinstellung, falls der Browser sie kennt. */
export function veitSystemThemeQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(VEIT_THEME_MEDIA_QUERY);
}

export function veitSystemTheme(): VeitResolvedTheme {
  return veitSystemThemeQuery()?.matches ? 'light' : 'dark';
}

export function resolveVeitTheme(choice: VeitThemeChoice, system: VeitResolvedTheme = veitSystemTheme()): VeitResolvedTheme {
  return choice === 'system' ? system : choice;
}

/** Nächste Wahl beim Durchschalten: System → Hell → Dunkel → System. */
export function nextVeitThemeChoice(choice: VeitThemeChoice): VeitThemeChoice {
  const index = VEIT_THEME_CYCLE.indexOf(choice);
  return VEIT_THEME_CYCLE[(index + 1) % VEIT_THEME_CYCLE.length] ?? 'system';
}

/** Farben aus `<meta name="theme-color" data-light="…" data-dark="…">`, sonst `null`. */
export function readVeitThemeColorsFromMeta(doc: Document = document): VeitThemeColors | null {
  const meta = doc.querySelector(VEIT_THEME_COLOR_META);
  const light = meta?.getAttribute(VEIT_THEME_COLOR_ATTRIBUTES.light);
  const dark = meta?.getAttribute(VEIT_THEME_COLOR_ATTRIBUTES.dark);
  return light && dark ? { light, dark } : null;
}

/**
 * Setzt `data-theme` an `<html>` und `content` der theme-color-Meta. Ohne `colors` gelten die Farben an der Meta;
 * fehlt die Meta, legt die Funktion sie an, wenn Farben bekannt sind.
 */
export function applyVeitTheme(theme: VeitResolvedTheme, colors?: VeitThemeColors | null, doc: Document = document): void {
  doc.documentElement.setAttribute(VEIT_THEME_ATTRIBUTE, theme);
  const palette = colors ?? readVeitThemeColorsFromMeta(doc);
  if (!palette) return;
  let meta = doc.querySelector(VEIT_THEME_COLOR_META);
  if (!meta) {
    meta = doc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    doc.head.appendChild(meta);
  }
  meta.setAttribute(VEIT_THEME_COLOR_ATTRIBUTES.light, palette.light);
  meta.setAttribute(VEIT_THEME_COLOR_ATTRIBUTES.dark, palette.dark);
  meta.setAttribute('content', palette[theme]);
}
