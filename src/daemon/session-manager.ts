import { StatsRepository } from '../persistence/stats-repository';
import { DailyBudget } from '../types';

const MAX_DAILY_SECONDS = 900; // 15 min
const MAX_SCENARIO_SECONDS = 300; // 5 min
const COOLDOWN_SECONDS = 60; // 1 min (simplified for MVP)
const MIN_REMAINING_SECONDS = 60; // Don't start if less than 60s budget

export class SessionManager {
  constructor(private statsRepo: StatsRepository) {}

  canStartScenario(): { allowed: boolean; reason?: string } {
    const today = this.getToday();
    const budget = this.statsRepo.getDailyBudget(today);

    // Check daily budget
    const remaining = MAX_DAILY_SECONDS - budget.usedSeconds;
    if (remaining < MIN_REMAINING_SECONDS) {
      return { allowed: false, reason: `Daily budget exhausted (${remaining}s remaining)` };
    }

    // Check cooldown
    const timeSinceLast = Date.now() - budget.lastScenarioEndTs;
    if (budget.lastScenarioEndTs > 0 && timeSinceLast < COOLDOWN_SECONDS * 1000) {
      const waitMore = Math.ceil((COOLDOWN_SECONDS * 1000 - timeSinceLast) / 1000);
      return { allowed: false, reason: `Cooldown: ${waitMore}s remaining` };
    }

    return { allowed: true };
  }

  getMaxScenarioDuration(): number {
    const today = this.getToday();
    const budget = this.statsRepo.getDailyBudget(today);
    const remaining = MAX_DAILY_SECONDS - budget.usedSeconds;
    return Math.min(MAX_SCENARIO_SECONDS, remaining);
  }

  recordScenarioStart() {
    // No-op — start time tracked by daemon internally
  }

  recordScenarioEnd(usedSeconds: number, completed: boolean) {
    const today = this.getToday();
    if (completed) {
      this.statsRepo.recordScenarioComplete(today, usedSeconds);
    } else {
      this.statsRepo.addUsedSeconds(today, usedSeconds);
    }
  }

  getRemainingBudget(): number {
    const today = this.getToday();
    const budget = this.statsRepo.getDailyBudget(today);
    return Math.max(0, MAX_DAILY_SECONDS - budget.usedSeconds);
  }

  getBudgetInfo(): DailyBudget & { remainingSeconds: number; maxDaily: number } {
    const today = this.getToday();
    const budget = this.statsRepo.getDailyBudget(today);
    return {
      ...budget,
      remainingSeconds: Math.max(0, MAX_DAILY_SECONDS - budget.usedSeconds),
      maxDaily: MAX_DAILY_SECONDS,
    };
  }

  private getToday(): string {
    return new Date().toISOString().split('T')[0];
  }
}
