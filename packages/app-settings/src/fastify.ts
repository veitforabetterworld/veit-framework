import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { AppSettingsError, type AppSettings } from './index.js';
import { appSettingsErrorBody, listSettings, saveSettings } from './routes.js';

/**
 * Fastify-Anbindung der Admin-Einstellungen, gleiche Routen und gleiches JSON wie `createAppSettingsRouter`:
 *   GET  {prefix}              { settings: { key: value | { stored } } }
 *   PUT  {prefix}              body { key: value }; Geheimnisse: '' behält, null löscht. Antwort wie GET.
 *   GET  {prefix}/:key/secret  { value } eines Geheimnisses, nicht gecacht.
 *
 *   registerFastifyAppSettings(app, { settings, keys, prefix: '/v1/admin/settings', guard: requireAdmin });
 */
export type FastifyAppSettingsOptions = {
  settings: AppSettings;
  /** The keys the admin area lists and may change; secrets among them can be revealed. */
  keys: readonly string[];
  /** Pfad der Routen, z. B. `/v1/admin/settings`. */
  prefix: string;
  /** preHandler vor jeder Route, z. B. nur Admins durchlassen (antwortet selbst mit 401/403). */
  guard: preHandlerAsyncHookHandler;
  /** Wie bei Express: Fehlercode (400 mit `fields`) oder null. */
  validate?(
    values: Record<string, string | null>,
    current: Record<string, string | null>,
  ): Promise<{ code: string; key?: string } | null> | { code: string; key?: string } | null;
  /** After a save, e.g. to drop a cached SMTP transport. */
  onSaved?: (keys: string[]) => void | Promise<void>;
};

export function registerFastifyAppSettings(app: FastifyInstance, options: FastifyAppSettingsOptions): void {
  const { settings } = options;
  const keys = new Set(options.keys);
  const prefix = options.prefix.replace(/\/$/, '');
  const route = { preHandler: options.guard };

  const handle =
    (fn: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>) =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      try {
        return await fn(req, reply);
      } catch (error) {
        const known = appSettingsErrorBody(error);
        if (known) return reply.status(known.status).send(known.body);
        req.log.error({ err: error }, '[app-settings]');
        return reply.status(500).send({ error: 'internal', code: 'internal' });
      }
    };

  // Mit und ohne Schrägstrich am Ende: ältere Clients (und Express) riefen `{prefix}/` auf, Fastify trennt beides.
  const roots = prefix ? [prefix, `${prefix}/`] : ['/'];
  const list = handle(async () => listSettings(settings, keys));
  const save = handle(async (req) => {
    const saved = await saveSettings(settings, keys, req.body, options.validate?.bind(options));
    await options.onSaved?.(saved);
    return listSettings(settings, keys);
  });
  for (const root of roots) {
    try {
      app.get(root, route, list);
      app.put(root, route, save);
    } catch (error) {
      // Mit `ignoreTrailingSlash` (z. B. hochwasserdienst) ist `{prefix}/` schon dieselbe Route wie `{prefix}`.
      if ((error as { code?: unknown }).code !== 'FST_ERR_DUPLICATED_ROUTE') throw error;
    }
  }

  app.get(
    `${prefix}/:key/secret`,
    route,
    handle(async (req, reply) => {
      const key = String((req.params as { key?: string }).key);
      if (!keys.has(key) || !settings.isSecret(key)) throw new AppSettingsError('settings.not_secret', 404, key);
      const value = await settings.reveal(key);
      void reply.header('Cache-Control', 'no-store');
      return { value };
    }),
  );
}
