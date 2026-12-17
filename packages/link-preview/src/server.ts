/**
 * Serverseite der Linkvorschau: index.html der gebauten App mit den Tags der angefragten URL. Liest
 * `<webRoot>/index.html` und `<webRoot>/link-preview.json` (vom Vite-Plugin) und lädt sie neu, sobald sich die Dateien
 * ändern (neues Release). nginx reicht nur Crawler hierher (nginx/veit-link-preview.conf); Menschen bekommen weiter
 * die statische index.html.
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { applyLinkPreview, resolveLinkPreview, type LinkPreviewManifest, type LinkPreviewResolver } from "./linkPreview.js";

export const LINK_PREVIEW_MANIFEST_FILE = "link-preview.json";

/** Header, in dem nginx die ursprüngliche URL (`$request_uri`) mitgibt. */
export const LINK_PREVIEW_PATH_HEADER = "x-link-preview-path";

export type LinkPreviewServerOptions = {
  /** Ordner der gebauten App (index.html, link-preview.json), z. B. apps/web/dist im Release. */
  webRoot: string;
  /** Öffentliche Origin (PUBLIC_URL); leer: die aus dem Manifest. */
  origin?: string;
  /** Resolver je Name (`resolve` im Manifest), z. B. `mouthpiece: ({ id }) => …`. */
  resolvers?: Record<string, LinkPreviewResolver>;
};

export type LinkPreviewServer = {
  /** HTML für eine URL (Pfad mit Query), Sprache aus `?lang=` oder Accept-Language. */
  render(url: string, options?: { acceptLanguage?: string | null }): Promise<string>;
};

type Loaded = { key: string; html: string; manifest: LinkPreviewManifest };

export function createLinkPreviewServer(options: LinkPreviewServerOptions): LinkPreviewServer {
  const htmlFile = join(options.webRoot, "index.html");
  const manifestFile = join(options.webRoot, LINK_PREVIEW_MANIFEST_FILE);
  let cache: Loaded | null = null;

  const load = (): Loaded => {
    const key = [htmlFile, manifestFile].map((f) => `${statSync(f).mtimeMs}:${statSync(f).size}`).join("|");
    if (cache?.key === key) return cache;
    const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as LinkPreviewManifest;
    if (manifest.version !== 1 || !Array.isArray(manifest.pages)) throw new Error(`link-preview: ${manifestFile} unbekannt`); // i18n-ignore: Serverfehler
    cache = { key, html: readFileSync(htmlFile, "utf8"), manifest };
    return cache;
  };

  return {
    async render(url, renderOptions = {}) {
      const { html, manifest } = load();
      const preview = await resolveLinkPreview(manifest, url, {
        origin: options.origin || manifest.origin,
        acceptLanguage: renderOptions.acceptLanguage,
        resolvers: options.resolvers,
      });
      return applyLinkPreview(html, preview);
    },
  };
}

/** Was registerLinkPreviewRoute von Fastify (oder einem ähnlichen Router) braucht. */
type RouteRequest = { url: string; headers: Record<string, string | string[] | undefined>; params: unknown };
type RouteReply = {
  header(name: string, value: string): unknown;
  removeHeader(name: string): unknown;
  type(contentType: string): unknown;
  send(body: string): unknown;
};
type RouteApp = { get(path: string, handler: (req: RouteRequest, reply: RouteReply) => Promise<unknown>): unknown };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * `GET <path>` (URL im Header `x-link-preview-path`, so setzt ihn nginx) und `GET <path>/*` (URL im Pfad, zum
 * Ausprobieren): index.html mit den Tags der URL. Fehler gehen an den Fehler-Handler der App; nginx liefert dann die
 * statische index.html aus.
 */
export function registerLinkPreviewRoute(app: RouteApp, path: string, server: LinkPreviewServer): void {
  const handler = async (req: RouteRequest, reply: RouteReply) => {
    const fromHeader = first(req.headers[LINK_PREVIEW_PATH_HEADER]);
    const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const wildcard = (req.params as Record<string, string> | undefined)?.["*"];
    const target = fromHeader?.startsWith("/") ? fromHeader : `/${wildcard ?? ""}${query}`;
    const html = await server.render(target, { acceptLanguage: first(req.headers["accept-language"]) });
    // Die Seite ist index.html der App; ihre Sicherheits-Header (CSP) setzt nginx wie für die statische Datei.
    reply.removeHeader("content-security-policy");
    reply.header("cache-control", "no-cache");
    reply.header("vary", "Accept-Language");
    reply.type("text/html; charset=utf-8");
    return reply.send(html);
  };
  app.get(path, handler);
  app.get(`${path}/*`, handler);
}
