import type { VeitDataTableLabels, VeitDataTablePaginationLabels } from '@veit/react-controls';

export type VeitAdminLocale = 'de' | 'en';

/** Texte des Adminbereichs; `veitAdminTexts[locale]`, einzelne Texte überschreibt der Host mit `texts`. */
export type VeitAdminTexts = {
  /** aria-label der Navigation. */
  navLabel: string;
  loading: string;
  noAccessTitle: string;
  noAccessText: string;
  toHome: string;
  usersTitle: string;
  usersHint: string;
  usersEmpty: string;
  /** Link zur Konsole des zentralen Kontos. */
  manageRoles: string;
  colPerson: string;
  colEmail: string;
  colRoles: string;
  colLastLogin: string;
  colActions: string;
  never: string;
  you: string;
  noName: string;
  /** Konto ohne Verknüpfung mit dem zentralen Konto (Notfall-Login, Altbestand). */
  localAccount: string;
  deleteUser: string;
  deleteUserTitle: string;
  /** `{name}` wird ersetzt. */
  deleteUserText: string;
  delete: string;
  cancel: string;
  close: string;
  settingsTitle: string;
  /** Anzeigenamen bekannter Rollen; unbekannte erscheinen so, wie sie heißen. */
  roles: Record<string, string>;
  table: VeitDataTableLabels;
  pagination: VeitDataTablePaginationLabels;
};

export const veitAdminTexts: Record<VeitAdminLocale, VeitAdminTexts> = {
  de: {
    navLabel: 'Adminbereich',
    loading: 'Lädt …',
    noAccessTitle: 'Kein Zugriff',
    noAccessText: 'Dieser Bereich ist nur für Admins. Die Rolle vergibt ein Admin im zentralen Konto.',
    toHome: 'Zur Startseite',
    usersTitle: 'Benutzer',
    usersHint:
      'Alle Konten, die sich hier angemeldet haben. Name, Adresse und Rollen kommen bei jeder Anmeldung aus dem zentralen Konto und werden dort geändert.',
    usersEmpty: 'Noch keine Konten.',
    manageRoles: 'Rollen im Konto verwalten',
    colPerson: 'Person',
    colEmail: 'E-Mail',
    colRoles: 'Rollen',
    colLastLogin: 'Letzte Anmeldung',
    colActions: 'Aktionen',
    never: 'nie',
    you: 'Du',
    noName: 'Ohne Namen',
    localAccount: 'lokal',
    deleteUser: 'Konto löschen',
    deleteUserTitle: 'Konto löschen?',
    deleteUserText:
      'Das Konto von {name} und seine Daten in dieser App werden gelöscht. Meldet sich die Person wieder an, beginnt sie mit einem leeren Konto.',
    delete: 'Löschen',
    cancel: 'Abbrechen',
    close: 'Schließen',
    settingsTitle: 'Einstellungen',
    roles: { admin: 'Admin', user: 'Nutzer', member: 'Mitglied', org_admin: 'Org-Admin' },
    table: {
      sortColumn: 'Sortieren',
      filterColumn: 'Filtern',
      filterPlaceholder: 'Filter …',
      clearFilter: 'Filter löschen',
      filterDateFrom: 'Von',
      filterDateTo: 'Bis',
      filterNumberFrom: 'Von',
      filterNumberTo: 'Bis',
      filterEmptyOnly: 'Nur leere',
    },
    pagination: { summary: '{from}–{to} von {total}', prev: 'Zurück', next: 'Weiter', pageOf: 'Seite {page} von {pages}' },
  },
  en: {
    navLabel: 'Admin area',
    loading: 'Loading …',
    noAccessTitle: 'No access',
    noAccessText: 'This area is for admins only. An admin grants the role in the central account.',
    toHome: 'To the start page',
    usersTitle: 'Users',
    usersHint:
      'Every account that has signed in here. Name, address and roles come from the central account at each sign-in and are changed there.',
    usersEmpty: 'No accounts yet.',
    manageRoles: 'Manage roles in the account',
    colPerson: 'Person',
    colEmail: 'Email',
    colRoles: 'Roles',
    colLastLogin: 'Last sign-in',
    colActions: 'Actions',
    never: 'never',
    you: 'You',
    noName: 'No name',
    localAccount: 'local',
    deleteUser: 'Delete account',
    deleteUserTitle: 'Delete the account?',
    deleteUserText:
      'The account of {name} and its data in this app will be deleted. If the person signs in again, they start with an empty account.',
    delete: 'Delete',
    cancel: 'Cancel',
    close: 'Close',
    settingsTitle: 'Settings',
    roles: { admin: 'Admin', user: 'User', member: 'Member', org_admin: 'Org admin' },
    table: {
      sortColumn: 'Sort',
      filterColumn: 'Filter',
      filterPlaceholder: 'Filter …',
      clearFilter: 'Clear filter',
      filterDateFrom: 'From',
      filterDateTo: 'To',
      filterNumberFrom: 'From',
      filterNumberTo: 'To',
      filterEmptyOnly: 'Empty only',
    },
    pagination: { summary: '{from}–{to} of {total}', prev: 'Previous', next: 'Next', pageOf: 'Page {page} of {pages}' },
  },
};

/** `de-CH` → `de`, alles außer Englisch → Deutsch. */
export function veitAdminLocale(locale: string): VeitAdminLocale {
  return locale.toLowerCase().startsWith('en') ? 'en' : 'de';
}

/** Die Texte zur Sprache, mit den Überschreibungen des Hosts. */
export function resolveVeitAdminTexts(locale: string, texts?: Partial<VeitAdminTexts>): VeitAdminTexts {
  const base = veitAdminTexts[veitAdminLocale(locale)];
  return texts ? { ...base, ...texts, roles: { ...base.roles, ...texts.roles } } : base;
}
