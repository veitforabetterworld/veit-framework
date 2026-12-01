#!/bin/bash
# Host-Check für die veit-Server. Installation: scripts/ops/install-host-health-check.sh, Doku: docs/ops.md.
# Prüft Plattenplatz, pm2-Prozesse (Status, Neustartschleifen), HTTP-Health-URLs (lokal und die
# öffentlichen Domains des jeweils anderen Hosts), Backups und optional die USV (NUT).
# Meldet nur Zustandswechsel (neu kaputt, wieder gut) und wiederholt offene Probleme alle REPEAT_HOURS.
# Am Ende jedes Laufs: Heartbeat an HEARTBEAT_URL (Totmann, z. B. healthchecks.io). Bleibt er aus,
# ist der Host oder der Check selbst ausgefallen.
#
# Konfiguration: /etc/veit/health.env (Beispiel: host-health-check.env.example, Doku: docs/ops.md)
# Ausgabe: immer ins Journal (logger -t veit-health), zusätzlich an ALERT_WEBHOOK_URL, wenn gesetzt.
#
# Weitere Aufrufe:
#   veit-host-health-check --notify TITEL TEXT [problem|ok|info|dringend]   nur Benachrichtigung senden (z. B. USV)
#   veit-host-health-check --test                                         Testnachricht und Test-Heartbeat
set -uo pipefail

CONF="${VEIT_HEALTH_CONF:-/etc/veit/health.env}"
# shellcheck disable=SC1090
[ -f "$CONF" ] && . "$CONF"

HOST_LABEL="${HOST_LABEL:-$(hostname)}"
DISK_PATHS="${DISK_PATHS:-/}"
DISK_WARN_PCT="${DISK_WARN_PCT:-85}"
DISK_MIN_FREE_MB="${DISK_MIN_FREE_MB:-1024}"
PM2_MAX_RESTARTS="${PM2_MAX_RESTARTS:-5}"      # mehr Neustarts seit dem letzten Lauf = Schleife
HEALTH_URLS="${HEALTH_URLS:-}"                  # Leerzeichen-getrennt, je Eintrag "url" oder "url|Suchtext"
HEALTH_FAIL_AFTER="${HEALTH_FAIL_AFTER:-1}"     # erst nach so vielen Fehlversuchen in Folge melden
EXTERNAL_CHECKS="${EXTERNAL_CHECKS:-}"          # öffentliche URLs (meist die des anderen Hosts), Format wie HEALTH_URLS
EXTERNAL_FAIL_AFTER="${EXTERNAL_FAIL_AFTER:-2}" # 2 = 10 Minuten, überbrückt kurze DynDNS-Wechsel
HTTP_TIMEOUT="${HTTP_TIMEOUT:-10}"
BACKUP_NAMES="${BACKUP_NAMES:-}"                # veit-backup-Namen, z. B. "vps-to-pi"; Alarm nach BACKUP_MAX_AGE_HOURS (26)
UPS_NAME="${UPS_NAME:-}"                        # z. B. "usv@localhost" (NUT); leer = keine USV-Prüfung
ALERT_WEBHOOK_URL="${ALERT_WEBHOOK_URL:-}"      # ntfy-Topic-URL oder beliebiger Webhook
ALERT_KIND="${ALERT_KIND:-auto}"                # auto | ntfy | json | text  (auto: ntfy, wenn die URL "ntfy" enthält, sonst text)
ALERT_NTFY_TOKEN="${ALERT_NTFY_TOKEN:-}"        # nur für geschützte ntfy-Topics (Zugriffstoken)
HEARTBEAT_URL="${HEARTBEAT_URL:-}"              # z. B. https://hc-ping.com/<uuid>; leer = kein Heartbeat
HEARTBEAT_FAIL_ON_PROBLEM="${HEARTBEAT_FAIL_ON_PROBLEM:-0}"  # 1 = bei offenen Problemen <url>/fail pingen
REPEAT_HOURS="${REPEAT_HOURS:-6}"
STATE_DIR="${STATE_DIR_HEALTH:-/var/lib/veit-health}"
DRY_RUN="${DRY_RUN:-0}"

