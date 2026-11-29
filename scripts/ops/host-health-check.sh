#!/bin/bash
# Host-Check für die veit-Server. Installation: scripts/ops/install-host-health-check.sh, Doku: docs/ops.md.
# Prüft Plattenplatz, pm2-Prozesse (Status, Neustartschleifen), optional HTTP-Health-URLs und Backups.
# Meldet nur Zustandswechsel (neu kaputt, wieder gut) und wiederholt offene Probleme alle REPEAT_HOURS.
#
# Konfiguration: /etc/veit/health.env (Beispiel: scripts/ops/host-health-check.env.example)
# Trockenlauf: DRY_RUN=1 (meldet nur auf stdout und ins Journal, kein Webhook).
# Ausgabe: immer ins Journal (logger -t veit-health), zusätzlich an ALERT_WEBHOOK_URL, wenn gesetzt.
set -uo pipefail

CONF="${VEIT_HEALTH_CONF:-/etc/veit/health.env}"
[ -f "$CONF" ] && . "$CONF"

HOST_LABEL="${HOST_LABEL:-$(hostname)}"
DISK_PATHS="${DISK_PATHS:-/}"
DISK_WARN_PCT="${DISK_WARN_PCT:-85}"
DISK_MIN_FREE_MB="${DISK_MIN_FREE_MB:-1024}"
PM2_MAX_RESTARTS="${PM2_MAX_RESTARTS:-5}"      # mehr Neustarts seit dem letzten Lauf = Schleife
HEALTH_URLS="${HEALTH_URLS:-}"                  # Leerzeichen-getrennt
BACKUP_NAMES="${BACKUP_NAMES:-}"                # veit-backup-Namen, z. B. "vps-to-pi"; Alarm nach BACKUP_MAX_AGE_HOURS (26)
ALERT_WEBHOOK_URL="${ALERT_WEBHOOK_URL:-}"      # z. B. ntfy-Topic-URL oder Home-Assistant-Webhook
REPEAT_HOURS="${REPEAT_HOURS:-6}"
STATE_DIR="${STATE_DIR_HEALTH:-/var/lib/veit-health}"
DRY_RUN="${DRY_RUN:-0}"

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

# HTTP-Health
for u in $HEALTH_URLS; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$u" || echo 000)"
  if [ "$code" -lt 200 ] || [ "$code" -ge 400 ]; then
    problems+=("http:$u|Health $u antwortet mit $code")
  fi
done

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

notify() {
  local title="$1" body="$2"
  logger -t veit-health "$title: $body"
  [ "$DRY_RUN" = 1 ] && { echo "[DRY] $title: $body"; return; }
  [ -z "$ALERT_WEBHOOK_URL" ] && return
  curl -fsS --max-time 10 -H "Title: $title" -H "Content-Type: text/plain; charset=utf-8" \
    --data-binary "$body" "$ALERT_WEBHOOK_URL" >/dev/null 2>&1 || logger -t veit-health "Webhook fehlgeschlagen"
}

now=$(date +%s)
active_file="$STATE_DIR/active"
touch "$active_file"
declare -A seen=()

for entry in "${problems[@]}"; do
  key="${entry%%|*}"; msg="${entry#*|}"; seen["$key"]=1
  last="$(awk -F'\t' -v k="$key" '$1==k {print $2}' "$active_file")"
  if [ -z "$last" ] || [ $((now - last)) -ge $((REPEAT_HOURS * 3600)) ]; then
    notify "⚠ $HOST_LABEL" "$msg"
    grep -v -P "^\Q$key\E\t" "$active_file" > "$active_file.tmp"; printf '%s\t%s\n' "$key" "$now" >> "$active_file.tmp"; mv "$active_file.tmp" "$active_file"
  fi
done

# Erledigte Probleme melden und austragen
while IFS=$'\t' read -r key _; do
  [ -z "$key" ] && continue
  if [ -z "${seen[$key]:-}" ]; then
    notify "✓ $HOST_LABEL" "wieder in Ordnung: $key"
    grep -v -P "^\Q$key\E\t" "$active_file" > "$active_file.tmp"; mv "$active_file.tmp" "$active_file"
  fi
done < "$active_file"

[ "${#problems[@]}" -eq 0 ] && logger -t veit-health "ok" || true
exit 0
