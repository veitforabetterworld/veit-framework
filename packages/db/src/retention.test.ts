import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { VEIT_RETENTION_DAYS, retentionDeleteSql, runRetention, validateRetentionRules } from './retention.js';

describe('retention', () => {
  it('baut Stapel-SQL mit Standardfrist und Bedingung', () => {
    const { text, values } = retentionDeleteSql({ table: 'agent_runs', column: 'created_at', where: "status <> 'running'" });
    assert.match(text, /^DELETE FROM "agent_runs" WHERE ctid IN \(SELECT ctid FROM "agent_runs" WHERE "created_at" < NOW\(\)/);
    assert.match(text, /AND \(status <> 'running'\) LIMIT 5000\)$/);
    assert.deepEqual(values, [VEIT_RETENTION_DAYS.logs]);
    assert.match(retentionDeleteSql({ table: 'public.jobs', column: 'finished_at', days: 7 }).text, /"public"\."jobs"/);
  });

  it('lehnt unsichere Bezeichner und Fristen ab', () => {
    assert.throws(() => validateRetentionRules([{ table: 'x; drop', column: 'c' }]));
    assert.throws(() => validateRetentionRules([{ table: 'x', column: 'C"' }]));
    assert.throws(() => validateRetentionRules([{ table: 'x', column: 'c', days: 0 }]));
    assert.throws(() => validateRetentionRules([{ table: 'x', column: 'c', where: '1=1; drop table y' }]));
  });

  it('löscht in Stapeln, bis ein Stapel nicht voll ist', async () => {
    const counts = [5000, 5000, 12, 0];
    const calls: string[] = [];
    const db = {
      query: async (text: string) => {
        calls.push(text);
        return { rowCount: counts.shift() ?? 0 };
      },
    };
    const result = await runRetention(db as never, [
      { table: 'a', column: 't' },
      { table: 'b', column: 't' },
    ]);
    assert.deepEqual(result, [
      { table: 'a', deleted: 10012 },
      { table: 'b', deleted: 0 },
    ]);
    assert.equal(calls.length, 4);
  });
});
