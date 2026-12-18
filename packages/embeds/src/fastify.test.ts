import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { registerFastifyEmbedPage } from './fastify.js';

const T = '0b6f5c2e-3d4a-4b8e-9f10-123456789abc';

async function setup(renderHtml?: Parameters<typeof registerFastifyEmbedPage>[1]['renderHtml']) {
  const dir = await mkdtemp(join(tmpdir(), 'veit-embeds-'));
  const indexHtml = join(dir, 'index.html');
  await writeFile(indexHtml, '<html><head><title>App</title></head><body></body></html>');
  const app = Fastify();
  await registerFastifyEmbedPage(app, {
    path: '/v1/embed-page',
    indexHtml,
    allowedOrigins: async (token) => (token === T ? ['https://a.de'] : null),
    renderHtml,
  });
  return app;
}

describe('registerFastifyEmbedPage', () => {
  it('serves the page with frame-ancestors of the token', async () => {
    const app = await setup();
    const ok = await app.inject({ url: `/v1/embed-page/${T.toUpperCase()}` });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.headers['content-security-policy'], 'frame-ancestors https://a.de');
    assert.match(ok.body, /<title>App<\/title>/);
    const unknown = await app.inject({ url: '/v1/embed-page/nope' });
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.headers['content-security-policy'], "frame-ancestors 'none'");
  });

  it('lets renderHtml change the page per request, keeping status and CSP', async () => {
    const seen: { token: string | null; found: boolean }[] = [];
    const app = await setup((html, { token, found }) => {
      seen.push({ token, found });
      return found ? html.replace('</head>', `<meta property="og:title" content="${token}" /></head>`) : html;
    });
    const ok = await app.inject({ url: `/v1/embed-page/${T.toUpperCase()}` });
    assert.match(ok.body, new RegExp(`og:title" content="${T}"`));
    assert.equal(ok.headers['content-security-policy'], 'frame-ancestors https://a.de');
    const unknown = await app.inject({ url: '/v1/embed-page/nope' });
    assert.equal(unknown.statusCode, 404);
    assert.doesNotMatch(unknown.body, /og:title/);
    assert.deepEqual(seen, [
      { token: T, found: true },
      { token: null, found: false },
    ]);
  });

  it('falls back to the plain page when renderHtml throws', async () => {
    const app = await setup(() => {
      throw new Error('boom');
    });
    const res = await app.inject({ url: `/v1/embed-page/${T}` });
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /<title>App<\/title>/);
  });
});
