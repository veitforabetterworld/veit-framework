import type { FastifyInstance } from 'fastify';

import type { VeitGroupsWebhookEvent } from './types.js';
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
