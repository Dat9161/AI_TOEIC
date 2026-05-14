/**
 * Integration tests for AI Module
 * Tests: dictionary lookup with mocked AI provider, cache behavior
 */

import { AIService } from './ai.service';
import { AppException } from '../common/exceptions/app.exception';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function buildMockPrisma() {
  return {
    featureFlag: {
      findUnique: jest.fn().mockResolvedValue({ flagKey: 'ai_dictionary_enabled', isEnabled: true }),
    },
    aIExplanation: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    aIChatSession: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    aIChatMessage: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
    },
    question: {
      findFirst: jest.fn(),
    },
  };
}

function buildMockRedis() {
  const store = new Map<string, string>();
  return {
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: string) => { store.set(key, value); return Promise.resolve('OK'); }),
    setex: jest.fn((key: string, _ttl: number, value: string) => { store.set(key, value); return Promise.resolve('OK'); }),
    del: jest.fn((key: string) => { store.delete(key); return Promise.resolve(1); }),
    incr: jest.fn(() => Promise.resolve(1)),
    expire: jest.fn(() => Promise.resolve(1)),
    publish: jest.fn(() => Promise.resolve(1)),
    getJson: jest.fn((key: string) => {
      const val = store.get(key);
      return Promise.resolve(val ? JSON.parse(val) : null);
    }),
    setJson: jest.fn((key: string, value: unknown, _ttl?: number) => {
      store.set(key, JSON.stringify(value));
      return Promise.resolve('OK');
    }),
    _store: store,
  };
}

function buildMockQueue() {
  return {
    add: jest.fn().mockResolvedValue({ id: 'job-123' }),
    getJob: jest.fn(),
  };
}

function buildMockPromptService() {
  return {
    getActivePrompt: jest.fn().mockResolvedValue('System: You are a helpful assistant.\n\nUser: {{questionText}}'),
    renderPrompt: jest.fn().mockReturnValue('System: You are a helpful assistant.\n\nUser: What does "abundant" mean?'),
  };
}

function buildMockRateLimitService() {
  return {
    checkAndIncrementRateLimit: jest.fn().mockResolvedValue(undefined),
  };
}

function buildMockUsageLogService() {
  return {
    logUsage: jest.fn().mockResolvedValue(undefined),
  };
}

function buildMockConfig() {
  return {
    get: jest.fn((key: string, defaultVal?: unknown) => {
      const config: Record<string, unknown> = {
        AI_PROVIDER: 'openai',
        OPENAI_API_KEY: 'test-key',
        OPENAI_MODEL: 'gpt-4o-mini',
        AI_DICT_CACHE_TTL: '604800',
      };
      return config[key] ?? defaultVal;
    }),
  };
}

