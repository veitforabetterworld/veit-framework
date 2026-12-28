# veit-framework

Fertige Module für Node- und React-Projekte: Konten mit MFA, API-Keys, Dialoge, Formular-Controls, Karten, Adressen, Tags. Die Pakete liegen unter `packages/` und werden als pnpm-Workspace-Pakete eines Host-Projekts eingebunden.

## Module

| Paket | Inhalt |
|-------|--------|
| `@veit/react-dialog` | Alles, was über der Seite liegt, mit Browser-Zurück: `VeitPopup` (anzeigen, bearbeiten, Assistent), `VeitConfirm` (Rückfrage, Eingabe), `VeitPicker` (Auswahl, Suche); Entwurf und Nachfrage bei ungespeicherten Änderungen (`useVeitPopupForm`) ([README](packages/react-dialog/README.md)) |
| `@veit/react-controls` | Alle Bausteine für Seiten und Layouts, gemessen am Container statt an Breakpoints (Stufen kompakt/mittel/breit, wenig Überschreibbares). Fundament: `useVeitContainerStage`, `useVeitFit`, Tokens in `theme.css` ([fundament](docs/components/fundament.md)). Kopfzeile und Menü: `VeitHeaderBar` (Konto-Menü, Glocke), `VeitMenuBar` ([header-bar](docs/header-bar.md)). Seite: `VeitPage`, `VeitPageHeader`, `VeitPanel`, `VeitSettingsSection` ([seite](docs/components/seite.md)); `VeitSplitView`, `VeitSectionLayout` ([layout](docs/components/layout.md)). Flächen: `VeitWorkspace`, `VeitDockPanel`, `VeitStage` ([flaechen](docs/components/flaechen.md)); Werkzeug-Rahmen `VeitToolShell` ([werkzeug-rahmen](docs/components/werkzeug-rahmen.md)); `VeitToolbar`, `VeitBoardColumns` ([werkzeuge](docs/components/werkzeuge.md)). Leisten: `VeitTabBar` (gemessen, segmented), `VeitSearchInput`, `VeitFilterBar`, `VeitPageActionBar` ([navigation](docs/components/navigation.md), [leisten](docs/components/leisten.md)). Daten: `VeitDataTable` mit Kartenansicht, `VeitListItem`, `VeitEmptyState` ([daten](docs/components/daten.md)); `VeitGrid`, `VeitPanelCard`, `VeitStatTile` ([raster](docs/components/raster.md)). Formular: `VeitStepper`, `VeitNumberField`, `VeitDisclosure`, `VeitCheckbox`, `VeitCodeInput`, `VeitPasswordField` mit Regeln, `VeitButton` mit Wartezeit ([formular](docs/components/formular.md)). Inhalt: `VeitLoadMore`, `VeitRating`, `VeitCodeBlock` ([inhalt](docs/components/inhalt.md)); Startseite: `VeitLandingHero`, `VeitLandingFeatureSection`, `VeitLandingSteps`, `VeitLandingPhotoStories`, `VeitLandingCallToAction` ([startseite](docs/components/startseite.md)); Diagramm und Zeit: `VeitChartFrame`, `VeitLegend`, `VeitTimeScrubber` ([diagramm-zeit](docs/components/diagramm-zeit.md)). Außerdem Button, Icon-Button, `VeitAlert`, Toasts, Input, Select, Combobox, Switch, Range, Status-Badge, Farbfeld, Personenzeilen, Handschrift-Eingabe, `AppShell`, `VeitAppFooter`, ScrollArea. Braucht `@veit/react-dnd` und `@veit/react-dialog`. |
| `@veit/ui` | Bausteine in React Native für Webseite und Android-App: Knöpfe, Felder, Listen, Popups (Zurück-Taste, Browser-Zurück, Nachfrage bei ungespeicherten Änderungen), Kopfzeile, Werkzeugleiste, Seite und Arbeitsfläche mit Panel für Handy, Tablet und Bildschirm. Ersetzt die `react-*`-Pakete |
| `@veit/react-chat` | Chat-Bausteine: `VeitChat`, `VeitChatTranscript`, `VeitChatMessage`, `VeitChatToolCalls`, `VeitChatTyping`, `VeitChatComposer`, `VeitChatEmpty` ([chat](docs/components/chat.md)); Hosts tragen das Paket in Tailwinds `@source` ein |
| `@veit/react-theme` | Darstellung System/Hell/Dunkel für alle Projekte: `VeitThemeProvider`, `useVeitTheme` (`choice`, `resolved`, `setChoice`, `cycle`), `VeitThemeSwitch` für `actions` von `VeitHeaderBar`, Boot-Skript gegen Aufblitzen mit Vite-Plugin (`@veit/react-theme/vite`), Key `veit-theme`, Übernahme alter Keys. Projekte haben keine eigene Theme-Logik |
| `@veit/react-i18n` | Sprache der Oberfläche für alle Projekte, acht Sprachen (`VEIT_LOCALES`): `createVeitI18n({ app, catalogs: { de, en } })` mit typisierten Katalogen der App (`I18nProvider`, `useI18n` mit `t`/`tf`/Formatierung über `@veit/intl`, `tr`/`trFormat`, `getActiveLocale`/`getBaseLocale`), übrige Sprachen vom Textdienst im Konto (gecacht, nie Schlüssel sichtbar), angemeldet gilt die Sprache des zentralen Kontos (`user.locale`), Key `veit-locale`, Sprachwahl `VeitLocaleSwitch` für `actions` von `VeitHeaderBar`, `flattenVeitCatalog`, Fehlertexte `veitErrorText`/`errorTexts` mit Fallback auf die Auth-Texte. Siehe [docs/i18n.md](docs/i18n.md) und [packages/react-i18n/README.md](packages/react-i18n/README.md) |
| `@veit/react-auth` | Anmelden, Registrieren, Passwort vergessen/zurücksetzen, E-Mail-Bestätigung; `createAuthProvider`, `useAuth`, `ProtectedRoute`, `createRestAuthClient`, `veitFetchJson`/`VeitApiError` (mit `detail`, `fields`, `fieldErrors`, Status 0 bei Netzwerkfehler); Passwort-Gründe aus `@veit/password-policy/types`; Texte de/en (`veitAuthT`); Anmelderahmen `VeitAuthLayout` für alle Formulare und SSO-Seiten ([anmeldung](docs/components/anmeldung.md)) |
| `@veit/react-account` | Kontoseite `VeitAccountSettings`: Profil, E-Mail, Passwort, MFA (TOTP und E-Mail-Code), Sitzungen und Geräte (Browser-Logos, App-Icon des Hosts, Badges, Nachfrage, eingebettet), Konto löschen; einzelne Abschnitte, `createRestAccountClient`, User-Agent-Parser; auf `VeitSectionLayout` (Abschnitte mit `id`/`order`, Deep-Links), Passkeys, MFA-Methoden, „Alle anderen abmelden“ ([layout](docs/components/layout.md)) |
| `@veit/react-app-settings` | Admin-Einstellungen: Gruppen mit Zusammenfassung und Bearbeiten im Popup (`VeitSettingsGroups`, Felder Text, Zahl, Schalter, Auswahl, Geheimnis mit Anzeigen und Löschen, Fehler am Feld), SMTP-Abschnitt mit Test-Mail und Plenivo-Preset (`VeitSmtpSettingsSection`), REST-Client |
| `@veit/react-admin` | Der Adminbereich aller Apps: `VeitAdminLayout` (Anmeldung, Admin-Rolle aus dem zentralen Konto, Reiter aus einer Liste), `VeitAdminUsersPage` (Konten mit Rollen und letzter Anmeldung, Link „Rollen im Konto verwalten“), `VeitAdminSettingsPage` (Gruppen der App, SMTP mit Test-Mail). Siehe [docs/admin.md](docs/admin.md) |
| `@veit/react-api-keys` | `VeitApiKeysSection`: Keys mit Berechtigungen und Geltungsbereich anlegen, anzeigen, bearbeiten, sperren; auch ein Key pro Ressource und feste Rechte; Hinweis auf zu ersetzende Keys (`needs_rotation`) |
| `@veit/react-web-push` | Service Worker der App und was davon abhängt: Start ohne Netz (Vite-Plugin `veitServiceWorker`), Installationshinweis (`VeitInstallHint`, `VeitInstallGuide`), Web Push mit Abo je Gerät und Abschnitt `VeitWebPushSection`; ohne App-Hülle genügt die CLI `veit-web-push-sw` |
| `@veit/offline-store` | Gelesene oRPC-Antworten auf dem Gerät: `createOfflineLink` (erst Netz, sonst die Kopie), Speicher für Browser (IndexedDB) und App (SQLite), `createOfflineStatus` |
| `@veit/react-auth-group` | Personengruppen: Modus, Mitglieder, Personen-Picker |
| `@veit/react-field-tags` | Tag-Editor, -Picker und Filterleiste; Typen und Helfer aus `@veit/field-tags` |
| `@veit/react-upload` | Bild-Auswahl und Upload |
| `@veit/react-address` | Adressformular mit Straßen-Autovervollständigung (Nominatim); Typen und Helfer aus `@veit/address` |
| `@veit/react-invite` | Einladungen einlösen, auflisten, teilen |
| `@veit/react-map` | `<VeitMap>`: MapLibre-Karte mit Hintergründen (Vektor, Amtlich, Flurkarte), Globus, Gelände; Ebenen des Hosts bleiben beim Wechsel erhalten; `VeitExportButtons` (Download als KML, GPX, GeoJSON); Ortssuche `VeitMapSearch`, Standort `useVeitGeolocation`/`VeitLocationMarker`, Zeichnen `useVeitMapDraw`/`VeitDrawPreview`, Druckformular `VeitMapPrintForm`/`useVeitMapPrint`; Karte als `VeitStage` mit Glas-Overlays, Kamera-Padding aus `useVeitDockInset` ([flaechen](docs/components/flaechen.md)) |
| `@veit/react-navigation` | Navigation mit React Router: Zurück-Button, Menüeinträge für `VeitHeaderBar`/`VeitMenuBar` (`useVeitMenuNav`) |
| `@veit/react-dialog-router` | Deep Links auf Dialoge |
| `@veit/react-dnd` | Drag and Drop auf Basis von dnd-kit; Gesten auf Flächen (`useVeitCanvasGestures`: Tippen, Halten 280 ms, Ziehen, Zoomen, Rand-Schwenk) und Wischen zum Nachbarn (`useVeitSwipe`), siehe [docs/components/gesten.md](docs/components/gesten.md) |
| `@veit/auth-server` | Die eine Kontologik aller Hosts: Registrierung mit E-Mail-Bestätigung, Login mit TOTP/E-Mail-Code, Cookie-Sessions, Passwort-Reset, Profil, Löschung (auch Soft-Delete), Admin-Rolle (`is_admin` und `idp_roles` aus dem zentralen Konto, letzter Admin bleibt), Benutzerliste des Adminbereichs (`registerFastifyAdminUsers`, `listAdminUsers`), Login-Limit; Postgres (`/pg`), SMTP mit eigenem Mailversand des Hosts (`/smtp`), Fastify (`/fastify`: Routen `/auth/*` und `/me/*`, `requireUser`, `requireAdmin`, Bestätigungspflicht) |
| `@veit/oidc-client` | Single Sign-on gegen das zentrale Konto (ZITADEL auf account.plenivo.de): `registerFastifyOidc` mit Login über PKCE, Callback, Logout und Back-Channel-Logout; die App behält ihr eigenes Session-Cookie (`user_sessions`), Name, E-Mail, Bild, Sprache (`locale`) und `is_admin` kommen vom IdP. Siehe [docs/sso.md](docs/sso.md) |
| `@veit/zitadel` | Schlanker Client für die ZITADEL-APIs: Nutzer, Sessions, OIDC-Auth-Requests, Organisationen, Projekte, Grants |
| `@veit/api-keys` | API-Keys pro Benutzer oder Organisation: Berechtigungen, alle Ressourcen oder Auswahl, optional verschlüsselt wieder anzeigbar; Postgres mit eigener Tabelle (`/pg`), Fastify (`/fastify`), einmalige Migration (`/migrate`); Express (`/express`) ist veraltet |
| `@veit/web-push` | Standard Web Push (VAPID): Abos je Browser/Gerät und Schalter je Nutzer in Postgres (`/pg`), Routen `/me/push` (`/fastify`), Versand mit Aufräumen abgelaufener Abos |
| `@veit/secret-box` | Das eine Format für Geheimnisse in der Datenbank (`enc1:`, AES-256-GCM); Hauptschlüssel aus `STATE_DIR/keys/master.key` (`loadMasterKey`, Rechte geprüft; `createMasterKeyFile`); alte Formate nur für einmalige Migrationen (`/migrate`, `reencryptRows`) |
| `@veit/app-settings` | Einstellungen in einer Schlüssel/Wert-Tabelle: Geheimnisse verschlüsselt, maskiert gelistet, für Admins anzeigbar, generierte interne Schlüssel; Fastify (`/fastify`), SMTP-Einstellungen daraus (`/smtp`) |
| `@veit/password-policy` | Passwortstärke (zxcvbn und Have I Been Pwned), Vorschläge für Passphrasen; Typen ohne Node unter `/types` |
| `@veit/node-server` | Fastify-Grundgerüst: `createApp`, einheitliches Fehlerformat (`registerErrorHandler`, `HttpError` mit `code`), Health-Routen mit Bereitschafts-Prüfungen (`/health/ready`), Rate-Limit (`rateLimit`, `registerRateLimit`), `listen` (HOST, Standard 127.0.0.1), öffentliche Origin |
| `@veit/db` | Postgres-Pool (mit Pool-Optionen) und Drizzle, `checkDatabase`; gemeinsamer Migrations-Runner (`/migrate`, CLI `veit-db-migrate`): drizzle-Ordner, Baseline, journalisierte Code-Migrationen |
| `@veit/link-preview` | Linkvorschau beim Teilen (WhatsApp, Facebook, Signal …): Manifest per Vite-Plugin, Meta-Tags je URL vom Server für Crawler (nginx-Map), Vorschaubilder 1200×630. Siehe [packages/link-preview/README.md](packages/link-preview/README.md) |
| `@veit/intl` | Datum, relative Zeit, Dauer, Zahlen, Geld, Maßeinheiten und Sprachnamen formatieren; Browser und System aus dem User-Agent (`describeUserAgent`, `sessionClientFromUserAgent`) |
| `@veit/app-icons` | Alle App-Icons aus einem Logo-SVG (`branding/logo.svg`, Ziele in `branding/app-icons.json`): Favicon (SVG, ICO), PWA any und maskable, apple-touch-icon, Android Adaptive Icon (Vordergrund, Hintergrund, Monochrom), Legacy-Launcher, Splash, Benachrichtigung, Store-Icon; CLI `veit-app-icons`, `webManifestIcons` fürs Manifest. Siehe Kopf von `src/index.mjs` |
| `@veit/map` | MapLibre ohne React: Hintergründe, Flurkarten der Länder, Sonnenstand, Gelände, Höhenprofil, 3D-Welt (`/world3d`), Geometrie (`/geo`), Export und Import von KML, KMZ, GPX und GeoJSON über ein neutrales Modell (`/export`, `/import`), Ortssuche mit austauschbaren Anbietern (`/search`), OSRM-Routen und Reihenfolge (`/routing`), PDF-Druck (`/print`), Offlinekarten auf dem Gerät (`/offline`) |
| `@veit/map-regions` | Offlinekarten auf dem Server: Regionen der Welt nach Geofabrik, Ausschnitte aus OpenFreeMap im Hintergrund bauen (`/worker`), Auslieferung in geprüften Teilen (`/fastify`) |
| `@veit/address` | Adress-Typen, Formatierung, Nominatim-Suche |
| `@veit/field-tags` | Tag-Baum ohne UI |
| `@veit/file-storage` | Dateispeicher auf der Platte (`STATE_DIR/storage`) oder S3 (`/s3`), Objekt-Schlüssel ohne Originalnamen, Bildprüfung und Metadaten entfernen, Aufräumen, Platten-Health; `/fastify`: Upload und Abruf (`registerFastifyFileRoutes`), Vorschaubild je Datensatz (`registerFastifyRawImageRoute`); `/image`: Verkleinern mit sharp. Rechte und Zeilen liefert der Dienst |
| `@veit/live-sync` | Live-Sync über Revisionen: Räume im Speicher (`createLiveRooms`), `/fastify`: WebSocket-Route mit Zugriffsprüfung des Dienstes (`registerFastifyLiveSync`) |
| `@veit/embeds` | Öffentliche Einbettungen per Token: Token aus Header oder `?embed=`, erlaubte Herkünfte, `frame-ancestors`; `/fastify`: Einbettungsseite (`registerFastifyEmbedPage`) |
| `@veit/tesseract-ocr` | Texterkennung mit Tesseract.js für Node |

