/**
 * Reine Logik von `VeitBoardColumns` (ohne DOM testbar): Darstellung je Containerstufe, aktive Spalte beim Wischen,
 * Texte. Maße (Spaltenbreite 19 rem, Streifen 44 px, Abstand) stehen als Tokens in `theme.css`.
 */
import type { VeitContainerStage } from './veitContainerStage.js';

/**
 * `pager`: eine Spalte je Bildschirm mit Spalten-Reitern (kompakt); `pair`: zwei Spalten nebeneinander (mittel);
 * `row`: feste Spaltenbreite, waagrecht scrollbar (breit). Eingeklappte Spalten gibt es nur in `pair` und `row`.
 */
export type VeitBoardColumnsMode = 'pager' | 'pair' | 'row';

export function veitBoardColumnsMode(stage: VeitContainerStage): VeitBoardColumnsMode {
  return stage === 'compact' ? 'pager' : stage === 'medium' ? 'pair' : 'row';
}

/** Ist die Spalte in dieser Darstellung eingeklappt (als Streifen)? Kompakt nie: dort wählen die Reiter. */
export function veitBoardColumnCollapsed(mode: VeitBoardColumnsMode, collapsed: boolean | undefined): boolean {
  return mode !== 'pager' && collapsed === true;
}

/**
 * Index der Spalte, deren linke Kante `scrollLeft` am nächsten liegt (Einrasten am Anfang der Spalte). `offsets` sind
 * die linken Kanten der Spalten im Scrollbereich (aufsteigend). `-1` ohne Spalten.
 */
export function veitBoardActiveIndex(scrollLeft: number, offsets: readonly number[]): number {
  let best = -1;
  let distance = Number.POSITIVE_INFINITY;
  offsets.forEach((left, index) => {
    const d = Math.abs(left - scrollLeft);
    if (d < distance) {
      best = index;
      distance = d;
    }
  });
  return best;
}

/** Texte von `VeitBoardColumns`. */
export type VeitBoardColumnsTexts = {
  /** aria-label der Spalten-Reiter und des Bereichs, wenn kein `ariaLabel` gesetzt ist. */
  columns: string;
  /** Knopf „Spalte einklappen“. */
  collapse: string;
  /** Streifen einer eingeklappten Spalte („Aufklappen“). */
  expand: string;
};

export type VeitBoardColumnsLocale = 'de' | 'en';

export const veitBoardColumnsTexts: Record<VeitBoardColumnsLocale, VeitBoardColumnsTexts> = {
  de: { columns: 'Spalten', collapse: 'Spalte einklappen', expand: 'Spalte aufklappen' },
  en: { columns: 'Columns', collapse: 'Collapse column', expand: 'Expand column' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch, ohne Angabe Deutsch. */
export function veitBoardColumnsTextsFor(locale: string | undefined): VeitBoardColumnsTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitBoardColumnsTexts.de : veitBoardColumnsTexts.en;
}
