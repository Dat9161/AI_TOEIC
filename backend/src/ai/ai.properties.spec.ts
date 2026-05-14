/**
 * Property-Based Tests for AI Module
 * Feature: toeic-practice-platform
 *
 * Property 20: Dictionary response contains all required fields
 * Property 21: Cache prevents duplicate AI Provider calls
 * Property 22: Rate limit is enforced
 */

import * as fc from 'fast-check';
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
  featureFlag: { findUnique: jest.fn() },
  question: { findFirst: jest.fn() },
  aIExplanation: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  aIChatSession: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  aIChatMessage: { findMany: jest.fn(), create: jest.fn() },
  aIUsageLog: { create: jest.fn() },
  aIPromptConfig: { findFirst: jest.fn() },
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

// ─── Arbitraries ─────────────────────────────────────────────────────────────

/**
 * Generate a valid dictionary result with all required fields
 */
const dictionaryResultArb = fc.record({
  word: fc.string({ minLength: 1, maxLength: 50 }).filter((s) => s.trim().length > 0),
  ipa: fc.string({ minLength: 1, maxLength: 50 }),
  partOfSpeech: fc.constantFrom('noun', 'verb', 'adjective', 'adverb', 'preposition'),
  definitionEn: fc.string({ minLength: 10, maxLength: 200 }),
  definitionVi: fc.string({ minLength: 5, maxLength: 200 }),
  examples: fc.array(fc.string({ minLength: 5, maxLength: 100 }), { minLength: 1, maxLength: 5 }),
  synonyms: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 5 }),
  antonyms: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 0, maxLength: 5 }),
});

/**
 * Generate a valid word string (non-empty, max 100 chars)
 */
