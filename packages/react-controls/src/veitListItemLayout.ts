/** Reine Logik von `VeitListItem` (ohne DOM testbar). */
import { veitFitNeed } from './veitFit.js';

/** Bleibt neben `trailing` weniger Platz für Titel und Meta, rutscht `trailing` unter den Titel (`auto`). */
export const VEIT_LIST_ITEM_MIN_BODY_PX = 140;

/**
 * Schmales `trailing` (Chevron, einzelnes Icon) bleibt immer rechts: darunter gewönne der Titel kaum Platz, die Zeile
 * würde nur höher.
 */
export const VEIT_LIST_ITEM_SMALL_TRAILING_PX = 32;

export type VeitListItemTrailingPlacement = 'side' | 'below' | 'auto';

/** Abstand zwischen Titel und `badge` in der Titelzeile (px, `gap-x-2`). */
export const VEIT_LIST_ITEM_BADGE_GAP_PX = 8;

export type VeitListItemWidths = {
  /** Innenbreite der Zeile. */
  available: number;
  /** column-gap der Zeile. */
  gap: number;
  leading: number;
  trailing: number;
  actions: number;
  /** Breite des `badge` in der Titelzeile (`0`/fehlt = keins). */
  badge?: number;
};

/** Mindestbreite für Titel und Meta: `VEIT_LIST_ITEM_MIN_BODY_PX`, mit `badge` zusätzlich dessen Breite und Abstand. */
export function veitListItemMinBody(badge = 0): number {
  return VEIT_LIST_ITEM_MIN_BODY_PX + (badge > 0 ? badge + VEIT_LIST_ITEM_BADGE_GAP_PX : 0);
}

/** Breite, die Titel und Meta neben `leading`, `trailing` und `actions` bleibt. */
export function veitListItemBodyWidth(w: VeitListItemWidths): number {
  const others = [w.leading, w.trailing, w.actions].filter((p) => p > 0);
  return w.available - veitFitNeed(others, w.gap) - (others.length > 0 ? w.gap : 0);
}

/**
 * `side`, solange dem Titel neben `trailing` mindestens `VEIT_LIST_ITEM_MIN_BODY_PX` bleiben (mit `badge` zusätzlich
 * dessen Breite, damit Titel und Badge nebeneinander Platz haben), sonst `below`. Schmales `trailing`
 * (≤ `VEIT_LIST_ITEM_SMALL_TRAILING_PX`) bleibt immer rechts.
 */
export function resolveVeitListItemTrailing(w: VeitListItemWidths): 'side' | 'below' {
  if (w.trailing <= 0 || w.trailing <= VEIT_LIST_ITEM_SMALL_TRAILING_PX) return 'side';
  return veitListItemBodyWidth(w) < veitListItemMinBody(w.badge) ? 'below' : 'side';
}

/**
 * Teilt Code (Pfad, URL, Schlüssel) in Stücke, nach denen umbrochen werden darf: hinter jedem `/` (mehrere `/` am
 * Stück bleiben zusammen, z. B. `https://`).
 */
export function splitVeitCodeBreaks(code: string): string[] {
  const parts = code.match(/[^/]*\/+|[^/]+$/g);
  return parts == null ? [code] : parts;
}
