#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/bookease}"
BACKEND_DIR="$APP_DIR/backend"

sudo mkdir -p "$APP_DIR"
sudo chown -R ubuntu:www-data "$APP_DIR"

if [ ! -d "$BACKEND_DIR/.git" ]; then
  echo "Deploy the repository under $BACKEND_DIR before running this script."
  exit 1
fi

cd "$BACKEND_DIR"
git pull --ff-only
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py check --deploy
.venv/bin/python manage.py collectstatic --noinput
.venv/bin/python manage.py migrate --noinput
sudo systemctl restart bookease
sudo systemctl is-active --quiet bookease
