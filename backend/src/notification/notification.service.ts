import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { MailService } from '../mail/mail.service';
import type Redis from 'ioredis';

interface SuspiciousLoginPayload {
  userId: string;
  ipAddress: string;
  timestamp: string;
}

@Injectable()
export class NotificationService implements OnModuleInit {
  private readonly logger = new Logger(NotificationService.name);
  private subscriber: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mailService: MailService,
  ) {}

  // ─── OnModuleInit — Subscribe to suspicious.login events ─────────────────────

  async onModuleInit() {
    try {
      const client = this.redis.getClient();
      this.subscriber = client.duplicate();

      await this.subscriber.subscribe('events:suspicious.login');

      this.subscriber.on('message', (channel: string, message: string) => {
        if (channel === 'events:suspicious.login') {
          this.handleSuspiciousLogin(message).catch((err) => {
            this.logger.error(`Error handling suspicious.login event: ${String(err)}`);
          });
        }
      });

      this.logger.log('Subscribed to events:suspicious.login');
    } catch (err) {
      this.logger.error(`Failed to subscribe to suspicious.login: ${String(err)}`);
    }
  }

  private async handleSuspiciousLogin(message: string) {
    try {
      const payload = JSON.parse(message) as SuspiciousLoginPayload;

      // Get user email from userId
      const user = await this.prisma.user.findUnique({
        where: { id: payload.userId },
        select: { email: true },
      });

      if (!user) {
        this.logger.warn(`User not found for suspicious login event: ${payload.userId}`);
        return;
      }

      await this.mailService.sendSuspiciousLoginAlert(
        user.email,
        payload.ipAddress,
        payload.timestamp,
      );

      this.logger.log(`Sent suspicious login alert to ${user.email}`);
    } catch (err) {
      this.logger.error(`Failed to handle suspicious.login event: ${String(err)}`);
    }
  }
}
