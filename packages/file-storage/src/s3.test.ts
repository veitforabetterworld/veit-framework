import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { collectGarbage } from './index.js';
import { S3FileStorage } from './s3.js';

/** Fake-Client ohne Netz: hält Objekte im Speicher und beantwortet die Befehle nach Namen. */
function fakeClient(pageSize = 2) {
  const objects = new Map<string, { body: Buffer; type: string; mtime: Date }>();
  const sent: string[] = [];
  const client = {
    async send(command: unknown) {
      const name = (command as object).constructor.name;
      const input = (command as { input: Record<string, unknown> }).input;
      sent.push(name);
      assert.equal(input.Bucket, 'b');
      const key = input.Key as string;
      switch (name) {
        case 'PutObjectCommand':
          objects.set(key, { body: input.Body as Buffer, type: input.ContentType as string, mtime: new Date(0) });
          return {};
        case 'GetObjectCommand': {
          const o = objects.get(key);
          if (!o) throw Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' });
          return { Body: Readable.from([o.body]) };
        }
        case 'HeadObjectCommand': {
          const o = objects.get(key);
          if (!o) throw Object.assign(new Error('NotFound'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } });
          return { ContentLength: o.body.length, LastModified: o.mtime };
        }
        case 'DeleteObjectCommand':
          objects.delete(key);
          return {};
        case 'ListObjectsV2Command': {
          const all = [...objects.keys()].filter((k) => k.startsWith(input.Prefix as string)).sort();
          const start = Number(input.ContinuationToken ?? 0);
          const page = all.slice(start, start + pageSize);
          const more = start + pageSize < all.length;
          return {
            Contents: page.map((k) => ({ Key: k, Size: objects.get(k)!.body.length, LastModified: objects.get(k)!.mtime })),
            IsTruncated: more,
            NextContinuationToken: more ? String(start + pageSize) : undefined,
          };
        }
        default:
          throw new Error(`unexpected ${name}`);
      }
    },
  };
  return { client, objects, sent };
}

describe('S3FileStorage', () => {
  it('puts, reads, stats, lists (paged) and deletes objects', async () => {
    const { client, objects } = fakeClient();
    const storage = new S3FileStorage({ bucket: 'b', region: 'auto', client });
    for (const k of ['uploads/a.png', 'uploads/b.png', 'uploads/c.png', 'previews/d.png']) await storage.put(k, Buffer.from(k), 'image/png');
    assert.equal(objects.get('uploads/a.png')?.type, 'image/png');
    const chunks: Buffer[] = [];
    for await (const c of await storage.getStream('uploads/a.png')) chunks.push(c as Buffer);
    assert.equal(Buffer.concat(chunks).toString(), 'uploads/a.png');
    await assert.rejects(storage.getStream('uploads/none.png'));
    assert.equal((await storage.stat('uploads/a.png'))?.size, 13);
    assert.equal(await storage.stat('uploads/none.png'), null);
    const listed: string[] = [];
    for await (const o of storage.list('uploads/')) listed.push(o.key);
    assert.deepEqual(listed, ['uploads/a.png', 'uploads/b.png', 'uploads/c.png']);
    await storage.deleteObject('uploads/a.png');
    assert.equal(objects.has('uploads/a.png'), false);
  });

  it('works with collectGarbage', async () => {
    const { client, objects } = fakeClient();
    const storage = new S3FileStorage({ bucket: 'b', region: 'auto', client });
    await storage.put('uploads/kept.png', Buffer.from('1'), 'image/png');
    await storage.put('uploads/orphan.png', Buffer.from('22'), 'image/png');
    const report = await collectGarbage({ storage, listRows: async () => [{ id: 1, storagePath: 'uploads/kept.png' }] });
    assert.deepEqual(report.diskOrphans, ['uploads/orphan.png']);
    assert.deepEqual([...objects.keys()], ['uploads/kept.png']);
  });
});
