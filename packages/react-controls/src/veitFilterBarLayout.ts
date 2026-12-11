/**
 * Reine Logik von `VeitSearchInput`, `VeitFilterBar` und `VeitPageActionBar` (ohne DOM testbar): Stufen der
 * Passt-Messung, Texte de/en, Klassen.
 */
import { resolveVeitFitLevel, veitFits, type VeitFitMeasurement } from './veitFit.js';
import { VEIT_CONTAINER_STAGE_MEDIUM_PX } from './veitContainerStage.js';

// --- VeitSearchInput -------------------------------------------------------------------------------------------------

/**
 * Klassen des Suchfelds (`input` aus `theme.css`, Platz für die Lupe links). Früher nur in `@veit/react-dialog`; dort
 * bleibt eine gleiche Kopie für `VeitSearchPickerPanel` (kein Paket-Kreis), ein Test prüft die Gleichheit.
 */
export function veitSearchInputClass(showIcon = true): string {
  return `input w-full text-sm${showIcon ? ' pl-8' : ''}`;
}

// --- VeitFilterBar ---------------------------------------------------------------------------------------------------

/** Gemessene Teile der Filterleiste (Messkopien). Fehlt ein Teil, ist seine Breite `0`. */
export const VEIT_FILTER_BAR_PARTS = [
  'search',
  'chips',
  'filters',
  'sort',
  'period',
  'count',
  'trailing',
  'reset',
  'filterButton',
] as const;

export type VeitFilterBarPart = (typeof VEIT_FILTER_BAR_PARTS)[number];

/**
 * Stufen der Filterleiste, von breit nach schmal:
 * - `inline`: alles in einer Zeile (Suche, Chips, Filter, Sortierung, Zeitraum, Trefferzahl, `trailing`).
 * - `split`: Zeile 1 Suche, Sortierung, „Filter (n)“, Zeitraum, Trefferzahl, `trailing`; Chips als wischbare Zeile
 *   darunter; Filter im Sheet.
 * - `stacked`: Zeile 1 Suche, Sortierung, „Filter (n)“, `trailing`; Zeitraum in eigener Zeile; Trefferzahl neben den
 *   aktiven Filtern.
 * - `minimal`: wie `stacked`, aber die Sortierung wandert mit ins Sheet (nur wenn es Filter gibt).
 */
export type VeitFilterBarLevel = 'inline' | 'split' | 'stacked' | 'minimal';

export const VEIT_FILTER_BAR_LEVELS: readonly VeitFilterBarLevel[] = ['inline', 'split', 'stacked', 'minimal'];

/**
 * Erste Stufe, in der Zeile 1 passt. Die Suche zählt mit ihrer Mindestbreite (Messkopie `w-48`), sie wächst in den
 * Rest. `minimal` gibt es nur mit Filtern (sonst hätte das Sheet nur die Sortierung); ohne passende Stufe gilt die
 * schmalste, dort schrumpft die Suche.
 */
export function resolveVeitFilterBarLevel(
  { parts: p, gap, available }: VeitFitMeasurement<VeitFilterBarPart>,
  options: { filtersInSheet?: boolean } = {},
): VeitFilterBarLevel {
  const hasFilters = p.filters > 0;
  const levels = [
    // `filtersInSheet` (Filter, die nicht in eine Zeile gehören, z. B. Spaltenfilter von `VeitDataTable`): nie `inline`.
    options.filtersInSheet && hasFilters ? null : [p.search, p.chips, p.filters, p.sort, p.period, p.count, p.trailing, p.reset],
    [p.search, p.sort, p.filterButton, p.period, p.count, p.trailing],
    [p.search, p.sort, p.filterButton, p.trailing],
    hasFilters ? [p.search, p.filterButton, p.trailing] : null,
  ];
  const index = resolveVeitFitLevel(levels, available, gap);
  if (index >= 0) return VEIT_FILTER_BAR_LEVELS[index]!;
  return hasFilters ? 'minimal' : 'stacked';
}

/** Steht in dieser Stufe der Knopf „Filter (n)“ (mit Sheet)? Nur mit Filtern, bzw. in `minimal` für die Sortierung. */
export function veitFilterBarHasSheet(level: VeitFilterBarLevel, has: { filters: boolean; sort: boolean }): boolean {
  if (level === 'inline') return false;
  return has.filters || (level === 'minimal' && has.sort);
}

/** Beschriftung des Filterknopfs: „Filter“ bzw. „Filter (2)“. */
export function veitFilterBarButtonLabel(texts: Pick<VeitFilterBarTexts, 'filters' | 'filtersWithCount'>, count: number | undefined): string {
  return count != null && count > 0 ? texts.filtersWithCount.replace('{count}', String(count)) : texts.filters;
}

