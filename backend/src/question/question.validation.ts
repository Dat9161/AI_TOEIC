/**
 * Pure validation functions for Question module.
 * These functions have no DB dependencies and are suitable for property-based testing.
 */

export interface AnswerOptionInput {
  label: string;
  content: string;
  isCorrect: boolean;
}

export interface QuestionInput {
  toeicFormat?: string;
  partNumber?: number;
  skill?: string;
  difficulty?: string;
  topic?: string;
  questionType?: string;
  questionText?: string;
  explanation?: string;
  audioUrl?: string;
  transcript?: string;
  passageId?: string;
  orderInPassage?: number;
  answerOptions?: AnswerOptionInput[];
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

const REQUIRED_FIELDS: Array<keyof QuestionInput> = [
  'partNumber',
  'skill',
  'difficulty',
  'topic',
  'questionType',
  'questionText',
  'explanation',
];

const VALID_TOEIC_FORMATS = ['L_R', 'FOUR_SKILLS'];
const VALID_SKILLS = ['LISTENING', 'READING', 'SPEAKING', 'WRITING'];
const VALID_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
const VALID_QUESTION_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_IN_THE_BLANK'];

/**
 * Validates that all required fields are present and non-empty.
 */
export function validateRequiredFields(input: QuestionInput): ValidationResult {
  const errors: ValidationError[] = [];

  for (const field of REQUIRED_FIELDS) {
    const value = input[field];
    if (value === undefined || value === null || value === '') {
      errors.push({ field, message: `${field} is required and must not be empty` });
    }
  }

  // partNumber range check
  if (input.partNumber !== undefined && input.partNumber !== null) {
    if (!Number.isInteger(input.partNumber) || input.partNumber < 1 || input.partNumber > 7) {
      errors.push({ field: 'partNumber', message: 'partNumber must be an integer between 1 and 7' });
    }
  }

  // toeicFormat check
  if (input.toeicFormat !== undefined && !VALID_TOEIC_FORMATS.includes(input.toeicFormat)) {
    errors.push({ field: 'toeicFormat', message: `toeicFormat must be one of: ${VALID_TOEIC_FORMATS.join(', ')}` });
  }

  // skill check
  if (input.skill !== undefined && !VALID_SKILLS.includes(input.skill)) {
    errors.push({ field: 'skill', message: `skill must be one of: ${VALID_SKILLS.join(', ')}` });
  }

  // difficulty check
  if (input.difficulty !== undefined && !VALID_DIFFICULTIES.includes(input.difficulty)) {
    errors.push({ field: 'difficulty', message: `difficulty must be one of: ${VALID_DIFFICULTIES.join(', ')}` });
  }

  // questionType check
  if (input.questionType !== undefined && !VALID_QUESTION_TYPES.includes(input.questionType)) {
    errors.push({ field: 'questionType', message: `questionType must be one of: ${VALID_QUESTION_TYPES.join(', ')}` });
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Validates that Listening questions have audioUrl and transcript.
 * Property 10: Listening questions require audioUrl and transcript.
 */
export function validateListeningRequirements(input: QuestionInput): ValidationResult {
  const errors: ValidationError[] = [];

  if (input.skill === 'LISTENING') {
    if (!input.audioUrl || input.audioUrl.trim() === '') {
      errors.push({ field: 'audioUrl', message: 'Listening questions require audioUrl' });
    }
    if (!input.transcript || input.transcript.trim() === '') {
      errors.push({ field: 'transcript', message: 'Listening questions require transcript' });
    }
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Validates that single-choice questions have exactly one correct answer.
 * Property 11: Single choice has exactly one correct answer.
 */
export function validateSingleChoiceConstraint(input: QuestionInput): ValidationResult {
  const errors: ValidationError[] = [];

  if (input.questionType === 'SINGLE_CHOICE') {
    const options = input.answerOptions ?? [];
    const correctCount = options.filter((o) => o.isCorrect).length;

    if (correctCount !== 1) {
      errors.push({
        field: 'answerOptions',
        message: `Single choice questions must have exactly one correct answer, found ${correctCount}`,
      });
    }
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Validates that all answer options have non-empty content.
 */
export function validateAnswerOptions(input: QuestionInput): ValidationResult {
  const errors: ValidationError[] = [];
  const options = input.answerOptions ?? [];

  if (options.length < 2) {
    errors.push({ field: 'answerOptions', message: 'At least 2 answer options are required' });
    return { isValid: false, errors };
  }

  for (let i = 0; i < options.length; i++) {
    if (!options[i].content || options[i].content.trim() === '') {
      errors.push({
        field: `answerOptions[${i}].content`,
        message: `Answer option at index ${i} must have non-empty content`,
      });
    }
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Validates an import row for required fields.
 * Property 13: Import rows with missing required fields are rejected.
 */
export interface ImportRow {
  partNumber?: unknown;
  questionText?: unknown;
  answerOptions?: unknown;
  correctAnswer?: unknown;
  skill?: unknown;
  difficulty?: unknown;
  topic?: unknown;
  questionType?: unknown;
  explanation?: unknown;
  [key: string]: unknown;
}

export interface ImportRowError {
  row: number;
  field: string;
  message: string;
}

export function validateImportRow(row: ImportRow, rowIndex: number): ImportRowError[] {
  const errors: ImportRowError[] = [];

  if (!row.questionText || String(row.questionText).trim() === '') {
    errors.push({ row: rowIndex, field: 'questionText', message: 'questionText is required' });
  }

  if (!row.partNumber && row.partNumber !== 0) {
    errors.push({ row: rowIndex, field: 'partNumber', message: 'partNumber is required' });
  } else {
    const pn = Number(row.partNumber);
    if (isNaN(pn) || pn < 1 || pn > 7) {
      errors.push({ row: rowIndex, field: 'partNumber', message: 'partNumber must be between 1 and 7' });
    }
  }

  if (!row.correctAnswer || String(row.correctAnswer).trim() === '') {
    errors.push({ row: rowIndex, field: 'correctAnswer', message: 'correctAnswer is required' });
  }

  // answerOptions: need at least optionA and optionB
  const hasOptions =
    (row.optionA && String(row.optionA).trim() !== '') &&
    (row.optionB && String(row.optionB).trim() !== '');

  if (!hasOptions) {
    errors.push({ row: rowIndex, field: 'answerOptions', message: 'At least 2 answer options (optionA, optionB) are required' });
  }

  return errors;
}

/**
 * Runs all validations on a question input.
 * Returns combined validation result.
 */
export function validateQuestionInput(input: QuestionInput): ValidationResult {
  const allErrors: ValidationError[] = [];

  const requiredResult = validateRequiredFields(input);
  allErrors.push(...requiredResult.errors);

  const listeningResult = validateListeningRequirements(input);
  allErrors.push(...listeningResult.errors);

  const singleChoiceResult = validateSingleChoiceConstraint(input);
  allErrors.push(...singleChoiceResult.errors);

  const answerOptionsResult = validateAnswerOptions(input);
  allErrors.push(...answerOptionsResult.errors);

  return { isValid: allErrors.length === 0, errors: allErrors };
}
