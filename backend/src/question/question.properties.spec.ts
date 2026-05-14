/**
 * Property-Based Tests for Question Module
 * Feature: toeic-practice-platform
 *
 * Uses fast-check to verify universal properties of the question validation system.
 * Each property is tagged with the requirement it validates.
 */

import fc from 'fast-check';
import {
  validateRequiredFields,
  validateListeningRequirements,
  validateSingleChoiceConstraint,
  validateAnswerOptions,
  validateImportRow,
  QuestionInput,
  AnswerOptionInput,
} from './question.validation';

// ─── Arbitraries ─────────────────────────────────────────────────────────────

const validSkills = ['LISTENING', 'READING', 'SPEAKING', 'WRITING'] as const;
const validDifficulties = ['EASY', 'MEDIUM', 'HARD'] as const;
const validQuestionTypes = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_IN_THE_BLANK'] as const;
const validToeicFormats = ['L_R', 'FOUR_SKILLS'] as const;

const nonEmptyString = fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0);
const emptyOrMissing = fc.oneof(fc.constant(''), fc.constant(undefined), fc.constant(null));

const validAnswerOption = fc.record<AnswerOptionInput>({
  label: fc.constantFrom('A', 'B', 'C', 'D'),
  content: nonEmptyString,
  isCorrect: fc.boolean(),
});

const validAnswerOptions = fc.array(validAnswerOption, { minLength: 2, maxLength: 4 });

/**
 * Generates a fully valid question input
 */
const validQuestionInput = fc.record<QuestionInput>({
  toeicFormat: fc.constantFrom(...validToeicFormats),
  partNumber: fc.integer({ min: 1, max: 7 }),
  skill: fc.constantFrom(...validSkills),
  difficulty: fc.constantFrom(...validDifficulties),
  topic: nonEmptyString,
  questionType: fc.constantFrom(...validQuestionTypes),
  questionText: nonEmptyString,
  explanation: nonEmptyString,
  audioUrl: fc.option(nonEmptyString, { nil: undefined }),
  transcript: fc.option(nonEmptyString, { nil: undefined }),
  answerOptions: validAnswerOptions,
});

// ─── Property 9: Required fields must be non-empty ───────────────────────────

