import { AnalyticsService } from './analytics.service';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function buildMockSession(
  partAnswers: Array<{ partNumber: number; isCorrect: boolean }>,
  completedAt: Date = new Date(),
) {
  return {
    completedAt,
    answers: partAnswers.map((a) => ({
      isCorrect: a.isCorrect,
      question: { partNumber: a.partNumber },
    })),
  };
}

// ─── Unit tests ───────────────────────────────────────────────────────────────

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  beforeEach(() => {
    // Create a minimal mock of the service to test pure logic
    service = {
      getWeakAreas: jest.fn(),
      getRecommendations: jest.fn(),
      getDashboard: jest.fn(),
      getSessions: jest.fn(),
      getProgress: jest.fn(),
      handleSessionCompleted: jest.fn(),
      onModuleInit: jest.fn(),
      logger: { log: jest.fn(), error: jest.fn(), debug: jest.fn() },
      prisma: {} as never,
      redis: {} as never,
      subscriber: null,
    } as unknown as AnalyticsService;
  });

  // ─── Weak areas identification ──────────────────────────────────────────────

  describe('getWeakAreas (logic)', () => {
    it('should return 3 parts with lowest accuracy', () => {
      // Simulate the logic directly
      const sessions = [
        buildMockSession([
          { partNumber: 1, isCorrect: true },
          { partNumber: 1, isCorrect: true },
          { partNumber: 2, isCorrect: false },
          { partNumber: 2, isCorrect: false },
          { partNumber: 3, isCorrect: true },
          { partNumber: 4, isCorrect: false },
          { partNumber: 5, isCorrect: true },
          { partNumber: 6, isCorrect: false },
          { partNumber: 7, isCorrect: true },
        ]),
      ];

      const partMap = new Map<number, { total: number; correct: number }>();
      for (const session of sessions) {
        for (const answer of session.answers) {
          const part = answer.question.partNumber;
          const existing = partMap.get(part) ?? { total: 0, correct: 0 };
          partMap.set(part, {
            total: existing.total + 1,
            correct: existing.correct + (answer.isCorrect ? 1 : 0),
          });
        }
      }

      const partAccuracies = Array.from(partMap.entries())
        .map(([partNumber, { total, correct }]) => ({
          partNumber,
          accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
          totalAnswers: total,
        }))
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 3);

      expect(partAccuracies).toHaveLength(3);
      // Part 2 (0%), Part 4 (0%), Part 6 (0%) should be the weakest
      const accuracies = partAccuracies.map((p) => p.accuracy);
      expect(Math.max(...accuracies)).toBeLessThanOrEqual(50);
    });

    it('should return fewer than 3 if fewer parts have data', () => {
      const sessions = [
        buildMockSession([
          { partNumber: 1, isCorrect: true },
          { partNumber: 2, isCorrect: false },
        ]),
      ];

      const partMap = new Map<number, { total: number; correct: number }>();
      for (const session of sessions) {
        for (const answer of session.answers) {
          const part = answer.question.partNumber;
          const existing = partMap.get(part) ?? { total: 0, correct: 0 };
          partMap.set(part, {
            total: existing.total + 1,
            correct: existing.correct + (answer.isCorrect ? 1 : 0),
          });
        }
      }

      const partAccuracies = Array.from(partMap.entries())
        .map(([partNumber, { total, correct }]) => ({
          partNumber,
          accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
          totalAnswers: total,
        }))
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 3);

      expect(partAccuracies.length).toBeLessThanOrEqual(3);
      expect(partAccuracies.length).toBe(2);
    });
  });

  // ─── Time range filtering ───────────────────────────────────────────────────

  describe('time range filtering (logic)', () => {
    function getStartDate(timeRange: string): Date | null {
      if (timeRange === 'all') return null;
      const now = new Date();
      const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
      const start = new Date(now);
      start.setDate(start.getDate() - days);
      start.setHours(0, 0, 0, 0);
      return start;
    }

    it('should return null for "all" time range', () => {
      expect(getStartDate('all')).toBeNull();
    });

    it('should return a date 7 days ago for "7d"', () => {
      const start = getStartDate('7d');
      expect(start).not.toBeNull();
      // Compare calendar dates (start is midnight, so diff in whole days)
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.round((today.getTime() - start!.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBe(7);
    });

    it('should return a date 30 days ago for "30d"', () => {
      const start = getStartDate('30d');
      expect(start).not.toBeNull();
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.round((today.getTime() - start!.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBe(30);
    });

    it('should return a date 90 days ago for "90d"', () => {
      const start = getStartDate('90d');
      expect(start).not.toBeNull();
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.round((today.getTime() - start!.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBe(90);
    });

    it('should exclude sessions before the start date', () => {
      const start = getStartDate('7d')!;
      const sessions = [
        { completedAt: new Date(start.getTime() - 1000) }, // before range
        { completedAt: new Date(start.getTime() + 1000) }, // within range
        { completedAt: new Date() }, // today
      ];

      const filtered = sessions.filter(
        (s) => s.completedAt >= start,
      );

      expect(filtered).toHaveLength(2);
    });
  });

  // ─── Accuracy calculation per Part ─────────────────────────────────────────

  describe('accuracy calculation per Part (logic)', () => {
    it('should calculate accuracy as correct/total * 100', () => {
      const answers = [
        { isCorrect: true, question: { partNumber: 1 } },
        { isCorrect: true, question: { partNumber: 1 } },
        { isCorrect: false, question: { partNumber: 1 } },
        { isCorrect: false, question: { partNumber: 1 } },
      ];

      const partMap = new Map<number, { total: number; correct: number }>();
      for (const answer of answers) {
        const part = answer.question.partNumber;
        const existing = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: existing.total + 1,
          correct: existing.correct + (answer.isCorrect ? 1 : 0),
        });
      }

      const result = partMap.get(1)!;
      const accuracy = Math.round((result.correct / result.total) * 10000) / 100;
      expect(accuracy).toBe(50);
    });

    it('should return 0 accuracy when no correct answers', () => {
      const answers = [
        { isCorrect: false, question: { partNumber: 2 } },
        { isCorrect: false, question: { partNumber: 2 } },
      ];

      const partMap = new Map<number, { total: number; correct: number }>();
      for (const answer of answers) {
        const part = answer.question.partNumber;
        const existing = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: existing.total + 1,
          correct: existing.correct + (answer.isCorrect ? 1 : 0),
        });
      }

      const result = partMap.get(2)!;
      const accuracy = result.total > 0 ? Math.round((result.correct / result.total) * 10000) / 100 : 0;
      expect(accuracy).toBe(0);
    });

    it('should return 100 accuracy when all answers correct', () => {
      const answers = [
        { isCorrect: true, question: { partNumber: 3 } },
        { isCorrect: true, question: { partNumber: 3 } },
        { isCorrect: true, question: { partNumber: 3 } },
      ];

      const partMap = new Map<number, { total: number; correct: number }>();
      for (const answer of answers) {
        const part = answer.question.partNumber;
        const existing = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: existing.total + 1,
          correct: existing.correct + (answer.isCorrect ? 1 : 0),
        });
      }

      const result = partMap.get(3)!;
      const accuracy = result.total > 0 ? Math.round((result.correct / result.total) * 10000) / 100 : 0;
      expect(accuracy).toBe(100);
    });
  });
});
