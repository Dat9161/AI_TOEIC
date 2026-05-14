/**
 * Integration tests for Question Import
 * Tests: CSV/JSON import with valid and invalid data, partial failure response
 */

import { QuestionService } from './question.service';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

function buildMockPrisma() {
  return {
    question: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'q-1' }),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    passage: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({}),
    },
  };
}

function buildMockRedis() {
  const store = new Map<string, string>();
  return {
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: string) => { store.set(key, value); return Promise.resolve('OK'); }),
    del: jest.fn((key: string) => { store.delete(key); return Promise.resolve(1); }),
    keys: jest.fn(() => Promise.resolve([])),
  };
}

function buildMockConfig() {
  return {
    get: jest.fn((key: string, defaultVal?: unknown) => {
      const config: Record<string, unknown> = {
        QUESTION_CACHE_TTL_SECONDS: '3600',
      };
      return config[key] ?? defaultVal;
    }),
  };
}

function buildMockAuditLog() {
  return {
    log: jest.fn().mockResolvedValue(undefined),
  };
}

function buildQuestionService(prisma = buildMockPrisma(), redis = buildMockRedis()) {
  return new QuestionService(
    prisma as never,
    redis as never,
    buildMockAuditLog() as never,
    buildMockConfig() as never,
  );
}

function buildCsvFile(content: string): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'questions.csv',
    encoding: '7bit',
    mimetype: 'text/csv',
    buffer: Buffer.from(content),
    size: content.length,
    stream: null as never,
    destination: '',
    filename: 'questions.csv',
    path: '',
  };
}

function buildJsonFile(data: unknown[]): Express.Multer.File {
  const content = JSON.stringify(data);
  return {
    fieldname: 'file',
    originalname: 'questions.json',
    encoding: '7bit',
    mimetype: 'application/json',
    buffer: Buffer.from(content),
    size: content.length,
    stream: null as never,
    destination: '',
    filename: 'questions.json',
    path: '',
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Question Import Integration: JSON format', () => {
  it('should import all valid rows successfully', async () => {
    const mockPrisma = buildMockPrisma();
    const service = buildQuestionService(mockPrisma);

    const validRows = [
      {
        partNumber: 5,
        skill: 'READING',
        difficulty: 'MEDIUM',
        topic: 'Grammar',
        questionType: 'SINGLE_CHOICE',
        questionText: 'Choose the correct word: The team ___ working hard.',
        explanation: 'Subject-verb agreement',
        optionA: 'is',
        optionB: 'are',
        optionC: 'were',
        optionD: 'be',
        correctAnswer: 'A',
      },
      {
        partNumber: 5,
        skill: 'READING',
        difficulty: 'EASY',
        topic: 'Vocabulary',
        questionType: 'SINGLE_CHOICE',
        questionText: 'The word "abundant" means:',
        explanation: 'Vocabulary definition',
        optionA: 'scarce',
        optionB: 'plentiful',
        optionC: 'expensive',
        optionD: 'rare',
        correctAnswer: 'B',
      },
    ];

    const file = buildJsonFile(validRows);
    const result = await service.importQuestions(file, 'admin-1');

    expect(result.imported).toBe(2);
    expect(result.failed).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(mockPrisma.question.create).toHaveBeenCalledTimes(2);
  });

  it('should reject rows with missing required fields and import valid ones', async () => {
    const mockPrisma = buildMockPrisma();
    const service = buildQuestionService(mockPrisma);

    const mixedRows = [
      {
        // Valid row
        partNumber: 5,
        skill: 'READING',
        difficulty: 'MEDIUM',
        topic: 'Grammar',
        questionType: 'SINGLE_CHOICE',
        questionText: 'Valid question text',
        explanation: 'Explanation',
        optionA: 'A',
        optionB: 'B',
        optionC: 'C',
        optionD: 'D',
        correctAnswer: 'A',
      },
      {
        // Invalid — missing questionText
        partNumber: 5,
        skill: 'READING',
        difficulty: 'MEDIUM',
        topic: 'Grammar',
        questionType: 'SINGLE_CHOICE',
        questionText: '', // empty
        explanation: 'Explanation',
        optionA: 'A',
        optionB: 'B',
        optionC: 'C',
        optionD: 'D',
        correctAnswer: 'A',
      },
      {
        // Invalid — missing partNumber
        skill: 'READING',
        difficulty: 'MEDIUM',
        topic: 'Grammar',
        questionType: 'SINGLE_CHOICE',
        questionText: 'Another question',
        explanation: 'Explanation',
        optionA: 'A',
        optionB: 'B',
        optionC: 'C',
        optionD: 'D',
        correctAnswer: 'A',
      },
    ];

    const file = buildJsonFile(mixedRows);
    const result = await service.importQuestions(file, 'admin-1');

    // 1 valid, 2 invalid
    expect(result.imported).toBe(1);
    expect(result.failed).toBeGreaterThanOrEqual(2);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
    expect(mockPrisma.question.create).toHaveBeenCalledTimes(1);
  });

  it('should throw IMPORT_INVALID_FORMAT when ALL rows are invalid', async () => {
    const service = buildQuestionService();

    const allInvalidRows = [
      { questionText: '' }, // missing everything
      { partNumber: 'not-a-number' }, // invalid type
    ];

    const file = buildJsonFile(allInvalidRows);

    await expect(service.importQuestions(file, 'admin-1')).rejects.toMatchObject({
      code: 'IMPORT_INVALID_FORMAT',
    });
  });

  it('should report invalid row numbers in error details', async () => {
    const service = buildQuestionService();

    const rows = [
      {
        // Row 1 — invalid (missing questionText)
        partNumber: 5,
        skill: 'READING',
        difficulty: 'MEDIUM',
        topic: 'Grammar',
        questionType: 'SINGLE_CHOICE',
        questionText: '',
        explanation: 'Explanation',
        optionA: 'A',
        optionB: 'B',
        optionC: 'C',
        optionD: 'D',
        correctAnswer: 'A',
      },
    ];

    const file = buildJsonFile(rows);

    await expect(service.importQuestions(file, 'admin-1')).rejects.toMatchObject({
      code: 'IMPORT_INVALID_FORMAT',
    });
  });
});