# Benachrichtigung. Stufe: problem | ok | info | dringend
notify() {
  local title="$1" body="$2" level="${3:-problem}" kind="$ALERT_KIND" prio tags
  logger -t veit-health "$title: $body"
  [ "$DRY_RUN" = 1 ] && { echo "[DRY] $title: $body"; return 0; }
  [ -z "$ALERT_WEBHOOK_URL" ] && return 0
  if [ "$kind" = auto ]; then
    case "$ALERT_WEBHOOK_URL" in *ntfy*) kind=ntfy ;; *) kind=text ;; esac
  fi
  case "$level" in
    dringend) prio=5; tags=rotating_light ;;
    problem)  prio=4; tags=warning ;;
    ok)       prio=3; tags=white_check_mark ;;
    *)        prio=3; tags=information_source ;;
  esac
  local -a args=(-fsS --max-time 10 --retry 2 -o /dev/null)
  case "$kind" in
    ntfy)
      # Titel nur ASCII (HTTP-Header); Emoji kommen über Tags, Umlaute stehen im Text
      args+=(-H "Title: $(printf '%s' "$title" | LC_ALL=C tr -cd '\40-\176' | sed 's/^ *//')" -H "Priority: $prio" -H "Tags: $tags"
             -H "Content-Type: text/plain; charset=utf-8")
      [ -n "$ALERT_NTFY_TOKEN" ] && args+=(-H "Authorization: Bearer $ALERT_NTFY_TOKEN")
      args+=(--data-binary "$body") ;;
    json)
      args+=(-H "Content-Type: application/json"
             --data-binary "{\"title\":\"$(json_esc "$title")\",\"message\":\"$(json_esc "$body")\",\"host\":\"$(json_esc "$HOST_LABEL")\",\"level\":\"$level\"}") ;;
    *)
      args+=(-H "Title: $title" -H "Content-Type: text/plain; charset=utf-8" --data-binary "$body") ;;
  esac
  curl "${args[@]}" "$ALERT_WEBHOOK_URL" 2>/dev/null || logger -t veit-health "Webhook fehlgeschlagen ($kind)"
}

json_esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g' | awk 'NR>1 {printf "\\n"} {printf "%s", $0}'; }

heartbeat() {
  local url="$1" body="$2"
  [ -z "$url" ] && return 0
  [ "$DRY_RUN" = 1 ] && { echo "[DRY] Heartbeat $url"; return 0; }
  curl -fsS --max-time 10 --retry 3 -o /dev/null --data-binary "$body" "$url" 2>/dev/null \
    || logger -t veit-health "Heartbeat fehlgeschlagen"
}

case "${1:-}" in
  --notify)
    notify "${2:?Titel fehlt}" "${3:-}" "${4:-info}"; exit 0 ;;
  --test)
    notify "Test $HOST_LABEL" "Testnachricht von veit-host-health-check ($(date '+%d.%m.%Y %H:%M'))" info
    heartbeat "$HEARTBEAT_URL" "Test von $HOST_LABEL"
    echo "Testnachricht und Heartbeat gesendet (Fehler stehen in journalctl -t veit-health)"; exit 0 ;;
esac

mkdir -p "$STATE_DIR"
problems=()

# Plattenplatz
for p in $DISK_PATHS; do
  read -r pct avail_kb < <(df -P "$p" | awk 'NR==2 {gsub("%","",$5); print $5, $4}')
  avail_mb=$((avail_kb / 1024))
  if [ "$pct" -ge "$DISK_WARN_PCT" ] || [ "$avail_mb" -lt "$DISK_MIN_FREE_MB" ]; then
    problems+=("disk:$p|Platte $p zu ${pct} % belegt, ${avail_mb} MB frei")
  fi
done

# pm2 (alle Benutzer, unter denen pm2 läuft, hier: der aufrufende)
if command -v pm2 >/dev/null 2>&1; then
  jlist="$(pm2 jlist 2>/dev/null || echo '[]')"
  while IFS='|' read -r name status restarts; do
    [ -z "$name" ] && continue
    prev_file="$STATE_DIR/pm2-$name.restarts"
    prev="$(cat "$prev_file" 2>/dev/null || echo "$restarts")"
    echo "$restarts" > "$prev_file"
    if [ "$status" != "online" ]; then
      problems+=("pm2:$name:status|pm2-Prozess $name ist $status")
    fi
    delta=$((restarts - prev))
    if [ "$delta" -gt "$PM2_MAX_RESTARTS" ]; then
      problems+=("pm2:$name:restarts|pm2-Prozess $name: $delta Neustarts seit dem letzten Check (gesamt $restarts)")
    fi
  done < <(printf '%s' "$jlist" | node -e '
    let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
      let a = []; try { a = JSON.parse(s); } catch {}
      for (const p of a) console.log([p.name, p.pm2_env?.status, p.pm2_env?.restart_time ?? 0].join("|"));
    });')
