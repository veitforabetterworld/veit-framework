import { readFile } from 'node:fs/promises';
import type { FastifyInstance, FastifyRequest } from 'fastify';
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
 *
 * `renderHtml` (optional) verändert die Seite je Anfrage, z. B. Open-Graph-Tags der Linkvorschau für gültige Tokens.
 * Wirft er, geht die unveränderte Seite hinaus; CSP und Status bleiben in jedem Fall wie oben.
 */
export type FastifyEmbedPageRenderContext = {
  /** Token in Kleinbuchstaben; `null`, wenn er keine UUID ist. */
  token: string | null;
  /** Ob der Token gültig ist (`allowedOrigins` lieferte eine Liste). */
  found: boolean;
  req: FastifyRequest;
};

export type FastifyEmbedPageOptions = {
  path: string;
  indexHtml: string;
  allowedOrigins: (token: string) => Promise<readonly string[] | null>;
  renderHtml?: (html: string, context: FastifyEmbedPageRenderContext) => string | Promise<string>;
};

export async function registerFastifyEmbedPage(app: FastifyInstance, options: FastifyEmbedPageOptions): Promise<void> {
  let cached: string | null = null;
  const html = async () => (cached ??= await readFile(options.indexHtml, 'utf8'));

  app.get(`${options.path}/:token`, async (req, reply) => {
    const raw = (req.params as { token: string }).token;
    const token = isEmbedToken(raw) ? raw.toLowerCase() : null;
    const origins = token ? await options.allowedOrigins(token) : null;
    let page = await html();
    if (options.renderHtml) {
      try {
        page = await options.renderHtml(page, { token, found: origins != null, req });
      } catch (error) {
        req.log.warn({ err: error }, 'embed page: renderHtml failed');
      }
    }
    reply.removeHeader('x-frame-options');
    void reply.header('Content-Security-Policy', frameAncestors(origins));
    void reply.header('Cache-Control', 'no-store');
    void reply.header('Referrer-Policy', 'no-referrer');
    return reply
      .status(origins == null ? 404 : 200)
      .type('text/html; charset=utf-8')
      .send(page);
  });
}
