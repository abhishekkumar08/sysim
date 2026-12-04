#!/bin/bash
# sysim hook: UserPromptSubmit — AI is now active
STATE_DIR="/tmp/sysim"
STATE_FILE="$STATE_DIR/state.json"

mkdir -p "$STATE_DIR"

TS=$(python3 -c "import time; print(int(time.time() * 1000))")

# Read existing state, preserve tty field
if [ -f "$STATE_FILE" ]; then
  TTY=$(python3 -c "import json,sys; d=json.load(open('$STATE_FILE')); print(d.get('tty',''))" 2>/dev/null || echo "")
else
  TTY=""
fi

TTY_JSON=""
if [ -n "$TTY" ]; then
  TTY_JSON=", \"tty\": \"$TTY\""
fi

echo "{\"ai_active\": true, \"ts\": $TS$TTY_JSON}" > "$STATE_FILE.tmp"
mv "$STATE_FILE.tmp" "$STATE_FILE"
