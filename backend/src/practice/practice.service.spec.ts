/**
 * Unit Tests for Practice Service
 * Feature: toeic-practice-platform
 *
 * Tests session creation, answer submission, session completion,
 * TOEIC score calculation, and auto-submit of unanswered questions.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { PracticeService } from './practice.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import { calculateToeicScore, isValidToeicScore } from './practice.scoring';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockPrismaService = {
  question: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  session: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  sessionAnswer: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    createMany: jest.fn(),
  },
  answerOption: {
    findFirst: jest.fn(),
  },
  featureFlag: {
    findUnique: jest.fn(),
  },
};

const mockRedisService = {
  get: jest.fn(),
  set: jest.fn(),
  getJson: jest.fn(),
  setJson: jest.fn(),
  del: jest.fn(),
  ttl: jest.fn(),
  publish: jest.fn(),
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeQuestion(partNumber: number, id: string = `q-${partNumber}`) {
  return {
    id,
    partNumber,
    questionText: `Question ${id}`,
    explanation: 'Explanation',
    isActive: true,
    deletedAt: null,
    toeicFormat: 'L_R',
    skill: 'READING',
    difficulty: 'MEDIUM',
    topic: 'Grammar',
    questionType: 'SINGLE_CHOICE',
    answerOptions: [
      { id: `ao-${id}-A`, label: 'A', content: 'Option A', isCorrect: true, questionId: id },
      { id: `ao-${id}-B`, label: 'B', content: 'Option B', isCorrect: false, questionId: id },
      { id: `ao-${id}-C`, label: 'C', content: 'Option C', isCorrect: false, questionId: id },
      { id: `ao-${id}-D`, label: 'D', content: 'Option D', isCorrect: false, questionId: id },
    ],
  };
}

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: 'session-1',
    userId: 'user-1',
    sessionType: 'PRACTICE',
    toeicFormat: 'L_R',
    selectedParts: [1, 2],
    totalQuestions: 5,
    correctCount: 0,
    incorrectCount: 0,
    accuracyPercentage: 0,
    timeTakenSeconds: 0,
    status: 'IN_PROGRESS',
    startedAt: new Date(),
    completedAt: null,
    expiresAt: null,
    timeLimitSeconds: null,
    elapsedSeconds: 0,
    checkpointData: null,
    ...overrides,
  };
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('PracticeService', () => {
  let service: PracticeService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PracticeService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(''),
          },
        },
      ],
    }).compile();

    service = module.get<PracticeService>(PracticeService);
  });

  // ─── Session Creation ─────────────────────────────────────────────────────

  describe('createSession', () => {
    it('should only include questions from selected parts', async () => {
      const part1Questions = [makeQuestion(1, 'q-1'), makeQuestion(1, 'q-2')];
      const part2Questions = [makeQuestion(2, 'q-3')];
      const allQuestions = [...part1Questions, ...part2Questions];

      mockPrismaService.question.findMany.mockResolvedValue(allQuestions);
      mockPrismaService.session.create.mockResolvedValue(
        makeSession({ totalQuestions: 3 }),
      );
      mockRedisService.setJson.mockResolvedValue(undefined);

      const dto = {
        sessionType: 'PRACTICE' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1, 2],
        questionCount: 3,
      };

      const result = await service.createSession(dto, 'user-1');

      // Verify DB query used selectedParts filter
      expect(mockPrismaService.question.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            partNumber: { in: [1, 2] },
          }),
        }),
      );

      expect(result).toBeDefined();
    });

    it('should throw VALIDATION_ERROR if FULL_TEST L_R is missing parts', async () => {
      const dto = {
        sessionType: 'FULL_TEST' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1, 2, 3], // Missing 4, 5, 6, 7
      };

      await expect(service.createSession(dto, 'user-1')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('should throw VALIDATION_ERROR if no questions found', async () => {
      mockPrismaService.question.findMany.mockResolvedValue([]);

      const dto = {
        sessionType: 'PRACTICE' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1],
      };

      await expect(service.createSession(dto, 'user-1')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('should use default questionCount of 20 for PRACTICE', async () => {
      const questions = Array.from({ length: 30 }, (_, i) => makeQuestion(1, `q-${i}`));
      mockPrismaService.question.findMany.mockResolvedValue(questions);
      mockPrismaService.session.create.mockResolvedValue(
        makeSession({ totalQuestions: 20 }),
      );
      mockRedisService.setJson.mockResolvedValue(undefined);

      const dto = {
        sessionType: 'PRACTICE' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1],
        // No questionCount — should default to 20
      };

      await service.createSession(dto, 'user-1');

      expect(mockPrismaService.session.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalQuestions: 20,
          }),
        }),
      );
    });

    it('should set timeLimitSeconds=7200 for FULL_TEST L_R', async () => {
      const questions = Array.from({ length: 200 }, (_, i) => makeQuestion(i % 7 + 1, `q-${i}`));
      mockPrismaService.question.findMany.mockResolvedValue(questions);
      mockPrismaService.session.create.mockResolvedValue(
        makeSession({ timeLimitSeconds: 7200 }),
      );
      mockRedisService.setJson.mockResolvedValue(undefined);

      const dto = {
        sessionType: 'FULL_TEST' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1, 2, 3, 4, 5, 6, 7],
      };

      await service.createSession(dto, 'user-1');

      expect(mockPrismaService.session.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            timeLimitSeconds: 7200,
          }),
        }),
      );
    });

    it('should not include isCorrect in answer options for active session', async () => {
      const questions = [makeQuestion(1, 'q-1')];
      mockPrismaService.question.findMany.mockResolvedValue(questions);
      mockPrismaService.session.create.mockResolvedValue(makeSession());
      mockRedisService.setJson.mockResolvedValue(undefined);

      const dto = {
        sessionType: 'PRACTICE' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1],
        questionCount: 1,
      };

      const result = await service.createSession(dto, 'user-1');

      // Questions should not have isCorrect in answerOptions
      result.questions.forEach((q: { answerOptions: Array<{ id: string; label: string; content: string; questionId: string }> }) => {
        q.answerOptions.forEach((opt) => {
          expect(opt).not.toHaveProperty('isCorrect');
        });
      });
    });

    it('should store checkpoint in Redis', async () => {
      const questions = [makeQuestion(1, 'q-1'), makeQuestion(1, 'q-2')];
      mockPrismaService.question.findMany.mockResolvedValue(questions);
      mockPrismaService.session.create.mockResolvedValue(
        makeSession({ id: 'session-abc' }),
      );
      mockRedisService.setJson.mockResolvedValue(undefined);

      const dto = {
        sessionType: 'PRACTICE' as const,
        toeicFormat: 'L_R' as const,
        selectedParts: [1],
        questionCount: 2,
      };

      await service.createSession(dto, 'user-1');

      expect(mockRedisService.setJson).toHaveBeenCalledWith(
        'session:checkpoint:session-abc',
        expect.objectContaining({
          questionIds: expect.any(Array),
          answeredIds: [],
        }),
        expect.any(Number),
      );
    });
  });

  // ─── Answer Submission ────────────────────────────────────────────────────

  describe('submitAnswer', () => {
    it('should correctly detect a correct answer', async () => {
      const session = makeSession();
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockPrismaService.sessionAnswer.findUnique.mockResolvedValue(null);
      mockPrismaService.answerOption.findFirst.mockResolvedValue({
        id: 'ao-1',
        label: 'A',
        isCorrect: true,
        questionId: 'q-1',
      });
      mockPrismaService.sessionAnswer.create.mockResolvedValue({
        id: 'sa-1',
        questionId: 'q-1',
        selectedAnswer: 'A',
        isCorrect: true,
        idempotencyKey: 'key-1',
      });
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1'],
        answeredIds: [],
      });
      mockRedisService.ttl.mockResolvedValue(3600);
      mockRedisService.setJson.mockResolvedValue(undefined);
      mockPrismaService.session.update.mockResolvedValue(session);

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'A',
        timeSpentSeconds: 30,
        idempotencyKey: 'key-1',
      };

      const result = await service.submitAnswer('session-1', dto, 'user-1');

      expect(result.isCorrect).toBe(true);
      expect(result.selectedAnswer).toBe('A');
    });

    it('should correctly detect an incorrect answer', async () => {
      const session = makeSession();
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockPrismaService.sessionAnswer.findUnique.mockResolvedValue(null);
      mockPrismaService.answerOption.findFirst.mockResolvedValue({
        id: 'ao-1',
        label: 'A',
        isCorrect: true,
        questionId: 'q-1',
      });
      mockPrismaService.sessionAnswer.create.mockResolvedValue({
        id: 'sa-1',
        questionId: 'q-1',
        selectedAnswer: 'B',
        isCorrect: false,
        idempotencyKey: 'key-2',
      });
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1'],
        answeredIds: [],
      });
      mockRedisService.ttl.mockResolvedValue(3600);
      mockRedisService.setJson.mockResolvedValue(undefined);
      mockPrismaService.session.update.mockResolvedValue(session);

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'B', // Wrong answer
        timeSpentSeconds: 30,
        idempotencyKey: 'key-2',
      };

      const result = await service.submitAnswer('session-1', dto, 'user-1');

      expect(result.isCorrect).toBe(false);
    });

    it('should return existing answer for duplicate idempotency key', async () => {
      const session = makeSession();
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockPrismaService.sessionAnswer.findUnique.mockResolvedValueOnce({
        id: 'sa-1',
        questionId: 'q-1',
        selectedAnswer: 'A',
        isCorrect: true,
        idempotencyKey: 'key-1',
      });

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'A',
        timeSpentSeconds: 30,
        idempotencyKey: 'key-1',
      };

      const result = await service.submitAnswer('session-1', dto, 'user-1');

      // Should return existing answer without creating a new one
      expect(result.idempotencyKey).toBe('key-1');
      expect(mockPrismaService.sessionAnswer.create).not.toHaveBeenCalled();
    });

    it('should throw SESSION_NOT_FOUND if session does not exist', async () => {
      mockPrismaService.session.findFirst.mockResolvedValue(null);

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'A',
        timeSpentSeconds: 0,
        idempotencyKey: 'key-1',
      };

      await expect(service.submitAnswer('non-existent', dto, 'user-1')).rejects.toMatchObject({
        code: 'SESSION_NOT_FOUND',
      });
    });

    it('should throw SESSION_ALREADY_COMPLETED if session is completed', async () => {
      const session = makeSession({ status: 'COMPLETED' });
      mockPrismaService.session.findFirst.mockResolvedValue(session);

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'A',
        timeSpentSeconds: 0,
        idempotencyKey: 'key-1',
      };

      await expect(service.submitAnswer('session-1', dto, 'user-1')).rejects.toMatchObject({
        code: 'SESSION_ALREADY_COMPLETED',
      });
    });

    it('should throw SESSION_EXPIRED if session has expired', async () => {
      const expiredAt = new Date(Date.now() - 1000); // 1 second ago
      const session = makeSession({ expiresAt: expiredAt });
      mockPrismaService.session.findFirst.mockResolvedValue(session);

      // Mock for auto-complete
      mockPrismaService.session.findUnique.mockResolvedValue({ status: 'IN_PROGRESS' });
      mockRedisService.getJson.mockResolvedValue({ questionIds: ['q-1'], answeredIds: [] });
      mockPrismaService.sessionAnswer.findMany.mockResolvedValue([]);
      mockPrismaService.sessionAnswer.createMany.mockResolvedValue({ count: 1 });
      mockPrismaService.question.findMany.mockResolvedValue([]);
      mockPrismaService.session.update.mockResolvedValue({ ...session, status: 'COMPLETED' });
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.publish.mockResolvedValue(1);

      const dto = {
        questionId: 'q-1',
        selectedAnswer: 'A',
        timeSpentSeconds: 0,
        idempotencyKey: 'key-1',
      };

      await expect(service.submitAnswer('session-1', dto, 'user-1')).rejects.toMatchObject({
        code: 'SESSION_EXPIRED',
      });
    });
  });

  // ─── Session Completion ───────────────────────────────────────────────────

  describe('completeSession', () => {
    it('should calculate correct stats: correct + incorrect = total', async () => {
      const session = makeSession({ totalQuestions: 5 });
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1', 'q-2', 'q-3', 'q-4', 'q-5'],
        answeredIds: ['q-1', 'q-2', 'q-3'],
      });
      mockPrismaService.sessionAnswer.findMany
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: true },
          { questionId: 'q-3', isCorrect: false },
        ])
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: true },
          { questionId: 'q-3', isCorrect: false },
          { questionId: 'q-4', isCorrect: false },
          { questionId: 'q-5', isCorrect: false },
        ]);
      mockPrismaService.sessionAnswer.createMany.mockResolvedValue({ count: 2 });
      mockPrismaService.question.findMany.mockResolvedValue([]);
      mockPrismaService.session.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...session, ...data }),
      );
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.publish.mockResolvedValue(1);

      const result = await service.completeSession('session-1', 'user-1');

      expect(result.correctCount + result.incorrectCount).toBe(session.totalQuestions);
    });

    it('should calculate accuracy percentage correctly', async () => {
      const session = makeSession({ totalQuestions: 4 });
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1', 'q-2', 'q-3', 'q-4'],
        answeredIds: ['q-1', 'q-2', 'q-3', 'q-4'],
      });
      mockPrismaService.sessionAnswer.findMany
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: true },
          { questionId: 'q-3', isCorrect: false },
          { questionId: 'q-4', isCorrect: false },
        ])
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: true },
          { questionId: 'q-3', isCorrect: false },
          { questionId: 'q-4', isCorrect: false },
        ]);
      mockPrismaService.sessionAnswer.createMany.mockResolvedValue({ count: 0 });
      mockPrismaService.question.findMany.mockResolvedValue([]);
      mockPrismaService.session.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...session, ...data }),
      );
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.publish.mockResolvedValue(1);

      const result = await service.completeSession('session-1', 'user-1');

      // 2 correct out of 4 = 50%
      expect(result.accuracyPercentage).toBe(50);
    });

    it('should auto-submit unanswered questions as incorrect', async () => {
      const session = makeSession({ totalQuestions: 3 });
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1', 'q-2', 'q-3'],
        answeredIds: ['q-1'],
      });
      // First call: existing answers
      mockPrismaService.sessionAnswer.findMany
        .mockResolvedValueOnce([{ questionId: 'q-1', isCorrect: true }])
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: false },
          { questionId: 'q-3', isCorrect: false },
        ]);
      mockPrismaService.sessionAnswer.createMany.mockResolvedValue({ count: 2 });
      mockPrismaService.question.findMany.mockResolvedValue([]);
      mockPrismaService.session.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...session, ...data }),
      );
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.publish.mockResolvedValue(1);

      const result = await service.completeSession('session-1', 'user-1');

      // q-2 and q-3 should be auto-submitted as incorrect
      expect(mockPrismaService.sessionAnswer.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({ questionId: 'q-2', isCorrect: false, selectedAnswer: null }),
            expect.objectContaining({ questionId: 'q-3', isCorrect: false, selectedAnswer: null }),
          ]),
        }),
      );

      expect(result.incorrectCount).toBe(2);
    });

    it('should throw SESSION_ALREADY_COMPLETED if session is already done', async () => {
      const session = makeSession({ status: 'COMPLETED' });
      mockPrismaService.session.findFirst.mockResolvedValue(session);

      await expect(service.completeSession('session-1', 'user-1')).rejects.toMatchObject({
        code: 'SESSION_ALREADY_COMPLETED',
      });
    });

    it('should publish session.completed event', async () => {
      const session = makeSession({ totalQuestions: 2 });
      mockPrismaService.session.findFirst.mockResolvedValue(session);
      mockRedisService.getJson.mockResolvedValue({
        questionIds: ['q-1', 'q-2'],
        answeredIds: ['q-1', 'q-2'],
      });
      mockPrismaService.sessionAnswer.findMany
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: false },
        ])
        .mockResolvedValueOnce([
          { questionId: 'q-1', isCorrect: true },
          { questionId: 'q-2', isCorrect: false },
        ]);
      mockPrismaService.sessionAnswer.createMany.mockResolvedValue({ count: 0 });
      mockPrismaService.question.findMany.mockResolvedValue([]);
      mockPrismaService.session.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...session, ...data }),
      );
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.publish.mockResolvedValue(1);

      await service.completeSession('session-1', 'user-1');

      expect(mockRedisService.publish).toHaveBeenCalledWith(
        'events:session.completed',
        expect.stringContaining('session-1'),
      );
    });
  });

  // ─── TOEIC Score Calculation ──────────────────────────────────────────────

  describe('calculateToeicScore', () => {
    it('should return score in valid range 10-990', () => {
      const result = calculateToeicScore(50, 50);
      expect(isValidToeicScore(result.totalScore)).toBe(true);
    });

    it('should return minimum score of 10 for 0 correct answers', () => {
      const result = calculateToeicScore(0, 0);
      expect(result.totalScore).toBeGreaterThanOrEqual(10);
      expect(result.listeningScore).toBeGreaterThanOrEqual(5);
      expect(result.readingScore).toBeGreaterThanOrEqual(5);
    });

    it('should return maximum score of 990 for 100 correct answers', () => {
      const result = calculateToeicScore(100, 100);
      expect(result.totalScore).toBeLessThanOrEqual(990);
      expect(result.listeningScore).toBeLessThanOrEqual(495);
      expect(result.readingScore).toBeLessThanOrEqual(495);
    });

    it('should be monotonically non-decreasing', () => {
      const score1 = calculateToeicScore(30, 30);
      const score2 = calculateToeicScore(60, 60);
      const score3 = calculateToeicScore(90, 90);

      expect(score2.totalScore).toBeGreaterThanOrEqual(score1.totalScore);
      expect(score3.totalScore).toBeGreaterThanOrEqual(score2.totalScore);
    });

    it('should calculate listening and reading scores independently', () => {
      const result = calculateToeicScore(100, 0);
      expect(result.listeningScore).toBe(495);
      expect(result.readingScore).toBe(5);
    });
  });
});
