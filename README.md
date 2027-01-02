# veit-framework

Fertige Module für Node- und React-Projekte: Anmeldung, API-Keys, Dialoge, Formular-Controls, Karten, Adressen, Tags. Die Pakete liegen unter `packages/` und werden als pnpm-Workspace-Pakete eines Host-Projekts eingebunden.

## Module

| Paket | Inhalt |
|-------|--------|
| `@veit/ui` | Bausteine in React Native für Webseite und Android-App: Seiten, Popups, Eingaben, Listen, Sortieren, Zeichenfläche ([docs/ui.md](docs/ui.md)) |
| `@veit/app` | Rahmen jeder App: Start, Seiten und Adressen, Zurück, Anmeldung, Offline-Zeile; Expo-, Metro- und Signatur-Einstellungen für Android ([docs/app.md](docs/app.md)) |
| `@veit/react-chat` | Chat: Verlauf, Nachrichten, Werkzeugaufrufe, Eingabe ([docs/ui.md](docs/ui.md#chat-veitreact-chat)) |
| `@veit/react-i18n` | Sprache der Oberfläche für alle Projekte, acht Sprachen (`VEIT_LOCALES`): `createVeitI18n({ app, catalogs: { de, en } })` mit typisierten Katalogen der App (`I18nProvider`, `useI18n` mit `t`/`tf`/Formatierung über `@veit/intl`, `tr`/`trFormat`, `getActiveLocale`/`getBaseLocale`), übrige Sprachen vom Textdienst im Konto (gecacht, nie Schlüssel sichtbar), angemeldet gilt die Sprache des zentralen Kontos (`user.locale`), Key `veit-locale`, Sprachwahl `VeitLocaleSwitch`, `flattenVeitCatalog`, Fehlertexte `veitErrorText`/`errorTexts` mit Fallback auf die Auth-Texte. Siehe [docs/i18n.md](docs/i18n.md) und [packages/react-i18n/README.md](packages/react-i18n/README.md) |
| `@veit/react-auth` | Anmeldung am zentralen Konto für Webseite und App: `createVeitAuth`, `VeitSignInScreen`, `VeitSignedIn`, Fehlertexte, `veitFetchJson` |
| `@veit/react-account` | Kontoseite einer App (`VeitAccountPage`), angemeldete Geräte, `VeitAvatar` |
| `@veit/react-app-settings` | Einstellungen einer App als Liste mit Popup, samt Mailversand |
| `@veit/react-admin` | Adminbereich jeder App: Zugang, Reiter, Benutzer, Einstellungen |
| `@veit/react-api-keys` | `VeitApiKeysPanel` für die Kontoseite: Keys mit Berechtigungen und Geltungsbereich anlegen, anzeigen, bearbeiten, sperren; auch ein Key pro Ressource und feste Rechte |
| `@veit/react-web-push` | Mitteilungen in Browser und App (`VeitPushPanel`, `ensureVeitPush`), Service Worker für den Start ohne Netz (Vite-Plugin `veitServiceWorker`), Installation der Webseite (`VeitInstallHint`, `VeitInstallGuide`) |
| `@veit/offline-store` | Gelesene oRPC-Antworten auf dem Gerät: `createOfflineLink` (erst Netz, sonst die Kopie), Speicher für Browser (IndexedDB) und App (SQLite), `createOfflineStatus` |
| `@veit/offline-sync` | Offline bearbeiten: Warteschlange auf dem Gerät, reservierte IDs, Zusammenführen Feld für Feld, Konflikte; `./server` mit `saveChanges`, `savePatch`, `reserveIds` ([docs/offline.md](docs/offline.md)) |
| `@veit/react-offline-sync` | Senden im Hintergrund (`useVeitSync`), offene Änderungen und Konfliktliste (`VeitSyncButton`), Texte der Codes (`syncCodeText`) |
| `@veit/react-field-tags` | Tags anzeigen (`VeitTagBadges`), auswählen (`VeitTagPicker`) und als Baum bearbeiten (`VeitTagsEditor`) |
| `@veit/react-photo` | `VeitPhoto`: Foto aufnehmen, auswählen, ansehen, ersetzen; `useVeitPhotoPick` ohne Vorschaubild; `uploadVeitPhoto` |
| `@veit/react-live-sync` | `useVeitLiveSync`: neuere Revisionen von `@veit/live-sync` in Browser und App |
| `@veit/react-region-data` | Offlinekarten: `VeitRegions` (Regionen laden, aktualisieren, löschen), `VeitRegionMissing` (Hinweis auf der Karte) zu `@veit/region-data` |
| `@veit/react-share-link` | `VeitShareLink`: Link kopieren, teilen, als QR-Code |
| `@veit/react-map` | Karte für Webseite und App: `VeitMap` mit Hintergründen, Globus und Gelände, Marker und Griffe, Ortssuche, Standort, Zeichnen, Drucken und Export ([docs/ui.md](docs/ui.md#karte-veitreact-map)) |
| `@veit/auth-server` | Personen und Sitzungen einer App hinter dem zentralen Konto, Benutzerliste für Admins, Löschung (auch Soft-Delete), Anmeldung mit Passwort für lokale und selbst gehostete Installationen; Adapter `/fastify`, `/pg`, Mailversand `/smtp` |
| `@veit/oidc-client` | Single Sign-on gegen das zentrale Konto (ZITADEL auf account.plenivo.de): `registerFastifyOidc` mit Login über PKCE, Callback, Logout und Back-Channel-Logout; die App behält ihr eigenes Session-Cookie (`user_sessions`), Name, E-Mail, Bild, Sprache (`locale`) und `is_admin` kommen vom IdP. Siehe [docs/sso.md](docs/sso.md) |
| `@veit/zitadel` | Schlanker Client für die ZITADEL-APIs: Nutzer, Sessions, OIDC-Auth-Requests, Organisationen, Projekte, Grants |
| `@veit/api-keys` | API-Keys pro Benutzer oder Organisation: Berechtigungen, alle Ressourcen oder Auswahl, optional verschlüsselt wieder anzeigbar; Postgres mit eigener Tabelle (`/pg`), Fastify (`/fastify`) |
| `@veit/web-push` | Mitteilungen an Browser (Web Push, VAPID) und Android-App (`/fcm`): Anmeldungen je Gerät und Schalter je Nutzer in Postgres (`/pg`), Routen `/me/push` (`/fastify`), Versand mit Aufräumen |
| `@veit/secret-box` | Das eine Format für Geheimnisse in der Datenbank (`enc1:`, AES-256-GCM); Hauptschlüssel aus `STATE_DIR/keys/master.key` (`loadMasterKey`, Rechte geprüft; `createMasterKeyFile`); Schlüsselwechsel über `/rotate` (`reencryptRows`) |
| `@veit/app-settings` | Einstellungen in einer Schlüssel/Wert-Tabelle: Geheimnisse verschlüsselt, maskiert gelistet, für Admins anzeigbar, generierte interne Schlüssel; Fastify (`/fastify`), SMTP-Einstellungen daraus (`/smtp`) |
| `@veit/password-policy` | Passwortstärke (zxcvbn und Have I Been Pwned), Vorschläge für Passphrasen; Typen ohne Node unter `/types` |
| `@veit/node-server` | Fastify-Grundgerüst: `createApp`, einheitliches Fehlerformat (`registerErrorHandler`, `HttpError` mit `code`), Health-Routen mit Bereitschafts-Prüfungen (`/health/ready`), Rate-Limit (`rateLimit`, `registerRateLimit`), `listen` (HOST, Standard 127.0.0.1), öffentliche Origin |
| `@veit/db` | Postgres-Pool (mit Pool-Optionen) und Drizzle, `checkDatabase`; gemeinsamer Migrations-Runner (`/migrate`, CLI `veit-db-migrate`): drizzle-Ordner, Baseline, journalisierte Code-Migrationen |
| `@veit/link-preview` | Linkvorschau beim Teilen (WhatsApp, Facebook, Signal …): Manifest per Vite-Plugin, Meta-Tags je URL vom Server für Crawler (nginx-Map), Vorschaubilder 1200×630. Siehe [packages/link-preview/README.md](packages/link-preview/README.md) |
| `@veit/intl` | Datum, relative Zeit, Dauer, Zahlen, Geld, Maßeinheiten und Sprachnamen formatieren; Browser und System aus dem User-Agent (`describeUserAgent`, `sessionClientFromUserAgent`) |
| `@veit/app-icons` | Alle App-Icons aus einem Logo-SVG (`branding/logo.svg`, Ziele in `branding/app-icons.json`): Favicon (SVG, ICO), PWA any und maskable, apple-touch-icon, Android Adaptive Icon (Vordergrund, Hintergrund, Monochrom), Legacy-Launcher, Splash, Benachrichtigung, Store-Icon; CLI `veit-app-icons`, `webManifestIcons` fürs Manifest. Siehe Kopf von `src/index.mjs` |
| `@veit/map` | Karte als Daten, ohne React: Inhalte, Hintergründe, Flurkarten der Länder, 3D-Welt (`/world3d`), Geometrie (`/geo`), Export und Import von KML, KMZ, GPX und GeoJSON über ein neutrales Modell (`/export`, `/import`), Ortssuche mit austauschbaren Anbietern (`/search`), OSRM-Routen und Reihenfolge (`/routing`), Druckseite (`/print`), Offlinekarten auf dem Gerät (`/offline`) |
| `@veit/map-regions` | Offlinekarten auf dem Server: Regionen der Welt nach Geofabrik, Ausschnitte aus OpenFreeMap im Hintergrund bauen (`/worker`), Auslieferung in geprüften Teilen (`/fastify`) |
| `@veit/region-data` | Offlinekarten auf dem Gerät und Server: Regionen laden und verwalten (`createRegionStore`), Ortssuche, Umgebung und Routen aus einer Datei je Region (`createRegionServices`), sonst vom Server (`createDeviceServices`) |
| `@veit/brouter` | Routen ohne Internet für Auto, Rad und Fuß mit BRouter, dieselbe Engine in Browser, Node und Android ([packages/brouter/README.md](packages/brouter/README.md)) |
| `@veit/address` | Adress-Typen, Formatierung, Nominatim-Suche |
| `@veit/field-tags` | Tag-Baum ohne UI |
| `@veit/file-storage` | Dateispeicher auf der Platte (`STATE_DIR/storage`) oder S3 (`/s3`), Objekt-Schlüssel ohne Originalnamen, Bildprüfung und Metadaten entfernen, Aufräumen, Platten-Health; `/fastify`: Upload und Abruf (`registerFastifyFileRoutes`), Vorschaubild je Datensatz (`registerFastifyRawImageRoute`); `/image`: Verkleinern mit sharp. Rechte und Zeilen liefert der Dienst |
| `@veit/live-sync` | Live-Sync über Revisionen: Räume im Speicher (`createLiveRooms`), `/fastify`: WebSocket-Route mit Zugriffsprüfung des Dienstes (`registerFastifyLiveSync`) |
| `@veit/embeds` | Öffentliche Einbettungen per Token: Token aus Header oder `?embed=`, erlaubte Herkünfte, `frame-ancestors`; `/fastify`: Einbettungsseite (`registerFastifyEmbedPage`) |
| `@veit/tesseract-ocr` | Texterkennung mit Tesseract.js für Node |

Die React-Pakete bauen auf den gleichnamigen Paketen ohne `react-` auf.

## Einbinden

1. Als Git-Submodul ins Host-Projekt holen, z. B. nach `veit-framework/`.
2. `veit-framework/packages/*` in die `pnpm-workspace.yaml` des Hosts aufnehmen.
3. Pakete in der `package.json` als `"@veit/ui": "workspace:*"` usw. eintragen.
4. Die Node-Pakete bauen: `pnpm --filter "@veit/db" --filter "@veit/auth-server" … run build` (gebaut werden address, api-keys, app-settings, auth-server, db, embeds, field-tags, file-storage, intl, live-sync, map-regions, node-server, password-policy, secret-box, tesseract-ocr, web-push). Die React-Pakete werden als Quelltext eingebunden: Vite- und TS-Aliase auf `veit-framework/packages/<paket>/src/index.ts`.
5. React nur einmal laden: `pnpm.overrides` für `react` und `react-dom`. Das Vite-Plugin `veitUi()` erledigt den Rest ([docs/ui.md](docs/ui.md)).

## Skripte

| Skript | |
|---|---|
| `check-page-loc.mjs` | Zeilenzahl von Seiten begrenzen (Wurzeln und Schwellen setzt der Host) |
| `check-submodule-pins.mjs` | Submodul-Pin steht auf `origin/<branch>` |
| `check-no-tracked-secrets.mjs` | keine versionierten Geheimnis-Dateien oder privaten Schlüssel |
| `load-json-config.mjs`, `assert-required-config.mjs` | JSON-Konfiguration mit lokalem Override laden, Pflichtfelder prüfen |
| `check-i18n-literals.mjs` | kein Text in Komponenten, alles aus den Sprachdateien (Wurzeln, Ignore-Marker, Ausnahmen per Flag) |
| `check-i18n-hardcodes.mjs` | kein hartes Locale wie `de-DE`, gleiche Schlüssel in allen Sprachdateien |
| `check-i18n-central.mjs` | Sprache und Texte nur über `@veit/react-i18n`: kein `/locales`-Abruf, kein eigener Sprach-Context/-Provider, Kataloge nur in `src/i18n`, `createVeitI18n` mit `app`, nie Schlüssel als Text; Ausnahme `i18n-central-ignore`; pre-commit-Vorlage `git-hooks/pre-commit`, siehe [docs/i18n.md](docs/i18n.md) |
| `check-i18n-texts.mjs` | keine doppelten, unbenutzten oder fehlenden Texte in den Katalogen der App; pre-commit-Vorlage und `typecheck`, siehe [docs/i18n.md](docs/i18n.md#keine-doppelten-unbenutzten-oder-fehlenden-texte-check-i18n-textsmjs) |
| `i18n-sync.mjs` | Quelltexte de/en an den Textdienst im Konto melden (Deploy-Workflow, Input `i18n-app`), siehe [docs/deploy-release.md](docs/deploy-release.md#texte-an-das-konto-melden) |
| `check-audit.mjs` | `pnpm audit`: high/critical blockieren, außer in der geprüften Allowlist |
| `only-pnpm.cjs`, `install-git-hooks.mjs` | Installation nur mit pnpm; versionierte Git-Hooks installieren |
| `check-toolchain.mjs` | pnpm 10, Node 22, Vite 8, TypeScript 5.9 im Projekt; meldet Abweichungen |
| `deploy/release.sh` | atomarer Deploy einer Instanz mit Rollback; mit `check-ports.sh`, `render-nginx.sh`, `ecosystem.cjs`, `backup-before-migrate.sh`, siehe [docs/deploy-release.md](docs/deploy-release.md) |
| `ops/host-health-check.sh`, `ops/firewall-ufw.sh` | Host-Check per systemd-Timer, Firewall-Vorlage, siehe [docs/ops.md](docs/ops.md) |

## Deploy und CI

Alle Projekte deployen gleich: Instanz-Datei `/etc/veit/<instanz>/instance.env`, Zustand in `STATE_DIR`, Code in Release-Ordnern, pm2, `release.sh` mit Health-Check und Rollback ([docs/deploy-release.md](docs/deploy-release.md)). Ports und Hosts: [docs/hosts.md](docs/hosts.md). Wiederverwendbare GitHub-Workflows: `.github/workflows/reusable-ci.yml` (Toolchain, Check, Build in einem Job), `reusable-deploy.yml` (Bauen, Archiv per SSH, `release.sh`) und `reusable-android.yml` (signierte Android-App, [docs/app.md](docs/app.md)); die Aktion `.github/actions/build-framework` baut die Framework-Pakete einmal je Stand und hält `packages/*/dist` im Actions-Cache.

Änderungen und brechende Umstellungen stehen in [CHANGES.md](CHANGES.md).

## Lizenz

[PolyForm Noncommercial 1.0.0](LICENSE): frei nutzbar, veränderbar und weitergebbar, aber nur nicht kommerziell. Keine Gewährleistung, keine Haftung.
