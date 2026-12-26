#!/usr/bin/env bash
# Ubuntu only. Operate on the current user's Node processes in this checkout.
set -eu
action=${1:-status}
case "$action" in
  status|stop) ;;
  *) echo "Usage: bash automation/scripts/local-services.sh [status|stop]" >&2; exit 2 ;;
esac
root=$(cd "$(dirname "$0")/../.." && pwd -P)
count=0
for proc in /proc/[0-9]*; do
  [[ -O $proc && $(readlink "$proc/cwd" 2>/dev/null) == "$root" ]] || continue
  [[ $(readlink "$proc/exe" 2>/dev/null) == */node ]] || continue
  mapfile -d '' -t args < "$proc/cmdline" 2>/dev/null || continue
  case "${args[1]-}" in
    automation/scripts/run.js|apps/orchestrator/src/server.js|apps/orchestrator/src/demoFeed.js|services/api-gateway/src/index.js|apps/worker/src/index.js) ;;
    *) continue ;;
  esac
  pid=${proc##*/}
  printf '%s  %s\n' "$pid" "${args[*]:1}"
  count=$((count+1))
  if [[ $action == stop ]]; then
    kill -TERM "$pid" 2>/dev/null || true
  fi
done
if (( count == 0 )); then echo "No matching local launchers or services found."; fi
if [[ $action == status ]]; then
  for url in http://localhost:3001/ http://localhost:8080/ready http://localhost:3000/api/health http://localhost:5678/healthz/readiness; do
    curl -s -o /dev/null --max-time 10 -w "%{http_code} $url\n" "$url" || true
  done
fi
