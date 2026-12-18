/**
 * Reine Logik des Kartendruck-Formulars (`VeitMapPrintForm`, `useVeitMapPrint`): Einstellungen, Seitenverhältnis,
 * Dateiname und Texte. Das PDF baut `@veit/map/print` (`buildMapPdf`). Quelle: der PDF-Teil von Plenivo
 * `components/map/MapExportDialog.tsx` und `lib/mapPdfExport.ts` (`mapPdfOptionsFromFormatChoice`).
 */
import { pageDimensionsMm, type VeitPrintFormat, type VeitPrintOrientation } from '@veit/map/print';

export type VeitMapPrintSettings = {
  /** `current_view`: Seite so groß wie die sichtbare Karte. */
  paper: VeitPrintFormat;
  orientation: VeitPrintOrientation;
  title: string;
  description: string;
  organization: string;
  author: string;
  /** Legendenkasten drucken (Zeilen liefert der Host). */
  legend: boolean;
};

export const VEIT_MAP_PRINT_DEFAULTS: VeitMapPrintSettings = {
  paper: 'a4',
  orientation: 'landscape',
  title: '',
  description: '',
  organization: '',
  author: '',
  legend: true,
};

/** Angebotene Papierformate, in dieser Reihenfolge. */
export const VEIT_MAP_PRINT_PAPERS: readonly VeitPrintFormat[] = ['a4', 'a3', 'current_view'];

/** Höchstlänge der Textfelder (wie Plenivo). */
export const VEIT_MAP_PRINT_FIELD_MAX = 200;

/** Startwerte: Standard, darüber was der Host vorgibt (z. B. Organisation und Autor aus dem Profil). */
export function veitMapPrintInitial(overrides?: Partial<VeitMapPrintSettings>): VeitMapPrintSettings {
  return { ...VEIT_MAP_PRINT_DEFAULTS, ...overrides };
}

/** Seitenverhältnis Breite/Höhe der gedruckten Karte; bei `current_view` das der Karte. */
export function veitMapPrintAspect(
  settings: Pick<VeitMapPrintSettings, 'paper' | 'orientation'>,
  viewportPx?: { width: number; height: number } | null,
): number {
  const { widthMm, heightMm } = pageDimensionsMm(settings.paper, settings.orientation, viewportPx);
  return widthMm / heightMm;
}

/** Ausrichtung ist nur bei festen Papierformaten wählbar. */
export function veitMapPrintHasOrientation(paper: VeitPrintFormat): boolean {
  return paper !== 'current_view';
}

/** Rahmen `[west, south, east, north]` als Ring `[lng, lat]` (gerade Kanten in Mercator, wie der Druckzuschnitt). */
export function veitBboxRing([west, south, east, north]: readonly [number, number, number, number]): [number, number][] {
  return [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
  ];
}

/** Titel ohne Ränder; leer → `fallback` (z. B. Name der Karte). */
export function veitMapPrintTitle(settings: Pick<VeitMapPrintSettings, 'title'>, fallback: string): string {
  return settings.title.trim() || fallback.trim();
}

export type VeitMapPrintFormTexts = {
  paper: string;
  paperA4: string;
  paperA3: string;
  paperCurrentView: string;
  paperCurrentViewHint: string;
  orientation: string;
  portrait: string;
  landscape: string;
  title: string;
  description: string;
  organization: string;
  author: string;
  legend: string;
  print: string;
  printing: string;
  error: string;
};

export const veitMapPrintFormTexts: Record<'de' | 'en', VeitMapPrintFormTexts> = {
  de: {
    paper: 'Format',
    paperA4: 'A4',
    paperA3: 'A3',
    paperCurrentView: 'Aktuelle Ansicht',
    paperCurrentViewHint: 'Die Seite ist so groß wie der sichtbare Kartenausschnitt.',
    orientation: 'Ausrichtung',
    portrait: 'Hochformat',
    landscape: 'Querformat',
    title: 'Titel',
    description: 'Beschreibung',
    organization: 'Organisation',
    author: 'Urheber',
    legend: 'Legende drucken',
    print: 'PDF erstellen',
    printing: 'PDF wird erstellt …',
    error: 'Das PDF konnte nicht erstellt werden.',
  },
  en: {
    paper: 'Format',
    paperA4: 'A4',
    paperA3: 'A3',
    paperCurrentView: 'Current view',
    paperCurrentViewHint: 'The page matches the visible map area.',
    orientation: 'Orientation',
    portrait: 'Portrait',
    landscape: 'Landscape',
    title: 'Title',
    description: 'Description',
    organization: 'Organization',
    author: 'Author',
    legend: 'Print legend',
    print: 'Create PDF',
    printing: 'Creating PDF …',
    error: 'The PDF could not be created.',
  },
};

export function veitMapPrintFormTextsFor(locale: string | undefined, overrides?: Partial<VeitMapPrintFormTexts>): VeitMapPrintFormTexts {
  const base = (locale ?? 'de').split('-')[0]?.toLowerCase() === 'de' ? veitMapPrintFormTexts.de : veitMapPrintFormTexts.en;
  return { ...base, ...overrides };
}
