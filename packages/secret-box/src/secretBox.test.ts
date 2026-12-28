import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import type { Pool, PoolClient } from 'pg';
import { SecretBoxError, createSecretBox } from './index.js';
import { ReencryptError, reencryptRows, type SqlClient, type SqlPool, type SqlQuery } from './rotate.js';

/** Sprachassistent apps/api/src/secrets.ts encrypt('gsk_live_123'), CREDENTIALS_KEY=test-material. */
const SPRACHASSISTENT_ENC1 =
  'enc1:eyJpdiI6InptYU1TRGJJKzBHd3ZqSm8iLCJ0YWciOiJHaEx3ekVadWFFOTMvdjFja0lSd0pnPT0iLCJkIjoiUjE2RnFyNzlEWmJsbjJ0RSJ9';
/** Sprachassistent's decrypt (apps/api/src/secrets.ts), copied: the Node and Rust readers there must keep working. */
function sprachassistentDecrypt(stored: string, material: string): string {
  if (!stored || !stored.startsWith('enc1:')) return stored;
  const key = createHash('sha256').update(`${material.trim()}|sprachassistent-credentials`).digest();
  const payload = JSON.parse(Buffer.from(stored.slice(5), 'base64').toString('utf8')) as { iv: string; tag: string; d: string };
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('unreadable');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(payload.d, 'base64')), decipher.final()]).toString('utf8');
}

describe('createSecretBox', () => {
  const box = createSecretBox({ key: 'test-material', context: 'sprachassistent-credentials' });

  it('round-trips and writes enc1:', () => {
    const stored = box.encrypt('geheim');
    assert.match(stored, /^enc1:/);
    assert.equal(box.isEncrypted(stored), true);
    assert.equal(box.decrypt(stored), 'geheim');
    assert.equal(box.encrypt(''), '');
    assert.equal(box.decrypt(''), '');
  });

  it('reads what sprachassistent wrote, and sprachassistent reads what it writes', () => {
    assert.equal(box.decrypt(SPRACHASSISTENT_ENC1), 'gsk_live_123');
    assert.equal(sprachassistentDecrypt(box.encrypt('gsk_live_123'), 'test-material'), 'gsk_live_123');
    // Material is trimmed like there (and in src/secrets.rs).
    assert.equal(createSecretBox({ key: ' test-material\n', context: 'sprachassistent-credentials' }).decrypt(SPRACHASSISTENT_ENC1), 'gsk_live_123');
  });

  it('reads no other format and no plain text', () => {
    for (const value of ['plain', 'enc1:kaputt', SPRACHASSISTENT_ENC1.slice(5)]) {
      assert.throws(() => box.decrypt(value), (e: unknown) => e instanceof SecretBoxError && e.code === 'secret_box.not_encrypted');
      assert.equal(box.isEncrypted(value), false);
    }
    const other = createSecretBox({ key: 'test-material', context: 'other' });
    assert.throws(() => other.decrypt(SPRACHASSISTENT_ENC1), (e: unknown) => e instanceof SecretBoxError && e.code === 'secret_box.unreadable');
  });

  it('reads the key on every call', () => {
    let material = '';
    const live = createSecretBox({ key: () => material, context: 'c' });
    assert.equal(live.enabled(), false);
    assert.throws(() => live.encrypt('x'), (e: unknown) => e instanceof SecretBoxError && e.code === 'secret_box.no_key');
    material = 'a';
    const stored = live.encrypt('x');
    assert.equal(live.enabled(), true);
    material = 'b';
    assert.throws(() => live.decrypt(stored));
    material = 'a';
    assert.equal(live.decrypt(stored), 'x');
  });
});

