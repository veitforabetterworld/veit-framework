#!/bin/bash
# Self-Test für release.sh, check-ports.sh, render-nginx.sh, backup-before-migrate.sh und ecosystem.cjs.
# Läuft komplett in einem Wegwerf-Ordner; pm2, pnpm, curl und pg_dump werden durch Attrappen ersetzt, ss durch eine
# feste Ausgabe. Braucht Linux (Symlinks, GNU coreutils), bash, node, tar, rsync, flock.
#
#   bash scripts/deploy/test/release-selftest.sh        (oder: release.sh --self-test)
set -euo pipefail

DEPLOY="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Pfad für require() in node (unter Git Bash/Windows: C:/...)
DEPLOY_NODE="$DEPLOY"
if command -v cygpath >/dev/null 2>&1; then DEPLOY_NODE="$(cygpath -m "$DEPLOY")"; fi
ROOT="$(mktemp -d)"
trap 'rm -rf "$ROOT"' EXIT
PASS=0
FAIL=0

ok() { PASS=$((PASS + 1)); echo "  ok   $*"; }
bad() {
  FAIL=$((FAIL + 1))
  echo "  FAIL $*"
  if [ -f "$ROOT/out.log" ]; then sed 's/^/       | /' "$ROOT/out.log" | tail -n 25; fi
}
check() { local what="$1"; shift; if "$@"; then ok "$what"; else bad "$what"; fi; }
section() { echo; echo "== $*"; }

# ---------------------------------------------------------------------------------------------------------------------
# Attrappen

BIN="$ROOT/bin"
mkdir -p "$BIN"
export FAKE="$ROOT/fake"
mkdir -p "$FAKE"
echo '[]' >"$FAKE/pm2.json"

cat >"$BIN/pm2" <<'EOF'
#!/bin/bash
# pm2-Attrappe: merkt sich Prozesse in $FAKE/pm2.json, protokolliert Aufrufe und die Umgebung.
# release.sh ruft pm2 mit leerer Umgebung auf; der Pfad steht deshalb fest in der Attrappe.
export FAKE="__FAKE__"
echo "pm2 $*" >>"$FAKE/calls"
case "$1" in
  jlist) cat "$FAKE/pm2.json" ;;
  startOrReload)
    env >"$FAKE/pm2-env"
    node -e '
      const fs = require("fs");
      const eco = require(process.argv[1]);
      const state = JSON.parse(fs.readFileSync(process.env.FAKE + "/pm2.json", "utf8"));
      const status = fs.existsSync(process.env.FAKE + "/crash") ? "errored" : "online";
      let pid = 5000;
      for (const app of eco.apps) {
        const old = state.find((p) => p.name === app.name);
        const restarts = old ? old.pm2_env.restart_time + 1 : 0;
        const entry = { name: app.name, pid: pid++, pm2_env: { status, restart_time: restarts, env: app.env, cwd: app.cwd, pm_cwd: app.cwd, node_args: app.node_args } };
        if (old) Object.assign(old, entry); else state.push(entry);
      }
      fs.writeFileSync(process.env.FAKE + "/pm2.json", JSON.stringify(state));
    ' "$2" ;;
  delete)
    node -e '
      const fs = require("fs");
      const f = process.env.FAKE + "/pm2.json";
      fs.writeFileSync(f, JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8")).filter((p) => p.name !== process.argv[1])));
    ' "$2" ;;
  save|logs) ;;
  *) echo "pm2-Attrappe: $*" >&2 ;;
esac
EOF

cat >"$BIN/pnpm" <<'EOF'
#!/bin/bash
echo "pnpm $* (in $PWD)" >>"$FAKE/calls"
case "$1" in
  --version) echo "10.33.0" ;;
  install) mkdir -p node_modules; cp .npmrc "$FAKE/last-npmrc" 2>/dev/null || true ;;
esac
EOF

# curl-Attrappe: gesund, wenn im aktiven Release die Datei HEALTH "ok" enthält.
cat >"$BIN/curl" <<'EOF'
#!/bin/bash
echo "curl $*" >>"$FAKE/calls"
if [ "$(cat "$FAKE_STATE_DIR/current/HEALTH" 2>/dev/null)" = "ok" ]; then printf 200; else printf 503; fi
EOF

