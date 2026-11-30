#!/bin/sh
# Runs the API and the job worker together. Exits (so the platform restarts
# the container) as soon as either process dies.
set -u

python -m parampara.worker &
WORKER_PID=$!

uvicorn parampara.api.main:app --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips='*' &
API_PID=$!

trap 'kill "$WORKER_PID" "$API_PID" 2>/dev/null' TERM INT

while kill -0 "$WORKER_PID" 2>/dev/null && kill -0 "$API_PID" 2>/dev/null; do
  sleep 2
done

echo "entrypoint: a child process exited; shutting down" >&2
kill "$WORKER_PID" "$API_PID" 2>/dev/null
wait
exit 1
