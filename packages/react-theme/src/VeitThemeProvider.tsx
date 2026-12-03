import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

import {
  VEIT_THEME_STORAGE_KEY,
  applyVeitTheme,
  migrateVeitThemeLegacyKeys,
  nextVeitThemeChoice,
  readVeitThemeChoice,
  resolveVeitTheme,
  storeVeitThemeChoice,
  veitSystemTheme,
  veitSystemThemeQuery,
  type VeitResolvedTheme,
  type VeitThemeChoice,
  type VeitThemeColors,
} from './core.js';

export type VeitThemeApi = {
  /** Wahl im Header: `system`, `light` oder `dark`. */
  choice: VeitThemeChoice;
  /** Tatsächliche Darstellung, z. B. für Karten-Stile. */
  resolved: VeitResolvedTheme;
  setChoice: (choice: VeitThemeChoice) => void;
  /** System → Hell → Dunkel → System. */
  cycle: () => void;
};

export type VeitThemeProviderProps = {
  children: ReactNode;
  /**
   * Farben für `<meta name="theme-color">`. Ohne Angabe gelten `data-light`/`data-dark` an der Meta in `index.html`
   * (setzt das Vite-Plugin `veitThemeBoot`).
   */
  themeColors?: VeitThemeColors;
  /** Alte localStorage-Keys des Projekts; ihr Wert wird einmal nach `veit-theme` übernommen und gelöscht. */
  legacyStorageKeys?: readonly string[];
};

const VeitThemeContext = createContext<VeitThemeApi | null>(null);

const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** Hell/Dunkel/System für die ganze App. Einmal außen um die App legen; Projekte haben keine eigene Theme-Logik. */
export function VeitThemeProvider({ children, themeColors, legacyStorageKeys }: VeitThemeProviderProps) {
  const [choice, setChoiceState] = useState<VeitThemeChoice>(() => {
    migrateVeitThemeLegacyKeys(legacyStorageKeys);
    return readVeitThemeChoice();
  });
  const [system, setSystem] = useState<VeitResolvedTheme>(() => veitSystemTheme());
  const resolved = resolveVeitTheme(choice, system);
  const light = themeColors?.light;
  const dark = themeColors?.dark;

  useIsomorphicLayoutEffect(() => {
    applyVeitTheme(resolved, light && dark ? { light, dark } : null);
  }, [resolved, light, dark]);

  // Systemeinstellung live verfolgen.
  useEffect(() => {
    const query = veitSystemThemeQuery();
    if (!query) return undefined;
    const onChange = () => setSystem(query.matches ? 'light' : 'dark');
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Wahl aus einem anderen Tab übernehmen.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === VEIT_THEME_STORAGE_KEY || event.key === null) setChoiceState(readVeitThemeChoice());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setChoice = useCallback((next: VeitThemeChoice) => {
    storeVeitThemeChoice(next);
    setChoiceState(next);
  }, []);

  const cycle = useCallback(() => setChoice(nextVeitThemeChoice(choice)), [choice, setChoice]);

  const api = useMemo<VeitThemeApi>(() => ({ choice, resolved, setChoice, cycle }), [choice, resolved, setChoice, cycle]);
  return <VeitThemeContext.Provider value={api}>{children}</VeitThemeContext.Provider>;
}

/** Theme-Zustand; nur innerhalb von `VeitThemeProvider`. */
export function useVeitTheme(): VeitThemeApi {
  const api = useContext(VeitThemeContext);
  if (!api) throw new Error('useVeitTheme needs <VeitThemeProvider>'); // i18n-ignore: Entwicklerfehler
  return api;
}