cat >"$BIN/pg_dump" <<'EOF'
#!/bin/bash
if [ "$1" = "--version" ]; then echo "pg_dump (PostgreSQL) 17.0"; exit 0; fi
while [ $# -gt 0 ]; do [ "$1" = "-f" ] && { echo "dump" >"$2"; }; shift; done
EOF
printf '#!/bin/bash\nexit 0\n' >"$BIN/pg_restore"

# veit-db-migrate-Attrappe: --check meldet "offen" (Exit 3), wenn $FAKE/pending existiert, sonst Exit 0; $FAKE/check-exit
# erzwingt einen anderen Exitcode (Prüfung scheitert). Ohne --check: Aufruf protokollieren, nichts mehr offen.
cat >"$BIN/veit-db-migrate" <<'EOF2'
#!/bin/bash
echo "veit-db-migrate $*" >>"$FAKE/calls"
for a in "$@"; do
  [ "$a" = --check ] || continue
  if [ -f "$FAKE/check-exit" ]; then echo "Prüfung kaputt" >&2; exit "$(cat "$FAKE/check-exit")"; fi
  if [ -f "$FAKE/pending" ]; then echo "[migrate] Prüfung: Migration offen"; exit 3; fi
  echo "[migrate] Prüfung: keine offene Migration"
  exit 0
done
rm -f "$FAKE/pending"
EOF2
sed -i "s|__FAKE__|$FAKE|" "$BIN/pm2"
chmod +x "$BIN"/*
export PATH="$BIN:$PATH"

# ---------------------------------------------------------------------------------------------------------------------
# Instanz und Quellstand

export VEIT_ETC="$ROOT/etc"
STATE="$ROOT/srv/demo-prod"
export FAKE_STATE_DIR="$STATE"
WEB="$ROOT/www/demo-prod"
mkdir -p "$VEIT_ETC/demo-prod"
INST="$VEIT_ETC/demo-prod/instance.env"
cat >"$INST" <<EOF
# Test-Instanz
INSTANCE=demo-prod
APP=tracker
DOMAIN=demo.example.org
PORT_API=3030
PORT_WORKER=3031
DATABASE_URL="postgresql://demo:geheim@127.0.0.1:5432/demo_prod"
STATE_DIR=$STATE
WEB_ROOT=$WEB
MIN_FREE_MB=1
EOF
mkdir -p "$STATE/keys" "$STATE/storage/uploads"
echo "SECRET_FROM_ENV=aus-state-env" >"$STATE/env"
echo "schluessel" >"$STATE/keys/master.key"
echo "bild" >"$STATE/storage/uploads/a.png"
export VEIT_SS_OUTPUT_FILE="$ROOT/ss.txt"
: >"$VEIT_SS_OUTPUT_FILE"
export VEIT_PROC_ROOT="$ROOT/proc"
export VEIT_HOSTS_MD="$DEPLOY/../../docs/hosts.md"
export BACKUP_DIR_TEST="$ROOT/backups"

make_source() {
  local commit="$1" health="${2:-ok}" dir="$ROOT/src-$1"
  rm -rf "$dir"
  mkdir -p "$dir/apps/api/dist" "$dir/apps/web/dist" "$dir/apps/api/storage" "$dir/deploy"
  echo "console.log('api $commit')" >"$dir/apps/api/dist/server.js"
  echo "<html>$commit</html>" >"$dir/apps/web/dist/index.html"
  echo "aus dem Repo" >"$dir/apps/api/storage/.gitkeep"
  echo "$health" >"$dir/HEALTH"
  echo '{"name":"demo","packageManager":"pnpm@10.33.0"}' >"$dir/package.json"
  printf 'supportedArchitectures.cpu=x64\nauto-install-peers=true\n' >"$dir/.npmrc"
  mkdir -p "$dir/node_modules/soll-nicht-mit"
  cat >"$dir/deploy/ecosystem.config.cjs" <<EOF
const { instanceEcosystem } = require('$DEPLOY_NODE/ecosystem.cjs');
module.exports = instanceEcosystem({
  apps: [
    { role: 'api', cwd: 'apps/api', script: 'dist/server.js', port: 'PORT_API' },
    { role: 'worker', cwd: 'apps/api', script: 'dist/server.js', port: 'PORT_WORKER', portEnv: 'WORKER_PORT' },
  ],
});
EOF
  cat >"$dir/deploy/release.conf" <<'EOF'
BUILD_ARTIFACTS=(apps/api/dist/server.js apps/web/dist/index.html)
REQUIRED_VARS=(DATABASE_URL DOMAIN)
REQUIRED_STATE_FILES=(env keys/master.key)
STATE_LINKS=("apps/api/storage=storage/" "apps/api/.env=env")
WEB_DIST=apps/web/dist
BACKUP_DIR="$BACKUP_DIR_TEST"
MIGRATE_CMD='echo "$DATABASE_URL|$SECRET_FROM_ENV|$PWD" > "$STATE_DIR/migrated-$DEPLOY_COMMIT"'
HEALTH_URLS=("http://127.0.0.1:${PORT_API}/health")
HEALTH_TIMEOUT=2
HEALTH_SETTLE_SEC=0
KEEP_RELEASES=3
INSTALL_FILTER=("@demo/api...")
hook_after_install() { touch "$STATE_DIR/hook-$DEPLOY_COMMIT"; }
hook_on_step() { echo "$DEPLOY_COMMIT $*" >>"$STATE_DIR/steps.log"; }
EOF
  echo "$dir"
}

release() { bash "$DEPLOY/release.sh" --instance demo-prod "$@" >"$ROOT/out.log" 2>&1; }
current() { basename "$(readlink "$STATE/current")"; }

# ---------------------------------------------------------------------------------------------------------------------
section "Instanz-Datei"

source "$DEPLOY/lib/instance.sh"
cat >"$ROOT/parse.env" <<'EOF'
# Kommentar
export A=eins
B = "zwei mit # drin"
C='drei $HOME'
D=vier#kein-kommentar
E=
EOF
parsed="$(veit_parse_env_file "$ROOT/parse.env")"
check "Env-Datei: export, Anführungszeichen, kein \$-Ersatz" \
  test "$parsed" = "$(printf 'A\teins\nB\tzwei mit # drin\nC\tdrei $HOME\nD\tvier#kein-kommentar\nE\t')"
js="$(node -e 'const {parseEnvFile}=require(process.argv[1]); const o=parseEnvFile(process.argv[2]); console.log(Object.entries(o).map(([k,v])=>k+"\t"+v).join("\n"))' "$DEPLOY/ecosystem.cjs" "$ROOT/parse.env")"
check "ecosystem.cjs liest Env-Dateien genauso" test "$js" = "$parsed"

cp "$INST" "$ROOT/bad.env"
sed -i 's/^PORT_WORKER=.*/PORT_WORKER=3030/; s/^INSTANCE=.*/INSTANCE=Demo_Prod/' "$ROOT/bad.env"
check "ungültige Instanz-Datei wird abgelehnt" bash -c "! (source '$DEPLOY/lib/instance.sh'; veit_instance_load '$ROOT/bad.env') 2>'$ROOT/bad.log'"
check "  mit Begründung (doppelter Port, Name)" grep -q 'doppelt' "$ROOT/bad.log"
printf 'INSTANCE=x   # Kommentar\nAPP=x\nSTATE_DIR=/srv/x\nPORT_API=3000\n' >"$ROOT/comment.env"
check "Kommentar hinter Wert wird abgelehnt" bash -c "! (source '$DEPLOY/lib/instance.sh'; veit_instance_load '$ROOT/comment.env') 2>/dev/null"

# ---------------------------------------------------------------------------------------------------------------------
section "ecosystem.cjs"

eco="$(VEIT_INSTANCE_FILE="$INST" DEPLOY_COMMIT=abc1234 node -e 'console.log(JSON.stringify(require(process.argv[1])))' "$(make_source eco1)/deploy/ecosystem.config.cjs")"
check "Namen aus INSTANCE" grep -q '"name":"demo-prod-api"' <<<"$eco"
check "Port aus PORT_WORKER als WORKER_PORT" grep -q '"WORKER_PORT":"3031"' <<<"$eco"
check "HOST=127.0.0.1, cwd unter current" grep -q "\"HOST\":\"127.0.0.1\".*" <<<"$eco"
check "cwd unter STATE_DIR/current" grep -q "\"cwd\":\"$STATE/current/apps/api\"" <<<"$eco"
check "Geheimnisse nicht in der pm2-Env" bash -c "! grep -q 'geheim' <<<'$eco'"
check "Env-Dateien per --env-file" grep -q -- "--env-file=$STATE/env" <<<"$eco"
check "Heap-Grenze aus max_memory_restart (3/4 von 500M)" grep -q -- "--max-old-space-size=375" <<<"$eco"

# ---------------------------------------------------------------------------------------------------------------------
section "check-ports.sh"

cat >"$VEIT_SS_OUTPUT_FILE" <<'EOF'
LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("nginx",pid=100,fd=6))
LISTEN 0 511 127.0.0.1:3030 0.0.0.0:* users:(("node",pid=7001,fd=20))
EOF
mkdir -p "$VEIT_PROC_ROOT/7001"
printf 'Name:\tnode\nPPid:\t7000\n' >"$VEIT_PROC_ROOT/7001/status"
echo '[{"name":"demo-prod-api","pid":7000,"pm2_env":{"status":"online","restart_time":0}}]' >"$ROOT/jlist.json"
check "Port von eigenem pm2-Prozess (Kindprozess) ist ok" \
  env VEIT_PM2_JLIST_FILE="$ROOT/jlist.json" bash "$DEPLOY/check-ports.sh" --instance demo-prod
