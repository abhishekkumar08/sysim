import fs from 'fs';
import { IdleState, HookState } from '../types';

const STATE_FILE = '/tmp/sysim/state.json';

interface ExtendedHookState extends HookState {
  tty?: string;
}

export class IdleDetector {
  private desktopIdleGetIdletime: (() => number) | null = null;
  private lastHookState: ExtendedHookState = { ai_active: false, ts: 0 };

  constructor() {
    try {
      const desktopIdle = require('desktop-idle');
      this.desktopIdleGetIdletime = desktopIdle.getIdleTime.bind(desktopIdle);
    } catch {
      // desktop-idle not available — rely on hook state only
    }
  }

  getIdleState(): IdleState {
    // Read hook state
    this.lastHookState = this.readHookState();

    // Get system idle
    let systemIdleSeconds = Infinity;
    if (this.desktopIdleGetIdletime) {
      try {
        systemIdleSeconds = this.desktopIdleGetIdletime() / 1000;
      } catch {
        systemIdleSeconds = Infinity;
      }
    }

    const aiActive = this.lastHookState.ai_active;
    const lastActivityTs = this.lastHookState.ts;
    const nowSec = Date.now() / 1000;
    const secondsSinceLastHook = lastActivityTs > 0 ? (nowSec - lastActivityTs / 1000) : Infinity;

    // Idle if ANY of:
    // 1. System idle > 60s (user walked away)
    // 2. AI active + system idle > 15s (user watching AI work, not typing)
    // 3. AI active + last hook activity > 30s ago (Claude working on a long task,
    //    user hasn't touched keyboard — PostToolUse updates ts, so if ts is stale,
    //    Claude is in a long-running phase like reading files or thinking)
    const isIdle = (systemIdleSeconds > 60)
      || (aiActive && systemIdleSeconds > 15)
      || (aiActive && secondsSinceLastHook > 30);

    return {
      systemIdleSeconds,
      aiActive,
      lastActivityTs,
      isIdle,
    };
  }

  getTty(): string | null {
    return this.lastHookState.tty || null;
  }

  private readHookState(): ExtendedHookState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf-8');
        return JSON.parse(raw) as ExtendedHookState;
      }
    } catch {
      // Corrupt or missing — treat as not active
    }
    return { ai_active: false, ts: 0 };
  }
}
