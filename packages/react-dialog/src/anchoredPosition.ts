/** Rechteck in Fensterkoordinaten; ein Punkt (Klickstelle) hat Breite und Höhe 0. */
export type AnchorRect = { x: number; y: number; width: number; height: number };

/** Abstand des Popovers zum Anker und zum Fensterrand (px). Fest im Framework. */
export const POPUP_ANCHOR_GAP_PX = 8;

/**
 * Position eines Popovers am Anker: unter dem Anker, links bündig; reicht der Platz unten nicht, darüber; immer
 * ganz im Fenster (bei zu großem Popover oben bzw. links bündig mit Randabstand).
 */
export function resolveAnchoredPosition(
  anchor: AnchorRect,
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = POPUP_ANCHOR_GAP_PX,
): { left: number; top: number } {
  const maxLeft = viewport.width - panel.width - gap;
  const left = Math.max(gap, Math.min(anchor.x, maxLeft));

  const below = anchor.y + anchor.height + gap;
  const above = anchor.y - gap - panel.height;
  let top: number;
  if (below + panel.height <= viewport.height - gap) top = below;
  else if (above >= gap) top = above;
  else top = Math.max(gap, viewport.height - gap - panel.height);
  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Unter dieser Breite (px) des Fensters, in dem der Dialog liegt, erscheint ein Dialog als Sheet von unten:
 * `variant="responsive"` statt zentriert, ein Popover mit `anchor` statt am Element. Gleich
 * `VEIT_CONTAINER_STAGE_MEDIUM_PX` (Containerstufe „kompakt“ in `@veit/react-controls`); als eigene Konstante, weil
 * `@veit/react-dialog` nicht von `@veit/react-controls` abhängt (umgekehrt schon). Ein Test dort prüft die Gleichheit.
 */
export const POPUP_SHEET_BELOW_PX = 700;
/** Popover mit `anchor` wird unter derselben Grenze zum Sheet (`POPUP_SHEET_BELOW_PX`). */
/** Hysterese wie bei den Containerstufen: zurück zum Popover erst so weit (px) über der Grenze. */
export const POPUP_SHEET_HYSTERESIS_PX = 8;

/**
 * Popover oder Sheet? Kompakt (unter 700 px) Sheet. Mit `previous` gilt Hysterese wie bei den Containerstufen:
 * Zum Sheet (abwärts) erst, wenn die Breite mehr als 8 px unter der Grenze liegt.
 */
export function popupAsSheet(width: number, previous?: boolean | null): boolean {
  if (width >= POPUP_SHEET_BELOW_PX) return false;
  if (previous === false) return width < POPUP_SHEET_BELOW_PX - POPUP_SHEET_HYSTERESIS_PX;
  return true;
}
