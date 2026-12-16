#!/bin/bash
# Tägliche Löschfristen auf dem Host (Datenschutz, einheitlich mit @veit/db VEIT_RETENTION_DAYS):
#   - Sicherungen unter /var/backups/veit/<name>/<name>-<zeit>/ älter als BACKUP_DAYS (30), die neueste je Name bleibt
#   - einmalige Ordner unter /var/backups/veit (z. B. <name>-umzug, -umstellung, gruppen-rollout-<zeit>), in denen
#     seit BACKUP_DAYS nichts mehr geändert wurde: ganz entfernen
#   - Datei-Sicherungen der Apps unter /srv/veit/<instanz>/storage/*-backups/<zeit>/ (z. B. lampdesigner
#     preview-backups) älter als BACKUP_DAYS, die neueste je Ordner bleibt
#   - rotierte pm2-Logs älter als LOG_DAYS (30), falls logrotate sie nicht schon entfernt hat
# Installiert von install-log-retention.sh als systemd-Timer veit-retention. Probelauf: DRY_RUN=1 bash prune-retention.sh
set -euo pipefail
BACKUP_ROOT="${VEIT_BACKUP_ROOT:-/var/backups/veit}"
BACKUP_DAYS="${VEIT_BACKUP_MAX_AGE_DAYS:-30}"
LOG_DAYS="${VEIT_LOG_DAYS:-30}"
PM2_LOGS="${PM2_HOME:-/root/.pm2}/logs"
INSTANCES_ROOT="${VEIT_INSTANCES_ROOT:-/srv/veit}"
DRY_RUN="${DRY_RUN:-0}"

log() { echo "veit-retention: $*"; }
remove() {
  if [ "$DRY_RUN" = 1 ]; then log "würde entfernen: $1"; else rm -rf -- "$1"; log "entfernt: $1"; fi
}

if [ -d "$BACKUP_ROOT" ]; then
  for dir in "$BACKUP_ROOT"/*/; do
    [ -d "$dir" ] || continue
    name="$(basename "$dir")"
    newest="$(find "$dir" -mindepth 1 -maxdepth 1 -type d -name "$name-*" ! -name '*.partial' -printf '%f\n' | sort -r | head -n 1)"
    if [ -z "$newest" ]; then
      # Einmaliger Ordner (Umzug, Umstellung, Rollout): weg, wenn darin seit BACKUP_DAYS nichts geändert wurde.
      if [ -z "$(find "$dir" -newermt "-${BACKUP_DAYS} days" -print -quit)" ]; then remove "${dir%/}"; fi
      continue
    fi
    while IFS= read -r old; do
      [ -n "$old" ] && remove "$dir$old"
    done < <(find "$dir" -mindepth 1 -maxdepth 1 -type d -name "$name-*" ! -name "$newest" -mtime +"$((BACKUP_DAYS - 1))" -printf '%f\n')
  done
fi

# Konvention: storage/<art>-backups/<zeitstempel>/ ist eine Sicherung der App.
for dir in "$INSTANCES_ROOT"/*/storage/*-backups/; do
  [ -d "$dir" ] || continue
  newest="$(find "$dir" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r | head -n 1)"
  [ -n "$newest" ] || continue
  while IFS= read -r old; do
    [ -n "$old" ] && remove "$dir$old"
  done < <(find "$dir" -mindepth 1 -maxdepth 1 -type d ! -name "$newest" -mtime +"$((BACKUP_DAYS - 1))" -printf '%f\n')
done

if [ -d "$PM2_LOGS" ]; then
  while IFS= read -r f; do
    [ -n "$f" ] && remove "$f"
  done < <(find "$PM2_LOGS" -maxdepth 1 -type f \( -name '*.log.*' -o -name '*.gz' \) -mtime +"$((LOG_DAYS - 1))")
fi
log "fertig (Sicherungen ${BACKUP_DAYS} Tage, Logs ${LOG_DAYS} Tage)"