fi

# HTTP: Eintrag "url" oder "url|Suchtext". Ohne Suchtext zählt jeder Status 200–399, mit Suchtext
# zusätzlich, dass der Text in der Antwort steht (wichtig bei SPAs, die für jeden Pfad 200 liefern).
# Gibt "ok" oder die Fehlerbeschreibung aus.
http_check() {
  local url="${1%%|*}" want="" out code rc
  [[ "$1" == *"|"* ]] && want="${1#*|}"
  # Bei nicht erreichbarem Ziel schreibt curl selbst "000" und endet mit Fehler; kein zweites "000" anhängen.
  out="$(curl -sS --max-time "$HTTP_TIMEOUT" --max-filesize 2000000 -w '\n%{http_code}' "$url" 2>/dev/null)"
  rc=$?
  code="${out##*$'\n'}"
  [[ "$code" =~ ^[0-9]{3}$ ]] || code=000
  if [ "$code" = 000 ]; then
    echo "nicht erreichbar (HTTP 000, curl-Fehler $rc)"
  elif [ "$code" -lt 200 ] || [ "$code" -ge 400 ]; then
    echo "antwortet mit HTTP $code"
  elif [ -n "$want" ] && [[ "${out%$'\n'*}" != *"$want"* ]]; then
    echo "HTTP $code, aber ohne „$want“ in der Antwort"
  else
    echo ok
  fi
}

# Zählt Fehlversuche je Prüfung; meldet erst ab der Schwelle (gegen Fehlalarme durch kurze Aussetzer)
check_urls() {
  local label="$1" after="$2"; shift 2
  local entry res f n key_prefix=http:
  [ "$label" = Extern ] && key_prefix=extern:
  for entry in "$@"; do
    res="$(http_check "$entry")"
    f="$STATE_DIR/http-$(printf '%s %s' "$label" "$entry" | md5sum | cut -c1-16).fails"
    if [ "$res" = ok ]; then
      rm -f "$f"
    else
      n=$(( $(cat "$f" 2>/dev/null || echo 0) + 1 ))
      echo "$n" > "$f"
      [ "$n" -ge "$after" ] && problems+=("$key_prefix${entry%%|*}|$label ${entry%%|*} $res")
    fi
  done
}
set -f   # Einträge nur an Leerzeichen trennen, keine Dateinamen-Erweiterung (Suchtexte dürfen * ? [ enthalten)
# shellcheck disable=SC2086
check_urls Health "$HEALTH_FAIL_AFTER" $HEALTH_URLS
# shellcheck disable=SC2086
check_urls Extern "$EXTERNAL_FAIL_AFTER" $EXTERNAL_CHECKS
set +f

# Backups (veit-backup): letzter Erfolg zu alt oder Restore-Test fehlgeschlagen
for b in ${BACKUP_NAMES:-}; do
  bdir="${BACKUP_STATE_DIR:-/var/lib/veit-backup}"
  last="$(cat "$bdir/$b.last-success" 2>/dev/null || echo 0)"
  age_h=$(( ($(date +%s) - last) / 3600 ))
  if [ "$age_h" -ge "${BACKUP_MAX_AGE_HOURS:-26}" ]; then
    problems+=("backup:$b|Backup $b: letzter Erfolg vor ${age_h} h (journalctl -t veit-backup)")
  fi
  [ -f "$bdir/$b.restore-test-failed" ] && problems+=("backup:$b:restore|Restore-Test $b fehlgeschlagen (journalctl -t veit-backup)")
done

