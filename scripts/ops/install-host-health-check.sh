#!/bin/bash
# Installiert den veit Host-Check (Platte, pm2, Health-URLs) auf einem Host. Nur auf dem Host selbst als root ausführen:
#   sudo bash veit-framework/scripts/ops/install-host-health-check.sh [--dry-run]
# Legt /etc/veit/health.env aus dem Beispiel an, falls es fehlt (danach HOST_LABEL, HEALTH_URLS und ALERT_WEBHOOK_URL
# anpassen), installiert Skript und systemd-Units und startet den Timer (alle 5 Minuten).
set -euo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" = "--dry-run" ]; then
  echo "install-host-health-check: Trockenlauf"
  echo "  install -m 755 host-health-check.sh /usr/local/bin/veit-host-health-check"
  echo "  install -m 644 systemd/veit-health.service systemd/veit-health.timer /etc/systemd/system/"
  [ -f /etc/veit/health.env ] && echo "  /etc/veit/health.env bleibt" || echo "  /etc/veit/health.env aus host-health-check.env.example (600)"
  echo "  systemctl enable --now veit-health.timer"
  echo "  Probelauf: DRY_RUN=1 VEIT_HEALTH_CONF=host-health-check.env.example bash host-health-check.sh"
  exit 0
fi
[ "$(id -u)" = 0 ] || { echo "install-host-health-check: bitte als root" >&2; exit 1; }

install -m 755 host-health-check.sh /usr/local/bin/veit-host-health-check
install -m 644 systemd/veit-health.service systemd/veit-health.timer /etc/systemd/system/
mkdir -p /etc/veit && chmod 700 /etc/veit
if [ ! -f /etc/veit/health.env ]; then
  install -m 600 host-health-check.env.example /etc/veit/health.env
  sed -i "s/^HOST_LABEL=.*/HOST_LABEL=$(hostname)/" /etc/veit/health.env
  echo "install-host-health-check: /etc/veit/health.env angelegt, bitte HEALTH_URLS und ALERT_WEBHOOK_URL setzen"
fi
systemctl daemon-reload
systemctl enable --now veit-health.timer
systemctl start veit-health.service
journalctl -t veit-health --no-pager -n 10
