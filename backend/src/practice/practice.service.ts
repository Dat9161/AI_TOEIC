import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AppException } from '../common/exceptions/app.exception';
import { CreateSessionDto } from './dto/create-session.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import { calculateToeicScore } from './practice.scoring';
import { SessionStatus, ToeicFormat } from '@prisma/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SessionCheckpoint {
  questionIds: string[];
  answeredIds: string[];
}

export interface AnswerOptionSafe {
  id: string;
  label: string;
  content: string;
  questionId: string;
  // isCorrect intentionally omitted for active sessions
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FULL_TEST_LR_TIME_SECONDS = 7200; // 120 minutes
const DEFAULT_PRACTICE_QUESTION_COUNT = 20;
const DEFAULT_FULL_TEST_QUESTION_COUNT = 200;
const CHECKPOINT_DEFAULT_TTL = 86400; // 24 hours
const FEATURE_FLAG_CACHE_TTL = 60; // 60 seconds

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Fisher-Yates shuffle — returns a new shuffled array
 */
function fisherYatesShuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Strip isCorrect from answer options for active sessions
 */
function stripCorrectAnswer(options: Array<{ id: string; label: string; content: string; questionId: string; isCorrect: boolean }>): AnswerOptionSafe[] {
  return options.map(({ id, label, content, questionId }) => ({ id, label, content, questionId }));
}

@Injectable()
export class PracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {}

  // ─── POST /sessions ─────────────────────────────────────────────────────────

  async createSession(dto: CreateSessionDto, userId: string) {
    const toeicFormat = (dto.toeicFormat ?? 'L_R') as ToeicFormat;
    const sessionType = dto.sessionType;

    // Validate: FULL_TEST must have all parts for L_R (1-7)
    if (sessionType === 'FULL_TEST' && toeicFormat === 'L_R') {
      const requiredParts = [1, 2, 3, 4, 5, 6, 7];
      const missingParts = requiredParts.filter((p) => !dto.selectedParts.includes(p));
      if (missingParts.length > 0) {
        throw new AppException(
          'VALIDATION_ERROR',
          `FULL_TEST L_R requires all parts 1-7. Missing: ${missingParts.join(', ')}`,
          422,
        );
      }
    }

    // Determine question count
    const questionCount =
      dto.questionCount ??
      (sessionType === 'FULL_TEST' ? DEFAULT_FULL_TEST_QUESTION_COUNT : DEFAULT_PRACTICE_QUESTION_COUNT);

    // Fetch questions from DB
    const questions = await this.prisma.question.findMany({
      where: {
        partNumber: { in: dto.selectedParts },
        deletedAt: null,
        isActive: true,
        toeicFormat,
      },
      include: { answerOptions: true },
    });

    if (questions.length === 0) {
      throw new AppException(
        'VALIDATION_ERROR',
        'No questions found for the selected parts',
        422,
      );
    }

    // Shuffle and take questionCount
    const shuffled = fisherYatesShuffle(questions);
    const selected = shuffled.slice(0, Math.min(questionCount, shuffled.length));

    // Calculate time limit
    let timeLimitSeconds: number | null = null;
    if (dto.timeLimitSeconds) {
      timeLimitSeconds = dto.timeLimitSeconds;
    } else if (sessionType === 'FULL_TEST' && toeicFormat === 'L_R') {
      timeLimitSeconds = FULL_TEST_LR_TIME_SECONDS;
    }
    // PRACTICE with no timeLimitSeconds → null (no limit)

    const now = new Date();
    const expiresAt = timeLimitSeconds ? new Date(now.getTime() + timeLimitSeconds * 1000) : null;

    // Create session in DB
    const session = await this.prisma.session.create({
      data: {
        userId,
        sessionType: sessionType as 'PRACTICE' | 'FULL_TEST',
        toeicFormat,
        selectedParts: dto.selectedParts,
        totalQuestions: selected.length,
        status: 'IN_PROGRESS',
        timeLimitSeconds,
        expiresAt,
        checkpointData: {
          questionIds: selected.map((q) => q.id),
          answeredIds: [],
        },
      },
    });

    // Store checkpoint in Redis
    const checkpoint: SessionCheckpoint = {
      questionIds: selected.map((q) => q.id),
      answeredIds: [],
    };
    const redisTtl = timeLimitSeconds ?? CHECKPOINT_DEFAULT_TTL;
    await this.redis.setJson(
      `session:checkpoint:${session.id}`,
      checkpoint,
      redisTtl,
    );

    // Return session with questions (without isCorrect)
    const questionsForResponse = selected.map((q) => ({
      ...q,
      answerOptions: stripCorrectAnswer(q.answerOptions),
    }));

    return {
      ...session,
      questions: questionsForResponse,
    };
  }

