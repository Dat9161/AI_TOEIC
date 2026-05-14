import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';
import { AppException } from '../common/exceptions/app.exception';

@Injectable()
export class AIRateLimitService {
  constructor(
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Check if the user has exceeded their daily AI request limit.
   * If not exceeded, increment the counter.
   * Throws AI_RATE_LIMIT_EXCEEDED (429) if limit is reached.
   */
  async checkAndIncrementRateLimit(
    userId: string,
    subscriptionTier: string,
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const key = `rate:ai:${userId}:${today}`;

    // Get limit based on tier
    const limit =
      subscriptionTier === 'PREMIUM'
        ? parseInt(this.configService.get<string>('AI_RATE_LIMIT_PREMIUM', '500'), 10)
        : parseInt(this.configService.get<string>('AI_RATE_LIMIT_FREE', '50'), 10);

    const current = await this.redis.get(key);
    if (current && parseInt(current, 10) >= limit) {
      const ttl = await this.redis.ttl(key);
      throw new AppException(
        'AI_RATE_LIMIT_EXCEEDED',
        `Daily AI request limit of ${limit} reached`,
        429,
        [{ resetInSeconds: ttl > 0 ? ttl : 86400 }],
      );
    }

    // Increment counter; set TTL to end of day (86400 seconds) on first increment
    await this.redis.incr(key, 86400);
  }
}
