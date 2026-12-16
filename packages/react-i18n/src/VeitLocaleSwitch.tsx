import { uiLanguageAutonym } from '@veit/intl';
import { veitButtonClass, useVeitInlineActionMenu, type VeitButtonProps } from '@veit/react-controls';
import type { ChangeEvent } from 'react';

import { VEIT_LOCALE_NAMES } from './core.js';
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

/** Name einer Sprache in ihr selbst („Français“); für Sprachen außerhalb von `VEIT_LOCALES` über `Intl`. */
function localeName(locale: string): string {
  return (VEIT_LOCALE_NAMES as Record<string, string>)[locale] ?? uiLanguageAutonym(locale);
}

/**
 * Sprachwahl für die Kopfzeile (`actions` von `VeitHeaderBar`, nach `VeitThemeSwitch`): sieht aus wie ein Knopf mit dem
 * Kürzel der Sprache („DE“) und öffnet die Auswahl des Systems (natives `<select>`: auf dem Handy die Liste des
 * Betriebssystems, mit Tastatur und Screenreader bedienbar). Jede Sprache steht in ihr selbst da („Français“). Im
 * Hamburger der Kopfzeile ist es eine Zeile „Sprache“ mit der Auswahl.
 */
export function VeitLocaleSwitch({ onChange, size = 'sm', variant = 'ghost', className }: VeitLocaleSwitchProps) {
  const { locale, locales, setLocale } = useVeitLocale();
  const menu = useVeitInlineActionMenu();
  if (locales.length < 2) return null;
  const texts = veitI18nTextsFor(locale);
  const short = locale.split('-')[0]!.toUpperCase();
  const choose = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (next === locale) return;
    setLocale(next);
    onChange?.(next);
    if (menu?.surface === 'menu') menu.closeMenu();
  };
  const options = locales.map((code) => (
    <option key={code} value={code} lang={code}>
      {localeName(code)}
    </option>
  ));

  if (menu?.surface === 'menu') {
    return (
      <label className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium">
        <span className="flex size-4 shrink-0 items-center justify-center text-xs font-semibold" aria-hidden>
          {short}
        </span>
        <span className="truncate">{texts.language}</span>
        <select className="input ml-auto min-h-9 w-auto py-1 text-base sm:text-sm" value={locale} onChange={choose} data-locale={locale}>
          {options}
        </select>
      </label>
    );
  }
  // Das Kürzel ist nur Optik; bedient wird das unsichtbare `<select>` darüber (ganze Fläche, eigener Fokusring).
  return (
    <span
      className={`${veitButtonClass(variant, size)} relative focus-within:ring-2 focus-within:ring-ring ${className ?? ''}`.trim()}
      title={texts.language}
    >
      <span aria-hidden>{short}</span>
      <select
        aria-label={texts.language}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
        value={locale}
        onChange={choose}
        data-locale={locale}
      >
        {options}
      </select>
    </span>
  );
}
