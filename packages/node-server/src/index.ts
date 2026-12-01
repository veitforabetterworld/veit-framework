import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';

export type { FastifyInstance } from 'fastify';
export {
  HttpError,
  isHttpError,
  badRequest,
  forbidden,
  notFound,
  conflict,
  tooManyRequests,
  internalError,
  toRouteError,
} from './http-error.js';
export {
  apiErrorBody,
  registerErrorHandler,
  toApiError,
  type ApiErrorBody,
  type ErrorHandlerOptions,
} from './errors.js';
export {
  createRateLimiter,
  rateLimit,
  registerRateLimit,
  type RateLimiter,
  type RateLimitOptions,
} from './rate-limit.js';
export {
  publicAppOrigin,
  publicOriginFromHost,
  type PublicAppOriginOptions,
} from './public-origin.js';

export type CreateAppOptions = {
  /**
   * Logger configuration.
   * - `false`: disable logger
   * - `true`: use defaults
   * - object: pass pino options (e.g. `{ level: 'error' }`)
   */
  logger?: boolean | { level?: string };
  /** Hinter Nginx/Proxy: `X-Forwarded-*` für Host/Proto (z. B. öffentliche URLs aus dem Request). Standard: true. */
  trustProxy?: boolean | string | number;
  /**
   * Fastify `bodyLimit`: maximale Größe des Request-Bodys in Bytes (JSON-RPC, Webhooks, …).
   * Unset = Fastify-Standard (1 MiB).
   */
  bodyLimit?: number;
  /**
   * CORS origin. Wenn gesetzt, hat Vorrang vor `CORS_ORIGINS`.
   * - `true` / string[] / RegExp / function: an `@fastify/cors`
   * - unset: `CORS_ORIGINS` (kommagetrennt) oder `true`
   */
  corsOrigins?: boolean | string | string[] | RegExp | ((origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void);
  /**
   * Nach Basis-Setup (CORS) aufgerufen — z. B. WebSocket-Plugin, Content-Type-Parser.
   */
  setup?: (app: FastifyInstance) => void | Promise<void>;
};

/**
 * Kein Log je Anfrage (eingehend, fertig); Fehler loggen weiter die Error-Handler. Ab Fastify 5.10 über
 * `logController` (die Option `disableRequestLogging` auf oberster Ebene ist dort veraltet, Warnung FSTDEP023, und
 * fällt mit Fastify 6 weg); ältere 5.x kennen `LogController` noch nicht und bekommen die alte Option.
 */
export function noRequestLogging(): { logController: InstanceType<typeof Fastify.LogController> } | { disableRequestLogging: true } {
  const LogController = (Fastify as { LogController?: typeof Fastify.LogController }).LogController;
  return typeof LogController === 'function'
    ? { logController: new LogController({ disableRequestLogging: true }) }
    : { disableRequestLogging: true };
}

/**
 * Fastify-Instanz mit Standard-CORS (`corsOrigins` oder `CORS_ORIGINS` kommagetrennt, sonst `true`).
 */
export async function createApp(options?: CreateAppOptions): Promise<FastifyInstance> {
  const loggerLevel = process.env.LOG_LEVEL ?? 'error';
  const logger = options?.logger ?? { level: loggerLevel };
  const requestedTrust = options?.trustProxy ?? true;
  const trustProxy = typeof requestedTrust === 'number' ? requestedTrust !== 0 : requestedTrust;
  const app = Fastify({
    logger,
    ...noRequestLogging(),
    trustProxy,
    ...(options?.bodyLimit !== undefined ? { bodyLimit: options.bodyLimit } : {}),
  });

  let origin: CreateAppOptions['corsOrigins'];
  if (options?.corsOrigins !== undefined) {
    origin = options.corsOrigins;
  } else {
    const raw = process.env.CORS_ORIGINS;
    origin = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : true;
  }
  await app.register(cors, { origin: origin as boolean | string | string[] | RegExp });

  if (options?.setup) {
    await options.setup(app);
  }
  return app;
}

export type HealthCheck = () => Promise<unknown> | unknown;

export type HealthRoutesMeta = {
  /** Anzeigename in GET / (JSON) */
  serviceName?: string;
  /** Präfix der Routen, z. B. `/v1` (dann `/v1/health`, `/v1/health/ready`). GET / gibt es nur ohne Präfix. */
  prefix?: string;
  /**
   * Bereitschafts-Prüfungen für `GET /health/ready`, z. B. `{ db: () => checkDatabase(pool) }`. Wirft eine, antwortet
   * die Route mit 503. `release.sh` prüft nach dem Umschalten diese Route; `/health` bleibt die reine Lebendprüfung.
   */
  checks?: Record<string, HealthCheck>;
  /** Zeitlimit je Prüfung in ms (Standard 3000). */
  checkTimeoutMs?: number;
  /** Version/Commit für die Antwort, Standard `DEPLOY_COMMIT` aus der Umgebung. */
  version?: string;
};

function withTimeout(check: HealthCheck, ms: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout after ${ms} ms`)), ms);
    Promise.resolve()
      .then(check)
      .then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e: unknown) => {
          clearTimeout(timer);
          reject(e);
        },
      );
  });
}

/**
 * Root- und Health-Routen: GET / (ohne Präfix), GET {prefix}/health (lebt), GET {prefix}/health/ready (Prüfungen).
 */
export function registerHealthRoutes(app: FastifyInstance, meta?: HealthRoutesMeta): void {
  const service = meta?.serviceName ?? 'api';
  const prefix = (meta?.prefix ?? '').replace(/\/$/, '');
  const version = meta?.version ?? process.env.DEPLOY_COMMIT;
  const checks = meta?.checks ?? {};
  const timeoutMs = meta?.checkTimeoutMs ?? 3000;
  if (prefix === '') {
    app.get('/', async () => ({
      service,
      docs: 'GET /health',
    }));
  }
  app.get(`${prefix}/health`, async () => ({ ok: true as const }));
  app.get(`${prefix}/health/ready`, async (_req, reply) => {
    const results: Record<string, { ok: boolean; error?: string }> = {};
    await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        try {
          await withTimeout(check, timeoutMs);
          results[name] = { ok: true };
        } catch (err) {
          results[name] = { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }),
    );
    const ok = Object.values(results).every((r) => r.ok);
    return reply.status(ok ? 200 : 503).send({ ok, service, ...(version ? { version } : {}), checks: results });
  });
}

export type ListenOptions = {
  port?: number;
  host?: string;
};

/**
 * `listen` mit PORT/HOST aus der Umgebung (Standard: 3000, 127.0.0.1). Öffentlich lauscht nur nginx; die
 * pm2-Konfiguration aus `scripts/deploy/ecosystem.cjs` setzt `HOST=127.0.0.1`.
 */
export async function listen(app: FastifyInstance, opts?: ListenOptions): Promise<void> {
  const port = Number(opts?.port ?? process.env.PORT ?? 3000);
  const host = opts?.host ?? process.env.HOST ?? '127.0.0.1';
  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
