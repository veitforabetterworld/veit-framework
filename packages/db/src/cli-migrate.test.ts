import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { EXIT_PENDING, hasPending, loadEnvFiles, parseArgs } from './cli-migrate.js';

const databaseUrl = process.env.DATABASE_URL;
const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cli-migrate.ts');

describe('veit-db-migrate Argumente', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'veit-cli-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('nimmt --env-file mehrfach, in Reihenfolge', () => {
    const args = parseArgs(['--migrations', 'm', '--env-file', 'a.env', '--env-file-if-exists', 'b.env']);
    assert.deepEqual(args.envFiles, [
      { file: 'a.env', optional: false },
      { file: 'b.env', optional: true },
    ]);
    assert.throws(() => parseArgs(['--gibts-nicht']), /unbekanntes Argument/);
  });

  it('--check ist ein Trockenlauf; offen ist SQL, Code oder eine zu verbuchende Baseline', () => {
    const args = parseArgs(['--migrations', 'm', '--check']);
    assert.equal(args.check, true);
    assert.equal(args.dryRun, true);
    assert.equal(parseArgs(['--migrations', 'm']).check, false);
    assert.equal(EXIT_PENDING, 3);
    assert.equal(hasPending({ baseline: 'already', sql: [], code: [] }), false);
    assert.equal(hasPending({ baseline: 'none', sql: [], code: [] }), false);
    assert.equal(hasPending({ baseline: 'none', sql: ['0001_x'], code: [] }), true);
    assert.equal(hasPending({ baseline: 'already', sql: [], code: ['0001_y'] }), true);
    assert.equal(hasPending({ baseline: 'marked', sql: [], code: [] }), true);
  });

  it('lädt Env-Dateien, ohne gesetzte Variablen zu überschreiben', () => {
    writeFileSync(path.join(dir, 'a.env'), 'VEIT_CLI_A=aus-a\nVEIT_CLI_B=aus-a\n');
    writeFileSync(path.join(dir, 'b.env'), 'VEIT_CLI_B=aus-b\nVEIT_CLI_C=aus-b\n');
    process.env.VEIT_CLI_C = 'schon-gesetzt';
    loadEnvFiles([
      { file: path.join(dir, 'a.env'), optional: false },
      { file: path.join(dir, 'fehlt.env'), optional: true },
      { file: path.join(dir, 'b.env'), optional: false },
    ]);
    assert.equal(process.env.VEIT_CLI_A, 'aus-a');
    assert.equal(process.env.VEIT_CLI_B, 'aus-a');
    assert.equal(process.env.VEIT_CLI_C, 'schon-gesetzt');
    assert.throws(() => loadEnvFiles([{ file: path.join(dir, 'fehlt.env'), optional: false }]), /Env-Datei fehlt/);
  });
});

describe('veit-db-migrate gegen Postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'veit-cli-pg-'));
  const schema = `cli_test_${Math.random().toString(16).slice(2, 10)}`;
  after(async () => {
    const pool = new pg.Pool({ connectionString: databaseUrl });
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.query(`DROP SCHEMA IF EXISTS ${schema}_drizzle CASCADE`);
    await pool.query(`DROP SCHEMA IF EXISTS ${schema}_pre CASCADE`);
    await pool.end();
    rmSync(dir, { recursive: true, force: true });
  });

  it('liest DATABASE_URL erst nach dem Code-Modul, reicht den Pool weiter und beendet sich trotz offener Handles', () => {
    mkdirSync(path.join(dir, 'drizzle', 'meta'), { recursive: true });
    writeFileSync(
      path.join(dir, 'drizzle', 'meta', '_journal.json'),
      JSON.stringify({ entries: [{ idx: 0, when: 1000, tag: '0000_init' }] }),
    );
    writeFileSync(path.join(dir, 'drizzle', '0000_init.sql'), `CREATE SCHEMA ${schema};\n--> statement-breakpoint\nCREATE TABLE ${schema}.t (id int);`);
    // Das Modul setzt DATABASE_URL beim Laden (wie ein Modul, das .env liest) und hält einen Timer offen
    // (wie ein App-Pool ohne allowExitOnIdle).
    writeFileSync(
      path.join(dir, 'code.mjs'),
      `process.env.DATABASE_URL = process.env.VEIT_TEST_URL;
setInterval(() => {}, 60_000);
export const prepareSteps = [
  { name: 'vorher', run: async ({ client, log }) => { await client.query('CREATE SCHEMA IF NOT EXISTS ${schema}_pre'); log('vorbereitet'); } },
];
export const codeMigrations = [
  { name: '0001_pool', transaction: false, run: async ({ pool, log }) => {
      await pool.query('INSERT INTO ${schema}.t VALUES (1)');
      log('über den Pool');
  } },
  { name: '0002_client', run: async ({ client }) => { await client.query('INSERT INTO ${schema}.t VALUES (2)'); } },
];`,
    );
    const env: NodeJS.ProcessEnv = { ...process.env, VEIT_TEST_URL: databaseUrl };
    delete env.DATABASE_URL;
    const run = (...extra: string[]) =>
      spawnSync(
        process.execPath,
        ['--import', 'tsx', cli, '--migrations', path.join(dir, 'drizzle'), '--code', path.join(dir, 'code.mjs'), '--code-table', `${schema}.veit_code_migrations`, '--migrations-schema', `${schema}_drizzle`, ...extra],
        { env, encoding: 'utf8', timeout: 30_000 },
      );
    const before = run('--check');
    assert.equal(before.status, EXIT_PENDING, before.stderr + before.stdout);
    assert.match(before.stdout, /Prüfung: Migration offen/);
    const res = run();
    assert.equal(res.status, 0, res.stderr + res.stdout);
    assert.match(res.stdout, /SQL 1, Code 2/);
    assert.match(res.stdout, /über den Pool/);
    assert.match(res.stdout, /Vorbereitung vorher/);
    assert.match(res.stdout, /vorbereitet/);
    const afterwards = run('--check');
    assert.equal(afterwards.status, 0, afterwards.stderr + afterwards.stdout);
    assert.match(afterwards.stdout, /Prüfung: keine offene Migration/);
  });
});
