/** Texte von `VeitHeaderBar` und `VeitMenuBar` (Screenreader und Tooltips). */
export type VeitHeaderTexts = {
  menuOpen: string;
  menuClose: string;
  /** aria-label der Navigation. */
  navigation: string;
  /** Knopf des Konto-Menüs (aria-label, mit dem Namen in Klammern). */
  accountMenu: string;
  /** Eintrag „Konto“ im Konto-Menü (bei `account.href`). */
  account: string;
  /** Eintrag „Abmelden“ im Konto-Menü (bei `account.onLogout`). */
  logout: string;
  /** Glocke (aria-label und Tooltip). */
  notifications: string;
  /** Zusatz bei ungelesenen Benachrichtigungen; `{count}` wird ersetzt. */
  notificationsUnread: string;
  /** Schließen-Knopf des Konto-Menüs als Sheet. */
  close: string;
};

export type VeitHeaderLocale = 'de' | 'en';

export const veitHeaderTexts: Record<VeitHeaderLocale, VeitHeaderTexts> = {
  de: {
    menuOpen: 'Menü öffnen',
    menuClose: 'Menü schließen',
    navigation: 'Hauptnavigation',
    accountMenu: 'Konto-Menü',
    account: 'Konto',
    logout: 'Abmelden',
    notifications: 'Benachrichtigungen',
    notificationsUnread: '{count} ungelesen',
    close: 'Schließen',
  },
  en: {
    menuOpen: 'Open menu',
    menuClose: 'Close menu',
    navigation: 'Main navigation',
    accountMenu: 'Account menu',
    account: 'Account',
    logout: 'Sign out',
    notifications: 'Notifications',
    notificationsUnread: '{count} unread',
    close: 'Close',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitHeaderTextsFor(locale: string | undefined): VeitHeaderTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitHeaderTexts.de : veitHeaderTexts.en;
}
