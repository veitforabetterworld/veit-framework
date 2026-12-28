# Löschfristen (Datenschutz)

Einheitlich für alle Dienste (Entscheidung 16.12.2026: gesetzliches Minimum, nicht unnötig lange, ein paar Wochen für
Fehlersuche). Die Datenschutzerklärungen der Apps nennen dieselben Werte.

| Kategorie | Frist | Umsetzung |
|---|---|---|
| Protokolle in der Datenbank (Ablauf-, Job-, Webhook-, Versand-, Audit-, Fehlerprotokolle, Gesprächs-/Ablaufverläufe) | 30 Tage | `startVeitRetention` aus `@veit/db/retention` |
| nginx-Zugriffslogs, pm2-Logs, journald | 30 Tage | `scripts/ops/install-log-retention.sh` (einmal je Host) |
| Sicherungen vor Migrationen | 30 Tage, die neueste bleibt | `backup-before-migrate.sh --max-age-days`, täglich `veit-retention.timer` |
| Einmalige Ordner unter `/var/backups/veit` (Umzug, Umstellung, Rollout) | 30 Tage nach der letzten Änderung | täglich `veit-retention.timer` |
| restic-Sicherung des Hosts (`/etc/veit/backup-*.env`) | `KEEP_ARGS="--keep-within 30d"` | `veit-backup` |
| Datei-Sicherungen der Apps (`STATE_DIR/storage/<art>-backups/<zeit>/`) | 30 Tage, die neueste bleibt | täglich `veit-retention.timer` (Konvention: Ordnername endet auf `-backups`) |
| Abgelaufene Sitzungen | 1 Tag nach Ablauf, bei der nächsten Anmeldung | `@veit/auth-server` |
| Inhalte der Nutzer:innen | bis zur Löschung (Konto oder Eintrag) | App |
| Rechnungen, Buchungsbelege | 8 bzw. 10 Jahre (§ 147 AO, § 257 HGB) | nur Plenivo-Abrechnung |

Das nginx-Zugriffslog enthält keinen Query-String und keinen Referer; lange Token-Segmente im Pfad stehen als `***`
(`scripts/ops/nginx-log-privacy.conf`). Logs enthalten keine Inhalte (erkannte Sprache, Nachrichten, E-Mails, Barcodes, PINs, Tokens), nur Metadaten.

## In einer App

```ts
import { startVeitRetention } from '@veit/db/retention';

// im Worker bzw. im einzigen Server-Prozess, nach den Migrationen
const stop = startVeitRetention({
  pool,
  rules: [
    { table: 'agent_runs', column: 'created_at' },                  // Standard: 30 Tage
    { table: 'job_runs', column: 'finished_at', where: "status <> 'running'" },
  ],
  log: (m) => app.log.info(m),
});
```

Läuft beim Start (nach 60 s) und dann täglich; mehrere Prozesse derselben Datenbank stimmen sich per Advisory-Lock ab.
Gelöscht wird in Stapeln zu 5000 Zeilen; protokolliert werden nur Tabellen und Anzahlen.

## Auf dem Host

```bash
sudo bash veit-framework/scripts/ops/install-log-retention.sh --dry-run
sudo bash veit-framework/scripts/ops/install-log-retention.sh
```

## Konto gelöscht

Löscht jemand das zentrale Konto, schickt das Konto jedem Dienst `user.deleted` an `<prefix>/auth/account-webhook`
(`@veit/oidc-client`). Der Dienst löscht die Person mit `beforeDeleteUser` (seine Inhalte) und `deleteUser`. Jede App
muss in `beforeDeleteUser` bzw. per `ON DELETE CASCADE` alle Inhalte der Person entfernen.
