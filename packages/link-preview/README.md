# @veit/link-preview

Linkvorschau für Single-Page-Apps: Wer einen Link der App in WhatsApp, Signal, Telegram, Facebook, Slack usw. teilt,
sieht Titel, Beschreibung und ein Bild der Seite (Open Graph, Twitter Card `summary_large_image`, 1200×630). Crawler
führen kein JavaScript aus; darum setzt der Server die Tags je URL in `index.html` ein.

## Ablauf

1. **Manifest zur Build-Zeit** (`veitLinkPreview` aus `@veit/link-preview/vite`): Die App beschreibt ihre Seiten mit
   Texten aus ihren Sprachkatalogen (de, en) und Bildern unter `public/`. Das Plugin schreibt `link-preview.json`
   neben `index.html` und setzt die Vorschau der Fallback-Seite (ohne `og:url`) in die statische `index.html`.
   Seiten mit Parameter (`/lampe/:id`) tragen `resolve: "lamp"` und Platzhalter (`{name}`) in den Texten.
2. **Server** (`createLinkPreviewServer`, `registerLinkPreviewRoute` aus `@veit/link-preview/server`): liest
   `index.html` und `link-preview.json` des Releases, füllt Muster über Resolver der App (nur öffentliche Inhalte,
   sonst `null` → Fallback) und liefert die Seite mit den Tags aus. Origin aus `PUBLIC_URL`.
3. **nginx**: `nginx/veit-link-preview.conf` (Map `$veit_link_preview_bot`) nach `/etc/nginx/conf.d/`; in der Site
   gehen nur Seitenaufrufe von Crawlern ohne Dateitreffer an die API, alle anderen bekommen wie bisher die statische
   `index.html`. Ist die API nicht erreichbar, liefert nginx die statische Datei (mit der Fallback-Vorschau).
4. **Bilder** (`renderLinkPreviewCards` aus `@veit/link-preview/cards`, playwright-core): Karten 1200×630 im gleichen
   Aufbau (Marke, Titel, Untertitel, Bild rechts). Einmal auf dem Entwicklerrechner erzeugen und unter `public/og/`
   ablegen; Resolver dürfen eigene Bilder liefern (z. B. das Vorschaubild einer Lampe).

## Einbinden

```ts
// vite.config.ts
import { veitLinkPreview } from "@veit/link-preview/vite";
plugins: [react(), veitLinkPreview({ manifest: () => buildLinkPreviewManifest(origin) })];

// API (Fastify)
import { createLinkPreviewServer, registerLinkPreviewRoute } from "@veit/link-preview/server";
const server = createLinkPreviewServer({
  webRoot: resolve(ROOT, "apps/web/dist"),
  origin: env.publicUrl,
  resolvers: { lamp: async ({ id }) => ((lamp = await publicLamp(id)) ? { values: { name: lamp.name } } : null) },
});
registerLinkPreviewRoute(app, "/v1/link-preview", server);
```

nginx-Site (API ohne Präfix unter `/v1`, Upstream `veit_<instanz>_api`):

```nginx
location / {
  try_files $uri $uri/ @spa;
}

# Seiten der App: Crawler bekommen index.html mit den Tags der URL von der API, alle anderen die statische Datei.
location @spa {
  recursive_error_pages on;
  error_page 418 = @link_preview;
  if ($veit_link_preview_bot) { return 418; }
  try_files /index.html =404;
}

location @link_preview {
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_set_header Host $host;
  proxy_set_header X-Link-Preview-Path $request_uri;
  proxy_intercept_errors on;
  error_page 404 500 502 503 504 = @spa_static;
  rewrite ^ /v1/link-preview break;
  proxy_pass http://veit_<instanz>_api;
}

location @spa_static {
  try_files /index.html =404;
}
```

Header-Snippets und `Cache-Control` wie in den übrigen Locations der Site.

## Prüfen

```bash
curl -s -A "facebookexternalhit/1.1" https://<domain>/<pfad> | grep -E "og:|twitter:|<title>"
curl -s -A "WhatsApp/2.23" "https://<domain>/<pfad>?lang=en" | grep og:title
```

Lokal: Der Vite-Dev-Server antwortet Crawler-User-Agents ebenso (Muster mit Resolver: Fallback). Danach im
[Sharing Debugger](https://developers.facebook.com/tools/debug/) neu abrufen lassen; WhatsApp hält Vorschauen eine
Weile im Cache.

## Build

```bash
pnpm --filter @veit/link-preview build
pnpm --filter @veit/link-preview test
```