Die React-Pakete bauen auf den gleichnamigen Paketen ohne `react-` auf; `@veit/address` ist für den Server gedacht, im Browser über `@veit/react-address`.

## Einbinden

1. Als Git-Submodul ins Host-Projekt holen, z. B. nach `veit-framework/`.
2. `veit-framework/packages/*` in die `pnpm-workspace.yaml` des Hosts aufnehmen.
3. Pakete in der `package.json` als `"@veit/react-dialog": "workspace:*"` usw. eintragen.
4. Die Node-Pakete bauen: `pnpm --filter "@veit/db" --filter "@veit/auth-server" … run build` (gebaut werden address, api-keys, app-settings, auth-server, db, embeds, field-tags, file-storage, intl, live-sync, map-regions, node-server, password-policy, secret-box, tesseract-ocr, web-push). Die React-Pakete werden als Quelltext eingebunden: Vite- und TS-Aliase auf `veit-framework/packages/<paket>/src/index.ts`.
5. React nur einmal laden: `pnpm.overrides` für `react`, `react-dom`, `react-router` und `react-router-dom`, dazu Vite `resolve.dedupe`. Sonst gibt es doppelte Router-Kontexte (`useLocation` außerhalb von `<Router>`); `scripts/check-react-singleton.mjs` prüft das im Bundle. Den Paket-Root nicht auf `index.ts` aliasen, sonst brechen Unterpfade wie `theme.css`.

