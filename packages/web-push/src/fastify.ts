import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { WebPushError, type UserId, type WebPushPayload, type WebPushService } from './index.js';

/**
 * Fastify-Anbindung, gleiche Routen und gleiches JSON wie `createExpressWebPush`:
 *   GET    {prefix}/me/push                 { configured, public_key, enabled, devices }
 *   PUT    {prefix}/me/push                 { enabled } → wie GET
 *   POST   {prefix}/me/push/subscriptions   PushSubscription.toJSON() → 201 { id }
 *   DELETE {prefix}/me/push/subscriptions   { endpoint } → { ok }
 *   POST   {prefix}/me/push/test            { endpoint? } → { sent, failed, removed }
 */
export type FastifyWebPushOptions = {
  service: WebPushService;
  /** Präfix der Routen, z. B. `/v1`. */
  prefix?: string;
  /** Signed-in user of the request (e.g. getAuthUser from '@veit/auth-server/fastify'), or null. */
  userId: (req: FastifyRequest) => UserId | null;
  /** The test notification (texts in the user's language are the host's job). */
  testPayload: (req: FastifyRequest) => WebPushPayload;
};

export function registerFastifyWebPush(app: FastifyInstance, options: FastifyWebPushOptions): void {
  const { service } = options;
  const prefix = (options.prefix ?? '').replace(/\/$/, '');

  type Handler = (userId: UserId, req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  const withUser = (fn: Handler) => async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = options.userId(req);
    if (userId === null) return reply.status(401).send({ error: 'auth.unauthenticated', code: 'auth.unauthenticated' });
    try {
      return await fn(userId, req, reply);
    } catch (error) {
      if (error instanceof WebPushError) return reply.status(error.status).send({ error: error.code, code: error.code });
      req.log.error({ err: error }, '[web-push]');
      return reply.status(500).send({ error: 'internal', code: 'internal' });
    }
  };
  const field = (req: FastifyRequest, name: string): unknown =>
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>)[name] : undefined;

  const status = async (userId: UserId, reply: FastifyReply) => {
    const s = await service.status(userId);
    void reply.header('Cache-Control', 'no-store');
    return { configured: s.configured, public_key: s.publicKey, enabled: s.enabled, devices: s.devices };
  };

  app.get(`${prefix}/me/push`, withUser(async (userId, _req, reply) => status(userId, reply)));

  app.put(`${prefix}/me/push`, withUser(async (userId, req, reply) => {
    const enabled = field(req, 'enabled');
    if (typeof enabled !== 'boolean') throw new WebPushError('web_push.body_invalid', 400);
    await service.setEnabled(userId, enabled);
    return status(userId, reply);
  }));

  app.post(`${prefix}/me/push/subscriptions`, withUser(async (userId, req, reply) => {
    if (!service.configured()) throw new WebPushError('web_push.not_configured', 503);
    const ua = req.headers['user-agent'];
    const record = await service.subscribe(userId, req.body, typeof ua === 'string' ? ua : null);
    return reply.status(201).send({ id: record.id });
  }));

  app.delete(`${prefix}/me/push/subscriptions`, withUser(async (userId, req) => {
    const endpoint = field(req, 'endpoint');
    if (typeof endpoint !== 'string') throw new WebPushError('web_push.body_invalid', 400);
    await service.unsubscribe(userId, endpoint);
    return { ok: true };
  }));

  app.post(`${prefix}/me/push/test`, withUser(async (userId, req) => {
    if (!service.configured()) throw new WebPushError('web_push.not_configured', 503);
    const endpoint = field(req, 'endpoint');
    const result = await service.sendToUser(userId, options.testPayload(req), {
      endpoint: typeof endpoint === 'string' ? endpoint : undefined,
      ignoreDisabled: true,
      urgency: 'high',
      ttl: 300,
    });
    if (result.sent === 0) throw new WebPushError(result.removed > 0 ? 'web_push.subscription_gone' : 'web_push.not_delivered', 502);
    return result;
  }));
}
