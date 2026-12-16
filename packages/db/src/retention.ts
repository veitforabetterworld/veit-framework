import type pg from 'pg';

/**
 * Einheitliche Löschfristen aller Dienste (Datenschutz, Stand 16.12.2026). Die Datenschutzerklärungen nennen dieselben
 * Werte; wer sie ändert, passt die Texte an.
 *
 * - `logs`: Protokolle mit Personenbezug (Ablauf-, Job-, Webhook-, Versand-, Audit- und Fehlerprotokolle in der
 *   Datenbank; nginx, pm2 und journald auf dem Host über `scripts/ops/install-log-retention.sh`).
 * - `backups`: Sicherungen vor Migrationen (`scripts/deploy/backup-before-migrate.sh`), die neueste bleibt immer.
 * - `expiredGraceDays`: abgelaufene Sitzungen, Codes und Token (in `@veit/auth-server` umgesetzt).
 */
export const VEIT_RETENTION_DAYS = { logs: 30, backups: 30, expiredGraceDays: 1 } as const;

/**
 * Eine Löschregel: Zeilen in `table`, deren Zeitstempel `column` älter als `days` Tage ist, werden gelöscht.
 * `where` schränkt zusätzlich ein (SQL aus dem Code, nie aus Eingaben), z. B. `status <> 'running'`.
 */
export type VeitRetentionRule = {
  table: string;
  column: string;
  /** Standard: `VEIT_RETENTION_DAYS.logs`. */
  days?: number;
  where?: string;
};

export type VeitRetentionResult = { table: string; deleted: number };

type Queryable = Pick<pg.PoolClient, 'query'>;

const IDENT = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/;
const BATCH = 5000;

function quoteIdent(name: string): string {
  if (!IDENT.test(name)) throw new Error(`retention: ungültiger Bezeichner ${JSON.stringify(name)}`);
  return name
    .split('.')
    .map((part) => `"${part}"`)
    .join('.');
}

/** Prüft Regeln vorab (Bezeichner, Tage), damit Fehler beim Start auffallen und nicht erst nachts. */
export function validateRetentionRules(rules: readonly VeitRetentionRule[]): void {
  for (const rule of rules) {
    quoteIdent(rule.table);
    quoteIdent(rule.column);
    const days = rule.days ?? VEIT_RETENTION_DAYS.logs;
    if (!Number.isInteger(days) || days < 1) throw new Error(`retention: ${rule.table}: days muss eine ganze Zahl ≥ 1 sein`);
    if (rule.where !== undefined && /;/.test(rule.where)) throw new Error(`retention: ${rule.table}: where ohne „;“`);
  }
}

/** SQL einer Regel (ein Stapel); exportiert für Tests. */
export function retentionDeleteSql(rule: VeitRetentionRule): { text: string; values: unknown[] } {
  const table = quoteIdent(rule.table);
  const column = quoteIdent(rule.column);
  const days = rule.days ?? VEIT_RETENTION_DAYS.logs;
  const extra = rule.where ? ` AND (${rule.where})` : '';
  return {
    text:
      `DELETE FROM ${table} WHERE ctid IN (SELECT ctid FROM ${table} ` +
      `WHERE ${column} < NOW() - make_interval(days => $1::int)${extra} LIMIT ${BATCH})`,
    values: [days],
  };
}

/** Wendet alle Regeln einmal an; löscht in Stapeln, damit keine Tabelle lange gesperrt ist. */
export async function runRetention(db: Queryable, rules: readonly VeitRetentionRule[]): Promise<VeitRetentionResult[]> {
  validateRetentionRules(rules);
  const results: VeitRetentionResult[] = [];
  for (const rule of rules) {
    const { text, values } = retentionDeleteSql(rule);
    let deleted = 0;
    for (;;) {
      const res = await db.query(text, values);
      const n = res.rowCount ?? 0;
      deleted += n;
      if (n < BATCH) break;
    }
    results.push({ table: rule.table, deleted });
  }
  return results;
}

export type StartRetentionOptions = {
  pool: pg.Pool;
  rules: readonly VeitRetentionRule[];
  /** Erster Lauf nach dem Start (Standard 60 s), danach alle `intervalMs` (Standard 24 h). */
  initialDelayMs?: number;
  intervalMs?: number;
  log?: (message: string) => void;
};

const LOCK_KEY = 'veit-retention';

/**
 * Startet den täglichen Löschlauf. Laufen mehrere Prozesse derselben Instanz (API und Worker), löscht nur einer
 * (Advisory-Lock). Gibt eine Funktion zum Beenden zurück. Protokolliert nur Tabellennamen und Anzahlen.
 */
export function startVeitRetention(options: StartRetentionOptions): () => void {
  const { pool, rules, initialDelayMs = 60_000, intervalMs = 24 * 60 * 60 * 1000 } = options;
  const log = options.log ?? ((message: string) => console.log(message));
  validateRetentionRules(rules);
  let stopped = false;

  const tick = async () => {
    if (stopped || rules.length === 0) return;
    let client: pg.PoolClient;
    try {
      client = await pool.connect();
    } catch (error) {
      log(`retention: keine Verbindung ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    try {
      const lock = await client.query<{ ok: boolean }>('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [LOCK_KEY]);
      if (!lock.rows[0]?.ok) return;
      try {
        const results = await runRetention(client, rules);
        const summary = results
          .filter((r) => r.deleted > 0)
          .map((r) => `${r.table}=${r.deleted}`)
          .join(', ');
        log(`retention: ${summary || 'nichts zu löschen'}`);
      } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_KEY]);
      }
    } catch (error) {
      log(`retention: Fehler ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      client.release();
    }
  };

  const first = setTimeout(() => void tick(), initialDelayMs);
  const every = setInterval(() => void tick(), intervalMs);
  first.unref?.();
  every.unref?.();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(every);
  };
}
