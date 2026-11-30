# shellcheck shell=bash
# Gemeinsame Helfer für die Deploy-Skripte: Instanz-Datei lesen und prüfen, Env-Dateien ohne eval laden.
# Wird mit `source` eingebunden (release.sh, check-ports.sh, render-nginx.sh). Keine Seiteneffekte beim Laden.
#
# Instanz-Datei: /etc/veit/<instanz>/instance.env (Beispiel: scripts/deploy/instance.env.example)
#   INSTANCE   Präfix für pm2-Namen, Ordner, Backups (a-z, 0-9, -)
#   APP        Projekt (plenivo, scangut, …), bestimmt den Port-Bereich laut docs/hosts.md
#   STATE_DIR  alles, was nicht neu gebaut werden kann (env, keys/, storage/, releases/, current)
#   PORT_*     Ports der Prozesse (PORT_API, PORT_WORKER, …), nur auf 127.0.0.1
#   optional: DOMAIN, WEB_ROOT, DATABASE_URL, MIN_FREE_MB, BACKUP_DIR

VEIT_ETC="${VEIT_ETC:-/etc/veit}"

veit_log() { echo "[${VEIT_LOG_TAG:-veit}] $*"; }
veit_warn() { echo "[${VEIT_LOG_TAG:-veit}] WARNUNG: $*" >&2; }
veit_die() { echo "[${VEIT_LOG_TAG:-veit}] FEHLER: $*" >&2; exit 1; }

