import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HttpError,
  badRequest,
  createApp,
  createRateLimiter,
  noRequestLogging,
  notFound,
  rateLimit,
  registerErrorHandler,
  registerHealthRoutes,
  registerRateLimit,
} from './index.js';

async function app() {
  return createApp({ logger: false });
}

describe('registerErrorHandler', () => {
  it('bildet HttpError, Validierung, Fastify-4xx und Unbekanntes auf das eine Format ab', async () => {
    const a = await app();
    registerErrorHandler(a);
    a.get('/http', async () => {
      throw notFound('Station fehlt', { code: 'station.not_found' });
    });
    a.get('/plain', async () => {
      throw badRequest('kaputt');
    });
    a.get('/boom', async () => {
      throw new Error('geheimes Detail');
    });
    a.post(
      '/valid',
      { schema: { body: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } } } },
      async () => ({ ok: true }),
    );

    const http = await a.inject({ url: '/http' });
    assert.equal(http.statusCode, 404);
    assert.deepEqual(http.json(), { error: 'station.not_found', code: 'station.not_found', message: 'Station fehlt' });

    assert.deepEqual((await a.inject({ url: '/plain' })).json(), { error: 'kaputt', code: 'kaputt' });

    const boom = await a.inject({ url: '/boom' });
    assert.equal(boom.statusCode, 500);
    assert.deepEqual(boom.json(), { error: 'internal', code: 'internal' });

    const invalid = await a.inject({ method: 'POST', url: '/valid', payload: {} });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().code, 'validation');
    assert.equal(invalid.json().fields.name, 'required');

    const badJson = await a.inject({ method: 'POST', url: '/valid', headers: { 'content-type': 'application/json' }, payload: '{' });
    assert.equal(badJson.statusCode, 400);

    const missing = await a.inject({ url: '/gibt-es-nicht' });
    assert.equal(missing.statusCode, 404);
    assert.deepEqual(missing.json(), { error: 'not_found', code: 'not_found' });
    await a.close();
  });

  it('nimmt eine Abbildung des Hosts zuerst', async () => {
    class Fach extends Error {}
    const a = await app();
    registerErrorHandler(a, { map: (e) => (e instanceof Fach ? { status: 409, body: { error: 'fach', code: 'fach' } } : undefined) });
    a.get('/', async () => {
      throw new Fach();
    });
    assert.equal((await a.inject({ url: '/' })).statusCode, 409);
    await a.close();
  });

  it('HttpError bleibt abwärtskompatibel', () => {
    const e = new HttpError(403, 'nein');
    assert.equal(e.statusCode, 403);
    assert.equal(e.code, undefined);
  });
});

describe('registerHealthRoutes', () => {
  it('liefert /health immer und /health/ready mit Prüfungen', async () => {
    const a = await app();
    let dbUp = true;
    registerHealthRoutes(a, {
      prefix: '/v1',
      version: 'abc123',
      checkTimeoutMs: 50,
      checks: {
        db: () => {
          if (!dbUp) throw new Error('db down');
        },
        slow: () => new Promise((resolve) => setTimeout(resolve, 5)),
      },
    });
    assert.deepEqual((await a.inject({ url: '/v1/health' })).json(), { ok: true });
    const ready = await a.inject({ url: '/v1/health/ready' });
    assert.equal(ready.statusCode, 200);
    assert.equal(ready.json().version, 'abc123');
    dbUp = false;
    const down = await a.inject({ url: '/v1/health/ready' });
    assert.equal(down.statusCode, 503);
    assert.deepEqual(down.json().checks.db, { ok: false, error: 'db down' });
    assert.equal((await a.inject({ url: '/' })).statusCode, 404);
    await a.close();
  });

  it('meldet eine hängende Prüfung als Zeitüberschreitung', async () => {
    const a = await app();
    registerHealthRoutes(a, { checkTimeoutMs: 20, checks: { haengt: () => new Promise(() => {}) } });
    const res = await a.inject({ url: '/health/ready' });
    assert.equal(res.statusCode, 503);
    assert.match(res.json().checks.haengt.error, /timeout/);
    assert.equal((await a.inject({ url: '/' })).json().service, 'api');
    await a.close();
  });
});

describe('createApp', () => {
  it('loggt keine Anfragen und ohne Warnung FSTDEP023 (logController statt disableRequestLogging)', async () => {
    const warnings: string[] = [];
    const onWarning = (w: Error & { code?: string }) => warnings.push(`${w.code ?? ''} ${w.message}`);
    process.on('warning', onWarning);
    const lines: string[] = [];
    const logger = { level: 'info', stream: { write: (line: string) => lines.push(line) } };
    try {
      const a = await createApp({ logger });
      a.get('/x', async (req) => {
        req.log.info('aus dem Handler');
        return { ok: true };
      });
      const res = await a.inject({ method: 'GET', url: '/x' });
      assert.equal(res.statusCode, 200);
      await a.close();
      await new Promise((resolve) => setImmediate(resolve));
    } finally {
      process.off('warning', onWarning);
    }
    // Die Warnung kommt nur einmal je Prozess; darum zusätzlich prüfen, dass der neue Weg greift (Fastify ab 5.10).
    assert.ok('logController' in noRequestLogging());
    assert.deepEqual(warnings.filter((w) => w.includes('FSTDEP023')), []);
    assert.ok(lines.some((l) => l.includes('aus dem Handler')), lines.join(''));
    assert.ok(!lines.some((l) => /incoming request|request completed/.test(l)), lines.join(''));
  });
});

describe('rate limit', () => {
  it('zählt je Schlüssel in festen Fenstern', () => {
    let t = 0;
    const limiter = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
    assert.equal(limiter.hit('a').allowed, true);
    assert.equal(limiter.hit('a').allowed, true);
    const third = limiter.hit('a');
    assert.equal(third.allowed, false);
    assert.equal(third.retryAfterSec, 1);
    assert.equal(limiter.hit('b').allowed, true);
    t = 1000;
    assert.equal(limiter.hit('a').allowed, true);
  });

  it('antwortet mit 429 und Retry-After, global und je Route', async () => {
    const a = await app();
    registerRateLimit(a, { max: 3, windowMs: 60_000 });
    a.get('/frei', async () => ({ ok: true }));
    a.post('/login', { preHandler: rateLimit({ name: 'login', max: 1, windowMs: 60_000 }) }, async () => ({ ok: true }));
    a.get('/intern', { preHandler: rateLimit({ max: 1, windowMs: 60_000, key: () => null }) }, async () => ({ ok: true }));

    assert.equal((await a.inject({ method: 'POST', url: '/login' })).statusCode, 200);
    const blocked = await a.inject({ method: 'POST', url: '/login' });
    assert.equal(blocked.statusCode, 429);
    assert.equal(blocked.headers['retry-after'], '60');
    assert.deepEqual(blocked.json(), { error: 'rate_limited', code: 'rate_limited' });
    // Global: 2 Anfragen sind schon gezählt, die dritte geht, die vierte nicht.
    assert.equal((await a.inject({ url: '/frei' })).statusCode, 200);
    assert.equal((await a.inject({ url: '/frei' })).statusCode, 429);
    await a.close();
  });

  it('lehnt unsinnige Werte ab', () => {
    assert.throws(() => createRateLimiter({ max: 0, windowMs: 1000 }));
  });
});
