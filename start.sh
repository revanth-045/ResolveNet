#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x backend/.venv/bin/python ]; then
  python3 -m venv backend/.venv
fi
if ! backend/.venv/bin/python -c 'import fastapi, uvicorn, httpx, pytest' 2>/dev/null; then
  backend/.venv/bin/python -m pip install -r backend/requirements.txt
fi
for site in resolvenet retailer manufacturer; do
  if [ ! -f "sites/$site/dist/index.html" ]; then
    sh scripts/build.sh
    break
  fi
done
exec backend/.venv/bin/python backend/serve.py
