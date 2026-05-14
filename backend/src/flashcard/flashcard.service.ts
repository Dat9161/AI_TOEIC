import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AppException } from '../common/exceptions/app.exception';
import { RateFlashcardDto } from './dto/rate-flashcard.dto';
import { applyRating, createInitialState, FlashcardRating } from './sm2.algorithm';
import type Redis from 'ioredis';

@Injectable()
export class FlashcardService implements OnModuleInit {
  private readonly logger = new Logger(FlashcardService.name);
  private subscriber: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ─── OnModuleInit — Subscribe to vocabulary.saved events ─────────────────────

  async onModuleInit() {
    try {
      // Create a dedicated subscriber client (ioredis requires a separate connection for subscribe)
      const client = this.redis.getClient();
      this.subscriber = client.duplicate();

      await this.subscriber.subscribe('events:vocabulary.saved');

      this.subscriber.on('message', (channel: string, message: string) => {
        if (channel === 'events:vocabulary.saved') {
          this.handleVocabularySaved(message).catch((err) => {
            this.logger.error(`Error handling vocabulary.saved event: ${String(err)}`);
          });
        }
      });

      this.logger.log('Subscribed to events:vocabulary.saved');
    } catch (err) {
      this.logger.error(`Failed to subscribe to vocabulary.saved: ${String(err)}`);
    }
  }

  private async handleVocabularySaved(message: string) {
    try {
      const payload = JSON.parse(message) as { userId: string; vocabularyEntryId: string };
      await this.createForVocabulary(payload.vocabularyEntryId, payload.userId);
    } catch (err) {
      this.logger.error(`Failed to create flashcard from event: ${String(err)}`);
    }
  }

  // ─── Create flashcard for a vocabulary entry ─────────────────────────────────

  async createForVocabulary(vocabularyEntryId: string, userId: string) {
    // Check if flashcard already exists (idempotent)
    const existing = await this.prisma.flashcard.findUnique({
      where: { vocabularyEntryId },
    });

    if (existing) {
      return existing;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const initialState = createInitialState();

    return this.prisma.flashcard.create({
      data: {
        vocabularyEntryId,
        userId,
        nextReviewDate: today,
        intervalDays: initialState.intervalDays,
        easeFactor: initialState.easeFactor,
        repetitionCount: initialState.repetitionCount,
      },
    });
  }

  // ─── GET /flashcards/due ─────────────────────────────────────────────────────

  async getDueFlashcards(userId: string) {
    const today = new Date();
    today.setHours(23, 59, 59, 999); // End of today

    const flashcards = await this.prisma.flashcard.findMany({
      where: {
        userId,
        nextReviewDate: { lte: today },
      },
      include: {
        vocabularyEntry: true,
      },
      orderBy: { nextReviewDate: 'asc' },
    });

    return flashcards;
  }

  // ─── POST /flashcards/:id/rate ────────────────────────────────────────────────

  async rateFlashcard(id: string, userId: string, dto: RateFlashcardDto) {
    const flashcard = await this.prisma.flashcard.findFirst({
      where: { id, userId },
    });

    if (!flashcard) {
      throw new AppException('FLASHCARD_NOT_FOUND', 'Flashcard not found', 404);
    }

    const result = applyRating(
      {
        intervalDays: flashcard.intervalDays,
        easeFactor: flashcard.easeFactor,
        repetitionCount: flashcard.repetitionCount,
      },
      dto.rating as FlashcardRating,
    );

    const updated = await this.prisma.flashcard.update({
      where: { id },
      data: {
        intervalDays: result.newIntervalDays,
        easeFactor: result.newEaseFactor,
        repetitionCount: result.newRepetitionCount,
        nextReviewDate: result.nextReviewDate,
        lastReviewedAt: new Date(),
      },
      include: {
        vocabularyEntry: true,
      },
    });

    return updated;
  }

  // ─── GET /flashcards/stats ────────────────────────────────────────────────────

  async getStats(userId: string) {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const [totalCards, dueToday, allCards] = await Promise.all([
      this.prisma.flashcard.count({ where: { userId } }),
      this.prisma.flashcard.count({
        where: { userId, nextReviewDate: { lte: today } },
      }),
      this.prisma.flashcard.findMany({
        where: { userId },
        select: { easeFactor: true },
      }),
    ]);

    // Distribution based on ease_factor ranges
    // Easy: >= 2.5, Medium: 1.8-2.4, Hard: < 1.8
    const distribution = {
      Easy: 0,
      Medium: 0,
      Hard: 0,
    };

    for (const card of allCards) {
      if (card.easeFactor >= 2.5) {
        distribution.Easy++;
      } else if (card.easeFactor >= 1.8) {
        distribution.Medium++;
      } else {
        distribution.Hard++;
      }
    }

    return {
      totalCards,
      dueToday,
      distribution,
    };
  }
}
