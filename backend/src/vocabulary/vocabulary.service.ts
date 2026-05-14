import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AppException } from '../common/exceptions/app.exception';
import { CreateVocabularyDto } from './dto/create-vocabulary.dto';
import { QueryVocabularyDto, SearchVocabularyDto } from './dto/query-vocabulary.dto';

@Injectable()
export class VocabularyService {
  private readonly logger = new Logger(VocabularyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ─── GET /vocabulary ─────────────────────────────────────────────────────────

  async getVocabulary(userId: string, query: QueryVocabularyDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [entries, total] = await Promise.all([
      this.prisma.vocabularyEntry.findMany({
        where: { userId },
        orderBy: { savedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.vocabularyEntry.count({ where: { userId } }),
    ]);

    return {
      data: entries,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── POST /vocabulary ────────────────────────────────────────────────────────

  async createVocabulary(userId: string, dto: CreateVocabularyDto) {
    // 1. Normalize word
    const normalizedWord = dto.word.toLowerCase().trim();

    // 2. Check for duplicate
    const existing = await this.prisma.vocabularyEntry.findUnique({
      where: {
        uq_user_normalized_word: {
          userId,
          normalizedWord,
        },
      },
    });

    if (existing) {
      throw new AppException(
        'VOCABULARY_DUPLICATE',
        'Word already saved',
        409,
      );
    }

    // 3. Create entry
    const entry = await this.prisma.vocabularyEntry.create({
      data: {
        userId,
        word: dto.word,
        normalizedWord,
        definitionEn: dto.definitionEn,
        definitionVi: dto.definitionVi,
        pronunciationIpa: dto.pronunciationIpa,
        partOfSpeech: dto.partOfSpeech,
        exampleSentences: dto.exampleSentences,
        synonyms: dto.synonyms ?? [],
        antonyms: dto.antonyms ?? [],
      },
    });

    // 4. Publish to Redis pub/sub
    try {
      await this.redis.publish(
        'events:vocabulary.saved',
        JSON.stringify({ userId, vocabularyEntryId: entry.id }),
      );
    } catch (err) {
      this.logger.error(`Failed to publish vocabulary.saved event: ${String(err)}`);
    }

    return entry;
  }

  // ─── DELETE /vocabulary/:id ──────────────────────────────────────────────────

  async deleteVocabulary(userId: string, id: string) {
    const entry = await this.prisma.vocabularyEntry.findFirst({
      where: { id, userId },
    });

    if (!entry) {
      throw new AppException('VOCABULARY_NOT_FOUND', 'Vocabulary entry not found', 404);
    }

    await this.prisma.vocabularyEntry.delete({ where: { id } });

    return { message: 'Word deleted successfully' };
  }

  // ─── GET /vocabulary/search ──────────────────────────────────────────────────

  async searchVocabulary(userId: string, query: SearchVocabularyDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;
    const q = query.q;

    const where = {
      userId,
      OR: [
        { word: { contains: q, mode: 'insensitive' as const } },
        { definitionEn: { contains: q, mode: 'insensitive' as const } },
        { definitionVi: { contains: q, mode: 'insensitive' as const } },
      ],
    };

    const [entries, total] = await Promise.all([
      this.prisma.vocabularyEntry.findMany({
        where,
        orderBy: { savedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.vocabularyEntry.count({ where }),
    ]);

    return {
      data: entries,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }
}
