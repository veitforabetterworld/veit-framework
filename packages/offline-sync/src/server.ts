import { sql, type SQL } from 'drizzle-orm';
import { mergeFields, type SameValue, type SyncFields, type SyncResult } from './change.js';

/**
 * Server side of editing offline: one procedure saves everything (`save({ changes })`), each change in its own
 * transaction with its own result, so one that is refused does not hold up the others.
 */

/** A drizzle database or transaction. */
export type SyncDb = { execute(query: SQL): Promise<{ rows: unknown[] }> };

/** Ids a device may give to new objects without a connection (`createIdPool`). Idempotent; needs `users` of the service. */
export const OFFLINE_SYNC_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS veit_reserved_ids (
  kind varchar(32) NOT NULL,
  id bigint NOT NULL,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  PRIMARY KEY (kind, id)
);
CREATE INDEX IF NOT EXISTS idx_veit_reserved_ids_user ON veit_reserved_ids (user_id);
`;

/** Takes ids from the sequence of `tables[kind].id` for this person. Limit the counts in the procedure (e.g. 1000). */
export async function reserveIds<Kind extends string>(db: SyncDb, userId: string | number, tables: Record<Kind, string>, counts: Partial<Record<Kind, number>>): Promise<Partial<Record<Kind, number[]>>> {
  const out: Partial<Record<Kind, number[]>> = {};
  for (const kind of Object.keys(tables) as Kind[]) {
    const count = counts[kind] ?? 0;
    if (count < 1) continue;
    const { rows } = await db.execute(sql`
      insert into veit_reserved_ids (kind, id, user_id)
      select ${kind}, nextval(pg_get_serial_sequence(${tables[kind]}, 'id')), ${String(userId)}::bigint from generate_series(1, ${count}::int)
      returning id`);
    out[kind] = (rows as { id: string | number }[]).map(({ id }) => Number(id)).sort((a, b) => a - b);
  }
  return out;
}

/** A change that cannot be saved as it is; the person sees the text of `code`. */
export class SyncRefused extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = 'SyncRefused';
    this.code = code;
  }
}

/**
 * Uses up a reserved id when creating an object. False: this person already did, the change arrived a second time and
 * there is nothing to do. An id reserved by nobody or by somebody else is refused.
 */
export async function claimId(tx: SyncDb, kind: string, id: number, userId: string | number): Promise<boolean> {
  const mine = sql`kind = ${kind} and id = ${id} and user_id = ${String(userId)}::bigint`;
  const { rows } = await tx.execute(sql`select used_at from veit_reserved_ids where ${mine} for update`);
  if (rows.length === 0) throw new SyncRefused('sync.id_not_reserved');
  if ((rows[0] as { used_at: unknown }).used_at !== null) return false;
  await tx.execute(sql`update veit_reserved_ids set used_at = now() where ${mine}`);
  return true;
}

/** Result of one change, and whether it changed anything. */
export type SyncOutcome = { result: SyncResult; changed: boolean };

export const syncUnchanged: SyncOutcome = { result: { status: 'ok' }, changed: false };
export const syncGone: SyncOutcome = { result: { status: 'gone' }, changed: false };
export const syncSaved = (note?: string | null): SyncOutcome => ({ result: note ? { status: 'ok', note } : { status: 'ok' }, changed: true });
export const syncConflict = (theirs: SyncFields, changed = false): SyncOutcome => ({ result: { status: 'conflict', theirs }, changed });

/** Saves a patch: writes what nobody else changed and reports the rest. `current` null: the object is gone. */
export async function savePatch(
  change: { fields: SyncFields; base: SyncFields },
  current: SyncFields | null,
  write: (fields: SyncFields) => Promise<string | null | void>,
  same?: SameValue,
): Promise<SyncOutcome> {
  if (!current) return syncGone;
  const { apply, theirs } = mergeFields(change, current, same);
  const changed = Object.keys(apply).length > 0;
  const note = changed ? await write(apply) : null;
  if (theirs) return syncConflict(theirs, changed);
  return changed ? syncSaved(note || null) : syncUnchanged;
}

/** A lost connection or a deadlock says nothing about the change: the device should simply try again. */
function isTransient(error: unknown): boolean {
  const { cause, code } = error as { cause?: { code?: unknown }; code?: unknown };
  return /^(08|40|53|57|E[A-Z]+$)/.test(String(cause?.code ?? code ?? ''));
}

/**
 * Saves the changes one after another. `save` runs its own transaction and throws `SyncRefused` for what it does not
 * accept; any other error refuses only that change. `finish` runs once if something changed (also after a lost
 * connection) and returns the new revision.
 */
export async function saveChanges<Change>({ changes, save, revision, finish, onError = (error) => console.error('[offline-sync]', error) }: {
  changes: readonly Change[];
  save: (change: Change) => Promise<SyncOutcome>;
  /** Current revision, for the case that nothing changes. */
  revision: number;
  finish: () => Promise<number>;
  onError?: (error: unknown) => void;
}): Promise<{ revision: number; results: SyncResult[] }> {
  const results: SyncResult[] = [];
  let changed = false;
  let now = revision;
  try {
    for (const change of changes) {
      try {
        const outcome = await save(change);
        results.push(outcome.result);
        changed ||= outcome.changed;
      } catch (error) {
        if (!(error instanceof SyncRefused)) {
          if (isTransient(error)) throw error;
          onError(error);
        }
        results.push({ status: 'refused', code: error instanceof SyncRefused ? error.code : 'sync.failed' });
      }
    }
  } finally {
    if (changed) now = await finish();
  }
  return { revision: now, results };
}