echo '[{"name":"hochwasserdienst-api","pid":7000,"pm2_env":{"status":"online","restart_time":0}}]' >"$ROOT/jlist.json"
check "Port von fremdem pm2-Prozess bricht ab" \
  bash -c "! VEIT_PM2_JLIST_FILE='$ROOT/jlist.json' bash '$DEPLOY/check-ports.sh' --instance demo-prod >'$ROOT/ports.log' 2>&1"
check "  Meldung nennt den fremden Prozess" grep -q 'hochwasserdienst-api' "$ROOT/ports.log"
echo 'LISTEN 0 511 0.0.0.0:3030 0.0.0.0:* users:(("node",pid=7000,fd=20))' >"$VEIT_SS_OUTPUT_FILE"
echo '[{"name":"demo-prod-api","pid":7000}]' >"$ROOT/jlist.json"
VEIT_PM2_JLIST_FILE="$ROOT/jlist.json" bash "$DEPLOY/check-ports.sh" --instance demo-prod >"$ROOT/ports.log" 2>&1 || true
check "Bindung an 0.0.0.0 wird gewarnt" grep -q 'soll nur 127.0.0.1' "$ROOT/ports.log"
check "Scan warnt bei öffentlichem Port außer 22/80/443" \
  bash -c "VEIT_PM2_JLIST_FILE='$ROOT/jlist.json' bash '$DEPLOY/check-ports.sh' --scan 2>&1 | grep -q 'Port 3030'"
