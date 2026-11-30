import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Gemeinsamer Migrations-Runner für alle Hosts:
 *
 *   1. Baseline (optional): Auf einer Datenbank, deren Schema schon existiert (bisher `db:push` oder handgeschriebenes
 *      SQL), wird die Baseline-Migration nur verbucht, nicht ausgeführt. Auf einer leeren Datenbank passiert nichts;
 *      Schritt 2 legt das Schema dann an. Vorbild: scangut `apps/api/scripts/mark-baseline-applied.mjs`.
 *   2. SQL-Migrationen aus einem drizzle-kit-Ordner (`meta/_journal.json` plus `<tag>.sql`). Verbucht in
 *      `drizzle.__drizzle_migrations` mit Hash und `created_at` = `when` des Journals, genau wie `drizzle-kit migrate`
 *      und `drizzle-orm/.../migrator`. Ein Host kann also zwischen beiden wechseln, ohne dass etwas doppelt läuft.
 *      Alle offenen SQL-Migrationen laufen in einer Transaktion.
 *   0. Vorbereitung (optional): idempotente Schritte, die bei jedem Lauf vor allem anderen laufen, z. B. das
 *      `CREATE TABLE IF NOT EXISTS`-SQL der Framework-Pakete (`AUTH_SCHEMA_SQL`, `API_KEYS_SCHEMA_SQL`, ...), auf deren
 *      Tabellen die eigenen SQL-Migrationen verweisen. Jeder Schritt in einer eigenen Transaktion; nicht im Trockenlauf.
 *   3. Code-Migrationen: TypeScript-Funktionen mit Namen (Datenumstellungen wie `enc1:`-Neuverschlüsselung), verbucht
 *      in `veit_code_migrations (id, applied_at)`. Jede läuft einmal, in der Reihenfolge der Liste, standardmäßig in
 *      einer eigenen Transaktion.
 *
 * Ein `pg_advisory_lock` sorgt dafür, dass nie zwei Runner gleichzeitig laufen (z. B. Deploy und manueller Aufruf).
 * Der Runner braucht eine einzelne Verbindung (`pg.PoolClient`, `pg.Client` oder alles mit `query(text, params)`),
 * weil Sperre und Transaktion an der Sitzung hängen.
 */

