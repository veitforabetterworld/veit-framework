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

function need(parts: number[], gap: number): number {
  const present = parts.filter((p) => p > 0);
  return present.reduce((sum, p) => sum + p, 0) + gap * Math.max(0, present.length - 1);
}

/** Kleinste Stufe, bei der alles in eine Zeile passt; sonst `3`. */
export function resolveVeitHeaderBarLevel(w: VeitHeaderBarWidths): VeitHeaderBarLevel {
  const hasMenu = w.menu > 0;
  const hasActions = w.actionsLabeled > 0;
  const fits = (parts: number[]) => need(parts, w.gap) <= w.available + 0.5;
  if (fits([w.brandFull, w.menu, w.center, w.actionsLabeled, w.pinnedLabeled])) return 0;
  if (hasMenu && fits([w.brandFull, w.center, w.actionsLabeled, w.pinnedLabeled, w.burger])) return 1;
  if (fits([w.brandCompact, w.center, w.actionsIcon, w.pinnedIcon, hasMenu ? w.burger : 0])) return 2;
  return hasActions || hasMenu ? 3 : 2;
}

/** Auf Stufe 0: ist auch noch Platz für den Zusatz hinter dem Namen (`brandRoomy`, Breite mit Zusatz)? */
export function resolveVeitHeaderBarRoomy(w: VeitHeaderBarWidths, brandRoomy: number): boolean {
  if (brandRoomy <= w.brandFull) return false;
  return need([brandRoomy, w.menu, w.center, w.actionsLabeled, w.pinnedLabeled], w.gap) <= w.available + 0.5;
}

/** Stufe einer alleinstehenden Menüleiste: passt sie, bleibt sie offen, sonst Hamburger. */
export function resolveVeitMenuBarCollapsed(natural: number, available: number): boolean {
  return natural > available + 0.5;
}

/** Breite des Gaps einer Flex-Zeile in px. */
export function readRowGap(el: HTMLElement): number {
  const style = getComputedStyle(el);
  return Number.parseFloat(style.columnGap || style.gap || '0') || 0;
}

/** Innenbreite ohne Padding. */
export function readInnerWidth(el: HTMLElement): number {
  const style = getComputedStyle(el);
  return el.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
}
