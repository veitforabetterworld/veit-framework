import { uiLanguageAutonym } from '@veit/intl';
import { VeitButton, type VeitButtonProps } from '@veit/react-controls';

import { fillPlaceholders, nextVeitLocale } from './core.js';
import { veitI18nTextsFor } from './texts.js';
import { useVeitLocale } from './VeitLocaleProvider.js';

export type VeitLocaleSwitchProps = {
  /**
   * Nach dem Umschalten, z. B. um die Wahl im zentralen Konto zu speichern (nur veit-konto darf das). Ohne `onChange`
   * gilt die Wahl angemeldet nur für diesen Tab, siehe `VeitLocaleProvider`.
   */
  onChange?: (locale: string) => void;
  /** Wie die übrigen Knöpfe im Header; Standard `sm`. */
  size?: VeitButtonProps['size'];
  /** Standard `ghost`. */
  variant?: VeitButtonProps['variant'];
  className?: string;
};

/**
 * Knopf für den App-Header (Slot `localeSwitch` von `VeitAppHeader`): zeigt das Kürzel der nächsten Sprache
 * („EN“ bzw. „DE“) und schaltet dorthin. Screenreader hören „Sprache wechseln: English“.
 */
export function VeitLocaleSwitch({ onChange, size = 'sm', variant = 'ghost', className }: VeitLocaleSwitchProps) {
  const { locale, locales, setLocale } = useVeitLocale();
  if (locales.length < 2) return null;
  const next = nextVeitLocale(locale, locales);
  const label = fillPlaceholders(veitI18nTextsFor(locale).switchLocale, { locale: uiLanguageAutonym(next) });
  return (
    <VeitButton
      variant={variant}
      size={size}
      className={className}
      aria-label={label}
      title={label}
      lang={next}
      data-locale={locale}
      onClick={() => {
        setLocale(next);
        onChange?.(next);
      }}
    >
      {next.split('-')[0]!.toUpperCase()}
    </VeitButton>
  );
}
