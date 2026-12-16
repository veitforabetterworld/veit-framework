/**
 * Reine Logik von `VeitSplitView` (Liste + Detail, Komponentenplan Nr. 16), ohne React und ohne DOM; geprüft in
 * `veitSplitViewLogic.test.ts`. Die Spalten folgen aus Mindestbreiten (Grundregel 1), nicht aus den Containerstufen.
 * Alle Maße sind fest (Grundregel 6) und stehen gleich als Tokens `--veit-split-*` in `theme.css`.
 */

/** Liste: mindestens so breit (px) … */
export const VEIT_SPLIT_LIST_MIN_PX = 260;
/** … höchstens so breit (px); dazwischen ein Viertel des Containers. */
export const VEIT_SPLIT_LIST_MAX_PX = 360;
/** Anteil der Liste an der Breite (zwischen Mindest- und Höchstbreite). */
export const VEIT_SPLIT_LIST_SHARE = 0.25;
/**
 * Detail: mindestens so breit (px), sonst nur eine Spalte. 440 statt der 480 aus dem Plan, damit ein Tablet (768 px
 * mit 24 px Seitenrand, Inhalt 720 px) wie im Zielbild Liste und Detail nebeneinander zeigt.
 */
export const VEIT_SPLIT_DETAIL_MIN_PX = 440;
/** Abstand zwischen Liste und Detail (px, `gap-4`). */
export const VEIT_SPLIT_GAP_PX = 16;
/** Ab dieser Containerbreite (px) stehen Liste und Detail nebeneinander. */
export const VEIT_SPLIT_TWO_COLUMN_PX = VEIT_SPLIT_LIST_MIN_PX + VEIT_SPLIT_GAP_PX + VEIT_SPLIT_DETAIL_MIN_PX;
/**
 * Kompakt: Wischen nach rechts geht nur vom linken Rand aus zurück (px ab dem Rand des Details). So bleiben
 * waagrechte Gesten im Inhalt (Regler, Karussell) frei.
 */
export const VEIT_SPLIT_EDGE_SWIPE_PX = 32;

/** Breite der Liste (px) bei zwei Spalten; entspricht `clamp(min, 25 %, max)` in `theme.css`. */
export function veitSplitListWidth(width: number): number {
  return Math.min(VEIT_SPLIT_LIST_MAX_PX, Math.max(VEIT_SPLIT_LIST_MIN_PX, Math.round(width * VEIT_SPLIT_LIST_SHARE)));
}

/** Darstellung des Details auf schmalem Container: eigene Seite (Route) oder Sheet über der Liste. */
export type VeitSplitNarrowDetail = 'page' | 'sheet';

/** Was sichtbar ist. `sheet`: Detail liegt als Dialog über der Liste. */
export type VeitSplitViewLayout =
  | { kind: 'split' }
  | { kind: 'list' }
  | { kind: 'detail' }
  | { kind: 'sheet' };

/**
 * Anordnung für eine Containerbreite und Auswahl. Zwei Spalten, sobald Liste (mindestens 260 px) und Detail
 * (mindestens 440 px) nebeneinander passen; dann zeigt das Detail ohne Auswahl den Leerzustand. Sonst nur die Liste,
 * mit Auswahl das Detail als eigene Seite (`page`) oder als Sheet über der Liste (`sheet`).
 *
 * `twoColumn` kommt aus der Messung (`useVeitWidthAtLeast(VEIT_SPLIT_TWO_COLUMN_PX)`, mit Hysterese); die Breite
 * der Liste rechnet das CSS (`grid-cols-veit-split`, wie {@link veitSplitListWidth}).
 */
export function resolveVeitSplitViewLayout({
  twoColumn,
  selected,
  narrowDetail,
}: {
  twoColumn: boolean;
  selected: boolean;
  narrowDetail: VeitSplitNarrowDetail;
}): VeitSplitViewLayout {
  if (twoColumn) return { kind: 'split' };
  if (!selected) return { kind: 'list' };
  return narrowDetail === 'sheet' ? { kind: 'sheet' } : { kind: 'detail' };
}

/** Beginnt ein Wisch so nah am linken Rand, dass er „Zurück“ bedeutet? */
export function veitSplitEdgeSwipe(pointerX: number, areaLeft: number): boolean {
  return pointerX - areaLeft <= VEIT_SPLIT_EDGE_SWIPE_PX;
}
