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

/** Kompakt (Stufe 2/3) zeigt die Marke ihren Namen gekürzt, wenn neben dem Logo mindestens so viel Platz (px) frei ist. */
export const VEIT_HEADER_COMPACT_NAME_MIN_PX = 72;

/**
 * Auf Stufe 2 oder 3: Bleibt neben Logo, Mittelbereich, Icons und Hamburger noch `VEIT_HEADER_COMPACT_NAME_MIN_PX`
 * frei, zeigt die Marke ihren Namen gekürzt (`truncate`) statt nur für Screenreader. Die Stufe selbst ändert sich
 * dadurch nicht (gemessen wird weiter die Marke nur mit Logo).
 */
export function resolveVeitHeaderBarCompactName(w: VeitHeaderBarWidths, level: VeitHeaderBarLevel): boolean {
  if (level < 2) return false;
  const hasMenu = w.menu > 0;
  const hasActions = w.actionsLabeled > 0;
  const burger = hasMenu || (level >= 3 && hasActions) ? w.burger : 0;
  const row = [w.brandCompact, w.center, level >= 3 ? 0 : w.actionsIcon, w.pinnedIcon, burger];
  const present = row.filter((p) => p > 0).length;
  const used = row.reduce((sum, p) => sum + Math.max(0, p), 0) + w.gap * Math.max(0, present - 1);
  return w.available - used - w.gap >= VEIT_HEADER_COMPACT_NAME_MIN_PX;
}