# USV (NUT): Netzbetrieb, Akku, Verbindung. Die sofortige Meldung bei Netzausfall kommt von upsmon
# (veit-ups-notify); hier geht es um Wiederholung, Entwarnung und Zustände, die upsmon nicht meldet.
if [ -n "$UPS_NAME" ] && command -v upsc >/dev/null 2>&1; then
  ups_status="$(upsc "$UPS_NAME" ups.status 2>/dev/null || true)"
  charge="$(upsc "$UPS_NAME" battery.charge 2>/dev/null || echo '?')"
  if [ -z "$ups_status" ]; then
    problems+=("ups:comm|USV $UPS_NAME nicht erreichbar (upsc, nut-server, Kabel prüfen)")
  else
    [[ " $ups_status " == *" OB "* ]] && problems+=("ups:onbatt|Stromausfall: USV läuft auf Akku (Ladung ${charge} %)")
    [[ " $ups_status " == *" LB "* ]] && problems+=("ups:lowbatt|USV-Akku fast leer (${charge} %), Herunterfahren steht bevor")
    [[ " $ups_status " == *" RB "* ]] && problems+=("ups:replbatt|USV meldet: Akku tauschen")
  fi
fi

now=$(date +%s)
active_file="$STATE_DIR/active"
touch "$active_file"
declare -A seen=()

for entry in "${problems[@]}"; do
  key="${entry%%|*}"; msg="${entry#*|}"; seen["$key"]=1
  last="$(awk -F'\t' -v k="$key" '$1==k {print $2}' "$active_file")"
  if [ -z "$last" ] || [ $((now - last)) -ge $((REPEAT_HOURS * 3600)) ]; then
    notify "⚠ $HOST_LABEL" "$msg" problem
    awk -F'\t' -v k="$key" '$1!=k' "$active_file" > "$active_file.tmp"; printf '%s\t%s\n' "$key" "$now" >> "$active_file.tmp"; mv "$active_file.tmp" "$active_file"
  fi
done

# Lesbarer Name eines Schlüssels aus $active_file für die Entwarnung. Die Schlüssel selbst bleiben, wie sie sind
# (Zustand aus früheren Läufen); vorher stand hier der rohe Schlüssel, bei URLs also "http:http://...".
key_label() {
  local k="$1" rest
  case "$k" in
    http:*)   echo "Health ${k#http:}" ;;
    extern:*) echo "Extern ${k#extern:}" ;;
    disk:*)   echo "Platte ${k#disk:}" ;;
    pm2:*:status)   rest="${k#pm2:}"; echo "pm2-Prozess ${rest%:status} (Status)" ;;
    pm2:*:restarts) rest="${k#pm2:}"; echo "pm2-Prozess ${rest%:restarts} (Neustarts)" ;;
    backup:*:restore) rest="${k#backup:}"; echo "Restore-Test ${rest%:restore}" ;;
    backup:*) echo "Backup ${k#backup:}" ;;
    ups:comm)     echo "USV $UPS_NAME erreichbar" ;;
    ups:onbatt)   echo "Strom wieder da, USV am Netz" ;;
    ups:lowbatt)  echo "USV-Akku nicht mehr fast leer" ;;
    ups:replbatt) echo "USV meldet keinen Akkutausch mehr" ;;
    *) echo "$k" ;;
  esac
}

# Erledigte Probleme melden und austragen
while IFS=$'\t' read -r key _; do
  [ -z "$key" ] && continue
  if [ -z "${seen[$key]:-}" ]; then
    notify "✓ $HOST_LABEL" "wieder in Ordnung: $(key_label "$key")" ok
    awk -F'\t' -v k="$key" '$1!=k' "$active_file" > "$active_file.tmp"; mv "$active_file.tmp" "$active_file"
  fi
done < "$active_file"

# Heartbeat (Totmann): kommt nur an, wenn der Lauf bis hierher gekommen ist
summary="$HOST_LABEL: ${#problems[@]} offene Probleme"
for entry in "${problems[@]}"; do summary+=$'\n'"- ${entry#*|}"; done
if [ "${#problems[@]}" -gt 0 ] && [ "$HEARTBEAT_FAIL_ON_PROBLEM" = 1 ]; then
  heartbeat "${HEARTBEAT_URL:+${HEARTBEAT_URL%/}/fail}" "$summary"
else
  heartbeat "$HEARTBEAT_URL" "$summary"
fi

[ "${#problems[@]}" -eq 0 ] && logger -t veit-health "ok" || true
exit 0