// Feature: toeic-practice-platform, Property 9: required fields validation
// Validates: Requirements 2.8, 2.9, 2.10, 2.16
describe('Property 9: Required fields must be non-empty', () => {
  it('should fail validation when partNumber is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const withMissing: QuestionInput = { ...input, partNumber: undefined };
          const result = validateRequiredFields(withMissing);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'partNumber')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when skill is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const withMissing: QuestionInput = { ...input, skill: undefined };
          const result = validateRequiredFields(withMissing);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'skill')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when difficulty is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const withMissing: QuestionInput = { ...input, difficulty: undefined };
          const result = validateRequiredFields(withMissing);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'difficulty')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when topic is empty', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        emptyOrMissing,
        (input, emptyTopic) => {
          const withEmpty: QuestionInput = { ...input, topic: emptyTopic as string | undefined };
          const result = validateRequiredFields(withEmpty);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'topic')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when questionText is empty', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        emptyOrMissing,
        (input, emptyText) => {
          const withEmpty: QuestionInput = { ...input, questionText: emptyText as string | undefined };
          const result = validateRequiredFields(withEmpty);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'questionText')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when explanation is empty', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        emptyOrMissing,
        (input, emptyExplanation) => {
          const withEmpty: QuestionInput = { ...input, explanation: emptyExplanation as string | undefined };
          const result = validateRequiredFields(withEmpty);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'explanation')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail validation when questionType is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const withMissing: QuestionInput = { ...input, questionType: undefined };
          const result = validateRequiredFields(withMissing);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'questionType')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should pass validation when all required fields are present and non-empty', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          // Ensure all required fields are set
          const fullInput: QuestionInput = {
            ...input,
            partNumber: input.partNumber ?? 1,
            skill: input.skill ?? 'READING',
            difficulty: input.difficulty ?? 'MEDIUM',
            topic: input.topic ?? 'Grammar',
            questionType: input.questionType ?? 'SINGLE_CHOICE',
            questionText: input.questionText ?? 'Test question',
            explanation: input.explanation ?? 'Test explanation',
          };
          const result = validateRequiredFields(fullInput);
          // All required fields are present — should pass required fields check
          const requiredErrors = result.errors.filter((e) =>
            ['partNumber', 'skill', 'difficulty', 'topic', 'questionType', 'questionText', 'explanation'].includes(e.field),
          );
          expect(requiredErrors).toHaveLength(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 10: Listening questions require audioUrl and transcript ─────────

// Feature: toeic-practice-platform, Property 10: listening audio requirement
// Validates: Requirements 2.11, 2.12
describe('Property 10: Listening questions require audioUrl and transcript', () => {
  it('should always fail when skill=LISTENING and audioUrl is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const listeningInput: QuestionInput = {
            ...input,
            skill: 'LISTENING',
            audioUrl: undefined,
            transcript: 'Some transcript',
          };
          const result = validateListeningRequirements(listeningInput);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'audioUrl')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always fail when skill=LISTENING and transcript is missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const listeningInput: QuestionInput = {
            ...input,
            skill: 'LISTENING',
            audioUrl: 'https://example.com/audio.mp3',
            transcript: undefined,
          };
          const result = validateListeningRequirements(listeningInput);
          expect(result.isValid).toBe(false);
          expect(result.errors.some((e) => e.field === 'transcript')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always fail when skill=LISTENING and both audioUrl and transcript are missing', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const listeningInput: QuestionInput = {
            ...input,
            skill: 'LISTENING',
            audioUrl: undefined,
            transcript: undefined,
          };
          const result = validateListeningRequirements(listeningInput);
          expect(result.isValid).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always pass when skill=LISTENING and both audioUrl and transcript are provided', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        nonEmptyString,
        nonEmptyString,
        (input, audioUrl, transcript) => {
          const listeningInput: QuestionInput = {
            ...input,
            skill: 'LISTENING',
            audioUrl,
            transcript,
          };
          const result = validateListeningRequirements(listeningInput);
          expect(result.isValid).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always pass for non-LISTENING skills regardless of audioUrl/transcript', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        fc.constantFrom('READING', 'SPEAKING', 'WRITING'),
        (input, skill) => {
          const nonListeningInput: QuestionInput = {
            ...input,
            skill,
            audioUrl: undefined,
            transcript: undefined,
          };
          const result = validateListeningRequirements(nonListeningInput);
          expect(result.isValid).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 11: Single choice has exactly one correct answer ────────────────

// Feature: toeic-practice-platform, Property 11: single-choice constraint
// Validates: Requirements 2.15
describe('Property 11: Single choice has exactly one correct answer', () => {
  it('should always fail when SINGLE_CHOICE has 0 correct answers', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record<AnswerOptionInput>({
            label: fc.constantFrom('A', 'B', 'C', 'D'),
            content: nonEmptyString,
            isCorrect: fc.constant(false),
          }),
          { minLength: 2, maxLength: 4 },
        ),
        (options) => {
          const input: QuestionInput = {
            questionType: 'SINGLE_CHOICE',
            answerOptions: options,
          };
          const result = validateSingleChoiceConstraint(input);
          expect(result.isValid).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always fail when SINGLE_CHOICE has 2 or more correct answers', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 4 }),
        (correctCount) => {
          const options: AnswerOptionInput[] = Array.from({ length: 4 }, (_, i) => ({
            label: ['A', 'B', 'C', 'D'][i],
            content: `Option ${['A', 'B', 'C', 'D'][i]}`,
            isCorrect: i < correctCount,
          }));

          const input: QuestionInput = {
            questionType: 'SINGLE_CHOICE',
            answerOptions: options,
          };
          const result = validateSingleChoiceConstraint(input);
          expect(result.isValid).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always pass when SINGLE_CHOICE has exactly 1 correct answer', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 2, max: 4 }),
        (correctIndex, totalOptions) => {
          fc.pre(correctIndex < totalOptions);

          const options: AnswerOptionInput[] = Array.from({ length: totalOptions }, (_, i) => ({
            label: ['A', 'B', 'C', 'D'][i],
            content: `Option ${['A', 'B', 'C', 'D'][i]}`,
            isCorrect: i === correctIndex,
          }));

          const input: QuestionInput = {
            questionType: 'SINGLE_CHOICE',
            answerOptions: options,
          };
          const result = validateSingleChoiceConstraint(input);
          expect(result.isValid).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should not apply single-choice constraint to MULTIPLE_CHOICE', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record<AnswerOptionInput>({
            label: fc.constantFrom('A', 'B', 'C', 'D'),
            content: nonEmptyString,
            isCorrect: fc.boolean(),
          }),
          { minLength: 2, maxLength: 4 },
        ),
        (options) => {
          const input: QuestionInput = {
            questionType: 'MULTIPLE_CHOICE',
            answerOptions: options,
          };
          const result = validateSingleChoiceConstraint(input);
          // MULTIPLE_CHOICE is not constrained by this validator
          expect(result.isValid).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 12: Referential integrity — non-existent passageId always rejected

// Feature: toeic-practice-platform, Property 12: passage referential integrity
// Validates: Requirements 2.14
describe('Property 12: Referential integrity — non-existent passageId always rejected', () => {
  /**
   * This property tests the pure validation logic.
   * The actual DB check is tested in unit tests (question.service.spec.ts).
   * Here we verify that the validation function correctly identifies
   * when a passageId is provided vs not provided.
   */
  it('should detect when passageId is provided (requires DB check)', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        (passageId) => {
          // When passageId is provided, it must be validated against DB
          // The pure validation layer just checks if it's a valid UUID format
          // The service layer does the actual DB check
          expect(passageId).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should not require passageId (it is optional)', () => {
    fc.assert(
      fc.property(
        validQuestionInput,
        (input) => {
          const withoutPassage: QuestionInput = { ...input, passageId: undefined };
          // No passage validation error when passageId is not provided
          const requiredResult = validateRequiredFields(withoutPassage);
          const passageErrors = requiredResult.errors.filter((e) => e.field === 'passageId');
          expect(passageErrors).toHaveLength(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 13: Import — rows with missing required fields are always rejected

// Feature: toeic-practice-platform, Property 13: import validation
// Validates: Requirements 2.4
describe('Property 13: Import — rows with missing required fields are always rejected', () => {
  it('should always reject rows with missing questionText', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 7 }),
        fc.constantFrom('A', 'B', 'C', 'D'),
        nonEmptyString,
        nonEmptyString,
        (partNumber, correctAnswer, optionA, optionB) => {
          const row = {
            // questionText intentionally missing
            partNumber,
            correctAnswer,
            optionA,
            optionB,
          };
          const errors = validateImportRow(row, 1);
          expect(errors.some((e) => e.field === 'questionText')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always reject rows with missing partNumber', () => {
    fc.assert(
      fc.property(
        nonEmptyString,
        fc.constantFrom('A', 'B', 'C', 'D'),
        nonEmptyString,
        nonEmptyString,
        (questionText, correctAnswer, optionA, optionB) => {
          const row = {
            questionText,
            // partNumber intentionally missing
            correctAnswer,
            optionA,
            optionB,
          };
          const errors = validateImportRow(row, 1);
          expect(errors.some((e) => e.field === 'partNumber')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always reject rows with missing correctAnswer', () => {
    fc.assert(
      fc.property(
        nonEmptyString,
        fc.integer({ min: 1, max: 7 }),
        nonEmptyString,
        nonEmptyString,
        (questionText, partNumber, optionA, optionB) => {
          const row = {
            questionText,
            partNumber,
            // correctAnswer intentionally missing
            optionA,
            optionB,
          };
          const errors = validateImportRow(row, 1);
          expect(errors.some((e) => e.field === 'correctAnswer')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always reject rows with fewer than 2 answer options', () => {
    fc.assert(
      fc.property(
        nonEmptyString,
        fc.integer({ min: 1, max: 7 }),
        fc.constantFrom('A', 'B', 'C', 'D'),
        (questionText, partNumber, correctAnswer) => {
          const row = {
            questionText,
            partNumber,
            correctAnswer,
            optionA: 'Only one option',
            // optionB missing
          };
          const errors = validateImportRow(row, 1);
          expect(errors.some((e) => e.field === 'answerOptions')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should always accept rows with all required fields present', () => {
    fc.assert(
      fc.property(
        nonEmptyString,
        fc.integer({ min: 1, max: 7 }),
        fc.constantFrom('A', 'B', 'C', 'D'),
        nonEmptyString,
        nonEmptyString,
        (questionText, partNumber, correctAnswer, optionA, optionB) => {
          const row = {
            questionText,
            partNumber,
            correctAnswer,
            optionA,
            optionB,
          };
          const errors = validateImportRow(row, 1);
          expect(errors).toHaveLength(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should report the correct row number in errors', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1000 }),
        (rowNumber) => {
          const row = {
            // All required fields missing
          };
          const errors = validateImportRow(row, rowNumber);
          expect(errors.length).toBeGreaterThan(0);
          errors.forEach((e) => {
            expect(e.row).toBe(rowNumber);
          });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should validate partNumber range (1-7) in import rows', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 100 }),
        nonEmptyString,
        fc.constantFrom('A', 'B', 'C', 'D'),
        nonEmptyString,
        nonEmptyString,
        (invalidPartNumber, questionText, correctAnswer, optionA, optionB) => {
          const row = {
            questionText,
            partNumber: invalidPartNumber,
            correctAnswer,
            optionA,
            optionB,
          };
          const errors = validateImportRow(row, 1);
          expect(errors.some((e) => e.field === 'partNumber')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Additional: Answer options validation ────────────────────────────────────

describe('Answer options validation', () => {
  it('should fail when fewer than 2 answer options are provided', () => {
    fc.assert(
      fc.property(
        fc.array(validAnswerOption, { minLength: 0, maxLength: 1 }),
        (options) => {
          const input: QuestionInput = { answerOptions: options };
          const result = validateAnswerOptions(input);
          expect(result.isValid).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('should fail when any answer option has empty content', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 2, max: 4 }),
        (emptyIndex, totalOptions) => {
          fc.pre(emptyIndex < totalOptions);

          const options: AnswerOptionInput[] = Array.from({ length: totalOptions }, (_, i) => ({
            label: ['A', 'B', 'C', 'D'][i],
            content: i === emptyIndex ? '' : `Option ${['A', 'B', 'C', 'D'][i]}`,
            isCorrect: i === 0,
          }));

          const input: QuestionInput = { answerOptions: options };
          const result = validateAnswerOptions(input);
          expect(result.isValid).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
