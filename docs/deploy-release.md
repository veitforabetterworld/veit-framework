# Deploy mit Release-Ordnern (`release.sh`)

Ein gemeinsamer, atomarer Deploy für alle Projekte: pm2 + Release-Ordner, kein Docker. Jede Instanz (z. B.
`plenivo-prod`, `plenivo-dev`) hat eine Instanz-Datei auf dem Host, ihren eigenen Zustand in `STATE_DIR` und eigene
Ports. Produktion und Entwicklung können so auf demselben Host laufen; ein Umzug ist das Kopieren von `STATE_DIR` und
einem Datenbank-Dump.

## Aufbau auf dem Host

```
/etc/veit/<instanz>/instance.env      Instanz-Datei (root, 600), nicht im Git
/srv/veit/<instanz>/                  STATE_DIR
  env                                 übrige Geheimnisse (bisher .env), 600
  keys/master.key                     Hauptschlüssel, 600, Ordner 700 (@veit/secret-box: loadMasterKey)
  storage/                            Uploads, WhatsApp-Sitzungen, sonstige Dateien
  releases/<commit>/                  Code, je Deploy ein neuer Ordner
  current -> releases/<commit>
  releases.log                        Zeit, Commit, Ergebnis je Deploy
/var/www/<instanz> -> /srv/veit/<instanz>/current/apps/web/dist     (WEB_ROOT)
/var/backups/veit/<instanz>/<instanz>-<zeit>/                      Sicherung vor jeder Migration
```

Gesichert werden muss nur `STATE_DIR` plus die Datenbank; Releases lassen sich jederzeit neu ausrollen.

## Die Teile

| Datei | Zweck |
|---|---|
| `scripts/deploy/release.sh` | der Deploy (siehe Ablauf), `--rollback`, `--status`, `--dry-run`, `--self-test` |
| `scripts/deploy/instance.env.example` | Vorlage der Instanz-Datei |
| `scripts/deploy/release.conf.example` | Vorlage der Projekt-Konfiguration `deploy/release.conf` |
| `scripts/deploy/ecosystem.cjs` | `instanceEcosystem()`: pm2-Prozesse `<INSTANCE>-<role>` mit Ports und Env aus der Instanz-Datei |
| `scripts/deploy/ecosystem.config.example.cjs` | Vorlage für `deploy/ecosystem.config.cjs` im Projekt |
| `scripts/deploy/check-ports.sh` | Port-Prüfung einer Instanz (`--instance`) oder eines Hosts (`--scan`) gegen `ss -ltnp` und [hosts.md](hosts.md) |
| `scripts/deploy/render-nginx.sh` + `templates/nginx-instance.conf` | nginx-Site einer Instanz (Upstream 127.0.0.1, WebSocket-Header, TLS) |
| `scripts/deploy/backup-before-migrate.sh` | Sicherung: Datenbank, `env`, Instanz-Datei, `keys/`, `storage/` ([deploy-backup.md](deploy-backup.md)) |
| `scripts/deploy/lib/instance.sh` | Instanz-Datei lesen und prüfen (ohne `eval`) |
| `packages/db` `veit-db-migrate` | gemeinsamer Migrations-Runner (drizzle-Ordner, Baseline, Code-Migrationen) |
| `.github/workflows/reusable-deploy.yml` | CI baut, schickt das Archiv per SSH, ruft `release.sh` |

## Ablauf von `release.sh`

1. **Instanz-Datei** lesen und prüfen: `INSTANCE`, `APP` (a-z, 0-9, -), `STATE_DIR` absolut, alle `PORT_*` gültig und
   verschieden, keine Kommentare hinter Werten. Eine Sperre (`flock`) verhindert zwei Deploys derselben Instanz.
2. **Vorabprüfung:** freier Platz auf dem Laufwerk von `STATE_DIR` (`MIN_FREE_MB`, Standard 1536), Ports frei oder von
   pm2-Prozessen dieser Instanz belegt (`check-ports.sh`; ein fremder Prozess bricht ab, 0.0.0.0 wird gewarnt),
   node, pnpm, pm2, curl vorhanden.
