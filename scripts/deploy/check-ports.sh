#!/bin/bash
# Port-Prüfung für eine Instanz bzw. einen ganzen Host.
#
#   check-ports.sh --instance plenivo-prod            # oder --instance-file /etc/veit/plenivo-prod/instance.env
#   check-ports.sh --scan                             # alle lauschenden Ports des Hosts auflisten und bewerten
#
# Instanz-Modus: Für jeden PORT_* der Instanz-Datei wird `ss -ltnp` gelesen.
#   - frei                                   -> ok
#   - belegt von einem pm2-Prozess <INSTANCE>-* (auch dessen Kindprozessen) -> ok (wird beim Reload ersetzt)
#   - belegt von irgendetwas anderem         -> FEHLER, Exit 1
#   - lauscht nicht nur auf 127.0.0.1/::1    -> WARNUNG (APIs gehören hinter nginx)
#   - Port außerhalb des Bereichs von APP laut docs/hosts.md (bzw. +100 für Entwicklungs-Instanzen) -> WARNUNG
# Scan-Modus: listet alle Ports; alles, was öffentlich lauscht und nicht 22/80/443 ist, wird gewarnt
# (weitere erlaubte Ports: VEIT_PUBLIC_PORTS="8123 …"). Mit --strict Exit 1 bei Warnungen.
#
# Braucht root für die Prozess-Zuordnung (`ss -p`). Für Tests: VEIT_SS_OUTPUT_FILE (Ausgabe von `ss -ltnpH`),
# VEIT_PM2_JLIST_FILE (Ausgabe von `pm2 jlist`), VEIT_PROC_ROOT (statt /proc).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VEIT_LOG_TAG="ports"
# shellcheck source=lib/instance.sh
source "$HERE/lib/instance.sh"

INSTANCE_FILE=""
HOSTS_MD="$HERE/../../docs/hosts.md"
SCAN=0
STRICT=0
while [ $# -gt 0 ]; do
  case "$1" in
    --instance) INSTANCE_FILE="$(veit_instance_file "$2")"; shift 2 ;;
    --instance-file) INSTANCE_FILE="$2"; shift 2 ;;
    --hosts-md) HOSTS_MD="$2"; shift 2 ;;
    --scan) SCAN=1; shift ;;
    --strict) STRICT=1; shift ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    *) echo "check-ports: unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done
[ "$SCAN" = 1 ] || [ -n "$INSTANCE_FILE" ] || { echo "check-ports: --instance, --instance-file oder --scan angeben" >&2; exit 2; }

PROC_ROOT="${VEIT_PROC_ROOT:-/proc}"
WARNINGS=0
ERRORS=0
warn() { veit_warn "$*"; WARNINGS=$((WARNINGS + 1)); }
fail() { echo "[ports] FEHLER: $*" >&2; ERRORS=$((ERRORS + 1)); }

ss_output() {
  if [ -n "${VEIT_SS_OUTPUT_FILE:-}" ]; then cat "$VEIT_SS_OUTPUT_FILE"; return; fi
  command -v ss >/dev/null 2>&1 || veit_die "ss fehlt (iproute2)"
  ss -ltnpH
}

# pm2: "pid name" je Zeile
pm2_pids() {
  local json
  if [ -n "${VEIT_PM2_JLIST_FILE:-}" ]; then json="$(cat "$VEIT_PM2_JLIST_FILE")"
  elif command -v pm2 >/dev/null 2>&1; then json="$(pm2 jlist 2>/dev/null || echo '[]')"
  else json='[]'; fi
  printf '%s' "$json" | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      let a = []; try { a = JSON.parse(s.slice(s.indexOf("["))); } catch {}
      for (const p of a) if (p.pid) console.log(`${p.pid} ${p.name}`);
    });'
}

parent_pid() {
  awk '/^PPid:/ {print $2}' "$PROC_ROOT/$1/status" 2>/dev/null || true
}

# Liest ss in Zeilen "addr port pids(kommagetrennt) namen(kommagetrennt)".
listeners() {
  ss_output | awk '
    {
      local = $4; proc = ""
      for (i = 6; i <= NF; i++) proc = proc " " $i
      n = split(local, parts, ":"); port = parts[n]
      addr = substr(local, 1, length(local) - length(port) - 1)
      pids = ""; names = ""
      s = proc
      while (match(s, /pid=[0-9]+/)) { pids = pids (pids ? "," : "") substr(s, RSTART + 4, RLENGTH - 4); s = substr(s, RSTART + RLENGTH) }
      s = proc
      while (match(s, /\("[^"]+"/)) { names = names (names ? "," : "") substr(s, RSTART + 2, RLENGTH - 3); s = substr(s, RSTART + RLENGTH) }
      print addr, port, (pids ? pids : "-"), (names ? names : "-")
    }'
}

is_loopback() {
  case "$1" in
    127.*|\[::1\]|::1|localhost) return 0 ;;
    *) return 1 ;;
  esac
}

declare -A PM2_NAME=()
load_pm2() {
  local pid name
  while read -r pid name; do
    [ -n "$pid" ] && PM2_NAME[$pid]="$name"
  done < <(pm2_pids)
}

