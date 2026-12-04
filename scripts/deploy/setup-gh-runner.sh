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
# Registrierungstokens (gültig 1 h): je Repo eine Datei $TOKEN_DIR/<repo>, z. B. erzeugt mit
#   gh api -X POST repos/<owner>/<repo>/actions/runners/registration-token -q .token
# Die Dateien werden nach der Registrierung gelöscht. Danach im Repo die Variablen setzen:
#   CI_RUNNER=veit-pi, DEPLOY_SSH_CONNECT_HOST=127.0.0.1 (siehe docs/deploy-release.md).
#
# Wieder entfernen: systemctl disable --now veit-gh-runner@<repo>; im Repo CI_RUNNER löschen;
#   sudo -u gh-runner /srv/gh-runner/<repo>/config.sh remove --token <Entfernungs-Token>
set -euo pipefail

OWNER="${1:?Aufruf: setup-gh-runner.sh <owner> <repo> [<repo> ...]}"; shift
[ "$#" -gt 0 ] || { echo "mindestens ein Repo angeben" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "als root ausführen (sudo)" >&2; exit 1; }
[[ "$OWNER" =~ ^[A-Za-z0-9-]+$ ]] || { echo "owner ungültig" >&2; exit 1; }

RUSER=gh-runner
BASE=/srv/gh-runner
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
  ca-certificates curl jq git tar gzip zip unzip xz-utils rsync openssh-client \
  build-essential python3 python3-venv python3-pip python3-dev \
  postgresql-client xvfb chromium fonts-liberation fonts-noto-color-emoji \
  ${EXTRA_PACKAGES:-}
command -v docker >/dev/null || { echo "Docker fehlt: erst docker.io installieren" >&2; exit 1; }

echo "== User $RUSER"
if ! id "$RUSER" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$BASE" --shell /usr/sbin/nologin "$RUSER"
fi
usermod -aG docker "$RUSER"
install -d -o "$RUSER" -g "$RUSER" -m 750 "$BASE" "$BASE/.cache"

echo "== Runner-Paket"
REL="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest)"
VER="$(jq -r .tag_name <<<"$REL")"; VER="${VER#v}"
[[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Runner-Version unklar: $VER" >&2; exit 1; }
SHA="$(jq -r .body <<<"$REL" | grep -oP "<!-- BEGIN SHA linux-$ARCH -->\K[0-9a-f]{64}" | head -1)"
[ -n "$SHA" ] || { echo "Prüfsumme für linux-$ARCH nicht in den Release-Notes" >&2; exit 1; }
PKG="$BASE/.cache/actions-runner-linux-$ARCH-$VER.tar.gz"
if [ ! -f "$PKG" ]; then
  curl -fsSL -o "$PKG.part" "https://github.com/actions/runner/releases/download/v$VER/actions-runner-linux-$ARCH-$VER.tar.gz"
  mv "$PKG.part" "$PKG"
fi
echo "$SHA  $PKG" | sha256sum -c --quiet || { rm -f "$PKG"; echo "Prüfsumme falsch" >&2; exit 1; }
chown "$RUSER:$RUSER" "$PKG"
echo "   Version $VER ($ARCH), Prüfsumme ok"

echo "== systemd"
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

[Service]
User=$RUSER
Group=$RUSER
WorkingDirectory=$BASE/%i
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
systemctl daemon-reload

DEPS_DONE=
for REPO in "$@"; do
  [[ "$REPO" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Repo ungültig: $REPO" >&2; exit 1; }
  DIR="$BASE/$REPO"
  echo "== $OWNER/$REPO"
  if [ ! -f "$DIR/.runner" ]; then
    install -d -o "$RUSER" -g "$RUSER" -m 750 "$DIR"
    sudo -u "$RUSER" tar -xzf "$PKG" -C "$DIR"
    if [ -z "$DEPS_DONE" ]; then "$DIR/bin/installdependencies.sh" >/dev/null; DEPS_DONE=1; fi
    TF="$TOKEN_DIR/$REPO"
    [ -s "$TF" ] || { echo "   Token fehlt: $TF" >&2; exit 1; }
    TOKEN="$(tr -d '[:space:]' < "$TF")"
    (cd "$DIR" && sudo -u "$RUSER" ./config.sh --unattended --replace \
      --url "https://github.com/$OWNER/$REPO" --token "$TOKEN" \
      --name "$(hostname -s)-$REPO" --labels "$LABEL" --work _work >/dev/null)
    unset TOKEN
    echo "   registriert als $(hostname -s)-$REPO mit Label $LABEL"
  else
    echo "   schon registriert"
  fi
  rm -f "$TOKEN_DIR/$REPO"
  systemctl enable --now "veit-gh-runner@$REPO" >/dev/null 2>&1
  systemctl is-active --quiet "veit-gh-runner@$REPO" && echo "   läuft" || { echo "   startet nicht:"; journalctl -u "veit-gh-runner@$REPO" -n 20 --no-pager; exit 1; }
done
rmdir "$TOKEN_DIR" 2>/dev/null || true
echo "fertig. Jetzt je Repo die Variablen CI_RUNNER=$LABEL und DEPLOY_SSH_CONNECT_HOST=127.0.0.1 setzen."
