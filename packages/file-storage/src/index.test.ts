import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { LocalFileStorage, allowedMimeFromEnv, createObjectKey, maxUploadBytesFromEnv, resolveStorageRoot, storeFile } from './index.js';

describe('LocalFileStorage', () => {
  it('writes, reads and deletes an object', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'veit-fs-'));
    try {
      const storage = new LocalFileStorage(dir);
      const key = createObjectKey('image/png');
      assert.match(key, /^uploads\/[0-9a-f-]{36}\.png$/);
      await storage.put(key, Buffer.from('abc'), 'image/png');
      assert.equal(await readFile(storage.pathFor(key), 'utf8'), 'abc');
      const chunks: Buffer[] = [];
      for await (const c of await storage.getStream(key)) chunks.push(c as Buffer);
      assert.equal(Buffer.concat(chunks).toString(), 'abc');
      await storage.deleteObject(key);
      await assert.rejects(storage.getStream(key));
      await storage.deleteObject(key);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects keys outside the root', () => {
    const storage = new LocalFileStorage('/srv/x/storage');
    assert.throws(() => storage.pathFor('../etc/passwd'));
    assert.throws(() => storage.pathFor('/etc/passwd'));
  });

  it('removes the object when the row insert fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'veit-fs-'));
    try {
      const storage = new LocalFileStorage(dir);
      let key = '';
      await assert.rejects(
        storeFile(storage, { buffer: Buffer.from('x'), mime: 'image/png' }, async (row) => {
          key = row.storagePath;
          throw new Error('db down');
        }),
      );
      await assert.rejects(storage.getStream(key));
      assert.equal(await storeFile(storage, { buffer: Buffer.from('x'), mime: 'image/png' }, async () => 7), 7);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('settings from env', () => {
  it('resolves the root from STORAGE_LOCAL_ROOT, STATE_DIR or the fallback', () => {
    assert.equal(resolveStorageRoot('/repo/.data', { STORAGE_LOCAL_ROOT: '/a' }), '/a');
    assert.equal(resolveStorageRoot('/repo/.data', { STATE_DIR: '/srv/veit/x' }), '/srv/veit/x/storage');
    assert.equal(resolveStorageRoot('/repo/.data', {}), '/repo/.data');
  });

  it('reads mime list and size limit', () => {
    assert.deepEqual([...allowedMimeFromEnv(undefined, { STORAGE_ALLOWED_MIME: 'image/png, Image/JPEG' })], ['image/png', 'image/jpeg']);
    assert.ok(allowedMimeFromEnv(undefined, {}).has('image/svg+xml'));
    assert.equal(maxUploadBytesFromEnv({ STORAGE_MAX_BYTES: '5' }), 5);
    assert.equal(maxUploadBytesFromEnv({ STORAGE_MAX_BYTES: 'x' }), 10 * 1024 * 1024);
  });
});
