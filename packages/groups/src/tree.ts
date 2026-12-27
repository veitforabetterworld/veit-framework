/**
 * Reine Hilfen für Gruppenbäume (Browser und Node, ohne Abhängigkeiten): Pfad, Baum, Untergruppen und effektive
 * Admins. Alle Funktionen vertragen unvollständige Listen (Elterngruppe fehlt → Gruppe gilt als Wurzel) und Zyklen.
 */
import type { VeitGroup, VeitGroupMember } from './types.js';

export type {
  VeitGroup,
  VeitGroupContentItem,
  VeitGroupContentRelation,
  VeitGroupDetail,
  VeitGroupMember,
  VeitGroupRole,
  VeitGroupsUser,
  VeitGroupsWebhookEvent,
  VeitGroupsWebhookEventType,
  VeitUserGroup,
} from './types.js';

/** Was der Baum braucht; mehr muss die Liste eines Dienstes nicht liefern. */
export type VeitGroupLike = Pick<VeitGroup, 'id' | 'name' | 'parentId'>;

function byId<G extends VeitGroupLike>(groups: Iterable<G>): Map<string, G> {
  const map = new Map<string, G>();
  for (const group of groups) map.set(group.id, group);
  return map;
}

/**
 * Pfad von der obersten bekannten Gruppe bis zur Gruppe `id` (einschließlich), z. B. `[Verein, Vorstand, Kasse]`.
 * Fehlt `id`, ist das Ergebnis leer; fehlt ein Vorfahr in `groups`, beginnt der Pfad darunter.
 */
export function veitGroupPath<G extends VeitGroupLike>(groups: Iterable<G>, id: string): G[] {
  const map = byId(groups);
  const path: G[] = [];
  const seen = new Set<string>();
  let current = map.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId == null ? undefined : map.get(current.parentId);
  }
  return path;
}

export type VeitGroupTreeNode<G extends VeitGroupLike = VeitGroup> = {
  group: G;
  /** 0 für Wurzeln. */
  depth: number;
  children: VeitGroupTreeNode<G>[];
};

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** Sortierung nach Name (ohne Groß-/Kleinschreibung, Zahlen natürlich), bei Gleichstand nach `id`. */
export function veitCompareGroups(a: VeitGroupLike, b: VeitGroupLike): number {
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Baum aus einer flachen Liste, Geschwister nach Name sortiert. Gruppen, deren Elterngruppe nicht in der Liste ist
 * (z. B. Mitglied nur der Untergruppe), werden Wurzeln. Gruppen in einem Zyklus werden ebenfalls Wurzeln.
 */
export function veitGroupTree<G extends VeitGroupLike>(groups: Iterable<G>): VeitGroupTreeNode<G>[] {
  const map = byId(groups);
  const kids = new Map<string, G[]>();
  const roots: G[] = [];
  for (const group of map.values()) {
    const parent = group.parentId == null ? undefined : map.get(group.parentId);
    if (parent && !inCycle(map, group)) {
      const list = kids.get(parent.id) ?? [];
      list.push(group);
      kids.set(parent.id, list);
    } else {
      roots.push(group);
    }
  }
  const build = (group: G, depth: number): VeitGroupTreeNode<G> => ({
    group,
    depth,
    children: (kids.get(group.id) ?? []).sort(veitCompareGroups).map((child) => build(child, depth + 1)),
  });
  return roots.sort(veitCompareGroups).map((group) => build(group, 0));
}

function inCycle<G extends VeitGroupLike>(map: Map<string, G>, group: G): boolean {
  const seen = new Set<string>([group.id]);
  let current = group.parentId == null ? undefined : map.get(group.parentId);
  while (current) {
    if (current.id === group.id) return true;
    if (seen.has(current.id)) return false; // Zyklus weiter oben, nicht durch `group`
    seen.add(current.id);
    current = current.parentId == null ? undefined : map.get(current.parentId);
  }
  return false;
}

/** Baum in Anzeige-Reihenfolge (Tiefensuche), z. B. für Listen mit Einrückung. */
export function veitFlattenGroupTree<G extends VeitGroupLike>(nodes: readonly VeitGroupTreeNode<G>[]): VeitGroupTreeNode<G>[] {
  const out: VeitGroupTreeNode<G>[] = [];
  const walk = (list: readonly VeitGroupTreeNode<G>[]) => {
    for (const node of list) {
      out.push(node);
      walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

/** IDs aller Untergruppen von `id` (rekursiv, ohne `id` selbst). */
export function veitGroupDescendantIds(groups: Iterable<VeitGroupLike>, id: string): string[] {
  const kids = new Map<string, string[]>();
  for (const group of groups) {
    if (group.parentId == null) continue;
    const list = kids.get(group.parentId) ?? [];
    list.push(group.id);
    kids.set(group.parentId, list);
  }
  const out: string[] = [];
  const seen = new Set<string>([id]);
  const queue = [...(kids.get(id) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    out.push(next);
    queue.push(...(kids.get(next) ?? []));
  }
  return out;
}

/** Mitglieder je Gruppe: `Map` oder Objekt `{ [groupId]: members }`. */
export type VeitGroupMembersIndex =
  | ReadonlyMap<string, readonly Pick<VeitGroupMember, 'sub' | 'admin'>[]>
  | Readonly<Record<string, readonly Pick<VeitGroupMember, 'sub' | 'admin'>[]>>;

function membersOf(index: VeitGroupMembersIndex, id: string): readonly Pick<VeitGroupMember, 'sub' | 'admin'>[] {
  if (index instanceof Map) return index.get(id) ?? [];
  return (index as Readonly<Record<string, readonly Pick<VeitGroupMember, 'sub' | 'admin'>[]>>)[id] ?? [];
}

/**
 * Effektive Admins der Gruppe `id`: Admins der Gruppe selbst und aller Vorfahren (Admin wird nach unten vererbt),
 * sortiert und ohne Doppelte. Mitglieder ohne Admin-Rolle zählen nie, auch nicht in Elterngruppen.
 */
export function veitEffectiveAdmins(groups: Iterable<VeitGroupLike>, members: VeitGroupMembersIndex, id: string): string[] {
  const subs = new Set<string>();
  for (const group of veitGroupPath(groups, id)) {
    for (const member of membersOf(members, group.id)) if (member.admin) subs.add(member.sub);
  }
  return [...subs].sort();
}

/** Ist `sub` effektiver Admin der Gruppe `id`? */
export function veitIsEffectiveAdmin(groups: Iterable<VeitGroupLike>, members: VeitGroupMembersIndex, id: string, sub: string): boolean {
  return veitEffectiveAdmins(groups, members, id).includes(sub);
}
