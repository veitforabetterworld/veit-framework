#!/usr/bin/env bash
# Eigener Übersetzungsdienst (LibreTranslate) auf dem Host einrichten (einmalig, idempotent, als root).
#
#   sudo bash setup-translate.sh [<öffentlicher-hostname>]
#
# Läuft bei Bedarf: systemd lauscht an 127.0.0.1:5005 (veit-translate-proxy.socket) und startet den Docker-Container
# `veit-translate` erst mit der ersten Anfrage; nach 15 Minuten ohne Anfrage hält er ihn wieder an. So belegen die
# Modelle (bis 1,2 GB) nur Speicher, solange das Konto wirklich übersetzt. Der Container lädt nur die Sprachen der Apps
# (VEIT_TRANSLATE_LANGS, Standard de,en,fr,es,it,pl,nl,cs) und hält die Modelle unter /srv/veit/translate/data.
# Speicher und CPU sind begrenzt (2 Kerne mit niedrigem Gewicht, 1,2 GB). Während eines CI-Jobs (Sperre aus
# setup-gh-runner.sh) startet er nicht, der Job-Hook hält ihn an (zusammen mit Builds hat er den Pi am 16.12. zum
# Hängen gebracht); Anfragen warten dann auf das Ende des Jobs. Hält der Container aus irgendeinem Grund an, beendet sich
# auch die Weiterleitung, und die nächste Anfrage startet beide neu. Dienste auf demselben Host (Konto) rufen ihn direkt
# über 127.0.0.1 auf. Für andere Server: nginx-vhost <hostname> mit TLS und Pflicht-Header
#   Authorization: Bearer <Schlüssel aus /etc/veit/translate.keys, eine Zeile je Nutzer>
# (Hostname braucht einen DNS-Eintrag; ohne Argument nur lokal). API: POST /translate {q, source, target, format}
# (https://libretranslate.com/docs), GET /languages.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }

IMAGE=${VEIT_TRANSLATE_IMAGE:-libretranslate/libretranslate:v1.7.3}
LANGS=${VEIT_TRANSLATE_LANGS:-de,en,fr,es,it,pl,nl,cs}
PORT=5005
# Der Container selbst lauscht dahinter an 127.0.0.1:$BACKEND.
BACKEND=5006
IDLE=${VEIT_TRANSLATE_IDLE:-15min}
CI_LOCK=/srv/gh-runner/.ci-job.lock
DATA=/srv/veit/translate/data
KEYS=/etc/veit/translate.keys
HOST=${1:-}

install -d -m 0755 /srv/veit/translate "$DATA" /etc/veit
# Modelle gehören dem Container-User (1032 im offiziellen Image).
chown -R 1032:1032 "$DATA"
[ -f "$KEYS" ] || { umask 077; openssl rand -hex 24 > "$KEYS"; echo "Schlüssel angelegt: $KEYS"; }
chmod 0600 "$KEYS"

docker pull -q "$IMAGE" >/dev/null
# Bestehenden Container ersetzen, wenn Image, Port oder Neustart-Regel nicht passen (früher: dauerhaft an :5005).
if docker inspect veit-translate >/dev/null 2>&1; then
  want="$IMAGE 127.0.0.1:$BACKEND no 2000000000 256"
  have="$(docker inspect veit-translate --format '{{.Config.Image}} {{(index (index .HostConfig.PortBindings "5000/tcp") 0).HostIp}}:{{(index (index .HostConfig.PortBindings "5000/tcp") 0).HostPort}} {{.HostConfig.RestartPolicy.Name}} {{.HostConfig.NanoCpus}} {{.HostConfig.CpuShares}}' 2>/dev/null || true)"
  if [ "$have" != "$want" ]; then systemctl stop veit-translate.service 2>/dev/null || true; docker rm -f veit-translate >/dev/null; fi
fi
if ! docker inspect veit-translate >/dev/null 2>&1; then
  # LT_UPDATE_MODELS=false: kein Abgleich mit dem Modell-Index bei jedem Start; fehlende Sprachen lädt er trotzdem.
  docker create --name veit-translate --restart no \
    -p 127.0.0.1:$BACKEND:5000 \
    --memory 1200m --memory-swap 1200m --cpus 2 --cpu-shares 256 \
    -v "$DATA":/home/libretranslate/.local \
    -e LT_LOAD_ONLY="$LANGS" -e LT_UPDATE_MODELS=false -e LT_THREADS=1 \
    -e LT_DISABLE_WEB_UI=true -e LT_CHAR_LIMIT=20000 -e LT_REQ_LIMIT=0 \
    "$IMAGE" >/dev/null
  echo "Container veit-translate angelegt (Modelle laden beim ersten Start einige Minuten)."
