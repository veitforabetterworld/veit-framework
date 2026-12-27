#!/usr/bin/env bash
# Fester pnpm-Store auf self-hosted Runnern (Aufruf aus action.yml): Pfad nach $GITHUB_ENV, alle 14 Tage aufräumen.
set -euo pipefail

base="${VEIT_RUNNER_BASE:-/srv/gh-runner}"
[ -d "$base" ] && [ -w "$base" ] || base="$HOME"
store="$base/.pnpm-store"
mkdir -p "$store"
echo "npm_config_store_dir=$store" >> "$GITHUB_ENV"
echo "pnpm-Store: $store"

stamp="$store/.veit-pruned"
[ -f "$stamp" ] || touch "$stamp"
if [ -n "$(find "$stamp" -mtime +13)" ]; then
  npm_config_store_dir="$store" pnpm store prune || echo "::warning::pnpm store prune gescheitert"
  touch "$stamp"
fi
