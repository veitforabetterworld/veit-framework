import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import Fastify from 'fastify';
import { registerFastifyFileRoutes, registerFastifyRawImageRoute, storageHealthCheck } from './fastify.js';
import { LocalFileStorage, stripImageMetadata } from './index.js';
import { jpegWithGps, pngWithText, SECRET } from './testImages.js';

const dirs: string[] = [];
async function tempStorage() {
  const dir = await mkdtemp(join(tmpdir(), 'veit-fs-'));
  dirs.push(dir);
  return new LocalFileStorage(dir);
}
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

function multipart(body: Buffer, mime: string) {
  const boundary = '----veit';
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x"\r\nContent-Type: ${mime}\r\n\r\n`),
    body,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

type Row = { storagePath: string; mimeType: string; fileSize: number; public: boolean };

async function fileApp(extra: Partial<Parameters<typeof registerFastifyFileRoutes<{ quota: number }, Row>>[1]> = {}) {
  const storage = await tempStorage();
  const rows = new Map<string, Row>();
  const app = Fastify();
  await registerFastifyFileRoutes<{ quota: number }, Row>(app, {
    prefix: '/v1',
    storage,
    authorizeUpload: async () => ({ quota: 1000 }),
    saveFile: async (_scope, row) => {
      const id = String(rows.size + 1);
      rows.set(id, { ...row, public: false });
      return Number(id);
    },
    loadFile: async (_req, id) => rows.get(id) ?? null,
    ...extra,
  });
  return { app, rows, storage };
}

describe('registerFastifyFileRoutes', () => {
  it('keeps the defaults: no content check, private cache', async () => {
    const { app, rows } = await fileApp();
    const res = await app.inject({ method: 'POST', url: '/v1/files', ...multipart(Buffer.from('not really png'), 'image/png') });
    assert.equal(res.statusCode, 200);
    assert.equal(rows.get('1')?.fileSize, 14);
    const get = await app.inject({ url: '/v1/files/1' });
    assert.equal(get.headers['cache-control'], 'private, max-age=3600');
    assert.equal(get.body, 'not really png');
  });

  it('rejects content that does not match the declared MIME type with verifyMagic', async () => {
    const { app, rows } = await fileApp({ verifyMagic: true });
    const bad = await app.inject({ method: 'POST', url: '/v1/files', ...multipart(jpegWithGps(), 'image/png') });
    assert.equal(bad.statusCode, 415);
    assert.equal(bad.json().code, 'invalid_file');
    const ok = await app.inject({ method: 'POST', url: '/v1/files', ...multipart(pngWithText(), 'image/png') });
    assert.equal(ok.statusCode, 200);
    assert.equal(rows.size, 1);
  });

  it('transforms before storing, passes the stored size to quota and row, and sets cache headers per row', async () => {
    const seen: number[] = [];
    const { app, rows, storage } = await fileApp({
      transform: stripImageMetadata,
      beforeStore: (scope, bytes) => {
        seen.push(bytes);
        if (bytes > scope.quota) throw Object.assign(new Error('quota'), { statusCode: 413 });
      },
      cacheControl: (row) => (row.public ? 'public, max-age=86400' : 'private, no-store'),
    });
    const input = jpegWithGps();
    const res = await app.inject({ method: 'POST', url: '/v1/files', ...multipart(input, 'image/jpeg') });
    assert.equal(res.statusCode, 200);
    const row = rows.get('1')!;
    assert.ok(row.fileSize < input.length);
    assert.deepEqual(seen, [row.fileSize]);
    const get = await app.inject({ url: '/v1/files/1' });
    assert.equal(get.headers['cache-control'], 'private, no-store');
    assert.equal(get.rawPayload.includes(Buffer.from(SECRET)), false);
    const broken = await app.inject({ method: 'POST', url: '/v1/files', ...multipart(Buffer.from('xx'), 'image/jpeg') });
    assert.equal(broken.json().code, 'invalid_file');

    const big = await fileApp({ transform: (b) => Buffer.concat([b, Buffer.alloc(2000)]), beforeStore: () => { throw Object.assign(new Error('quota'), { statusCode: 413 }); } });
    const rejected = await big.app.inject({ method: 'POST', url: '/v1/files', ...multipart(Buffer.from('x'), 'image/png') });
    assert.equal(rejected.statusCode, 413);
    assert.equal(big.rows.size, 0);
    let objects = 0;
    for await (const _ of big.storage.list('')) objects += 1;
    assert.equal(objects, 0);
    void storage;
  });

  it('stores the MIME type returned by transform', async () => {
    const { app, rows } = await fileApp({ transform: (buffer) => ({ buffer, mime: 'IMAGE/JPEG' }) });
    await app.inject({ method: 'POST', url: '/v1/files', ...multipart(pngWithText(), 'image/png') });
    assert.equal(rows.get('1')?.mimeType, 'image/jpeg');
    assert.match(rows.get('1')!.storagePath, /\.jpg$/);
  });
});

describe('registerFastifyRawImageRoute', () => {
  async function previewApp() {
    const storage = await tempStorage();
    const previews = new Map<string, string>();
    const app = Fastify();
    await registerFastifyRawImageRoute<{ id: string }>(app, {
      path: '/v1/maps/:id/preview',
      storage,
      maxBytes: 4096,
      authorize: async (req) => {
        const id = (req.params as { id: string }).id;
        if (id === '403') throw Object.assign(new Error('forbidden'), { statusCode: 403 });
        return { id };
      },
      replace: async (scope, key) => {
        const old = previews.get(scope.id) ?? null;
        previews.set(scope.id, key);
        return old;
      },
      respond: (scope, key) => ({ id: scope.id, key }),
      load: async (req) => previews.get((req.params as { id: string }).id),
      cacheControl: (req) => ((req.query as { embed?: string }).embed ? 'public, max-age=86400' : 'private, max-age=86400'),
    });
    return { app, storage, previews };
  }

  it('replaces the image, deletes the old object and serves the new one', async () => {
    const { app, storage, previews } = await previewApp();
    const png = pngWithText();
    const first = await app.inject({ method: 'PUT', url: '/v1/maps/1/preview', payload: png, headers: { 'content-type': 'application/json' } });
    assert.equal(first.statusCode, 200);
    const firstKey = first.json().key as string;
    assert.match(firstKey, /^previews\/[0-9a-f-]{36}\.png$/);
    const jpeg = jpegWithGps();
    const second = await app.inject({ method: 'PUT', url: '/v1/maps/1/preview', payload: jpeg, headers: { 'content-type': 'image/png' } });
    assert.match(second.json().key, /\.jpg$/);
    assert.equal(await storage.stat(firstKey), null);
    assert.equal(previews.get('1'), second.json().key);
    const get = await app.inject({ url: '/v1/maps/1/preview' });
    assert.equal(get.statusCode, 200);
    assert.equal(get.headers['content-type'], 'image/jpeg');
    assert.equal(get.headers['cache-control'], 'private, max-age=86400');
    assert.equal(get.headers['x-content-type-options'], 'nosniff');
    assert.deepEqual(get.rawPayload, jpeg);
    assert.equal((await app.inject({ url: '/v1/maps/1/preview?embed=1' })).headers['cache-control'], 'public, max-age=86400');
  });

  it('rejects unknown content, tiny and oversized bodies, and missing images', async () => {
    const { app, previews } = await previewApp();
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${'x'.repeat(100)}</svg>`);
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/maps/1/preview', payload: svg, headers: { 'content-type': 'image/svg+xml' } })).statusCode, 415);
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/maps/1/preview', payload: Buffer.from([0xff, 0xd8, 0xff]), headers: { 'content-type': 'image/jpeg' } })).json().code, 'invalid_image');
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/maps/1/preview', payload: Buffer.alloc(5000, 0xff), headers: { 'content-type': 'image/jpeg' } })).statusCode, 413);
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/maps/403/preview', payload: pngWithText(), headers: { 'content-type': 'image/png' } })).statusCode, 403);
    assert.equal(previews.size, 0);
    assert.equal((await app.inject({ url: '/v1/maps/1/preview' })).statusCode, 404);
    previews.set('2', 'previews/gone.png');
    assert.equal((await app.inject({ url: '/v1/maps/2/preview' })).statusCode, 404);
  });
});

describe('storageHealthCheck', () => {
  it('passes for a writable root and fails for an unusable one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'veit-fs-'));
    dirs.push(dir);
    const result = await storageHealthCheck(join(dir, 'storage'))();
    assert.ok((result.freeBytes ?? 0) > 0);
    const file = join(dir, 'file');
    await writeFile(file, 'x');
    await assert.rejects(storageHealthCheck(join(file, 'storage'))(), /not writable/);
  });
});
