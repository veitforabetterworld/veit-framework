/**
 * Reine Logik der Passt-Messung (`useVeitFit`): Ein Baustein misst seine Teile in jeder Stufe (unsichtbare
 * Messkopien) und nimmt die erste Stufe, in der alles in eine Zeile passt. Ohne DOM testbar.
 */

/** Rundungsreserve: gemessene Breiten sind gerundet bzw. gebrochen. */
export const VEIT_FIT_SLACK_PX = 0.5;

/** Gemessene Werte einer Leiste: Innenbreite, Abstand zwischen den Teilen und die Breite jedes Teils (`0` = fehlt). */
export type VeitFitMeasurement<P extends string = string> = {
  /** Innenbreite des Containers ohne Padding. */
  available: number;
  /** Abstand zwischen den Teilen (column-gap des Containers). */
  gap: number;
  parts: Record<P, number>;
};

/**
 * Eine Stufe als Liste der Teilbreiten, die in ihr nebeneinanderstehen. `null`/`false` heißt: Stufe gibt es hier
 * nicht (wird übersprungen).
 */
export type VeitFitLevel = readonly number[] | null | false;

/** Platzbedarf einer Zeile: Summe der vorhandenen Teile (`> 0`) plus ein Abstand zwischen je zwei. */
export function veitFitNeed(parts: readonly number[], gap: number): number {
  const present = parts.filter((p) => p > 0);
  return present.reduce((sum, p) => sum + p, 0) + gap * Math.max(0, present.length - 1);
}

/** Passen die Teile nebeneinander in `available`? */
export function veitFits(parts: readonly number[], gap: number, available: number): boolean {
  return veitFitNeed(parts, gap) <= available + VEIT_FIT_SLACK_PX;
}

/** Index der ersten Stufe, in der alles passt; `-1`, wenn keine passt. */
export function resolveVeitFitLevel(levels: readonly VeitFitLevel[], available: number, gap: number): number {
  for (let i = 0; i < levels.length; i += 1) {
    const level = levels[i];
    if (level && veitFits(level, gap, available)) return i;
  }
  return -1;
}

/**
 * Baut eine `resolve`-Funktion für `useVeitFit` aus Stufen: Ergebnis ist der Index der ersten passenden Stufe, sonst
 * `fallback` (Standard: die letzte Stufe).
 */
export function veitFitLevels<P extends string>(
  levels: (m: VeitFitMeasurement<P>) => readonly VeitFitLevel[],
  fallback?: number,
): (m: VeitFitMeasurement<P>) => number {
  return (m) => {
    const list = levels(m);
    const index = resolveVeitFitLevel(list, m.available, m.gap);
    return index >= 0 ? index : (fallback ?? Math.max(0, list.length - 1));
  };
}

/** Gleiches Ergebnis? Werte mit `Object.is`, flache Objekte Feld für Feld (damit kein unnötiges Neurendern). */
export function sameVeitFit(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
