import { resolveVeitFitLevel, veitFits } from './veitFit.js';

export { readInnerWidth, readRowGap } from './veitFit.js';

/**
 * Stufen der Kopfzeile, von viel zu wenig Platz:
 * - `0`: alles in der Leiste (Name, Menü, Aktionen mit Text)
 * - `1`: Menü im Hamburger
 * - `2`: zusätzlich nur das Logo und Aktionen nur als Icon
 * - `3`: zusätzlich die Aktionen im Hamburger (angeheftete bleiben stehen)
 */
export type VeitHeaderBarLevel = 0 | 1 | 2 | 3;

/** Gemessene Breiten in px; `0` heißt „gibt es nicht“. */
export type VeitHeaderBarWidths = {
  /** Innenbreite der Leiste ohne Padding. */
  available: number;
  /** Abstand zwischen den Bereichen (column-gap). */
  gap: number;
  brandFull: number;
  brandCompact: number;
  /** Menü in einer Zeile. */
  menu: number;
  /** Mindestbreite des Mittelbereichs (z. B. Suchfeld). */
  center: number;
  actionsLabeled: number;
  actionsIcon: number;
  pinnedLabeled: number;
  pinnedIcon: number;
  burger: number;
};

/** Kleinste Stufe, bei der alles in eine Zeile passt; sonst `3`. Spezialfall von `resolveVeitFitLevel`. */
export function resolveVeitHeaderBarLevel(w: VeitHeaderBarWidths): VeitHeaderBarLevel {
  const hasMenu = w.menu > 0;
  const hasActions = w.actionsLabeled > 0;
  const level = resolveVeitFitLevel(
    [
      [w.brandFull, w.menu, w.center, w.actionsLabeled, w.pinnedLabeled],
      hasMenu && [w.brandFull, w.center, w.actionsLabeled, w.pinnedLabeled, w.burger],
      [w.brandCompact, w.center, w.actionsIcon, w.pinnedIcon, hasMenu ? w.burger : 0],
    ],
    w.available,
    w.gap,
  );
  if (level >= 0) return level as VeitHeaderBarLevel;
  return hasActions || hasMenu ? 3 : 2;
}

/** Auf Stufe 0: ist auch noch Platz für den Zusatz hinter dem Namen (`brandRoomy`, Breite mit Zusatz)? */
export function resolveVeitHeaderBarRoomy(w: VeitHeaderBarWidths, brandRoomy: number): boolean {
  if (brandRoomy <= w.brandFull) return false;
  return veitFits([brandRoomy, w.menu, w.center, w.actionsLabeled, w.pinnedLabeled], w.gap, w.available);
}

/** Stufe einer alleinstehenden Menüleiste: passt sie, bleibt sie offen, sonst Hamburger. */
export function resolveVeitMenuBarCollapsed(natural: number, available: number): boolean {
  return !veitFits([natural], 0, available);
}
