/**
 * Reine Logik von `VeitToolbar` (ohne DOM testbar): Ausrichtung (senkrecht nur, wenn die Fläche hoch genug ist),
 * welche Werkzeuge sichtbar bleiben und welche nach `priority` in „Mehr“ wandern, Gruppen-Trenner und Tastatur.
 */
import { veitFitNeed, veitFits } from './veitFit.js';

export type VeitToolbarOrientation = 'horizontal' | 'vertical';

/** Senkrecht bleibt die Leiste nur, wenn mindestens so viele Werkzeuge (plus „Mehr“) übereinander passen. */
export const VEIT_TOOLBAR_VERTICAL_MIN_TOOLS = 3;

/** Was die Layout-Logik von einem Werkzeug braucht. */
export type VeitToolbarLayoutItem = {
  /** Werkzeuge mit gleicher `group` stehen zusammen; zwischen zwei Gruppen steht ein Trenner. */
  group?: string;
  /** Höher bleibt länger sichtbar (Standard 0); bei Gleichstand gewinnt das vordere. */
  priority?: number;
  /** Eingeschaltete Umschalter (z. B. das gewählte Zeichenwerkzeug) bleiben vor allen anderen sichtbar. */
  pressed?: boolean;
};

/** Gemessene Größen entlang der Hauptachse (waagrecht: Breiten, senkrecht: Höhen). */
export type VeitToolbarAxisSizes = {
  /** Ein Werkzeugknopf (alle gleich groß). */
  tool: number;
  /** Knopf „Mehr“. */
  more: number;
  /** Trenner zwischen zwei Gruppen, mit seinem Außenabstand. */
  separator: number;
};

export type VeitToolbarLayoutInput = {
  items: readonly VeitToolbarLayoutItem[];
  /** Gewünschte Ausrichtung (`orientation` bzw. aus `position`). */
  requested: VeitToolbarOrientation;
  /** Ausrichtung nicht wechseln (Leiste im Fluss: der Host hat ihr den Platz gegeben). */
  fixed?: boolean;
  /** Innenmaße des Platzes der Leiste. */
  box: { width: number; height: number };
  /** Rand und Innenabstand der Leiste selbst (beide Seiten zusammen), gleich in beiden Achsen. */
  chrome: number;
  /** Abstand zwischen zwei Teilen in der Leiste. */
  gap: number;
  horizontal: VeitToolbarAxisSizes;
  vertical: VeitToolbarAxisSizes;
};

export type VeitToolbarLayout = {
  orientation: VeitToolbarOrientation;
  /** Sichtbare Werkzeuge (Indizes, aufsteigend); `null` = alle passen, kein „Mehr“. */
  visible: number[] | null;
};

function groupKey(item: VeitToolbarLayoutItem | undefined): string {
  return item?.group ?? '';
}

/**
 * Teile einer Zeile aus den gezeigten Werkzeugen (Indizes aufsteigend): Knöpfe, Trenner bei jedem Gruppenwechsel und
 * optional „Mehr“ am Ende.
 */
export function veitToolbarParts(
  items: readonly VeitToolbarLayoutItem[],
  shown: readonly number[],
  sizes: VeitToolbarAxisSizes,
  withMore: boolean,
): number[] {
  const parts: number[] = [];
  let previous: string | null = null;
  for (const index of shown) {
    const key = groupKey(items[index]);
    if (previous != null && key !== previous) parts.push(sizes.separator);
    parts.push(sizes.tool);
    previous = key;
  }
  if (withMore) parts.push(sizes.more);
  return parts;
}

/**
 * Reihenfolge, in der Werkzeuge sichtbar bleiben: eingeschaltete Umschalter zuerst, dann `priority` absteigend, bei
 * Gleichstand die Reihenfolge der Items.
 */
export function veitToolbarPriorityOrder(items: readonly VeitToolbarLayoutItem[]): number[] {
  return items
    .map((item, index) => ({ index, pressed: item.pressed === true ? 1 : 0, priority: item.priority ?? 0 }))
    .sort((a, b) => b.pressed - a.pressed || b.priority - a.priority || a.index - b.index)
    .map((entry) => entry.index);
}

