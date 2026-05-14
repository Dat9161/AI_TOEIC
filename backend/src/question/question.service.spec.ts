/**
 * Unit Tests for Question Service
 * Feature: toeic-practice-platform
 *
 * Tests validation logic, single-choice constraint, Listening requirement,
 * passage referential integrity, and import validation.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { QuestionService } from './question.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AppException } from '../common/exceptions/app.exception';
import { validateImportRow } from './question.validation';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockPrismaService = {
  question: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  passage: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
  },
  answerOption: {
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockRedisService = {
  getJson: jest.fn(),
  setJson: jest.fn(),
  keys: jest.fn(),
  delMany: jest.fn(),
};

const mockAuditLogService = {
  log: jest.fn(),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultVal?: string) => {
    if (key === 'QUESTION_CACHE_TTL_SECONDS') return '3600';
    return defaultVal;
  }),
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeValidCreateDto(overrides: Record<string, unknown> = {}) {
  return {
    toeicFormat: 'L_R',
    partNumber: 1,
    skill: 'READING',
    difficulty: 'MEDIUM',
    topic: 'Grammar',
    questionType: 'SINGLE_CHOICE',
    questionText: 'What is the correct answer?',
    explanation: 'Because A is correct.',
    answerOptions: [
      { label: 'A', content: 'Option A', isCorrect: true },
      { label: 'B', content: 'Option B', isCorrect: false },
      { label: 'C', content: 'Option C', isCorrect: false },
      { label: 'D', content: 'Option D', isCorrect: false },
    ],
    ...overrides,
  };
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('QuestionService', () => {
  let service: QuestionService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuestionService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: AuditLogService, useValue: mockAuditLogService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<QuestionService>(QuestionService);
  });

  // ─── validateQuestion: Listening without audioUrl ─────────────────────────

  describe('create — Listening validation', () => {
    it('should throw 422 if skill is LISTENING and audioUrl is missing', async () => {
      const dto = makeValidCreateDto({
        skill: 'LISTENING',
        audioUrl: undefined,
        transcript: 'Some transcript',
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toThrow(AppException);
    });

    it('should throw 422 if skill is LISTENING and transcript is missing', async () => {
      const dto = makeValidCreateDto({
        skill: 'LISTENING',
        audioUrl: 'https://example.com/audio.mp3',
        transcript: undefined,
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('should throw 422 if skill is LISTENING and both audioUrl and transcript are missing', async () => {
      const dto = makeValidCreateDto({
        skill: 'LISTENING',
        audioUrl: undefined,
        transcript: undefined,
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('should NOT throw if skill is LISTENING and both audioUrl and transcript are provided', async () => {
      const dto = makeValidCreateDto({
        skill: 'LISTENING',
        audioUrl: 'https://example.com/audio.mp3',
        transcript: 'Full transcript text',
        passageId: undefined,
      });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
    });

    it('should NOT throw for non-LISTENING skill without audioUrl', async () => {
      const dto = makeValidCreateDto({
        skill: 'READING',
        audioUrl: undefined,
        transcript: undefined,
        passageId: undefined,
      });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
    });
  });

  // ─── validateQuestion: Single-choice constraint ───────────────────────────

  describe('create — single-choice constraint', () => {
    it('should throw 422 if SINGLE_CHOICE has 0 correct answers', async () => {
      const dto = makeValidCreateDto({
        questionType: 'SINGLE_CHOICE',
        answerOptions: [
          { label: 'A', content: 'Option A', isCorrect: false },
          { label: 'B', content: 'Option B', isCorrect: false },
        ],
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'QUESTION_SINGLE_CHOICE_CONSTRAINT',
      });
    });

    it('should throw 422 if SINGLE_CHOICE has 2 correct answers', async () => {
      const dto = makeValidCreateDto({
        questionType: 'SINGLE_CHOICE',
        answerOptions: [
          { label: 'A', content: 'Option A', isCorrect: true },
          { label: 'B', content: 'Option B', isCorrect: true },
          { label: 'C', content: 'Option C', isCorrect: false },
        ],
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'QUESTION_SINGLE_CHOICE_CONSTRAINT',
      });
    });

    it('should throw 422 if SINGLE_CHOICE has 3 correct answers', async () => {
      const dto = makeValidCreateDto({
        questionType: 'SINGLE_CHOICE',
        answerOptions: [
          { label: 'A', content: 'Option A', isCorrect: true },
          { label: 'B', content: 'Option B', isCorrect: true },
          { label: 'C', content: 'Option C', isCorrect: true },
        ],
      });

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'QUESTION_SINGLE_CHOICE_CONSTRAINT',
      });
    });

    it('should NOT throw if SINGLE_CHOICE has exactly 1 correct answer', async () => {
      const dto = makeValidCreateDto({
        questionType: 'SINGLE_CHOICE',
        answerOptions: [
          { label: 'A', content: 'Option A', isCorrect: true },
          { label: 'B', content: 'Option B', isCorrect: false },
          { label: 'C', content: 'Option C', isCorrect: false },
          { label: 'D', content: 'Option D', isCorrect: false },
        ],
        passageId: undefined,
      });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
    });

    it('should NOT apply single-choice constraint to MULTIPLE_CHOICE', async () => {
      const dto = makeValidCreateDto({
        questionType: 'MULTIPLE_CHOICE',
        answerOptions: [
          { label: 'A', content: 'Option A', isCorrect: true },
          { label: 'B', content: 'Option B', isCorrect: true },
          { label: 'C', content: 'Option C', isCorrect: false },
        ],
        passageId: undefined,
      });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
    });
  });

  // ─── validateQuestion: Passage referential integrity ─────────────────────

  describe('create — passage referential integrity', () => {
    it('should throw 422 if passageId references a non-existent passage', async () => {
      const dto = makeValidCreateDto({ passageId: 'non-existent-uuid' });

      mockPrismaService.passage.findUnique.mockResolvedValue(null);

      await expect(service.create(dto as never, 'admin-id')).rejects.toMatchObject({
        code: 'QUESTION_INVALID_PASSAGE_REF',
      });
    });

    it('should NOT throw if passageId references an existing passage', async () => {
      const dto = makeValidCreateDto({ passageId: 'valid-passage-id' });

      mockPrismaService.passage.findUnique.mockResolvedValue({ id: 'valid-passage-id', content: 'Some passage' });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
    });

    it('should NOT check passage if passageId is not provided', async () => {
      const dto = makeValidCreateDto({ passageId: undefined });

      const mockQuestion = { id: 'q-1', ...dto, answerOptions: dto.answerOptions };
      mockPrismaService.$transaction.mockImplementation(async (fn: (tx: typeof mockPrismaService) => Promise<unknown>) => fn(mockPrismaService));
      mockPrismaService.question.create.mockResolvedValue(mockQuestion);
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      await expect(service.create(dto as never, 'admin-id')).resolves.toBeDefined();
      expect(mockPrismaService.passage.findUnique).not.toHaveBeenCalled();
    });
  });

  // ─── Import validation ────────────────────────────────────────────────────

  describe('validateImportRow', () => {
    it('should return error if questionText is missing', () => {
      const row = {
        partNumber: 1,
        correctAnswer: 'A',
        optionA: 'Option A',
        optionB: 'Option B',
      };
      const errors = validateImportRow(row, 1);
      expect(errors.some((e) => e.field === 'questionText')).toBe(true);
    });

    it('should return error if partNumber is missing', () => {
      const row = {
        questionText: 'What is this?',
        correctAnswer: 'A',
        optionA: 'Option A',
        optionB: 'Option B',
      };
      const errors = validateImportRow(row, 1);
      expect(errors.some((e) => e.field === 'partNumber')).toBe(true);
    });

    it('should return error if correctAnswer is missing', () => {
      const row = {
        questionText: 'What is this?',
        partNumber: 1,
        optionA: 'Option A',
        optionB: 'Option B',
      };
      const errors = validateImportRow(row, 1);
      expect(errors.some((e) => e.field === 'correctAnswer')).toBe(true);
    });

    it('should return error if fewer than 2 answer options are provided', () => {
      const row = {
        questionText: 'What is this?',
        partNumber: 1,
        correctAnswer: 'A',
        optionA: 'Option A',
        // optionB missing
      };
      const errors = validateImportRow(row, 1);
      expect(errors.some((e) => e.field === 'answerOptions')).toBe(true);
    });

    it('should return no errors for a valid row', () => {
      const row = {
        questionText: 'What is this?',
        partNumber: 1,
        correctAnswer: 'A',
        optionA: 'Option A',
        optionB: 'Option B',
      };
      const errors = validateImportRow(row, 1);
      expect(errors).toHaveLength(0);
    });

    it('should return error if partNumber is out of range', () => {
      const row = {
        questionText: 'What is this?',
        partNumber: 8,
        correctAnswer: 'A',
        optionA: 'Option A',
        optionB: 'Option B',
      };
      const errors = validateImportRow(row, 1);
      expect(errors.some((e) => e.field === 'partNumber')).toBe(true);
    });

    it('should return multiple errors for multiple missing fields', () => {
      const row = {};
      const errors = validateImportRow(row, 1);
      expect(errors.length).toBeGreaterThan(1);
    });
  });

  // ─── findOne ──────────────────────────────────────────────────────────────

  describe('findOne', () => {
    it('should throw 404 if question not found', async () => {
      mockPrismaService.question.findFirst.mockResolvedValue(null);

      await expect(service.findOne('non-existent-id')).rejects.toMatchObject({
        code: 'QUESTION_NOT_FOUND',
      });
    });

    it('should return question if found', async () => {
      const mockQuestion = {
        id: 'q-1',
        questionText: 'Test question',
        answerOptions: [],
        passage: null,
      };
      mockPrismaService.question.findFirst.mockResolvedValue(mockQuestion);

      const result = await service.findOne('q-1');
      expect(result).toEqual(mockQuestion);
    });
  });

  // ─── remove ───────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('should throw 404 if question not found or already deleted', async () => {
      mockPrismaService.question.findFirst.mockResolvedValue(null);

      await expect(service.remove('non-existent-id', 'admin-id')).rejects.toMatchObject({
        code: 'QUESTION_NOT_FOUND',
      });
    });

    it('should soft-delete question and write audit log', async () => {
      const mockQuestion = {
        id: 'q-1',
        questionText: 'Test question',
        deletedAt: null,
        answerOptions: [],
      };
      mockPrismaService.question.findFirst.mockResolvedValue(mockQuestion);
      mockPrismaService.question.update.mockResolvedValue({ ...mockQuestion, deletedAt: new Date() });
      mockRedisService.keys.mockResolvedValue([]);
      mockAuditLogService.log.mockResolvedValue(undefined);

      const result = await service.remove('q-1', 'admin-id');

      expect(result.message).toBe('Question deleted successfully');
      expect(mockPrismaService.question.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'q-1' },
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
      expect(mockAuditLogService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'Question' }),
      );
    });
  });
});