sed 's/^APP=tracker/APP=plenivo/' "$INST" >"$ROOT/range.env"
bash "$DEPLOY/check-ports.sh" --instance-file "$ROOT/range.env" --hosts-md "$VEIT_HOSTS_MD" >"$ROOT/ports.log" 2>&1 || true
check "Port außerhalb des Bereichs der APP wird gewarnt" grep -q 'außerhalb des Bereichs von plenivo' "$ROOT/ports.log"
: >"$VEIT_SS_OUTPUT_FILE"
check "Ohne hosts.md läuft check-ports durch (kein stiller Abbruch unter set -e)"   bash "$DEPLOY/check-ports.sh" --instance-file "$ROOT/range.env" --hosts-md "$ROOT/gibt-es-nicht.md"

# ---------------------------------------------------------------------------------------------------------------------
section "render-nginx.sh"

bash "$DEPLOY/render-nginx.sh" --instance demo-prod --strip-prefix --server-names "demo.example.org www.demo.example.org" >"$ROOT/nginx.conf"
check "Upstream auf 127.0.0.1:PORT_API" grep -q 'server 127.0.0.1:3030;' "$ROOT/nginx.conf"
check "WebSocket-Header mit Instanz-eigener map" grep -q 'Connection $veit_demo_prod_connection' "$ROOT/nginx.conf"
check "Prefix wird entfernt (--strip-prefix)" grep -q 'rewrite ^/api/(.*)$ /$1 break;' "$ROOT/nginx.conf"
check "Root = WEB_ROOT" grep -q "root $WEB;" "$ROOT/nginx.conf"
check "keine offenen Platzhalter" bash -c "! grep -q '{{' '$ROOT/nginx.conf'"
printf 'upstream extra { server 127.0.0.1:{{PORT_WORKER}}; }\n' >"$ROOT/extra.tpl"
bash "$DEPLOY/render-nginx.sh" --instance demo-prod --template "$ROOT/extra.tpl" >"$ROOT/nginx-extra.conf"
check "weiterer Port der Instanz ({{PORT_WORKER}})" grep -q 'server 127.0.0.1:3031;' "$ROOT/nginx-extra.conf"
printf 'upstream extra { server 127.0.0.1:{{PORT_FEHLT}}; }\n' >"$ROOT/missing.tpl"
check "unbekannter Port bricht ab" bash -c "! bash '$DEPLOY/render-nginx.sh' --instance demo-prod --template '$ROOT/missing.tpl' >/dev/null 2>&1"