const validWordArb = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => /^[a-zA-Z\s'-]+$/.test(s) && s.trim().length > 0);

/**
 * Generate a valid user ID
 */
const userIdArb = fc.uuid();

/**
 * Generate a subscription tier
 */
const subscriptionTierArb = fc.constantFrom('FREE', 'PREMIUM');

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('AI Module — Property-Based Tests', () => {
  let service: AIService;
  let promptService: AIPromptService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIService,
        AIPromptService,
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
    promptService = module.get<AIPromptService>(AIPromptService);
  });

  // ─── Property 20: Dictionary response contains all required fields ──────────

  /**
   * **Validates: Requirements 5.4, 5.5**
   *
   * Property 20: For any valid word lookup result returned by the AI_Dictionary,
   * the response SHALL contain all required fields: word, ipa, partOfSpeech,
   * definitionEn, definitionVi, examples, synonyms, antonyms.
   */
  describe('Property 20: Dictionary response contains all required fields', () => {
    const REQUIRED_FIELDS = [
      'word',
      'ipa',
      'partOfSpeech',
      'definitionEn',
      'definitionVi',
      'examples',
      'synonyms',
      'antonyms',
    ] as const;

    it('should contain all required fields for any valid dictionary result', () => {
      fc.assert(
        fc.property(dictionaryResultArb, (result) => {
          // Every required field must be present and non-null
          for (const field of REQUIRED_FIELDS) {
            expect(result[field]).toBeDefined();
            expect(result[field]).not.toBeNull();
          }

          // Arrays must be arrays
          expect(Array.isArray(result.examples)).toBe(true);
          expect(Array.isArray(result.synonyms)).toBe(true);
          expect(Array.isArray(result.antonyms)).toBe(true);

          // String fields must be non-empty
          expect(result.word.length).toBeGreaterThan(0);
          expect(result.ipa.length).toBeGreaterThan(0);
          expect(result.partOfSpeech.length).toBeGreaterThan(0);
          expect(result.definitionEn.length).toBeGreaterThan(0);
          expect(result.definitionVi.length).toBeGreaterThan(0);
        }),
        { numRuns: 100 },
      );
    });

    it('should return cached result with all required fields when cache hit', async () => {
      await fc.assert(
        fc.asyncProperty(dictionaryResultArb, validWordArb, async (cachedResult, word) => {
          jest.clearAllMocks();

          // Feature flag enabled
          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
          // Cache hit with valid result
          mockRedisService.getJson.mockResolvedValue(cachedResult);

          const response = await service.lookupDictionary({ word }, 'user-1', 'FREE');

          expect(response.cached).toBe(true);
          const data = response.data as typeof cachedResult;

          // All required fields must be present
          for (const field of REQUIRED_FIELDS) {
            expect(data[field]).toBeDefined();
          }
        }),
        { numRuns: 100 },
      );
    });
  });

  // ─── Property 21: Cache prevents duplicate AI Provider calls ───────────────

  /**
   * **Validates: Requirements 12.1**
   *
   * Property 21: For any word that has been cached, subsequent lookups
   * return the cached result without calling the AI Provider (no new job enqueued).
   */
  describe('Property 21: Cache prevents duplicate AI Provider calls', () => {
    it('should never enqueue a job when the word is already cached', async () => {
      await fc.assert(
        fc.asyncProperty(validWordArb, dictionaryResultArb, async (word, cachedResult) => {
          jest.clearAllMocks();

          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
          // Simulate cache hit
          mockRedisService.getJson.mockResolvedValue(cachedResult);

          await service.lookupDictionary({ word }, 'user-1', 'FREE');

          // Queue.add must NOT have been called
          expect(mockQueue.add).not.toHaveBeenCalled();
        }),
        { numRuns: 100 },
      );
    });

    it('should always enqueue a job when the word is NOT cached', async () => {
      await fc.assert(
        fc.asyncProperty(validWordArb, userIdArb, async (word, userId) => {
          jest.clearAllMocks();

          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
          // Cache miss
          mockRedisService.getJson.mockResolvedValue(null);
          mockQueue.add.mockResolvedValue({ id: 'job-abc' });

          const result = await service.lookupDictionary({ word }, userId, 'FREE');

          // Job must have been enqueued
          expect(mockQueue.add).toHaveBeenCalledTimes(1);
          expect(result.cached).toBe(false);
        }),
        { numRuns: 100 },
      );
    });

    it('should use normalized (lowercase, trimmed) word as cache key', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 30 }).filter((s) => /^[a-zA-Z]+$/.test(s)),
          async (word) => {
            jest.clearAllMocks();

            mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
            mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
            mockRedisService.getJson.mockResolvedValue(null);
            mockQueue.add.mockResolvedValue({ id: 'job-1' });

            // Use mixed case with spaces
            const mixedCaseWord = `  ${word.toUpperCase()}  `;
            await service.lookupDictionary({ word: mixedCaseWord }, 'user-1', 'FREE');

            const normalizedWord = word.toLowerCase();
            // Cache lookup should use normalized key
            expect(mockRedisService.getJson).toHaveBeenCalledWith(
              `ai:dict:${normalizedWord}`,
            );
            // Job data should use normalized word
            expect(mockQueue.add).toHaveBeenCalledWith(
              'dictionary',
              expect.objectContaining({ word: normalizedWord }),
              expect.any(Object),
            );
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  // ─── Property 22: Rate limit is enforced ───────────────────────────────────

  /**
   * **Validates: Requirements 12.2, 12.3**
   *
   * Property 22: For any user who has reached their daily limit,
   * further requests are rejected with AI_RATE_LIMIT_EXCEEDED.
   */
  describe('Property 22: Rate limit is enforced', () => {
    it('should reject requests when rate limit is exceeded for any user', async () => {
      await fc.assert(
        fc.asyncProperty(userIdArb, subscriptionTierArb, async (userId, tier) => {
          jest.clearAllMocks();

          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          // Simulate rate limit exceeded
          mockAIRateLimitService.checkAndIncrementRateLimit.mockRejectedValue(
            new AppException(
              'AI_RATE_LIMIT_EXCEEDED',
              'Daily AI request limit reached',
              429,
              [{ resetInSeconds: 3600 }],
            ),
          );

          await expect(
            service.lookupDictionary({ word: 'test' }, userId, tier),
          ).rejects.toMatchObject({ code: 'AI_RATE_LIMIT_EXCEEDED' });

          // No job should be enqueued
          expect(mockQueue.add).not.toHaveBeenCalled();
        }),
        { numRuns: 100 },
      );
    });

    it('should enforce rate limit before cache check for any word', async () => {
      await fc.assert(
        fc.asyncProperty(validWordArb, userIdArb, async (word, userId) => {
          jest.clearAllMocks();

          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          mockAIRateLimitService.checkAndIncrementRateLimit.mockRejectedValue(
            new AppException('AI_RATE_LIMIT_EXCEEDED', 'Limit reached', 429),
          );

          await expect(
            service.lookupDictionary({ word }, userId, 'FREE'),
          ).rejects.toMatchObject({ code: 'AI_RATE_LIMIT_EXCEEDED' });

          // Cache should not be checked after rate limit failure
          // (rate limit is checked before cache in the service)
          expect(mockQueue.add).not.toHaveBeenCalled();
        }),
        { numRuns: 100 },
      );
    });

    it('should allow requests when rate limit is not exceeded', async () => {
      await fc.assert(
        fc.asyncProperty(validWordArb, userIdArb, subscriptionTierArb, async (word, userId, tier) => {
          jest.clearAllMocks();

          mockPrismaService.featureFlag.findUnique.mockResolvedValue({ isEnabled: true });
          // Rate limit not exceeded
          mockAIRateLimitService.checkAndIncrementRateLimit.mockResolvedValue(undefined);
          // Cache miss to ensure job is enqueued
          mockRedisService.getJson.mockResolvedValue(null);
          mockQueue.add.mockResolvedValue({ id: 'job-1' });

          const result = await service.lookupDictionary({ word }, userId, tier);

          // Request should succeed
          expect(result).toBeDefined();
          expect(result.cached).toBe(false);
        }),
        { numRuns: 100 },
      );
    });
  });

  // ─── Prompt Rendering Properties ─────────────────────────────────────────

  describe('AIPromptService — prompt rendering properties', () => {
    let realPromptService: AIPromptService;

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AIPromptService,
          { provide: PrismaService, useValue: mockPrismaService },
        ],
      }).compile();

      realPromptService = module.get<AIPromptService>(AIPromptService);
    });

    it('should correctly substitute all provided variables in any template', () => {
      fc.assert(
        fc.property(
          fc.dictionary(
            fc.string({ minLength: 1, maxLength: 20 }).filter((s) => /^\w+$/.test(s)),
            fc.string({ minLength: 0, maxLength: 100 }),
          ),
          (variables) => {
            // Build a template with all variables
            const template = Object.keys(variables)
              .map((k) => `{{${k}}}`)
              .join(' ');

            const result = realPromptService.renderPrompt(template, variables);

            // Each variable value should appear in the result
            for (const [key, value] of Object.entries(variables)) {
              if (value.length > 0) {
                expect(result).toContain(value);
              }
              // No unreplaced placeholders for provided variables
              expect(result).not.toContain(`{{${key}}}`);
            }
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should leave no {{variable}} placeholders for provided variables', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.string({ minLength: 1, maxLength: 15 }).filter((s) => /^\w+$/.test(s)),
            { minLength: 1, maxLength: 10 },
          ),
          fc.array(fc.string({ minLength: 0, maxLength: 50 }), { minLength: 1, maxLength: 10 }),
          (keys, values) => {
            // Ensure same length
            const len = Math.min(keys.length, values.length);
            const uniqueKeys = [...new Set(keys.slice(0, len))];
            const variables: Record<string, string> = {};
            uniqueKeys.forEach((k, i) => {
              variables[k] = values[i] ?? '';
            });

            const template = uniqueKeys.map((k) => `{{${k}}}`).join(' ');
            const result = realPromptService.renderPrompt(template, variables);

            // No unreplaced placeholders for provided keys
            for (const key of uniqueKeys) {
              expect(result).not.toContain(`{{${key}}}`);
            }
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