3. **Code** nach `releases/<commit>` (aus `--archive` oder `--source`, ohne `node_modules` und `.git`), nie über den
   laufenden Stand. Dann `deploy/release.conf` lesen und prüfen: `REQUIRED_VARS`, `REQUIRED_STATE_FILES`,
   `BUILD_ARTIFACTS`, Ökosystem-Datei.
4. **Abhängigkeiten:** `.npmrc` bekommt `supportedArchitectures` dieses Hosts (x64 bzw. arm64, glibc/musl), andere
   Einträge bleiben. `pnpm install --frozen-lockfile` (mit `--prod`, außer `INSTALL_PROD=0`; mit `--filter` je
   Eintrag in `INSTALL_FILTER`, z. B. `@plenivo/api...`, damit nicht der ganze Workspace samt Web-App installiert
   wird). `STATE_LINKS` verlinken.
5. **Sicherung** mit `backup-before-migrate.sh`: Datenbank, `STATE_DIR/env`, Instanz-Datei, `keys/`, `storage/`.
   Scheitert sie, bricht der Deploy ab. Gesichert wird nur, wenn eine Migration ansteht: Ruft `MIGRATE_CMD` den
   Runner `veit-db-migrate` (`cli-migrate.js`) als einfachen Befehl auf, prüft release.sh vorher mit demselben Befehl
   plus `--check` (Trockenlauf; Exit 0 = nichts offen, 3 = offen). Bei Exit 0 steht im Log
   `Sicherung übersprungen: keine offene Migration`; bei 3, jedem anderen Exitcode (alter Runner ohne `--check`,
   Datenbank nicht erreichbar) und ohne Prüfbefehl wird gesichert wie bisher. Ein eigener Prüfbefehl geht über
   `MIGRATE_CHECK_CMD` in `release.conf` (gleiche Exitcodes; leer gesetzt = immer sichern), `BACKUP_ALWAYS=1` sichert
   immer. Ohne `MIGRATE_CMD` wird ebenfalls gesichert (Hooks können migrieren). `keys/`, `storage/` und `env` folgen
   derselben Entscheidung: Ohne Migration ändert der Deploy nichts an Datenbank und Zustand unter `STATE_DIR`.
6. **Migration** (`MIGRATE_CMD`) im Release-Ordner, mit Instanz-Datei und `STATE_DIR/env` in der Umgebung. Scheitert
   sie, zeigt `current` weiter auf das alte Release.
7. **Umschalten:** `current` per atomarem `mv -T` auf das neue Release, `WEB_ROOT` (Symlink auf `current/<WEB_DIST>`),
   `pm2 startOrReload deploy/ecosystem.config.cjs --update-env` mit leerer Umgebung (keine Geheimnisse in pm2).
   Gleichnamige Prozesse `<INSTANCE>-*`, deren Arbeitsverzeichnis außerhalb von `STATE_DIR` liegt (Altbestand vor
   release.sh, z. B. `tracker-api` aus `/root/tracker`), löscht release.sh vorher, weil `startOrReload` sie nur mit altem
   Pfad neu laden würde. Das betrifft nur das erste Release einer umgestellten Instanz (kurze Lücke von Sekunden).
8. **Health-Check:** bis `HEALTH_TIMEOUT` (60 s) alle `HEALTH_URLS` 2xx/3xx und alle pm2-Prozesse `<INSTANCE>-*`
   online (ohne die einer längeren Instanz auf dem Host, z. B. `plenivo-dev-*` bei `plenivo`), danach kurz nachprüfen. Scheitert er: `current` zurück auf das vorige Release, pm2 neu laden, Exit 1.
   **Die Migration wird dabei nicht zurückgedreht**; dafür gibt es die Sicherung aus Schritt 5 (Pfad steht in der
   Meldung). Migrationen deshalb abwärtskompatibel schreiben (erst Spalte dazu, später alte weg).
