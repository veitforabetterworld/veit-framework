import type { FastifyInstance, FastifyRequest } from 'fastify';

import { VEIT_GROUPS_CONTENT_MAX_ITEMS, VEIT_GROUPS_CONTENT_PATH, veitGroupsBearerMatches, veitGroupsContentLocale } from './content.js';
import type { VeitGroupContentItem, VeitGroupsWebhookEvent } from './types.js';
import { readVeitGroupsWebhook, VEIT_GROUPS_SIGNATURE_HEADER } from './webhook.js';

/** Standardpfad des Webhooks (`groupsWebhookPath` in `services.json`). */
export const VEIT_GROUPS_WEBHOOK_PATH = '/api/v1/veit/groups/webhook';

export type FastifyVeitGroupsWebhookOptions = {
  /** Dienst-Schlüssel, mit dem das Konto signiert (wie beim Client). */
  apiKey: string;
  /** Standard `VEIT_GROUPS_WEBHOOK_PATH`. */
  path?: string;
  /**
   * Verarbeitet das Ereignis, z. B. `(event) => veitApplyGroupsWebhook(client, store, event)`. Wirft es, antwortet die
   * Route mit 500 und das Konto stellt erneut zu.
   */
  onEvent: (event: VeitGroupsWebhookEvent) => Promise<void> | void;
};

/**
 * Webhook-Empfang für Fastify: prüft `X-Veit-Signature` gegen den rohen Body (eigener JSON-Parser nur in diesem
 * Teilbaum), antwortet 204 nach `onEvent`, 401 bei falscher Signatur oder unpassendem Body.
 *
 *   await registerFastifyVeitGroupsWebhook(app, { apiKey, onEvent: (e) => veitApplyGroupsWebhook(groups, store, e) });
 */
export async function registerFastifyVeitGroupsWebhook(app: FastifyInstance, options: FastifyVeitGroupsWebhookOptions): Promise<void> {
  const path = options.path ?? VEIT_GROUPS_WEBHOOK_PATH;
  await app.register(async (scope) => {
    scope.removeContentTypeParser('application/json');
    scope.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 64 * 1024 }, (_req, body, done) => done(null, body));
    scope.post(path, async (req, reply) => {
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const event = readVeitGroupsWebhook(raw, req.headers[VEIT_GROUPS_SIGNATURE_HEADER], options.apiKey);
      if (event == null) return reply.code(401).send({ error: 'groups.webhook_invalid' });
      await options.onEvent(event);
      return reply.code(204).send();
    });
  });
}

export type FastifyVeitGroupsContentOptions = {
  /** Dienst-Schlüssel (derselbe wie beim Webhook); das Konto schickt ihn als `Authorization: Bearer …`. */
  apiKey: string;
  /** Standard `VEIT_GROUPS_CONTENT_PATH` (`/api/v1/veit/groups/:groupId/content`); muss `:groupId` enthalten. */
  path?: string;
  /**
   * Inhalte der Gruppe (Konto-Gruppen-ID), die die Person `sub` sehen darf; unbekannte Gruppe oder Person: `[]`.
   * `locale` aus `Accept-Language` (z. B. `de`) für den Typnamen. `req` z. B. für den öffentlichen Ursprung.
   */
  list: (groupId: string, sub: string, locale: string, req: FastifyRequest) => Promise<VeitGroupContentItem[]>;
};

/**
 * Endpunkt „Inhalte je Gruppe“ für Fastify: prüft den Bearer-Schlüssel (401 `groups.unauthorized`), verlangt `?sub=`
 * (400 `groups.sub_required`), ruft `list` und antwortet `{ items }` (höchstens `VEIT_GROUPS_CONTENT_MAX_ITEMS`,
 * `Cache-Control: no-store`).
 *
 *   await registerFastifyVeitGroupsContent(app, { apiKey, list: (groupId, sub, locale) => myContent(groupId, sub, locale) });
 */
export async function registerFastifyVeitGroupsContent(app: FastifyInstance, options: FastifyVeitGroupsContentOptions): Promise<void> {
  const path = options.path ?? VEIT_GROUPS_CONTENT_PATH;
  if (!path.includes(':groupId')) throw new TypeError('[veit-groups] content path must contain :groupId');
  app.get(path, async (req, reply) => {
    if (!veitGroupsBearerMatches(req.headers.authorization, options.apiKey)) {
      return reply.code(401).send({ error: 'groups.unauthorized' });
    }
    const groupId = (req.params as Record<string, unknown>).groupId;
    const sub = (req.query as Record<string, unknown> | undefined)?.sub;
    if (typeof groupId !== 'string' || !groupId || groupId.length > 128) return reply.code(400).send({ error: 'groups.group_invalid' });
    if (typeof sub !== 'string' || !sub || sub.length > 128) return reply.code(400).send({ error: 'groups.sub_required' });
    const items = await options.list(groupId, sub, veitGroupsContentLocale(req.headers['accept-language']), req);
    void reply.header('cache-control', 'no-store');
    return { items: items.slice(0, VEIT_GROUPS_CONTENT_MAX_ITEMS) };
  });
}
