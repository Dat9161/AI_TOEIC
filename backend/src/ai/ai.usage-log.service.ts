import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AIRequestType } from '@prisma/client';

@Injectable()
export class AIUsageLogService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Log an AI usage event to the database.
   * Called after each successful AI request.
   */
  async logUsage(
    userId: string,
    requestType: AIRequestType,
    tokenCount: number,
    aiProvider: string,
  ): Promise<void> {
    await this.prisma.aIUsageLog.create({
      data: {
        userId,
        requestType,
        tokenCount,
        aiProvider,
      },
    });
  }
}