# ---------------------------------------------------------------------------------------------------------------------
section "release.sh: Trockenlauf"

SRC_A="$(make_source aaaaaaa1)"
check "Trockenlauf läuft durch" release --source "$SRC_A" --commit aaaaaaa1 --dry-run
check "  und ändert nichts" test ! -e "$STATE/releases"
check "  zeigt die Sicherung" grep -q 'keys.tar.gz' "$ROOT/out.log"

section "release.sh: erstes Release"

# Altbestand: gleichnamiger Prozess aus der Zeit vor release.sh (anderes Arbeitsverzeichnis)
echo '[{"name":"demo-prod-api","pid":4000,"pm2_env":{"status":"online","restart_time":7,"pm_cwd":"/root/demo-alt"}}]' >"$FAKE/pm2.json"
check "Deploy A" release --source "$SRC_A" --commit aaaaaaa1
check "  eigener MIGRATE_CMD ohne Prüfmodus: Sicherung wie bisher" grep -q 'Sicherung (keine Prüfung für MIGRATE_CMD' "$ROOT/out.log"
check "Altbestand demo-prod-api (/root/demo-alt) gelöscht" grep -q '^pm2 delete demo-prod-api$' "$FAKE/calls"
check "  und aus dem Release neu gestartet" node -e '
  const p = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).find((x) => x.name === "demo-prod-api");
  process.exit(p && p.pm2_env.restart_time === 0 && p.pm2_env.pm_cwd.startsWith(process.argv[2]) ? 0 : 1);' "$FAKE/pm2.json" "$STATE/"
check "current -> A" test "$(current)" = aaaaaaa1
check "node_modules der Quelle nicht kopiert" test ! -e "$STATE/releases/aaaaaaa1/node_modules/soll-nicht-mit"
check ".npmrc für die Host-Architektur" grep -q "supportedArchitectures.cpu=$(case "$(uname -m)" in x86_64) echo x64 ;; aarch64) echo arm64 ;; *) uname -m ;; esac)" "$FAKE/last-npmrc"
check "  andere .npmrc-Einträge bleiben" grep -q 'auto-install-peers=true' "$FAKE/last-npmrc"
check "pnpm install --frozen-lockfile --prod --filter (INSTALL_FILTER)" grep -q 'pnpm install --frozen-lockfile --prod --filter @demo/api\.\.\.' "$FAKE/calls"
check "Schritte gemeldet: install bis finish" bash -c "grep -q '^aaaaaaa1 install running' '$STATE/steps.log' && grep -q '^aaaaaaa1 health success' '$STATE/steps.log' && grep -q '^aaaaaaa1 finish success' '$STATE/steps.log'"
check "storage verlinkt" test "$(readlink "$STATE/releases/aaaaaaa1/apps/api/storage")" = "$STATE/storage"
check ".env verlinkt" test "$(readlink "$STATE/releases/aaaaaaa1/apps/api/.env")" = "$STATE/env"
check "Hook lief" test -e "$STATE/hook-aaaaaaa1"
check "Migration mit Instanz- und State-Env im Release-Ordner" \
  test "$(cat "$STATE/migrated-aaaaaaa1")" = "postgresql://demo:geheim@127.0.0.1:5432/demo_prod|aus-state-env|$STATE/releases/aaaaaaa1"
