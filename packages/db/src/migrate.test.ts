import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { readDrizzleMigrations, runMigrations, type CodeMigration, type SqlSession } from './migrate.js';

const databaseUrl = process.env.DATABASE_URL;

/** Legt einen drizzle-kit-artigen Ordner an. */
function writeMigrations(dir: string, entries: Array<{ tag: string; when: number; sql: string }>): void {
  mkdirSync(path.join(dir, 'meta'), { recursive: true });
  writeFileSync(
    path.join(dir, 'meta', '_journal.json'),
    JSON.stringify({
      version: '7',
      dialect: 'postgresql',
      entries: entries.map((e, idx) => ({ idx, version: '7', when: e.when, tag: e.tag, breakpoints: true })),
    }),
  );
  for (const e of entries) writeFileSync(path.join(dir, `${e.tag}.sql`), e.sql);
}

describe('readDrizzleMigrations', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'veit-migrate-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('liest Journal, teilt an statement-breakpoint und bildet den Hash wie drizzle', () => {
    const sql = 'CREATE TABLE a (id int);\n--> statement-breakpoint\nCREATE TABLE b (id int);\n';
    writeMigrations(dir, [{ tag: '0000_init', when: 1000, sql }]);
    const [m] = readDrizzleMigrations(dir);
    assert.equal(m.tag, '0000_init');
    assert.equal(m.folderMillis, 1000);
    assert.equal(m.statements.length, 2);
    assert.equal(m.hash, createHash('sha256').update(sql).digest('hex'));
  });

  it('meldet eine fehlende SQL-Datei mit Pfad', () => {
    writeMigrations(dir, [{ tag: '0000_init', when: 1000, sql: 'SELECT 1;' }]);
    writeFileSync(
      path.join(dir, 'meta', '_journal.json'),
      JSON.stringify({ entries: [{ idx: 0, when: 1, tag: '0001_fehlt' }] }),
    );
    assert.throws(() => readDrizzleMigrations(dir), /0001_fehlt\.sql/);
  });
});

describe('runMigrations ohne Datenbank', () => {
  const session: SqlSession = { query: async () => ({ rows: [] }) };

  it('lehnt Vorbereitungsschritte ohne Namen ab', async () => {
    await assert.rejects(runMigrations({ client: session, prepare: [{ name: '', run: async () => {} }] }), /Vorbereitung ohne name/);
  });

  it('lehnt doppelte Code-Migrationen ab, bevor etwas läuft', async () => {
    const m: CodeMigration = { name: 'x', run: async () => {} };
    await assert.rejects(runMigrations({ client: session, codeMigrations: [m, m] }), /doppelt: x/);
  });

  it('lehnt ungültige Tabellennamen ab', async () => {
    await assert.rejects(runMigrations({ client: session, codeMigrationsTable: 'x; DROP TABLE y' }), /ungültiger Name/);
  });
});

