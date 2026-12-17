import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isLinkPreviewBot, LINK_PREVIEW_BOTS } from "./bots.js";
import { applyLinkPreview, clampText, matchPath, pickLanguage, resolveLinkPreview, type LinkPreviewManifest } from "./linkPreview.js";
import { createLinkPreviewServer, registerLinkPreviewRoute } from "./server.js";
import { veitLinkPreview } from "./vite.js";

const manifest: LinkPreviewManifest = {
  version: 1,
  origin: "https://example.test",
  siteName: { de: "Beispiel", en: "Example" },
  locales: { de: "de_DE", en: "en_US" },
  fallback: "/",
  pages: [
    { path: "/", title: { de: "Start", en: "Home" }, description: { de: "Alles über Lampen", en: "All about lamps" }, image: { url: "/og/start.jpg", width: 1200, height: 630 } },
    { path: "/lampe/neu", title: { de: "Neue Lampe", en: "New lamp" }, description: { de: "Entwerfen", en: "Design" } },
    {
      path: "/lampe/:id",
      resolve: "lamp",
      type: "article",
      title: { de: "Lampe „{name}“", en: "Lamp “{name}”" },
      description: { de: "Von {owner} & Co. <b>", en: "By {owner}" },
      image: { url: "/og/lampe.jpg", width: 1200, height: 630, alt: { de: "Eine Lampe", en: "A lamp" } },
      resolvedImageAlt: { de: "Vorschau von {name}", en: "Preview of {name}" },
    },
  ],
};

const INDEX = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="alt" />
    <title>Alt</title>
  </head>
  <body><div id="root"></div></body>
