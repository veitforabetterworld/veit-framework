#!/usr/bin/env node
/**
 * veit-db-migrate: der gemeinsame Runner aus `@veit/db/migrate` als Befehl, für `MIGRATE_CMD` in `deploy/release.conf`.
 *
 *   veit-db-migrate --migrations apps/api/drizzle \
 *     [--code apps/api/dist/code-migrations.js] [--code-table veit_code_migrations] \
 *     [--baseline-table public.wallets [--baseline-tag 0000_baseline]] \
 *     [--database-url URL] [--dry-run]
 *
 * `--code` ist ein ES-Modul mit `export const codeMigrations = [...]` (oder `export default [...]`).
 * Ohne `--database-url` gilt `DATABASE_URL`; `release.sh` setzt es aus der Instanz-Datei.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { runMigrations, type CodeMigration } from './migrate.js';

type Args = {
  migrations?: string;
  code?: string;
  codeTable?: string;
  baselineTable?: string;
  baselineTag?: string;
  databaseUrl?: string;
  dryRun: boolean;
};

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false };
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
      case '--baseline-table': args.baselineTable = value(); break;
      case '--baseline-tag': args.baselineTag = value(); break;
      case '--database-url': args.databaseUrl = value(); break;
      case '--dry-run': args.dryRun = true; break;
      case '-h':
      case '--help':
        console.log('veit-db-migrate --migrations DIR [--code MODUL] [--baseline-table TABELLE] [--dry-run]');
        process.exit(0);
        break;
      default:
        throw new Error(`veit-db-migrate: unbekanntes Argument ${a}`);
    }
  }
  return args;
}

async function loadCodeMigrations(file: string): Promise<CodeMigration[]> {
  const mod = (await import(pathToFileURL(path.resolve(file)).href)) as {
    codeMigrations?: CodeMigration[];
    default?: CodeMigration[];
  };
  const list = mod.codeMigrations ?? mod.default;
  if (!Array.isArray(list)) throw new Error(`veit-db-migrate: ${file} exportiert kein codeMigrations-Array`);
  return list;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const connectionString = args.databaseUrl ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('veit-db-migrate: DATABASE_URL fehlt');
  if (!args.migrations && !args.code) throw new Error('veit-db-migrate: --migrations oder --code angeben');
  const codeMigrations = args.code ? await loadCodeMigrations(args.code) : [];
  const client = new pg.Client({ connectionString, application_name: 'veit-db-migrate' });
  await client.connect();
  try {
    const result = await runMigrations({
      client,
      migrationsFolder: args.migrations ? path.resolve(args.migrations) : undefined,
      codeMigrations,
      codeMigrationsTable: args.codeTable,
      baseline: args.baselineTable ? { ifTableExists: args.baselineTable, tag: args.baselineTag } : undefined,
      dryRun: args.dryRun,
    });
    console.log(
      `[migrate] fertig${args.dryRun ? ' (Trockenlauf)' : ''}: Baseline ${result.baseline}, SQL ${result.sql.length}, Code ${result.code.length}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  if (err instanceof Error && err.cause) console.error(err.cause);
  process.exit(1);
});
