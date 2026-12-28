import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { VeitToastHost } from '../popup/VeitToast.js';
import { veitUiTexts, type VeitUiTexts } from './texts.js';
import { veitBaseColors, type VeitBrand, type VeitColors, type VeitScheme, type VeitSchemeChoice } from './theme.js';

export type VeitTheme = { colors: VeitColors; scheme: VeitScheme; radius: number; fontFamily: string | undefined };
type VeitUi = VeitTheme & { locale: string; texts: VeitUiTexts };

const UiContext = createContext<VeitUi | null>(null);

function useUi(): VeitUi {
  const ui = useContext(UiContext);
  if (!ui) throw new Error('VeitUiProvider fehlt');
  return ui;
}
export const useVeitTheme = (): VeitTheme => useUi();
export const useVeitTexts = (): VeitUiTexts => useUi().texts;
export const useVeitUiLocale = (): string => useUi().locale;

export type VeitUiProviderProps = {
  brand: VeitBrand;
  locale: string;
  /** Hell, dunkel oder wie im System. */
  scheme?: VeitSchemeChoice;
  /** Texte für Sprachen, die das Framework nicht mitbringt. */
  texts?: Partial<VeitUiTexts>;
  children: ReactNode;
};

/** Einmal um die ganze App: Marke, Sprache, sichere Ränder und kurze Meldungen (`useVeitToast`). */
export function VeitUiProvider({ brand, locale, scheme = 'system', texts, children }: VeitUiProviderProps) {
  const system = useColorScheme() === 'light' ? 'light' : 'dark';
  const shown = scheme === 'system' ? system : scheme;
  const ui = useMemo<VeitUi>(
    () => ({
      colors: { ...veitBaseColors[shown], ...brand[shown] },
      scheme: shown,
      radius: brand.radius ?? 10,
      fontFamily: brand.fontFamily,
      locale,
      texts: { ...(locale.toLowerCase().startsWith('de') ? veitUiTexts.de : veitUiTexts.en), ...texts },
    }),
    [shown, brand, locale, texts],
  );
  return (
    <SafeAreaProvider>
      <UiContext.Provider value={ui}>
        <VeitToastHost>{children}</VeitToastHost>
      </UiContext.Provider>
    </SafeAreaProvider>
  );
}
