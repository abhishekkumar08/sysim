#!/bin/bash
# sysim hook: PostToolUse — update last activity timestamp
STATE_DIR="/tmp/sysim"
STATE_FILE="$STATE_DIR/state.json"

mkdir -p "$STATE_DIR"

TS=$(python3 -c "import time; print(int(time.time() * 1000))")

# Read existing state, preserve tty and ai_active
if [ -f "$STATE_FILE" ]; then
  AI_ACTIVE=$(python3 -c "import json,sys; print(str(json.load(open('$STATE_FILE')).get('ai_active', True)).lower())" 2>/dev/null || echo "true")
  TTY=$(python3 -c "import json,sys; d=json.load(open('$STATE_FILE')); print(d.get('tty',''))" 2>/dev/null || echo "")
else
  AI_ACTIVE="true"
  TTY=""
fi

TTY_JSON=""
if [ -n "$TTY" ]; then
  TTY_JSON=", \"tty\": \"$TTY\""
fi

echo "{\"ai_active\": $AI_ACTIVE, \"ts\": $TS$TTY_JSON}" > "$STATE_FILE.tmp"
mv "$STATE_FILE.tmp" "$STATE_FILE"
