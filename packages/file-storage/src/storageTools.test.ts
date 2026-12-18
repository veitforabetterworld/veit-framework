import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import {
  LocalFileStorage,
  backupFolder,
  collectGarbage,
  contentMatchesMime,
  createFileStorageFromEnv,
  createObjectKey,
  deleteObjectsAfterCommit,
  mimeFromObjectKey,
  objectKeyVersion,
  replaceSingleFile,
  resolveStorageRoot,
  s3OptionsFromEnv,
  sniffImageMime,
  storageHealth,
  type FileStorage,
} from './index.js';
import { jpegWithGps, pngWithText, webpWithExif } from './testImages.js';

const dirs: string[] = [];
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'veit-fs-'));
  dirs.push(dir);
  return dir;
}
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function collect<T>(it: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
}

const silent = { error: () => {} };

describe('keys and roots', () => {
  it('builds keys with a prefix, versions and MIME from the extension', () => {
    assert.match(createObjectKey('image/webp', 'previews'), /^previews\/[0-9a-f-]{36}\.webp$/);
    assert.throws(() => createObjectKey('image/png', '../x'));
    assert.equal(objectKeyVersion('previews/0f8fad5b-d9cb-469f-a165-70867728950e.png'), '0f8fad5bd9cb');
    assert.equal(mimeFromObjectKey('uploads/x.JPG'), 'image/jpeg');
    assert.equal(mimeFromObjectKey('uploads/x.pdf'), 'application/pdf');
    assert.equal(mimeFromObjectKey('uploads/x'), 'application/octet-stream');
  });

  it('moves a legacy …/uploads root up one level only when asked', () => {
    assert.equal(resolveStorageRoot('/f', { STORAGE_LOCAL_ROOT: '/srv/p/storage/uploads' }), '/srv/p/storage/uploads');
    assert.equal(resolveStorageRoot('/f', { STORAGE_LOCAL_ROOT: '/srv/p/storage/uploads' }, { legacyUploadsRoot: true }), '/srv/p/storage');
    assert.equal(resolveStorageRoot('/f/uploads', {}, { legacyUploadsRoot: true }), '/f');
  });

  it('creates the configured storage from env', async () => {
    const dir = await tempDir();
    const local = createFileStorageFromEnv(dir, {});
    assert.ok(local instanceof LocalFileStorage);
    assert.throws(() => createFileStorageFromEnv(dir, { STORAGE_DRIVER: 'r2' }), /S3_BUCKET/);
    const s3 = createFileStorageFromEnv(dir, { STORAGE_DRIVER: 'minio', S3_BUCKET: 'b', S3_ENDPOINT: 'http://127.0.0.1:1' });
    assert.ok(!(s3 instanceof LocalFileStorage));
    assert.deepEqual(
      s3OptionsFromEnv({ S3_BUCKET: 'b', S3_FORCE_PATH_STYLE: 'true', AWS_ACCESS_KEY_ID: 'a', AWS_SECRET_ACCESS_KEY: 's' }),
      { bucket: 'b', region: 'auto', endpoint: undefined, forcePathStyle: true, credentials: { accessKeyId: 'a', secretAccessKey: 's' } },
    );
  });
});

describe('LocalFileStorage list and stat', () => {
  it('lists objects under a prefix with size and time', async () => {
    const storage = new LocalFileStorage(await tempDir());
    await storage.put('uploads/a.png', Buffer.from('aa'), 'image/png');
    await storage.put('uploads/sub/b.png', Buffer.from('bbb'), 'image/png');
    await storage.put('previews/c.png', Buffer.from('c'), 'image/png');
    const keys = (await collect(storage.list('uploads/'))).map((o) => `${o.key}:${o.size}`).sort();
    assert.deepEqual(keys, ['uploads/a.png:2', 'uploads/sub/b.png:3']);
    assert.equal((await collect(storage.list(''))).length, 3);
    assert.deepEqual(await collect(storage.list('missing/')), []);
    assert.equal((await storage.stat('uploads/a.png'))?.size, 2);
    assert.equal(await storage.stat('uploads/none.png'), null);
  });
});

describe('sniffImageMime', () => {
  it('recognises images, PDF and SVG by their first bytes', () => {
    assert.equal(sniffImageMime(jpegWithGps()), 'image/jpeg');
    assert.equal(sniffImageMime(pngWithText()), 'image/png');
    assert.equal(sniffImageMime(webpWithExif()), 'image/webp');
    assert.equal(sniffImageMime(Buffer.from('GIF89a\x01\x00', 'latin1')), 'image/gif');
    assert.equal(sniffImageMime(Buffer.from('%PDF-1.7\n')), 'application/pdf');
    assert.equal(sniffImageMime(Buffer.from('﻿<?xml version="1.0"?>\n<!-- x -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x">\n<svg xmlns="http://www.w3.org/2000/svg"/>')), 'image/svg+xml');
    assert.equal(sniffImageMime(Buffer.from('<html><svg/></html>')), null);
    assert.equal(sniffImageMime(Buffer.alloc(0)), null);
  });

  it('checks a declared MIME type against the content', () => {
    assert.equal(contentMatchesMime(jpegWithGps(), 'image/jpeg'), true);
    assert.equal(contentMatchesMime(jpegWithGps(), 'image/png'), false);
    assert.equal(contentMatchesMime(Buffer.from('x'), 'text/plain'), true);
  });
});

