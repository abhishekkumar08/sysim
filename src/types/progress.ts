export interface SessionProgress {
  scenarioId: string;
  currentStepId: string;
  score: number;
  maxPossibleScore: number;
  choices: string[];
  startedAt: number;
  elapsedSeconds: number;
  completed: boolean;
  dismissedEarly: boolean;
  twistEncountered: boolean;
}

export interface DailyBudget {
  date: string;
  usedSeconds: number;
  scenariosCompleted: number;
  lastScenarioEndTs: number;
}

export interface ConceptMastery {
  concept: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string | null;
  lastReviewDate: string | null;
  lastQuality: number;
  wrongCount: number;
  correctCount: number;
}

export interface ScenarioResult {
  scenarioId: string;
  score: number;
  maxScore: number;
  choices: string[];
  durationSeconds: number;
  completed: boolean;
  dismissedEarly: boolean;
  twistEncountered: boolean;
  startedAt: number;
  completedAt: number;
}
