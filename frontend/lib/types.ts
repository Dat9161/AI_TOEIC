// ─── API Response Types ───────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ─── Auth Types ───────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN';
  subscriptionTier: 'FREE' | 'PREMIUM';
  preferredLanguage: string;
  isActive: boolean;
  createdAt: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  displayName?: string;
}

// ─── Question Types ───────────────────────────────────────────────────────────

export interface AnswerOption {
  id: string;
  label: string;
  content: string;
  isCorrect?: boolean;
}

export interface Question {
  id: string;
  partNumber: number;
  skill: 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING';
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  topic: string;
  questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'FILL_IN_THE_BLANK';
  questionText: string;
  explanation?: string;
  audioUrl?: string;
  transcript?: string;
  toeicFormat: 'L_R' | 'FOUR_SKILLS';
  answerOptions: AnswerOption[];
  passage?: {
    id: string;
    content: string;
    imageUrl?: string;
  };
}

// ─── Session Types ────────────────────────────────────────────────────────────

export interface Session {
  id: string;
  sessionType: 'PRACTICE' | 'FULL_TEST';
  toeicFormat: 'L_R' | 'FOUR_SKILLS';
  selectedParts: number[];
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercentage: number;
  timeTakenSeconds: number;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'INTERRUPTED';
  startedAt: string;
  completedAt?: string;
  expiresAt?: string;
  timeLimitSeconds?: number;
}

export interface SessionWithQuestions extends Session {
  questions: Question[];
  answers: SessionAnswer[];
  nextAudioUrl?: string;
}

export interface SessionAnswer {
  id: string;
  questionId: string;
  selectedAnswer: string | null;
  isCorrect: boolean;
  timeSpentSeconds: number;
  answeredAt: string;
}

// ─── Vocabulary Types ─────────────────────────────────────────────────────────

export interface VocabularyEntry {
  id: string;
  word: string;
  normalizedWord: string;
  definitionEn: string;
  definitionVi: string;
  pronunciationIpa: string;
  partOfSpeech: string;
  exampleSentences: string[];
  synonyms: string[];
  antonyms: string[];
  savedAt: string;
}

// ─── Flashcard Types ──────────────────────────────────────────────────────────

export interface Flashcard {
  id: string;
  vocabularyEntryId: string;
  userId: string;
  nextReviewDate: string;
  intervalDays: number;
  easeFactor: number;
  repetitionCount: number;
  lastReviewedAt?: string;
  vocabularyEntry: VocabularyEntry;
}

// ─── Analytics Types ──────────────────────────────────────────────────────────

export interface DashboardData {
  totalSessions: number;
  overallAccuracyTrend: Array<{ date: string; accuracy: number }>;
  accuracyPerPart: Array<{ partNumber: number; accuracy: number }>;
  totalVocabularySaved: number;
  cardsDueToday: number;
}