## Styling

`@veit/react-controls/theme.css` enthält die shadcn-Variablen und die Klassen `.btn` (mit `.btn-sm`, `.btn-lg`, `.btn-icon`), `.input` und `.card`. Der Host lädt zuerst Tailwind (`@import "tailwindcss"` und `@source`), danach die Theme-Datei. Danach darf eine eigene Brand-Datei nur Custom Properties und `@font-face` setzen; `scripts/no-custom-css.mjs --allow-css <datei>` prüft das. Ohne Brand-Datei bleibt die dunkle Standard-Palette. Eigene Farben (Marke, Kategorien, Shops) als Theme-Tokens mit `@theme inline` und Klassen-Map: [docs/theme-tokens.md](docs/theme-tokens.md). Hell/Dunkel/System schaltet nur `@veit/react-theme` (`data-theme` an `<html>`, `color-scheme` aus `theme.css`).

Layouts messen ihren Container, nicht den Viewport: Flächen über die Containerstufen `compact`/`medium`/`wide` (< 700 px ≤ … < 1100 px ≤ …, `useVeitContainerStage`), Leisten über die Passt-Messung (`useVeitFit`). Feste Maße (Raster-Mindestbreiten je `VeitGrid`-Typ, Dock-Breiten, Rastpunkte, Widget-Höhen) und die Farben für Bühne (`--stage*`) und Glas-Overlays (`--glass*`) stehen als Tokens in `theme.css` und als Tailwind-Klassen bereit (`grid-cols-veit-card-compact`, `w-dock-wide`, `h-widget-m`, `bg-stage`, `bg-glass` …). Siehe [docs/components/fundament.md](docs/components/fundament.md).

