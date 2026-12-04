#!/bin/bash
# Atomarer Deploy einer Instanz mit Rollback (pm2 + Release-Ordner). Doku: veit-framework/docs/deploy-release.md
#
#   release.sh --instance plenivo-prod --archive /tmp/plenivo-<sha>.tar.gz --commit <sha>
#   release.sh --instance plenivo-prod --source /pfad/zum/build --commit <sha>
#   release.sh --instance plenivo-prod --rollback [--to <commit>]
#   release.sh --instance plenivo-prod --status
#   release.sh --self-test
#
# Optionen: --instance-file DATEI (statt --instance), --conf deploy/release.conf, --dry-run (nichts ändern, nur prüfen
# und anzeigen), --skip-backup, --force (denselben Commit neu ausrollen).
#
# Ablauf:
#   1. Instanz-Datei /etc/veit/<instanz>/instance.env lesen und prüfen; Sperre je Instanz
#   2. Vorabprüfung: freier Platz (MIN_FREE_MB, Standard 1536), Ports frei oder von dieser Instanz (check-ports.sh)
#   3. Code nach STATE_DIR/releases/<commit> (nicht über den laufenden Stand), Projekt-Konfiguration lesen,
#      Pflichtvariablen, Pflichtdateien und Build-Artefakte prüfen
#   4. .npmrc für die Architektur des Hosts, pnpm install --frozen-lockfile, Zustand verlinken (storage, env)
#   5. Sicherung: Datenbank, STATE_DIR/env, keys/, storage/ (backup-before-migrate.sh), nur wenn eine Migration ansteht
#      (MIGRATE_CMD --check bei veit-db-migrate oder MIGRATE_CHECK_CMD); ohne Prüfung oder im Zweifel immer
#   6. Migration (MIGRATE_CMD)
#   7. Symlink current umschalten, pm2 startOrReload, Health-Check; scheitert er: Symlink zurück, pm2 neu laden
#   8. pm2 save, alte Releases aufräumen (KEEP_RELEASES, Standard 3), pnpm store prune
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VEIT_LOG_TAG="release"
# shellcheck source=lib/instance.sh
source "$HERE/lib/instance.sh"

INSTANCE_FILE=""
SOURCE_DIR=""
ARCHIVE=""
COMMIT=""
CONF_REL="deploy/release.conf"
DRY_RUN=0
SKIP_BACKUP=0
FORCE=0
MODE="deploy"
ROLLBACK_TO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --instance) INSTANCE_FILE="$(veit_instance_file "$2")"; shift 2 ;;
    --instance-file) INSTANCE_FILE="$2"; shift 2 ;;
    --source) SOURCE_DIR="$2"; shift 2 ;;
    --archive) ARCHIVE="$2"; shift 2 ;;
    --commit) COMMIT="$2"; shift 2 ;;
    --conf) CONF_REL="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --skip-backup) SKIP_BACKUP=1; shift ;;
    --force) FORCE=1; shift ;;
    --rollback) MODE="rollback"; shift ;;
    --to) ROLLBACK_TO="$2"; shift 2 ;;
    --status) MODE="status"; shift ;;
    --self-test) exec bash "$HERE/test/release-selftest.sh" ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    *) echo "release: unbekanntes Argument $1" >&2; exit 2 ;;
  esac
done
[ -n "$INSTANCE_FILE" ] || { echo "release: --instance oder --instance-file angeben" >&2; exit 2; }

# ---------------------------------------------------------------------------------------------------------------------
# Hilfen

step() { echo; veit_log "== $*"; }

# pm2 mit sauberer Umgebung: sonst übernimmt pm2 die Variablen dieser Shell (DATABASE_URL usw.) in die Prozess-Env
# und in dump.pm2. Die Apps lesen ihre Geheimnisse selbst per --env-file (ecosystem.cjs).
pm2_cmd() {
  local commit="$1"; shift
  local keep=(PATH="$PATH" HOME="${HOME:-/root}")
  [ -z "${PM2_HOME:-}" ] || keep+=(PM2_HOME="$PM2_HOME")
  env -i "${keep[@]}" VEIT_INSTANCE_FILE="$VEIT_INSTANCE_FILE" DEPLOY_COMMIT="$commit" pm2 "$@"
}

