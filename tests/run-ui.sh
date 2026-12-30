#!/bin/sh
# Runs every Playwright UI test against a production build served on :3111.
# Needs `npm run build` first and Google Chrome installed (tests use it via executablePath).
cd "$(dirname "$0")/.." || exit 1
PORT="${PORT:-3111}"
mkdir -p tests/out
./node_modules/.bin/next start -p "$PORT" > tests/out/server.log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "localhost:$PORT/characters" && break; sleep 1; done
fail=0
for t in smoke tabs combat narrative legend builder create gear print warband pwa e2e; do
  echo "== $t"
  node "tests/$t.mjs" "http://localhost:$PORT" > "tests/out/$t.log" 2>&1
  rc=$?
  grep -v "^PASS" "tests/out/$t.log" | tail -n 8
  [ "$rc" -eq 0 ] || fail=1
done
# the same pages on the other loopback addresses people open the app with
for h in 127.0.0.1 127.0.2.2; do
  echo "== smoke @ $h"
  node tests/smoke.mjs "http://$h:$PORT" > "tests/out/smoke-$h.log" 2>&1 || { fail=1; grep -v "^PASS" "tests/out/smoke-$h.log" | tail -n 8; }
done
exit $fail