function buildAiService(
  prisma = buildMockPrisma(),
  redis = buildMockRedis(),
  queue = buildMockQueue(),
) {
  return new AIService(
    queue as never,
    prisma as never,
    redis as never,
    buildMockPromptService() as never,
    buildMockRateLimitService() as never,
    buildMockUsageLogService() as never,
    buildMockConfig() as never,
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('AI Integration: Dictionary Lookup — Cache Behavior', () => {
  it('should return cached result without enqueuing a job', async () => {
    const mockRedis = buildMockRedis();
    const mockQueue = buildMockQueue();
    const service = buildAiService(undefined, mockRedis, mockQueue);

    const cachedResult = {
      word: 'abundant',
      definitionEn: 'existing or available in large quantities',
      definitionVi: 'dồi dào, phong phú',
      pronunciationIpa: 'əˈbʌndənt',
      partOfSpeech: 'adjective',
      exampleSentences: ['The region has abundant natural resources.'],
      synonyms: ['plentiful', 'ample'],
      antonyms: ['scarce', 'rare'],
    };

    // Pre-populate cache
    mockRedis._store.set('ai:dict:abundant', JSON.stringify(cachedResult));

    const result = await service.lookupDictionary(
      { word: 'abundant' },
      'user-123',
      'FREE',
    );

    expect(result.cached).toBe(true);
    expect(result.data).toEqual(cachedResult);
    // Queue should NOT be called
    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('should enqueue a job on cache miss', async () => {
    const mockRedis = buildMockRedis();
    const mockQueue = buildMockQueue();
    const service = buildAiService(undefined, mockRedis, mockQueue);

    // Cache is empty
    const result = await service.lookupDictionary(
      { word: 'ephemeral' },
      'user-123',
      'FREE',
    );

    expect(result.cached).toBe(false);
    expect(result).toHaveProperty('jobId');
    expect(result.status).toBe('queued');
    expect(mockQueue.add).toHaveBeenCalledWith(
      'dictionary',
      expect.objectContaining({ word: 'ephemeral' }),
      expect.any(Object),
    );
  });

  it('should normalize word to lowercase before cache lookup', async () => {
    const mockRedis = buildMockRedis();
    const mockQueue = buildMockQueue();
    const service = buildAiService(undefined, mockRedis, mockQueue);

    const cachedResult = {
      word: 'abundant',
      definitionEn: 'existing in large quantities',
      definitionVi: 'dồi dào',
      pronunciationIpa: 'əˈbʌndənt',
      partOfSpeech: 'adjective',
      exampleSentences: [],
      synonyms: [],
      antonyms: [],
    };

    // Cache stored with lowercase key
    mockRedis._store.set('ai:dict:abundant', JSON.stringify(cachedResult));

    // Lookup with uppercase — should still hit cache
    const result = await service.lookupDictionary(
      { word: 'ABUNDANT' },
      'user-123',
      'FREE',
    );

    expect(result.cached).toBe(true);
    expect(mockQueue.add).not.toHaveBeenCalled();
  });

  it('should throw when feature flag is disabled', async () => {
    const mockPrisma = buildMockPrisma();
    mockPrisma.featureFlag.findUnique.mockResolvedValue({
      flagKey: 'ai_dictionary_enabled',
      isEnabled: false,
    });

    const service = buildAiService(mockPrisma);

    await expect(
      service.lookupDictionary({ word: 'test' }, 'user-123', 'FREE'),
    ).rejects.toThrow(AppException);
  });

  it('should throw when rate limit is exceeded', async () => {
    const mockRateLimit = buildMockRateLimitService();
    mockRateLimit.checkAndIncrementRateLimit.mockRejectedValue(
      new AppException('AI_RATE_LIMIT_EXCEEDED', 'Daily AI request limit reached', 429),
    );

    const service = new AIService(
      buildMockQueue() as never,
      buildMockPrisma() as never,
      buildMockRedis() as never,
      buildMockPromptService() as never,
      mockRateLimit as never,
      buildMockUsageLogService() as never,
      buildMockConfig() as never,
    );

    await expect(
      service.lookupDictionary({ word: 'test' }, 'user-123', 'FREE'),
    ).rejects.toThrow(AppException);
  });
});

describe('AI Integration: Job Status', () => {
  it('should return queued status for waiting job', async () => {
    const mockQueue = buildMockQueue();
    mockQueue.getJob.mockResolvedValue({
      id: 'job-123',
      getState: jest.fn().mockResolvedValue('waiting'),
      returnvalue: null,
      failedReason: null,
    });

    const service = buildAiService(undefined, undefined, mockQueue);
    const result = await service.getJobStatus('job-123');

    expect(result.status).toBe('queued');
  });

  it('should return completed status with result', async () => {
    const mockQueue = buildMockQueue();
    const jobResult = { word: 'test', definitionEn: 'a test' };
    mockQueue.getJob.mockResolvedValue({
      id: 'job-456',
      getState: jest.fn().mockResolvedValue('completed'),
      returnvalue: jobResult,
      failedReason: null,
    });

    const service = buildAiService(undefined, undefined, mockQueue);
    const result = await service.getJobStatus('job-456');

    expect(result.status).toBe('completed');
    expect(result.result).toEqual(jobResult);
  });

  it('should throw when job not found', async () => {
    const mockQueue = buildMockQueue();
    mockQueue.getJob.mockResolvedValue(null);

    const service = buildAiService(undefined, undefined, mockQueue);

    await expect(service.getJobStatus('nonexistent')).rejects.toThrow(AppException);
  });
});