# Führt einen Befehl im Release-Ordner mit der App-Umgebung aus (Instanz-Datei hat Vorrang vor STATE_DIR/env).
with_app_env() {
  (
    [ ! -f "$STATE_DIR/env" ] || veit_load_env_file --keep "$STATE_DIR/env"
    cd "$RELEASE_DIR"
    "$@"
  )
}

# pm2-Prozesse dieser Instanz: "name status restarts" je Zeile. Prozesse längerer Instanzen mit demselben Anfang
# (plenivo-dev-* neben plenivo) zählen nicht mit (veit_instance_shadow_prefixes).
instance_processes() {
  { pm2 jlist 2>/dev/null || echo '[]'; } | node -e '
    const prefix = process.argv[1] + "-";
    const shadow = (process.argv[2] || "").split("\n").filter(Boolean);
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      let a = []; try { a = JSON.parse(s.slice(s.indexOf("["))); } catch {}
      for (const p of a) {
        if (!p.name.startsWith(prefix) || shadow.some((o) => p.name.startsWith(o))) continue;
        console.log(p.name, p.pm2_env?.status, p.pm2_env?.restart_time ?? 0);
      }
    });' "$INSTANCE" "$(veit_instance_shadow_prefixes "$INSTANCE")"
}

current_commit() {
  local target
  target="$(readlink "$STATE_DIR/current" 2>/dev/null || true)"
  [ -n "$target" ] && basename "$target"
  return 0
}

# Aktivierte Releases, neueste zuerst (aus releases.log), nur vorhandene und vollständige.
activated_releases() {
  [ -f "$STATE_DIR/releases.log" ] || return 0
  awk '$3 == "aktiv" {print $2}' "$STATE_DIR/releases.log" | tac | awk '!seen[$0]++' | while read -r c; do
    if [ -d "$STATE_DIR/releases/$c" ] && [ ! -e "$STATE_DIR/releases/$c/.veit-incomplete" ]; then echo "$c"; fi
  done
}

