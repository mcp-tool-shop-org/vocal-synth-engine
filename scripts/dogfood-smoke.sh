#!/usr/bin/env bash
# Report each result even if the server never becomes ready.
set -euo pipefail
base=http://127.0.0.1:4321/api
temp=$(mktemp -d)
PORT=4321 node dist/server/index.prod.js &
pid=$!
cleanup() {
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  rm -f "$temp/health" "$temp/presets"
  rmdir "$temp"
}
trap cleanup EXIT

start=fail
health=fail
presets=fail
verify=fail
verdict=fail
for attempt in {1..20}; do
  kill -0 "$pid" 2>/dev/null || break
  if curl -fs --max-time 2 "$base/health" -o "$temp/health"; then
    start=pass
    break
  fi
  sleep 1
done
if [[ $start == pass ]]; then
  if jq -e '.ok == true' "$temp/health" >/dev/null; then
    health=pass
  fi
  if curl -fsS --max-time 5 "$base/presets" -o "$temp/presets" &&
     jq -e '.ok == true and .degraded != true and (.presets | type == "array" and length > 0)' "$temp/presets" >/dev/null; then
    presets=pass
  fi
  if [[ $health == pass ]] &&
     jq -e '(.version | type == "string" and length > 0) and (.uptimeSec | type == "number")' "$temp/health" >/dev/null &&
     kill -0 "$pid" 2>/dev/null; then
    verify=pass
  fi
fi
if [[ $start == pass && $health == pass && $presets == pass && $verify == pass ]]; then
  verdict=pass
fi
{
  echo "start_status=$start"
  echo "health_status=$health"
  echo "presets_status=$presets"
  echo "verify_status=$verify"
  echo "verdict=$verdict"
} | tee -a "$GITHUB_OUTPUT"
[[ $verdict == pass ]]
