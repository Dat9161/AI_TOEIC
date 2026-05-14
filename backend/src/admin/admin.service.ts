import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AppException } from '../common/exceptions/app.exception';
import { QueryUsersDto, QueryAuditLogsDto } from './dto/query-admin.dto';
import { UpdateAiConfigDto } from './dto/update-ai-config.dto';
import { CreatePromptDto } from './dto/create-prompt.dto';
import { UpdateFeatureFlagDto } from './dto/update-feature-flag.dto';
import { Prisma, PromptType } from '@prisma/client';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ─── GET /admin/users ─────────────────────────────────────────────────────────

  async getUsers(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = { deletedAt: null };
    if (query.role) where.role = query.role;
    if (query.email) {
      where.email = { contains: query.email, mode: 'insensitive' };
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          role: true,
          subscriptionTier: true,
          preferredLanguage: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          // Exclude passwordHash
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── GET /admin/ai-config ─────────────────────────────────────────────────────

  async getAiConfig() {
    const flags = await this.prisma.featureFlag.findMany({
      where: {
        flagKey: {
          in: [
            'ai_explanation_enabled',
            'ai_dictionary_enabled',
            'ai_chat_enabled',
            'ai_rate_limit_config',
          ],
        },
      },
    });

    const flagMap = new Map(flags.map((f) => [f.flagKey, f]));

    const rateLimitConfig = flagMap.get('ai_rate_limit_config');
    const config = rateLimitConfig?.config as Record<string, number> | null;

    return {
      aiExplanationEnabled: flagMap.get('ai_explanation_enabled')?.isEnabled ?? true,
      aiDictionaryEnabled: flagMap.get('ai_dictionary_enabled')?.isEnabled ?? true,
      aiChatEnabled: flagMap.get('ai_chat_enabled')?.isEnabled ?? true,
      freeRateLimit: config?.freeRateLimit ?? 50,
      premiumRateLimit: config?.premiumRateLimit ?? 200,
    };
  }

  // ─── PATCH /admin/ai-config ───────────────────────────────────────────────────

  async updateAiConfig(dto: UpdateAiConfigDto, actorId: string) {
    const updates: Promise<unknown>[] = [];

    if (dto.aiExplanationEnabled !== undefined) {
      updates.push(
        this.prisma.featureFlag.upsert({
          where: { flagKey: 'ai_explanation_enabled' },
          update: { isEnabled: dto.aiExplanationEnabled, updatedBy: actorId },
          create: {
            flagKey: 'ai_explanation_enabled',
            isEnabled: dto.aiExplanationEnabled,
            description: 'Enable/disable AI explanation feature',
            updatedBy: actorId,
          },
        }),
      );
    }

    if (dto.aiDictionaryEnabled !== undefined) {
      updates.push(
        this.prisma.featureFlag.upsert({
          where: { flagKey: 'ai_dictionary_enabled' },
          update: { isEnabled: dto.aiDictionaryEnabled, updatedBy: actorId },
          create: {
            flagKey: 'ai_dictionary_enabled',
            isEnabled: dto.aiDictionaryEnabled,
            description: 'Enable/disable AI dictionary feature',
            updatedBy: actorId,
          },
        }),
      );
    }

    if (dto.aiChatEnabled !== undefined) {
      updates.push(
        this.prisma.featureFlag.upsert({
          where: { flagKey: 'ai_chat_enabled' },
          update: { isEnabled: dto.aiChatEnabled, updatedBy: actorId },
          create: {
            flagKey: 'ai_chat_enabled',
            isEnabled: dto.aiChatEnabled,
            description: 'Enable/disable AI chat feature',
            updatedBy: actorId,
          },
        }),
      );
    }

    if (dto.freeRateLimit !== undefined || dto.premiumRateLimit !== undefined) {
      const existing = await this.prisma.featureFlag.findUnique({
        where: { flagKey: 'ai_rate_limit_config' },
      });
      const existingConfig = (existing?.config as Record<string, number>) ?? {};
      const newConfig = {
        ...existingConfig,
        ...(dto.freeRateLimit !== undefined ? { freeRateLimit: dto.freeRateLimit } : {}),
        ...(dto.premiumRateLimit !== undefined ? { premiumRateLimit: dto.premiumRateLimit } : {}),
      };

      updates.push(
        this.prisma.featureFlag.upsert({
          where: { flagKey: 'ai_rate_limit_config' },
          update: { config: newConfig, updatedBy: actorId },
          create: {
            flagKey: 'ai_rate_limit_config',
            isEnabled: true,
            config: newConfig,
            description: 'AI rate limit configuration per tier',
            updatedBy: actorId,
          },
        }),
      );
    }

    await Promise.all(updates);

    // Log audit
    await this.prisma.auditLog.create({
      data: {
        actorId,
        entityType: 'AIConfig',
        entityId: 'ai_config',
        action: 'UPDATE',
        afterState: dto as unknown as Prisma.InputJsonValue,
      },
    });

    return this.getAiConfig();
  }

  // ─── GET /admin/ai-reports ────────────────────────────────────────────────────

  async getAiReports() {
    const flagged = await this.prisma.aIExplanation.findMany({
      where: { isFlagged: true },
      orderBy: { createdAt: 'desc' },
      include: {
        question: {
          select: { id: true, questionText: true, partNumber: true },
        },
        user: {
          select: { id: true, email: true, displayName: true },
        },
      },
    });

    return flagged;
  }

  // ─── GET /admin/ai-prompts ────────────────────────────────────────────────────

  async getAiPrompts() {
    return this.prisma.aIPromptConfig.findMany({
      orderBy: [{ promptType: 'asc' }, { version: 'desc' }],
    });
  }

  // ─── POST /admin/ai-prompts ───────────────────────────────────────────────────

  async createAiPrompt(dto: CreatePromptDto, actorId: string) {
    const promptType = dto.promptType as PromptType;

    // Get max version for this type
    const maxVersionRecord = await this.prisma.aIPromptConfig.findFirst({
      where: { promptType },
      orderBy: { version: 'desc' },
      select: { version: true },
    });

    const nextVersion = (maxVersionRecord?.version ?? 0) + 1;

    const prompt = await this.prisma.aIPromptConfig.create({
      data: {
        promptType,
        version: nextVersion,
        promptTemplate: dto.promptTemplate,
        isActive: false,
        createdBy: actorId,
      },
    });

    // Log audit
    await this.prisma.auditLog.create({
      data: {
        actorId,
        entityType: 'AIPromptConfig',
        entityId: prompt.id,
        action: 'CREATE',
        afterState: { promptType, version: nextVersion } as Prisma.InputJsonValue,
      },
    });

    return prompt;
  }

  // ─── PATCH /admin/ai-prompts/:id/activate ────────────────────────────────────

  async activateAiPrompt(id: string, actorId: string) {
    const prompt = await this.prisma.aIPromptConfig.findUnique({ where: { id } });

    if (!prompt) {
      throw new AppException('PROMPT_NOT_FOUND', 'AI prompt not found', 404);
    }

    // Deactivate all others of same type
    await this.prisma.aIPromptConfig.updateMany({
      where: { promptType: prompt.promptType, isActive: true },
      data: { isActive: false },
    });

    // Activate this one
    const updated = await this.prisma.aIPromptConfig.update({
      where: { id },
      data: { isActive: true, activatedAt: new Date() },
    });

    // Log audit
    await this.prisma.auditLog.create({
      data: {
        actorId,
        entityType: 'AIPromptConfig',
        entityId: id,
        action: 'ACTIVATE',
        afterState: { promptType: prompt.promptType, version: prompt.version } as Prisma.InputJsonValue,
      },
    });

    return updated;
  }

  // ─── GET /admin/feature-flags ─────────────────────────────────────────────────

  async getFeatureFlags() {
    return this.prisma.featureFlag.findMany({
      orderBy: { flagKey: 'asc' },
    });
  }

  // ─── PATCH /admin/feature-flags/:key ─────────────────────────────────────────

  async updateFeatureFlag(key: string, dto: UpdateFeatureFlagDto, actorId: string) {
    const existing = await this.prisma.featureFlag.findUnique({
      where: { flagKey: key },
    });

    if (!existing) {
      throw new AppException('FEATURE_FLAG_NOT_FOUND', 'Feature flag not found', 404);
    }

    const updated = await this.prisma.featureFlag.update({
      where: { flagKey: key },
      data: {
        isEnabled: dto.isEnabled,
        config: dto.config !== undefined ? (dto.config as Prisma.InputJsonValue) : (existing.config ?? Prisma.JsonNull),
        updatedBy: actorId,
      },
    });

    // Log audit
    await this.prisma.auditLog.create({
      data: {
        actorId,
        entityType: 'FeatureFlag',
        entityId: existing.id,
        action: dto.isEnabled ? 'ACTIVATE' : 'DEACTIVATE',
        beforeState: { isEnabled: existing.isEnabled } as Prisma.InputJsonValue,
        afterState: { isEnabled: dto.isEnabled } as Prisma.InputJsonValue,
      },
    });

    return updated;
  }

  // ─── GET /admin/audit-logs ────────────────────────────────────────────────────

  async getAuditLogs(query: QueryAuditLogsDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = {};
    if (query.entityType) where.entityType = query.entityType;
    if (query.actorId) where.actorId = query.actorId;

    if (query.startDate || query.endDate) {
      const createdAt: Record<string, Date> = {};
      if (query.startDate) createdAt.gte = new Date(query.startDate);
      if (query.endDate) {
        const end = new Date(query.endDate);
        end.setHours(23, 59, 59, 999);
        createdAt.lte = end;
      }
      where.createdAt = createdAt;
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: {
            select: { id: true, email: true, displayName: true },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── GET /health ──────────────────────────────────────────────────────────────

  async getHealth() {
    const services: Record<string, string> = {};

    // Check DB
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      services.database = 'ok';
    } catch {
      services.database = 'error';
    }

    // Check Redis
    try {
      await this.redis.get('health:check');
      services.redis = 'ok';
    } catch {
      services.redis = 'error';
    }

    const allOk = Object.values(services).every((s) => s === 'ok');

    return {
      status: allOk ? 'ok' : 'degraded',
      services,
    };
  }

  // ─── GET /metrics ─────────────────────────────────────────────────────────────

  getMetrics() {
    return {
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      timestamp: new Date().toISOString(),
    };
  }
}
