#!/usr/bin/env bash
# Self-hosted GitHub-Actions-Runner auf einem Host einrichten (einmalig, idempotent, als root).
#
#   sudo bash setup-gh-runner.sh <owner> <repo> [<repo> ...]
#
# Bei einem persönlichen GitHub-Konto gibt es Runner nur je Repo, deshalb bekommt jedes Repo einen eigenen Runner
# unter /srv/gh-runner/<repo> mit dem Label veit-pi. Alle laufen als System-User gh-runner (ohne sudo, ohne Login)
# in der Slice veit-ci.slice, die Speicher und CPU begrenzt, damit die Produktivdienste Vorrang behalten.
# gh-runner ist in der Gruppe docker (für Service-Container wie Postgres in der CI); das ist root-gleich.
# Deshalb nur für private Repos, in die ausschließlich der Besitzer pusht, nie für öffentliche Repos (Fork-PRs).
#
# Registrierung: je Repo eine Token-Datei $TOKEN_DIR/<repo> (Standard: ~/.gh-runner-tokens des sudo-Users), erzeugt mit
#   gh api -X POST repos/<owner>/<repo>/actions/runners/registration-token -q .token
# Tokens gelten nur eine Stunde. Deshalb registriert das Skript nicht nur sofort (falls Token da), sondern richtet je
# Repo eine systemd-Path-Unit ein (veit-gh-runner-register@<repo>.path): Sobald später eine Token-Datei erscheint,
# registriert sie den Runner, startet ihn und löscht die Datei. sudo ist also nur einmal nötig.
# Danach im Repo die Variablen setzen: CI_RUNNER=veit-pi, DEPLOY_SSH_CONNECT_HOST=127.0.0.1 (docs/deploy-release.md).
#
# Wieder entfernen: systemctl disable --now veit-gh-runner@<repo> veit-gh-runner-register@<repo>.path; im Repo
#   CI_RUNNER löschen; sudo -u gh-runner /srv/gh-runner/<repo>/config.sh remove --token <Entfernungs-Token>
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }

RUSER=gh-runner
BASE=/srv/gh-runner
CONF=/etc/veit/gh-runner.env
SELF=/usr/local/sbin/veit-gh-runner-setup

# Nur ein Lauf gleichzeitig (zwei parallele Läufe teilen sich sonst Download und Registrierung).
exec 9>/run/lock/veit-gh-runner-setup.lock
flock -w 600 9 || { echo "anderer Lauf blockiert die Sperre" >&2; exit 1; }

# Einen Runner registrieren, falls ein Token da ist, und starten. Aufruf auch aus der Path-Unit.
register() {
  local owner="$1" repo="$2" dir="$BASE/$2" tf token
  tf="$TOKEN_DIR/$repo"
  if [ ! -f "$dir/.runner" ]; then
    if [ ! -s "$tf" ]; then echo "   $repo: wartet auf Token ($tf)"; return 0; fi
    token="$(tr -d '[:space:]' < "$tf")"
    rm -f "$tf"
    (cd "$dir" && runuser -u "$RUSER" -- ./config.sh --unattended --replace \
      --url "https://github.com/$owner/$repo" --token "$token" \
      --name "$(hostname -s)-$repo" --labels "$LABEL" --work _work >/dev/null) \
      || { echo "   $repo: Registrierung gescheitert (Token abgelaufen?)" >&2; return 1; }
    echo "   $repo: registriert als $(hostname -s)-$repo mit Label $LABEL"
  else
    rm -f "$tf"
  fi
  systemctl enable --now "veit-gh-runner@$repo" >/dev/null 2>&1
  if systemctl is-active --quiet "veit-gh-runner@$repo"; then
    echo "   $repo: läuft"
  else
    journalctl -u "veit-gh-runner@$repo" -n 20 --no-pager; return 1
  fi
}

if [ "${1:-}" = "--register" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
  register "$OWNER" "${2:?Repo fehlt}"
  exit $?
fi

OWNER="${1:?Aufruf: setup-gh-runner.sh <owner> <repo> [<repo> ...]}"; shift
[ "$#" -gt 0 ] || { echo "mindestens ein Repo angeben" >&2; exit 1; }
[[ "$OWNER" =~ ^[A-Za-z0-9-]+$ ]] || { echo "owner ungültig" >&2; exit 1; }
for REPO in "$@"; do [[ "$REPO" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Repo ungültig: $REPO" >&2; exit 1; }; done

TOKEN_DIR="${TOKEN_DIR:-/home/${SUDO_USER:-root}/.gh-runner-tokens}"
LABEL="${RUNNER_LABEL:-veit-pi}"
MEMORY_MAX="${RUNNER_MEMORY_MAX:-3G}"
CPU_QUOTA="${RUNNER_CPU_QUOTA:-300%}"

case "$(uname -m)" in
  aarch64|arm64) ARCH=arm64 ;;
  x86_64) ARCH=x64 ;;
  *) echo "Architektur $(uname -m) nicht unterstützt" >&2; exit 1 ;;
esac

echo "== Pakete"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
# Werkzeuge, die auf ubuntu-latest vorinstalliert sind und die CI der Projekte braucht.
# chromium zieht die Bibliotheken für Playwrights Chromium mit (statt playwright install --with-deps mit sudo).
apt-get install -y -q --no-install-recommends \
  ca-certificates curl jq git tar gzip zstd zip unzip xz-utils rsync openssh-client iproute2 util-linux procps \
  build-essential pkg-config python3 python3-venv python3-pip python3-dev \
  postgresql-client xvfb chromium fonts-liberation fonts-noto-color-emoji \
  ${EXTRA_PACKAGES:-}