9. **Aufräumen:** `pm2 save`, die letzten `KEEP_RELEASES` (3) aktivierten Releases bleiben, dazu immer das aktuelle und
   das vorige; `pnpm store prune`.

Jeder Schritt ab `install` wird an `hook_on_step SCHRITT running|success|failed [MELDUNG]` aus `release.conf`
gemeldet (install, backup, migrate, switch, reload, health, cleanup), am Ende `finish success|failed`. Ein Abbruch
meldet den laufenden Schritt als `failed`. Fehler im Hook brechen den Deploy nicht ab.

```bash
release.sh --instance plenivo-prod --archive /tmp/plenivo.tar.gz --commit <sha>   # normal (aus der CI)
release.sh --instance plenivo-prod --source ~/plenivo --commit <sha> --dry-run   # nur prüfen und anzeigen
release.sh --instance plenivo-prod --status
release.sh --instance plenivo-prod --rollback [--to <commit>]                     # Code zurück, DB bleibt
release.sh --self-test                                                            # Test mit Attrappen (Linux)
```

## Ein Projekt umstellen

1. Ports in [hosts.md](hosts.md) eintragen (Bereich der `APP`, Entwicklungs-Instanzen +100).
2. Im Repo `deploy/release.conf` (aus `release.conf.example`) und `deploy/ecosystem.config.cjs` (aus
   `ecosystem.config.example.cjs`) anlegen. Die App liest Port aus `PORT` bzw. dem `portEnv`, bindet an `HOST`
   (`@veit/node-server` `listen` macht das) und lädt Geheimnisse aus der Umgebung; `STATE_DIR/env` und die
   Instanz-Datei kommen per `node --env-file`. Hauptschlüssel mit `loadMasterKey()` aus `@veit/secret-box`.
3. Migrationen auf `veit-db-migrate` bzw. `runMigrations` aus `@veit/db/migrate` stellen (siehe unten).
4. Auf dem Host einmalig (als root):
   ```bash
   install -d -m 700 /etc/veit/plenivo-prod
   install -m 600 veit-framework/scripts/deploy/instance.env.example /etc/veit/plenivo-prod/instance.env   # anpassen
   install -d -m 755 /srv/veit/plenivo-prod
   install -d -m 700 /srv/veit/plenivo-prod/keys
   install -m 600 /dev/null /srv/veit/plenivo-prod/env                                                     # füllen
   # Datenbank und Rolle je Instanz (Postgres 17), nicht postgres:
   sudo -u postgres createuser --pwprompt plenivo_prod
   sudo -u postgres createdb -O plenivo_prod plenivo_prod
   bash veit-framework/scripts/deploy/check-ports.sh --instance plenivo-prod
   bash veit-framework/scripts/deploy/render-nginx.sh --instance plenivo-prod --strip-prefix \
     --server-names "plenivo.de www.plenivo.de" > /etc/nginx/sites-available/plenivo-prod.conf
   ```
   Ein vorhandener echter Ordner `WEB_ROOT` muss einmal weg (wird Symlink), oder `WEB_MODE=copy`. Eine eigene Vorlage
   (`--template deploy/nginx-instance.conf`) darf weitere Ports der Instanz-Datei als `{{PORT_<NAME>}}` nennen.
5. `.github/workflows/deploy.yml` ruft `reusable-deploy.yml` auf (Beispiel im Kopf der Datei). Secrets `SSH_HOST`,
   `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` im GitHub-Environment.

Eingaben von `reusable-deploy.yml` für Projektschritte:

