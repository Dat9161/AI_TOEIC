import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { AppException } from '../common/exceptions/app.exception';
import { UpdateUserDto } from './dto/update-user.dto';

// TTL for deletion confirmation token: 24 hours
const DELETION_TOKEN_TTL = 24 * 60 * 60;

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mailService: MailService,
  ) {}

  // ─── Get Profile ─────────────────────────────────────────────────────────────

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }

    return this.toProfileDto(user);
  }

  // ─── Update Profile ───────────────────────────────────────────────────────────

  async updateProfile(userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        // Only update fields that were provided (undefined fields are ignored by Prisma)
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl }),
        ...(dto.preferredLanguage !== undefined && { preferredLanguage: dto.preferredLanguage }),
      },
    });

    return this.toProfileDto(updated);
  }

  // ─── Initiate Deletion ────────────────────────────────────────────────────────

  async initiateDeletion(userId: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }

    // Generate a secure token
    const confirmToken = crypto.randomBytes(32).toString('hex');
    const redisKey = `user:delete:confirm:${confirmToken}`;

    // Store in Redis with 24-hour TTL
    await this.redis.set(redisKey, userId, DELETION_TOKEN_TTL);

    // Send confirmation email
    await this.mailService.sendAccountDeletionConfirmation(user.email, confirmToken);

    return {
      message:
        'A confirmation email has been sent. Please check your inbox to complete account deletion.',
    };
  }

  // ─── Confirm Deletion ─────────────────────────────────────────────────────────

  async confirmDeletion(token: string): Promise<{ message: string }> {
    const redisKey = `user:delete:confirm:${token}`;
    const userId = await this.redis.get(redisKey);

    if (!userId) {
      throw new AppException(
        'AUTH_TOKEN_INVALID',
        'Invalid or expired deletion token',
        401,
      );
    }

    // Soft-delete the user
    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });

    // Revoke all refresh tokens in DB
    const userTokens = await this.prisma.refreshToken.findMany({
      where: { userId, isRevoked: false },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });

    // Delete refresh tokens from Redis
    for (const t of userTokens) {
      await this.redis.del(`refresh:token:${t.tokenHash}`);
    }

    // Delete the deletion confirmation token from Redis
    await this.redis.del(redisKey);

    // TODO: Schedule hard delete of all user data after 30 days
    // This would be handled by a scheduled job (e.g., a cron task) that
    // queries users WHERE deletedAt IS NOT NULL AND deletedAt < NOW() - INTERVAL '30 days'
    // and permanently removes their records.

    return {
      message:
        'Account deletion initiated. Your data will be permanently deleted within 30 days.',
    };
  }

  // ─── Export Data ──────────────────────────────────────────────────────────────

  async exportData(userId: string, format: 'json' | 'csv' = 'json') {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }

    // Fetch sessions with answer counts
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      select: {
        id: true,
        sessionType: true,
        totalQuestions: true,
        correctCount: true,
        accuracyPercentage: true,
        completedAt: true,
        status: true,
      },
      orderBy: { startedAt: 'desc' },
    });

    // Fetch vocabulary entries
    const vocabulary = await this.prisma.vocabularyEntry.findMany({
      where: { userId },
      select: {
        word: true,
        definitionEn: true,
        definitionVi: true,
        savedAt: true,
      },
      orderBy: { savedAt: 'desc' },
    });

    // Fetch flashcard stats
    const flashcards = await this.prisma.flashcard.findMany({
      where: { userId },
      select: {
        id: true,
        intervalDays: true,
        easeFactor: true,
        repetitionCount: true,
        nextReviewDate: true,
        lastReviewedAt: true,
        vocabularyEntry: {
          select: { word: true },
        },
      },
    });

    const profile = this.toProfileDto(user);

    if (format === 'csv') {
      return this.buildCsv(profile, sessions, vocabulary);
    }

    return {
      profile,
      sessions,
      vocabulary,
      flashcards: flashcards.map((f) => ({
        id: f.id,
        word: f.vocabularyEntry.word,
        intervalDays: f.intervalDays,
        easeFactor: f.easeFactor,
        repetitionCount: f.repetitionCount,
        nextReviewDate: f.nextReviewDate,
        lastReviewedAt: f.lastReviewedAt,
      })),
    };
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────────

  private toProfileDto(user: {
    id: string;
    email: string;
    displayName: string | null;
    avatarUrl: string | null;
    role: string;
    subscriptionTier: string;
    preferredLanguage: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      subscriptionTier: user.subscriptionTier,
      preferredLanguage: user.preferredLanguage,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private buildCsv(
    profile: ReturnType<typeof this.toProfileDto>,
    sessions: Array<{
      id: string;
      sessionType: string;
      totalQuestions: number;
      correctCount: number;
      accuracyPercentage: number;
      completedAt: Date | null;
      status: string;
    }>,
    vocabulary: Array<{
      word: string;
      definitionEn: string;
      definitionVi: string;
      savedAt: Date;
    }>,
  ): string {
    const lines: string[] = [];

    // PROFILE section
    lines.push('PROFILE');
    lines.push('id,email,displayName,role,subscriptionTier,createdAt');
    lines.push(
      [
        this.csvEscape(profile.id),
        this.csvEscape(profile.email),
        this.csvEscape(profile.displayName ?? ''),
        this.csvEscape(profile.role),
        this.csvEscape(profile.subscriptionTier),
        this.csvEscape(profile.createdAt.toISOString()),
      ].join(','),
    );

    lines.push('');

    // SESSIONS section
    lines.push('SESSIONS');
    lines.push('id,sessionType,totalQuestions,correctCount,accuracyPercentage,completedAt');
    for (const s of sessions) {
      lines.push(
        [
          this.csvEscape(s.id),
          this.csvEscape(s.sessionType),
          String(s.totalQuestions),
          String(s.correctCount),
          String(s.accuracyPercentage),
          this.csvEscape(s.completedAt ? s.completedAt.toISOString() : ''),
        ].join(','),
      );
    }

    lines.push('');

    // VOCABULARY section
    lines.push('VOCABULARY');
    lines.push('word,definitionEn,definitionVi,savedAt');
    for (const v of vocabulary) {
      lines.push(
        [
          this.csvEscape(v.word),
          this.csvEscape(v.definitionEn),
          this.csvEscape(v.definitionVi),
          this.csvEscape(v.savedAt.toISOString()),
        ].join(','),
      );
    }

    return lines.join('\n');
  }

  private csvEscape(value: string): string {
    // Wrap in quotes if value contains comma, newline, or double-quote
    if (value.includes(',') || value.includes('\n') || value.includes('"')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