describe('replaceSingleFile and deleteObjectsAfterCommit', () => {
  it('swaps the reference and deletes the previous object', async () => {
    const storage = new LocalFileStorage(await tempDir());
    let current: string | null = null;
    const swap = async (key: string) => {
      const old = current;
      current = key;
      return old;
    };
    const first = await replaceSingleFile(storage, Buffer.from('1'), 'image/png', swap, { prefix: 'previews' });
    assert.equal(first.previous, null);
    const second = await replaceSingleFile(storage, Buffer.from('2'), 'image/png', swap, { prefix: 'previews' });
    assert.equal(second.previous, first.key);
    assert.equal(await storage.stat(first.key), null);
    assert.equal((await storage.stat(second.key))?.size, 1);
  });

  it('deletes the new object when the swap fails', async () => {
    const storage = new LocalFileStorage(await tempDir());
    await assert.rejects(
      replaceSingleFile(storage, Buffer.from('1'), 'image/png', async () => {
        throw new Error('db down');
      }),
    );
    assert.deepEqual(await collect(storage.list('')), []);
  });

  it('deletes after commit best effort and reports failures', async () => {
    const deleted: string[] = [];
    const logged: unknown[] = [];
    const storage: FileStorage = {
      put: async () => {},
      getStream: async () => {
        throw new Error('x');
      },
      deleteObject: async (key) => {
        if (key === 'bad') throw new Error('io');
        deleted.push(key);
      },
    };
    const result = await deleteObjectsAfterCommit(storage, ['a', 'bad', null, 'a', '', 'b'], { error: (obj: object) => void logged.push(obj) });
    assert.deepEqual(deleted, ['a', 'b']);
    assert.deepEqual(result, { deleted: 2, failed: ['bad'] });
    assert.deepEqual(logged, [{ key: 'bad', err: 'io' }]);
    assert.deepEqual(await deleteObjectsAfterCommit(storage, [], silent), { deleted: 0, failed: [] });
  });
});

describe('collectGarbage', () => {
  async function setup() {
    const storage = new LocalFileStorage(await tempDir());
    const old = new Date(Date.now() - 3 * 24 * 3600 * 1000);
    for (const key of ['uploads/kept.png', 'uploads/legacy.png', 'uploads/unref.png', 'uploads/orphan.png', 'uploads/fresh-orphan.png']) {
      await storage.put(key, Buffer.from('12345'), 'image/png');
      if (key !== 'uploads/fresh-orphan.png') await utimes(storage.pathFor(key), old, old);
    }
    const rows = new Map([
      [1, { id: 1, storagePath: 'uploads/kept.png', fileSize: 5, createdAt: old }],
      [2, { id: 2, storagePath: 'legacy.png', fileSize: 5, createdAt: old }],
      [3, { id: 3, storagePath: 'uploads/unref.png', fileSize: 5, createdAt: old }],
      [4, { id: 4, storagePath: 'uploads/new-unref.png', fileSize: 5, createdAt: new Date() }],
    ]);
    const options = {
      storage,
      listRows: async () => [...rows.values()],
      referencedIds: async () => new Set([1, 2]),
      deleteRow: async (row: { id: number }) => void rows.delete(row.id),
    };
    return { storage, rows, options };
  }

  it('reports without deleting in a dry run', async () => {
    const { storage, rows, options } = await setup();
    const report = await collectGarbage({ ...options, dryRun: true });
    assert.deepEqual(report, { dryRun: true, scannedRows: 4, unreferencedRows: [3], diskOrphans: ['uploads/orphan.png'], bytes: 10 });
    assert.equal(rows.size, 4);
    assert.equal((await collect(storage.list('uploads/'))).length, 5);
  });

  it('deletes unreferenced rows and old orphans, keeping legacy keys and fresh files', async () => {
    const { storage, rows, options } = await setup();
    const report = await collectGarbage(options);
    assert.deepEqual(report.unreferencedRows, [3]);
    assert.deepEqual(report.diskOrphans, ['uploads/orphan.png']);
    assert.deepEqual([...rows.keys()], [1, 2, 4]);
    const left = (await collect(storage.list('uploads/'))).map((o) => o.key).sort();
    assert.deepEqual(left, ['uploads/fresh-orphan.png', 'uploads/kept.png', 'uploads/legacy.png']);
  });

  it('only collects disk orphans without referencedIds', async () => {
    const { options } = await setup();
    const report = await collectGarbage({ storage: options.storage, listRows: options.listRows, dryRun: true, olderThanMs: 0, now: new Date(Date.now() + 60_000) });
    assert.deepEqual(report.unreferencedRows, []);
    assert.deepEqual(report.diskOrphans.sort(), ['uploads/fresh-orphan.png', 'uploads/orphan.png']);
  });
});

describe('storageHealth and backupFolder', () => {
  it('reports free space and writability, creating the root', async () => {
    const root = join(await tempDir(), 'storage');
    const health = await storageHealth(root);
    assert.equal(health.writable, true);
    assert.equal(health.ok, true);
    assert.ok((health.freeBytes ?? 0) > 0);
    assert.ok((await stat(root)).isDirectory());
  });

  it('creates <kind>-backups/<ISO time>/ as the retention timer expects', async () => {
    const root = await tempDir();
    const dir = await backupFolder(root, 'preview', new Date('2026-12-18T10:20:30.400Z'));
    assert.equal(dir, join(root, 'preview-backups', '2026-12-18T10-20-30-400Z'));
    assert.deepEqual(await readdir(join(root, 'preview-backups')), ['2026-12-18T10-20-30-400Z']);
    await assert.rejects(backupFolder(root, '../x'));
    await assert.rejects(backupFolder(root, 'preview-backups'));
  });
});