describe('runMigrations gegen Postgres', { skip: databaseUrl ? false : 'DATABASE_URL is not set' }, () => {
  const schema = `migrate_test_${randomBytes(4).toString('hex')}`;
  const journalSchema = `${schema}_drizzle`;
  const lockKey = 1_000_000 + Math.floor(Math.random() * 1_000_000);
  let pool: pg.Pool;
  let dir: string;
  const lines: string[] = [];
  const log = (line: string) => void lines.push(line);

  const base = { migrationsSchema: journalSchema, lockKey, log, codeMigrationsTable: `${schema}.veit_code_migrations` };

  before(async () => {
    const admin = new pg.Pool({ connectionString: databaseUrl });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
    dir = mkdtempSync(path.join(tmpdir(), 'veit-migrate-pg-'));
  });

  after(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.query(`DROP SCHEMA IF EXISTS ${journalSchema} CASCADE`);
    await pool.end();
    rmSync(dir, { recursive: true, force: true });
  });

  async function withClient<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const c = await pool.connect();
    try {
      return await fn(c);
    } finally {
      c.release();
    }
  }

  it('verbucht die Baseline nur, wenn das Schema schon existiert', async () => {
    // Bestehende Datenbank: Tabelle aus der Zeit vor drizzle-Migrationen.
    await pool.query('CREATE TABLE wallets (id serial PRIMARY KEY, name text)');
    writeMigrations(dir, [
      { tag: '0000_baseline', when: 1000, sql: 'CREATE TABLE wallets (id serial PRIMARY KEY, name text);' },
      { tag: '0001_add_note', when: 2000, sql: 'ALTER TABLE wallets ADD COLUMN note text;' },
    ]);
    const result = await withClient((client) =>
      runMigrations({ ...base, client, migrationsFolder: dir, baseline: { ifTableExists: `${schema}.wallets` } }),
    );
    assert.equal(result.baseline, 'marked');
    assert.deepEqual(result.sql, ['0001_add_note']);
    const cols = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'wallets' ORDER BY 1`,
      [schema],
    );
    assert.deepEqual(cols.rows.map((r) => r.column_name), ['id', 'name', 'note']);
    const journal = await pool.query(`SELECT created_at FROM ${journalSchema}.__drizzle_migrations ORDER BY id`);
    assert.deepEqual(journal.rows.map((r) => Number(r.created_at)), [1000, 2000]);
  });

  it('läuft ein zweites Mal ohne Wirkung', async () => {
    const result = await withClient((client) =>
      runMigrations({ ...base, client, migrationsFolder: dir, baseline: { ifTableExists: `${schema}.wallets` } }),
    );
    assert.deepEqual(result, { baseline: 'already', sql: [], code: [] });
  });

  it('führt Code-Migrationen einmal aus und rollt eine fehlschlagende zurück', async () => {
    const calls: string[] = [];
    const codeMigrations: CodeMigration[] = [
      {
        name: '0001_fill_note',
        run: async ({ client }) => {
          calls.push('fill');
          await client.query(`INSERT INTO wallets (name, note) VALUES ('a', 'x')`);
        },
      },
      {
        name: '0002_kaputt',
        run: async ({ client }) => {
          calls.push('kaputt');
          await client.query(`INSERT INTO wallets (name) VALUES ('b')`);
          throw new Error('absichtlich');
        },
      },
    ];
    await assert.rejects(
      withClient((client) => runMigrations({ ...base, client, migrationsFolder: dir, codeMigrations })),
      /absichtlich/,
    );
    const names = await pool.query('SELECT name FROM wallets ORDER BY id');
    assert.deepEqual(names.rows.map((r) => r.name), ['a']);
    const applied = await pool.query(`SELECT id FROM ${schema}.veit_code_migrations ORDER BY id`);
    assert.deepEqual(applied.rows.map((r) => r.id), ['0001_fill_note']);

    // Repariert: nur die offene läuft.
    codeMigrations[1] = { name: '0002_kaputt', run: async () => void calls.push('repariert') };
    const result = await withClient((client) => runMigrations({ ...base, client, migrationsFolder: dir, codeMigrations }));
    assert.deepEqual(result.code, ['0002_kaputt']);
    assert.deepEqual(calls, ['fill', 'kaputt', 'repariert']);
  });

  it('legt auf leerer Datenbank das Schema an und zeigt im Trockenlauf nur an', async () => {
    const empty = `${schema}_leer`;
    const emptyJournal = `${empty}_drizzle`;
    const emptyDir = mkdtempSync(path.join(tmpdir(), 'veit-migrate-empty-'));
    writeMigrations(emptyDir, [
      { tag: '0000_baseline', when: 1000, sql: `CREATE TABLE ${empty}.wallets (id serial PRIMARY KEY);` },
      { tag: '0001_more', when: 2000, sql: `CREATE TABLE ${empty}.more (id int);\n--> statement-breakpoint\nCREATE INDEX ON ${empty}.more (id);` },
    ]);
    await pool.query(`CREATE SCHEMA ${empty}`);
    try {
      const opts = {
        lockKey,
        log,
        migrationsSchema: emptyJournal,
        migrationsFolder: emptyDir,
        baseline: { ifTableExists: `${empty}.wallets` },
      };
      const dry = await withClient((client) => runMigrations({ ...opts, client, dryRun: true }));
      assert.equal(dry.baseline, 'empty-database');
      assert.deepEqual(dry.sql, ['0000_baseline', '0001_more']);
      const noJournal = await pool.query('SELECT to_regclass($1) AS rel', [`${emptyJournal}.__drizzle_migrations`]);
      assert.equal(noJournal.rows[0].rel, null);

      const real = await withClient((client) => runMigrations({ ...opts, client }));
      assert.deepEqual(real.sql, ['0000_baseline', '0001_more']);
      const tables = await pool.query(`SELECT to_regclass($1) AS a, to_regclass($2) AS b`, [`${empty}.wallets`, `${empty}.more`]);
      assert.notEqual(tables.rows[0].a, null);
      assert.notEqual(tables.rows[0].b, null);
    } finally {
      await pool.query(`DROP SCHEMA IF EXISTS ${empty} CASCADE`);
      await pool.query(`DROP SCHEMA IF EXISTS ${emptyJournal} CASCADE`);
      rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it('führt Vorbereitungsschritte bei jedem Lauf vor den SQL-Migrationen aus, im Trockenlauf nicht', async () => {
    const owned = `${schema}_prep`;
    const ownedJournal = `${owned}_drizzle`;
    const prepDir = mkdtempSync(path.join(tmpdir(), 'veit-migrate-prep-'));
    // Die eigene Migration verweist auf eine Tabelle, die ein anderes Paket idempotent anlegt.
    writeMigrations(prepDir, [
      { tag: '0000_baseline', when: 1000, sql: `CREATE TABLE ${owned}.items (id int PRIMARY KEY, user_id int REFERENCES ${owned}.users(id));` },
    ]);
    const runs: string[] = [];
    const prepare = [
      {
        name: 'paket-schema',
        run: async ({ client }: { client: SqlSession }) => {
          runs.push('paket-schema');
          await client.query(`CREATE SCHEMA IF NOT EXISTS ${owned}`);
          await client.query(`CREATE TABLE IF NOT EXISTS ${owned}.users (id int PRIMARY KEY)`);
        },
      },
    ];
    const opts = { lockKey, log, prepare, migrationsSchema: ownedJournal, migrationsFolder: prepDir };
    try {
      const dry = await withClient((client) => runMigrations({ ...opts, client, dryRun: true }));
      assert.deepEqual(dry.sql, ['0000_baseline']);
      assert.deepEqual(runs, []);
      const first = await withClient((client) => runMigrations({ ...opts, client }));
      assert.deepEqual(first.sql, ['0000_baseline']);
      const second = await withClient((client) => runMigrations({ ...opts, client }));
      assert.deepEqual(second, { baseline: 'none', sql: [], code: [] });
      assert.deepEqual(runs, ['paket-schema', 'paket-schema']);
      const items = await pool.query('SELECT to_regclass($1) AS rel', [`${owned}.items`]);
      assert.notEqual(items.rows[0].rel, null);
    } finally {
      await pool.query(`DROP SCHEMA IF EXISTS ${owned} CASCADE`);
      await pool.query(`DROP SCHEMA IF EXISTS ${ownedJournal} CASCADE`);
      rmSync(prepDir, { recursive: true, force: true });
    }
  });

  it('rollt alle SQL-Migrationen eines Laufs zurück, wenn eine scheitert', async () => {
    writeMigrations(dir, [
      { tag: '0000_baseline', when: 1000, sql: 'CREATE TABLE wallets (id serial PRIMARY KEY, name text);' },
      { tag: '0001_add_note', when: 2000, sql: 'ALTER TABLE wallets ADD COLUMN note text;' },
      { tag: '0002_ok', when: 3000, sql: 'CREATE TABLE ok_table (id int);' },
      { tag: '0003_kaputt', when: 4000, sql: 'ALTER TABLE gibt_es_nicht ADD COLUMN x int;' },
    ]);
    await assert.rejects(withClient((client) => runMigrations({ ...base, client, migrationsFolder: dir })));
    const ok = await pool.query('SELECT to_regclass($1) AS rel', [`${schema}.ok_table`]);
    assert.equal(ok.rows[0].rel, null);
    const journal = await pool.query(`SELECT count(*)::int AS n FROM ${journalSchema}.__drizzle_migrations`);
    assert.equal(journal.rows[0].n, 2);
  });
});
