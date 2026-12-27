#!/usr/bin/env bash
# Eigener Übersetzungsdienst auf dem Host einrichten (einmalig, idempotent, als root): das Sprachmodell Gemma 4 E4B in
# llama.cpp, nur auf der CPU. Es versteht Zusammenhang und Anrede deutlich besser als LibreTranslate, braucht dafür mehr
# Speicher und Zeit (Pi 5: gut 10 Sekunden je Text).
#
#   sudo bash setup-translate.sh [<öffentlicher-hostname>]
#
# Läuft bei Bedarf: systemd lauscht an 127.0.0.1:5005 (veit-translate-proxy.socket) und startet den Docker-Container
# `veit-translate` erst mit der ersten Anfrage; nach 15 Minuten ohne Anfrage hält er ihn wieder an. So belegt das Modell
# (rund 3 GB, meist Dateicache) nur Speicher, solange das Konto wirklich übersetzt. Es liegt unter /srv/veit/translate/model.
# Speicher und CPU sind begrenzt, und er startet erst, wenn genug Speicher frei ist. Während eines CI-Jobs (Sperre aus
# setup-gh-runner.sh) startet er nicht, der Job-Hook hält ihn an (zusammen mit Builds hat er den Pi am 16.12. zum
# Hängen gebracht); Anfragen warten dann auf das Ende des Jobs. Hält der Container aus irgendeinem Grund an, beendet sich
# auch die Weiterleitung, und die nächste Anfrage startet beide neu. Dienste auf demselben Host (Konto) rufen ihn direkt
# über 127.0.0.1 auf. Für andere Server: nginx-vhost <hostname> mit TLS und Pflicht-Header
#   Authorization: Bearer <Schlüssel aus /etc/veit/translate.keys, eine Zeile je Nutzer>
# (Hostname braucht einen DNS-Eintrag; ohne Argument nur lokal). API wie OpenAI: POST /v1/chat/completions, GET /health.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }

IMAGE=${VEIT_TRANSLATE_IMAGE:-ghcr.io/ggml-org/llama.cpp@sha256:997afcc08f53e946733e60c3677171103c47cd0d588b68375f30eca3978a5647}
# Gemma 4 E4B, 4 Bit (Docker Hub ai/gemma4:e4b-qat), 4,2 GB.
MODEL_BLOB=df0fd4ee07072c607c29a0a1cb4f98918426cca12f45a2776bdd6ee6d09a4de3
MODEL=gemma-4-e4b-it-qat-q4.gguf
PORT=5005
# Der Container selbst lauscht dahinter an 127.0.0.1:$BACKEND.
BACKEND=5006
IDLE=${VEIT_TRANSLATE_IDLE:-15min}
CI_LOCK=/srv/gh-runner/.ci-job.lock
MODELS=/srv/veit/translate/model
# Speicher (MB): Grenze des Containers und was vor dem Start frei sein muss.
MEMORY=4096
NEED=2500
# Mehr Kerne schreiben auf dem Pi 5 nicht schneller, der Arbeitsspeicher bremst.
THREADS=2
KEYS=/etc/veit/translate.keys
HOST=${1:-}

install -d -m 0755 /srv/veit/translate "$MODELS" /etc/veit
[ -f "$KEYS" ] || { umask 077; openssl rand -hex 24 > "$KEYS"; echo "Schlüssel angelegt: $KEYS"; }
chmod 0600 "$KEYS"

if [ ! -s "$MODELS/$MODEL" ]; then
  echo "Lade das Sprachmodell (4,2 GB) ..."
  token="$(curl -fsS "https://auth.docker.io/token?service=registry.docker.io&scope=repository:ai/gemma4:pull" | sed -E 's/.*"token":"([^"]+)".*/\1/')"
  curl -fsSL --retry 3 -H "Authorization: Bearer $token" -o "$MODELS/$MODEL.part" "https://registry-1.docker.io/v2/ai/gemma4/blobs/sha256:$MODEL_BLOB"
  echo "$MODEL_BLOB  $MODELS/$MODEL.part" | sha256sum -c --quiet
  mv "$MODELS/$MODEL.part" "$MODELS/$MODEL"
fi

