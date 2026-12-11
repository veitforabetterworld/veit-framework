/** Rechteck in Fensterkoordinaten; ein Punkt (Klickstelle) hat Breite und Höhe 0. */
export type VeitAnchorRect = { x: number; y: number; width: number; height: number };

/** Abstand des Popovers zum Anker und zum Fensterrand (px). Fest im Framework. */
export const VEIT_ANCHORED_GAP_PX = 8;

/**
 * Position eines Popovers am Anker: unter dem Anker, links bündig; reicht der Platz unten nicht, darüber; immer
 * ganz im Fenster (bei zu großem Popover oben bzw. links bündig mit Randabstand).
 */
export function resolveVeitAnchoredPosition(
  anchor: VeitAnchorRect,
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = VEIT_ANCHORED_GAP_PX,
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