  // ─── GET /sessions/:id ──────────────────────────────────────────────────────

  async getSession(sessionId: string, userId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppException('SESSION_NOT_FOUND', 'Session not found', 404);
    }

    // Calculate remaining seconds (server-side only)
    const remainingSeconds = this.calculateRemainingSeconds(session.expiresAt);

    // Get checkpoint from Redis
    const checkpoint = await this.redis.getJson<SessionCheckpoint>(
      `session:checkpoint:${sessionId}`,
    );

    // Fetch questions
    const questionIds = checkpoint?.questionIds ?? [];
    const questions = questionIds.length > 0
      ? await this.prisma.question.findMany({
          where: { id: { in: questionIds } },
          include: { answerOptions: true },
        })
      : [];

    // Preserve order from checkpoint
    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const orderedQuestions = questionIds
      .map((id) => questionMap.get(id))
      .filter(Boolean)
      .map((q) => ({
        ...q!,
        answerOptions: stripCorrectAnswer(q!.answerOptions),
      }));

    // Fetch submitted answers
    const submittedAnswers = await this.prisma.sessionAnswer.findMany({
      where: { sessionId },
      select: { questionId: true, selectedAnswer: true },
    });

    // Get navigation restriction feature flag
    const navigationRestriction = await this.getNavRestrictionFlag();

    // Find next unanswered Listening question for audio preloading
    const answeredQuestionIds = new Set(submittedAnswers.map((a) => a.questionId));
    const nextListeningQuestion = orderedQuestions.find(
      (q) => !answeredQuestionIds.has(q.id) && q.audioUrl,
    );
    const nextAudioUrl = nextListeningQuestion?.audioUrl
      ? this.buildAudioUrl(nextListeningQuestion.audioUrl)
      : null;

