#!/usr/bin/env bash
# Eigener Übersetzungsdienst (LibreTranslate) auf dem Host einrichten (einmalig, idempotent, als root).
#
#   sudo bash setup-translate.sh [<öffentlicher-hostname>]
#
# Läuft als Docker-Container `veit-translate` an 127.0.0.1:5005, lädt nur die Sprachen der Apps
# (VEIT_TRANSLATE_LANGS, Standard de,en,fr,es,it,pl,nl,cs) und hält die Modelle unter /srv/veit/translate/data.
# Speicher und CPU sind begrenzt (2 Kerne mit niedrigem Gewicht, 1,2 GB), damit die Produktivdienste Vorrang behalten; während CI-Jobs
# hält ihn der Job-Hook aus setup-gh-runner.sh an (zusammen mit Builds hat er den Pi am 16.12. zum Hängen gebracht). Dienste auf demselben Host (Konto)
# rufen ihn direkt über 127.0.0.1 auf. Für andere Server: nginx-vhost <hostname> mit TLS und Pflicht-Header
#   Authorization: Bearer <Schlüssel aus /etc/veit/translate.keys, eine Zeile je Nutzer>
# (Hostname braucht einen DNS-Eintrag; ohne Argument nur lokal). API: POST /translate {q, source, target, format}
# (https://libretranslate.com/docs), GET /languages.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }

IMAGE=${VEIT_TRANSLATE_IMAGE:-libretranslate/libretranslate:v1.7.3}
LANGS=${VEIT_TRANSLATE_LANGS:-de,en,fr,es,it,pl,nl,cs}
PORT=5005
DATA=/srv/veit/translate/data
KEYS=/etc/veit/translate.keys
HOST=${1:-}

install -d -m 0755 /srv/veit/translate "$DATA" /etc/veit
# Modelle gehören dem Container-User (1032 im offiziellen Image).
chown -R 1032:1032 "$DATA"
[ -f "$KEYS" ] || { umask 077; openssl rand -hex 24 > "$KEYS"; echo "Schlüssel angelegt: $KEYS"; }
chmod 0600 "$KEYS"

docker pull -q "$IMAGE" >/dev/null
if docker inspect veit-translate >/dev/null 2>&1; then
  if [ "$(docker inspect veit-translate --format '{{.Config.Image}}')" != "$IMAGE" ]; then docker rm -f veit-translate >/dev/null; fi
fi
if ! docker inspect veit-translate >/dev/null 2>&1; then
  docker run -d --name veit-translate --restart unless-stopped \
    -p 127.0.0.1:$PORT:5000 \
    --memory 1200m --memory-swap 1200m --cpus 2 --cpu-shares 256 \
    -v "$DATA":/home/libretranslate/.local \
    -e LT_LOAD_ONLY="$LANGS" -e LT_UPDATE_MODELS=true -e LT_THREADS=1 \
    -e LT_DISABLE_WEB_UI=true -e LT_CHAR_LIMIT=20000 -e LT_REQ_LIMIT=0 \
    "$IMAGE" >/dev/null
  echo "Container veit-translate gestartet (Modelle laden beim ersten Start einige Minuten)."
fi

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
echo "Übersetzungsdienst: http://127.0.0.1:$PORT (Sprachen $LANGS)"