| Eingabe | |
|---|---|
| `pre-build-command` | nach dem Checkout, vor `pnpm install`; darf Werte nach `$GITHUB_ENV` schreiben |
| `post-build-command` | nach dem Build, vor dem Packen (Dateien landen noch im Archiv) |
| `forward-env` | Namen von Variablen, die an `release.sh` auf dem Host gehen (Werte nur `[A-Za-z0-9._:/@+-]`) |
| `post-deploy-command` | immer am Ende, `DEPLOY_OUTCOME` = `success`, `failure` oder `skipped` |
| `force`, `dry-run` | `release.sh --force` bzw. `--dry-run`, z. B. aus `workflow_dispatch`-Eingaben |
| `release-args` | weitere Argumente für `release.sh` |
| `deps-command` | baut nur die Framework-Pakete (z. B. `pnpm build:deps`), `packages/*/dist` je Framework-Stand im Actions-Cache (`.github/actions/build-framework`); `build-command` baut dann nur die App |
| `cache-path`, `cache-key` | Actions-Cache vor dem Build (Ordner je Zeile), z. B. für einen Cross-Compile im `build-command` |
| `i18n-app`, `i18n-de`, `i18n-en` | nach erfolgreichem Deploy die Texte an das Konto melden, siehe unten |

### Texte an das Konto melden

Mit `i18n-app` meldet der Workflow nach erfolgreichem Deploy (nicht bei `dry-run`) die Quelltexte `de`/`en` an den
Textdienst im Konto (`scripts/i18n-sync.mjs`, `POST https://account.plenivo.de/api/v1/service/i18n/<app>/sync`). Der
Textdienst legt daraus im Hintergrund die übrigen Sprachen an (maschinell aus `en`, im Konto pflegbar); die Apps holen
sie über `@veit/react-i18n` (siehe [docs/i18n.md](i18n.md)).

```yaml
    with:
      instance: tracker
      i18n-app: tracker                 # key aus veit-konto/config/services.json
      # i18n-de: locales/de.json        # Standard apps/web/src/i18n/de.ts (Export de), JSON wird flach gemacht
      # i18n-en: locales/en.json
    secrets:
      # … SSH-Secrets wie oben
      VEIT_I18N_SYNC_KEY: ${{ secrets.VEIT_I18N_SYNC_KEY }}
```

- Secret `VEIT_I18N_SYNC_KEY` im Repo bzw. GitHub-Environment: derselbe Wert wie die Env-Variable der App im Konto
  (`i18nApiKeyEnv` in `veit-konto/config/services.json`, z. B. `VEIT_I18N_KEY_TRACKER`). Die Apps reichen Secrets
  einzeln durch (kein `secrets: inherit`), darum steht es ausdrücklich im Aufruf.
- Ohne Secret: nur ein Hinweis, der Lauf bleibt grün. Antwortet der Textdienst mit einem Fehler, wird der Schritt rot
  (Exitcode 1, Status und Hinweis im Log); der Deploy selbst ist dann schon durch.
- Andere Adresse: Repo-Variable `VEIT_I18N_URL`. Von Hand: `VEIT_I18N_SYNC_KEY=… node veit-framework/scripts/i18n-sync.mjs
  --app tracker`; `--dry-run` lädt und zählt nur.
- TS-Kataloge lädt Node selbst (Type-Stripping, Node ≥ 22.18, Importe ohne Endung gehen); sonst `tsx` aus dem Projekt.

Beispiel plenivo (Pipeline-Report wie früher):

```yaml
    uses: veitforabetterworld/veit-framework/.github/workflows/reusable-deploy.yml@development
    with:
      instance: plenivo-dev
      environment: pi
      build-command: pnpm run build:deploy
      pre-build-command: |
        RUN_ID="$(node apps/api/scripts/pipeline-report.mjs start --commit "$GITHUB_SHA" --trigger github-actions)"
        echo "PIPELINE_RUN_ID=$RUN_ID" >> "$GITHUB_ENV"
        node apps/api/scripts/pipeline-report.mjs step --run "$RUN_ID" --step checkout --state success
      post-build-command: node apps/api/scripts/pipeline-report.mjs step --run "$PIPELINE_RUN_ID" --step build --state success
      forward-env: PIPELINE_RUN_ID
      force: ${{ inputs.force || false }}
```

