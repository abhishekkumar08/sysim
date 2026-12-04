export interface IdleState {
  systemIdleSeconds: number;
  aiActive: boolean;
  lastActivityTs: number;
  isIdle: boolean;
}

export interface DaemonState {
  running: boolean;
  overlayPid: number | null;
  currentScenarioId: string | null;
  scenarioStartedAt: number | null;
  ttyPath: string | null;
  dailyUsedSeconds: number;
}

export interface HookState {
  ai_active: boolean;
  ts: number;
}
