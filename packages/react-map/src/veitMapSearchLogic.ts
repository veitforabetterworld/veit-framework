/**
 * Reine Logik der Kartensuche (`VeitMapSearch`): Treffer aus Ortssuche und eigenen Objekten des Hosts in einer Liste,
 * Gruppen, Tastaturauswahl und Texte. Quelle: Plenivo `utils/mapSearchSuggestions.ts`, `hooks/useMapFloatingSearch.ts`.
 */
import { scoreTextMatch, searchTargetForResult, type VeitPlaceResult, type VeitSearchTarget } from '@veit/map/search';

/** Wartezeit nach dem Tippen, bevor die Ortssuche fragt. */
export const VEIT_MAP_SEARCH_DEBOUNCE_MS = 350;
/** Kürzere Suchbegriffe zeigen keine Liste. */
export const VEIT_MAP_SEARCH_MIN_QUERY = 2;
/** Höchstens so viele eigene Objekte (Gruppe `local`) vor den Orten. */
export const VEIT_MAP_SEARCH_LOCAL_LIMIT = 6;

/** Feste Gruppen; Hosts können eigene Gruppen-IDs nutzen (Beschriftung über `groupLabels`). */
export type VeitMapSearchGroup = 'local' | 'place' | (string & {});

/** Ein Eintrag der Trefferliste. */
export type VeitMapSearchHit<T = unknown> = {
  /** Eindeutig über alle Gruppen. */
  id: string;
  label: string;
  subtitle?: string;
  group: VeitMapSearchGroup;
  /** Herkunft: `local`, `photon`, `nominatim` oder ID eines Host-Anbieters. */
  source: string;
  /** Wohin die Karte springt; `null` = nicht bewegen (der Host entscheidet in `onSelect`). */
  target: VeitSearchTarget | null;
  /** Objekt des Hosts (Kartenelement, Pegel …) bzw. `data` des Anbieters. */
  data?: T;
  /** Treffer der Ortssuche, wenn er von dort kommt. */
  place?: VeitPlaceResult<T>;
};

/** Treffer der Ortssuche als Listeneintrag. Unbenannte Treffer bekommen `unnamed`. */
export function veitPlaceSearchHit<T>(result: VeitPlaceResult<T>, unnamed = ''): VeitMapSearchHit<T> {
  return {
    id: `${result.source}:${result.id}`,
    label: result.label || unnamed,
    subtitle: result.subtitle,
    group: 'place',
    source: result.source,
    target: searchTargetForResult(result),
    data: result.data,
    place: result,
  };
}

export type VeitLocalSearchOptions<T> = {
  name: (item: T) => string | null | undefined;
  description?: (item: T) => string | null | undefined;
  /** ID, Untertitel und Ziel des Treffers (Label ist der Name). */
  hit: (item: T) => { id: string; subtitle?: string; target: VeitSearchTarget | null };
  limit?: number;
};

/**
 * Eigene Objekte durchsuchen: Name beginnt mit der Eingabe > Name enthält sie > Beschreibung enthält sie, dann
 * kürzere Namen zuerst. Quelle: Plenivo `searchMapElements` (ohne Kartenelement-Typ).
 */
export function veitLocalSearch<T>(items: readonly T[], query: string, options: VeitLocalSearchOptions<T>): VeitMapSearchHit<T>[] {
  if (query.trim().length < VEIT_MAP_SEARCH_MIN_QUERY) return [];
  const scored: { item: T; score: number; name: string }[] = [];
  for (const item of items) {
    const name = (options.name(item) ?? '').trim();
    const score = scoreTextMatch(name, options.description?.(item), query);
    if (score > 0) scored.push({ item, score, name });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, options.limit ?? VEIT_MAP_SEARCH_LOCAL_LIMIT).map(({ item, name }) => {
    const h = options.hit(item);
    return { id: h.id, label: name, subtitle: h.subtitle, group: 'local', source: 'local', target: h.target, data: item };
  });
}

/** Listen hintereinander (eigene Objekte zuerst), gleiche IDs nur einmal. */
export function veitMergeSearchHits<T>(...lists: readonly (readonly VeitMapSearchHit<T>[])[]): VeitMapSearchHit<T>[] {
  const seen = new Set<string>();
  const out: VeitMapSearchHit<T>[] = [];
  for (const list of lists) {
    for (const hit of list) {
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      out.push(hit);
    }
  }
  return out;
}

