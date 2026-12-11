/**
 * Reine Logik von `VeitDataTable` (ohne DOM testbar): Passt-Messung der Tabelle (volle Tabelle → ohne Spalten mit
 * `priority: 3` → Kartenliste bzw. Scrollen), Rollen der Spalten in der Kartenansicht und Zustand der Auswahl.
 */
import { VEIT_FIT_SLACK_PX } from './veitFit.js';

/** `full`: alle Spalten; `reduced`: ohne Spalten mit `priority: 3` (Wert unter dem Titel); `narrow`: Karten/Scrollen. */
export type VeitDataTableLevel = 'full' | 'reduced' | 'narrow';

export const VEIT_DATA_TABLE_LEVELS: readonly VeitDataTableLevel[] = ['full', 'reduced', 'narrow'];

/**
 * Zurück zu einer breiteren Darstellung erst, wenn so viel Platz übrig ist. Deckt einen Scrollbalken ab, der beim
 * Wechsel zwischen Tabelle und Karten erscheint oder verschwindet.
 */
export const VEIT_DATA_TABLE_HYSTERESIS_PX = 16;

/** Höchstens so viele Zeilen stehen in der Messkopie (lange Listen ohne Paginierung). */
export const VEIT_DATA_TABLE_MEASURE_ROWS = 50;

export type VeitDataTablePriority = 1 | 2 | 3;

/** Platz einer Spalte in der Kartenansicht. */
export type VeitDataTableRole = 'title' | 'subtitle' | 'meta' | 'badge' | 'amount' | 'actions';

export type VeitDataTableColumnWidth = {
  /** Breite der Spalte in der Messkopie (px). */
  width: number;
  priority: VeitDataTablePriority;
  /** Titelspalte: nimmt in `reduced` die Werte der ausgeblendeten Spalten auf. */
  title?: boolean;
};

export type VeitDataTableMeasurement = {
  /** Innenbreite des Containers. */
  available: number;
  columns: readonly VeitDataTableColumnWidth[];
  /** Feste Zusatzbreite, z. B. die Auswahlspalte. */
  extra?: number;
};

/** Gibt es die Stufe `reduced` (mindestens eine Spalte mit `priority: 3` und eine, die bleibt)? */
export function veitDataTableHasReduced(columns: readonly Pick<VeitDataTableColumnWidth, 'priority'>[]): boolean {
  return columns.some((c) => c.priority === 3) && columns.some((c) => c.priority !== 3);
}

/** Platzbedarf der Tabelle in einer Stufe (`narrow` braucht keinen). */
export function veitDataTableNeed(m: VeitDataTableMeasurement, level: VeitDataTableLevel): number {
  const extra = m.extra ?? 0;
  if (level === 'narrow') return 0;
  if (level === 'full') return extra + m.columns.reduce((sum, c) => sum + c.width, 0);
  const hiddenMax = m.columns.reduce((max, c) => (c.priority === 3 ? Math.max(max, c.width) : max), 0);
  const kept = m.columns.filter((c) => c.priority !== 3);
  const titleIndex = Math.max(0, kept.findIndex((c) => c.title));
  return extra + kept.reduce((sum, c, i) => sum + (i === titleIndex ? Math.max(c.width, hiddenMax) : c.width), 0);
}

/**
 * Erste Stufe, in der die Tabelle passt; sonst `narrow`. Mit `previous` gilt die Hysterese: zu einer breiteren
 * Darstellung als vorher erst mit `VEIT_DATA_TABLE_HYSTERESIS_PX` Reserve.
 */
export function resolveVeitDataTableLevel(m: VeitDataTableMeasurement, previous?: VeitDataTableLevel): VeitDataTableLevel {
  if (m.columns.length === 0) return 'full';
  // Noch nicht gemessen (Messkopien fehlen): bisherige Stufe behalten.
  if (m.columns.every((c) => c.width <= 0)) return previous ?? 'narrow';
  const previousRank = previous == null ? VEIT_DATA_TABLE_LEVELS.length : VEIT_DATA_TABLE_LEVELS.indexOf(previous);
  for (const level of VEIT_DATA_TABLE_LEVELS) {
    if (level === 'narrow') return level;
    if (level === 'reduced' && !veitDataTableHasReduced(m.columns)) continue;
    const reserve = VEIT_DATA_TABLE_LEVELS.indexOf(level) < previousRank && previous != null ? VEIT_DATA_TABLE_HYSTERESIS_PX : 0;
    if (veitDataTableNeed(m, level) + reserve <= m.available + VEIT_FIT_SLACK_PX) return level;
  }
  return 'narrow';
}

/**
 * Rolle jeder Spalte in der Kartenansicht: angegebene `role`; Titel ist die erste Spalte mit `role: 'title'`, sonst die
 * erste ohne Rolle; alle anderen ohne Rolle sind `meta`.
 */
export function resolveVeitDataTableRoles(
  columns: readonly { id: string; role?: VeitDataTableRole }[],
): Map<string, VeitDataTableRole> {
  const titleId = columns.find((c) => c.role === 'title')?.id ?? columns.find((c) => c.role == null)?.id;
  const roles = new Map<string, VeitDataTableRole>();
  for (const c of columns) roles.set(c.id, c.role ?? (c.id === titleId ? 'title' : 'meta'));
  return roles;
}

/** Zustand der Kopf-Checkbox: keine, einige oder alle `keys` ausgewählt. */
export function veitDataTableSelectionState(
  selected: ReadonlySet<string | number>,
  keys: readonly (string | number)[],
): 'none' | 'some' | 'all' {
  if (keys.length === 0) return 'none';
  const count = keys.filter((k) => selected.has(k)).length;
  if (count === 0) return 'none';
  return count === keys.length ? 'all' : 'some';
}

/** Kopf-Checkbox umschalten: sind alle `keys` gewählt, werden sie abgewählt, sonst alle hinzugefügt. */
export function toggleVeitDataTableSelectAll(
  selected: readonly (string | number)[],
  keys: readonly (string | number)[],
): (string | number)[] {
  const set = new Set(selected);
  if (veitDataTableSelectionState(set, keys) === 'all') return selected.filter((k) => !keys.includes(k));
  for (const k of keys) set.add(k);
  return [...set];
}
