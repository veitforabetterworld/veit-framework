import { uiLanguageAutonym } from '@veit/intl';
import { useVeitMenuAnchor, VeitButton, VeitMenu, VeitSelect } from '@veit/ui';

import { VEIT_LOCALE_NAMES } from './core.js';
import { veitI18nTextsFor } from './texts.js';
import { useVeitLocale } from './VeitLocaleProvider.js';

type Props = {
  /** Nach dem Umschalten, z. B. um die Wahl im zentralen Konto zu speichern (nur veit-konto darf das). */
  onChange?: (locale: string) => void;
};

/** Name einer Sprache in ihr selbst („Français“). */
const localeName = (locale: string): string => (VEIT_LOCALE_NAMES as Record<string, string>)[locale] ?? uiLanguageAutonym(locale);

function useChoice(onChange: Props['onChange']) {
  const { locale, locales, setLocale } = useVeitLocale();
  return {
    locale,
    locales,
    label: veitI18nTextsFor(locale).language,
    choose: (next: string) => {
      if (next === locale) return;
      setLocale(next);
      onChange?.(next);
    },
  };
}

/** Sprachwahl für `trailing` der Kopfzeile: Knopf mit dem Kürzel („DE“), darunter die Liste. */
export function VeitLocaleSwitch({ onChange }: Props) {
  const { locale, locales, label, choose } = useChoice(onChange);
  const menu = useVeitMenuAnchor();
  if (locales.length < 2) return null;
  return (
    <>
      <VeitButton ref={menu.ref} variant="ghost" title={locale.split('-')[0]!.toUpperCase()} label={`${label}: ${localeName(locale)}`} expanded={menu.open} onPress={menu.show} />
      <VeitMenu open={menu.open} anchor={menu.anchor} onClose={menu.hide} title={label} items={locales.map((code) => ({ key: code, label: localeName(code), selected: code === locale, onPress: () => choose(code) }))} />
    </>
  );
}

/** Sprachwahl als Feld in den Einstellungen. */
export function VeitLocaleSelect({ onChange }: Props) {
  const { locale, locales, label, choose } = useChoice(onChange);
  return locales.length < 2 ? null : <VeitSelect label={label} value={locale} onChange={choose} items={locales.map((code) => ({ value: code, label: localeName(code) }))} />;
}
