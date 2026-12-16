# Sicherung vor der Migration

Jeder Host ruft im Runtime-Reload (bzw. `release.sh`, siehe [deploy-release.md](deploy-release.md)) `scripts/deploy/backup-before-migrate.sh` auf, direkt bevor seine Migrationen laufen. Schlägt die Sicherung fehl oder ist der Dump nicht lesbar, bricht der Deploy ab, bevor etwas migriert wird. `release.sh` sichert nur, wenn eine Migration ansteht (`veit-db-migrate --check`, sonst `MIGRATE_CHECK_CMD`); im Zweifel sichert es immer (Schritt 5 in [deploy-release.md](deploy-release.md)).

Ablage: `/var/backups/veit/<name>/<name>-<zeitstempel>/` (nur root lesbar, außerhalb des Repos, damit `rsync --delete` sie nicht löscht). Die neuesten 10 bleiben liegen, aber höchstens 30 Tage (`--max-age-days`, die neueste immer; täglich zusätzlich `veit-retention.timer`, siehe [datenschutz-fristen.md](datenschutz-fristen.md)).

| Datei | Inhalt |
|---|---|
| `db.dump` | ganze Datenbank, `pg_dump -Fc --no-owner` |
| `state.tar.gz` | `.env`- und Config-Dateien mit den Schlüsseln. Ohne sie sind die `enc1:`-Werte im Dump nicht lesbar. Mit `--state-dir` auch `STATE_DIR/env`; `release.sh` legt die Instanz-Datei dazu. |
| `keys.tar.gz` | `STATE_DIR/keys` (`--state-dir`), eigene Datei, damit eine Kopie außer Haus Dump und Schlüssel getrennt ablegen kann |
| `storage/` | `STATE_DIR/storage` (`--state-dir`): Uploads, WhatsApp-Sitzungen. Unveränderte Dateien sind Hardlinks auf die vorige Sicherung (`rsync --link-dest`) und kosten keinen Platz. |
| `MANIFEST` | Commit, Zeit, Größen, sha256 |

Weitere Optionen: `--no-database` (Instanz ohne Datenbank), `--dry-run` (zeigt, was gesichert würde).

| Host | Name | Datenbank aus | Dateien |
|---|---|---|---|
| sprachassistent | `sprachassistent` | `.env` `DATABASE_URL` | `.env` |
| plenivo | `plenivo` | `apps/api/.env` `DATABASE_URL` | `apps/api/.env` |
| hochwasserdienst | `hochwasserdienst` | `.env` `DATABASE_URL` | `.env` |
| ScanGut | `scangut` | `config` `database.url` | `config/scangut.local.json`, `config/gmail-kaufland-imap.json`, `.env` |

Hosts mit Instanz-Datei und `release.sh` sichern zusätzlich `STATE_DIR/storage` und `STATE_DIR/keys`. Ältere Runtime-Reloads ohne `--state-dir` sichern Datei-Ablagen (z. B. plenivo `apps/api/storage`) nicht.

## Wiederherstellen

App stoppen, dann:

```bash
B=/var/backups/veit/plenivo/plenivo-20261108-120000
pm2 stop plenivo-api
tar -xzf "$B/state.tar.gz" -C /root/plenivo          # nur wenn die Schlüssel ebenfalls zurück sollen
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL" "$B/db.dump"
```

Danach den alten Stand des Codes deployen (der neue liest nur das migrierte Format) und die App starten.

Mit `release.sh` (Instanz-Datei, `STATE_DIR`):

```bash
B=/var/backups/veit/plenivo-prod/plenivo-prod-20261201-120000
pm2 stop plenivo-prod-api plenivo-prod-worker
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL" "$B/db.dump"
tar -xzf "$B/keys.tar.gz" -C /srv/veit/plenivo-prod                       # nur wenn die Schlüssel zurück sollen
rsync -a --delete "$B/storage/" /srv/veit/plenivo-prod/storage/             # nur wenn die Dateien zurück sollen
bash veit-framework/scripts/deploy/release.sh --instance plenivo-prod --rollback --to <commit vor der Migration>
```
