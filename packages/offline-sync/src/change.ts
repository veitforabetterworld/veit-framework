export type SyncFields = Record<string, unknown>;

/**
 * One change to one object. `base` are the values the person saw: for a patch those of its fields, for a delete the
 * whole object. New objects get their final id on the device (see `createIdPool`), so sending a change twice is harmless.
 */
export type SyncChange<Kind extends string = string> =
  | { kind: Kind; id: number; op: 'create'; fields: SyncFields }
  | { kind: Kind; id: number; op: 'patch'; fields: SyncFields; base: SyncFields }
  | { kind: Kind; id: number; op: 'delete'; base: SyncFields };

/** What keeps a change from being applied completely. `theirs`: the values on the server instead of mine. */
export type SyncProblem =
  | { status: 'conflict'; theirs: SyncFields }
  | { status: 'gone' }
  | { status: 'refused'; code: string };

/** `note`: applied, but not exactly as asked (code of a text for the person). */
export type SyncResult = { status: 'ok'; note?: string } | SyncProblem;

/** Whether two values of a field mean the same. */
export type SameValue = (field: string, a: unknown, b: unknown) => boolean;

/** Equal by content; missing and null are the same, numbers may differ by what a database column rounds. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b || (a == null && b == null)) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-3;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a as SyncFields, b as SyncFields];
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => sameJson(left[key], right[key]));
}

/**
 * Merges a patch into the current object: what nobody else changed is applied, a field that already has my value needs
 * nothing, and a field that somebody else set to another value stays as it is (`theirs`).
 */
export function mergeFields(change: { fields: SyncFields; base: SyncFields }, current: SyncFields, same: SameValue = (_, a, b) => sameJson(a, b)): { apply: SyncFields; theirs: SyncFields | null } {
  const apply: SyncFields = {};
  const theirs: SyncFields = {};
  for (const [field, mine] of Object.entries(change.fields)) {
    if (same(field, mine, current[field])) continue;
    if (same(field, change.base[field], current[field])) apply[field] = mine;
    else theirs[field] = current[field] ?? null;
  }
  return { apply, theirs: Object.keys(theirs).length > 0 ? theirs : null };
}

/** Whether the object still is what the person saw when deleting it. Fields missing in `base` do not count. */
export function unchangedSince(base: SyncFields, current: SyncFields, same: SameValue = (_, a, b) => sameJson(a, b)): boolean {
  return Object.keys(base).every((field) => same(field, base[field], current[field]));
}

/** The objects of one kind with the changes that are still on the way. */
export function applyChanges<T extends { id: number }>(objects: readonly T[], kind: string, changes: readonly SyncChange[]): T[] {
  const mine = changes.filter((change) => change.kind === kind);
  if (mine.length === 0) return objects as T[];
  const byId = new Map(objects.map((object) => [object.id, object]));
  for (const change of mine) {
    const known = byId.get(change.id);
    if (change.op === 'delete') byId.delete(change.id);
    else if (change.op === 'patch') known && byId.set(change.id, { ...known, ...change.fields });
    else if (!known) byId.set(change.id, { ...change.fields, id: change.id } as T);
  }
  return [...byId.values()];
}
