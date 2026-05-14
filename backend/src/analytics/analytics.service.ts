import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import type Redis from 'ioredis';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TimeRange = '7d' | '30d' | '90d' | 'all';

interface SessionCompletedPayload {
  sessionId: string;
  userId: string;
  sessionType: string;
  correctCount: number;
  incorrectCount: number;
  accuracyPercentage: number;
  selectedParts: number[];
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class AnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(AnalyticsService.name);
  private subscriber: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ─── OnModuleInit — Subscribe to session.completed events ────────────────────

  async onModuleInit() {
    try {
      const client = this.redis.getClient();
      this.subscriber = client.duplicate();

      await this.subscriber.subscribe('events:session.completed');

      this.subscriber.on('message', (channel: string, message: string) => {
        if (channel === 'events:session.completed') {
          this.handleSessionCompleted(message).catch((err) => {
            this.logger.error(`Error handling session.completed event: ${String(err)}`);
          });
        }
      });

      this.logger.log('Subscribed to events:session.completed');
    } catch (err) {
      this.logger.error(`Failed to subscribe to session.completed: ${String(err)}`);
    }
  }

  private async handleSessionCompleted(message: string) {
    try {
      const payload = JSON.parse(message) as SessionCompletedPayload;
      this.logger.debug(`Session completed: ${payload.sessionId} for user ${payload.userId}`);
      // Stats are computed on-demand from DB queries, no aggregation needed here
    } catch (err) {
      this.logger.error(`Failed to handle session.completed event: ${String(err)}`);
    }
  }

  // ─── GET /analytics/dashboard ────────────────────────────────────────────────

