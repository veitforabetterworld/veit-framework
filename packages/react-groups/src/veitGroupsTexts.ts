export const veitGroupsTexts = {
  de: {
    shareWith: 'Teilen mit',
    private: 'Privat',
    privateHint: 'Nur du siehst und bearbeitest das.',
    groups: 'Gruppen',
    myGroups: 'Meine Gruppen',
    noGroups: 'Du bist noch in keiner Gruppe.',
    chooseGroup: 'Wähle mindestens eine Gruppe.',
    home: 'Heimatgruppe',
    makeHome: '{name} als Heimatgruppe festlegen',
    homeHint: 'Die Admins der Heimatgruppe verwalten es; die anderen Gruppen benutzen es mit.',
    homeRequired: 'Heimatgruppe kann nur eine Gruppe sein, in der du Admin bist.',
    manage: 'Gruppen im Konto verwalten',
  },
  en: {
    shareWith: 'Share with',
    private: 'Private',
    privateHint: 'Only you can see and edit this.',
    groups: 'Groups',
    myGroups: 'My groups',
    noGroups: 'You are not in any group yet.',
    chooseGroup: 'Choose at least one group.',
    home: 'Home group',
    makeHome: 'Make {name} the home group',
    homeHint: 'Admins of the home group manage it; the other groups use it too.',
    homeRequired: 'Only a group where you are an admin can be the home group.',
    manage: 'Manage groups in your account',
  },
};

export const veitGroupsTextsFor = (locale: string) => veitGroupsTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];
