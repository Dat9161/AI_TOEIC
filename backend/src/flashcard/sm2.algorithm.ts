// SM-2 Spaced Repetition Algorithm
// Reference: https://www.supermemo.com/en/blog/application-of-a-computer-to-improve-the-results-obtained-in-working-with-the-supermemo-method

export type FlashcardRating = 'Easy' | 'Medium' | 'Hard';

export interface SM2State {
  intervalDays: number;
  easeFactor: number;
  repetitionCount: number;
}

export interface SM2Result {
  newIntervalDays: number;
  newEaseFactor: number;
  newRepetitionCount: number;
  nextReviewDate: Date;
}

const EASE_FACTOR_MIN = 1.3;
const EASE_FACTOR_INITIAL = 2.5;
const INTERVAL_INITIAL = 1;

export function applyRating(state: SM2State, rating: FlashcardRating): SM2Result {
  let { intervalDays, easeFactor, repetitionCount } = state;

  switch (rating) {
    case 'Easy':
      intervalDays = Math.round(intervalDays * easeFactor);
      easeFactor = Math.min(Math.round((easeFactor + 0.1) * 100) / 100, 5.0);
      break;
    case 'Medium':
      // interval stays the same, ease_factor unchanged
      break;
    case 'Hard':
      intervalDays = Math.max(1, Math.floor(intervalDays * 0.5));
      // Round to 2 decimal places to avoid floating-point drift (e.g. 1.3000000001)
      easeFactor = Math.max(EASE_FACTOR_MIN, Math.round((easeFactor - 0.2) * 100) / 100);
      break;
  }

  repetitionCount += 1;

  const nextReviewDate = new Date();
  nextReviewDate.setDate(nextReviewDate.getDate() + intervalDays);
  nextReviewDate.setHours(0, 0, 0, 0); // Start of day

  return {
    newIntervalDays: intervalDays,
    newEaseFactor: easeFactor,
    newRepetitionCount: repetitionCount,
    nextReviewDate,
  };
}

export function createInitialState(): SM2State {
  return {
    intervalDays: INTERVAL_INITIAL,
    easeFactor: EASE_FACTOR_INITIAL,
    repetitionCount: 0,
  };
}