docker pull -q "$IMAGE" >/dev/null
# Der Container hält nichts fest (das Modell liegt auf dem Host): bei geänderten Einstellungen neu anlegen.
WANT="$IMAGE $MODEL $BACKEND $MEMORY $THREADS v1"
if docker inspect veit-translate >/dev/null 2>&1 && [ "$(docker inspect veit-translate --format '{{index .Config.Labels "veit.config"}}')" != "$WANT" ]; then
  systemctl stop veit-translate-proxy.service veit-translate.service 2>/dev/null || true
  docker rm -f veit-translate >/dev/null
fi
if ! docker inspect veit-translate >/dev/null 2>&1; then
  # Eine Anfrage nach der anderen (-np 1); der gemeinsame Anfang (Vorgaben je Sprache) bleibt zwischen Anfragen stehen.
  # --no-repack: das Modell bleibt Dateicache, den der Host jederzeit zurückholen kann, statt 3 GB fest zu belegen
  # (gemessen: gleich schnelles Schreiben, nur das Lesen der Texte dauert länger).
  docker create --name veit-translate --restart no --label veit.config="$WANT" \
    -p 127.0.0.1:$BACKEND:8080 \
    --memory ${MEMORY}m --memory-swap ${MEMORY}m --cpus $THREADS --cpu-shares 128 \
    --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
    -v "$MODELS":/models:ro \
    "$IMAGE" -m "/models/$MODEL" --host 0.0.0.0 --port 8080 -c 6144 -np 1 -t $THREADS --cache-ram 0 --no-repack --no-webui --jinja >/dev/null
  echo "Container veit-translate angelegt."
fi

WAIT=/usr/local/sbin/veit-translate-wait
cat > "$WAIT" <<EOF
#!/bin/sh
# erzeugt von setup-translate.sh: erst starten, wenn kein CI-Job läuft und $NEED MB frei sind.
while :; do
  [ ! -e $CI_LOCK ] || flock $CI_LOCK true
  free="\$(awk '/^MemAvailable/ {print int(\$2 / 1024)}' /proc/meminfo)"
  [ "\$free" -lt $NEED ] || exit 0
  echo "nur \$free MB frei, warte"
  sleep 60
done
EOF
chmod 0755 "$WAIT"

# Start bei Bedarf: Socket -> Proxy (beendet sich nach $IDLE ohne Verbindung) -> Container (StopWhenUnneeded).
cat > /etc/systemd/system/veit-translate.service <<EOF
[Unit]
Description=Übersetzungsdienst (Sprachmodell im Container, bei Bedarf)
Requires=docker.service
After=docker.service
StopWhenUnneeded=yes
StartLimitIntervalSec=0

[Service]
# Wartet auf das Ende des CI-Jobs und auf freien Speicher. Warten statt Abbrechen: eine übersprungene Unit gilt für die
# Weiterleitung als gestartet, eine gescheiterte legt nach mehreren Versuchen den Socket still.
ExecStartPre=$WAIT
ExecStart=/usr/bin/docker start -a veit-translate
# Erst bereit melden, wenn das Modell geladen ist; bis dahin hält systemd die Verbindung am Socket fest. Hält ein CI-Job
# den Container beim Laden an, gleich aufhören und neu auf das Ende des Jobs warten.
ExecStartPost=/bin/sh -c 'for i in \$(seq 1 300); do kill -0 \$MAINPID || { sleep 5; exit 1; }; curl -fsS -o /dev/null http://127.0.0.1:$BACKEND/health && exit 0; sleep 1; done; exit 1'
ExecStop=/usr/bin/docker stop -t 10 veit-translate
TimeoutStartSec=infinity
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
    proxy_read_timeout 1200s;
  }
}
NGINX
  fi
  ln -sf "$CONF" /etc/nginx/sites-enabled/translate.conf
  nginx -t && systemctl reload nginx
  [ -d "/etc/letsencrypt/live/$HOST" ] || echo "Zertifikat fehlt: certbot certonly --webroot -w /var/www/html -d $HOST, dann Skript erneut."
fi
echo "Übersetzungsdienst: http://127.0.0.1:$PORT (bei Bedarf, Leerlauf $IDLE)"
