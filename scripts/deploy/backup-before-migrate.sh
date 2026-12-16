#!/bin/bash
# Full backup before a deploy migrates the database. Every host's runtime reload (and release.sh) calls it right
# before its migrations; a failed or unreadable backup aborts the deploy, so nothing is migrated without a restorable
# copy.
#
#   bash veit-framework/scripts/deploy/backup-before-migrate.sh \
#     --name plenivo --database-url "$DATABASE_URL" [--include apps/api/.env ...] [--dir DIR] [--keep N] \
#     [--max-age-days D] \
#     [--state-dir /srv/veit/plenivo-prod] [--no-database] [--dry-run]
#
# Writes DIR/<name>-<timestamp>/ (default DIR /var/backups/veit/<name>, outside the rsynced repo so a
# `rsync --delete` never removes it) with:
#   db.dump      pg_dump custom format of the whole database, checked with pg_restore --list
#   state.tar.gz the --include files (env and config files holding the keys: without them the encrypted
#                values in the dump cannot be read); with --state-dir also STATE_DIR/env
#   keys.tar.gz  STATE_DIR/keys (--state-dir), a file of its own so an offsite copy can keep it apart from the dump
#   storage/     STATE_DIR/storage (--state-dir): uploads, WhatsApp sessions. Snapshot with rsync --link-dest on the
#                previous backup, so unchanged files take no extra space
#   MANIFEST     commit, time, sizes and sha256 sums
# --no-database for instances without a database. --dry-run checks arguments and tools and prints what it would save.
# Keeps the newest N backups (default 10) and removes backups older than --max-age-days (default 30, the uniform
# retention of @veit/db VEIT_RETENTION_DAYS.backups); the newest backup always stays. Hosts also prune daily via
# scripts/ops/prune-retention.sh. Restore: see veit-framework/docs/deploy-backup.md.
set -euo pipefail

NAME=""
DATABASE_URL_ARG=""
DIR=""
KEEP=10
MAX_AGE_DAYS="${VEIT_BACKUP_MAX_AGE_DAYS:-30}"
INCLUDES=()
STATE_DIR_ARG=""
NO_DATABASE=0
DRY_RUN=0
while [ $# -gt 0 ]; do
  case "$1" in
    --name) NAME="$2"; shift 2 ;;
    --database-url) DATABASE_URL_ARG="$2"; shift 2 ;;
    --dir) DIR="$2"; shift 2 ;;
    --keep) KEEP="$2"; shift 2 ;;
    --max-age-days) MAX_AGE_DAYS="$2"; shift 2 ;;
    --include) INCLUDES+=("$2"); shift 2 ;;
    --state-dir) STATE_DIR_ARG="$2"; shift 2 ;;
    --no-database) NO_DATABASE=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    *) echo "backup-before-migrate: unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done

