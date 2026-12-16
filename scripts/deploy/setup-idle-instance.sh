#!/usr/bin/env bash
# Eine selten genutzte Instanz (z. B. plenivo-dev) nur bei Bedarf laufen lassen (einmalig, idempotent, als root).
#
#   sudo bash setup-idle-instance.sh --instance plenivo-dev --apps "plenivo-dev-api plenivo-dev-worker" \
#     [--minutes 60] [--prefix /api] [--port-wake 3190]
#   sudo bash setup-idle-instance.sh --instance plenivo-dev --remove
#
# Anhalten: Ein Timer prüft alle 5 Minuten das API-Log der Instanz in nginx; kam seit --minutes keine Anfrage, hält er
# die pm2-Prozesse (--apps) an. Aufwecken: Im upstream der Instanz steht hinter der API ein backup-Server an
# 127.0.0.1:<port-wake>. Läuft die API nicht, landet die Anfrage dort; systemd startet für die Verbindung
# veit-idle-wake.sh, das die Prozesse startet, auf den API-Port wartet und mit 307 auf dieselbe Adresse umleitet
# (Methode und Body bleiben, der Browser wiederholt die Anfrage). Die erste Anfrage nach dem Leerlauf dauert so einige
# Sekunden länger. --prefix: Pfad-Präfix der API in nginx (die Site entfernt ihn per rewrite vor dem upstream).
#
# Die nginx-Site der Instanz (/etc/nginx/sites-available/<instance>.conf) wird dafür angepasst (Sicherung daneben):
# max_fails=0 und backup-Server im upstream, eigenes access_log in der API-location. Wird die Site neu erzeugt, fehlt
# der backup-Server; der Timer hält die Instanz dann nicht mehr an (sonst bliebe sie aus), bis das Skript erneut läuft.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }

INSTANCE="" APPS="" MINUTES=60 PREFIX="/api" PORT_WAKE="" REMOVE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --instance) INSTANCE="$2"; shift 2 ;;
    --apps) APPS="$2"; shift 2 ;;
    --minutes) MINUTES="$2"; shift 2 ;;
    --prefix) PREFIX="$2"; shift 2 ;;
    --port-wake) PORT_WAKE="$2"; shift 2 ;;
    --remove) REMOVE=1; shift ;;
    -h|--help) sed -n '2,17p' "$0"; exit 0 ;;
    *) echo "unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done
