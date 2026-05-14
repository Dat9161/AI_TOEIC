import { Injectable } from '@nestjs/common';
import { AuditAction } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    actorId: string;
    entityType: string;
    entityId: string;
    action: AuditAction;
    beforeState?: object | null;
    afterState?: object | null;
    ipAddress?: string;
  }): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: params.actorId,
          entityType: params.entityType,
          entityId: params.entityId,
          action: params.action,
          beforeState: params.beforeState ?? undefined,
          afterState: params.afterState ?? undefined,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch (err) {
      console.error('Failed to write audit log:', err);
    }
  }
}