/**
 * Sichtbare Werkzeuge entlang einer Achse: `null`, wenn alle passen. Sonst so viele nach `veitToolbarPriorityOrder`, wie
 * neben „Mehr“ passen (beim ersten, das nicht mehr passt, ist Schluss: ein unwichtigeres Werkzeug steht nie sichtbar, während ein
 * wichtigeres im Menü liegt). Ergebnis in der Reihenfolge der Items.
 */
export function resolveVeitToolbarOverflow(
  items: readonly VeitToolbarLayoutItem[],
  sizes: VeitToolbarAxisSizes,
  gap: number,
  available: number,
): number[] | null {
  const all = items.map((_, index) => index);
  if (veitFits(veitToolbarParts(items, all, sizes, false), gap, available)) return null;
  const shown: number[] = [];
  for (const index of veitToolbarPriorityOrder(items)) {
    const next = [...shown, index].sort((a, b) => a - b);
    if (!veitFits(veitToolbarParts(items, next, sizes, true), gap, available)) break;
    shown.splice(0, shown.length, ...next);
  }
  return shown;
}

/**
 * Ausrichtung und Überlauf aus den Messwerten. Senkrecht nur, wenn die Höhe für
 * `VEIT_TOOLBAR_VERTICAL_MIN_TOOLS` Werkzeuge (bzw. alle, wenn es weniger sind) plus „Mehr“ reicht; sonst waagrecht
 * (außer mit `fixed`).
 */
export function resolveVeitToolbarLayout(input: VeitToolbarLayoutInput): VeitToolbarLayout {
  const { items, requested, box, chrome, gap } = input;
  let orientation: VeitToolbarOrientation = requested;
  if (requested === 'vertical' && !input.fixed) {
    const few = Math.min(items.length, VEIT_TOOLBAR_VERTICAL_MIN_TOOLS);
    const shown = Array.from({ length: few }, (_, i) => i);
    const need = veitFitNeed(veitToolbarParts(items, shown, input.vertical, items.length > few), gap) + chrome;
    if (!veitFits([need], 0, box.height)) orientation = 'horizontal';
  }
  const sizes = orientation === 'vertical' ? input.vertical : input.horizontal;
  const available = (orientation === 'vertical' ? box.height : box.width) - chrome;
  return { orientation, visible: resolveVeitToolbarOverflow(items, sizes, gap, available) };
}

/** Breite (bzw. Höhe) der ganzen Leiste ohne Überlauf, mit Rand: die Größe, die sie nach außen meldet. */
export function veitToolbarNaturalSize(items: readonly VeitToolbarLayoutItem[], sizes: VeitToolbarAxisSizes, gap: number, chrome: number): number {
  if (items.length === 0) return 0;
  return veitFitNeed(veitToolbarParts(items, items.map((_, i) => i), sizes, false), gap) + chrome;
}

/**
 * Ziel einer Taste in der Werkzeugleiste (Muster `toolbar`): Pfeile entlang der Ausrichtung mit Umlauf, Pos1, Ende.
 * `targets` sind die bedienbaren Knöpfe in Anzeigereihenfolge (Werkzeuge und „Mehr“). `null` für andere Tasten.
 */
export function veitToolbarKeyTarget(
  targets: readonly string[],
  current: string | null,
  key: string,
  orientation: VeitToolbarOrientation,
): string | null {
  if (targets.length === 0) return null;
  if (key === 'Home') return targets[0]!;
  if (key === 'End') return targets[targets.length - 1]!;
  const [back, forward] = orientation === 'vertical' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  const step = key === forward ? 1 : key === back ? -1 : 0;
  if (step === 0) return null;
  const index = current == null ? -1 : targets.indexOf(current);
  if (index < 0) return targets[step > 0 ? 0 : targets.length - 1]!;
  return targets[(index + step + targets.length) % targets.length]!;
}

/** Läufe gleicher Gruppe in einer Liste (für Trenner im Menü „Mehr“): `true` vor jedem Eintrag, der eine neue Gruppe beginnt. */
export function veitToolbarGroupBreaks(items: readonly VeitToolbarLayoutItem[]): boolean[] {
  return items.map((item, index) => index > 0 && groupKey(item) !== groupKey(items[index - 1]));
}
