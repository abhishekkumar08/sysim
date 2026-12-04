#!/bin/bash
# sysim hook: SessionStart — auto-start daemon + record TTY
STATE_DIR="/tmp/sysim"
STATE_FILE="$STATE_DIR/state.json"
PID_FILE="$STATE_DIR/daemon.pid"

mkdir -p "$STATE_DIR"

TS=$(python3 -c "import time; print(int(time.time() * 1000))")

# Discover current TTY
CURRENT_TTY=$(tty 2>/dev/null || echo "")

# Write initial state with TTY
TTY_JSON=""
if [ -n "$CURRENT_TTY" ]; then
  TTY_JSON=", \"tty\": \"$CURRENT_TTY\""
fi

echo "{\"ai_active\": false, \"ts\": $TS$TTY_JSON}" > "$STATE_FILE.tmp"
mv "$STATE_FILE.tmp" "$STATE_FILE"

# Start daemon if not already running
SYSIM_BIN="$(cd "$(dirname "$0")/.." && pwd)/bin/sysim.js"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE" 2>/dev/null)
  if kill -0 "$PID" 2>/dev/null; then
    # Daemon already running — just update TTY
    exit 0
  fi
  rm -f "$PID_FILE"
fi

# Start daemon in background
if [ -f "$SYSIM_BIN" ]; then
  nohup node "$SYSIM_BIN" start > "$STATE_DIR/daemon.log" 2>&1 &
fi
