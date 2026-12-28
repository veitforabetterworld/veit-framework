import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { Appearance, Platform, StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { VeitToastHost } from '../popup/VeitToast.js';
import { applyVeitScheme, chooseVeitScheme, readVeitSchemeChoice, subscribeVeitScheme } from './scheme.js';
import { veitUiTexts, type VeitUiTexts } from './texts.js';
import { veitBaseColors, type VeitBrand, type VeitColors, type VeitScheme, type VeitSchemeChoice } from './theme.js';

export type VeitTheme = { colors: VeitColors; scheme: VeitScheme; radius: number; fontFamily: string | undefined };
type VeitUi = VeitTheme & { locale: string; texts: VeitUiTexts; loading: ReactNode };

const UiContext = createContext<VeitUi | null>(null);

function useUi(): VeitUi {
  const ui = useContext(UiContext);
  if (!ui) throw new Error('VeitUiProvider fehlt');
  return ui;
}
export const useVeitTheme = (): VeitTheme => useUi();
export const useVeitTexts = (): VeitUiTexts => useUi().texts;
/** Ladeanimation der App für `VeitLoading`. */
export const useBrandLoading = (): ReactNode => useUi().loading;
export const useVeitUiLocale = (): string => useUi().locale;

/** Gewählte Darstellung und der Weg, sie zu ändern; `useVeitTheme().scheme` ist die sichtbare. */
export function useVeitSchemeChoice(): [VeitSchemeChoice, (choice: VeitSchemeChoice) => void] {
  return [useSyncExternalStore(subscribeVeitScheme, readVeitSchemeChoice, readVeitSchemeChoice), chooseVeitScheme];
}

export type VeitUiProviderProps = {
  brand: VeitBrand;
  locale: string;
  /** Eigene Ladeanimation statt des Kreises, eine Konstante. */
  loading?: ReactNode;
  children: ReactNode;
};

/** Einmal um die ganze App: Marke, Sprache, hell/dunkel, sichere Ränder und kurze Meldungen (`useVeitToast`). */
export function VeitUiProvider({ brand, locale, loading, children }: VeitUiProviderProps) {
  const [choice] = useVeitSchemeChoice();
  const system = useColorScheme() === 'light' ? 'light' : 'dark';
  const scheme = choice === 'system' ? system : choice;
  const ui = useMemo<VeitUi>(
    () => ({
      colors: { ...veitBaseColors[scheme], ...brand[scheme] },
      scheme,
      radius: brand.radius ?? 10,
      fontFamily: brand.fontFamily,
      locale,
      loading,
      texts: veitUiTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'],
    }),
    [scheme, brand, locale, loading],
  );
  useEffect(() => applyVeitScheme(scheme, ui.colors.background), [scheme, ui.colors.background]);
  // Tastatur und Dialoge des Systems folgen der Wahl.
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
  }, [choice]);
  return (
    <SafeAreaProvider>
      <UiContext.Provider value={ui}>
        {Platform.OS === 'web' ? null : <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />}
        <VeitToastHost>{children}</VeitToastHost>
      </UiContext.Provider>
    </SafeAreaProvider>
  );
}
