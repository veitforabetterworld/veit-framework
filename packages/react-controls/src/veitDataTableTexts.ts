/** Texte der Spaltenköpfe (Sortieren, Filter). Teil von `VeitDataTableTexts`; früher Pflicht-Prop `labels`. */
export type VeitDataTableLabels = {
  sortColumn: string;
  filterColumn: string;
  filterPlaceholder: string;
  clearFilter: string;
  filterDateFrom: string;
  filterDateTo: string;
  filterNumberFrom: string;
  filterNumberTo: string;
  filterEmptyOnly: string;
};

/** Platzhalter: `{from}`, `{to}`, `{total}`, `{page}`, `{pages}` */
export type VeitDataTablePaginationLabels = {
  summary: string;
  prev: string;
  next: string;
  pageOf: string;
};

/** Alle Texte von `VeitDataTable` (Screenreader, Kopf, Auswahl, Kartenansicht, Paginierung). */
export type VeitDataTableTexts = VeitDataTableLabels & {
  loading: string;
  empty: string;
  /** Kopf-Checkbox. */
  selectAll: string;
  /** Checkbox je Zeile. */
  selectRow: string;
  /** `{count}` wird ersetzt. */
  selectedCount: string;
  clearSelection: string;
  /** Sortierauswahl der Kartenansicht. */
  sortBy: string;
  sortNone: string;
  sortAscending: string;
  sortDescending: string;
  /** Knopf, der in der Kartenansicht die Spaltenfilter zeigt. */
  filters: string;
  pagination: VeitDataTablePaginationLabels;
};

export type VeitDataTableLocale = 'de' | 'en';

export const veitDataTableTexts: Record<VeitDataTableLocale, VeitDataTableTexts> = {
  de: {
    sortColumn: 'Sortieren',
    filterColumn: 'Filtern',
    filterPlaceholder: 'Filter …',
    clearFilter: 'Filter löschen',
    filterDateFrom: 'Von',
    filterDateTo: 'Bis',
    filterNumberFrom: 'Von',
    filterNumberTo: 'Bis',
    filterEmptyOnly: 'Nur leere',
    loading: 'Lädt …',
    empty: 'Keine Einträge.',
    selectAll: 'Alle auswählen',
    selectRow: 'Auswählen',
    selectedCount: '{count} ausgewählt',
    clearSelection: 'Auswahl aufheben',
    sortBy: 'Sortieren nach',
    sortNone: 'Standard',
    sortAscending: 'Aufsteigend',
    sortDescending: 'Absteigend',
    filters: 'Filter',
    pagination: { summary: '{from}–{to} von {total}', prev: 'Zurück', next: 'Weiter', pageOf: 'Seite {page} von {pages}' },
  },
  en: {
    sortColumn: 'Sort',
    filterColumn: 'Filter',
    filterPlaceholder: 'Filter …',
    clearFilter: 'Clear filter',
    filterDateFrom: 'From',
    filterDateTo: 'To',
    filterNumberFrom: 'From',
    filterNumberTo: 'To',
    filterEmptyOnly: 'Empty only',
    loading: 'Loading …',
    empty: 'No entries.',
    selectAll: 'Select all',
    selectRow: 'Select',
    selectedCount: '{count} selected',
    clearSelection: 'Clear selection',
    sortBy: 'Sort by',
    sortNone: 'Default',
    sortAscending: 'Ascending',
    sortDescending: 'Descending',
    filters: 'Filters',
    pagination: { summary: '{from}–{to} of {total}', prev: 'Previous', next: 'Next', pageOf: 'Page {page} of {pages}' },
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; ohne Angabe Deutsch, unbekannt → Englisch. */
export function veitDataTableTextsFor(locale: string | undefined): VeitDataTableTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitDataTableTexts.de : veitDataTableTexts.en;
}
