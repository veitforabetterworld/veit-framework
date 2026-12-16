#!/bin/bash
# Einheitliche Aufbewahrung von Logs und Sicherungen auf einem Host (Datenschutz, 30 Tage wie
# @veit/db VEIT_RETENTION_DAYS). Nur auf dem Host selbst als root:
#   sudo bash veit-framework/scripts/ops/install-log-retention.sh [--dry-run]
# Richtet ein:
#   - logrotate für pm2-Logs (/root/.pm2/logs/*.log): täglich, 30 Stück, komprimiert, copytruncate
#   - nginx: logrotate täglich mit 30 Stück (ändert rotate/Intervall in /etc/logrotate.d/nginx)
#   - journald: MaxRetentionSec=30day (Drop-in /etc/systemd/journald.conf.d/veit-retention.conf)
#   - nginx-Zugriffslog ohne Query-String/Referer, Token-Segmente maskiert (/etc/nginx/conf.d/veit-log-privacy.conf;
#     das Standard-access_log in nginx.conf wird auskommentiert; nginx -t, sonst zurück)
#   - systemd-Timer veit-retention (täglich): prune-retention.sh für Sicherungen und alte pm2-Logs
set -euo pipefail
cd "$(dirname "$0")"
DAYS=30
PM2_LOGS="${PM2_HOME:-/root/.pm2}/logs"

PM2_ROTATE="$PM2_LOGS/*.log {
  daily
  rotate $DAYS
  maxage $DAYS
  missingok
  notifempty
  compress
  delaycompress
  copytruncate
}"
JOURNALD="[Journal]
MaxRetentionSec=${DAYS}day"

if [ "${1:-}" = "--dry-run" ]; then
  echo "install-log-retention: Trockenlauf"
  echo "  /etc/logrotate.d/veit-pm2:"; echo "$PM2_ROTATE" | sed 's/^/    /'
  echo "  /etc/logrotate.d/nginx: daily, rotate $DAYS"
  echo "  /etc/systemd/journald.conf.d/veit-retention.conf: MaxRetentionSec=${DAYS}day"
  echo "  /etc/nginx/conf.d/veit-log-privacy.conf (access_log ohne Query/Referer), nginx -t && reload"
  grep -n "access_log" /etc/nginx/nginx.conf /etc/nginx/sites-enabled/* 2>/dev/null | sed "s/^/    vorhanden: /" || true
  echo "  install -m 755 prune-retention.sh /usr/local/bin/veit-prune-retention"
  echo "  systemd/veit-retention.{service,timer} -> /etc/systemd/system/, enable --now"
  exit 0
fi
[ "$(id -u)" = 0 ] || { echo "install-log-retention: bitte als root" >&2; exit 1; }

echo "$PM2_ROTATE" >/etc/logrotate.d/veit-pm2
chmod 644 /etc/logrotate.d/veit-pm2
if [ -f /etc/logrotate.d/nginx ]; then
  sed -i -E "s/^(\s*)(weekly|monthly)\s*$/\1daily/; s/^(\s*)rotate\s+[0-9]+/\1rotate $DAYS/" /etc/logrotate.d/nginx
fi
mkdir -p /etc/systemd/journald.conf.d
echo "$JOURNALD" >/etc/systemd/journald.conf.d/veit-retention.conf
systemctl restart systemd-journald

if [ -d /etc/nginx/conf.d ]; then
  cp -a /etc/nginx/nginx.conf /etc/nginx/nginx.conf.veit-bak
  install -m 644 nginx-log-privacy.conf /etc/nginx/conf.d/veit-log-privacy.conf
  sed -i -E 's|^(\s*)access_log\s+/var/log/nginx/access\.log;|\1# access_log /var/log/nginx/access.log;  # veit: siehe conf.d/veit-log-privacy.conf|' /etc/nginx/nginx.conf
  if nginx -t 2>/dev/null; then
    systemctl reload nginx
  else
    echo "install-log-retention: nginx -t schlägt fehl, Log-Format zurückgenommen" >&2
    rm -f /etc/nginx/conf.d/veit-log-privacy.conf
    cp -a /etc/nginx/nginx.conf.veit-bak /etc/nginx/nginx.conf
  fi
fi

install -m 755 prune-retention.sh /usr/local/bin/veit-prune-retention
install -m 644 systemd/veit-retention.service systemd/veit-retention.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now veit-retention.timer
logrotate --debug /etc/logrotate.d/veit-pm2 >/dev/null 2>&1 || echo "install-log-retention: logrotate-Prüfung meldet Fehler, bitte ansehen"
systemctl start veit-retention.service
journalctl -t veit-retention --no-pager -n 10 || true
