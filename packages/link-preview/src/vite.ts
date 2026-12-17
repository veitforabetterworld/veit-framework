/**
 * Vite-Plugin der Linkvorschau. Im Build: `link-preview.json` (das Manifest) neben index.html und in index.html die
 * Vorschau der Fallback-Seite (ohne og:url), damit auch die statische Datei eine Vorschau hat (Startseite, API
 * nicht erreichbar). Im Dev-Server bekommen Crawler-User-Agents die Seite mit den Tags ihrer URL (Muster mit
 * Resolver: Fallback), zum Ausprobieren mit curl -A "facebookexternalhit/1.1".
 */
import { isLinkPreviewBot } from "./bots.js";
import { applyLinkPreview, fallbackPage, previewOfPage, resolveLinkPreview, type LinkPreviewManifest } from "./linkPreview.js";
import { LINK_PREVIEW_MANIFEST_FILE } from "./server.js";

type DevRequest = { url?: string; method?: string; headers: Record<string, string | string[] | undefined> };
type DevResponse = { setHeader(name: string, value: string): unknown; end(body: string): unknown };
type DevServer = {
  middlewares: { use(fn: (req: DevRequest, res: DevResponse, next: () => void) => void): unknown };
  transformIndexHtml(url: string, html: string): Promise<string>;
  config: { root: string };
};
type EmitContext = { emitFile(file: { type: "asset"; fileName: string; source: string }): unknown };

/** Rückgabe passt zu Vites `Plugin` (ohne Typabhängigkeit von vite). */
export type VeitLinkPreviewPlugin = {
  name: string;
  configureServer(server: DevServer): void;
  transformIndexHtml: { order: "post"; handler(html: string): Promise<string> };
  generateBundle(this: EmitContext): Promise<void>;
};

export type VeitLinkPreviewOptions = {
  /** Das Manifest oder eine Funktion, die es baut (einmal je Build bzw. je Aufruf im Dev-Server). */
  manifest: LinkPreviewManifest | (() => LinkPreviewManifest | Promise<LinkPreviewManifest>);
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Manifest grob prüfen (Version, Seiten, Sprachen), sonst Fehler mit Grund. */
function checkManifest(m: LinkPreviewManifest | undefined): LinkPreviewManifest {
  if (!m || typeof m !== "object") throw new Error("Manifest fehlt"); // i18n-ignore: Build-Meldung
  if (m.version !== 1 || !Array.isArray(m.pages) || !m.pages.length || !m.locales || !Object.keys(m.locales).length) {
    throw new Error("Manifest unvollständig (version, pages, locales)"); // i18n-ignore: Build-Meldung
  }
  return m;
}

export function veitLinkPreview(options: VeitLinkPreviewOptions): VeitLinkPreviewPlugin {
  let cached: Promise<LinkPreviewManifest> | null = null;
  const build = () => Promise.resolve(typeof options.manifest === "function" ? options.manifest() : options.manifest);
  // Im Build einmal, im Dev-Server bei jedem Abruf neu (Texte ändern sich beim Arbeiten).
  let dev = false;
  const manifest = () => (dev ? build() : (cached ??= build()));
  return {
    name: "veit-link-preview",
    configureServer(server) {
      dev = true;
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "/";
        const accept = first(req.headers.accept) ?? "";
        const path = url.split("?")[0];
        // Nur Seitenaufrufe von Crawlern, keine Dateien und keine Module von Vite.
        if (req.method !== "GET" || !isLinkPreviewBot(first(req.headers["user-agent"])) || /\.[a-z0-9]+$/i.test(path) || path.startsWith("/@") || (accept && !accept.includes("text/html") && !accept.includes("*/*"))) {
          return next();
        }
        void (async () => {
          const { readFile } = await import("node:fs/promises");
          const { join } = await import("node:path");
          const m = await manifest();
          const html = await server.transformIndexHtml(url, await readFile(join(server.config.root, "index.html"), "utf8"));
          const preview = await resolveLinkPreview(m, url, { origin: m.origin, acceptLanguage: first(req.headers["accept-language"]) });
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(applyLinkPreview(html, preview));
        })().catch(() => next());
      });
    },
    transformIndexHtml: {
      order: "post",
      async handler(html) {
        // Ein kaputtes Manifest darf die Seite nie blockieren: dann index.html unverändert und eine Warnung.
        try {
          const m = checkManifest(await manifest());
          return applyLinkPreview(html, previewOfPage(m, fallbackPage(m), { lang: Object.keys(m.locales)[0] }));
        } catch (error) {
          console.warn(`[veit-link-preview] ${error instanceof Error ? error.message : String(error)}`);
          return html;
        }
      },
    },
    async generateBundle() {
      // Im Build fällt ein kaputtes Manifest auf (die API bräuchte es zur Laufzeit).
      this.emitFile({ type: "asset", fileName: LINK_PREVIEW_MANIFEST_FILE, source: `${JSON.stringify(checkManifest(await manifest()), null, 2)}\n` });
    },
  };
}