command -v docker >/dev/null || { echo "Docker fehlt: erst docker.io installieren" >&2; exit 1; }

echo "== User $RUSER"
if ! id "$RUSER" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$BASE" --shell /usr/sbin/nologin "$RUSER"
fi
usermod -aG docker "$RUSER"
install -d -o "$RUSER" -g "$RUSER" -m 750 "$BASE" "$BASE/.cache"
install -d -o "${SUDO_USER:-root}" -m 700 "$TOKEN_DIR"

echo "== Runner-Paket"
REL="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest)"
VER="$(jq -r .tag_name <<<"$REL")"; VER="${VER#v}"
[[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Runner-Version unklar: $VER" >&2; exit 1; }
SHA="$(jq -r .body <<<"$REL" | grep -oP "<!-- BEGIN SHA linux-$ARCH -->\K[0-9a-f]{64}" | head -1)"
[ -n "$SHA" ] || { echo "Prüfsumme für linux-$ARCH nicht in den Release-Notes" >&2; exit 1; }
PKG="$BASE/.cache/actions-runner-linux-$ARCH-$VER.tar.gz"
if ! { [ -f "$PKG" ] && echo "$SHA  $PKG" | sha256sum -c --quiet 2>/dev/null; }; then
  TMP="$(mktemp "$BASE/.cache/download.XXXXXX")"
  curl -fsSL -o "$TMP" "https://github.com/actions/runner/releases/download/v$VER/actions-runner-linux-$ARCH-$VER.tar.gz"
  echo "$SHA  $TMP" | sha256sum -c --quiet || { rm -f "$TMP"; echo "Prüfsumme falsch" >&2; exit 1; }
  mv -f "$TMP" "$PKG"
fi
chown "$RUSER:$RUSER" "$PKG"
echo "   Version $VER ($ARCH), Prüfsumme ok"

echo "== systemd"
install -d -m 755 /etc/veit
cat > "$CONF" <<EOF
OWNER=$OWNER
TOKEN_DIR=$TOKEN_DIR
LABEL=$LABEL
EOF
install -m 755 "$0" "$SELF"
cat > /etc/systemd/system/veit-ci.slice <<EOF
[Unit]
Description=GitHub-Actions-Runner (begrenzt, Produktivdienste haben Vorrang)

[Slice]
MemoryMax=$MEMORY_MAX
CPUQuota=$CPU_QUOTA
CPUWeight=20
IOWeight=20
EOF
cat > /etc/systemd/system/veit-gh-runner@.service <<EOF
[Unit]
Description=GitHub-Actions-Runner %i
After=network-online.target docker.service
Wants=network-online.target
ConditionPathExists=$BASE/%i/.runner

[Service]
User=$RUSER
Group=$RUSER
WorkingDirectory=$BASE/%i
# Eigenes HOME je Runner: Actions wie pnpm/action-setup installieren nach ~/setup-pnpm. Bei einem gemeinsamen HOME
# überschreiben parallele Jobs verschiedener Repos sich gegenseitig die Installation (MODULE_NOT_FOUND).
Environment=HOME=$BASE/%i/.home
ExecStart=$BASE/%i/run.sh
Slice=veit-ci.slice
Nice=10
KillMode=process
KillSignal=SIGTERM
TimeoutStopSec=5min
Restart=always
RestartSec=10
NoNewPrivileges=yes
PrivateTmp=yes
ProtectHome=yes
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/veit-gh-runner-register@.service <<EOF
[Unit]
Description=GitHub-Actions-Runner %i registrieren (Token-Datei erschienen)

[Service]
Type=oneshot
ExecStart=$SELF --register %i
EOF
cat > /etc/systemd/system/veit-gh-runner-register@.path <<EOF
[Unit]
Description=Auf Registrierungstoken für den Runner %i warten

[Path]
PathExists=$TOKEN_DIR/%i

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload

DEPS_DONE=
for REPO in "$@"; do
  DIR="$BASE/$REPO"
  echo "== $OWNER/$REPO"
  if [ ! -f "$DIR/run.sh" ]; then
    install -d -o "$RUSER" -g "$RUSER" -m 750 "$DIR"
    runuser -u "$RUSER" -- tar -xzf "$PKG" -C "$DIR"
  fi
  install -d -o "$RUSER" -g "$RUSER" -m 700 "$DIR/.home"
  # Läuft der Runner schon, übernimmt er geänderte Unit-Einstellungen erst nach einem Neustart (bricht einen laufenden Job ab).
  systemctl try-restart "veit-gh-runner@$REPO" >/dev/null 2>&1 || true
  if [ -z "$DEPS_DONE" ]; then "$DIR/bin/installdependencies.sh" >/dev/null; DEPS_DONE=1; fi
  systemctl enable --now "veit-gh-runner-register@$REPO.path" >/dev/null 2>&1
  register "$OWNER" "$REPO" || echo "   $REPO: wird registriert, sobald ein neues Token in $TOKEN_DIR/$REPO liegt"
done
echo "fertig. Danach je Repo die Variablen CI_RUNNER=$LABEL und DEPLOY_SSH_CONNECT_HOST=127.0.0.1 setzen."
