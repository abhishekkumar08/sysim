import Database from 'better-sqlite3';
import { ScenarioResult, ConceptMastery } from '../types';

export class ProgressRepository {
  constructor(private db: Database.Database) {}

  insertResult(result: ScenarioResult) {
    this.db.prepare(`
      INSERT INTO scenario_progress (scenario_id, started_at, completed_at, score, max_score, choices, duration_seconds, twist_encountered, dismissed_early)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      result.scenarioId,
      result.startedAt,
      result.completedAt,
      result.score,
      result.maxScore,
      JSON.stringify(result.choices),
      result.durationSeconds,
      result.twistEncountered ? 1 : 0,
      result.dismissedEarly ? 1 : 0
    );
  }

  getResultsForDate(date: string): ScenarioResult[] {
    const rows = this.db.prepare(`
      SELECT * FROM scenario_progress
      WHERE date(started_at / 1000, 'unixepoch') = ?
      ORDER BY started_at DESC
    `).all(date) as any[];

    return rows.map(row => ({
      scenarioId: row.scenario_id,
      score: row.score,
      maxScore: row.max_score,
      choices: JSON.parse(row.choices),
      durationSeconds: row.duration_seconds,
      completed: row.completed_at !== null,
      dismissedEarly: row.dismissed_early === 1,
      twistEncountered: row.twist_encountered === 1,
      startedAt: row.started_at,
      completedAt: row.completed_at ?? 0,
    }));
  }

  getAllResults(): ScenarioResult[] {
    const rows = this.db.prepare(`
      SELECT * FROM scenario_progress ORDER BY started_at DESC LIMIT 100
    `).all() as any[];

    return rows.map(row => ({
      scenarioId: row.scenario_id,
      score: row.score,
      maxScore: row.max_score,
      choices: JSON.parse(row.choices),
      durationSeconds: row.duration_seconds,
      completed: row.completed_at !== null,
      dismissedEarly: row.dismissed_early === 1,
      twistEncountered: row.twist_encountered === 1,
      startedAt: row.started_at,
      completedAt: row.completed_at ?? 0,
    }));
  }

  getConceptMastery(concept: string): ConceptMastery | null {
    const row = this.db.prepare(`
      SELECT * FROM concept_mastery WHERE concept = ?
    `).get(concept) as any;

    if (!row) return null;
    return {
      concept: row.concept,
      easeFactor: row.ease_factor,
      intervalDays: row.interval_days,
      repetitions: row.repetitions,
      nextReviewDate: row.next_review_date,
      lastReviewDate: row.last_review_date,
      lastQuality: row.last_quality,
      wrongCount: row.wrong_count,
      correctCount: row.correct_count,
    };
  }

  upsertConceptMastery(mastery: ConceptMastery) {
    this.db.prepare(`
      INSERT INTO concept_mastery (concept, ease_factor, interval_days, repetitions, next_review_date, last_review_date, last_quality, wrong_count, correct_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(concept) DO UPDATE SET
        ease_factor = excluded.ease_factor,
        interval_days = excluded.interval_days,
        repetitions = excluded.repetitions,
        next_review_date = excluded.next_review_date,
        last_review_date = excluded.last_review_date,
        last_quality = excluded.last_quality,
        wrong_count = excluded.wrong_count,
        correct_count = excluded.correct_count
    `).run(
      mastery.concept,
      mastery.easeFactor,
      mastery.intervalDays,
      mastery.repetitions,
      mastery.nextReviewDate,
      mastery.lastReviewDate,
      mastery.lastQuality,
      mastery.wrongCount,
      mastery.correctCount
    );
  }

  getOverdueConcepts(): ConceptMastery[] {
    const now = new Date().toISOString().split('T')[0];
    const rows = this.db.prepare(`
      SELECT * FROM concept_mastery
      WHERE next_review_date <= ? OR next_review_date IS NULL
      ORDER BY last_quality ASC, next_review_date ASC
    `).all(now) as any[];

    return rows.map(row => ({
      concept: row.concept,
      easeFactor: row.ease_factor,
      intervalDays: row.interval_days,
      repetitions: row.repetitions,
      nextReviewDate: row.next_review_date,
      lastReviewDate: row.last_review_date,
      lastQuality: row.last_quality,
      wrongCount: row.wrong_count,
      correctCount: row.correct_count,
    }));
  }
}
