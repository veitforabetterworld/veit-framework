import { VeitHeaderAction, VeitIconButton, useVeitInlineActionMenu, type VeitIconButtonProps } from '@veit/react-controls';
import { Monitor, Moon, Sun } from 'lucide-react';

import { veitThemeTexts, type VeitThemeLocale, type VeitThemeTexts } from './texts.js';
import { useVeitTheme } from './VeitThemeProvider.js';

export type VeitThemeSwitchProps = {
  /** Sprache der Beschriftung; Standard `de`. */
  locale?: VeitThemeLocale;
  /** Eigene Texte statt `veitThemeTexts[locale]`. */
  texts?: VeitThemeTexts;
  /** Wie die übrigen Icon-Knöpfe im Header; Standard `sm`. */
  size?: VeitIconButtonProps['size'];
  /** Standard `ghost`. */
  variant?: VeitIconButtonProps['variant'];
  className?: string;
};

const ICONS = {
  system: <Monitor className="size-4" aria-hidden />,
  light: <Sun className="size-4" aria-hidden />,
  dark: <Moon className="size-4" aria-hidden />,
} as const;

/**
 * Icon-Knopf für die Kopfzeile (`actions` von `VeitHeaderBar`): zeigt den aktuellen Modus (Monitor, Sonne, Mond) und
 * schaltet System → Hell → Dunkel → System durch. Screenreader hören „Darstellung: System“ usw. Im Hamburger der
 * Kopfzeile steht er als Zeile mit Text.
 */
export function VeitThemeSwitch({ locale = 'de', texts, size = 'sm', variant = 'ghost', className }: VeitThemeSwitchProps) {
  const { choice, cycle } = useVeitTheme();
  const t = texts ?? veitThemeTexts[locale];
  const menu = useVeitInlineActionMenu();
  if (menu?.surface === 'menu') {
    return <VeitHeaderAction icon={ICONS[choice]} label={`${t.label}: ${t[choice]}`} onClick={cycle} />;
  }
  return (
    <VeitIconButton
      variant={variant}
      size={size}
      className={className}
      label={`${t.label}: ${t[choice]}`}
      icon={ICONS[choice]}
      data-theme-choice={choice}
      onClick={cycle}
    />
  );
}