/** Eine Datenbank-Sitzung: `pg.Client`, `pg.PoolClient` oder ein Testdouble. */
export type SqlSession = {
  query(text: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

export type MigrationLog = (line: string) => void;

export type CodeMigrationContext = {
  /** Dieselbe Sitzung wie der Runner; bei `transaction: true` (Standard) innerhalb der Transaktion. */
  client: SqlSession;
  /**
   * Pool des Runners (CLI `veit-db-migrate`, `runMigrationsWithPool`), für Code, der eigene Verbindungen braucht, z. B.
   * `reencryptRows({ pool })`. Was über den Pool läuft, ist nicht Teil der Transaktion von `client`; solche Schritte
   * mit `transaction: false` markieren. `undefined`, wenn der Aufrufer nur eine Sitzung übergibt.
   */
  pool: SqlPool | undefined;
  log: MigrationLog;
};

/** Ein Pool (`pg.Pool`): `query` direkt, `connect` für eine eigene Sitzung. */
export type SqlPool = SqlSession & {
  connect(): Promise<SqlSession & { release(err?: Error | boolean): void }>;
};

export type CodeMigration = {
  /** Eindeutiger, stabiler Name, z. B. `0001_secret_box_enc1`. Wird nach dem Lauf verbucht und nie wieder ausgeführt. */
  name: string;
  run(ctx: CodeMigrationContext): Promise<void>;
  /**
   * Standard true: läuft in einer eigenen Transaktion, die zusammen mit dem Eintrag committet wird.
   * false für Schritte, die keine Transaktion vertragen (`CREATE INDEX CONCURRENTLY`) oder sehr groß sind; sie
   * müssen dann selbst wiederholbar sein, weil ein Abbruch mittendrin nicht zurückgerollt wird.
   */
  transaction?: boolean;
};

/**
 * Ein idempotenter Schritt, der bei jedem Lauf vor Baseline und SQL-Migrationen läuft (unter der Sperre, in einer
 * eigenen Transaktion) und nicht verbucht wird. Für Schema, das ein anderes Paket besitzt und selbst idempotent hält.
 */
export type PrepareStep = {
  /** Name fürs Protokoll. */
  name: string;
  run(ctx: CodeMigrationContext): Promise<void>;
};

export type BaselineOptions = {
  /**
   * Tabelle, an der ein schon vorhandenes Schema erkannt wird, z. B. `public.wallets`. Existiert sie, wird die
   * Baseline nur verbucht; fehlt sie, legt die normale Migration das Schema an.
   */
  ifTableExists: string;
  /** Tag der Baseline im Journal; Standard: der erste Eintrag. */
  tag?: string;
};

export type RunMigrationsOptions = {
  client: SqlSession;
  /** Wird an Code-Migrationen weitergereicht (`ctx.pool`). */
  pool?: SqlPool;
  /** drizzle-kit `out`-Ordner (mit `meta/_journal.json`); ohne Angabe nur Code-Migrationen. */
  migrationsFolder?: string;
  /** Standard `drizzle` / `__drizzle_migrations` wie bei drizzle-kit. */
  migrationsSchema?: string;
  migrationsTable?: string;
  baseline?: BaselineOptions;
  /** Idempotente Schritte vor allem anderen, bei jedem Lauf (siehe `PrepareStep`). */
  prepare?: readonly PrepareStep[];
  codeMigrations?: readonly CodeMigration[];
  /** Standard `veit_code_migrations`; scangut kann seine bisherige `scangut_data_migrations` weiter nutzen. */
  codeMigrationsTable?: string;
  /** Schlüssel für `pg_advisory_lock`; Standard ein fester Wert für alle Hosts (eine Datenbank je Instanz). */
  lockKey?: number;
  /** Nur anzeigen, was offen ist; nichts ausführen, nichts verbuchen. */
  dryRun?: boolean;
  log?: MigrationLog;
};

export type MigrationResult = {
  baseline: 'none' | 'marked' | 'already' | 'empty-database';
  /** Tags der ausgeführten (bzw. im Trockenlauf offenen) SQL-Migrationen. */
  sql: string[];
  /** Namen der ausgeführten (bzw. im Trockenlauf offenen) Code-Migrationen. */
  code: string[];
};

export type DrizzleMigration = {
  tag: string;
  /** `when` aus dem Journal, landet als `created_at` in der Tabelle. */
  folderMillis: number;
  /** sha256 der SQL-Datei, wie drizzle ihn bildet. */
  hash: string;
  statements: string[];
};

export const DEFAULT_LOCK_KEY = 7_260_400;
export const DEFAULT_CODE_MIGRATIONS_TABLE = 'veit_code_migrations';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const QUALIFIED = /^([A-Za-z_][A-Za-z0-9_]*\.)?[A-Za-z_][A-Za-z0-9_]*$/;

function ident(name: string, what: string): string {
  if (!IDENT.test(name)) throw new Error(`migrate: ungültiger Name für ${what}: ${name}`);
  return `"${name}"`;
}

function qualified(name: string, what: string): string {
  if (!QUALIFIED.test(name)) throw new Error(`migrate: ungültiger Name für ${what}: ${name}`);
  return name
    .split('.')
    .map((part) => `"${part}"`)
    .join('.');
}

type Journal = { entries: Array<{ idx: number; when: number; tag: string; breakpoints?: boolean }> };

/** Liest einen drizzle-kit-Ordner so wie `readMigrationFiles` aus drizzle-orm. */
export function readDrizzleMigrations(migrationsFolder: string): DrizzleMigration[] {
  const journalPath = path.join(migrationsFolder, 'meta', '_journal.json');
  let journal: Journal;
  try {
    journal = JSON.parse(readFileSync(journalPath, 'utf8')) as Journal;
  } catch (err) {
    throw new Error(`migrate: Journal nicht lesbar: ${journalPath}`, { cause: err });
  }
  return journal.entries.map((entry) => {
    const file = path.join(migrationsFolder, `${entry.tag}.sql`);
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch (err) {
      throw new Error(`migrate: SQL-Datei fehlt: ${file}`, { cause: err });
    }
    return {
      tag: entry.tag,
      folderMillis: entry.when,
      hash: createHash('sha256').update(text).digest('hex'),
      statements: text.split('--> statement-breakpoint').filter((s) => s.trim() !== ''),
    };
  });
}

function checkCodeMigrations(list: readonly CodeMigration[]): void {
  const seen = new Set<string>();
  for (const m of list) {
    if (!m.name || typeof m.run !== 'function') throw new Error('migrate: Code-Migration ohne name oder run');
    if (seen.has(m.name)) throw new Error(`migrate: Code-Migration doppelt: ${m.name}`);
    seen.add(m.name);
  }
}

async function inTransaction<T>(client: SqlSession, fn: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try {
    const result = await fn();
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

async function tableExists(client: SqlSession, name: string): Promise<boolean> {
  const { rows } = await client.query('SELECT to_regclass($1) AS rel', [name]);
  return rows[0]?.rel != null;
}

/** Führt Baseline, SQL- und Code-Migrationen aus; siehe Kopf der Datei. */
export async function runMigrations(options: RunMigrationsOptions): Promise<MigrationResult> {
  const { client } = options;
  const log: MigrationLog = options.log ?? ((line) => console.log(`[migrate] ${line}`));
  const dryRun = options.dryRun === true;
  const schemaName = options.migrationsSchema ?? 'drizzle';
  const tableName = options.migrationsTable ?? '__drizzle_migrations';
  const migrationsTable = `${ident(schemaName, 'migrationsSchema')}.${ident(tableName, 'migrationsTable')}`;
  const codeTable = qualified(options.codeMigrationsTable ?? DEFAULT_CODE_MIGRATIONS_TABLE, 'codeMigrationsTable');
  const codeMigrations = options.codeMigrations ?? [];
  checkCodeMigrations(codeMigrations);
  const prepare = options.prepare ?? [];
  for (const step of prepare) {
    if (!step.name || typeof step.run !== 'function') throw new Error('migrate: Vorbereitung ohne name oder run');
  }
  const sqlMigrations = options.migrationsFolder ? readDrizzleMigrations(options.migrationsFolder) : [];
  const lockKey = options.lockKey ?? DEFAULT_LOCK_KEY;
  const result: MigrationResult = { baseline: 'none', sql: [], code: [] };

  await client.query('SELECT pg_advisory_lock($1)', [lockKey]);
  try {
    // 0. Vorbereitung (idempotent, jedes Mal)
    for (const step of prepare) {
      if (dryRun) {
        log(`Vorbereitung ${step.name} [Trockenlauf, nicht ausgeführt]`);
        continue;
      }
      log(`Vorbereitung ${step.name}`);
      await inTransaction(client, () =>
        step.run({ client, pool: options.pool, log: (line) => log(`  ${step.name}: ${line}`) }),
      );
    }

    const journalTableExists = await tableExists(client, `${schemaName}.${tableName}`);
    if (!dryRun) {
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${ident(schemaName, 'migrationsSchema')}`);
      await client.query(
        `CREATE TABLE IF NOT EXISTS ${migrationsTable} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`,
      );
    }
    const lastApplied = async (): Promise<number | null> => {
      if (dryRun && !journalTableExists) return null;
      const { rows } = await client.query(`SELECT created_at FROM ${migrationsTable} ORDER BY created_at DESC LIMIT 1`);
      return rows[0]?.created_at == null ? null : Number(rows[0].created_at);
    };

    // 1. Baseline
    let last = await lastApplied();
    if (options.baseline && sqlMigrations.length > 0) {
      const { ifTableExists, tag } = options.baseline;
      const baseline = tag ? sqlMigrations.find((m) => m.tag === tag) : sqlMigrations[0];
      if (!baseline) throw new Error(`migrate: Baseline ${tag} steht nicht im Journal`);
      if (last != null && last >= baseline.folderMillis) {
        result.baseline = 'already';
      } else if (!(await tableExists(client, ifTableExists))) {
        result.baseline = 'empty-database';
        log(`Baseline ${baseline.tag}: ${ifTableExists} fehlt, das Schema wird normal angelegt`);
      } else {
        result.baseline = 'marked';
        log(`Baseline ${baseline.tag}: ${ifTableExists} existiert, nur verbucht (SQL nicht ausgeführt)${dryRun ? ' [Trockenlauf]' : ''}`);
        if (!dryRun) {
          await client.query(`INSERT INTO ${migrationsTable} (hash, created_at) VALUES ($1, $2)`, [
            baseline.hash,
            baseline.folderMillis,
          ]);
        }
        last = baseline.folderMillis;
      }
    }

    // 2. SQL (Regel von drizzle: nur, was jünger ist als der letzte Eintrag)
    const pending = sqlMigrations.filter((m) => last == null || last < m.folderMillis);
    if (pending.length > 0) {
      if (dryRun) {
        for (const m of pending) log(`SQL offen: ${m.tag}`);
      } else {
        await inTransaction(client, async () => {
          for (const m of pending) {
            log(`SQL ${m.tag}`);
            for (const statement of m.statements) await client.query(statement);
            await client.query(`INSERT INTO ${migrationsTable} (hash, created_at) VALUES ($1, $2)`, [m.hash, m.folderMillis]);
          }
        });
      }
      result.sql = pending.map((m) => m.tag);
    }

    // 3. Code
    if (codeMigrations.length > 0) {
      const codeTableExists = await tableExists(client, options.codeMigrationsTable ?? DEFAULT_CODE_MIGRATIONS_TABLE);
      if (!dryRun) {
        await client.query(
          `CREATE TABLE IF NOT EXISTS ${codeTable} (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
        );
      }
      const applied = new Set<string>();
      if (codeTableExists || !dryRun) {
        const { rows } = await client.query(`SELECT id FROM ${codeTable}`);
        for (const row of rows) applied.add(String(row.id));
      }
      const known = new Set(codeMigrations.map((m) => m.name));
      for (const id of applied) {
        if (!known.has(id)) log(`Hinweis: verbuchte Code-Migration ${id} ist nicht mehr in der Liste`);
      }
      for (const m of codeMigrations) {
        if (applied.has(m.name)) continue;
        result.code.push(m.name);
        if (dryRun) {
          log(`Code offen: ${m.name}`);
          continue;
        }
        log(`Code ${m.name}`);
        const step = async () => {
          await m.run({ client, pool: options.pool, log: (line) => log(`  ${m.name}: ${line}`) });
          await client.query(`INSERT INTO ${codeTable} (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [m.name]);
        };
        if (m.transaction === false) await step();
        else await inTransaction(client, step);
      }
    }

    if (result.sql.length === 0 && result.code.length === 0) log('nichts offen');
    return result;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [lockKey]).catch(() => {});
  }
}

/** Pool-Variante: holt eine Verbindung, führt `runMigrations` aus und gibt sie zurück. */
export async function runMigrationsWithPool(
  pool: SqlPool,
  options: Omit<RunMigrationsOptions, 'client' | 'pool'>,
): Promise<MigrationResult> {
  const client = await pool.connect();
  try {
    return await runMigrations({ ...options, client, pool });
  } finally {
    client.release();
  }
}
