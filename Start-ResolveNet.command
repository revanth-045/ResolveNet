#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export RESOLVE_BIND=127.0.0.1
ready() {
  for p in 3000 3001 3002 3003 3004 3005 3006; do
    curl --noproxy '*' -fsS --max-time 2 "http://localhost:$p/agent-manifest.json" >/dev/null || return 1
  done
}
if ready 2>/dev/null; then
  echo "ResolveNet is already running."
  open http://localhost:3000/
  exit 0
fi
echo "Keep this Terminal window open while testing. Press Control-C to stop all seven sites."
(
  for i in $(seq 1 90); do
    sleep 1
    if ready 2>/dev/null; then open http://localhost:3000/; exit; fi
  done
) &
watcher=$!
trap 'kill "$watcher" 2>/dev/null || true' EXIT
sh start.sh