    return {
      id: session.id,
      sessionType: session.sessionType,
      toeicFormat: session.toeicFormat,
      status: session.status,
      totalQuestions: session.totalQuestions,
      answeredCount: submittedAnswers.length,
      remainingSeconds,
      expiresAt: session.expiresAt?.toISOString() ?? null,
      startedAt: session.startedAt.toISOString(),
      selectedParts: session.selectedParts,
      questions: orderedQuestions,
      submittedAnswers,
      navigationRestriction,
      nextAudioUrl,
    };
  }

  // ─── POST /sessions/:id/answers ─────────────────────────────────────────────

  async submitAnswer(sessionId: string, dto: SubmitAnswerDto, userId: string) {
    // Find session
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppException('SESSION_NOT_FOUND', 'Session not found', 404);
    }

    // Check session status
    if (session.status === SessionStatus.COMPLETED) {
      throw new AppException(
        'SESSION_ALREADY_COMPLETED',
        'Session is already completed',
        409,
      );
    }

    // Check session expiry — auto-complete if expired
    if (session.expiresAt && session.expiresAt < new Date()) {
      await this.autoCompleteExpiredSession(session.id, userId);
      throw new AppException('SESSION_EXPIRED', 'Session has expired', 410);
    }

    // Check idempotency — find existing answer with same idempotency key
    const existingByKey = await this.prisma.sessionAnswer.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existingByKey) {
      return {
        questionId: existingByKey.questionId,
        selectedAnswer: existingByKey.selectedAnswer,
        isCorrect: existingByKey.isCorrect,
        idempotencyKey: existingByKey.idempotencyKey,
      };
    }

    // Check UNIQUE(sessionId, questionId) — if already answered this question
    const existingByQuestion = await this.prisma.sessionAnswer.findUnique({
      where: {
        uq_session_question: {
          sessionId,
          questionId: dto.questionId,
        },
      },
    });
    if (existingByQuestion) {
      return {
        questionId: existingByQuestion.questionId,
        selectedAnswer: existingByQuestion.selectedAnswer,
        isCorrect: existingByQuestion.isCorrect,
        idempotencyKey: existingByQuestion.idempotencyKey,
      };
    }

    // Find correct answer for the question
    const correctOption = await this.prisma.answerOption.findFirst({
      where: { questionId: dto.questionId, isCorrect: true },
    });

    const isCorrect =
      dto.selectedAnswer != null &&
      correctOption != null &&
      dto.selectedAnswer === correctOption.label;

    // Create SessionAnswer
    const answer = await this.prisma.sessionAnswer.create({
      data: {
        sessionId,
        questionId: dto.questionId,
        selectedAnswer: dto.selectedAnswer ?? null,
        isCorrect,
        timeSpentSeconds: dto.timeSpentSeconds ?? 0,
        idempotencyKey: dto.idempotencyKey,
      },
    });

    // Update checkpoint in Redis
    const checkpoint = await this.redis.getJson<SessionCheckpoint>(
      `session:checkpoint:${sessionId}`,
    );
    if (checkpoint) {
      if (!checkpoint.answeredIds.includes(dto.questionId)) {
        checkpoint.answeredIds.push(dto.questionId);
      }
      const ttl = await this.redis.ttl(`session:checkpoint:${sessionId}`);
      await this.redis.setJson(
        `session:checkpoint:${sessionId}`,
        checkpoint,
        ttl > 0 ? ttl : CHECKPOINT_DEFAULT_TTL,
      );
    }

    // Update elapsed seconds on session
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        elapsedSeconds: {
          increment: dto.timeSpentSeconds ?? 0,
        },
      },
    });

    return {
      questionId: answer.questionId,
      selectedAnswer: answer.selectedAnswer,
      isCorrect: answer.isCorrect,
      idempotencyKey: answer.idempotencyKey,
    };
  }

  // ─── POST /sessions/:id/complete ────────────────────────────────────────────

  async completeSession(sessionId: string, userId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppException('SESSION_NOT_FOUND', 'Session not found', 404);
    }

    if (session.status === SessionStatus.COMPLETED) {
      throw new AppException(
        'SESSION_ALREADY_COMPLETED',
        'Session is already completed',
        409,
      );
    }

    // Get all question IDs from checkpoint or DB
    const checkpoint = await this.redis.getJson<SessionCheckpoint>(
      `session:checkpoint:${sessionId}`,
    );

    let allQuestionIds: string[];
    if (checkpoint?.questionIds && checkpoint.questionIds.length > 0) {
      allQuestionIds = checkpoint.questionIds;
    } else {
      // Rebuild from DB checkpoint_data
      const dbSession = await this.prisma.session.findUnique({
        where: { id: sessionId },
        select: { checkpointData: true },
      });
      const dbCheckpoint = dbSession?.checkpointData as SessionCheckpoint | null;
      allQuestionIds = dbCheckpoint?.questionIds ?? [];
    }

    // Get all submitted answers
    const submittedAnswers = await this.prisma.sessionAnswer.findMany({
      where: { sessionId },
    });

    const answeredQuestionIds = new Set(submittedAnswers.map((a) => a.questionId));

    // Auto-submit unanswered questions as incorrect
    const unansweredIds = allQuestionIds.filter((id) => !answeredQuestionIds.has(id));

    if (unansweredIds.length > 0) {
      const unansweredData = unansweredIds.map((questionId) => ({
        sessionId,
        questionId,
        selectedAnswer: null as string | null,
        isCorrect: false,
        timeSpentSeconds: 0,
        idempotencyKey: `auto-${sessionId}-${questionId}`,
      }));

      await this.prisma.sessionAnswer.createMany({
        data: unansweredData,
        skipDuplicates: true,
      });
    }

    // Fetch all answers (including newly created)
    const allAnswers = await this.prisma.sessionAnswer.findMany({
      where: { sessionId },
    });

    const total = allQuestionIds.length;
    const correctCount = allAnswers.filter((a) => a.isCorrect).length;
    const incorrectCount = total - correctCount;
    const accuracyPercentage =
      total > 0 ? Math.round((correctCount / total) * 10000) / 100 : 0;

    // Calculate time taken
    const now = new Date();
    let timeTakenSeconds: number;
    if (session.expiresAt && session.timeLimitSeconds) {
      const remainingSeconds = Math.max(
        0,
        Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000),
      );
      timeTakenSeconds = session.timeLimitSeconds - remainingSeconds;
    } else {
      timeTakenSeconds = session.elapsedSeconds;
    }

    // Calculate TOEIC score for FULL_TEST
    let estimatedScore: { listeningScore: number; readingScore: number; totalScore: number } | null = null;
    if (session.sessionType === 'FULL_TEST' && session.toeicFormat === 'L_R') {
      // Split questions into listening (parts 1-4) and reading (parts 5-7)
      const questions = await this.prisma.question.findMany({
        where: { id: { in: allQuestionIds } },
        select: { id: true, partNumber: true },
      });

      const listeningIds = new Set(
        questions.filter((q) => q.partNumber <= 4).map((q) => q.id),
      );
      const readingIds = new Set(
        questions.filter((q) => q.partNumber >= 5).map((q) => q.id),
      );

      const listeningTotal = listeningIds.size;
      const readingTotal = readingIds.size;

      const listeningCorrect = allAnswers.filter(
        (a) => listeningIds.has(a.questionId) && a.isCorrect,
      ).length;
      const readingCorrect = allAnswers.filter(
        (a) => readingIds.has(a.questionId) && a.isCorrect,
      ).length;

      // Normalize to 100-question scale
      const listeningNorm = listeningTotal > 0 ? (listeningCorrect / listeningTotal) * 100 : 0;
      const readingNorm = readingTotal > 0 ? (readingCorrect / readingTotal) * 100 : 0;

      estimatedScore = calculateToeicScore(listeningNorm, readingNorm);
    }

    // Update session
    const updatedSession = await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        completedAt: now,
        correctCount,
        incorrectCount,
        accuracyPercentage,
        timeTakenSeconds,
      },
    });

    // Delete checkpoint from Redis
    await this.redis.del(`session:checkpoint:${sessionId}`);

    // Publish event to Redis pub/sub
    await this.redis.publish(
      'events:session.completed',
      JSON.stringify({
        sessionId,
        userId,
        sessionType: session.sessionType,
        correctCount,
        incorrectCount,
        accuracyPercentage,
        selectedParts: session.selectedParts,
      }),
    );

    return {
      ...updatedSession,
      estimatedScore,
    };
  }

  // ─── GET /sessions/:id/review ────────────────────────────────────────────────

  async reviewSession(sessionId: string, userId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppException('SESSION_NOT_FOUND', 'Session not found', 404);
    }

    if (session.status !== SessionStatus.COMPLETED) {
      throw new AppException(
        'SESSION_ALREADY_COMPLETED',
        'Session must be completed before reviewing',
        409,
      );
    }

    // Fetch all session answers with question details (include isCorrect in answerOptions)
    const sessionAnswers = await this.prisma.sessionAnswer.findMany({
      where: { sessionId },
      include: {
        question: {
          include: {
            answerOptions: true, // Include isCorrect for review
          },
        },
      },
    });

    const questions = sessionAnswers.map((sa) => {
      const correctOption = sa.question.answerOptions.find((o) => o.isCorrect);
      return {
        questionId: sa.questionId,
        questionText: sa.question.questionText,
        selectedAnswer: sa.selectedAnswer,
        correctAnswer: correctOption?.label ?? null,
        isCorrect: sa.isCorrect,
        explanation: sa.question.explanation,
        answerOptions: sa.question.answerOptions.map((o) => ({
          label: o.label,
          content: o.content,
          isCorrect: o.isCorrect,
        })),
      };
    });

    return {
      sessionId,
      summary: {
        totalQuestions: session.totalQuestions,
        correctCount: session.correctCount,
        incorrectCount: session.incorrectCount,
        accuracyPercentage: session.accuracyPercentage,
      },
      questions,
    };
  }

  // ─── POST /sessions/:id/resume ───────────────────────────────────────────────

  async resumeSession(sessionId: string, userId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppException('SESSION_NOT_FOUND', 'Session not found', 404);
    }

    if (session.status === SessionStatus.COMPLETED) {
      throw new AppException(
        'SESSION_ALREADY_COMPLETED',
        'Session is already completed',
        409,
      );
    }

    if (session.expiresAt && session.expiresAt < new Date()) {
      throw new AppException('SESSION_EXPIRED', 'Session has expired', 410);
    }

    // Get checkpoint from Redis — if not in Redis, rebuild from DB answers
    let checkpoint = await this.redis.getJson<SessionCheckpoint>(
      `session:checkpoint:${sessionId}`,
    );

    if (!checkpoint) {
      // Rebuild from DB
      const dbSession = await this.prisma.session.findUnique({
        where: { id: sessionId },
        select: { checkpointData: true },
      });
      const dbCheckpoint = dbSession?.checkpointData as SessionCheckpoint | null;

      const submittedAnswers = await this.prisma.sessionAnswer.findMany({
        where: { sessionId },
        select: { questionId: true },
      });

      checkpoint = {
        questionIds: dbCheckpoint?.questionIds ?? [],
        answeredIds: submittedAnswers.map((a) => a.questionId),
      };

      // Restore checkpoint to Redis
      const ttl = session.expiresAt
        ? Math.max(0, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000))
        : CHECKPOINT_DEFAULT_TTL;

      if (ttl > 0) {
        await this.redis.setJson(`session:checkpoint:${sessionId}`, checkpoint, ttl);
      }
    }

    // Calculate remaining time
    const remainingSeconds = this.calculateRemainingSeconds(session.expiresAt);

    // Fetch questions
    const questionIds = checkpoint.questionIds;
    const questions = questionIds.length > 0
      ? await this.prisma.question.findMany({
          where: { id: { in: questionIds } },
          include: { answerOptions: true },
        })
      : [];

    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const orderedQuestions = questionIds
      .map((id) => questionMap.get(id))
      .filter(Boolean)
      .map((q) => ({
        ...q!,
        answerOptions: stripCorrectAnswer(q!.answerOptions),
      }));

    // Fetch submitted answers
    const submittedAnswers = await this.prisma.sessionAnswer.findMany({
      where: { sessionId },
      select: { questionId: true, selectedAnswer: true },
    });

    const navigationRestriction = await this.getNavRestrictionFlag();

    return {
      id: session.id,
      sessionType: session.sessionType,
      toeicFormat: session.toeicFormat,
      status: session.status,
      totalQuestions: session.totalQuestions,
      answeredCount: submittedAnswers.length,
      remainingSeconds,
      expiresAt: session.expiresAt?.toISOString() ?? null,
      startedAt: session.startedAt.toISOString(),
      selectedParts: session.selectedParts,
      questions: orderedQuestions,
      submittedAnswers,
      navigationRestriction,
    };
  }

  // ─── checkAndExpireSessions ──────────────────────────────────────────────────
  // TODO: Call this method periodically via a cron job to auto-complete expired sessions

  async checkAndExpireSessions(): Promise<void> {
    const expiredSessions = await this.prisma.session.findMany({
      where: {
        status: 'IN_PROGRESS',
        expiresAt: { lt: new Date() },
      },
      select: { id: true, userId: true },
    });

    for (const session of expiredSessions) {
      try {
        await this.autoCompleteExpiredSession(session.id, session.userId);
      } catch {
        // Log but continue processing other sessions
        console.error(`Failed to auto-complete expired session ${session.id}`);
      }
    }
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────────

  private calculateRemainingSeconds(expiresAt: Date | null): number | null {
    if (!expiresAt) return null;
    return Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  }

  private async autoCompleteExpiredSession(sessionId: string, userId: string): Promise<void> {
    // Check if already completed
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { status: true },
    });
    if (!session || session.status === SessionStatus.COMPLETED) return;

    // Complete the session (this handles auto-submit of unanswered questions)
    await this.completeSession(sessionId, userId);
  }

  private async getNavRestrictionFlag(): Promise<boolean> {
    const cacheKey = 'feature:full_test_nav_restriction';

    // Check Redis cache first
    const cached = await this.redis.get(cacheKey);
    if (cached !== null) {
      return cached === 'true';
    }

    // Fetch from DB
    const flag = await this.prisma.featureFlag.findUnique({
      where: { flagKey: 'full_test_nav_restriction' },
    });

    const isEnabled = flag?.isEnabled ?? true; // Default to true per design

    // Cache for 60 seconds
    await this.redis.set(cacheKey, String(isEnabled), FEATURE_FLAG_CACHE_TTL);

    return isEnabled;
  }

  /**
   * Build a CDN or origin URL for an audio file.
   * audioUrl may already be a full URL or just a filename.
   */
  private buildAudioUrl(audioUrl: string): string {
    // If already a full URL, return as-is
    if (audioUrl.startsWith('http://') || audioUrl.startsWith('https://')) {
      return audioUrl;
    }

    const cdnBaseUrl = this.configService.get<string>('CDN_BASE_URL', '');
    if (cdnBaseUrl) {
      return `${cdnBaseUrl}/${audioUrl}`;
    }

    const supabaseUrl = this.configService.get<string>('SUPABASE_URL', '');
    const storageBucket = this.configService.get<string>('STORAGE_BUCKET', 'audio');
    if (supabaseUrl) {
      return `${supabaseUrl}/storage/v1/object/public/${storageBucket}/${audioUrl}`;
    }

    return `/media/audio/${audioUrl}`;
  }
}
