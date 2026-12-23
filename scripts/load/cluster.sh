#!/usr/bin/env bash
# N app processes behind a local nginx, R rooms of P players, one load generator per room.
#   DATABASE_URL=... REDIS_URL=... AUTH_SECRET=... scripts/load/cluster.sh INSTANCES ROOMS PLAYERS [BUILD_DIR]
# Uses ports 3101-3105 on 127.0.0.1. Needs a standalone build and Docker (for nginx).
set -euo pipefail
cd "$(dirname "$0")/../.."
instances=$1 rooms=$2 players=$3 build=${4:-.next/standalone}
work=$(mktemp -d)
name=quizza-v1-lb
pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; docker rm -f $name >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

{
  echo 'worker_processes 4; events { worker_connections 30000; } http { access_log off;'
  echo 'upstream app { least_conn; keepalive 256;'
  for i in $(seq "$instances"); do echo "server 127.0.0.1:$((3100 + i)) max_fails=0;"; done
  echo '} server { listen 127.0.0.1:3105 backlog=8192;'
  echo 'location / { proxy_pass http://app; proxy_http_version 1.1; proxy_set_header Connection ""; proxy_buffering off; proxy_read_timeout 300s; } } }'
} >"$work/nginx.conf"
chmod -R a+rX "$work"

for i in $(seq "$instances"); do
  TRUSTED_PROXY_HOPS=1 HOSTNAME=127.0.0.1 PORT=$((3100 + i)) node "$build/server.js" >"$work/app$i.log" 2>&1 &
  pids+=($!)
done
docker run -d --rm --name $name --network host --ulimit nofile=65536:65536 -v "$work/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:alpine >/dev/null
for _ in $(seq 100); do curl -s -o /dev/null http://127.0.0.1:3105/api/v1/sessions/000000 && break; sleep 0.2; done

generators=()
for r in $(seq 0 $((rooms - 1))); do
  BASE_URL=http://127.0.0.1:3105 PLAYERS=$players ROOMS=1 ROOM_OFFSET=$r OUT="$work/room$r.json" timeout 400 node scripts/load/node-load.mjs >/dev/null &
  generators+=($!)
done
wait "${generators[@]}" || true
node scripts/load/summarize.mjs "$work"/room*.json
