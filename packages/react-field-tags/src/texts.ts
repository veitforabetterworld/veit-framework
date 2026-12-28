const veitTagTexts = {
  de: {
    add: 'Hinzufügen',
    change: 'Ändern',
    remove: '{name} entfernen',
    manage: 'Einträge verwalten',
    empty: 'Noch keine Einträge.',
    create: 'Eintrag anlegen',
    name: 'Name',
    color: 'Farbe',
    under: 'Gehört zu',
    top: 'Oberste Ebene',
    removeTitle: '„{name}“ löschen?',
    removeMessage: 'Unterpunkte werden mitgelöscht. Es gilt erst mit dem Speichern.',
  },
  en: {
    add: 'Add',
    change: 'Change',
    remove: 'Remove {name}',
    manage: 'Manage entries',
    empty: 'No entries yet.',
    create: 'Create an entry',
    name: 'Name',
    color: 'Colour',
    under: 'Belongs to',
    top: 'Top level',
    removeTitle: 'Delete “{name}”?',
    removeMessage: 'Entries below it are deleted too. It takes effect when you save.',
  },
};

export const tagTexts = (locale: string) => veitTagTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];
