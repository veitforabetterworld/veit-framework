#!/usr/bin/env node
/**
 * veit-db-migrate: der gemeinsame Runner aus `@veit/db/migrate` als Befehl, für `MIGRATE_CMD` in `deploy/release.conf`.
 *
 *   veit-db-migrate --migrations apps/api/drizzle \
 *     [--code apps/api/dist/code-migrations.js] [--code-table veit_code_migrations] [--migrations-schema drizzle] \
 *     [--baseline-table public.wallets [--baseline-tag 0000_baseline]] \
 *     [--env-file .env] [--env-file-if-exists apps/api/.env] [--database-url URL] [--dry-run | --check]
 *
 * Reihenfolge: erst die Env-Dateien (mehrfach möglich; schon gesetzte Variablen bleiben), dann das Code-Modul (es darf
 * beim Laden selbst eine .env lesen), erst danach wird `DATABASE_URL` gelesen. `--code` ist ein ES-Modul mit
 * `export const codeMigrations = [...]` (oder `export default [...]`); jede Migration bekommt `{ client, pool, log }`.
 * Exportiert es zusätzlich `prepareSteps` (`PrepareStep[]`), laufen diese idempotenten Schritte bei jedem Lauf vor den
 * SQL-Migrationen (z. B. das Schema-SQL der Framework-Pakete, auf das die eigenen Tabellen verweisen).
 * Der Befehl beendet sich nach dem Lauf selbst, auch wenn das Code-Modul eigene Pools offen hält.
 *
 * `--check`: wie `--dry-run` (nichts ausführen, nichts verbuchen), dazu ein Exitcode für Skripte wie release.sh:
 * 0 = nichts offen, 3 (`EXIT_PENDING`) = SQL- oder Code-Migrationen offen oder die Baseline würde verbucht, alles
 * andere = Fehler (der Aufrufer weiß dann nichts und sichert). Die idempotenten `prepareSteps` zählen nicht als offen.
 */
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { runMigrations, type CodeMigration, type MigrationResult, type PrepareStep } from './migrate.js';

type Args = {
  migrations?: string;
  code?: string;
  codeTable?: string;
  migrationsSchema?: string;
  baselineTable?: string;
  baselineTag?: string;
  databaseUrl?: string;
  envFiles: Array<{ file: string; optional: boolean }>;
  dryRun: boolean;
  check: boolean;
};

/** Exitcode von `--check`, wenn etwas offen ist (0 = nichts offen, alles andere = Fehler). */
export const EXIT_PENDING = 3;

/** Steht nach einem Trockenlauf etwas an, das die Datenbank ändert (oder die Baseline verbucht)? */
export function hasPending(result: MigrationResult): boolean {
  return result.sql.length > 0 || result.code.length > 0 || result.baseline === 'marked';
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, check: false, envFiles: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`veit-db-migrate: ${a} braucht einen Wert`);
      return v;
    };
    switch (a) {
      case '--migrations': args.migrations = value(); break;
      case '--code': args.code = value(); break;
      case '--code-table': args.codeTable = value(); break;
      case '--migrations-schema': args.migrationsSchema = value(); break;
      case '--baseline-table': args.baselineTable = value(); break;
      case '--baseline-tag': args.baselineTag = value(); break;
      case '--database-url': args.databaseUrl = value(); break;
      case '--env-file': args.envFiles.push({ file: value(), optional: false }); break;
      case '--env-file-if-exists': args.envFiles.push({ file: value(), optional: true }); break;
      case '--dry-run': args.dryRun = true; break;
      case '--check': args.check = true; args.dryRun = true; break;
      case '-h':
      case '--help':
        console.log(
          'veit-db-migrate --migrations DIR [--code MODUL] [--baseline-table TABELLE] [--env-file DATEI]... [--dry-run | --check]',
        );
        process.exit(0);
        break;
      default:
        throw new Error(`veit-db-migrate: unbekanntes Argument ${a}`);
    }
  }
  return args;
}

/** Lädt Env-Dateien in der angegebenen Reihenfolge; vorhandene Variablen werden nicht überschrieben. */
export function loadEnvFiles(files: Args['envFiles']): void {
  for (const { file, optional } of files) {
    if (!existsSync(file)) {
      if (optional) continue;
      throw new Error(`veit-db-migrate: Env-Datei fehlt: ${file}`);
    }
    process.loadEnvFile(file);
  }
}

async function loadCodeModule(file: string): Promise<{ codeMigrations: CodeMigration[]; prepareSteps: PrepareStep[] }> {
  const mod = (await import(pathToFileURL(path.resolve(file)).href)) as {
    codeMigrations?: CodeMigration[];
    default?: CodeMigration[];
    prepareSteps?: PrepareStep[];
  };
  const prepareSteps = mod.prepareSteps ?? [];
  if (!Array.isArray(prepareSteps)) throw new Error(`veit-db-migrate: prepareSteps in ${file} ist kein Array`);
  const list = mod.codeMigrations ?? mod.default ?? (mod.prepareSteps ? [] : undefined);
  if (!Array.isArray(list)) throw new Error(`veit-db-migrate: ${file} exportiert kein codeMigrations-Array`);
  return { codeMigrations: list, prepareSteps };
}

/** Führt den Lauf aus und liefert den Exitcode. */
async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.migrations && !args.code) throw new Error('veit-db-migrate: --migrations oder --code angeben');
  loadEnvFiles(args.envFiles);
  const { codeMigrations, prepareSteps } = args.code
    ? await loadCodeModule(args.code)
    : { codeMigrations: [], prepareSteps: [] };
  const connectionString = args.databaseUrl ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('veit-db-migrate: DATABASE_URL fehlt (Umgebung, --env-file oder --database-url)');
  const pool = new pg.Pool({ connectionString, application_name: 'veit-db-migrate', max: 4 });
  const client = await pool.connect();
  try {
    const result = await runMigrations({
      client,
      pool,
      migrationsFolder: args.migrations ? path.resolve(args.migrations) : undefined,
      codeMigrations,
      prepare: prepareSteps,
      codeMigrationsTable: args.codeTable,
      migrationsSchema: args.migrationsSchema,
      baseline: args.baselineTable ? { ifTableExists: args.baselineTable, tag: args.baselineTag } : undefined,
      dryRun: args.dryRun,
    });
    console.log(
      `[migrate] fertig${args.dryRun ? ' (Trockenlauf)' : ''}: Baseline ${result.baseline}, SQL ${result.sql.length}, Code ${result.code.length}`,
    );
    if (!args.check) return 0;
    const pending = hasPending(result);
    console.log(`[migrate] Prüfung: ${pending ? 'Migration offen' : 'keine offene Migration'}`);
    return pending ? EXIT_PENDING : 0;
  } finally {
    client.release();
    await pool.end();
  }
}

function invokedDirectly(): boolean {
  try {
    return !!process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
}

const isMain = invokedDirectly();
if (isMain) {
  main().then(
    // Pools, die das Code-Modul selbst angelegt hat, sollen den Prozess nicht offen halten.
    (code) => process.exit(code),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      if (err instanceof Error && err.cause) console.error(err.cause);
      process.exit(1);
    },
  );
}
