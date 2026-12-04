#!/usr/bin/env bash
# Runs every automated check and prints a summary (milestone 14). Needs Docker (PostgreSQL, Redis) running:
#   npm run db:up && npm run qa
# Set QA_SKIP_WEB=1 or QA_SKIP_SOAK=1 to skip the slower parts.
set -u
cd "$(dirname "$0")/.."
results=()
run() {
  local name="$1"; shift
  local start=$(date +%s)
  if "$@" > "/tmp/interviewly-qa-${name// /_}.log" 2>&1; then results+=("PASS  $name ($(( $(date +%s) - start ))s)")
  else results+=("FAIL  $name ($(( $(date +%s) - start ))s)  see /tmp/interviewly-qa-${name// /_}.log"); fi
}
export TEST_REDIS_URL=${TEST_REDIS_URL:-redis://127.0.0.1:6380}
run "contracts build" npm run build -w @interviewly/contracts
run "api typecheck" npm run typecheck -w @interviewly/api
run "api tests" npm test -w @interviewly/api
[ "${QA_SKIP_SOAK:-0}" = 1 ] || run "api soak and latency" npm run test:soak -w @interviewly/api
run "api build" npm run build -w @interviewly/api
run "desktop typecheck" npm run typecheck -w @interviewly/desktop
run "desktop tests" npm test -w @interviewly/desktop
if [ "$(uname)" = Darwin ] && [ -d node_modules/electron/dist/Electron.app ]; then
  run "desktop smoke (Electron)" bash -c 'cd apps/desktop && npm run build && ../../node_modules/electron/dist/Electron.app/Contents/MacOS/Electron . --smoke | grep -q "\"smoke\":\"pass\""'
fi
if [ "${QA_SKIP_WEB:-0}" != 1 ]; then
  run "web typecheck" npm run typecheck -w @interviewly/web
  run "web build" bash -c 'cd apps/web && NEXT_TELEMETRY_DISABLED=1 npm run build:e2e'
  run "web browser tests" npm run test:e2e -w @interviewly/web
fi
echo; echo "Interviewly QA summary"; printf '%s\n' "${results[@]}"
! printf '%s\n' "${results[@]}" | grep -q '^FAIL'