</html>`;

test("bots: Messenger und Netze ja, Browser nein", () => {
  for (const ua of ["facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "WhatsApp/2.23.20.0 A", "TelegramBot (like TwitterBot)", "Mozilla/5.0 (compatible; Discordbot/2.0)"]) {
    assert.equal(isLinkPreviewBot(ua), true, ua);
  }
  assert.equal(isLinkPreviewBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"), false);
  assert.equal(isLinkPreviewBot(undefined), false);
});

test("bots: nginx-Map hat dieselbe Liste", () => {
  const conf = readFileSync(new URL("../nginx/veit-link-preview.conf", import.meta.url), "utf8");
  const list = /"~\*\(([^)]+)\)"/.exec(conf)?.[1].split("|");
  assert.deepEqual(list, [...LINK_PREVIEW_BOTS]);
});

test("matchPath und Sprache", () => {
  assert.deepEqual(matchPath("/lampe/:id", "/lampe/a%20b/"), { id: "a b" });
  assert.equal(matchPath("/lampe/:id", "/lampe/a/bearbeiten"), null);
  assert.equal(pickLanguage(manifest, { acceptLanguage: "fr-FR,en;q=0.8,de;q=0.5" }), "en");
  assert.equal(pickLanguage(manifest, { query: "lang=en", acceptLanguage: "de" }), "en");
  assert.equal(pickLanguage(manifest, {}), "de");
  assert.equal(clampText("eins zwei drei vier", 12), "eins zwei…");
});

test("resolveLinkPreview: feste Seite, Muster mit Resolver, Fallback", async () => {
  const fixed = await resolveLinkPreview(manifest, "/lampe/neu");
  assert.equal(fixed.title, "Neue Lampe");
  assert.equal(fixed.url, "https://example.test/lampe/neu");
  assert.equal(fixed.image, undefined);

  const resolvers = { lamp: ({ id }: Record<string, string>) => (id === "1" ? { values: { name: "Mond", owner: "Ada" } } : null) };
  const lamp = await resolveLinkPreview(manifest, "/lampe/1?lang=en", { resolvers, origin: "https://lamp.test/" });
  assert.equal(lamp.title, "Lamp “Mond”");
  assert.equal(lamp.description, "By Ada");
  assert.equal(lamp.type, "article");
  assert.deepEqual(lamp.image, { url: "https://lamp.test/og/lampe.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "A lamp" });
  assert.equal(lamp.locale, "en_US");
  assert.deepEqual(lamp.alternateLocales, ["de_DE"]);

  const own = await resolveLinkPreview(manifest, "/lampe/3", { resolvers: { lamp: () => ({ values: { name: "Stern" }, image: { url: "/api/v1/lamps/3/preview?v=1" } }) } });
  assert.deepEqual(own.image, { url: "https://example.test/api/v1/lamps/3/preview?v=1", alt: "Vorschau von Stern" });

  const missing = await resolveLinkPreview(manifest, "/lampe/2", { resolvers });
  assert.equal(missing.title, "Start");
  assert.equal(missing.url, "https://example.test/");
  const unknown = await resolveLinkPreview(manifest, "/irgendwas");
  assert.equal(unknown.title, "Start");
});

test("applyLinkPreview: ersetzt Titel und Beschreibung, maskiert, idempotent", async () => {
  const preview = await resolveLinkPreview(manifest, "/lampe/1", { resolvers: { lamp: () => ({ values: { name: '"x"', owner: "<Ada>" } }) } });
  const once = applyLinkPreview(INDEX, preview);
  assert.match(once, /<title>Lampe „&quot;x&quot;“ – Beispiel<\/title>/);
  assert.match(once, /<meta property="og:title" content="Lampe „&quot;x&quot;“" \/>/);
  assert.match(once, /<meta name="description" content="Von &lt;Ada&gt; &amp; Co. &lt;b&gt;" \/>/);
  assert.match(once, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(once, /<meta name="twitter:card" content="summary_large_image" \/>/);
  assert.equal((once.match(/name="description"/g) ?? []).length, 1);
  assert.doesNotMatch(once, /<b>/);
  assert.equal(applyLinkPreview(once, preview), once);
  const en = applyLinkPreview(once, await resolveLinkPreview(manifest, "/?lang=en"));
  assert.match(en, /<html lang="en">/);
  assert.equal((en.match(/veit-link-preview -->/g) ?? []).length, 2);
});

test("Server und Route: liest dist, Pfad aus Header oder Wildcard", async () => {
  const dir = mkdtempSync(join(tmpdir(), "link-preview-"));
  try {
    writeFileSync(join(dir, "index.html"), INDEX);
    writeFileSync(join(dir, "link-preview.json"), JSON.stringify(manifest));
    const server = createLinkPreviewServer({ webRoot: dir, origin: "https://prod.test", resolvers: { lamp: () => ({ values: { name: "Mond", owner: "Ada" } }) } });
    const routes = new Map<string, (req: never, reply: never) => Promise<unknown>>();
    registerLinkPreviewRoute({ get: (path, handler) => routes.set(path, handler as never) }, "/v1/link-preview", server);
    const call = async (path: string, req: { url: string; headers: Record<string, string>; params?: unknown }) => {
      const sent: Record<string, string> = {};
      const reply = {
        header: (k: string, v: string) => (sent[k] = v),
        removeHeader: (k: string) => delete sent[k],
        type: (v: string) => (sent["content-type"] = v),
        send: (body: string) => (sent.body = body),
      };
      await routes.get(path)!({ params: {}, ...req } as never, reply as never);
      return sent;
    };
    const viaHeader = await call("/v1/link-preview", { url: "/v1/link-preview", headers: { "x-link-preview-path": "/lampe/9", "accept-language": "en" } });
    assert.match(viaHeader.body, /og:url" content="https:\/\/prod\.test\/lampe\/9"/);
    assert.match(viaHeader.body, /Lamp “Mond”/);
    assert.equal(viaHeader["content-type"], "text/html; charset=utf-8");
    const viaPath = await call("/v1/link-preview/*", { url: "/v1/link-preview/lampe/neu?lang=de", headers: {}, params: { "*": "lampe/neu" } });
    assert.match(viaPath.body, /og:title" content="Neue Lampe"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Vite-Plugin: Fallback in index.html ohne og:url, Manifest als Asset", async () => {
  const plugin = veitLinkPreview({ manifest });
  const html = await plugin.transformIndexHtml.handler(INDEX);
  assert.match(html, /og:title" content="Start"/);
  assert.doesNotMatch(html, /og:url/);
  const files: { fileName: string; source: string }[] = [];
  await plugin.generateBundle.call({ emitFile: (f) => files.push(f) });
  assert.equal(files[0].fileName, "link-preview.json");
  assert.deepEqual(JSON.parse(files[0].source), manifest);
});