# Pfad der Instanz-Datei zu einem Instanznamen.
veit_instance_file() {
  local name="$1"
  [[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || veit_die "ungültiger Instanzname: $name"
  echo "$VEIT_ETC/$name/instance.env"
}

# Andere Instanzen auf diesem Host, deren Name mit "<instanz>-" beginnt (z. B. plenivo-dev neben plenivo), je Zeile
# mit Bindestrich: "plenivo-dev-". Ihre pm2-Prozesse (plenivo-dev-api) gehören nicht zu <instanz>, obwohl der Name mit
# "<instanz>-" beginnt.
veit_instance_shadow_prefixes() {
  local name="$1" dir
  for dir in "$VEIT_ETC/$name"-*/; do
    [ -f "${dir}instance.env" ] || continue
    dir="${dir%/}"
    printf '%s-\n' "${dir##*/}"
  done
}

# Gehört der pm2-Prozess NAME zur Instanz? Name beginnt mit "<instanz>-" und nicht mit dem Präfix einer längeren
# Instanz (veit_instance_shadow_prefixes).
veit_pm2_name_of_instance() {
  local inst="$1" name="$2" other
  [[ "$name" == "$inst"-* ]] || return 1
  while IFS= read -r other; do
    [ -n "$other" ] && [[ "$name" == "$other"* ]] && return 1
  done < <(veit_instance_shadow_prefixes "$inst")
  return 0
}

# Gibt die Zeilen einer Env-Datei als KEY<TAB>VALUE aus. Regeln (wie dotenv, ohne Ausführung):
#   KEY=wert            Leerzeichen am Rand entfernt, ` # Kommentar` am Ende entfernt
#   KEY="wert mit #"    doppelte oder einfache Anführungszeichen, Inhalt wörtlich
#   export KEY=wert     `export ` wird ignoriert
#   # Kommentar, Leerzeilen
# Keine Variablen-Expansion, keine Befehle. Ungültige Zeilen brechen ab.
veit_parse_env_file() {
  local file="$1" line key value n=0
  [ -r "$file" ] || veit_die "Env-Datei nicht lesbar: $file"
  while IFS= read -r line || [ -n "$line" ]; do
    n=$((n + 1))
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(#.*)?$ ]] && continue
    line="${line#"${line%%[![:space:]]*}"}"
    line="${line#export }"
    if [[ ! "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=(.*)$ ]]; then
      veit_die "$file:$n: keine KEY=WERT-Zeile"
    fi
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    value="${value#"${value%%[![:space:]]*}"}"
    if [[ "$value" =~ ^\"([^\"]*)\"[[:space:]]*(#.*)?$ ]] || [[ "$value" =~ ^\'([^\']*)\'[[:space:]]*(#.*)?$ ]]; then
      value="${BASH_REMATCH[1]}"
    else
      [[ "$value" == \"* || "$value" == \'* ]] && veit_die "$file:$n: Anführungszeichen nicht geschlossen"
      value="${value%%[[:space:]]#*}"
      value="${value%"${value##*[![:space:]]}"}"
    fi
    printf '%s\t%s\n' "$key" "$value"
  done <"$file"
}

# Lädt eine Env-Datei in die aktuelle Shell und exportiert die Werte. Mit --keep überschreibt sie keine Variable,
# die schon gesetzt ist.
veit_load_env_file() {
  local keep=0
  if [ "${1:-}" = "--keep" ]; then keep=1; shift; fi
  local file="$1" key value parsed
  parsed="$(veit_parse_env_file "$file")" || exit 1
  while IFS=$'\t' read -r key value; do
    [ -z "$key" ] && continue
    if [ "$keep" = 1 ] && [ -n "${!key+x}" ]; then continue; fi
    export "$key=$value"
  done <<<"$parsed"
}

# Ports der Instanz als VAR=PORT, je Zeile (alle PORT_*-Variablen aus der Instanz-Datei).
veit_instance_ports() {
  local file="${1:-$VEIT_INSTANCE_FILE}" key value
  while IFS=$'\t' read -r key value; do
    [[ "$key" == PORT_* ]] && printf '%s=%s\n' "$key" "$value"
  done < <(veit_parse_env_file "$file")
}

# Lädt und prüft eine Instanz-Datei. Setzt VEIT_INSTANCE_FILE und exportiert alle Werte.
veit_instance_load() {
  local file="$1" errors=() key value seen=" "
  [ -f "$file" ] || veit_die "Instanz-Datei fehlt: $file"
  VEIT_INSTANCE_FILE="$file"
  export VEIT_INSTANCE_FILE
  veit_load_env_file "$file"

  [[ "${INSTANCE:-}" =~ ^[a-z0-9][a-z0-9-]*$ ]] || errors+=("INSTANCE fehlt oder ist ungültig (a-z, 0-9, -)")
  [[ "${APP:-}" =~ ^[a-z0-9][a-z0-9-]*$ ]] || errors+=("APP fehlt oder ist ungültig (a-z, 0-9, -)")
  [[ "${STATE_DIR:-}" == /* ]] || errors+=("STATE_DIR fehlt oder ist kein absoluter Pfad")
  [[ "${STATE_DIR:-}" =~ /\.\.(/|$) ]] && errors+=("STATE_DIR enthält ..")
  [ "${STATE_DIR:-}" = "/" ] && errors+=("STATE_DIR darf nicht / sein")
  if [ -n "${WEB_ROOT:-}" ] && [[ "$WEB_ROOT" != /* ]]; then errors+=("WEB_ROOT ist kein absoluter Pfad"); fi
  if [ -n "${DOMAIN:-}" ] && [[ ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]]; then errors+=("DOMAIN ist ungültig"); fi
  if [ -n "${MIN_FREE_MB:-}" ] && [[ ! "$MIN_FREE_MB" =~ ^[0-9]+$ ]]; then errors+=("MIN_FREE_MB ist keine Zahl"); fi
  if [ -n "${DATABASE_URL:-}" ] && [[ ! "$DATABASE_URL" =~ ^postgres(ql)?:// ]]; then errors+=("DATABASE_URL ist keine postgres-URL"); fi
  # Node liest die Datei per --env-file selbst; Kommentare hinter Werten versteht nicht jede Version gleich.
  if grep -qE '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*[[:space:]]*=[^"'"'"']*[[:space:]]#' "$file"; then
    errors+=("Kommentare bitte in eigene Zeilen, nicht hinter Werte")
  fi

  local nports=0
  while IFS='=' read -r key value; do
    [ -z "$key" ] && continue
    nports=$((nports + 1))
    if [[ ! "$value" =~ ^[0-9]+$ ]] || [ "$value" -lt 1024 ] || [ "$value" -gt 65535 ]; then
      errors+=("$key=$value ist kein Port zwischen 1024 und 65535")
    elif [[ "$seen" == *" $value "* ]]; then
      errors+=("$key=$value ist doppelt vergeben")
    fi
    seen+="$value "
  done < <(veit_instance_ports "$file")
  [ "$nports" -gt 0 ] || errors+=("keine PORT_*-Variable gesetzt")

  if [ "${#errors[@]}" -gt 0 ]; then
    for e in "${errors[@]}"; do echo "[${VEIT_LOG_TAG:-veit}] $file: $e" >&2; done
    veit_die "Instanz-Datei ungültig"
  fi
}

# Prüft, dass alle genannten Variablen gesetzt und nicht leer sind.
veit_require_vars() {
  local missing=() v
  for v in "$@"; do
    [ -n "${!v:-}" ] || missing+=("$v")
  done
  [ "${#missing[@]}" -eq 0 ] || veit_die "Pflichtvariablen fehlen: ${missing[*]}"
}
