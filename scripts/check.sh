#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
(cd backend && .venv/bin/python -m pytest -q ../tests/unit)
for site in retailer manufacturer; do
  (cd sites/"$site" && npm test)
done
(cd sites/resolvenet && npm run build)
node --test tests/integration/*.test.mjs
backend/.venv/bin/python scripts/smoke.py