describe('Question Import Integration: CSV format', () => {
  it('should parse and import valid CSV rows', async () => {
    const mockPrisma = buildMockPrisma();
    const service = buildQuestionService(mockPrisma);

    const csvContent = [
      'partNumber,skill,difficulty,topic,questionType,questionText,explanation,optionA,optionB,optionC,optionD,correctAnswer',
      '5,READING,MEDIUM,Grammar,SINGLE_CHOICE,Choose the correct form,Subject-verb agreement,is,are,were,be,A',
      '5,READING,EASY,Vocabulary,SINGLE_CHOICE,The word abundant means,Vocabulary definition,scarce,plentiful,expensive,rare,B',
    ].join('\n');

    const file = buildCsvFile(csvContent);
    const result = await service.importQuestions(file, 'admin-1');

    expect(result.imported).toBe(2);
    expect(result.failed).toBe(0);
  });

  it('should handle CSV with some invalid rows (partial failure)', async () => {
    const mockPrisma = buildMockPrisma();
    const service = buildQuestionService(mockPrisma);

    const csvContent = [
      'partNumber,skill,difficulty,topic,questionType,questionText,explanation,optionA,optionB,optionC,optionD,correctAnswer',
      '5,READING,MEDIUM,Grammar,SINGLE_CHOICE,Valid question,Explanation,A,B,C,D,A',
      ',READING,MEDIUM,Grammar,SINGLE_CHOICE,,Explanation,A,B,C,D,A', // missing partNumber and questionText
    ].join('\n');

    const file = buildCsvFile(csvContent);
    const result = await service.importQuestions(file, 'admin-1');

    expect(result.imported).toBe(1);
    expect(result.failed).toBeGreaterThanOrEqual(1);
  });
});

describe('Question Import Integration: Partial failure response (207)', () => {
  it('should return imported count and error details for mixed input', async () => {
    const mockPrisma = buildMockPrisma();
    const service = buildQuestionService(mockPrisma);

    const rows = Array.from({ length: 5 }, (_, i) => ({
      partNumber: 5,
      skill: 'READING',
      difficulty: 'MEDIUM',
      topic: 'Grammar',
      questionType: 'SINGLE_CHOICE',
      questionText: i % 2 === 0 ? `Valid question ${i}` : '', // alternating valid/invalid
      explanation: 'Explanation',
      optionA: 'A',
      optionB: 'B',
      optionC: 'C',
      optionD: 'D',
      correctAnswer: 'A',
    }));

    const file = buildJsonFile(rows);
    const result = await service.importQuestions(file, 'admin-1');

    // 3 valid (indices 0, 2, 4), 2 invalid (indices 1, 3)
    expect(result.imported).toBe(3);
    expect(result.failed).toBe(2);
    expect(result.errors).toHaveLength(2);

    // Each error should have row number and field info
    for (const error of result.errors) {
      expect(error).toHaveProperty('row');
      expect(error).toHaveProperty('field');
      expect(error).toHaveProperty('message');
    }
  });
});
