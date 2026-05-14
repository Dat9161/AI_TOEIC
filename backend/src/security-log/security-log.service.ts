import { Injectable } from '@nestjs/common';
import { SecurityEventType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SecurityLogService {
  constructor(private readonly prisma: PrismaService) {}

  async logEvent(
    eventType: SecurityEventType,
    userId?: string,
    ipAddress?: string,
    userAgent?: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.securityLog.create({
        data: {
          eventType,
          userId: userId ?? null,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: metadata ? (metadata as object) : undefined,
        },
      });
    } catch (error) {
      // Log errors should not break the main flow
      console.error('Failed to write security log:', error);
    }
  }
}
