import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { apiErrorBody } from './errors.js';

/**
 * Einfaches Rate-Limit im Speicher (festes Zeitfenster je Schlüssel), ohne Zusatzpaket. Reicht für einen Prozess je
 * Instanz (pm2 fork); hinter nginx ist `req.ip` dank `trustProxy` die Client-Adresse.
 *
 *   app.post('/auth/login', { preHandler: rateLimit({ name: 'login', max: 10, windowMs: 60_000 }) }, handler);
 *   registerRateLimit(app, { max: 300, windowMs: 60_000 });   // global für alle Routen
 *
 * Überschritten: 429 mit `Retry-After` und `{ error: 'rate_limited', code: 'rate_limited' }`.
 */
export type RateLimitOptions = {
  /** Erlaubte Anfragen je Fenster und Schlüssel. */
  max: number;
  windowMs: number;
  /** Schlüssel je Anfrage; Standard `req.ip`. `null` = nicht begrenzen (z. B. für interne Aufrufe). */
  key?: (req: FastifyRequest) => string | null;
  /** Trennt mehrere Limits (Login, Passwort-Reset, global); Standard `default`. */
  name?: string;
  /** Uhr für Tests. */
  now?: () => number;
};

type Bucket = { count: number; resetAt: number };

export type RateLimiter = {
  /** Zählt eine Anfrage; liefert, ob sie erlaubt ist, und die Sekunden bis zum neuen Fenster. */
  hit(key: string): { allowed: boolean; remaining: number; retryAfterSec: number };
  reset(key?: string): void;
};

export function createRateLimiter(options: Pick<RateLimitOptions, 'max' | 'windowMs' | 'now'>): RateLimiter {
  if (!(options.max >= 1) || !(options.windowMs >= 1)) throw new Error('rate-limit: max und windowMs müssen >= 1 sein');
  const now = options.now ?? Date.now;
  const buckets = new Map<string, Bucket>();
  let nextSweep = now() + options.windowMs;

  function sweep(t: number) {
    if (t < nextSweep) return;
    for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
    nextSweep = t + options.windowMs;
  }

  return {
    hit(key) {
      const t = now();
      sweep(t);
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= t) {
        bucket = { count: 0, resetAt: t + options.windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - t) / 1000));
      return { allowed: bucket.count <= options.max, remaining: Math.max(0, options.max - bucket.count), retryAfterSec };
    },
    reset(key) {
      if (key === undefined) buckets.clear();
      else buckets.delete(key);
    },
  };
}

/** preHandler für einzelne Routen. */
export function rateLimit(options: RateLimitOptions): preHandlerAsyncHookHandler {
  const limiter = createRateLimiter(options);
  const keyOf = options.key ?? ((req: FastifyRequest) => req.ip);
  const name = options.name ?? 'default';
  return async function veitRateLimit(req: FastifyRequest, reply: FastifyReply) {
    const key = keyOf(req);
    if (key === null) return;
    const { allowed, remaining, retryAfterSec } = limiter.hit(`${name}:${key}`);
    void reply.header('RateLimit-Limit', String(options.max));
    void reply.header('RateLimit-Remaining', String(remaining));
    if (!allowed) {
      void reply.header('Retry-After', String(retryAfterSec));
      return reply.status(429).send(apiErrorBody('rate_limited'));
    }
  };
}

/** Globales Limit für alle Routen dieser Instanz (bzw. dieses Plugin-Scopes). */
export function registerRateLimit(app: FastifyInstance, options: RateLimitOptions): void {
  app.addHook('preHandler', rateLimit({ name: 'global', ...options }));
}