  async getDashboard(userId: string) {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const [
      totalSessions,
      sessions,
      totalVocabularySaved,
      cardsDueToday,
    ] = await Promise.all([
      this.prisma.session.count({
        where: { userId, status: 'COMPLETED' },
      }),
      this.prisma.session.findMany({
        where: { userId, status: 'COMPLETED' },
        orderBy: { completedAt: 'asc' },
        select: {
          completedAt: true,
          accuracyPercentage: true,
          selectedParts: true,
          answers: {
            select: {
              isCorrect: true,
              question: {
                select: { partNumber: true },
              },
            },
          },
        },
      }),
      this.prisma.vocabularyEntry.count({ where: { userId } }),
      this.prisma.flashcard.count({
        where: { userId, nextReviewDate: { lte: today } },
      }),
    ]);

    // Build accuracy trend (daily)
    const trendMap = new Map<string, { total: number; correct: number }>();
    for (const session of sessions) {
      if (!session.completedAt) continue;
      const date = session.completedAt.toISOString().split('T')[0];
      const existing = trendMap.get(date) ?? { total: 0, correct: 0 };
      const correct = session.answers.filter((a) => a.isCorrect).length;
      const total = session.answers.length;
      trendMap.set(date, {
        total: existing.total + total,
        correct: existing.correct + correct,
      });
    }

    const overallAccuracyTrend = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { total, correct }]) => ({
        date,
        accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
      }));

    // Build accuracy per Part
    const partMap = new Map<number, { total: number; correct: number }>();
    for (const session of sessions) {
      for (const answer of session.answers) {
        const part = answer.question.partNumber;
        const existing = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: existing.total + 1,
          correct: existing.correct + (answer.isCorrect ? 1 : 0),
        });
      }
    }

    const accuracyPerPart = Array.from(partMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([partNumber, { total, correct }]) => ({
        partNumber,
        accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
      }));

    return {
      totalSessions,
      overallAccuracyTrend,
      accuracyPerPart,
      totalVocabularySaved,
      cardsDueToday,
    };
  }

  // ─── GET /analytics/sessions ─────────────────────────────────────────────────

  async getSessions(
    userId: string,
    page: number,
    pageSize: number,
    startDate?: string,
    endDate?: string,
  ) {
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = {
      userId,
      status: 'COMPLETED',
    };

    if (startDate || endDate) {
      const completedAt: Record<string, Date> = {};
      if (startDate) completedAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        completedAt.lte = end;
      }
      where.completedAt = completedAt;
    }

    const [sessions, total] = await Promise.all([
      this.prisma.session.findMany({
        where,
        orderBy: { completedAt: 'desc' },
        skip,
        take: pageSize,
        select: {
          id: true,
          sessionType: true,
          toeicFormat: true,
          selectedParts: true,
          totalQuestions: true,
          correctCount: true,
          incorrectCount: true,
          accuracyPercentage: true,
          timeTakenSeconds: true,
          status: true,
          startedAt: true,
          completedAt: true,
        },
      }),
      this.prisma.session.count({ where }),
    ]);

    return {
      data: sessions,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── GET /analytics/progress ─────────────────────────────────────────────────

  async getProgress(userId: string, timeRange: TimeRange) {
    const startDate = this.getStartDate(timeRange);

    const where: Record<string, unknown> = {
      userId,
      status: 'COMPLETED',
    };

    if (startDate) {
      where.completedAt = { gte: startDate };
    }

    const sessions = await this.prisma.session.findMany({
      where,
      orderBy: { completedAt: 'asc' },
      select: {
        completedAt: true,
        answers: {
          select: {
            isCorrect: true,
            question: {
              select: { partNumber: true },
            },
          },
        },
      },
    });

    // Build accuracy per Part as chart data
    const partMap = new Map<number, { total: number; correct: number }>();
    const dailyMap = new Map<string, { total: number; correct: number }>();

    for (const session of sessions) {
      if (!session.completedAt) continue;
      const date = session.completedAt.toISOString().split('T')[0];

      for (const answer of session.answers) {
        const part = answer.question.partNumber;

        // Per-part aggregation
        const partData = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: partData.total + 1,
          correct: partData.correct + (answer.isCorrect ? 1 : 0),
        });

        // Daily aggregation
        const dayData = dailyMap.get(date) ?? { total: 0, correct: 0 };
        dailyMap.set(date, {
          total: dayData.total + 1,
          correct: dayData.correct + (answer.isCorrect ? 1 : 0),
        });
      }
    }

    const accuracyPerPart = Array.from(partMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([partNumber, { total, correct }]) => ({
        partNumber,
        accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
        totalAnswers: total,
      }));

    const dailyAccuracy = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { total, correct }]) => ({
        date,
        accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
      }));

    return {
      timeRange,
      accuracyPerPart,
      dailyAccuracy,
    };
  }

  // ─── GET /analytics/recommendations ──────────────────────────────────────────

  async getRecommendations(userId: string) {
    const weakParts = await this.getWeakAreas(userId);

    const recommendations = weakParts.map((part) => ({
      partNumber: part.partNumber,
      accuracy: part.accuracy,
      message: this.getRecommendationMessage(part.partNumber, part.accuracy),
      suggestedAction: `Practice Part ${part.partNumber} questions to improve your accuracy`,
    }));

    return {
      weakParts,
      recommendations,
    };
  }

  // ─── Weak areas identification ────────────────────────────────────────────────

  async getWeakAreas(userId: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, status: 'COMPLETED' },
      select: {
        answers: {
          select: {
            isCorrect: true,
            question: {
              select: { partNumber: true },
            },
          },
        },
      },
    });

    const partMap = new Map<number, { total: number; correct: number }>();

    for (const session of sessions) {
      for (const answer of session.answers) {
        const part = answer.question.partNumber;
        const existing = partMap.get(part) ?? { total: 0, correct: 0 };
        partMap.set(part, {
          total: existing.total + 1,
          correct: existing.correct + (answer.isCorrect ? 1 : 0),
        });
      }
    }

    // Sort by accuracy ascending, take bottom 3
    const partAccuracies = Array.from(partMap.entries())
      .map(([partNumber, { total, correct }]) => ({
        partNumber,
        accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
        totalAnswers: total,
      }))
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3);

    return partAccuracies;
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

  private getStartDate(timeRange: TimeRange): Date | null {
    if (timeRange === 'all') return null;

    const now = new Date();
    const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
    const start = new Date(now);
    start.setDate(start.getDate() - days);
    start.setHours(0, 0, 0, 0);
    return start;
  }

  private getRecommendationMessage(partNumber: number, accuracy: number): string {
    const partNames: Record<number, string> = {
      1: 'Photographs',
      2: 'Question-Response',
      3: 'Conversations',
      4: 'Talks',
      5: 'Incomplete Sentences',
      6: 'Text Completion',
      7: 'Reading Comprehension',
    };

    const partName = partNames[partNumber] ?? `Part ${partNumber}`;
    if (accuracy < 50) {
      return `Your accuracy in ${partName} (Part ${partNumber}) is ${accuracy}%. Focus on fundamental skills for this section.`;
    } else if (accuracy < 70) {
      return `Your accuracy in ${partName} (Part ${partNumber}) is ${accuracy}%. Regular practice will help you improve.`;
    } else {
      return `Your accuracy in ${partName} (Part ${partNumber}) is ${accuracy}%. Keep practicing to maintain and improve your score.`;
    }
  }
}
