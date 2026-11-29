import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { ApiKeyError, apiKeyJson, type ApiKeyRecord, type ApiKeyService, type UserId } from './index.js';
import { parseApiKeyInput } from './wire.js';

/**
 * Fastify-Anbindung, gleiche Routen und gleiches JSON wie `createExpressApiKeys`:
 *   GET    {prefix}/me/api-keys           { keys, permissions }
 *   POST   {prefix}/me/api-keys           → 201 { key, api_key }
 *   PATCH  {prefix}/me/api-keys/:id       → api_key
 *   GET    {prefix}/me/api-keys/:id/key   { key } (nur anzeigbare Keys, no-store)
 *   DELETE {prefix}/me/api-keys/:id       { ok }
 *
 *   const keys = registerFastifyApiKeys(app, { service, prefix: '/v1', userId: (req) => getAuthUser(req)?.id ?? null });
 *   app.get('/v1/data', async (req) => { const key = getApiKey(req); … });
 */
export type FastifyApiKeysOptions = {
  service: ApiKeyService;
  /** Request header with the key; default 'X-API-Key'. */
  header?: string;
  /** Präfix der Routen, z. B. `/v1`. */
  prefix?: string;
  /** Signed-in user of the request (e.g. getAuthUser from '@veit/auth-server/fastify'), or null. */
  userId: (req: FastifyRequest) => UserId | null;
  /** Standard true: den Key bei jeder Anfrage auflösen (onRequest-Hook). false: `attachApiKey` selbst einhängen. */
  attachEverywhere?: boolean;
  /**
   * Standard true: die Routen `/me/api-keys` registrieren. false: nur den Key der Anfragen auflösen, wenn der Host
   * Keys selbst verwaltet (wie `createExpressApiKeys`, dessen `router` der Host nicht einhängt).
   */
  routes?: boolean;
};

export type FastifyApiKeys = {
  /** Resolves the key header; read it with getApiKey(req). */
  attachApiKey: preHandlerAsyncHookHandler;
};

const keys = new WeakMap<FastifyRequest, ApiKeyRecord | null>();

/** The key of a request after attachApiKey ran, or null. */
export function getApiKey(req: FastifyRequest): ApiKeyRecord | null {
  return keys.get(req) ?? null;
}

export function registerFastifyApiKeys(app: FastifyInstance, options: FastifyApiKeysOptions): FastifyApiKeys {
  const { service } = options;
  const header = (options.header ?? 'X-API-Key').toLowerCase();
  const prefix = (options.prefix ?? '').replace(/\/$/, '');

  const attachApiKey: preHandlerAsyncHookHandler = async (req) => {
    if (keys.has(req)) return;
    const raw = req.headers[header];
    keys.set(req, await service.authenticate(Array.isArray(raw) ? raw[0] : raw));
  };
  if (options.attachEverywhere !== false) app.addHook('onRequest', attachApiKey);
  if (options.routes === false) return { attachApiKey };

  type Handler = (userId: UserId, req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  const withUser = (fn: Handler) => async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = options.userId(req);
    if (userId === null) return reply.status(401).send({ error: 'auth.unauthenticated', code: 'auth.unauthenticated' });
    try {
      return await fn(userId, req, reply);
    } catch (error) {
      if (error instanceof ApiKeyError) return reply.status(error.status).send({ error: error.code, code: error.code });
      req.log.error({ err: error }, '[api-keys]');
      return reply.status(500).send({ error: 'internal', code: 'internal' });
    }
  };
  const id = (req: FastifyRequest) => String((req.params as { id?: string }).id);

  app.get(`${prefix}/me/api-keys`, withUser(async (userId) => ({
    keys: (await service.list(userId)).map(apiKeyJson),
    permissions: service.permissions,
  })));

  app.post(`${prefix}/me/api-keys`, withUser(async (userId, req, reply) => {
    const input = parseApiKeyInput(req.body, false);
    if (!input) throw new ApiKeyError('api_keys.body_invalid', 400);
    const { key, record } = await service.create(userId, {
      label: input.label!,
      permissions: input.permissions!,
      allResources: input.allResources!,
      resources: input.resources ?? [],
    });
    return reply.status(201).send({ key, api_key: apiKeyJson(record) });
  }));

  app.patch(`${prefix}/me/api-keys/:id`, withUser(async (userId, req) => {
    const input = parseApiKeyInput(req.body, true);
    if (!input) throw new ApiKeyError('api_keys.body_invalid', 400);
    return apiKeyJson(await service.update(userId, id(req), input));
  }));

  app.get(`${prefix}/me/api-keys/:id/key`, withUser(async (userId, req, reply) => {
    void reply.header('Cache-Control', 'no-store');
    return { key: await service.reveal(userId, id(req)) };
  }));

  app.delete(`${prefix}/me/api-keys/:id`, withUser(async (userId, req) => {
    await service.revoke(userId, id(req));
    return { ok: true };
  }));

  return { attachApiKey };
}