/** An in-memory table behind the SQL that reencryptRows sends. */
function fakeDb(initial: Record<string, unknown>) {
  let committed = new Map(Object.entries(initial));
  let working = new Map(committed);
  const log: string[] = [];
  const query: SqlQuery = async (text, params = []) => {
    log.push(text.split(' ')[0]);
    if (text === 'BEGIN') working = new Map(committed);
    else if (text === 'COMMIT') committed = new Map(working);
    else if (text === 'ROLLBACK') working = new Map(committed);
    else if (text.startsWith('SELECT')) {
      return { rows: [...working].filter(([, v]) => v !== null).map(([id, value]) => ({ id, value })) };
    } else if (text.startsWith('UPDATE')) working.set(String(params[0]), params[1]);
    return { rows: [] };
  };
  return { query, log, value: (id: string) => committed.get(id) };
}

describe('reencryptRows', () => {
  const box = createSecretBox({ key: 'new-material', context: 'host-mfa' });
  const old = createSecretBox({ key: 'old-material', context: 'host-mfa' });
  const older = createSecretBox({ key: 'older-material', context: 'host' });
  const foreign = createSecretBox({ key: 'foreign', context: 'host-mfa' }).encrypt('x');
  const from = [old, older];

  it('moves values to the new key and keeps current ones, in one transaction', async () => {
    const current = box.encrypt('KEEP');
    const db = fakeDb({ 1: old.encrypt('one'), 2: current, 3: '', 4: older.encrypt('four'), 5: null });
    const result = await reencryptRows({ client: db.query, table: 'users', idColumn: 'id', column: 'secret', box, from });
    assert.deepEqual(result, { converted: 2, alreadyCurrent: 1, empty: 1, failed: [], committed: true });
    assert.equal(box.decrypt(String(db.value('1'))), 'one');
    assert.equal(db.value('2'), current);
    assert.equal(box.decrypt(String(db.value('4'))), 'four');
    assert.deepEqual(db.log, ['BEGIN', 'SELECT', 'UPDATE', 'UPDATE', 'COMMIT']);
  });

  it('commits nothing when a value fails, unless allowed', async () => {
    const stored = old.encrypt('one');
    const db = fakeDb({ 1: stored, 2: foreign, 3: 'plain' });
    await assert.rejects(
      reencryptRows({ client: db.query, table: 'users', idColumn: 'id', column: 'c', box, from }),
      (e: unknown) => e instanceof ReencryptError && e.result.failed.map((f) => f.id).join() === '2,3' && !e.result.committed,
    );
    assert.equal(db.value('1'), stored);
    const partial = await reencryptRows({ client: db.query, table: 'users', idColumn: 'id', column: 'c', box, from, allowFailures: true });
    assert.equal(partial.converted, 1);
    assert.equal(box.decrypt(String(db.value('1'))), 'one');
  });

  it('counts only in a dry run', async () => {
    const stored = old.encrypt('one');
    const db = fakeDb({ 1: stored });
    const result = await reencryptRows({ client: { query: db.query }, table: 'users', idColumn: 'id', column: 'c', box, from, dryRun: true });
    assert.equal(result.converted, 1);
    assert.equal(result.committed, false);
    assert.equal(db.value('1'), stored);
  });

  it('converts fields of a JSON column', async () => {
    const db = fakeDb({ 1: { token: old.encrypt('t'), name: 'x' }, 2: JSON.stringify({ token: '' }) });
    const result = await reencryptRows({ client: db.query, table: 'mcp_servers', idColumn: 'id', column: 'config', box, from, jsonFields: ['token'] });
    assert.equal(result.converted, 1);
    assert.equal(result.empty, 1);
    const doc = JSON.parse(String(db.value('1'))) as { token: string; name: string };
    assert.equal(doc.name, 'x');
    assert.equal(box.decrypt(doc.token), 't');
  });

  it('rejects odd identifiers', async () => {
    await assert.rejects(reencryptRows({ client: fakeDb({}).query, table: 'users; drop', idColumn: 'id', column: 'c', box, from }));
  });

  it('takes pg types', () => {
    // Compile-time only: pg's Pool and PoolClient fit the options.
    const asPool = (pool: Pool): SqlPool => pool;
    const asClient = (client: PoolClient): SqlClient => client;
    assert.equal(typeof asPool, 'function');
    assert.equal(typeof asClient, 'function');
  });
});
