import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { HttpError } from './http-error.js';

/**
 * Das eine Fehlerformat aller Fastify-APIs, gleich dem von `@veit/auth-server`:
 *
 *   { "error": "<code>", "code": "<code>", "message"?: "...", "fields"?: { "<feld>": "<code>" }, "reasons"?: [...] }
 *
 * `code` ist ein i18n-Schlüssel oder ein kurzer Bezeichner (`not_found`, `validation`, `rate_limited`, `internal`).
 * `error` enthält dasselbe, damit Clients, die bisher `error` lesen (`veitFetchJson`), weiter funktionieren.
 */
export type ApiErrorBody = {
  error: string;
  code: string;
  message?: string;
  fields?: Record<string, string>;
  reasons?: string[];
};

export function apiErrorBody(code: string, extra?: Omit<ApiErrorBody, 'error' | 'code'>): ApiErrorBody {
  return { error: code, code, ...extra };
}

export type ErrorHandlerOptions = {
  /**
   * Weitere Fehlerarten des Hosts auf Status und Body abbilden (z. B. `AuthError`, Fachfehler). `undefined` heißt:
   * nicht zuständig, Standardbehandlung.
   */
  map?: (err: unknown) => { status: number; body: ApiErrorBody } | undefined;
  /** Bei 500: die Fehlermeldung mitsenden (nur Entwicklung). Standard false. */
  exposeInternal?: boolean;
};

function isFastifyError(err: unknown): err is FastifyError {
  return typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as FastifyError).statusCode === 'number';
}

/** Status und Body zu einem geworfenen Wert. */
export function toApiError(err: unknown, options?: ErrorHandlerOptions): { status: number; body: ApiErrorBody } {
  const mapped = options?.map?.(err);
  if (mapped) return mapped;
  if (err instanceof HttpError) {
    const code = err.code ?? err.message;
    return { status: err.statusCode, body: apiErrorBody(code, err.code && err.message !== err.code ? { message: err.message } : undefined) };
  }
  if (isFastifyError(err)) {
    if (err.validation) {
      const fields: Record<string, string> = {};
      for (const v of err.validation) {
        const field = (v.instancePath || '').replace(/^\//, '').replace(/\//g, '.') || String(v.params?.missingProperty ?? '');
        if (field) fields[field] = v.keyword ?? 'invalid';
      }
      return { status: 400, body: apiErrorBody('validation', { message: err.message, fields }) };
    }
    const status = err.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return { status, body: apiErrorBody(err.code ? err.code.toLowerCase() : 'bad_request', { message: err.message }) };
    }
  }
  const message = options?.exposeInternal && err instanceof Error ? err.message : undefined;
  return { status: 500, body: apiErrorBody('internal', message ? { message } : undefined) };
}

/**
 * Setzt Error- und Not-Found-Handler: `HttpError` → sein Status, Validierungsfehler → 400 mit `fields`, andere
 * 4xx von Fastify (zu großer Body, falscher Content-Type) → ihr Status, alles andere → 500 (im Log mit Stack).
 */
export function registerErrorHandler(app: FastifyInstance, options?: ErrorHandlerOptions): void {
  app.setErrorHandler((err: unknown, req: FastifyRequest, reply: FastifyReply) => {
    const { status, body } = toApiError(err, options);
    if (status >= 500) req.log.error({ err }, 'request failed');
    return reply.status(status).send(body);
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send(apiErrorBody('not_found')));
}
