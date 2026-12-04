import { ConceptMastery } from '../types';

const MIN_EASE = 1.3;
const DEFAULT_EASE = 2.5;

export function createInitialMastery(concept: string): ConceptMastery {
  return {
    concept,
    easeFactor: DEFAULT_EASE,
    intervalDays: 1,
    repetitions: 0,
    nextReviewDate: new Date().toISOString().split('T')[0],
    lastReviewDate: null,
    lastQuality: 0,
    wrongCount: 0,
    correctCount: 0,
  };
}

export function updateMastery(mastery: ConceptMastery, quality: number): ConceptMastery {
  // quality: 0-5 (0=complete blackout, 5=perfect)
  const isCorrect = quality >= 3;

  let newInterval: number;
  let newEase: number;
  let newRepetitions: number;

  if (!isCorrect) {
    newRepetitions = 0;
    newInterval = 1;
    newEase = Math.max(MIN_EASE, mastery.easeFactor - 0.2);
  } else {
    newRepetitions = mastery.repetitions + 1;
    if (newRepetitions === 1) {
      newInterval = 1;
    } else if (newRepetitions === 2) {
      newInterval = 3;
    } else {
      newInterval = Math.round(mastery.intervalDays * mastery.easeFactor);
    }
    newEase = mastery.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    newEase = Math.max(MIN_EASE, newEase);
  }

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + newInterval);

  return {
    concept: mastery.concept,
    easeFactor: newEase,
    intervalDays: newInterval,
    repetitions: newRepetitions,
    nextReviewDate: nextDate.toISOString().split('T')[0],
    lastReviewDate: new Date().toISOString().split('T')[0],
    lastQuality: quality,
    wrongCount: mastery.wrongCount + (isCorrect ? 0 : 1),
    correctCount: mastery.correctCount + (isCorrect ? 1 : 0),
  };
}
