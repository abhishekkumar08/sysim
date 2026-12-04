import Database from 'better-sqlite3';
import { DailyBudget } from '../types';

export class StatsRepository {
  constructor(private db: Database.Database) {}

  getDailyBudget(date: string): DailyBudget {
    const row = this.db.prepare(`
      SELECT * FROM daily_budget WHERE date = ?
    `).get(date) as any;

    if (!row) {
      return { date, usedSeconds: 0, scenariosCompleted: 0, lastScenarioEndTs: 0 };
    }
    return {
      date: row.date,
      usedSeconds: row.used_seconds,
      scenariosCompleted: row.scenarios_completed,
      lastScenarioEndTs: row.last_scenario_end_ts,
    };
  }

  upsertDailyBudget(budget: DailyBudget) {
    this.db.prepare(`
      INSERT INTO daily_budget (date, used_seconds, scenarios_completed, last_scenario_end_ts)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        used_seconds = excluded.used_seconds,
        scenarios_completed = excluded.scenarios_completed,
        last_scenario_end_ts = excluded.last_scenario_end_ts
    `).run(budget.date, budget.usedSeconds, budget.scenariosCompleted, budget.lastScenarioEndTs);
  }

  addUsedSeconds(date: string, seconds: number) {
    const budget = this.getDailyBudget(date);
    budget.usedSeconds += seconds;
    this.upsertDailyBudget(budget);
  }

  recordScenarioComplete(date: string, seconds: number) {
    const budget = this.getDailyBudget(date);
    budget.usedSeconds += seconds;
    budget.scenariosCompleted += 1;
    budget.lastScenarioEndTs = Date.now();
    this.upsertDailyBudget(budget);
  }

  getWeeklyStats(): Array<DailyBudget & { date: string }> {
    const rows = this.db.prepare(`
      SELECT * FROM daily_budget
      WHERE date >= date('now', '-7 days')
      ORDER BY date DESC
    `).all() as any[];

    return rows.map(row => ({
      date: row.date,
      usedSeconds: row.used_seconds,
      scenariosCompleted: row.scenarios_completed,
      lastScenarioEndTs: row.last_scenario_end_ts,
    }));
  }
}