export type VeitFilterBarTexts = {
  /** aria-label und Platzhalter des Suchfelds, wenn `search` keinen nennt. */
  search: string;
  /** Leeren-Knopf im Suchfeld. */
  clearSearch: string;
  /** Knopf und Titel des Sheets. */
  filters: string;
  /** Knopf mit Zahl aktiver Filter, `{count}` wird ersetzt. */
  filtersWithCount: string;
  /** aria-label der Sortierauswahl und Beschriftung im Sheet. */
  sort: string;
  /** Alle Filter zurücksetzen (`onReset`). */
  reset: string;
  /** Entfernen eines aktiven Filters, `{label}` wird ersetzt. */
  removeFilter: string;
  /** aria-label der Liste aktiver Filter. */
  activeFilters: string;
  /** Sheet schließen (Fuß). */
  done: string;
  /** Sheet schließen (X). */
  close: string;
  /** Zeitraum: zurück, Heute, weiter, Zeitraum wählen (`onPick`). */
  prevPeriod: string;
  today: string;
  nextPeriod: string;
  pickPeriod: string;
  /** aria-label der ganzen Leiste. */
  bar: string;
};

export type VeitFilterBarLocale = 'de' | 'en';

export const veitFilterBarTexts: Record<VeitFilterBarLocale, VeitFilterBarTexts> = {
  de: {
    search: 'Suchen',
    clearSearch: 'Suche leeren',
    filters: 'Filter',
    filtersWithCount: 'Filter ({count})',
    sort: 'Sortieren',
    reset: 'Zurücksetzen',
    removeFilter: 'Filter entfernen: {label}',
    activeFilters: 'Aktive Filter',
    done: 'Fertig',
    close: 'Schließen',
    prevPeriod: 'Vorheriger Zeitraum',
    today: 'Heute',
    nextPeriod: 'Nächster Zeitraum',
    pickPeriod: 'Zeitraum wählen',
    bar: 'Suche und Filter',
  },
  en: {
    search: 'Search',
    clearSearch: 'Clear search',
    filters: 'Filters',
    filtersWithCount: 'Filters ({count})',
    sort: 'Sort',
    reset: 'Reset',
    removeFilter: 'Remove filter: {label}',
    activeFilters: 'Active filters',
    done: 'Done',
    close: 'Close',
    prevPeriod: 'Previous period',
    today: 'Today',
    nextPeriod: 'Next period',
    pickPeriod: 'Choose period',
    bar: 'Search and filters',
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; ohne Angabe Deutsch, unbekannt → Englisch. */
export function veitFilterBarTextsFor(locale: string | undefined): VeitFilterBarTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitFilterBarTexts.de : veitFilterBarTexts.en;
}

// --- VeitPageActionBar -----------------------------------------------------------------------------------------------

export const VEIT_PAGE_ACTION_BAR_PARTS = ['backLabeled', 'backIcon', 'secondary', 'primary'] as const;
export type VeitPageActionBarPart = (typeof VEIT_PAGE_ACTION_BAR_PARTS)[number];

export type VeitPageActionBarLayout = {
  /** Kompakter Container (< 700 px): „Zurück“ nur als Pfeil, `align="stretch"` in voller Breite. */
  compact: boolean;
  /** `secondary` passt nicht neben Zurück und `primary`: eigene Zeile darüber. */
  wrap: boolean;
};

/**
 * Anordnung der Aktionsleiste. Kompakt ist sie unter der Grenze `kompakt` der Containerstufen; dann zählt der Pfeil,
 * sonst der Knopf mit Text. Passen Zurück, `secondary` und `primary` nicht in eine Zeile, steht `secondary` darüber.
 */
export function resolveVeitPageActionBarLayout({ parts: p, gap, available }: VeitFitMeasurement<VeitPageActionBarPart>): VeitPageActionBarLayout {
  const compact = available > 0 && available < VEIT_CONTAINER_STAGE_MEDIUM_PX;
  const back = compact ? p.backIcon : p.backLabeled;
  return { compact, wrap: p.secondary > 0 && !veitFits([back, p.secondary, p.primary], gap, available) };
}

export type VeitPageActionBarTexts = {
  /** Zurück-Knopf, wenn `back.label` fehlt; auch aria-label des Pfeils. */
  back: string;
  /** aria-label der Leiste. */
  bar: string;
};

export const veitPageActionBarTexts: Record<VeitFilterBarLocale, VeitPageActionBarTexts> = {
  de: { back: 'Zurück', bar: 'Aktionen' },
  en: { back: 'Back', bar: 'Actions' },
};

export function veitPageActionBarTextsFor(locale: string | undefined): VeitPageActionBarTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitPageActionBarTexts.de : veitPageActionBarTexts.en;
}
