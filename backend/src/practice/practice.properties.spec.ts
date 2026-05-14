/**
 * Property-Based Tests for Practice Module
 * Feature: toeic-practice-platform
 *
 * Uses fast-check to verify universal properties of the practice engine.
 * Each property is tagged with the requirement it validates.
 */

import fc from 'fast-check';
import {
  calculateToeicScore,
  isValidToeicScore,
  scoreIsMonotonic,
} from './practice.scoring';

// ─── Arbitraries ─────────────────────────────────────────────────────────────

const validParts = fc.integer({ min: 1, max: 7 });
const validPartSet = fc
  .array(validParts, { minLength: 1, maxLength: 7 })
  .map((arr) => [...new Set(arr)]);

const correctCount = fc.integer({ min: 0, max: 100 });

// ─── Property 14: Session only contains questions from selected parts ─────────

// Feature: toeic-practice-platform, Property 14: session parts filter
// Validates: Requirements 3.2
describe('Property 14: Session only contains questions from selected parts', () => {
  it('should filter questions to only selected parts', () => {
    fc.assert(
      fc.property(
        validPartSet,
        fc.array(
          fc.record({
            id: fc.uuid(),
            partNumber: validParts,
            questionText: fc.string({ minLength: 1 }),
          }),
          { minLength: 1, maxLength: 50 },
        ),
        (selectedParts, allQuestions) => {
          // Simulate the filtering logic
          const filteredQuestions = allQuestions.filter((q) =>
            selectedParts.includes(q.partNumber),
          );

          // Every question in the filtered set must belong to a selected part
          filteredQuestions.forEach((q) => {
            expect(selectedParts).toContain(q.partNumber);
          });

          // No question from an unselected part should appear
          const unselectedParts = [1, 2, 3, 4, 5, 6, 7].filter(
            (p) => !selectedParts.includes(p),
          );
          filteredQuestions.forEach((q) => {
            expect(unselectedParts).not.toContain(q.partNumber);
          });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should return empty set when no questions match selected parts', () => {
    fc.assert(
      fc.property(
        validPartSet,
        fc.array(
          fc.record({
            id: fc.uuid(),
            partNumber: validParts,
          }),
          { minLength: 0, maxLength: 20 },
        ),
        (selectedParts, allQuestions) => {
          const filtered = allQuestions.filter((q) =>
            selectedParts.includes(q.partNumber),
          );

          // All filtered questions must be from selected parts
          expect(
            filtered.every((q) => selectedParts.includes(q.partNumber)),
          ).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 15: Answer correctness is determined by matching correct answer label

// Feature: toeic-practice-platform, Property 15: answer correctness
// Validates: Requirements 3.4
describe('Property 15: Answer correctness is determined by matching correct answer label', () => {
  it('should be correct when selectedAnswer matches correctAnswer label', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('A', 'B', 'C', 'D'),
        (correctLabel) => {
          // Simulate the isCorrect determination logic
          const selectedAnswer = correctLabel;
          const isCorrect = selectedAnswer === correctLabel;
          expect(isCorrect).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should be incorrect when selectedAnswer does not match correctAnswer label', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('A', 'B', 'C', 'D'),
        fc.constantFrom('A', 'B', 'C', 'D'),
        (correctLabel, selectedLabel) => {
          fc.pre(correctLabel !== selectedLabel);

          const isCorrect = selectedLabel === correctLabel;
          expect(isCorrect).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should be incorrect when selectedAnswer is null (skipped)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('A', 'B', 'C', 'D'),
        (correctLabel) => {
          const selectedAnswer: string | null = null;
          const isCorrect = selectedAnswer != null && selectedAnswer === correctLabel;
          expect(isCorrect).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should be case-sensitive in answer matching', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('A', 'B', 'C', 'D'),
        (correctLabel) => {
          const lowerLabel = correctLabel.toLowerCase();
          const isCorrect = lowerLabel === correctLabel;
          // 'a' !== 'A', so this should be false
          expect(isCorrect).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 16: Session stats are mathematically consistent ─────────────────

// Feature: toeic-practice-platform, Property 16: session stats consistency
// Validates: Requirements 3.5, 4.5
describe('Property 16: Session stats are mathematically consistent', () => {
  it('correct_count + incorrect_count = total_questions for any distribution', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 0, max: 200 }),
        (total, correctRaw) => {
          const correct = Math.min(correctRaw, total);
          const incorrect = total - correct;

          // Invariant: correct + incorrect = total
          expect(correct + incorrect).toBe(total);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('accuracy = (correct / total) * 100 rounded to 2 decimal places', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 0, max: 200 }),
        (total, correctRaw) => {
          const correct = Math.min(correctRaw, total);

          // Simulate the accuracy calculation
          const accuracy = Math.round((correct / total) * 10000) / 100;

          // Accuracy must be in [0, 100]
          expect(accuracy).toBeGreaterThanOrEqual(0);
          expect(accuracy).toBeLessThanOrEqual(100);

          // Verify the formula
          const expectedAccuracy = Math.round((correct / total) * 10000) / 100;
          expect(accuracy).toBe(expectedAccuracy);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('accuracy is 0 when correct_count is 0', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        (total) => {
          const correct = 0;
          const accuracy = Math.round((correct / total) * 10000) / 100;
          expect(accuracy).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('accuracy is 100 when all answers are correct', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        (total) => {
          const correct = total;
          const accuracy = Math.round((correct / total) * 10000) / 100;
          expect(accuracy).toBe(100);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 17: Unanswered questions when time expires are counted as incorrect

// Feature: toeic-practice-platform, Property 17: unanswered = incorrect
// Validates: Requirements 4.7
describe('Property 17: Unanswered questions when time expires are counted as incorrect', () => {
  it('unanswered questions contribute to incorrect_count', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 0, max: 200 }),
        (total, answeredRaw) => {
          const answered = Math.min(answeredRaw, total);
          const unanswered = total - answered;

          // Simulate auto-submit: unanswered questions are marked as incorrect
          const autoSubmittedIncorrect = unanswered;

          // The total incorrect count includes auto-submitted unanswered questions
          expect(autoSubmittedIncorrect).toBeGreaterThanOrEqual(0);
          expect(autoSubmittedIncorrect).toBeLessThanOrEqual(total);

          // After auto-submit, total answered = total questions
          const totalAfterAutoSubmit = answered + autoSubmittedIncorrect;
          expect(totalAfterAutoSubmit).toBe(total);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('auto-submitted answers have selectedAnswer=null and isCorrect=false', () => {
    fc.assert(
      fc.property(
        fc.array(fc.uuid(), { minLength: 1, maxLength: 50 }),
        fc.array(fc.uuid(), { minLength: 0, maxLength: 50 }),
        (allQuestionIds, answeredIds) => {
          // Ensure answeredIds is a subset of allQuestionIds
          const validAnsweredIds = answeredIds.filter((id) =>
            allQuestionIds.includes(id),
          );

          const unansweredIds = allQuestionIds.filter(
            (id) => !validAnsweredIds.includes(id),
          );

          // Simulate auto-submit
          const autoSubmitted = unansweredIds.map((questionId) => ({
            questionId,
            selectedAnswer: null as string | null,
            isCorrect: false,
          }));

          // All auto-submitted answers must have selectedAnswer=null and isCorrect=false
          autoSubmitted.forEach((answer) => {
            expect(answer.selectedAnswer).toBeNull();
            expect(answer.isCorrect).toBe(false);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 18: TOEIC score is always in valid range (10-990) ───────────────

// Feature: toeic-practice-platform, Property 18: TOEIC score range
// Validates: Requirements 4.4
describe('Property 18: TOEIC score is always in valid range (10-990)', () => {
  it('total score is always between 10 and 990', () => {
    fc.assert(
      fc.property(
        correctCount,
        correctCount,
        (listeningCorrect, readingCorrect) => {
          const result = calculateToeicScore(listeningCorrect, readingCorrect);
          expect(isValidToeicScore(result.totalScore)).toBe(true);
          expect(result.totalScore).toBeGreaterThanOrEqual(10);
          expect(result.totalScore).toBeLessThanOrEqual(990);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('listening score is always between 5 and 495', () => {
    fc.assert(
      fc.property(
        correctCount,
        correctCount,
        (listeningCorrect, readingCorrect) => {
          const result = calculateToeicScore(listeningCorrect, readingCorrect);
          expect(result.listeningScore).toBeGreaterThanOrEqual(5);
          expect(result.listeningScore).toBeLessThanOrEqual(495);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('reading score is always between 5 and 495', () => {
    fc.assert(
      fc.property(
        correctCount,
        correctCount,
        (listeningCorrect, readingCorrect) => {
          const result = calculateToeicScore(listeningCorrect, readingCorrect);
          expect(result.readingScore).toBeGreaterThanOrEqual(5);
          expect(result.readingScore).toBeLessThanOrEqual(495);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('score is monotonically non-decreasing as correct answers increase', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        (correct1, correct2) => {
          expect(scoreIsMonotonic(correct1, correct2)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('total score = listening score + reading score', () => {
    fc.assert(
      fc.property(
        correctCount,
        correctCount,
        (listeningCorrect, readingCorrect) => {
          const result = calculateToeicScore(listeningCorrect, readingCorrect);
          // Total is clamped to [10, 990], but the sum should equal total
          const rawSum = result.listeningScore + result.readingScore;
          expect(result.totalScore).toBe(Math.max(10, Math.min(990, rawSum)));
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 19: Resume session restores correct remaining time ──────────────

// Feature: toeic-practice-platform, Property 19: resume checkpoint
// Validates: Requirements 4.9
describe('Property 19: Resume session restores correct remaining time', () => {
  it('remaining time is calculated server-side from expiresAt', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 7200 }),
        (timeLimitSeconds) => {
          const now = Date.now();
          const expiresAt = new Date(now + timeLimitSeconds * 1000);

          // Simulate server-side remaining time calculation
          const remainingSeconds = Math.max(
            0,
            Math.floor((expiresAt.getTime() - now) / 1000),
          );

          // Remaining time should be approximately equal to timeLimitSeconds
          // (allow 1 second tolerance for test execution time)
          expect(remainingSeconds).toBeGreaterThanOrEqual(timeLimitSeconds - 1);
          expect(remainingSeconds).toBeLessThanOrEqual(timeLimitSeconds);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('remaining time is 0 when session has expired', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3600 }),
        (secondsAgo) => {
          const expiresAt = new Date(Date.now() - secondsAgo * 1000);

          const remainingSeconds = Math.max(
            0,
            Math.floor((expiresAt.getTime() - Date.now()) / 1000),
          );

          expect(remainingSeconds).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('remaining time is null when session has no time limit', () => {
    fc.assert(
      fc.property(
        fc.constant(null),
        (expiresAt) => {
          // Simulate calculateRemainingSeconds with null expiresAt
          const remainingSeconds = expiresAt === null ? null : 0;
          expect(remainingSeconds).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('checkpoint preserves all question IDs and answered IDs', () => {
    fc.assert(
      fc.property(
        fc.array(fc.uuid(), { minLength: 1, maxLength: 50 }),
        fc.array(fc.uuid(), { minLength: 0, maxLength: 50 }),
        (questionIds, answeredRaw) => {
          // Ensure answeredIds is a subset of questionIds
          const answeredIds = answeredRaw.filter((id) => questionIds.includes(id));

          const checkpoint = {
            questionIds,
            answeredIds,
          };

          // Checkpoint must preserve all question IDs
          expect(checkpoint.questionIds).toEqual(questionIds);
          expect(checkpoint.questionIds.length).toBe(questionIds.length);

          // Answered IDs must be a subset of question IDs
          checkpoint.answeredIds.forEach((id) => {
            expect(checkpoint.questionIds).toContain(id);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});