fi

# Start bei Bedarf: Socket -> Proxy (beendet sich nach $IDLE ohne Verbindung) -> Container (StopWhenUnneeded).
cat > /etc/systemd/system/veit-translate.service <<EOF
[Unit]
Description=Übersetzungsdienst (LibreTranslate-Container, bei Bedarf)
Requires=docker.service
After=docker.service
StopWhenUnneeded=yes

[Service]
# Während eines CI-Jobs (Sperre aus setup-gh-runner.sh) auf dessen Ende warten. Kein ExecCondition: eine übersprungene
# Unit gilt für die Weiterleitung als gestartet, sie liefe dann ohne Container weiter und lehnte alle Anfragen ab.
ExecStartPre=/bin/sh -c '[ ! -e $CI_LOCK ] || flock -w 7200 $CI_LOCK true'
ExecStart=/usr/bin/docker start -a veit-translate
# Erst bereit melden, wenn die Modelle geladen sind; bis dahin hält systemd die Verbindung am Socket fest.
ExecStartPost=/bin/sh -c 'for i in \$(seq 1 300); do curl -fsS -o /dev/null http://127.0.0.1:$BACKEND/languages && exit 0; sleep 1; done; exit 1'
ExecStop=/usr/bin/docker stop -t 10 veit-translate
TimeoutStartSec=7530
EOF
cat > /etc/systemd/system/veit-translate-proxy.service <<EOF
[Unit]
Description=Übersetzungsdienst: Weiterleitung an den Container (beendet sich nach $IDLE Leerlauf)
# BindsTo statt Requires: hält der CI-Hook den Container an, muss auch die Weiterleitung enden, sonst startet ihn nichts mehr.
BindsTo=veit-translate.service
Requires=veit-translate-proxy.socket
After=veit-translate.service veit-translate-proxy.socket

[Service]
ExecStart=/usr/lib/systemd/systemd-socket-proxyd --exit-idle-time=$IDLE 127.0.0.1:$BACKEND
PrivateTmp=yes
PrivateNetwork=no
NoNewPrivileges=yes
EOF
cat > /etc/systemd/system/veit-translate-proxy.socket <<EOF
[Unit]
Description=Übersetzungsdienst an 127.0.0.1:$PORT (startet den Container bei Bedarf)

[Socket]
ListenStream=127.0.0.1:$PORT

[Install]
WantedBy=sockets.target
EOF
systemctl daemon-reload
systemctl enable --now veit-translate-proxy.socket >/dev/null

if [ -n "$HOST" ]; then
  MAP=/etc/nginx/conf.d/veit-translate-keys.conf
  {
    echo "# erzeugt von setup-translate.sh aus $KEYS"
    echo 'map $http_authorization $veit_translate_ok {'
    echo '  default 0;'
    while read -r k; do [ -n "$k" ] && echo "  \"Bearer $k\" 1;"; done < "$KEYS"
    echo '}'
  } > "$MAP"
  chmod 0640 "$MAP"
  CONF=/etc/nginx/sites-available/translate.conf
  cat > "$CONF" <<NGINX
server {
  listen 80;
  listen [::]:80;
  server_name $HOST;
  location /.well-known/acme-challenge/ { root /var/www/html; }
  location / { return 301 https://\$host\$request_uri; }
}
NGINX
  if [ -d "/etc/letsencrypt/live/$HOST" ]; then
    cat >> "$CONF" <<NGINX
server {
  listen 443 ssl;
  listen [::]:443 ssl;
  http2 on;
  server_name $HOST;
  ssl_certificate /etc/letsencrypt/live/$HOST/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/$HOST/privkey.pem;
  client_max_body_size 1m;
  location / {
    if (\$veit_translate_ok = 0) { return 401; }
    proxy_pass http://127.0.0.1:$PORT;
    proxy_set_header Host \$host;
    proxy_read_timeout 300s;
  }
}
NGINX
  fi
  ln -sf "$CONF" /etc/nginx/sites-enabled/translate.conf
  nginx -t && systemctl reload nginx
  [ -d "/etc/letsencrypt/live/$HOST" ] || echo "Zertifikat fehlt: certbot certonly --webroot -w /var/www/html -d $HOST, dann Skript erneut."
fi
echo "Übersetzungsdienst: http://127.0.0.1:$PORT (bei Bedarf, Leerlauf $IDLE, Sprachen $LANGS)"
