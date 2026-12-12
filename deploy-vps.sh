#!/usr/bin/env bash
# ==============================================================================
# Linux VPS Deployment Script for AICount UI
# Runs on the Linux VPS (either directly or streamed over SSH by deploy.ps1).
#
# Usage:
#   bash deploy-vps.sh [STAGING_DIR] [WEB_ROOT]
# Defaults:
#   STAGING_DIR=/tmp/aicount-ui-dist
#   WEB_ROOT=/var/www/aicount-ui
# ==============================================================================

set -euo pipefail

STAGING_DIR="${1:-/tmp/aicount-ui-dist}"
WEB_ROOT="${2:-/var/www/aicount-ui}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${WEB_ROOT}-backup-${TIMESTAMP}"

# Use sudo only if not running as root
SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  SUDO="sudo"
fi

echo "==> [VPS] Verifying staged build in $STAGING_DIR..."
if [ ! -f "$STAGING_DIR/index.html" ]; then
  echo "ERROR: $STAGING_DIR/index.html not found. Aborting without modifying $WEB_ROOT." >&2
  exit 1
fi

echo "==> [VPS] Ensuring web root exists: $WEB_ROOT"
$SUDO mkdir -p "$WEB_ROOT"

# Back up existing deployed frontend if non-empty
if [ -n "$($SUDO ls -A "$WEB_ROOT" 2>/dev/null || true)" ]; then
  echo "==> [VPS] Backing up current deployment to $BACKUP_DIR..."
  $SUDO mkdir -p "$BACKUP_DIR"
  $SUDO cp -a "$WEB_ROOT"/. "$BACKUP_DIR"/
fi

echo "==> [VPS] Deploying new production files to $WEB_ROOT..."
$SUDO rm -rf "${WEB_ROOT:?}"/*
$SUDO cp -r "$STAGING_DIR"/. "$WEB_ROOT"/
rm -rf "$STAGING_DIR"

echo "==> [VPS] Applying ownership and permissions..."
$SUDO chown -R www-data:www-data "$WEB_ROOT"
$SUDO chmod -R 755 "$WEB_ROOT"

# Preserve existing Nginx & backend configuration; only verify Nginx syntax if available
if command -v nginx >/dev/null 2>&1; then
  echo "==> [VPS] Verifying existing Nginx configuration..."
  $SUDO nginx -t
fi

echo "==> [VPS] Frontend deployed cleanly to $WEB_ROOT"
if [ -d "$BACKUP_DIR" ]; then
  echo "==> [VPS] Previous build backed up at $BACKUP_DIR"
fi
