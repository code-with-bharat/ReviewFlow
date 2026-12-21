#!/usr/bin/env bash
set -euo pipefail

DB_DIR="${MONGODB_DATA_DIR:-$HOME/.local/share/mongodb/data}"
LOG_FILE="${MONGODB_LOG_FILE:-$HOME/.local/share/mongodb/mongod.log}"
HOST="127.0.0.1"
PORT="${MONGODB_PORT:-27017}"

if ! command -v mongod >/dev/null 2>&1; then
  echo "[db:start] Error: mongod is not installed or not in PATH." >&2
  exit 1
fi

if ss -tln 2>/dev/null | grep -qE "[[:space:]]${HOST}:${PORT}[[:space:]]"; then
  echo "[db:start] MongoDB (or another service) is already listening on ${HOST}:${PORT}."
  echo "[db:start] Inspect it with: ss -tlnp | grep :${PORT}"
  exit 0
fi

mkdir -p "$DB_DIR" "$(dirname "$LOG_FILE")"

echo "[db:start] Starting persistent MongoDB on mongodb://${HOST}:${PORT}/reviewflow"
echo "[db:start] Data directory: ${DB_DIR}"
echo "[db:start] Log file:       ${LOG_FILE}"
echo "[db:start] Press Ctrl+C to stop cleanly."

exec mongod \
  --dbpath "$DB_DIR" \
  --logpath "$LOG_FILE" \
  --logappend \
  --bind_ip "$HOST" \
  --port "$PORT"
