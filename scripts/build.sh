#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
for site in resolvenet retailer manufacturer; do
  (cd "sites/$site" && npm ci --no-audit --no-fund && npm run build)
done
