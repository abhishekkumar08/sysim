import fs from 'fs';
import path from 'path';
import os from 'os';

const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json');
const SYSIM_DIR = path.join(os.homedir(), '.sysim');
const INSTALLED_HOOKS_DIR = path.join(SYSIM_DIR, 'hooks');
const SOURCE_HOOKS_DIR = path.resolve(__dirname, '..', 'hooks');
const ALT_SOURCE_HOOKS_DIR = path.resolve(__dirname, '..', '..', 'src', 'hooks');

function installHooks(): string {
  if (!fs.existsSync(INSTALLED_HOOKS_DIR)) {
    fs.mkdirSync(INSTALLED_HOOKS_DIR, { recursive: true });
  }

  // Discover the sysim CLI binary path
  const cliBinPath = path.resolve(__dirname, '..', 'bin', 'sysim.js');

  // Session-start hook needs the binary path baked in
  const hookFiles = [
    'user-prompt-submit.sh',
    'post-tool-use.sh',
    'on-stop.sh',
  ];

  for (const file of hookFiles) {
    const src = fs.existsSync(path.join(SOURCE_HOOKS_DIR, file))
      ? path.join(SOURCE_HOOKS_DIR, file)
      : path.join(ALT_SOURCE_HOOKS_DIR, file);
    const dest = path.join(INSTALLED_HOOKS_DIR, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      fs.chmodSync(dest, 0o755);
    }
  }

  // Generate session-start.sh with the correct binary path
  const sessionStartContent = `#!/bin/bash
# sysim hook: SessionStart — auto-start daemon + record TTY
STATE_DIR="/tmp/sysim"
STATE_FILE="$STATE_DIR/state.json"
PID_FILE="$STATE_DIR/daemon.pid"
SYSIM_BIN="${cliBinPath}"

mkdir -p "$STATE_DIR"

TS=$(python3 -c "import time; print(int(time.time() * 1000))")

# Discover current TTY
CURRENT_TTY=$(tty 2>/dev/null || echo "")

# Write initial state with TTY
TTY_JSON=""
if [ -n "$CURRENT_TTY" ]; then
  TTY_JSON=", "tty": "$CURRENT_TTY""
fi

echo "{"ai_active": false, "ts": $TS$TTY_JSON}" > "$STATE_FILE.tmp"
mv "$STATE_FILE.tmp" "$STATE_FILE"

# Start daemon if not already running
if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE" 2>/dev/null)
  if kill -0 "$PID" 2>/dev/null; then
    exit 0
  fi
  rm -f "$PID_FILE"
fi

if [ -f "$SYSIM_BIN" ]; then
  nohup node "$SYSIM_BIN" start > "$STATE_DIR/daemon.log" 2>&1 &
fi
`;
  const sessionStartDest = path.join(INSTALLED_HOOKS_DIR, 'session-start.sh');
  fs.writeFileSync(sessionStartDest, sessionStartContent);
  fs.chmodSync(sessionStartDest, 0o755);

  return INSTALLED_HOOKS_DIR;
}

const SYSIM_HOOKS = (hooksDir: string) => ({
  SessionStart: [
    {
      matcher: '',
      hooks: [
        {
          type: 'command',
          command: path.join(hooksDir, 'session-start.sh'),
          timeout: 10,
          async: true,
        },
      ],
    },
  ],
  UserPromptSubmit: [
    {
      matcher: '',
      hooks: [
        {
          type: 'command',
          command: path.join(hooksDir, 'user-prompt-submit.sh'),
          timeout: 5,
          async: true,
        },
      ],
    },
  ],
  PostToolUse: [
    {
      matcher: '',
      hooks: [
        {
          type: 'command',
          command: path.join(hooksDir, 'post-tool-use.sh'),
          timeout: 5,
          async: true,
        },
      ],
    },
  ],
  Stop: [
    {
      matcher: '',
      hooks: [
        {
          type: 'command',
          command: path.join(hooksDir, 'on-stop.sh'),
          timeout: 5,
          async: true,
        },
      ],
    },
  ],
});

export function setupHooks(): { success: boolean; message: string } {
  if (!fs.existsSync(SETTINGS_PATH)) {
    return { success: false, message: `Settings file not found at ${SETTINGS_PATH}` };
  }

  // Install hooks to ~/.sysim/hooks/
  const hooksDir = installHooks();

  // Backup
  const backupPath = SETTINGS_PATH + '.sysim-backup';
  const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
  fs.writeFileSync(backupPath, raw);

  let settings: any;
  try {
    settings = JSON.parse(raw);
  } catch {
    return { success: false, message: 'settings.json is not valid JSON. Backup saved at ' + backupPath };
  }

  if (!settings.hooks) {
    settings.hooks = {};
  }

  // Append sysim hooks to existing hook arrays
  const sysimHooks = SYSIM_HOOKS(hooksDir);
  for (const [event, sysimEntries] of Object.entries(sysimHooks)) {
    if (!settings.hooks[event]) {
      settings.hooks[event] = [];
    }

    // Check if sysim hooks already exist (by command path containing 'sysim')
    const existing = settings.hooks[event] as any[];
    const alreadyExists = existing.some((entry: any) =>
      (entry.hooks || []).some((h: any) =>
        (h.command || '').includes('sysim')
      )
    );

    if (!alreadyExists) {
      settings.hooks[event].push(...sysimEntries);
    }
  }

  // Write atomically
  const tmpPath = SETTINGS_PATH + '.tmp';
  fs.writeFileSync(tmpPath, JSON.stringify(settings, null, 2));
  fs.renameSync(tmpPath, SETTINGS_PATH);

  // Validate
  try {
    JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
  } catch {
    // Restore backup
    fs.writeFileSync(SETTINGS_PATH, raw);
    return { success: false, message: 'Write validation failed. Restored backup.' };
  }

  return { success: true, message: 'Hooks installed. Backup at ' + backupPath };
}

export function removeHooks(): { success: boolean; message: string } {
  if (!fs.existsSync(SETTINGS_PATH)) {
    return { success: false, message: 'Settings file not found' };
  }

  const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
  let settings: any;
  try {
    settings = JSON.parse(raw);
  } catch {
    return { success: false, message: 'settings.json is not valid JSON' };
  }

  if (!settings.hooks) return { success: true, message: 'No hooks to remove' };

  for (const event of Object.keys(settings.hooks)) {
    const entries = settings.hooks[event] as any[];
    settings.hooks[event] = entries.filter((entry: any) =>
      !(entry.hooks || []).some((h: any) => (h.command || '').includes('sysim'))
    );

    if (settings.hooks[event].length === 0) {
      delete settings.hooks[event];
    }
  }

  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2));
  return { success: true, message: 'sysim hooks removed' };
}
