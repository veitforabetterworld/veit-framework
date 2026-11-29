#!/bin/bash
# Firewall-Vorlage (ufw) für die veit-Hosts: eingehend nur 22 (ssh), 80 und 443 (nginx), ausgehend alles.
# Alles andere (APIs, Postgres, Home Assistant, …) ist dann nur über 127.0.0.1 bzw. nginx erreichbar.
#
#   bash firewall-ufw.sh                       # Standard: Trockenlauf, zeigt nur die Befehle
#   sudo bash firewall-ufw.sh --apply          # wirklich anwenden (nur auf dem Host selbst, als root)
#   ... --allow 8123/tcp@192.168.0.0/24        # zusätzliche Regel, z. B. Home Assistant nur aus dem LAN
#   ... --ssh-port 2222                        # falls sshd auf einem anderen Port lauscht
#
# Sicherheitsnetz: ssh wird vor dem Einschalten erlaubt (limit gegen Brute Force), und --apply bricht ab, wenn sshd
# nicht auf dem angegebenen Port lauscht. Achtung Pi: Home Assistant (8123) lauscht auf 0.0.0.0; ohne --allow ist es
# danach nur noch über nginx (homeassistant.plenivo.de) erreichbar.
set -euo pipefail

APPLY=0
SSH_PORT=22
EXTRA=()
while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1; shift ;;
    --dry-run) APPLY=0; shift ;;
    --ssh-port) SSH_PORT="$2"; shift 2 ;;
    --allow) EXTRA+=("$2"); shift 2 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    *) echo "firewall-ufw: unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done
[[ "$SSH_PORT" =~ ^[0-9]+$ ]] || { echo "firewall-ufw: --ssh-port ungültig" >&2; exit 2; }

CMDS=(
  "ufw --force reset"
  "ufw default deny incoming"
  "ufw default allow outgoing"
  "ufw limit $SSH_PORT/tcp comment ssh"
  "ufw allow 80/tcp comment http"
  "ufw allow 443/tcp comment https"
)
for rule in "${EXTRA[@]}"; do
  if [[ "$rule" =~ ^([0-9]+(:[0-9]+)?)/(tcp|udp)@([0-9a-fA-F.:/]+)$ ]]; then
    CMDS+=("ufw allow from ${BASH_REMATCH[4]} to any port ${BASH_REMATCH[1]} proto ${BASH_REMATCH[3]}")
  elif [[ "$rule" =~ ^([0-9]+(:[0-9]+)?)/(tcp|udp)$ ]]; then
    CMDS+=("ufw allow ${BASH_REMATCH[1]}/${BASH_REMATCH[3]}")
  else
    echo "firewall-ufw: --allow erwartet PORT/tcp oder PORT/tcp@NETZ, nicht $rule" >&2
    exit 2
  fi
done
CMDS+=("ufw --force enable" "ufw status verbose")

if [ "$APPLY" = 0 ]; then
  echo "firewall-ufw: Trockenlauf (mit --apply wirklich ausführen):"
  printf '  %s\n' "${CMDS[@]}"
  exit 0
fi

[ "$(id -u)" = 0 ] || { echo "firewall-ufw: --apply nur als root" >&2; exit 1; }
command -v ufw >/dev/null 2>&1 || { echo "firewall-ufw: ufw fehlt (apt install ufw)" >&2; exit 1; }
if ! ss -ltnH "sport = :$SSH_PORT" | grep -q .; then
  echo "firewall-ufw: sshd lauscht nicht auf $SSH_PORT, Abbruch (sonst sperrt die Firewall den Zugang)" >&2
  exit 1
fi
for c in "${CMDS[@]}"; do
  echo "+ $c"
  # shellcheck disable=SC2086
  $c
done