# Prüfbefehl "steht eine Migration an?" (Exit 0 = nein, 3 = ja, sonst unklar). MIGRATE_CHECK_CMD aus release.conf
# hat Vorrang (leer gesetzt = keine Prüfung, immer sichern); sonst bei veit-db-migrate (cli-migrate.js) MIGRATE_CMD mit
# --check. Zusammengesetzte Befehle (; | & Umleitung, Ersetzung, mehrere Zeilen) bekommen kein --check angehängt.
migrate_check_cmd() {
  if [ -n "${MIGRATE_CHECK_CMD+x}" ]; then printf '%s' "$MIGRATE_CHECK_CMD"; return 0; fi
  local cmd="${MIGRATE_CMD:-}"
  case "$cmd" in
    *[\;\|\&\<\>\`]*|*'$('*|*$'\n'*) return 0 ;;
    *cli-migrate.js*|*veit-db-migrate*) printf '%s --check' "$cmd" ;;
  esac
  return 0
}

# Entscheidet, ob vor der Migration gesichert wird, und setzt BACKUP_REASON. Rückgabe 0 = sichern, 1 = überspringen.
# Ohne Prüfbefehl oder wenn die Prüfung scheitert, wird gesichert (abwärtskompatibel).
backup_needed() {
  BACKUP_REASON=""
  if [ "${BACKUP_ALWAYS:-0}" = 1 ]; then BACKUP_REASON="BACKUP_ALWAYS=1"; return 0; fi
  if [ -z "${MIGRATE_CMD:-}" ]; then BACKUP_REASON="kein MIGRATE_CMD (Hooks können migrieren)"; return 0; fi
  local cmd out rc=0
  cmd="$(migrate_check_cmd)"
  if [ -z "$cmd" ]; then BACKUP_REASON="keine Prüfung für MIGRATE_CMD (MIGRATE_CHECK_CMD)"; return 0; fi
  veit_log "Prüfung auf offene Migrationen: $cmd"
  out="$(mktemp)"
  with_app_env bash -c "$cmd" >"$out" 2>&1 || rc=$?
  sed 's/^/  /' "$out"
  rm -f "$out"
  case "$rc" in
    0) BACKUP_REASON="keine offene Migration"; return 1 ;;
    3) BACKUP_REASON="Migration offen"; return 0 ;;
    *) BACKUP_REASON="Prüfung unklar (Exit $rc)"; return 0 ;;
  esac
}

log_release() { echo "$(date -Is) $1 $2" >>"$STATE_DIR/releases.log"; }

switch_current() {
  local commit="$1"
  ln -sfn "releases/$commit" "$STATE_DIR/.current.tmp"
  mv -Tf "$STATE_DIR/.current.tmp" "$STATE_DIR/current"
}

# Web-Root: Symlink auf current/<WEB_DIST> (folgt jedem Umschalten) oder Kopie (WEB_MODE=copy).
publish_web() {
  local release_dir="$1"
  [ -n "${WEB_DIST:-}" ] && [ -n "${WEB_ROOT:-}" ] || return 0
  if [ "${WEB_MODE:-link}" = "copy" ]; then
    mkdir -p "$WEB_ROOT"
    if command -v rsync >/dev/null 2>&1; then rsync -a --delete "$release_dir/$WEB_DIST/" "$WEB_ROOT/"
    else find "$WEB_ROOT" -mindepth 1 -delete && cp -a "$release_dir/$WEB_DIST/." "$WEB_ROOT/"; fi
  else
    local want="$STATE_DIR/current/$WEB_DIST"
    if [ "$(readlink "$WEB_ROOT" 2>/dev/null || true)" != "$want" ]; then
      mkdir -p "$(dirname "$WEB_ROOT")"
      ln -sfn "$want" "$WEB_ROOT"
      veit_log "WEB_ROOT $WEB_ROOT -> $want"
    fi
  fi
}

# Gleichnamige pm2-Prozesse aus der Zeit vor release.sh (Arbeitsverzeichnis außerhalb von STATE_DIR, z. B.
# /root/<app>) ersetzt `pm2 startOrReload` nicht: pm2 lädt sie nur neu, mit altem Skript und altem Pfad. Sie werden
# vor dem ersten Start aus dem Release gelöscht (kurze Lücke, nur beim ersten Release einer umgestellten Instanz).
# Prozesse längerer Instanzen mit demselben Anfang (plenivo-dev-* neben plenivo) gehören nicht dazu und bleiben.
remove_legacy_processes() {
  local name cwd
  while read -r name cwd; do
    [ -n "$name" ] || continue
    veit_warn "pm2: $name läuft aus $cwd (Altbestand vor release.sh), wird gelöscht und aus dem Release neu gestartet"
    pm2 delete "$name" >/dev/null 2>&1 || true
  done < <({ pm2 jlist 2>/dev/null || echo '[]'; } | node -e '
    const prefix = process.argv[1] + "-";
    const state = process.argv[2].replace(/\/+$/, "") + "/";
    const shadow = (process.argv[3] || "").split("\n").filter(Boolean);
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      let a = []; try { a = JSON.parse(s.slice(s.indexOf("["))); } catch {}
      for (const p of a) {
        if (!p.name.startsWith(prefix) || shadow.some((o) => p.name.startsWith(o))) continue;
        const cwd = String(p.pm2_env?.pm_cwd ?? p.pm2_env?.cwd ?? "");
        if (cwd && !cwd.startsWith(state)) console.log(p.name, cwd);
      }
    });' "$INSTANCE" "$STATE_DIR" "$(veit_instance_shadow_prefixes "$INSTANCE")")
}

reload_pm2() {
  local commit="$1"
  local eco="$STATE_DIR/current/${ECOSYSTEM:-deploy/ecosystem.config.cjs}"
  [ -f "$eco" ] || veit_die "pm2-Ökosystem fehlt: $eco"
  remove_legacy_processes
  pm2_cmd "$commit" startOrReload "$eco" --update-env
}

# Wartet, bis alle HEALTH_URLS 2xx/3xx liefern und alle pm2-Prozesse der Instanz online sind.
health_check() {
  local timeout="${HEALTH_TIMEOUT:-60}" start now url code ok procs bad
  start="$(date +%s)"
  while :; do
    ok=1
    for url in "${HEALTH_URLS[@]}"; do
      code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$url" 2>/dev/null || true)"
      if [[ ! "$code" =~ ^[23][0-9][0-9]$ ]]; then ok=0; HEALTH_LAST="$url -> ${code:-keine Antwort}"; break; fi
    done
    if [ "$ok" = 1 ]; then
      procs="$(instance_processes)"
      bad="$(awk '$2 != "online" {print $1 " " $2}' <<<"$procs")"
      if [ -z "$procs" ]; then ok=0; HEALTH_LAST="keine pm2-Prozesse $INSTANCE-*"
      elif [ -n "$bad" ]; then ok=0; HEALTH_LAST="pm2: $bad"; fi
    fi
    if [ "$ok" = 1 ]; then
      # Kurz nachprüfen: ein Prozess, der gleich nach dem Start abstürzt, soll nicht durchrutschen.
      sleep "${HEALTH_SETTLE_SEC:-3}"
      bad="$(instance_processes | awk '$2 != "online" {print $1 " " $2}')"
      [ -z "$bad" ] && return 0
      HEALTH_LAST="pm2 nach dem Start: $bad"
    fi
    now="$(date +%s)"
    if [ $((now - start)) -ge "$timeout" ]; then return 1; fi
    sleep 2
  done
}

load_conf() {
  local conf="$1"
  [ -f "$conf" ] || veit_die "Projekt-Konfiguration fehlt: $conf"
  BUILD_ARTIFACTS=()
  REQUIRED_VARS=()
  REQUIRED_STATE_FILES=()
  STATE_LINKS=()
  HEALTH_URLS=()
  INSTALL_PROD=1
  INSTALL_FILTER=()
  INSTALL_EXTRA_ARGS=()
  # shellcheck disable=SC1090
  source "$conf"
  if [ "${#HEALTH_URLS[@]}" -eq 0 ] && [ -n "${PORT_API:-}" ]; then HEALTH_URLS=("http://127.0.0.1:$PORT_API/health"); fi
}

call_hook() {
  local name="$1"
  if declare -F "$name" >/dev/null; then
    veit_log "Hook $name"
    with_app_env "$name"
  fi
}

# Schritt-Meldungen an das Projekt: hook_on_step <schritt> running|success|failed [meldung]. Schritte: install, backup,
# migrate, switch, reload, health, cleanup, am Ende finish success|failed. Fehler im Hook brechen den Deploy nicht ab.
CURRENT_STEP=""
report_step() {
  declare -F hook_on_step >/dev/null || return 0
  [ "$DRY_RUN" = 0 ] || return 0
  local dir="${RELEASE_DIR:-}"
  [ -d "$dir" ] || dir="$STATE_DIR"
  (
    [ ! -f "$STATE_DIR/env" ] || veit_load_env_file --keep "$STATE_DIR/env"
    cd "$dir" && hook_on_step "$@"
  ) || veit_warn "hook_on_step $* fehlgeschlagen (ignoriert)"
}
begin_step() {
  [ -z "$CURRENT_STEP" ] || report_step "$CURRENT_STEP" success
  CURRENT_STEP="$1"
  report_step "$1" running
}
finish_steps() {
  local state="$1" message="${2:-}"
  if [ -n "$CURRENT_STEP" ]; then
    if [ "$state" = success ]; then report_step "$CURRENT_STEP" success; else report_step "$CURRENT_STEP" failed "$message"; fi
  fi
  CURRENT_STEP=""
  report_step finish "$state" "$message"
}

# Architektur des Hosts für pnpm (supportedArchitectures), statt einer fest verdrahteten x64-.npmrc.
write_npmrc() {
  local dir="$1" cpu libc os=linux
  case "$(uname -m)" in
    x86_64|amd64) cpu=x64 ;;
    aarch64|arm64) cpu=arm64 ;;
    armv7l) cpu=arm ;;
    *) cpu="$(uname -m)" ;;
  esac
  if ldd --version 2>&1 | grep -qi musl; then libc=musl; else libc=glibc; fi
  local tmp="$dir/.npmrc.veit"
  { [ -f "$dir/.npmrc" ] && grep -v '^supportedArchitectures\.' "$dir/.npmrc" || true
    echo "# release.sh: Architektur dieses Hosts"
    echo "supportedArchitectures.os=$os"
    echo "supportedArchitectures.cpu=$cpu"
    echo "supportedArchitectures.libc=$libc"
  } >"$tmp"
  mv "$tmp" "$dir/.npmrc"
  veit_log ".npmrc: $os/$cpu/$libc"
}

check_pnpm_version() {
  local dir="$1" want have
  want="$(node -e 'try{const p=require(process.argv[1]+"/package.json");const m=/^pnpm@(\d+)/.exec(p.packageManager||"");if(m)console.log(m[1])}catch{}' "$dir")"
  have="$(pnpm --version 2>/dev/null | cut -d. -f1)"
  [ -n "$have" ] || veit_die "pnpm fehlt auf dem Host"
  if [ -n "$want" ] && [ "$want" != "$have" ]; then
    veit_warn "packageManager verlangt pnpm $want, auf dem Host ist pnpm $have"
  fi
}

link_state() {
  local spec rel target dest
  for spec in "${STATE_LINKS[@]}"; do
    rel="${spec%%=*}"; target="${spec#*=}"
    [[ "$rel" != /* && "$rel" != *..* && "$target" != /* && "$target" != *..* ]] || veit_die "STATE_LINKS ungültig: $spec"
    dest="$STATE_DIR/${target%/}"
    if [[ "$target" == */ ]]; then
      [ -d "$dest" ] || { mkdir -p "$dest"; chmod 750 "$dest"; veit_log "angelegt: $dest"; }
    else
      [ -e "$dest" ] || veit_die "STATE_LINKS: $dest fehlt"
    fi
    rm -rf "${RELEASE_DIR:?}/$rel"
    mkdir -p "$(dirname "$RELEASE_DIR/$rel")"
    ln -s "$dest" "$RELEASE_DIR/$rel"
  done
}

cleanup_releases() {
  local keep="${KEEP_RELEASES:-3}" current prev d name
  current="$(current_commit)"
  prev="$(activated_releases | grep -vxF "$current" | head -n 1 || true)"
  mapfile -t keepers < <(activated_releases | head -n "$keep")
  for d in "$STATE_DIR"/releases/*/; do
    [ -d "$d" ] || continue
    name="$(basename "$d")"
    [ "$name" = "$current" ] || [ "$name" = "$prev" ] && continue
    if printf '%s\n' "${keepers[@]}" | grep -qxF "$name"; then continue; fi
    rm -rf "$d"
    veit_log "altes Release entfernt: $name"
  done
  if command -v pnpm >/dev/null 2>&1; then
    (cd "$STATE_DIR/current" && pnpm store prune >/dev/null 2>&1) || veit_warn "pnpm store prune fehlgeschlagen"
  fi
}

# ---------------------------------------------------------------------------------------------------------------------
# Instanz

veit_instance_load "$INSTANCE_FILE"
MIN_FREE_MB="${MIN_FREE_MB:-1536}"
if [ "$DRY_RUN" = 0 ]; then
  mkdir -p "$STATE_DIR/releases"
  chmod 755 "$STATE_DIR" "$STATE_DIR/releases"
fi

if command -v flock >/dev/null 2>&1 && [ "$DRY_RUN" = 0 ]; then
  exec 9>"$STATE_DIR/.release.lock"
  flock -n 9 || veit_die "für $INSTANCE läuft schon ein Deploy"
fi

if [ "$MODE" = "status" ]; then
  echo "Instanz:  $INSTANCE ($APP) $VEIT_INSTANCE_FILE"
  echo "current:  $(current_commit)"
  echo "Releases (neueste zuerst):"
  activated_releases | sed 's/^/  /'
  echo "pm2:"
  instance_processes | sed 's/^/  /'
  exit 0
fi

if [ "$MODE" = "rollback" ]; then
  CUR="$(current_commit)"
  TARGET="${ROLLBACK_TO:-$(activated_releases | grep -vxF "$CUR" | head -n 1 || true)}"
  [ -n "$TARGET" ] || veit_die "kein früheres Release zum Zurückschalten"
  [ -d "$STATE_DIR/releases/$TARGET" ] || veit_die "Release $TARGET fehlt"
  RELEASE_DIR="$STATE_DIR/releases/$TARGET"
  load_conf "$RELEASE_DIR/$CONF_REL"
  step "Rollback $CUR -> $TARGET (Datenbank bleibt, wie sie ist; Backups: ${BACKUP_DIR:-/var/backups/veit/$INSTANCE})"
  if [ "$DRY_RUN" = 1 ]; then echo "[release] (Trockenlauf) current -> $TARGET, pm2 startOrReload"; exit 0; fi
  switch_current "$TARGET"
  publish_web "$RELEASE_DIR"
  reload_pm2 "$TARGET"
  if health_check; then
    pm2 save >/dev/null
    log_release "$TARGET" aktiv
    veit_log "Rollback auf $TARGET ok"
    exit 0
  fi
  veit_die "Rollback auf $TARGET: Health-Check scheitert ($HEALTH_LAST)"
fi

# ---------------------------------------------------------------------------------------------------------------------
# Deploy

[ -n "$SOURCE_DIR" ] || [ -n "$ARCHIVE" ] || veit_die "--source oder --archive angeben"
[ -z "$SOURCE_DIR" ] || [ -z "$ARCHIVE" ] || veit_die "nur eins von --source und --archive"
[ -z "$SOURCE_DIR" ] || [ -d "$SOURCE_DIR" ] || veit_die "--source $SOURCE_DIR fehlt"
[ -z "$ARCHIVE" ] || [ -f "$ARCHIVE" ] || veit_die "--archive $ARCHIVE fehlt"
if [ -z "$COMMIT" ] && [ -n "$SOURCE_DIR" ]; then
  COMMIT="$(cat "$SOURCE_DIR/.deploy-commit" 2>/dev/null || git -C "$SOURCE_DIR" rev-parse HEAD 2>/dev/null || true)"
fi
[[ "$COMMIT" =~ ^[0-9A-Za-z][0-9A-Za-z._-]{5,63}$ ]] || veit_die "--commit fehlt oder ist ungültig: '$COMMIT'"
export DEPLOY_COMMIT="$COMMIT"
RELEASE_DIR="$STATE_DIR/releases/$COMMIT"
PREV="$(current_commit)"

if [ "$DRY_RUN" = 1 ]; then step "Deploy $INSTANCE: ${PREV:-(erstes Release)} -> $COMMIT [Trockenlauf]"
else step "Deploy $INSTANCE: ${PREV:-(erstes Release)} -> $COMMIT"; fi

if [ "$PREV" = "$COMMIT" ] && [ "$FORCE" = 0 ]; then
  veit_log "$COMMIT ist schon aktiv (--force zum erneuten Ausrollen)"
  exit 0
fi

step "Vorabprüfung"
DF_PATH="$STATE_DIR"
while [ ! -d "$DF_PATH" ]; do DF_PATH="$(dirname "$DF_PATH")"; done
FREE_MB="$(df -Pm "$DF_PATH" | awk 'NR==2 {print $4}')"
if [ "$FREE_MB" -lt "$MIN_FREE_MB" ]; then
  veit_die "nur $FREE_MB MB frei auf dem Laufwerk von $STATE_DIR, verlangt sind $MIN_FREE_MB (MIN_FREE_MB)"
fi
veit_log "freier Platz: $FREE_MB MB (mindestens $MIN_FREE_MB)"
bash "$HERE/check-ports.sh" --instance-file "$VEIT_INSTANCE_FILE" ${VEIT_HOSTS_MD:+--hosts-md "$VEIT_HOSTS_MD"}
for tool in node pnpm pm2 curl tar; do
  command -v "$tool" >/dev/null 2>&1 || veit_die "$tool fehlt auf dem Host"
done

# Konfiguration und Artefakte: im Trockenlauf direkt aus der Quelle, sonst aus dem neuen Release-Ordner.
if [ "$DRY_RUN" = 1 ]; then
  if [ -n "$SOURCE_DIR" ]; then
    CHECK_DIR="$SOURCE_DIR"
  else
    CHECK_DIR="$(mktemp -d)"
    trap 'rm -rf "$CHECK_DIR"' EXIT
    tar -xzf "$ARCHIVE" -C "$CHECK_DIR" --no-same-owner
  fi
else
  step "Code nach $RELEASE_DIR"
  if [ -d "$RELEASE_DIR" ]; then
    veit_log "vorhandenen Ordner $COMMIT ersetzen"
    rm -rf "$RELEASE_DIR"
  fi
  mkdir -p "$RELEASE_DIR"
  touch "$RELEASE_DIR/.veit-incomplete"
  if [ -n "$ARCHIVE" ]; then
    tar -xzf "$ARCHIVE" -C "$RELEASE_DIR" --no-same-owner
  else
    tar -C "$SOURCE_DIR" --exclude=node_modules --exclude=./.git -cf - . \
      | tar -C "$RELEASE_DIR" -xf - --no-same-owner
  fi
  echo "$COMMIT" >"$RELEASE_DIR/.deploy-commit"
  CHECK_DIR="$RELEASE_DIR"
fi

load_conf "$CHECK_DIR/$CONF_REL"
# Pflichtvariablen aus der Instanz-Datei oder STATE_DIR/env (dort z. B. SSO_CLIENT_ID/SSO_CLIENT_SECRET aus
# veit-konto/scripts/provision.ts); die Instanz-Datei hat Vorrang wie beim Start der App.
(
  [ ! -f "$STATE_DIR/env" ] || veit_load_env_file --keep "$STATE_DIR/env"
  veit_require_vars "${REQUIRED_VARS[@]}"
) || exit 1
for f in "${REQUIRED_STATE_FILES[@]}"; do
  [ -e "$STATE_DIR/$f" ] || veit_die "Pflichtdatei fehlt: $STATE_DIR/$f"
done
for f in "${BUILD_ARTIFACTS[@]}"; do
  [ -e "$CHECK_DIR/$f" ] || veit_die "Build-Artefakt fehlt: $f (zuerst in der CI bauen)"
done
[ -f "$CHECK_DIR/${ECOSYSTEM:-deploy/ecosystem.config.cjs}" ] || veit_die "pm2-Ökosystem fehlt: ${ECOSYSTEM:-deploy/ecosystem.config.cjs}"
if [ -n "${WEB_DIST:-}" ] && [ -n "${WEB_ROOT:-}" ] && [ "${WEB_MODE:-link}" = "link" ] && [ -e "$WEB_ROOT" ] && [ ! -L "$WEB_ROOT" ]; then
  veit_die "WEB_ROOT $WEB_ROOT ist ein echter Ordner; einmalig wegräumen (wird Symlink auf current/$WEB_DIST) oder WEB_MODE=copy setzen"
fi
veit_log "Konfiguration ok: $(basename "$CONF_REL"), ${#BUILD_ARTIFACTS[@]} Artefakte, Health: ${HEALTH_URLS[*]}"

INSTALL_ARGS=(install --frozen-lockfile)
[ "${INSTALL_PROD:-1}" != 1 ] || INSTALL_ARGS+=(--prod)
for f in "${INSTALL_FILTER[@]}"; do INSTALL_ARGS+=(--filter "$f"); done
INSTALL_ARGS+=("${INSTALL_EXTRA_ARGS[@]}")

DO_BACKUP=0
if [ "$SKIP_BACKUP" = 0 ] && [ "${BACKUP:-1}" = 1 ]; then DO_BACKUP=1; fi
BACKUP_ARGS=(--name "$INSTANCE" --state-dir "$STATE_DIR" --include "$VEIT_INSTANCE_FILE" --keep "${BACKUP_KEEP:-10}")
[ -z "${BACKUP_DIR:-}" ] || BACKUP_ARGS+=(--dir "$BACKUP_DIR")
if [ -n "${DATABASE_URL:-}" ]; then BACKUP_ARGS+=(--database-url "$DATABASE_URL"); else BACKUP_ARGS+=(--no-database); fi

if [ "$DRY_RUN" = 1 ]; then
  step "Trockenlauf: würde ausführen"
  echo "  Code -> $RELEASE_DIR"
  echo "  .npmrc für $(uname -m), pnpm ${INSTALL_ARGS[*]}"
  for spec in "${STATE_LINKS[@]}"; do echo "  verlinken: $spec"; done
  if [ "$DO_BACKUP" = 1 ] && [ -d "$STATE_DIR" ]; then
    if [ "${BACKUP_ALWAYS:-0}" != 1 ] && [ -n "${MIGRATE_CMD:-}" ] && [ -n "$(migrate_check_cmd)" ]; then
      echo "  Sicherung nur bei offener Migration (Prüfung: $(migrate_check_cmd)):"
    fi
    bash "$HERE/backup-before-migrate.sh" "${BACKUP_ARGS[@]}" --dry-run | sed 's/^/  /'
  elif [ "$DO_BACKUP" = 1 ]; then
    echo "  Sicherung (STATE_DIR $STATE_DIR wird erst angelegt)"
  fi
  echo "  Migration: ${MIGRATE_CMD:-(keine)}"
  echo "  current -> releases/$COMMIT, pm2 startOrReload ${ECOSYSTEM:-deploy/ecosystem.config.cjs}"
  echo "  Health: ${HEALTH_URLS[*]} (bis ${HEALTH_TIMEOUT:-60} s), sonst zurück auf ${PREV:-(nichts)}"
  echo "  aufräumen: ${KEEP_RELEASES:-3} Releases behalten, pnpm store prune"
  exit 0
fi

# Ab hier meldet ein Abbruch den laufenden Schritt als fehlgeschlagen (hook_on_step).
trap 'rc=$?; if [ "$rc" -ne 0 ] && [ -n "$CURRENT_STEP" ]; then finish_steps failed "Abbruch in $CURRENT_STEP (Exit $rc)"; fi' EXIT

step "Abhängigkeiten (Architektur des Hosts)"
begin_step install
write_npmrc "$RELEASE_DIR"
check_pnpm_version "$RELEASE_DIR"
(cd "$RELEASE_DIR" && unset NODE_ENV && CI=1 pnpm "${INSTALL_ARGS[@]}")
link_state
call_hook hook_after_install

BACKUP_PATH=""
if [ "$DO_BACKUP" = 1 ]; then
  step "Sicherung"
  begin_step backup
  if backup_needed; then
    veit_log "Sicherung ($BACKUP_REASON)"
    PATH_FILE="$(mktemp)"
    VEIT_BACKUP_PATH_FILE="$PATH_FILE" bash "$HERE/backup-before-migrate.sh" "${BACKUP_ARGS[@]}"
    BACKUP_PATH="$(cat "$PATH_FILE")"
    rm -f "$PATH_FILE"
  else
    veit_log "Sicherung übersprungen: $BACKUP_REASON"
  fi
else
  veit_warn "Sicherung übersprungen"
fi

call_hook hook_before_migrate
if [ -n "${MIGRATE_CMD:-}" ]; then
  step "Migration"
  begin_step migrate
  with_app_env bash -c "$MIGRATE_CMD" || {
    log_release "$COMMIT" migration-fehlgeschlagen
    finish_steps failed "Migration fehlgeschlagen"
    veit_die "Migration fehlgeschlagen; current zeigt weiter auf ${PREV:-nichts}. Teilweise ausgeführte Code-Migrationen ohne Transaktion prüfen. Sicherung: ${BACKUP_PATH:-keine}"
  }
fi
call_hook hook_after_migrate

step "Umschalten"
begin_step switch
rm -f "$RELEASE_DIR/.veit-incomplete"
switch_current "$COMMIT"
publish_web "$RELEASE_DIR"
call_hook hook_after_switch
begin_step reload
reload_pm2 "$COMMIT" || true

step "Health-Check"
begin_step health
HEALTH_LAST=""
if health_check; then
  pm2 save >/dev/null
  log_release "$COMMIT" aktiv
  veit_log "Health ok"
else
  veit_warn "Health-Check gescheitert: $HEALTH_LAST"
  finish_steps failed "Health-Check gescheitert: $HEALTH_LAST"
  { pm2 logs "$INSTANCE-api" --lines 40 --nostream 2>/dev/null || true; } | tail -n 60 >&2
  log_release "$COMMIT" fehlgeschlagen
  touch "$RELEASE_DIR/.veit-failed"
  if [ -n "$PREV" ] && [ -d "$STATE_DIR/releases/$PREV" ]; then
    step "Rollback auf $PREV"
    switch_current "$PREV"
    publish_web "$STATE_DIR/releases/$PREV"
    DEPLOY_COMMIT="$PREV"
    load_conf "$STATE_DIR/releases/$PREV/$CONF_REL"
    reload_pm2 "$PREV" || true
    if health_check; then
      pm2 save >/dev/null
      log_release "$PREV" aktiv
      veit_log "Rollback ok, $PREV läuft wieder"
    else
      veit_warn "auch $PREV ist nicht gesund: $HEALTH_LAST"
    fi
  else
    veit_warn "kein früheres Release, nichts zum Zurückschalten"
  fi
  veit_die "Deploy $COMMIT fehlgeschlagen. Migrationen sind NICHT zurückgedreht; Sicherung: ${BACKUP_PATH:-keine}"
fi

call_hook hook_after_deploy
step "Aufräumen"
begin_step cleanup
cleanup_releases
finish_steps success
veit_log "fertig: $INSTANCE läuft mit $COMMIT"
