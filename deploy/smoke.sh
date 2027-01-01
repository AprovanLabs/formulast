#!/usr/bin/env bash
# Starts an image both ways it is hosted and checks each. Needs Docker and Node.
#   deploy/smoke.sh formulast
set -euo pipefail
image=${1:?Usage: deploy/smoke.sh <image>}
here=$(cd "$(dirname "$0")" && pwd)
site=https://www.example.com
frames=https://frames.example.net
ids=()
trap 'docker rm -f "${ids[@]}" >/dev/null 2>&1 || true' EXIT

start() {
  local id
  id=$(docker run -d --read-only --tmpfs /tmp --cap-drop ALL --memory 384m \
    -e PUBLIC_ORIGIN=$site -e FRAME_ORIGIN=$frames "$@")
  ids+=("$id")
  for _ in $(seq 60); do
    if docker exec "$id" node -e "fetch('http://127.0.0.1:3800/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then
      return
    fi
    sleep 0.5
  done
  docker logs "$id" >&2
  exit 1
}
at() { docker port "$id" "$1/tcp" | head -n1; }

echo "Two ports, as on a container host"
start -e TRUST_PROXY=1 -p 127.0.0.1::3800 -p 127.0.0.1::3801 "$image"
id=${ids[0]}
SMOKE_CONNECT=$(at 3800) SMOKE_CONNECT_FRAMES=$(at 3801) node "$here/smoke.mjs" $site $frames

echo "One port, through the Vercel adapter"
mapfile -t command < <(node -p "require('$here/../vercel.json').services.app.command.join('\n')")
start -p 127.0.0.1::3800 "$image" "${command[@]}"
id=${ids[1]}
SMOKE_CONNECT=$(at 3800) node "$here/smoke.mjs" $site $frames
