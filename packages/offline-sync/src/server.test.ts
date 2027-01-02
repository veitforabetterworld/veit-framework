import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { saveChanges, savePatch, syncSaved, SyncRefused } from './server.js';

describe('saving', () => {
  const save = async (change: string) => {
    if (change === 'refused') throw new SyncRefused('name_required');
    if (change === 'bug') throw new Error('bug');
    if (change === 'lost') throw Object.assign(new Error('query'), { cause: { code: 'ECONNRESET' } });
    return syncSaved();
  };
  it('gives every change its own result and counts the revision once', async () => {
    let finished = 0;
    const answer = await saveChanges({ changes: ['ok', 'refused', 'bug', 'ok'], save, revision: 4, finish: async () => (finished++, 5), onError: () => undefined });
    assert.deepEqual(answer, { revision: 5, results: [{ status: 'ok' }, { status: 'refused', code: 'name_required' }, { status: 'refused', code: 'sync.failed' }, { status: 'ok' }] });
    assert.equal(finished, 1);
  });
  it('fails as a whole when the database is away, but tells others what was saved', async () => {
    let finished = 0;
    await assert.rejects(saveChanges({ changes: ['ok', 'lost'], save, revision: 4, finish: async () => (finished++, 5) }));
    assert.equal(finished, 1);
  });
  it('writes only what nobody else changed', async () => {
    const written: unknown[] = [];
    const write = async (fields: unknown) => void written.push(fields);
    const change = { fields: { a: 2, b: 2 }, base: { a: 1, b: 1 } };
    assert.deepEqual(await savePatch(change, { a: 1, b: 5 }, write), { result: { status: 'conflict', theirs: { b: 5 } }, changed: true });
    assert.deepEqual(written, [{ a: 2 }]);
    assert.equal((await savePatch(change, null, write)).result.status, 'gone');
  });
});