Auf dem Host meldet dann `hook_on_step` in `deploy/release.conf` die übrigen Schritte. Weil jedes Release ein eigener
Ordner ist, gehört das Verzeichnis der Reports per `STATE_LINKS` nach `STATE_DIR` (z. B.
`"apps/api/deploy-meta/pipelines=deploy-meta/pipelines/"`), sonst sieht die App nur die Läufe des aktuellen Releases.

Beispiel `deploy/release.conf` für plenivo:

```bash
BUILD_ARTIFACTS=(apps/api/dist/server.js apps/api/dist/worker.js apps/web/dist/index.html)
REQUIRED_VARS=(DATABASE_URL DOMAIN WEB_ROOT)
REQUIRED_STATE_FILES=(env keys/master.key)
STATE_LINKS=("apps/api/storage=storage/")
WEB_DIST=apps/web/dist
MIGRATE_CMD='node veit-framework/packages/db/dist/cli-migrate.js --migrations apps/api/drizzle --code apps/api/dist/code-migrations.js'
HEALTH_URLS=("http://127.0.0.1:${PORT_API}/health/ready" "http://127.0.0.1:${PORT_WORKER}/health")
```

## Migrationen (`@veit/db/migrate`)

```ts
import { runMigrationsWithPool, type CodeMigration } from '@veit/db/migrate';

export const codeMigrations: CodeMigration[] = [
  { name: '0001_vault_key_to_file', run: async ({ client, log }) => { /* … */ } },
];

await runMigrationsWithPool(pool, {
  migrationsFolder: 'apps/api/drizzle',                // drizzle-kit generate
  baseline: { ifTableExists: 'public.wallets' },        // nur für Datenbanken aus der Zeit vor den Migrationen
  codeMigrations,
});
```

- Unter `pg_advisory_lock`: nie zwei Läufe gleichzeitig.
- **Baseline:** Existiert die Tabelle `ifTableExists` schon, wird die erste Journal-Migration (oder `tag`) nur
  verbucht, nicht ausgeführt; auf einer leeren Datenbank legt die normale Migration das Schema an (wie scangut
  `db:baseline`).
- **SQL:** Journal `drizzle.__drizzle_migrations` wie bei `drizzle-kit migrate` (gleicher Hash, gleiches
  `created_at`); alle offenen SQL-Migrationen eines Laufs in einer Transaktion. Handgeschriebenes SQL (Partitionen,
  Indizes, die drizzle nicht abbildet) kommt als eigene Datei in denselben Ordner (`drizzle-kit generate --custom`).
- **Code:** nach den SQL-Migrationen, in Listenreihenfolge, je eine Transaktion (außer `transaction: false`), verbucht
  in `veit_code_migrations (id, applied_at)`. Die Tabelle ist wählbar (`codeMigrationsTable`), scangut kann seine
  `scangut_data_migrations` weiterführen. Jede Migration bekommt `{ client, pool, log }`: `client` ist die Sitzung des
  Runners (in der Transaktion), `pool` dessen Pool für Code, der eigene Verbindungen braucht (z. B.
  `reencryptRows({ pool })`); was über `pool` läuft, gehört nicht zur Transaktion, also `transaction: false`.
- **Vorbereitung (`prepare`):** idempotente Schritte, die bei jedem Lauf vor Baseline und SQL laufen (je eine
  Transaktion, nicht verbucht, nicht im Trockenlauf). Für Schema, das ein Framework-Paket besitzt und selbst idempotent
  hält (`AUTH_SCHEMA_SQL`, `API_KEYS_SCHEMA_SQL`, `WEB_PUSH_SCHEMA_SQL`), wenn die eigenen Tabellen darauf verweisen
  (tracker, sprachassistent, hochwasserdienst). Im Code-Modul der CLI als `export const prepareSteps = [{ name, run }]`.
