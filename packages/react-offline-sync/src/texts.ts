const syncTextsByLocale = {
  de: {
    open: 'Offene Änderungen',
    waiting: 'Noch zu senden: {n}',
    waitingHint: 'Auf diesem Gerät gespeichert. Gesendet wird, sobald eine Verbindung da ist.',
    decide: 'Zu klären: {n}',
    mine: 'Meine Fassung',
    theirs: 'Gespeichert',
    takeMine: 'Meine übernehmen',
    createAgain: 'Neu anlegen',
    deleteAnyway: 'Trotzdem löschen',
    discard: 'Meine verwerfen',
    changed: 'Inzwischen hat es jemand anderes geändert.',
    gone: 'Inzwischen hat es jemand anderes gelöscht.',
    lost: 'Du hast hier keinen Zugriff mehr. Die offenen Änderungen lassen sich nur noch herunterladen oder verwerfen.',
    download: 'Herunterladen',
  },
  en: {
    open: 'Open changes',
    waiting: 'Still to send: {n}',
    waitingHint: 'Saved on this device. They are sent as soon as there is a connection.',
    decide: 'To be decided: {n}',
    mine: 'My version',
    theirs: 'Saved',
    takeMine: 'Use mine',
    createAgain: 'Create again',
    deleteAnyway: 'Delete anyway',
    discard: 'Discard mine',
    changed: 'Somebody else has changed it meanwhile.',
    gone: 'Somebody else has deleted it meanwhile.',
    lost: 'You no longer have access here. The open changes can only be downloaded or discarded.',
    download: 'Download',
  },
};

export const syncTexts = (locale: string) => syncTextsByLocale[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];

const codes = {
  de: {
    'sync.id_not_reserved': 'Das konnte nicht angelegt werden. Lege es bitte noch einmal an.',
    'sync.failed': 'Diese Änderung konnte nicht gespeichert werden.',
  },
  en: {
    'sync.id_not_reserved': 'This could not be created. Please create it again.',
    'sync.failed': 'This change could not be saved.',
  },
};

/** Text zu den Codes von `@veit/offline-sync/server`; `undefined` für die der App. */
export const syncCodeText = (locale: string, code: string): string | undefined => (codes[locale.toLowerCase().startsWith('de') ? 'de' : 'en'] as Record<string, string>)[code];
