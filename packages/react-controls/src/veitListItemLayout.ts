/** Reine Logik von `VeitListItem` (ohne DOM testbar). */
import { veitFitNeed } from './veitFit.js';

/** Bleibt neben `trailing` weniger Platz für Titel und Meta, rutscht `trailing` unter den Titel (`auto`). */
export const VEIT_LIST_ITEM_MIN_BODY_PX = 140;

export type VeitListItemTrailingPlacement = 'side' | 'below' | 'auto';

export type VeitListItemWidths = {
  /** Innenbreite der Zeile. */
  available: number;
  /** column-gap der Zeile. */
  gap: number;
  leading: number;
  trailing: number;
  actions: number;
};

/** Breite, die Titel und Meta neben `leading`, `trailing` und `actions` bleibt. */
export function veitListItemBodyWidth(w: VeitListItemWidths): number {
  const others = [w.leading, w.trailing, w.actions].filter((p) => p > 0);
  return w.available - veitFitNeed(others, w.gap) - (others.length > 0 ? w.gap : 0);
}

/** `side`, solange dem Titel neben `trailing` mindestens `VEIT_LIST_ITEM_MIN_BODY_PX` bleiben, sonst `below`. */
export function resolveVeitListItemTrailing(w: VeitListItemWidths): 'side' | 'below' {
  if (w.trailing <= 0) return 'side';
  return veitListItemBodyWidth(w) < VEIT_LIST_ITEM_MIN_BODY_PX ? 'below' : 'side';
}

/**
 * Teilt Code (Pfad, URL, Schlüssel) in Stücke, nach denen umbrochen werden darf: hinter jedem `/` (mehrere `/` am
 * Stück bleiben zusammen, z. B. `https://`).
 */
export function splitVeitCodeBreaks(code: string): string[] {
  const parts = code.match(/[^/]*\/+|[^/]+$/g);
  return parts == null ? [code] : parts;
}
