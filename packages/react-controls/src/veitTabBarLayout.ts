/**
 * Reine Logik von `VeitTabBar` (ohne DOM testbar): welche Reiter sichtbar bleiben und welche ins Menü „Mehr“ gehen,
 * Tastatur (Pfeile, Pos1/Ende) und Nachbarn für das Wischen zwischen Reiterinhalten.
 */
import { veitFits } from './veitFit.js';

export type VeitTabBarOverflowInput = {
  /** Breite jedes Reiters (Messkopie), in der Reihenfolge der Items; `0` = nicht gemessen. */
  tabs: readonly number[];
  /** Breite des Knopfs „Mehr“. */
  more: number;
  /** Abstand zwischen zwei Reitern bzw. zwischen Reitern und „Mehr“. */
  gap: number;
  /** Innenbreite der Leiste. */
  available: number;
  /** Index des aktiven Reiters (`-1`, wenn keiner aktiv ist). */
  active: number;
};

/**
 * Sichtbare Reiter bei `overflow="measure"`: `null`, wenn alle in eine Zeile passen. Sonst die Indizes (aufsteigend)
 * der Reiter, die neben „Mehr“ stehen: immer der aktive, dazu von vorn so viele, wie passen (beim ersten, der nicht
 * mehr passt, ist Schluss, damit die Reihenfolge erhalten bleibt). Der Rest steht im Menü. Nie zweizeilig.
 */
export function resolveVeitTabBarOverflow({ tabs, more, gap, available, active }: VeitTabBarOverflowInput): number[] | null {
  if (veitFits(tabs, gap, available)) return null;
  const visible = new Set<number>();
  if (active >= 0 && active < tabs.length) visible.add(active);
  const widths = () => [...visible].map((i) => tabs[i] ?? 0);
  for (let i = 0; i < tabs.length; i += 1) {
    if (visible.has(i)) continue;
    if (!veitFits([...widths(), tabs[i] ?? 0, more], gap, available)) break;
    visible.add(i);
  }
  return [...visible].sort((a, b) => a - b);
}

type TabLike<T extends string> = { id: T; disabled?: boolean };

/** Vorheriger und nächster bedienbarer Reiter (ohne Umlauf), z. B. für das Wischen zwischen Reiterinhalten. */
export function veitTabBarNeighbors<T extends string>(items: readonly TabLike<T>[], value: T): { prev?: T; next?: T } {
  const index = items.findIndex((item) => item.id === value);
  if (index < 0) return {};
  const prev = items.slice(0, index).reverse().find((item) => !item.disabled)?.id;
  const next = items.slice(index + 1).find((item) => !item.disabled)?.id;
  return { prev, next };
}

/**
 * Ziel einer Taste in einer Reiter- oder Auswahlgruppe (`tablist`/`radiogroup`): Pfeil links/rechts (mit Umlauf,
 * gesperrte werden übersprungen), Pos1, Ende. `null` für andere Tasten oder ohne bedienbaren Reiter.
 */
export function veitTabBarKeyTarget<T extends string>(items: readonly TabLike<T>[], value: T, key: string): T | null {
  const enabled = items.filter((item) => !item.disabled);
  if (enabled.length === 0) return null;
  if (key === 'Home') return enabled[0]!.id;
  if (key === 'End') return enabled[enabled.length - 1]!.id;
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return null;
  const index = enabled.findIndex((item) => item.id === value);
  if (index < 0) return enabled[step > 0 ? 0 : enabled.length - 1]!.id;
  return enabled[(index + step + enabled.length) % enabled.length]!.id;
}

/** Id des Reiter-Knopfs zu einem Reiterinhalt (`aria-labelledby` von `VeitTabPanel`, `aria-controls` des Reiters). */
export function veitTabId(panelId: string, tab: string): string {
  return `${panelId}-tab-${tab}`;
}