BK="$(find "$BACKUP_DIR_TEST" -mindepth 1 -maxdepth 1 -type d -name 'demo-prod-*' | head -n 1)"
check "Sicherung mit db.dump, keys.tar.gz, storage/" test -f "$BK/db.dump" -a -f "$BK/keys.tar.gz" -a -f "$BK/storage/uploads/a.png"
check "  state.tar.gz enthält env und Instanz-Datei" bash -c "tar -tzf '$BK/state.tar.gz' | grep -q 'srv/demo-prod/env' && tar -tzf '$BK/state.tar.gz' | grep -q 'instance.env'"
check "WEB_ROOT ist Symlink auf current/apps/web/dist" test "$(readlink "$WEB")" = "$STATE/current/apps/web/dist"
check "  und zeigt das neue index.html" grep -q aaaaaaa1 "$WEB/index.html"
check "pm2 ohne Geheimnisse in der Umgebung aufgerufen" bash -c "! grep -q 'geheim' '$FAKE/pm2-env' && grep -q 'VEIT_INSTANCE_FILE=$INST' '$FAKE/pm2-env'"
check "releases.log" grep -q 'aaaaaaa1 aktiv' "$STATE/releases.log"

section "release.sh: zweites Release, dann eines mit kaputtem Health-Check"

sleep 1
check "Deploy B" release --source "$(make_source bbbbbbb2)" --commit bbbbbbb2
check "current -> B" test "$(current)" = bbbbbbb2
check "  Prozesse aus STATE_DIR werden nicht gelöscht" test "$(grep -c '^pm2 delete' "$FAKE/calls")" = 1
check "derselbe Commit noch mal: nichts zu tun" release --source "$(make_source bbbbbbb2)" --commit bbbbbbb2
check "  Meldung" grep -q 'schon aktiv' "$ROOT/out.log"
sleep 1
check "Deploy C mit kaputtem Health scheitert" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --source '$(make_source ccccccc3 kaputt)' --commit ccccccc3 >'$ROOT/out.log' 2>&1"
check "  automatisch zurück auf B" test "$(current)" = bbbbbbb2
check "  Meldung nennt die Sicherung" grep -q 'Sicherung: .*demo-prod-' "$ROOT/out.log"
check "  C ist als fehlgeschlagen markiert" test -e "$STATE/releases/ccccccc3/.veit-failed"
check "  Web-Root zeigt wieder B" grep -q bbbbbbb2 "$WEB/index.html"
check "  Schritt health und finish als fehlgeschlagen gemeldet" bash -c "grep -q '^ccccccc3 health failed' '$STATE/steps.log' && grep -q '^ccccccc3 finish failed' '$STATE/steps.log'"

section "release.sh: Port-Konflikt, fehlende Artefakte, Plattenplatz"

echo 'LISTEN 0 511 127.0.0.1:3031 0.0.0.0:* users:(("python3",pid=9999,fd=3))' >"$VEIT_SS_OUTPUT_FILE"
check "fremder Prozess auf PORT_WORKER bricht vor dem Kopieren ab" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --source '$(make_source ddddddd4)' --commit ddddddd4 >'$ROOT/out.log' 2>&1"
check "  kein Release-Ordner angelegt" test ! -e "$STATE/releases/ddddddd4"
: >"$VEIT_SS_OUTPUT_FILE"
SRC_X="$(make_source eeeeeee5)"; rm "$SRC_X/apps/web/dist/index.html"
check "fehlendes Build-Artefakt bricht ab" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --source '$SRC_X' --commit eeeeeee5 >'$ROOT/out.log' 2>&1"
check "  current bleibt B" test "$(current)" = bbbbbbb2
sed -i 's/^MIN_FREE_MB=.*/MIN_FREE_MB=999999999/' "$INST"
check "zu wenig Platz bricht ab" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --source '$(make_source fffffff6)' --commit fffffff6 >'$ROOT/out.log' 2>&1"
check "  Meldung" grep -q 'MIN_FREE_MB' "$ROOT/out.log"
sed -i 's/^MIN_FREE_MB=.*/MIN_FREE_MB=1/' "$INST"

