import type { VeitScheme, VeitSchemeChoice } from './theme.js';

/**
 * Hell, dunkel oder wie im System: die Wahl dieses Geräts. Gespeichert in `localStorage`; in der App stellt es
 * `expo-sqlite/localStorage/install` bereit (Einstieg der App).
 */
export const VEIT_SCHEME_STORAGE_KEY = 'veit-theme';
export const VEIT_SCHEME_CHOICES: readonly VeitSchemeChoice[] = ['system', 'light', 'dark'];

const listeners = new Set<() => void>();
/** Gilt ohne nutzbaren Speicher (privates Fenster) bis zum Neuladen. */
let unsaved: VeitSchemeChoice = 'system';

export function readVeitSchemeChoice(): VeitSchemeChoice {
  try {
    const stored = globalThis.localStorage.getItem(VEIT_SCHEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return unsaved;
  }
}

export function chooseVeitScheme(choice: VeitSchemeChoice): void {
  unsaved = choice;
  try {
    if (choice === 'system') globalThis.localStorage.removeItem(VEIT_SCHEME_STORAGE_KEY);
    else globalThis.localStorage.setItem(VEIT_SCHEME_STORAGE_KEY, choice);
  } catch {
    /* siehe `unsaved` */
  }
  for (const listener of listeners) listener();
}

export function subscribeVeitScheme(listener: () => void): () => void {
  listeners.add(listener);
  // Wahl aus einem anderen Tab; in der App gibt es das Ereignis nicht.
  const other = (event: StorageEvent) => {
    if (event.key === VEIT_SCHEME_STORAGE_KEY || event.key === null) listener();
  };
  const web = typeof document !== 'undefined';
  if (web) window.addEventListener('storage', other);
  return () => {
    listeners.delete(listener);
    if (web) window.removeEventListener('storage', other);
  };
}

/** System → Hell → Dunkel → System. */
export function nextVeitSchemeChoice(choice: VeitSchemeChoice): VeitSchemeChoice {
  return VEIT_SCHEME_CHOICES[(VEIT_SCHEME_CHOICES.indexOf(choice) + 1) % VEIT_SCHEME_CHOICES.length]!;
}

/** Browser: Seite, Bildlaufleisten und Browserleiste in derselben Darstellung. In der App ohne Wirkung. */
export function applyVeitScheme(scheme: VeitScheme, background: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', scheme);
  root.style.colorScheme = scheme;
  root.style.backgroundColor = background;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
}
