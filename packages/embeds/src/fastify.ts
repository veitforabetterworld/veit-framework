import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import { frameAncestors, isEmbedToken } from './index.js';

/**
 * Einbettungsseite: liefert die `index.html` der Web-App für `GET <path>/:token` mit `frame-ancestors` aus den
 * erlaubten Herkünften des Tokens (ohne `X-Frame-Options`, das sonst jede fremde Einbettung verbietet). nginx leitet
 * `/embed/` dafür an die API statt an die statischen Dateien.
 *
 *   await registerFastifyEmbedPage(app, {
 *     path: '/v1/embed-page', indexHtml: join(ROOT, 'apps/web/dist/index.html'),
 *     allowedOrigins: async (token) => (await findEmbed(token))?.allowedOrigins ?? null,   // null = unbekannt
 *   });
 *
 * Unbekannte Tokens bekommen dieselbe Seite mit 404 und `frame-ancestors 'none'`; die Web-App zeigt „nicht gefunden“.
 */
export type FastifyEmbedPageOptions = {
  path: string;
  indexHtml: string;
  allowedOrigins: (token: string) => Promise<readonly string[] | null>;
};

export async function registerFastifyEmbedPage(app: FastifyInstance, options: FastifyEmbedPageOptions): Promise<void> {
  let cached: string | null = null;
  const html = async () => (cached ??= await readFile(options.indexHtml, 'utf8'));

  app.get(`${options.path}/:token`, async (req, reply) => {
    const token = (req.params as { token: string }).token;
    const origins = isEmbedToken(token) ? await options.allowedOrigins(token.toLowerCase()) : null;
    reply.removeHeader('x-frame-options');
    void reply.header('Content-Security-Policy', frameAncestors(origins));
    void reply.header('Cache-Control', 'no-store');
    void reply.header('Referrer-Policy', 'no-referrer');
    return reply
      .status(origins == null ? 404 : 200)
      .type('text/html; charset=utf-8')
      .send(await html());
  });
}
