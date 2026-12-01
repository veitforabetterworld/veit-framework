#!/bin/bash
# Erzeugt die nginx-Site einer Instanz aus templates/nginx-instance.conf und der Instanz-Datei. Schreibt nach stdout;
# installieren und `nginx -t && systemctl reload nginx` macht der Mensch (oder ein Bootstrap-Skript des Projekts).
#
#   render-nginx.sh --instance plenivo-prod [--api-prefix /api/] [--strip-prefix] \
#     [--server-names "plenivo.de www.plenivo.de"] [--max-body 120m] [--template DATEI]
#
# --strip-prefix: der Prefix wird vor dem Weiterreichen entfernt (/api/x -> /x), wie bei plenivo heute.
# Upstream immer 127.0.0.1:PORT_API, WebSocket-Header gesetzt, Web-Root = WEB_ROOT der Instanz.
# Eine Projektvorlage (--template) darf weitere Ports der Instanz-Datei nennen ({{PORT_VOICE}} usw., Name PORT_*),
# z. B. für einen zweiten Upstream; sie müssen in der Instanz-Datei stehen und eine Zahl sein.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VEIT_LOG_TAG="nginx"
# shellcheck source=lib/instance.sh
source "$HERE/lib/instance.sh"

INSTANCE_FILE=""
TEMPLATE="$HERE/templates/nginx-instance.conf"
API_PREFIX="/api/"
STRIP=0
SERVER_NAMES=""
MAX_BODY="120m"
while [ $# -gt 0 ]; do
  case "$1" in
    --instance) INSTANCE_FILE="$(veit_instance_file "$2")"; shift 2 ;;
    --instance-file) INSTANCE_FILE="$2"; shift 2 ;;
    --api-prefix) API_PREFIX="$2"; shift 2 ;;
    --strip-prefix) STRIP=1; shift ;;
    --server-names) SERVER_NAMES="$2"; shift 2 ;;
    --max-body) MAX_BODY="$2"; shift 2 ;;
    --template) TEMPLATE="$2"; shift 2 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "render-nginx: unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done
[ -n "$INSTANCE_FILE" ] || { echo "render-nginx: --instance oder --instance-file angeben" >&2; exit 2; }

veit_instance_load "$INSTANCE_FILE" >&2
veit_require_vars DOMAIN WEB_ROOT PORT_API
[[ "$API_PREFIX" =~ ^/[A-Za-z0-9/_-]*/$ ]] || veit_die "--api-prefix muss mit / beginnen und enden: $API_PREFIX"
[[ "$MAX_BODY" =~ ^[0-9]+[kmgKMG]?$ ]] || veit_die "--max-body ungültig: $MAX_BODY"
SERVER_NAMES="${SERVER_NAMES:-$DOMAIN}"
[[ "$SERVER_NAMES" =~ ^[A-Za-z0-9.\ -]+$ ]] || veit_die "--server-names ungültig"

REWRITE=""
if [ "$STRIP" = 1 ]; then
  REWRITE="    rewrite ^${API_PREFIX}(.*)\$ /\$1 break;
"
fi

INSTANCE_ID="${INSTANCE//-/_}"
while IFS= read -r line || [ -n "$line" ]; do
  if [ "$line" = "{{API_REWRITE}}    proxy_pass http://veit_{{INSTANCE_ID}}_api;" ]; then
    printf '%s' "$REWRITE"
    line="    proxy_pass http://veit_{{INSTANCE_ID}}_api;"
  fi
  line="${line//\{\{INSTANCE_ID\}\}/$INSTANCE_ID}"
  line="${line//\{\{INSTANCE\}\}/$INSTANCE}"
  line="${line//\{\{DOMAIN\}\}/$DOMAIN}"
  line="${line//\{\{SERVER_NAMES\}\}/$SERVER_NAMES}"
  line="${line//\{\{PORT_API\}\}/$PORT_API}"
  line="${line//\{\{WEB_ROOT\}\}/$WEB_ROOT}"
  line="${line//\{\{API_PREFIX\}\}/$API_PREFIX}"
  line="${line//\{\{MAX_BODY\}\}/$MAX_BODY}"
  while [[ "$line" =~ \{\{(PORT_[A-Z0-9_]+)\}\} ]]; do
    name="${BASH_REMATCH[1]}"
    value="${!name:-}"
    [[ "$value" =~ ^[0-9]+$ ]] || veit_die "$name fehlt in der Instanz-Datei oder ist keine Zahl (Platzhalter in $TEMPLATE)"
    line="${line//\{\{$name\}\}/$value}"
  done
  [[ "$line" == *"{{"* ]] && veit_die "unbekannter Platzhalter in $TEMPLATE: $line"
  printf '%s\n' "$line"
done <"$TEMPLATE"
