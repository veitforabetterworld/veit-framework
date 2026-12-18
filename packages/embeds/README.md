# @veit/embeds

Öffentliche Einbettungen (nur lesen) per Token, serverseitig. Ein Dienst gibt ein Objekt oder einen Teil davon über
einen zufälligen Token (UUID) frei; fremde Seiten zeigen es im iframe unter `/embed/<token>`. Tabelle, Umfang
(ganzes Objekt oder Teil) und Rechte gehören dem Dienst.

- **Token:** der Web-Client schickt ihn bei API-Aufrufen im Header `x-veit-embed-token` (`EMBED_TOKEN_HEADER`), bei
  Bildern und WebSockets als `?embed=` (`EMBED_TOKEN_QUERY`). `embedTokenFromRequest(req)` liest beides, ungültige
  Formen ergeben null. Mit Token gilt immer der Einbettungs-Modus (nur lesen, nur der freigegebene Teil), auch wenn im
  iframe eine Sitzung besteht; Änderungen antworten dann mit 403.
- **Herkünfte:** `normalizeOrigin`, `normalizeAllowedOrigins` (Eingabe, eine je Zeile), `parseAllowedOrigins`
  (gespeichertes jsonb). Leere Liste: jede Seite darf einbetten.
- **Einbettungsseite** (`/fastify`): `registerFastifyEmbedPage(app, { path, indexHtml, allowedOrigins })` liefert die
  `index.html` der Web-App mit `Content-Security-Policy: frame-ancestors …` aus den Herkünften des Tokens und ohne
  `X-Frame-Options`; unbekannte Tokens 404 mit `frame-ancestors 'none'`. Durchgesetzt wird das vom Browser, nicht
  über den Referer. nginx leitet `/embed/<token>` an die API und lässt dort `X-Frame-Options` und eigenes
  `frame-ancestors` weg.
- **Seite je Anfrage** (optional `renderHtml(html, { token, found, req })`): verändert die ausgelieferte `index.html`,
  etwa Open-Graph-Tags der Linkvorschau (`@veit/link-preview`, `applyLinkPreview`) für gültige Tokens, damit ein
  geteilter Link `/embed/<token>` in Messengern Titel und Bild zeigt. CSP, Status und Cache-Header bleiben; wirft die
  Funktion, geht die unveränderte Seite hinaus.

```ts
await registerFastifyEmbedPage(app, {
  path: '/v1/embed-page',
  indexHtml: join(ROOT, 'apps/web/dist/index.html'),
  allowedOrigins: async (token) => (await findEmbed(token))?.allowedOrigins ?? null,
  // optional: Linkvorschau des geteilten Links
  renderHtml: async (html, { token, found }) => (found && token ? applyLinkPreview(html, await previewFor(token)) : html),
});
```
