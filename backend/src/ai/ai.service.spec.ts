/**
 * Unit Tests for AI Service
 * Feature: toeic-practice-platform
 *
 * Tests cache hit/miss behavior, rate limiting, prompt rendering,
 * and feature flag enforcement.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { AIService } from './ai.service';
import { AIPromptService } from './ai.prompt.service';
import { AIRateLimitService } from './ai.rate-limit.service';
import { AIUsageLogService } from './ai.usage-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockQueue = {
  add: jest.fn(),
  getJob: jest.fn(),
};

const mockPrismaService = {
  featureFlag: {
    findUnique: jest.fn(),
  },
  question: {
    findFirst: jest.fn(),
  },
  aIExplanation: {
    findFirst: jest.fn(),
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  aIChatSession: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  aIChatMessage: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  aIUsageLog: {
    create: jest.fn(),
  },
  aIPromptConfig: {
    findFirst: jest.fn(),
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
  incr: jest.fn(),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultValue?: string) => {
    const config: Record<string, string> = {
      AI_PROVIDER: 'openai',
      OPENAI_API_KEY: 'test-key',
      OPENAI_MODEL: 'gpt-4o-mini',
      AI_RATE_LIMIT_FREE: '50',
      AI_RATE_LIMIT_PREMIUM: '500',
      AI_DICT_CACHE_TTL_DAYS: '7',
    };
    return config[key] ?? defaultValue ?? '';
  }),
};

const mockAIRateLimitService = {
  checkAndIncrementRateLimit: jest.fn(),
};

const mockAIUsageLogService = {
  logUsage: jest.fn(),
};

const mockAIPromptService = {
  getActivePrompt: jest.fn(),
  renderPrompt: jest.fn(),
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeDictionaryResult() {
  return {
    word: 'test',
    ipa: '/tɛst/',
    partOfSpeech: 'noun',
    definitionEn: 'A procedure to assess quality',
    definitionVi: 'Bài kiểm tra',
    examples: ['This is a test.', 'Run the test.'],
    synonyms: ['exam', 'trial', 'check'],
    antonyms: ['answer', 'solution'],
  };
}

function makeQuestion() {
  return {
    id: 'q-1',
    questionText: 'What is the correct answer?',
    partNumber: 5,
    isActive: true,
    deletedAt: null,
    answerOptions: [
      { id: 'ao-1', label: 'A', content: 'Option A', isCorrect: true, questionId: 'q-1' },
      { id: 'ao-2', label: 'B', content: 'Option B', isCorrect: false, questionId: 'q-1' },
      { id: 'ao-3', label: 'C', content: 'Option C', isCorrect: false, questionId: 'q-1' },
      { id: 'ao-4', label: 'D', content: 'Option D', isCorrect: false, questionId: 'q-1' },
    ],
  };
}

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('AIService', () => {
  let service: AIService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIService,
        { provide: getQueueToken('ai-jobs'), useValue: mockQueue },
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: AIRateLimitService, useValue: mockAIRateLimitService },
        { provide: AIUsageLogService, useValue: mockAIUsageLogService },
        { provide: AIPromptService, useValue: mockAIPromptService },
      ],
    }).compile();

    service = module.get<AIService>(AIService);
  });

  // ─── Cache Hit ────────────────────────────────────────────────────────────

  describe('lookupDictionary — cache hit', () => {
    it('should return cached result without enqueuing a job', async () => {
      // Feature flag enabled
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
      // Rate limit not exceeded
      mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
      // Cache hit
      const cachedResult = makeDictionaryResult();
      mockRedisService.getJson.mockResolvedValue(cachedResult);

      const result = await service.lookupDictionary(
        { word: 'test' },
        'user-1',
        'FREE',
      );

      expect(result).toEqual({ cached: true, data: cachedResult });
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should normalize word before cache lookup', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
      mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
      mockRedisService.getJson.mockResolvedValue(makeDictionaryResult());

      await service.lookupDictionary({ word: '  TEST  ' }, 'user-1', 'FREE');

      // Should look up normalized word
      expect(mockRedisService.getJson).toHaveBeenCalledWith('ai:dict:test');
    });
  });

  // ─── Cache Miss ───────────────────────────────────────────────────────────

  describe('lookupDictionary — cache miss', () => {
    it('should enqueue a job when word is not cached', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
      mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
      // Cache miss
      mockRedisService.getJson.mockResolvedValue(null);
      mockQueue.add.mockResolvedValue({ id: 'job-123' });

      const result = await service.lookupDictionary(
        { word: 'vocabulary' },
        'user-1',
        'FREE',
      );

      expect(result).toMatchObject({
        cached: false,
        jobId: 'job-123',
        status: 'queued',
        estimatedWaitSeconds: 3,
      });
      expect(mockQueue.add).toHaveBeenCalledWith(
        'dictionary',
        expect.objectContaining({ word: 'vocabulary', userId: 'user-1' }),
        expect.objectContaining({ attempts: 3 }),
      );
    });
  });

  // ─── Rate Limit ───────────────────────────────────────────────────────────

  describe('lookupDictionary — rate limit', () => {
    it('should throw AI_RATE_LIMIT_EXCEEDED when limit is exceeded', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
      // Rate limit exceeded
      mockAIRateLimitService.checkAndIncrementRateLimit.mockRejectedValue(
        new AppException('AI_RATE_LIMIT_EXCEEDED', 'Daily AI request limit of 50 reached', 429),
      );

      await expect(
        service.lookupDictionary({ word: 'test' }, 'user-1', 'FREE'),
      ).rejects.toMatchObject({ code: 'AI_RATE_LIMIT_EXCEEDED' });

      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });

  // ─── Feature Flag Disabled ────────────────────────────────────────────────

  describe('lookupDictionary — feature flag disabled', () => {
    it('should throw FEATURE_DISABLED when ai_dictionary_enabled is false', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: false });

      await expect(
        service.lookupDictionary({ word: 'test' }, 'user-1', 'FREE'),
      ).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });

      expect(mockAIRateLimitService.checkAndIncrementRateLimit).not.toHaveBeenCalled();
      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });

  // ─── Prompt Rendering ─────────────────────────────────────────────────────

  describe('AIPromptService — prompt rendering', () => {
    let promptService: AIPromptService;

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AIPromptService,
          { provide: PrismaService, useValue: mockPrismaService },
        ],
      }).compile();

      promptService = module.get<AIPromptService>(AIPromptService);
    });

    it('should replace all template variables correctly', () => {
      const template = 'Hello {{name}}, your score is {{score}}.';
      const result = promptService.renderPrompt(template, {
        name: 'Alice',
        score: '95',
      });
      expect(result).toBe('Hello Alice, your score is 95.');
    });

    it('should replace missing variables with empty string', () => {
      const template = 'Word: {{word}}, Context: {{context}}';
      const result = promptService.renderPrompt(template, { word: 'test' });
      expect(result).toBe('Word: test, Context: ');
    });

    it('should handle multiple occurrences of the same variable', () => {
      const template = '{{word}} is {{word}}';
      const result = promptService.renderPrompt(template, { word: 'great' });
      expect(result).toBe('great is great');
    });

    it('should return default DICTIONARY prompt when no DB config exists', async () => {
      mockPrismaService.aIPromptConfig.findFirst.mockResolvedValue(null);
      const prompt = await promptService.getActivePrompt('DICTIONARY' as any);
      expect(prompt).toContain('dictionary assistant');
      expect(prompt).toContain('{{word}}');
    });

    it('should return default EXPLANATION prompt when no DB config exists', async () => {
      mockPrismaService.aIPromptConfig.findFirst.mockResolvedValue(null);
      const prompt = await promptService.getActivePrompt('EXPLANATION' as any);
      expect(prompt).toContain('TOEIC expert tutor');
      expect(prompt).toContain('{{questionText}}');
    });

    it('should return DB prompt when active config exists', async () => {
      const customTemplate = 'Custom prompt for {{word}}';
      mockPrismaService.aIPromptConfig.findFirst.mockResolvedValue({
        promptTemplate: customTemplate,
        isActive: true,
        version: 2,
      });
      const prompt = await promptService.getActivePrompt('DICTIONARY' as any);
      expect(prompt).toBe(customTemplate);
    });
  });

  // ─── Job Status ───────────────────────────────────────────────────────────

  describe('getJobStatus', () => {
    it('should throw AI_JOB_NOT_FOUND when job does not exist', async () => {
      mockQueue.getJob.mockResolvedValue(null);

      await expect(service.getJobStatus('non-existent')).rejects.toMatchObject({
        code: 'AI_JOB_NOT_FOUND',
      });
    });

    it('should return queued status for waiting job', async () => {
      mockQueue.getJob.mockResolvedValue({
        id: 'job-1',
        getState: jest.fn().mockResolvedValue('waiting'),
        returnvalue: null,
        failedReason: null,
      });

      const result = await service.getJobStatus('job-1');
      expect(result).toEqual({ jobId: 'job-1', status: 'queued' });
    });

    it('should return completed status with result', async () => {
      const dictionaryResult = makeDictionaryResult();
      mockQueue.getJob.mockResolvedValue({
        id: 'job-1',
        getState: jest.fn().mockResolvedValue('completed'),
        returnvalue: dictionaryResult,
        failedReason: null,
      });

      const result = await service.getJobStatus('job-1');
      expect(result).toEqual({
        jobId: 'job-1',
        status: 'completed',
        result: dictionaryResult,
      });
    });

    it('should return failed status with error reason', async () => {
      mockQueue.getJob.mockResolvedValue({
        id: 'job-1',
        getState: jest.fn().mockResolvedValue('failed'),
        returnvalue: null,
        failedReason: 'AI provider unavailable',
      });

      const result = await service.getJobStatus('job-1');
      expect(result).toEqual({
        jobId: 'job-1',
        status: 'failed',
        error: 'AI provider unavailable',
      });
    });
  });

  // ─── Explain Question ─────────────────────────────────────────────────────

  describe('explainQuestion', () => {
    it('should throw FEATURE_DISABLED when ai_explanation_enabled is false', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: false });

      await expect(
        service.explainQuestion('q-1', 'user-1', 'FREE'),
      ).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
    });

    it('should return existing explanation without calling AI', async () => {
      mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
      mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
      mockPrismaService.question.findFirst.mockResolvedValue(makeQuestion());
      const existingExplanation = {
        id: 'exp-1',
        questionId: 'q-1',
        userId: 'user-1',
        explanationText: '{"correctAnswerRationale":"A is correct"}',
        tokenCount: 100,
        isFlagged: false,
        createdAt: new Date(),
      };
      mockPrismaService.aIExplanation.findFirst.mockResolvedValue(existingExplanation);

      const result = await service.explainQuestion('q-1', 'user-1', 'FREE');

      expect(result).toEqual(existingExplanation);
    });
  });

  // ─── Flag Explanation ─────────────────────────────────────────────────────

  describe('flagExplanation', () => {
    it('should throw AI_JOB_NOT_FOUND when explanation does not exist', async () => {
      mockPrismaService.aIExplanation.findUnique.mockResolvedValue(null);

      await expect(service.flagExplanation('non-existent')).rejects.toMatchObject({
        code: 'AI_JOB_NOT_FOUND',
      });
    });

    it('should set isFlagged = true and return success message', async () => {
      mockPrismaService.aIExplanation.findUnique.mockResolvedValue({
        id: 'exp-1',
        isFlagged: false,
      });
      mockPrismaService.aIExplanation.update.mockResolvedValue({
        id: 'exp-1',
        isFlagged: true,
      });

      const result = await service.flagExplanation('exp-1');

      expect(result).toEqual({ message: 'Report submitted successfully' });
      expect(mockPrismaService.aIExplanation.update).toHaveBeenCalledWith({
        where: { id: 'exp-1' },
        data: { isFlagged: true },
      });
    });
  });
});