section "release.sh: Archiv, Aufräumen, Rollback"

SRC_G="$(make_source 1111111a)"
tar -czf "$ROOT/release.tar.gz" -C "$SRC_G" --exclude=node_modules .
sleep 1
check "Deploy aus Archiv" release --archive "$ROOT/release.tar.gz" --commit 1111111a
check "current -> 1111111a" test "$(current)" = 1111111a
sleep 1
check "Deploy H" release --source "$(make_source 2222222b)" --commit 2222222b
sleep 1
check "Deploy I" release --source "$(make_source 3333333c)" --commit 3333333c
left="$(cd "$STATE/releases" && ls | sort | tr '\n' ' ')"
check "nur 3 aktivierte Releases bleiben ($left)" test "$left" = "1111111a 2222222b 3333333c "
check "pnpm store prune" grep -q 'pnpm store prune' "$FAKE/calls"
check "--rollback schaltet auf das vorige Release" release --rollback
check "  current -> 2222222b" test "$(current)" = 2222222b
check "--status" bash -c "bash '$DEPLOY/release.sh' --instance demo-prod --status | grep -q 'current:  2222222b'"

sleep 1
touch "$FAKE/crash"
check "Deploy, dessen Prozesse abstürzen, scheitert" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --source '$(make_source 4444444d)' --commit 4444444d >'$ROOT/out.log' 2>&1"
rm "$FAKE/crash"
check "  current bleibt 2222222b" test "$(current)" = 2222222b

section "Instanz neben einer längeren Instanz mit demselben Anfang (plenivo neben plenivo-dev)"

mkdir -p "$VEIT_ETC/demo-prod-dev"
sed -e 's/^INSTANCE=.*/INSTANCE=demo-prod-dev/' -e 's/^PORT_API=.*/PORT_API=3130/' -e 's/^PORT_WORKER=.*/PORT_WORKER=3131/' \
  "$INST" >"$VEIT_ETC/demo-prod-dev/instance.env"
cp "$FAKE/pm2.json" "$ROOT/pm2-vorher.json"
node -e '
  const fs = require("fs"); const f = process.argv[1];
  const a = JSON.parse(fs.readFileSync(f, "utf8"));
  a.push({ name: "demo-prod-dev-api", pid: 6100,
    pm2_env: { status: "errored", restart_time: 7, pm_cwd: "/srv/veit/demo-prod-dev/current/apps/api" } });
  fs.writeFileSync(f, JSON.stringify(a));' "$FAKE/pm2.json"
sleep 1
check "abgestürzter Prozess der anderen Instanz stört den Deploy nicht" release --source "$(make_source 5555555e)" --commit 5555555e
check "  current -> 5555555e" test "$(current)" = 5555555e
check "  Prozess der anderen Instanz (Arbeitsverzeichnis außerhalb von STATE_DIR) nicht als Altbestand gelöscht" \
  bash -c "! grep -q '^pm2 delete demo-prod-dev-api$' '$FAKE/calls'"
check "--status zeigt nur eigene Prozesse" bash -c "! bash '$DEPLOY/release.sh' --instance demo-prod --status | grep -q 'demo-prod-dev-api'"
echo 'LISTEN 0 511 127.0.0.1:3031 0.0.0.0:* users:(("node",pid=6100,fd=3))' >"$VEIT_SS_OUTPUT_FILE"
check "Port der anderen Instanz gilt als fremd" \
  bash -c "! VEIT_PM2_JLIST_FILE='$FAKE/pm2.json' bash '$DEPLOY/check-ports.sh' --instance demo-prod >'$ROOT/ports.log' 2>&1"
