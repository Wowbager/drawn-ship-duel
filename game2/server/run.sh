#!/bin/sh
# Starts the game's server. The first run sets it up, which takes a minute and needs the internet.
set -e
cd "$(dirname "$0")"

if ! command -v python3 >/dev/null; then echo "Python 3.12 or newer is needed. On Ubuntu: sudo apt install python3 python3-venv"; exit 1; fi
if [ ! -x .venv/bin/python ]; then
  echo "Setting up, only this once..."
  python3 -m venv .venv || { rm -rf .venv; echo "Python could not make its own folder. On Ubuntu: sudo apt install python3-venv"; exit 1; }
fi
# Installed again whenever the list changes.
if ! cmp -s requirements.txt .venv/installed.txt; then
  .venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt
  cp requirements.txt .venv/installed.txt
fi

if [ -z "$SHIPS_DIST" ] && [ ! -f ../dist/index.html ]; then
  if [ -d ../node_modules ]; then echo "Building the game..."; (cd .. && npm run build)
  else echo "The game has not been built yet. In the game folder, run: npm install && npm run build"; exit 1; fi
fi
exec .venv/bin/python start.py "$@"
