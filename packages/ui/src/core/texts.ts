/** Texte der Bausteine. Apps nehmen sie nicht in ihren Katalog auf. */
export type VeitUiTexts = {
  close: string;
  cancel: string;
  back: string;
  save: string;
  delete: string;
  more: string;
  search: string;
  clear: string;
  loading: string;
  noResults: string;
  showPassword: string;
  hidePassword: string;
  expand: string;
  collapse: string;
  retry: string;
  copy: string;
  copied: string;
  copyFailed: string;
  share: string;
  hexColor: string;
  move: string;
  moveUp: string;
  moveDown: string;
  unsavedTitle: string;
  unsavedMessage: string;
  unsavedKeep: string;
  unsavedDiscard: string;
  appearance: string;
  system: string;
  light: string;
  dark: string;
  ascending: string;
  descending: string;
  sort: string;
  filter: string;
  resetFilters: string;
  removeFilter: string;
  showMore: string;
  selectAll: string;
  endSelection: string;
  previous: string;
  next: string;
  today: string;
  add: string;
  moveLeft: string;
  moveRight: string;
  done: string;
  apply: string;
  handwriting: string;
  undoStroke: string;
};

export const veitUiTexts: Record<'de' | 'en', VeitUiTexts> = {
  de: {
    close: 'Schließen',
    cancel: 'Abbrechen',
    back: 'Zurück',
    save: 'Speichern',
    delete: 'Löschen',
    more: 'Mehr',
    search: 'Suchen',
    clear: 'Leeren',
    loading: 'Lädt…',
    noResults: 'Nichts gefunden',
    showPassword: 'Passwort anzeigen',
    hidePassword: 'Passwort verbergen',
    expand: 'Aufklappen',
    collapse: 'Einklappen',
    retry: 'Erneut versuchen',
    copy: 'Kopieren',
    copied: 'Kopiert',
    copyFailed: 'Kopieren ging nicht.',
    share: 'Teilen',
    hexColor: 'Eigene Farbe',
    move: 'Verschieben',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    unsavedTitle: 'Änderungen verwerfen?',
    unsavedMessage: 'Du hast ungespeicherte Änderungen.',
    unsavedKeep: 'Weiter bearbeiten',
    unsavedDiscard: 'Verwerfen',
    appearance: 'Darstellung',
    system: 'System',
    light: 'Hell',
    dark: 'Dunkel',
    ascending: 'Aufsteigend',
    descending: 'Absteigend',
    sort: 'Sortieren',
    filter: 'Filter',
    resetFilters: 'Filter zurücksetzen',
    removeFilter: 'Filter entfernen',
    showMore: 'Mehr anzeigen',
    selectAll: 'Alle auswählen',
    endSelection: 'Auswahl beenden',
    previous: 'Zurückblättern',
    next: 'Weiterblättern',
    today: 'Heute',
    add: 'Hinzufügen',
    moveLeft: 'Nach links',
    moveRight: 'Nach rechts',
    done: 'Fertig',
    apply: 'Übernehmen',
    handwriting: 'Mit Stift schreiben',
    undoStroke: 'Letzten Strich zurücknehmen',
  },
  en: {
    close: 'Close',
    cancel: 'Cancel',
    back: 'Back',
    save: 'Save',
    delete: 'Delete',
    more: 'More',
    search: 'Search',
    clear: 'Clear',
    loading: 'Loading…',
    noResults: 'Nothing found',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    expand: 'Expand',
    collapse: 'Collapse',
    retry: 'Try again',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copying did not work.',
    share: 'Share',
    hexColor: 'Custom colour',
    move: 'Move',
    moveUp: 'Move up',
    moveDown: 'Move down',
    unsavedTitle: 'Discard changes?',
    unsavedMessage: 'You have unsaved changes.',
    unsavedKeep: 'Keep editing',
    unsavedDiscard: 'Discard',
    appearance: 'Appearance',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    ascending: 'Ascending',
    descending: 'Descending',
    sort: 'Sort',
    filter: 'Filters',
    resetFilters: 'Reset filters',
    removeFilter: 'Remove filter',
    showMore: 'Show more',
    selectAll: 'Select all',
    endSelection: 'End selection',
    previous: 'Previous',
    next: 'Next',
    today: 'Today',
    add: 'Add',
    moveLeft: 'Move left',
    moveRight: 'Move right',
    done: 'Done',
    apply: 'Apply',
    handwriting: 'Write with a pen',
    undoStroke: 'Undo last stroke',
  },
};