check "  Meldung nennt demo-prod-dev-api" grep -q 'demo-prod-dev-api' "$ROOT/ports.log"
: >"$VEIT_SS_OUTPUT_FILE"
rm -r "$VEIT_ETC/demo-prod-dev"
check "ohne Instanz-Datei demo-prod-dev zählt der Prozess wieder mit (Gegenprobe)" \
  bash -c "bash '$DEPLOY/release.sh' --instance demo-prod --status | grep -q 'demo-prod-dev-api'"
cp "$ROOT/pm2-vorher.json" "$FAKE/pm2.json"

section "release.sh: Sicherung nur bei offener Migration (veit-db-migrate --check)"

count_backups() { find "$BACKUP_DIR_TEST" -mindepth 1 -maxdepth 1 -type d -name 'demo-prod-*' | wc -l; }
make_checked_source() {
  local dir
  dir="$(make_source "$1")"
  sed -i "s|^MIGRATE_CMD=.*|MIGRATE_CMD='veit-db-migrate --migrations apps/api/drizzle'|" "$dir/deploy/release.conf"
  echo "BACKUP_KEEP=50" >>"$dir/deploy/release.conf"
  echo "BACKUP_KEEP=50" >>"$dir/deploy/release.conf"
  echo "$dir"
}
check "Trockenlauf nennt die Prüfung" release --source "$(make_checked_source 6666666f)" --commit 6666666f --dry-run
check "  Meldung" grep -q 'Sicherung nur bei offener Migration (Prüfung: veit-db-migrate --migrations apps/api/drizzle --check)' "$ROOT/out.log"
N0="$(count_backups)"
rm -f "$FAKE/pending" "$FAKE/check-exit"
sleep 1
check "Deploy ohne offene Migration" release --source "$(make_checked_source 6666666f)" --commit 6666666f
check "  Sicherung übersprungen: keine offene Migration" grep -q 'Sicherung übersprungen: keine offene Migration' "$ROOT/out.log"
check "  keine neue Sicherung" test "$(count_backups)" = "$N0"
check "  Migration lief trotzdem" grep -q '^veit-db-migrate --migrations apps/api/drizzle$' "$FAKE/calls"
check "  Schritt backup gemeldet" grep -q '^6666666f backup success' "$STATE/steps.log"
touch "$FAKE/pending"
sleep 1
check "Deploy mit offener Migration" release --source "$(make_checked_source 7777777a)" --commit 7777777a
check "  sichert" grep -q 'Sicherung (Migration offen)' "$ROOT/out.log"
check "  neue Sicherung" test "$(count_backups)" = "$((N0 + 1))"
check "  Migration danach erledigt" test ! -e "$FAKE/pending"
echo 1 >"$FAKE/check-exit"
sleep 1
check "Deploy mit scheiternder Prüfung" release --source "$(make_checked_source 8888888b)" --commit 8888888b
check "  sichert im Zweifel" grep -q 'Sicherung (Prüfung unklar (Exit 1))' "$ROOT/out.log"
check "  neue Sicherung" test "$(count_backups)" = "$((N0 + 2))"
rm -f "$FAKE/check-exit"
sleep 1
SRC_E="$(make_checked_source 9999999c)"
echo 'MIGRATE_CHECK_CMD=' >>"$SRC_E/deploy/release.conf"
check "MIGRATE_CHECK_CMD leer: immer sichern" release --source "$SRC_E" --commit 9999999c
check "  Meldung" grep -q 'Sicherung (keine Prüfung für MIGRATE_CMD' "$ROOT/out.log"
check "  neue Sicherung" test "$(count_backups)" = "$((N0 + 3))"

section "backup-before-migrate.sh: Storage mit Hardlinks"

B1="$(find "$BACKUP_DIR_TEST" -mindepth 1 -maxdepth 1 -type d -name 'demo-prod-*' | sort | tail -n 2 | head -n 1)"
B2="$(find "$BACKUP_DIR_TEST" -mindepth 1 -maxdepth 1 -type d -name 'demo-prod-*' | sort | tail -n 1)"
check "unveränderte Datei ist ein Hardlink auf die vorige Sicherung" test "$(stat -c %i "$B1/storage/uploads/a.png")" = "$(stat -c %i "$B2/storage/uploads/a.png")"

echo
echo "release-selftest: $PASS ok, $FAIL fehlgeschlagen"
[ "$FAIL" -eq 0 ]
