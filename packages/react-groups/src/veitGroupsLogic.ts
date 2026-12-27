/**
 * Reine Logik der Gruppen-Bausteine (ohne DOM, getestet): Pfadstufen des Badges, Zeilen der Gruppenauswahl mit Suche
 * und der Wert von `VeitShareTarget` (privat oder Heimatgruppe + weitere Gruppen).
 */
import { veitFlattenGroupTree, veitGroupTree, type VeitGroupLike } from '@veit/groups/tree';

/** `null` steht für ausgelassene Ebenen („…“). */
export type VeitGroupPathSegment = string | null;

/**
 * Anzeigestufen eines Gruppenpfads (Namen von der obersten Gruppe bis zur Gruppe selbst), längste zuerst:
 * `Verein › Vorstand › Kasse` → `Verein › … › Kasse` → `Kasse`. Bei vier und mehr Ebenen zusätzlich
 * `Verein › … › Vorstand › Kasse`. Die letzte Stufe ist immer nur der Name.
 */
export function veitGroupPathLevels(names: readonly string[]): VeitGroupPathSegment[][] {
  const n = names.length;
  if (n === 0) return [];
  const self = names[n - 1]!;
  const levels: VeitGroupPathSegment[][] = [[...names]];
  if (n >= 4) levels.push([names[0]!, null, names[n - 2]!, self]);
  if (n >= 3) levels.push([names[0]!, null, self]);
  if (n >= 2) levels.push([self]);
  return levels;
}

/** Normalisiert für die Suche: klein, ohne Akzente, Leerraum zusammengefasst. */
export function veitGroupSearchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type VeitGroupPickerRow<G extends VeitGroupLike = VeitGroupLike> = {
  group: G;
  depth: number;
  /** Trifft die Suche (ohne Suche immer `true`); `false` = nur als Kontext einer Untergruppe gezeigt. */
  match: boolean;
};

/**
 * Zeilen der Gruppenauswahl als Baum in Anzeige-Reihenfolge. Mit Suche bleiben Treffer und ihre Vorfahren (als Kontext,
 * `match: false`), damit klar bleibt, wo eine Untergruppe hängt.
 */
export function veitGroupPickerRows<G extends VeitGroupLike>(groups: readonly G[], query: string): VeitGroupPickerRow<G>[] {
  const flat = veitFlattenGroupTree(veitGroupTree(groups));
  const key = veitGroupSearchKey(query);
  if (key === '') return flat.map(({ group, depth }) => ({ group, depth, match: true }));
  const matches = flat.map(({ group }) => veitGroupSearchKey(group.name).includes(key));
  const keep = matches.slice();
  // Vorfahren eines Treffers behalten: Stapel der offenen Vorfahren in Anzeige-Reihenfolge (Tiefensuche).
  const stack: number[] = [];
  flat.forEach(({ depth }, i) => {
    stack.length = Math.min(stack.length, depth);
    if (matches[i]) for (const ancestor of stack) keep[ancestor] = true;
    stack.push(i);
  });
  return flat.flatMap(({ group, depth }, i) => (keep[i] ? [{ group, depth, match: matches[i]! }] : []));
}

/** Gewählte IDs nach dem Umschalten einer Gruppe; neue Gruppen kommen ans Ende. */
export function veitToggleGroupId(ids: readonly string[], id: string, checked: boolean): string[] {
  const without = ids.filter((x) => x !== id);
  return checked ? [...without, id] : without;
}

/**
 * Wert von `VeitShareTarget`: ohne Gruppen privat; sonst gehört es der Heimatgruppe (`homeGroupId`, Abo und
 * Verwaltung) und wird von allen `groupIds` benutzt. `homeGroupId` ist immer auch in `groupIds`.
 */
export type VeitShareTargetValue = { homeGroupId: string | null; groupIds: readonly string[] };

export const VEIT_SHARE_PRIVATE: VeitShareTargetValue = Object.freeze({ homeGroupId: null, groupIds: Object.freeze([]) as readonly string[] });

export function veitShareTargetIsPrivate(value: VeitShareTargetValue): boolean {
  return value.groupIds.length === 0;
}

/** Gültig: privat oder Gruppen mit Heimatgruppe unter den Gruppen. */
export function veitShareTargetValid(value: VeitShareTargetValue): boolean {
  if (value.groupIds.length === 0) return value.homeGroupId == null;
  return value.homeGroupId != null && value.groupIds.includes(value.homeGroupId);
}

/**
 * Neue Gruppenauswahl: Die Heimatgruppe bleibt, solange sie gewählt ist; sonst wird die erste gewählte Gruppe
 * Heimatgruppe, die es sein darf (`canBeHome`, z. B. „ich bin dort Admin“), sonst `null`.
 */
export function veitShareTargetWithGroups(
  value: VeitShareTargetValue,
  groupIds: readonly string[],
  canBeHome: (id: string) => boolean = () => true,
): VeitShareTargetValue {
  const ids = [...new Set(groupIds)];
  if (ids.length === 0) return VEIT_SHARE_PRIVATE;
  const keep = value.homeGroupId != null && ids.includes(value.homeGroupId) && canBeHome(value.homeGroupId);
  return { homeGroupId: keep ? value.homeGroupId : (ids.find(canBeHome) ?? null), groupIds: ids };
}

/** Heimatgruppe wechseln; nur zu einer gewählten Gruppe, die es sein darf (sonst unverändert). */
export function veitShareTargetWithHome(
  value: VeitShareTargetValue,
  id: string,
  canBeHome: (id: string) => boolean = () => true,
): VeitShareTargetValue {
  if (!value.groupIds.includes(id) || !canBeHome(id) || value.homeGroupId === id) return value;
  return { homeGroupId: id, groupIds: value.groupIds };
}