export type VeitMapSearchSection<T> = { group: VeitMapSearchGroup; items: { hit: VeitMapSearchHit<T>; index: number }[] };

/** Abschnitte nach Gruppe in der Reihenfolge des ersten Auftretens; `index` ist die Stelle in der flachen Liste. */
export function veitSearchSections<T>(hits: readonly VeitMapSearchHit<T>[]): VeitMapSearchSection<T>[] {
  const sections: VeitMapSearchSection<T>[] = [];
  hits.forEach((hit, index) => {
    let section = sections.find((s) => s.group === hit.group);
    if (!section) {
      section = { group: hit.group, items: [] };
      sections.push(section);
    }
    section.items.push({ hit, index });
  });
  return sections;
}

/** Flache Reihenfolge, wie sie angezeigt wird (gruppiert). Die Tastatur folgt dieser Reihenfolge. */
export function veitSearchDisplayOrder<T>(hits: readonly VeitMapSearchHit<T>[]): VeitMapSearchHit<T>[] {
  return veitSearchSections(hits).flatMap((s) => s.items.map((i) => i.hit));
}

/** Aktive Zeile nach einer Taste; bleibt an den Enden stehen (kein Umlauf), `-1` ohne Treffer. */
export function veitSearchActiveIndex(current: number, count: number, key: string): number {
  if (count <= 0) return -1;
  switch (key) {
    case 'ArrowDown':
      return Math.min(current + 1, count - 1);
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return Math.min(current, count - 1);
  }
}

/** Enter wählt die aktive Zeile, sonst die erste. */
export function veitSearchEnterHit<T>(hits: readonly VeitMapSearchHit<T>[], active: number): VeitMapSearchHit<T> | null {
  return hits[active] ?? hits[0] ?? null;
}

/** Quellen, deren Daten von OpenStreetMap stammen (Pflicht-Hinweis unter der Liste). */
export const VEIT_OSM_SEARCH_SOURCES: readonly string[] = ['photon', 'nominatim', 'overpass', 'regions'];

export function veitSearchNeedsOsmAttribution(hits: readonly VeitMapSearchHit[]): boolean {
  return hits.some((h) => VEIT_OSM_SEARCH_SOURCES.includes(h.source));
}

export type VeitMapSearchTexts = {
  /** Knopf, der die Suche öffnet. */
  open: string;
  close: string;
  placeholder: string;
  loading: string;
  noResults: string;
  /** Ortssuche nicht erreichbar. */
  error: string;
  /** Pflicht-Hinweis bei OSM-Daten. */
  attribution: string;
  /** Gruppenüberschrift eigener Objekte. */
  groupLocal: string;
  /** Gruppenüberschrift der Ortssuche. */
  groupPlace: string;
  /** Untertitel eines Orts ohne eigenen Untertitel. */
  placeSource: string;
  /** Unbenannter Treffer (POI ohne Namen). */
  unnamed: string;
};

export const veitMapSearchTexts: Record<'de' | 'en', VeitMapSearchTexts> = {
  de: {
    open: 'Suche öffnen',
    close: 'Suche schließen',
    placeholder: 'Ort oder Adresse suchen',
    loading: 'Suche läuft …',
    noResults: 'Keine Treffer',
    error: 'Die Ortssuche ist gerade nicht erreichbar.',
    attribution: 'Daten © OpenStreetMap-Mitwirkende',
    groupLocal: 'Auf der Karte',
    groupPlace: 'Orte',
    placeSource: 'OpenStreetMap',
    unnamed: 'Ohne Namen',
  },
  en: {
    open: 'Open search',
    close: 'Close search',
    placeholder: 'Search place or address',
    loading: 'Searching …',
    noResults: 'No results',
    error: 'Place search is not available right now.',
    attribution: 'Data © OpenStreetMap contributors',
    groupLocal: 'On the map',
    groupPlace: 'Places',
    placeSource: 'OpenStreetMap',
    unnamed: 'Unnamed',
  },
};

export function veitMapSearchTextsFor(locale: string | undefined, overrides?: Partial<VeitMapSearchTexts>): VeitMapSearchTexts {
  const base = (locale ?? 'de').split('-')[0]?.toLowerCase() === 'de' ? veitMapSearchTexts.de : veitMapSearchTexts.en;
  return { ...base, ...overrides };
}