# pm2-Name des Prozesses oder eines Vorfahren, sonst leer.
pm2_owner() {
  local pid="$1" depth=0
  while [ -n "$pid" ] && [ "$pid" != "0" ] && [ "$pid" != "1" ] && [ "$depth" -lt 20 ]; do
    if [ -n "${PM2_NAME[$pid]:-}" ]; then echo "${PM2_NAME[$pid]}"; return; fi
    pid="$(parent_pid "$pid")"
    depth=$((depth + 1))
  done
}

# Bereiche aus der Tabelle "Freie Bereiche" in hosts.md: "lo hi app" je Zeile.
ranges() {
  [ -f "$HOSTS_MD" ] || return 0
  sed 's/–/-/g' "$HOSTS_MD" | awk -F'|' '
    /^## / { inside = ($0 ~ /Bereich/) }
    inside && $2 ~ /^ *[0-9]+ *- *[0-9]+ *$/ {
      split($2, r, "-"); gsub(/ /, "", r[1]); gsub(/ /, "", r[2])
      app = $3; sub(/^ +/, "", app); split(app, w, /[ (]/)
      print r[1], r[2], w[1]
    }'
}

check_range() {
  local var="$1" port="$2" lo hi app found=0 ok=0
  while read -r lo hi app; do
    [ "$app" = "$APP" ] || continue
    found=1
    if { [ "$port" -ge "$lo" ] && [ "$port" -le "$hi" ]; } || { [ "$((port - 100))" -ge "$lo" ] && [ "$((port - 100))" -le "$hi" ]; }; then ok=1; fi
  done < <(ranges)
  # Ohne hosts.md (z. B. wenn nur scripts/deploy auf dem Host liegt) keine Bereichsprüfung, aber auch kein Abbruch:
  # unter set -e darf die Funktion nicht mit dem Status eines fehlgeschlagenen Tests enden.
  if [ "$found" = 0 ]; then
    if [ -f "$HOSTS_MD" ]; then warn "kein Port-Bereich für APP=$APP in $(basename "$HOSTS_MD") — erst dort eintragen"; fi
  elif [ "$ok" = 0 ]; then
    warn "$var=$port liegt außerhalb des Bereichs von $APP laut $(basename "$HOSTS_MD")"
  fi
  return 0
}

check_instance() {
  veit_instance_load "$INSTANCE_FILE"
  load_pm2
  local var port addr lport pids names any pid owner foreign
  local all
  all="$(listeners)"
  while IFS='=' read -r var port; do
    [ -z "$var" ] && continue
    check_range "$var" "$port"
    any=0
    while read -r addr lport pids names; do
      [ "$lport" = "$port" ] || continue
      any=1
      if [ "$pids" = "-" ]; then
        fail "$var=$port ist belegt ($addr), Prozess unbekannt (als root ausführen)"
        continue
      fi
      foreign=""
      IFS=',' read -r -a pid_list <<<"$pids"
      for pid in "${pid_list[@]}"; do
        owner="$(pm2_owner "$pid")"
        if ! veit_pm2_name_of_instance "$INSTANCE" "$owner"; then foreign+="${foreign:+, }${names%%,*} (pid $pid${owner:+, pm2 $owner})"; fi
      done
      if [ -n "$foreign" ]; then
        fail "$var=$port ist von einem fremden Prozess belegt: $foreign"
      else
        veit_log "$var=$port gehört schon dieser Instanz ($addr)"
      fi
      is_loopback "$addr" || warn "$var=$port lauscht auf $addr, soll nur 127.0.0.1 sein (HOST=127.0.0.1)"
    done <<<"$all"
    [ "$any" = 1 ] || veit_log "$var=$port frei"
  done < <(veit_instance_ports "$INSTANCE_FILE")
}

scan_host() {
  load_pm2
  local public=" 22 80 443 ${VEIT_PUBLIC_PORTS:-} " addr port pids names owner pid
  printf '%-22s %-6s %-28s %s\n' "Bindung" "Port" "Prozess" "pm2"
  while read -r addr port pids names; do
    owner=""
    if [ "$pids" != "-" ]; then
      pid="${pids%%,*}"
      owner="$(pm2_owner "$pid")"
    fi
    printf '%-22s %-6s %-28s %s\n' "$addr" "$port" "$names" "${owner:--}"
    if ! is_loopback "$addr" && [[ "$public" != *" $port "* ]]; then
      warn "Port $port ($names) lauscht öffentlich auf $addr"
    fi
  done < <(listeners | sort -t' ' -k2,2n)
}

if [ "$SCAN" = 1 ]; then scan_host; fi
if [ -n "$INSTANCE_FILE" ]; then check_instance; fi

if [ "$ERRORS" -gt 0 ]; then
  echo "[ports] $ERRORS Konflikt(e), Abbruch" >&2
  exit 1
fi
if [ "$STRICT" = 1 ] && [ "$WARNINGS" -gt 0 ]; then
  echo "[ports] $WARNINGS Warnung(en) mit --strict" >&2
  exit 1
fi
if [ "$WARNINGS" -gt 0 ]; then veit_log "ok, $WARNINGS Warnung(en)"; else veit_log "ok"; fi
