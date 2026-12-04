# sysim — System Design Micro-Simulator

## Stack
- TypeScript, Node.js
- blessed (terminal UI), better-sqlite3 (persistence), commander (CLI)
- desktop-idle (system idle detection — native module, macOS only)

## Build
```bash
npm run build    # tsc + copy scenario JSON files
```

## Commands
```bash
node dist/bin/sysim.js start     # start daemon (background)
node dist/bin/sysim.js stop      # stop daemon
node dist/bin/sysim.js status    # show status + daily budget
node dist/bin/sysim.js setup     # install Claude Code hooks
node dist/bin/sysim.js teardown  # remove hooks
node dist/bin/sysim.js play      # manual play (bypass idle detection)
node dist/bin/sysim.js play -s url-shortener  # play specific scenario
node dist/bin/sysim.js list      # list scenarios
node dist/bin/sysim.js stats     # learning stats
```

## Architecture
- **Daemon** (sysim-daemon): polls idle state, spawns/kills overlay
- **Overlay** (sysim-overlay): blessed terminal UI, receives scenario on stdin
- **Hooks**: bash scripts write to /tmp/sysim/state.json

## Key Files
- `src/engine/scenario-engine.ts` — state machine, pure logic
- `src/overlay/overlay.ts` — blessed UI + key handling + save-on-dismiss
- `src/daemon/daemon.ts` — main loop
- `src/hooks/setup.ts` — appends hooks to ~/.claude/settings.json non-destructively
- `src/scenarios/*.json` — scenario definitions

## Constraints
- 5 min per scenario, 15 min per day (hard caps)
- Auto-dismiss on any non-scenario keypress or SIGTERM
- Hooks must coexist with existing ai-tracker hooks

## Adding Scenarios
1. Create JSON in `src/scenarios/` following the type in `src/types/scenario.ts`
2. For MVP: linear only (all choices have nextStepId pointing forward, last step has null)
3. Rebuild: `npm run build`