## Skripte

| Skript | |
|---|---|
| `no-custom-css.mjs` | keine eigenen CSS-Dateien, kein `style=`, keine Arbitrary Values, keine Farbwerte im TS/TSX-Code; Brand-Tokens je Modus (dunkle Fläche im hellen Modus, Kontrast der `-foreground`-Paare) über `check-theme-colors.mjs`; Ausnahme `theme-color-ignore` |
| `check-page-loc.mjs` | Zeilenzahl von Seiten begrenzen (Wurzeln und Schwellen setzt der Host) |
| `check-react-singleton.mjs` | nur ein React-Router-Kontext im Produktionsbundle |
| `check-submodule-pins.mjs` | Submodul-Pin steht auf `origin/<branch>` |
| `check-no-tracked-secrets.mjs` | keine versionierten Geheimnis-Dateien oder privaten Schlüssel |
| `sync-android-web-manifest.mjs`, `sync-twa-theme.mjs` | Web-Manifest und Markenfarben in eine Android-TWA übernehmen |
| `load-json-config.mjs`, `assert-required-config.mjs` | JSON-Konfiguration mit lokalem Override laden, Pflichtfelder prüfen |
| `check-i18n-literals.mjs` | kein Text in Komponenten, alles aus den Sprachdateien (Wurzeln, Ignore-Marker, Ausnahmen per Flag) |
| `check-i18n-hardcodes.mjs` | kein hartes Locale wie `de-DE`, gleiche Schlüssel in allen Sprachdateien |
| `check-i18n-central.mjs` | Sprache und Texte nur über `@veit/react-i18n`: kein `/locales`-Abruf, kein eigener Sprach-Context/-Provider, Kataloge nur in `src/i18n`, `createVeitI18n` mit `app`, nie Schlüssel als Text; Ausnahme `i18n-central-ignore`; pre-commit-Vorlage `git-hooks/pre-commit`, siehe [docs/i18n.md](docs/i18n.md) |
| `check-i18n-texts.mjs` | keine doppelten, unbenutzten oder fehlenden Texte in den Katalogen der App; pre-commit-Vorlage und `typecheck`, siehe [docs/i18n.md](docs/i18n.md#keine-doppelten-unbenutzten-oder-fehlenden-texte-check-i18n-textsmjs) |
| `i18n-sync.mjs` | Quelltexte de/en an den Textdienst im Konto melden (Deploy-Workflow, Input `i18n-app`), siehe [docs/deploy-release.md](docs/deploy-release.md#texte-an-das-konto-melden) |
| `check-theme-logic.mjs` | keine eigene Theme-Logik im Projekt (`prefers-color-scheme`, `data-theme`/`color-scheme`/`theme-color` per JS); Warnung, mit `--strict` Fehler |
| `check-popups.mjs` | keine Popups am Framework vorbei: kein `confirm()`/`alert()`, keine Überlagerung ohne Browser-Zurück |
| `check-audit.mjs` | `pnpm audit`: high/critical blockieren, außer in der geprüften Allowlist |
| `only-pnpm.cjs`, `install-git-hooks.mjs` | Installation nur mit pnpm; versionierte Git-Hooks installieren |
| `check-toolchain.mjs` | pnpm 10, Node 22, Vite 8, TypeScript 5.9 im Projekt; meldet Abweichungen |
| `deploy/release.sh` | atomarer Deploy einer Instanz mit Rollback; mit `check-ports.sh`, `render-nginx.sh`, `ecosystem.cjs`, `backup-before-migrate.sh`, siehe [docs/deploy-release.md](docs/deploy-release.md) |
| `ops/host-health-check.sh`, `ops/firewall-ufw.sh` | Host-Check per systemd-Timer, Firewall-Vorlage, siehe [docs/ops.md](docs/ops.md) |

## Deploy und CI

Alle Projekte deployen gleich: Instanz-Datei `/etc/veit/<instanz>/instance.env`, Zustand in `STATE_DIR`, Code in Release-Ordnern, pm2, `release.sh` mit Health-Check und Rollback ([docs/deploy-release.md](docs/deploy-release.md)). Ports und Hosts: [docs/hosts.md](docs/hosts.md). Wiederverwendbare GitHub-Workflows: `.github/workflows/reusable-ci.yml` (Toolchain, Check, Build in einem Job) und `reusable-deploy.yml` (Bauen, Archiv per SSH, `release.sh`); die Aktion `.github/actions/build-framework` baut die Framework-Pakete einmal je Stand und hält `packages/*/dist` im Actions-Cache.

Änderungen und brechende Umstellungen stehen in [CHANGES.md](CHANGES.md).

## Lizenz

[PolyForm Noncommercial 1.0.0](LICENSE): frei nutzbar, veränderbar und weitergebbar, aber nur nicht kommerziell. Keine Gewährleistung, keine Haftung.
