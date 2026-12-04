import { ScenarioChoice } from '../types';

export function computeQuality(score: number, maxScore: number, dismissedEarly: boolean): number {
  const pct = maxScore > 0 ? score / maxScore : 0;
  if (dismissedEarly) return Math.min(2, Math.floor(pct * 3));
  if (pct >= 0.9) return 5;
  if (pct >= 0.7) return 4;
  if (pct >= 0.5) return 3;
  if (pct >= 0.3) return 2;
  return 1;
}

export function extractConceptScores(choices: ScenarioChoice[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (const choice of choices) {
    for (const tag of choice.tags) {
      const existing = map.get(tag) ?? [];
      existing.push(choice.score);
      map.set(tag, existing);
    }
  }
  return map;
}