- CLI: `veit-db-migrate --migrations DIR [--code MODUL] [--code-table T] [--migrations-schema S]
  [--baseline-table T] [--env-file DATEI]... [--env-file-if-exists DATEI]... [--dry-run | --check]`. Reihenfolge: Env-Dateien
  (gesetzte Variablen bleiben), dann das Code-Modul (darf beim Laden selbst `.env` lesen), erst dann `DATABASE_URL`.
  Der Befehl beendet sich nach dem Lauf selbst; App-Pools im Code-Modul brauchen kein `allowExitOnIdle`.
  `--check` ist ein Trockenlauf mit Exitcode: 0 = nichts offen, 3 = SQL- oder Code-Migration offen oder Baseline
  würde verbucht, sonst Fehler. `prepareSteps` zählen nicht (idempotent). release.sh nutzt das für die Sicherung.

## Self-hosted Runner auf dem Host

Private Repos verbrauchen auf GitHub-Runnern Actions-Minuten. Stattdessen können CI und Deploy auf einem Runner
auf dem Pi laufen; ohne Repo-Variablen bleibt alles auf `ubuntu-latest`.

1. Einrichten (einmalig, als root): `scripts/deploy/setup-gh-runner.sh <owner> <repo>...`. Je Repo ein Runner unter
   `/srv/gh-runner/<repo>`, User `gh-runner` (ohne sudo, Gruppe docker), Label `veit-pi`, systemd-Unit
   `veit-gh-runner@<repo>` in der Slice `veit-ci.slice` (Standard: 3,5 GB weich, 4 GB hart, 3 Kerne, niedrige CPU-/IO-Gewichtung).
   Registrierungstokens legt man vorher als Dateien ab (siehe Kopf des Skripts).
2. Repo-Variablen: `CI_RUNNER=veit-pi` (die Reusable-Workflows und die Projekt-CI nutzen
   `runs-on: ${{ vars.CI_RUNNER || 'ubuntu-latest' }}`) und für den Deploy `DEPLOY_SSH_CONNECT_HOST=127.0.0.1`.
   Der Deploy geht dann per SSH an localhost, prüft den Host-Schlüssel aber weiter unter `SSH_HOST`.
3. Projekt-CI: Service-Container mit zufälligem Host-Port (`ports: ['5432']`, Port über
   `job.services.<name>.ports['5432']`), weil 5432 auf dem Host belegt ist; kein sudo/apt (Pakete installiert das
   Setup-Skript), `playwright install` ohne `--with-deps` auf self-hosted, pip nur in einem venv.
4. pnpm: Die Reusable-Workflows installieren pnpm mit `pnpm/action-setup` nach `${{ runner.temp }}/setup-pnpm`, damit
   liegt auch der Store (`$PNPM_HOME/store`) je Job. Das Standardziel `~/setup-pnpm` teilen sich alle Runner mit
   demselben HOME, und action-setup löscht es vor der Installation; zwei gleichzeitige Jobs scheiterten dann mit
   `ENOTEMPTY … setup-pnpm/node_modules/.bin/store`. Projekt-Workflows mit eigenem `action-setup` brauchen dasselbe
   `dest`. Der Store kommt über `cache: pnpm` von `actions/setup-node` aus dem Actions-Cache.

Nur für private Repos, in die ausschließlich der Besitzer pusht: Die Gruppe docker ist root-gleich, und ein Runner an
einem öffentlichen Repo würde Code aus Fork-PRs auf dem Host ausführen. Zurück auf GitHub-Runner: `CI_RUNNER` löschen.

## Grenzen

- Migrationen werden beim Rollback nicht zurückgedreht (siehe Schritt 8).
- Zwischen Umschalten und Health-Check laufen kurz neue Prozesse mit dem neuen Code; pm2 im fork-Modus hat beim
  Reload eine kurze Lücke (keine Zero-Downtime).
- Geprüft wird nur der Health-Check; fachliche Fehler, die erst später auffallen, brauchen `--rollback`.