[[ "$INSTANCE" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "--instance fehlt oder ungültig" >&2; exit 2; }

LIB=/usr/local/lib/veit
CONF=/etc/veit/$INSTANCE/idle.conf
SITE=/etc/nginx/sites-available/$INSTANCE.conf
UNIT=veit-idle-$INSTANCE
ID="${INSTANCE//-/_}"
LOG=/var/log/nginx/veit-$INSTANCE-api.access.log

if [ "$REMOVE" = 1 ]; then
  systemctl disable --now "$UNIT.timer" "$UNIT-wake.socket" 2>/dev/null || true
  rm -f /etc/systemd/system/"$UNIT".{service,timer} /etc/systemd/system/"$UNIT"-wake.socket \
    /etc/systemd/system/"$UNIT"-wake@.service "$CONF"
  systemctl daemon-reload
  [ ! -f "$SITE" ] || sed -i -e '/# veit-idle$/d' -e 's/ max_fails=0; # veit-idle-primary$/;/' "$SITE"
  nginx -t && systemctl reload nginx
  echo "Leerlauf-Steuerung für $INSTANCE entfernt (pm2-Prozesse ggf. selbst starten)."
  exit 0
fi

[ -n "$APPS" ] || { echo "--apps fehlt" >&2; exit 2; }
for a in $APPS; do [[ "$a" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "App ungültig: $a" >&2; exit 2; }; done
[[ "$MINUTES" =~ ^[0-9]+$ ]] && [ "$MINUTES" -ge 5 ] || { echo "--minutes mindestens 5" >&2; exit 2; }
[[ "$PREFIX" =~ ^(/[A-Za-z0-9_-]+)*$ ]] || { echo "--prefix ungültig" >&2; exit 2; }
[ -f "$SITE" ] || { echo "nginx-Site fehlt: $SITE" >&2; exit 1; }

PORT_API="$(sed -n "/^upstream veit_${ID}_api {/,/}/s/^ *server 127\.0\.0\.1:\([0-9]*\).*/\1/p" "$SITE" | head -1)"
[[ "$PORT_API" =~ ^[0-9]+$ ]] || { echo "upstream veit_${ID}_api mit 127.0.0.1:<port> nicht in $SITE gefunden" >&2; exit 1; }
PORT_WAKE="${PORT_WAKE:-$((PORT_API + 90))}"
[[ "$PORT_WAKE" =~ ^[0-9]+$ ]] || { echo "--port-wake ungültig" >&2; exit 2; }
if ss -Hltn "sport = :$PORT_WAKE" | grep -q . && ! systemctl is-active --quiet "$UNIT-wake.socket"; then
  echo "Port $PORT_WAKE ist belegt, --port-wake angeben" >&2; exit 1
fi

install -d -m 755 "$LIB" "/etc/veit/$INSTANCE"
cat > "$CONF" <<EOF
# erzeugt von setup-idle-instance.sh
INSTANCE=$INSTANCE
APPS="$APPS"
MINUTES=$MINUTES
PREFIX=$PREFIX
PORT_API=$PORT_API
PORT_WAKE=$PORT_WAKE
SITE=$SITE
LOG=$LOG
EOF

cat > "$LIB/veit-idle-wake.sh" <<'EOF'
#!/bin/bash
# Eine Verbindung auf dem backup-Server der Instanz: Prozesse starten, auf die API warten, 307 auf dieselbe Adresse.
set -u
# shellcheck disable=SC1090
. "/etc/veit/$1/idle.conf"
IFS=' ' read -r _method target _proto || exit 0
target="${target%$'\r'}"
while IFS= read -r h; do h="${h%$'\r'}"; [ -z "$h" ] && break; done
up() { (exec 3<>"/dev/tcp/127.0.0.1/$PORT_API") 2>/dev/null; }
if ! up; then
  # shellcheck disable=SC2086
  flock /run/lock/veit-idle-"$INSTANCE".lock env HOME=/root PM2_HOME=/root/.pm2 pm2 start $APPS >/dev/null 2>&1
  logger -t veit-idle "$INSTANCE: aufgeweckt"
  for _ in $(seq 1 90); do up && break; sleep 1; done
else
  # nginx hat die API eben nicht erreicht, sie startet gerade (oder ein zweiter Wecker kam zuvor): kurz warten.
  sleep 1
fi
case "$target" in /*) ;; *) target=/ ;; esac
printf 'HTTP/1.1 307 Temporary Redirect\r\nLocation: %s%s\r\nRetry-After: 1\r\nCache-Control: no-store\r\nContent-Length: 0\r\nConnection: close\r\n\r\n' "$PREFIX" "$target"
EOF
cat > "$LIB/veit-idle-check.sh" <<'EOF'
#!/bin/bash
# Timer: Instanz anhalten, wenn seit MINUTES keine API-Anfrage kam und nginx sie wieder aufwecken kann.
set -u
# shellcheck disable=SC1090
. "/etc/veit/$1/idle.conf"
grep -q "server 127.0.0.1:$PORT_WAKE backup; # veit-idle" "$SITE" 2>/dev/null || exit 0
(exec 3<>"/dev/tcp/127.0.0.1/$PORT_API") 2>/dev/null || exit 0
last=$(stat -c %Y "$LOG" 2>/dev/null || echo 0)
# Nach einem Deploy zählt dessen Start als Aktivität (release.sh startet die Prozesse neu).
started=$(env HOME=/root PM2_HOME=/root/.pm2 pm2 jlist 2>/dev/null | python3 -c '
import json, sys
apps = set(sys.argv[1].split())
t = [p["pm2_env"].get("pm_uptime", 0) for p in json.load(sys.stdin) if p["name"] in apps]
print(int(max(t) / 1000) if t else 0)' "$APPS" 2>/dev/null || echo 0)
[ "$started" -gt "$last" ] && last=$started
if [ $(( $(date +%s) - last )) -ge $(( MINUTES * 60 )) ]; then
  # shellcheck disable=SC2086
  flock /run/lock/veit-idle-"$INSTANCE".lock env HOME=/root PM2_HOME=/root/.pm2 pm2 stop $APPS >/dev/null 2>&1 \
    && logger -t veit-idle "$INSTANCE: angehalten (seit $MINUTES min keine Anfrage)"
fi
EOF
chmod 755 "$LIB/veit-idle-wake.sh" "$LIB/veit-idle-check.sh"

cat > /etc/systemd/system/"$UNIT"-wake.socket <<EOF
[Unit]
Description=$INSTANCE bei Bedarf aufwecken (backup-Server in nginx)

[Socket]
ListenStream=127.0.0.1:$PORT_WAKE
Accept=yes
MaxConnections=32

[Install]
WantedBy=sockets.target
EOF
cat > /etc/systemd/system/"$UNIT"-wake@.service <<EOF
[Unit]
Description=$INSTANCE aufwecken

[Service]
ExecStart=$LIB/veit-idle-wake.sh $INSTANCE
StandardInput=socket
StandardOutput=socket
StandardError=journal
TimeoutStartSec=120
EOF
cat > /etc/systemd/system/"$UNIT".service <<EOF
[Unit]
Description=$INSTANCE anhalten, wenn ungenutzt

[Service]
Type=oneshot
ExecStart=$LIB/veit-idle-check.sh $INSTANCE
EOF
cat > /etc/systemd/system/"$UNIT".timer <<EOF
[Unit]
Description=$INSTANCE auf Leerlauf prüfen

[Timer]
OnBootSec=10min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now "$UNIT-wake.socket" "$UNIT.timer" >/dev/null

# nginx: backup-Server und eigenes Log (idempotent, Sicherung daneben).
if ! grep -q "# veit-idle" "$SITE"; then
  cp -a "$SITE" "$SITE.bak-$(date +%Y%m%d%H%M%S)"
  sed -i "/^upstream veit_${ID}_api {/,/}/{
    s|^\( *\)server 127\.0\.0\.1:$PORT_API;|\1server 127.0.0.1:$PORT_API max_fails=0; # veit-idle-primary\n\1server 127.0.0.1:$PORT_WAKE backup; # veit-idle|
  }" "$SITE"
  sed -i "s|^\( *\)location $PREFIX/ {|&\n\1  access_log /var/log/nginx/access.log; # veit-idle\n\1  access_log $LOG; # veit-idle|" "$SITE"
  grep -q "server 127.0.0.1:$PORT_WAKE backup; # veit-idle" "$SITE" && grep -q "access_log $LOG; # veit-idle" "$SITE" \
    || { echo "nginx-Site nicht wie erwartet aufgebaut, bitte $SITE prüfen (Sicherung liegt daneben)" >&2; exit 1; }
fi
nginx -t 2>/dev/null || { nginx -t; exit 1; }
systemctl reload nginx
touch "$LOG"
echo "$INSTANCE: hält nach $MINUTES min ohne API-Anfrage an ($APPS), weckt über 127.0.0.1:$PORT_WAKE wieder auf."
