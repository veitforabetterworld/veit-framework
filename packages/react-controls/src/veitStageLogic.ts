import { VEIT_FIT_SLACK_PX } from './veitFit.js';

/**
 * Reine Logik von `VeitStage`: Overlay-Plätze messen und, wenn eine Zeile nicht passt, einzelne Plätze zu einem
 * Knopf zusammenklappen. Feste Werte (Grundregel 6).
 */

export type VeitStageSlot = 'topStart' | 'topCenter' | 'topEnd' | 'bottomStart' | 'bottomCenter' | 'bottomEnd';

export const VEIT_STAGE_TOP_ROW: readonly VeitStageSlot[] = ['topStart', 'topCenter', 'topEnd'];
export const VEIT_STAGE_BOTTOM_ROW: readonly VeitStageSlot[] = ['bottomStart', 'bottomCenter', 'bottomEnd'];
export const VEIT_STAGE_SLOTS: readonly VeitStageSlot[] = [...VEIT_STAGE_TOP_ROW, ...VEIT_STAGE_BOTTOM_ROW];

export type VeitStageRowPart = {
  slot: VeitStageSlot;
  /** Breite des ausgeklappten Inhalts (0 = Platz leer). */
  width: number;
  /** Breite als Knopf; nur Plätze mit `label` lassen sich zuklappen. */
  collapsedWidth: number;
  collapsible: boolean;
};

/**
 * Welche Plätze einer Zeile zum Knopf werden. Solange die Zeile (Inhalte plus `gap` zwischen ihnen) nicht in
 * `available` passt, klappt der Platz zu, der dabei am meisten Breite spart. Passt es auch mit allen zugeklappten
 * Plätzen nicht, bleiben sie zugeklappt (der Rest bricht um bzw. wird abgeschnitten).
 */
export function resolveVeitStageCollapsed(parts: readonly VeitStageRowPart[], available: number, gap: number): VeitStageSlot[] {
  const collapsed = new Set<VeitStageSlot>();
  const need = () => {
    const widths = parts
      .map((p) => (collapsed.has(p.slot) ? p.collapsedWidth : p.width))
      .filter((w) => w > 0);
    return widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * gap;
  };
  while (need() > available + VEIT_FIT_SLACK_PX) {
    let best: VeitStageRowPart | null = null;
    for (const p of parts) {
      if (!p.collapsible || p.width <= 0 || collapsed.has(p.slot)) continue;
      if (p.width - p.collapsedWidth <= 0) continue;
      if (best == null || p.width - p.collapsedWidth > best.width - best.collapsedWidth) best = p;
    }
    if (best == null) break;
    collapsed.add(best.slot);
  }
  return VEIT_STAGE_SLOTS.filter((s) => collapsed.has(s));
}

/** Texte von `VeitStage`. */
export type VeitStageTexts = {
  /** aria-label der Overlay-Gruppe. */
  overlays: string;
  /** Tooltip eines zugeklappten Platzes ohne eigenes `label`. */
  more: string;
  close: string;
};

export type VeitStageLocale = 'de' | 'en';

export const veitStageTexts: Record<VeitStageLocale, VeitStageTexts> = {
  de: { overlays: 'Bedienelemente der Ansicht', more: 'Mehr', close: 'Schließen' },
  en: { overlays: 'View controls', more: 'More', close: 'Close' },
};

export function veitStageTextsFor(locale: string | undefined): VeitStageTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitStageTexts.de : veitStageTexts.en;
}
