// Veraltet: Express-Anbindung. Neue und umgestellte Hosts nutzen `@veit/app-settings/fastify` (gleiche Routen, gleiches
// JSON). Bleibt, bis tracker, sprachassistent und hochwasserdienst auf Fastify umgestellt sind.
import { Router, type RequestHandler, type Response } from 'express';
import { AppSettingsError, type AppSettings } from './index.js';
import { appSettingsErrorBody, listSettings, saveSettings } from './routes.js';

export type AppSettingsRouterOptions = {
  settings: AppSettings;
  /** The keys the admin area lists and may change; secrets among them can be revealed. */
  keys: readonly string[];
  /** Runs before every route, e.g. a middleware that only lets admins through. */
  guard: RequestHandler;
  /**
   * Checks a save before anything is stored: `values` are the submitted keys (secrets '' = keep, null = delete), `current`
   * the stored values of all keys (secrets decrypted). Return an error code (sent as 400 with `fields: { [key]: code }`)
   * or null. A method, so hosts may keep a callback typed with `Record<string, string>`.
   */
  validate?(
    values: Record<string, string | null>,
    current: Record<string, string | null>,
  ): Promise<{ code: string; key?: string } | null> | { code: string; key?: string } | null;
  /** After a save, e.g. to drop a cached SMTP transport. */
  onSaved?: (keys: string[]) => void | Promise<void>;
};

function fail(res: Response, error: unknown): void {
  const known = appSettingsErrorBody(error);
  if (known) {
    res.status(known.status).json(known.body);
    return;
  }
  console.error('[app-settings]', error);
  res.status(500).json({ error: 'internal', code: 'internal' });
}

/**
 * Routes for the admin area, mounted by the host (e.g. under /admin/settings):
 * - GET  /             { settings: { key: value | { stored } } }
 * - PUT  /             body { key: value }; secrets: '' keeps the stored one, null deletes it; null clears other keys
 *                      too (sent as ''). Answers like GET. Errors: 400 { code, key, fields: { [key]: code } }.
 * - GET  /:key/secret  { value } of a secret, not cached.
 */
/** @deprecated Fastify: `registerFastifyAppSettings` aus `@veit/app-settings/fastify`. */
export function createAppSettingsRouter(options: AppSettingsRouterOptions): Router {
  const { settings } = options;
  const keys = new Set(options.keys);
  const router = Router();
  router.use(options.guard);

  const list = () => listSettings(settings, keys);

  router.get('/', (_req, res) => {
    list().then((body) => res.json(body), (error: unknown) => fail(res, error));
  });

  router.put('/', (req, res) => {
    (async () => {
      const saved = await saveSettings(settings, keys, req.body, options.validate?.bind(options));
      await options.onSaved?.(saved);
      res.json(await list());
    })().catch((error: unknown) => fail(res, error));
  });

  router.get('/:key/secret', (req, res) => {
    const key = String(req.params.key);
    if (!keys.has(key) || !settings.isSecret(key)) {
      fail(res, new AppSettingsError('settings.not_secret', 404, key));
      return;
    }
    settings.reveal(key).then(
      (value) => {
        res.set('Cache-Control', 'no-store');
        res.json({ value });
      },
      (error: unknown) => fail(res, error),
    );
  });

  return router;
}
