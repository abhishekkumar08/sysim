import { Scenario, ScenarioChoice, ConceptMastery } from '../types';
import { ProgressRepository } from '../persistence/progress-repository';
import { computeQuality, extractConceptScores } from '../engine/scoring';
import { createInitialMastery, updateMastery } from './sm2-engine';

export class ConceptTracker {
  constructor(private progressRepo: ProgressRepository) {}

  processScenarioResult(
    choices: ScenarioChoice[],
    score: number,
    maxScore: number,
    dismissedEarly: boolean
  ) {
    const quality = computeQuality(score, maxScore, dismissedEarly);
    const conceptScores = extractConceptScores(choices);

    for (const [concept, scores] of conceptScores) {
      const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
      // Map average choice score (0-10) to concept quality (0-5)
      const conceptQuality = Math.round(avgScore / 2);

      const existing = this.progressRepo.getConceptMastery(concept);
      const mastery = existing ?? createInitialMastery(concept);
      const updated = updateMastery(mastery, conceptQuality);
      this.progressRepo.upsertConceptMastery(updated);
    }
  }

  getWeakConcepts(): string[] {
    const overdue = this.progressRepo.getOverdueConcepts();
    // Sort by lowest quality, then most overdue
    overdue.sort((a, b) => {
      if (a.lastQuality !== b.lastQuality) return a.lastQuality - b.lastQuality;
      return (a.nextReviewDate ?? '').localeCompare(b.nextReviewDate ?? '');
    });
    return overdue.map(m => m.concept);
  }

  recommendScenario(scenarios: Scenario[], weakConcepts: string[]): Scenario | null {
    if (weakConcepts.length === 0) {
      // No weak concepts — pick a random scenario the user hasn't done recently
      const randomIdx = Math.floor(Math.random() * scenarios.length);
      return scenarios[randomIdx] ?? null;
    }

    // Score each scenario by how many weak concepts it covers
    let bestScenario: Scenario | null = null;
    let bestScore = -1;

    for (const scenario of scenarios) {
      const overlap = scenario.concepts.filter(c => weakConcepts.includes(c)).length;
      if (overlap > bestScore) {
        bestScore = overlap;
        bestScenario = scenario;
      }
    }

    return bestScenario;
  }
}
