import { uiLanguageAutonym } from '@veit/intl';
import { VeitButton, VeitHeaderAction, useVeitInlineActionMenu, type VeitButtonProps } from '@veit/react-controls';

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
 * Knopf für die Kopfzeile (`actions` von `VeitHeaderBar`, nach `VeitThemeSwitch`): zeigt das Kürzel der nächsten
 * Sprache („EN“ bzw. „DE“) und schaltet dorthin. Screenreader hören „Sprache wechseln: English“. Im Hamburger der
 * Kopfzeile steht er als Zeile mit dem Namen der Sprache.
 */
export function VeitLocaleSwitch({ onChange, size = 'sm', variant = 'ghost', className }: VeitLocaleSwitchProps) {
  const { locale, locales, setLocale } = useVeitLocale();
  const menu = useVeitInlineActionMenu();
  if (locales.length < 2) return null;
  const next = nextVeitLocale(locale, locales);
  const label = fillPlaceholders(veitI18nTextsFor(locale).switchLocale, { locale: uiLanguageAutonym(next) });
  const short = next.split('-')[0]!.toUpperCase();
  const select = () => {
    setLocale(next);
    onChange?.(next);
  };
  if (menu?.surface === 'menu') {
    return <VeitHeaderAction icon={<span className="text-xs font-semibold">{short}</span>} label={label} onClick={select} />;
  }
  return (
    <VeitButton
      variant={variant}
      size={size}
      className={className}
      aria-label={label}
      title={label}
      lang={next}
      data-locale={locale}
      onClick={select}
    >
      {short}
    </VeitButton>
  );
}
