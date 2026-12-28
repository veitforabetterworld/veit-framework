import type { SecretBox } from './index.js';

/** Schlüsselwechsel: Geheimnisse einer Spalte mit einem neuen Schlüssel speichern. */

type QueryResultLike = { rows: Record<string, unknown>[] };
/** One connection: pg's Client or PoolClient, or a function with the same call. */
export type SqlQuery = (text: string, params?: unknown[]) => Promise<QueryResultLike>;
export type SqlClient = { query: SqlQuery };
export type SqlPool = { connect(): Promise<SqlClient & { release(): void }> };

export type ReencryptRowsOptions = {
  /** A pool: the migration takes one connection for its transaction. */
  pool?: SqlPool;
  /** Or one connection (Client/PoolClient), or its query function. Not a pool's query: BEGIN and COMMIT must run on
   * the same connection. */
  client?: SqlClient | SqlQuery;
  /** Table, optionally with schema ('public.users'). */
  table: string;
  idColumn: string;
  column: string;
  /** Box mit dem neuen Schlüssel. */
  box: SecretBox;
  /** Boxen mit bisherigen Schlüsseln oder Zwecken, der Reihe nach probiert. */
  from: readonly SecretBox[];
  /** Extra SQL condition, e.g. `mfa_enabled`. Only the host's own SQL, never user input. */
  where?: string;
  params?: unknown[];
  /** Top-level fields of a JSON/JSONB column that hold secrets; the column itself is then JSON, not a secret. */
  jsonFields?: readonly string[];
  /** Counts only, rolls back. */
  dryRun?: boolean;
  /** Commits the converted rows even though some failed. Default false: one failure rolls everything back. */
  allowFailures?: boolean;
};

export type ReencryptResult = {
  converted: number;
  alreadyCurrent: number;
  empty: number;
  failed: { id: string; field?: string; error: string }[];
  committed: boolean;
};

export class ReencryptError extends Error {
  constructor(readonly result: ReencryptResult) {
    super(`reencryptRows: ${result.failed.length} value(s) do not open with any key; nothing was committed`);
    this.name = 'ReencryptError';
  }
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function quoteIdent(name: string): string {
  const parts = name.split('.');
  if (parts.length > 2 || !parts.every((p) => IDENT.test(p))) throw new Error(`reencryptRows: invalid identifier '${name}'`);
  return parts.map((p) => `"${p}"`).join('.');
}

type Outcome = { kind: 'empty' } | { kind: 'current' } | { kind: 'converted'; value: string } | { kind: 'failed'; error: string };

function open(box: SecretBox, value: string): string | null {
  try {
    return box.decrypt(value);
  } catch {
    return null;
  }
}

function convert(value: string, box: SecretBox, from: readonly SecretBox[]): Outcome {
  if (value === '') return { kind: 'empty' };
  if (open(box, value) !== null) return { kind: 'current' };
  for (const old of from) {
    const plain = open(old, value);
    if (plain !== null) return { kind: 'converted', value: box.encrypt(plain) };
  }
  return { kind: 'failed', error: 'no key opens the value' };
}

/**
 * Verschlüsselt eine Spalte in einer Transaktion neu. Werte, die `box` schon öffnet, bleiben; der Lauf ist also
 * wiederholbar. Öffnet kein Schlüssel einen Wert, bleibt alles beim Alten und `ReencryptError` nennt die Zeilen, außer
 * mit `allowFailures`.
 */
export async function reencryptRows(options: ReencryptRowsOptions): Promise<ReencryptResult> {
  const table = quoteIdent(options.table);
  const id = quoteIdent(options.idColumn);
  const column = quoteIdent(options.column);
  if (!options.pool && !options.client) throw new Error('reencryptRows: pool or client is required');
  if (!options.box.enabled()) throw new Error('reencryptRows: the target box has no key material');

  let release = () => {};
  let query: SqlQuery;
  if (options.client) {
    const client = options.client;
    query = typeof client === 'function' ? client : (text, params) => client.query(text, params);
  } else {
    const conn = await options.pool!.connect();
    release = () => conn.release();
    query = (text, params) => conn.query(text, params);
  }

  const result: ReencryptResult = { converted: 0, alreadyCurrent: 0, empty: 0, failed: [], committed: false };
  try {
    await query('BEGIN');
    try {
      const where = options.where ? ` AND (${options.where})` : '';
      const { rows } = await query(
        `SELECT ${id}::text AS id, ${column} AS value FROM ${table} WHERE ${column} IS NOT NULL${where} FOR UPDATE`,
        options.params ?? [],
      );
      const updates: { id: string; value: string }[] = [];
      for (const row of rows) {
        const rowId = String(row.id);
        if (options.jsonFields) {
          const raw = row.value;
          let doc: Record<string, unknown>;
          try {
            doc = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
          } catch {
            result.failed.push({ id: rowId, error: 'not JSON' });
            continue;
          }
          if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) continue;
          let changed = false;
          const next = { ...doc };
          for (const field of options.jsonFields) {
            const value = doc[field];
            if (typeof value !== 'string') continue;
            const outcome = convert(value, options.box, options.from);
            if (outcome.kind === 'empty') result.empty++;
            else if (outcome.kind === 'current') result.alreadyCurrent++;
            else if (outcome.kind === 'failed') result.failed.push({ id: rowId, field, error: outcome.error });
            else {
              result.converted++;
              next[field] = outcome.value;
              changed = true;
            }
          }
          if (changed) updates.push({ id: rowId, value: JSON.stringify(next) });
        } else {
          const outcome = convert(String(row.value), options.box, options.from);
          if (outcome.kind === 'empty') result.empty++;
          else if (outcome.kind === 'current') result.alreadyCurrent++;
          else if (outcome.kind === 'failed') result.failed.push({ id: rowId, error: outcome.error });
          else {
            result.converted++;
            updates.push({ id: rowId, value: outcome.value });
          }
        }
      }
      if (options.dryRun || (result.failed.length > 0 && !options.allowFailures)) {
        await query('ROLLBACK');
      } else {
        for (const update of updates) {
          await query(`UPDATE ${table} SET ${column} = $2 WHERE ${id}::text = $1`, [update.id, update.value]);
        }
        await query('COMMIT');
        result.committed = true;
      }
    } catch (error) {
      await query('ROLLBACK').catch(() => {});
      throw error;
    }
  } finally {
    release();
  }
  if (result.failed.length > 0 && !options.allowFailures && !options.dryRun) throw new ReencryptError(result);
  return result;
}
