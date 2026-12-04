/** Hilfen für die Tests: steuerbares matchMedia und ein frisches Dokument. */
import { VEIT_THEME_MEDIA_QUERY } from './core.js';

export type FakeSystem = { setLight: (light: boolean) => void; listeners: () => number };

/** Ersetzt window.matchMedia; `setLight` löst wie der Browser ein change-Ereignis aus. */
export function installFakeMatchMedia(initialLight: boolean): FakeSystem {
  let light = initialLight;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  window.matchMedia = ((query: string) => {
    const list = {
      media: query,
      get matches() {
        return query === VEIT_THEME_MEDIA_QUERY ? light : false;
      },
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    };
    return list as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  return {
    setLight(next) {
      light = next;
      for (const listener of [...listeners]) listener({ matches: next, media: VEIT_THEME_MEDIA_QUERY } as MediaQueryListEvent);
    },
    listeners: () => listeners.size,
  };
}

/** Leert Speicher und <head>, entfernt data-theme. */
export function resetDocument(meta?: { light: string; dark: string }): void {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.head.innerHTML = meta
    ? `<meta name="theme-color" content="#000000" data-light="${meta.light}" data-dark="${meta.dark}">`
    : '';
}

export function themeColorContent(): string | null {
  return document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null;
}
