/** Texte der Gruppen-Bausteine. Wie `veitHeaderTexts`: de/en im Paket, Hosts überschreiben einzelne Einträge über `texts`. */
export type VeitGroupsLocale = 'de' | 'en';

export type VeitGroupsTexts = {
  /** Überschrift von `VeitShareTarget`. */
  shareWith: string;
  private: string;
  privateHint: string;
  groups: string;
  /** Überschrift von `VeitGroupPicker`, wenn kein `label` gesetzt ist. */
  myGroups: string;
  search: string;
  clearSearch: string;
  /** `{count}` wird ersetzt. */
  selectedCount: string;
  noGroups: string;
  noMatch: string;
  /** Hinweis, solange bei „Gruppen“ noch keine gewählt ist. */
  chooseGroup: string;
  home: string;
  /** Knopf an einer gewählten Gruppe. */
  makeHome: string;
  /** aria-label des Knopfs; `{name}` wird ersetzt. */
  makeHomeFor: string;
  homeHint: string;
  /** Keine der gewählten Gruppen darf Heimatgruppe sein (dort nicht Admin). */
  homeRequired: string;
  manageHint: string;
  manageLink: string;
  /** Vorgelesen statt „…“ in gekürzten Pfaden. */
  pathOmitted: string;
};

export const veitGroupsTexts: Record<VeitGroupsLocale, VeitGroupsTexts> = {
  de: {
    shareWith: 'Teilen mit',
    private: 'Privat',
    privateHint: 'Nur du siehst und bearbeitest das.',
    groups: 'Gruppen',
    myGroups: 'Meine Gruppen',
    search: 'Gruppen suchen',
    clearSearch: 'Suche leeren',
    selectedCount: '{count} ausgewählt',
    noGroups: 'Du bist noch in keiner Gruppe.',
    noMatch: 'Keine Gruppe gefunden.',
    chooseGroup: 'Wähle mindestens eine Gruppe.',
    home: 'Heimatgruppe',
    makeHome: 'Als Heimatgruppe',
    makeHomeFor: '{name} als Heimatgruppe festlegen',
    homeHint: 'Die Admins der Heimatgruppe verwalten es; die anderen Gruppen benutzen es mit.',
    homeRequired: 'Heimatgruppe kann nur eine Gruppe sein, in der du Admin bist.',
    manageHint: 'Gruppen verwaltest du im Konto.',
    manageLink: 'Gruppen öffnen',
    pathOmitted: 'weitere Ebenen',
  },
  en: {
    shareWith: 'Share with',
    private: 'Private',
    privateHint: 'Only you can see and edit this.',
    groups: 'Groups',
    myGroups: 'My groups',
    search: 'Search groups',
    clearSearch: 'Clear search',
    selectedCount: '{count} selected',
    noGroups: 'You are not in any group yet.',
    noMatch: 'No group found.',
    chooseGroup: 'Choose at least one group.',
    home: 'Home group',
    makeHome: 'Make home group',
    makeHomeFor: 'Make {name} the home group',
    homeHint: 'Admins of the home group manage it; the other groups use it too.',
    homeRequired: 'Only a group where you are an admin can be the home group.',
    manageHint: 'You manage groups in your account.',
    manageLink: 'Open groups',
    pathOmitted: 'more levels',
  },
};

/** Texte für `locale` (ohne: Sprache des Dokuments), mit einzelnen Überschreibungen. */
export function veitGroupsTextsFor(locale: string | undefined, overrides?: Partial<VeitGroupsTexts>): VeitGroupsTexts {
  const resolved = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '');
  const short = (resolved || 'de').split('-')[0]?.toLowerCase();
  const base = short === 'de' ? veitGroupsTexts.de : veitGroupsTexts.en;
  return overrides ? { ...base, ...overrides } : base;
}

/** Ersetzt `{key}` in einem Text. */
export function veitGroupsFormat(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
}
