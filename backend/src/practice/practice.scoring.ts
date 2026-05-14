/**
 * TOEIC L&R Score Estimation
 * Based on approximate conversion table.
 * Listening: 100 questions → 5–495 points
 * Reading: 100 questions → 5–495 points
 * Total: 10–990 points
 */

export interface ToeicScoreResult {
  listeningScore: number;
  readingScore: number;
  totalScore: number;
}

export function calculateToeicScore(
  listeningCorrect: number, // 0-100
  readingCorrect: number,   // 0-100
): ToeicScoreResult {
  // Approximate linear conversion (simplified)
  // Real TOEIC uses scaled scoring, this is an approximation
  const listeningScore = Math.round(
    Math.max(5, Math.min(495, (listeningCorrect / 100) * 490 + 5)),
  );
  const readingScore = Math.round(
    Math.max(5, Math.min(495, (readingCorrect / 100) * 490 + 5)),
  );
  const totalScore = listeningScore + readingScore;

  return {
    listeningScore,
    readingScore,
    totalScore: Math.max(10, Math.min(990, totalScore)),
  };
}

// Property: score is always in valid range
export function isValidToeicScore(score: number): boolean {
  return score >= 10 && score <= 990;
}

// Property: score is monotonically non-decreasing as correct answers increase
export function scoreIsMonotonic(correct1: number, correct2: number): boolean {
  if (correct1 > correct2) {
    const score1 = calculateToeicScore(correct1, correct1);
    const score2 = calculateToeicScore(correct2, correct2);
    return score1.totalScore >= score2.totalScore;
  }
  return true;
}
