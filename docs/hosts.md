# Hosts, Instanzen und Ports

Stand: 29.11.2026, aus `ss -ltn`, pm2 und nginx auf den Hosts erhoben.
Regel: Ein neuer Dienst bekommt erst einen Eintrag hier, dann einen Port. Öffentlich lauschen nur nginx (80/443) und sshd (22).

`scripts/deploy/check-ports.sh` liest die Tabelle „Freie Bereiche“ unten: Die Ports einer Instanz müssen im Bereich ihrer `APP` liegen (Entwicklungs-Instanzen +100). `--scan` listet alle Ports eines Hosts und warnt bei allem, was öffentlich lauscht. `release.sh` bricht ab, wenn ein Port der Instanz von einem fremden Prozess belegt ist.

## VPS `ubuntu` – 85.215.132.189 (x86_64, 1 Kern, 848 MB RAM, 8,7 GB Platte)

| Port | Bindung | Dienst | Instanz | Bemerkung |
|---|---|---|---|---|
| 22 | 0.0.0.0 | sshd | – | |
| 80, 443 | 0.0.0.0 | nginx | – | `plenivo.de`, `www.plenivo.de`, `app.kartentausch-herzo.de` (scangut) |
| 3000 | **0.0.0.0** | plenivo-api | plenivo (Produktion) | **von außen erreichbar**, sollte 127.0.0.1 sein |
| 3010 | 127.0.0.1 | plenivo-worker (Health) | plenivo (Produktion) | |
| 3001 | 127.0.0.1 | scangut-api | scangut | |
| 3011 | 127.0.0.1 | scangut (node) | scangut | vermutlich browser-worker |
| 11081 | 127.0.0.1 | scangut (node) | scangut | |
| ~~11090~~ | – | ~~microsocks~~ | – | offener SOCKS-Proxy ohne Passwort, am 29.11.2026 beendet (kein Autostart gefunden) |
| 5432 | 127.0.0.1 | PostgreSQL 16 | Datenbanken `plenivo`, `scangut` | |

Firewall: `ufw` inaktiv, keine nftables-/iptables-Regeln.
Host-Check: `veit-health.timer` (alle 5 Min.), Konfiguration `/etc/veit/health.env` (siehe `scripts/ops/`).

## Pi `plenivo-pi` – 192.168.0.141, öffentlich über 45.66.29.98 (aarch64, 4 Kerne, 7,9 GB RAM, 938 GB NVMe)

| Port | Bindung | Dienst | Instanz | Bemerkung |
|---|---|---|---|---|
| 22 | 0.0.0.0 | sshd | – | |
| 80, 443 | 0.0.0.0 | nginx | – | `dev.plenivo.de`, `hochwasserdienst.plenivo.de`, `sprachassistent.plenivo.de`, `tracker.plenivo.de`, `homeassistant.plenivo.de` |
| 3000 | **0.0.0.0** | plenivo-api | plenivo-dev | im LAN erreichbar, sollte 127.0.0.1 sein |
| 3010 | 127.0.0.1 | plenivo-worker (Health) | plenivo-dev | seit 29.11. (vorher 3001, Konflikt) |
| 3001 | 127.0.0.1 | hochwasserdienst-api | hochwasserdienst | |
| 3020 | 127.0.0.1 | sprachassistent-voice (Rust) | sprachassistent | |
| 3022 | 127.0.0.1 | sprachassistent-web | sprachassistent | |
| 3030 | 127.0.0.1 | tracker-api | tracker | |
| 5432 | 127.0.0.1 | PostgreSQL 17 | `hochwasserdienst` (4,2 GB), `plenivo` (dev), `sprachassistent`, `tracker` | |
| 8123 | 0.0.0.0 | Home Assistant | – | |
| 18554 / 18555 | 127.0.0.1 / * | vermutlich go2rtc (Home Assistant Kameras) | – | |
| 5910, 8888, 9222 | 127.0.0.1 | vermutlich cloud-browser (VNC, Web, Chrome DevTools) | – | `/home/plenivo/cloud-browser` |

## Freie Bereiche für neue Instanzen (Vorschlag)

| Bereich | für |
|---|---|
| 3000–3019 | plenivo (Produktion 3000/3010 bleiben; plenivo-dev wechselt auf 3100/3110, wenn Produktion auf den Pi zieht) |
| 3020–3029 | sprachassistent |
| 3030–3039 | tracker |
| 3040–3049 | hochwasserdienst (heute 3001, wechselt in Phase F) |
| 3050–3059 | scangut |
| 3060–3069 | lampdesigner (auf dem Pi belegt) |
| 3070–3079 | account (zentrales Konto: veit-konto 3070, ZITADEL 3072) |
| 3100–3199 | Entwicklungs-Instanzen (gleiche Reihenfolge +100) |