[[ "$NAME" =~ ^[a-z0-9-]+$ ]] || { echo "backup-before-migrate: --name fehlt oder ist ungültig" >&2; exit 2; }
[ "$NO_DATABASE" = 1 ] || [ -n "$DATABASE_URL_ARG" ] || { echo "backup-before-migrate: --database-url fehlt" >&2; exit 2; }
[[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || { echo "backup-before-migrate: --keep muss >= 1 sein" >&2; exit 2; }
[[ "$MAX_AGE_DAYS" =~ ^[1-9][0-9]*$ ]] || { echo "backup-before-migrate: --max-age-days muss >= 1 sein" >&2; exit 2; }
if [ -n "$STATE_DIR_ARG" ]; then
  [[ "$STATE_DIR_ARG" == /* ]] || { echo "backup-before-migrate: --state-dir muss absolut sein" >&2; exit 2; }
  [ -d "$STATE_DIR_ARG" ] || { echo "backup-before-migrate: --state-dir $STATE_DIR_ARG fehlt" >&2; exit 1; }
  INCLUDES+=("$STATE_DIR_ARG/env")
fi
TOOLS=(tar sha256sum)
[ "$NO_DATABASE" = 1 ] || TOOLS+=(pg_dump pg_restore)
[ -z "$STATE_DIR_ARG" ] || TOOLS+=(rsync)
for tool in "${TOOLS[@]}"; do
  command -v "$tool" >/dev/null 2>&1 || { echo "backup-before-migrate: $tool fehlt" >&2; exit 1; }
done

DIR="${DIR:-/var/backups/veit/$NAME}"
log() { echo "[backup:$NAME] $*"; }

if [ "$DRY_RUN" = 1 ]; then
  log "Trockenlauf, Ziel $DIR/$NAME-<zeitstempel>"
  [ "$NO_DATABASE" = 1 ] || log "  db.dump (pg_dump -Fc)"
  for f in "${INCLUDES[@]}"; do
    if [ -e "$f" ]; then log "  state.tar.gz <- $f"; else log "  nicht vorhanden, würde übersprungen: $f"; fi
  done
  if [ -n "$STATE_DIR_ARG" ]; then
    [ ! -d "$STATE_DIR_ARG/keys" ] || log "  keys.tar.gz <- $STATE_DIR_ARG/keys"
    [ ! -d "$STATE_DIR_ARG/storage" ] || log "  storage/ <- $STATE_DIR_ARG/storage ($(du -sh "$STATE_DIR_ARG/storage" | cut -f1))"
  fi
  log "  behalten: die neuesten $KEEP, höchstens $MAX_AGE_DAYS Tage alt (die neueste immer)"
  exit 0
fi

umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"

STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$DIR/$NAME-$STAMP"
# Two deploys within one second must not end up in the same folder.
n=2
while [ -e "$TARGET" ]; do TARGET="$DIR/$NAME-$STAMP-$n"; n=$((n + 1)); done
PARTIAL="$TARGET.partial"
rm -rf "$PARTIAL"
mkdir "$PARTIAL"
trap 'rm -rf "$PARTIAL"' EXIT

if [ "$NO_DATABASE" = 0 ]; then
  log "pg_dump -> $TARGET/db.dump"
  pg_dump -Fc --no-owner --dbname="$DATABASE_URL_ARG" -f "$PARTIAL/db.dump"
  # Readable dump; a fresh install has no tables yet, so an empty table list is fine.
  pg_restore --list "$PARTIAL/db.dump" >/dev/null
fi

PRESENT=()
for f in "${INCLUDES[@]}"; do
  if [ -e "$f" ]; then PRESENT+=("$f"); else log "nicht vorhanden, übersprungen: $f"; fi
done
if [ "${#PRESENT[@]}" -gt 0 ]; then
  log "Dateien -> state.tar.gz (${PRESENT[*]})"
  tar -czf "$PARTIAL/state.tar.gz" -- "${PRESENT[@]}"
  tar -tzf "$PARTIAL/state.tar.gz" >/dev/null
fi

if [ -n "$STATE_DIR_ARG" ]; then
  if [ -d "$STATE_DIR_ARG/keys" ]; then
    log "Schlüssel -> keys.tar.gz"
    tar -czf "$PARTIAL/keys.tar.gz" -C "$STATE_DIR_ARG" keys
    tar -tzf "$PARTIAL/keys.tar.gz" >/dev/null
  else
    log "kein $STATE_DIR_ARG/keys, übersprungen"
  fi
  if [ -d "$STATE_DIR_ARG/storage" ]; then
    # Hard links to the newest complete backup with a storage snapshot: unchanged files take no extra space.
    PREV="$(find "$DIR" -mindepth 2 -maxdepth 2 -type d -name storage -path "$DIR/$NAME-*" ! -path '*.partial/*' 2>/dev/null \
      | sort -r | head -n 1)"
    LINK=()
    [ -z "$PREV" ] || LINK=(--link-dest="$PREV")
    log "Dateien -> storage/${PREV:+ (unveränderte als Hardlink auf $(basename "$(dirname "$PREV")"))}"
    rsync -a --delete "${LINK[@]}" "$STATE_DIR_ARG/storage/" "$PARTIAL/storage/"
  else
    log "kein $STATE_DIR_ARG/storage, übersprungen"
  fi
fi

{
  echo "name: $NAME"
  echo "created: $(date -Is)"
  echo "commit: ${DEPLOY_COMMIT:-unknown}"
  echo "host: $(hostname)"
  [ "$NO_DATABASE" = 1 ] || echo "pg_dump: $(pg_dump --version)"
  (cd "$PARTIAL" && for f in db.dump state.tar.gz keys.tar.gz; do
    [ ! -f "$f" ] || echo "$(sha256sum "$f" | cut -d' ' -f1)  $(du -h "$f" | cut -f1)  $f"
  done
  [ ! -d storage ] || echo "storage/  $(find storage -type f | wc -l) Dateien  $(du -sh storage | cut -f1)")
} >"$PARTIAL/MANIFEST"

mv "$PARTIAL" "$TARGET"
trap - EXIT
log "fertig: $TARGET ($(du -sh "$TARGET" | cut -f1))"
# For release.sh: the path of this backup.
[ -z "${VEIT_BACKUP_PATH_FILE:-}" ] || echo "$TARGET" >"$VEIT_BACKUP_PATH_FILE"

# Newest first; only complete backups of this name count.
mapfile -t OLD < <(find "$DIR" -mindepth 1 -maxdepth 1 -type d -name "$NAME-*" ! -name '*.partial' -printf '%f\n' \
  | sort -r | tail -n +"$((KEEP + 1))")
for d in "${OLD[@]}"; do
  rm -rf "${DIR:?}/$d"
  log "altes Backup entfernt: $d"
done
# Höchstalter (Datenschutz): alles älter als MAX_AGE_DAYS, außer der neuesten Sicherung.
mapfile -t AGED < <(find "$DIR" -mindepth 1 -maxdepth 1 -type d -name "$NAME-*" ! -name '*.partial' \
  ! -name "$(basename "$TARGET")" -mtime +"$((MAX_AGE_DAYS - 1))" -printf '%f\n')
for d in "${AGED[@]}"; do
  rm -rf "${DIR:?}/$d"
  log "Backup älter als $MAX_AGE_DAYS Tage entfernt: $d"
done
