# Betrieb der Hosts

Skripte unter `scripts/ops/`, Ports und Instanzen in [hosts.md](hosts.md). Alles wird auf dem Host selbst als root
ausgeführt; aus der CI läuft nur `release.sh` ([deploy-release.md](deploy-release.md)).

## Host-Check (`host-health-check.sh`)

Ein systemd-Timer (alle 5 Minuten) prüft freien Plattenplatz, pm2-Prozesse (Status, Neustartschleifen) und
Health-URLs. Gemeldet werden nur Zustandswechsel (neu kaputt, wieder gut); offene Probleme wiederholt er alle
`REPEAT_HOURS`. Ausgabe immer ins Journal (`journalctl -t veit-health`), zusätzlich an `ALERT_WEBHOOK_URL`
(z. B. ein ntfy-Topic fürs Handy oder ein Home-Assistant-Webhook).

| Datei | Ziel auf dem Host |
|---|---|
| `host-health-check.sh` | `/usr/local/bin/veit-host-health-check` |
| `systemd/veit-health.service`, `systemd/veit-health.timer` | `/etc/systemd/system/` |
| `host-health-check.env.example` | `/etc/veit/health.env` (600) |

```bash
sudo bash veit-framework/scripts/ops/install-host-health-check.sh --dry-run   # zeigt nur
sudo bash veit-framework/scripts/ops/install-host-health-check.sh             # installiert, startet den Timer
DRY_RUN=1 VEIT_HEALTH_CONF=/etc/veit/health.env bash veit-framework/scripts/ops/host-health-check.sh   # Probelauf
```

Weitere Prüfungen und Meldewege (alle optional, Beispiele in `host-health-check.env.example`):

- `EXTERNAL_CHECKS="url|Suchtext …"`: öffentliche Adressen des jeweils anderen Hosts, gemeldet nach `EXTERNAL_FAIL_THRESHOLD` Fehlversuchen in Folge. Der Suchtext muss in der Antwort stehen (SPAs liefern für jeden Pfad 200).
- `HEARTBEAT_URL`: Totmann-Ping am Ende jedes Laufs (z. B. healthchecks.io), mit `/fail`, solange Probleme offen sind.
- `UPS_NAME`: USV über NUT (`upsc`), Netzausfall und Akku.
- ntfy: Priorität und Tags je Meldung; `--notify "Text"` schickt eine Meldung über denselben Weg (z. B. aus `upsmon`), `--test` eine Testmeldung.
- Nicht erreichbare URLs melden `HTTP 000` mit dem curl-Fehler (vorher doppelt als „000000“).

Test ohne root und ohne Netz nach außen: `bash veit-framework/scripts/ops/test/test-host-health-check.sh`.

## Firewall (`firewall-ufw.sh`)

Eingehend nur 22 (ssh, mit `limit`), 80 und 443; ausgehend alles. Standard ist ein Trockenlauf, der nur die
ufw-Befehle zeigt; erst `--apply` führt sie aus. Vorher prüft das Skript, dass sshd auf dem angegebenen Port lauscht.

```bash
bash veit-framework/scripts/ops/firewall-ufw.sh                                     # Trockenlauf
sudo bash veit-framework/scripts/ops/firewall-ufw.sh --apply                        # VPS
sudo bash veit-framework/scripts/ops/firewall-ufw.sh --apply --allow 8123/tcp@192.168.0.0/24   # Pi mit Home Assistant im LAN
```

Vorher mit `check-ports.sh --scan` nachsehen, was heute öffentlich lauscht (z. B. plenivo-api auf 0.0.0.0:3000).
