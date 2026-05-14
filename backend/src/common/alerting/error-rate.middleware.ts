import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { AlertingService } from './alerting.service';
import { RedisService } from '../../redis/redis.service';

/**
 * ErrorRateMiddleware — tracks 5xx error counts per endpoint in a 5-minute
 * rolling window using Redis. Triggers an alert when the count exceeds threshold.
 *
 * Redis key: `alert:errors:{normalizedPath}:{windowId}`
 * windowId = Math.floor(Date.now() / 300_000)  (5-minute bucket)
 * TTL = 600 seconds (2 windows to allow overlap)
 */
@Injectable()
export class ErrorRateMiddleware implements NestMiddleware {
  private readonly logger = new Logger(ErrorRateMiddleware.name);
  // Track which windows we've already alerted for to avoid spam
  private readonly alertedWindows = new Set<string>();

  constructor(
    private readonly redis: RedisService,
    private readonly alertingService: AlertingService,
  ) {}

  use(req: Request, res: Response, next: NextFunction): void {
    // Hook into response finish event
    res.on('finish', () => {
      if (res.statusCode >= 500) {
        this.trackError(req.path, res.statusCode).catch((err) => {
          this.logger.error(`Error tracking failed: ${String(err)}`);
        });
      }
    });

    next();
  }

  private async trackError(path: string, statusCode: number): Promise<void> {
    // Normalize path — strip IDs to group similar endpoints
    const normalizedPath = path.replace(/\/[0-9a-f-]{8,}/gi, '/:id');

    const windowId = Math.floor(Date.now() / 300_000); // 5-minute bucket
    const redisKey = `alert:errors:${normalizedPath}:${windowId}`;
    const alertKey = `${normalizedPath}:${windowId}`;

    try {
      const count = await this.redis.incr(redisKey, 600); // TTL = 10 min

      this.logger.debug(`Error count for ${normalizedPath} in window ${windowId}: ${count}`);

      // Only alert once per endpoint per window
      if (this.alertingService.shouldAlert(count) && !this.alertedWindows.has(alertKey)) {
        this.alertedWindows.add(alertKey);

        // Clean up old window keys to prevent memory leak
        if (this.alertedWindows.size > 1000) {
          const oldest = this.alertedWindows.values().next().value;
          if (oldest) this.alertedWindows.delete(oldest);
        }

        await this.alertingService.sendAlert({
          title: 'High Error Rate Detected',
          message: `Endpoint ${normalizedPath} has ${count} errors in the last 5 minutes (threshold: ${this.alertingService.shouldAlert(count) ? 'exceeded' : 'ok'}).`,
          severity: count >= 50 ? 'critical' : 'warning',
          metadata: {
            endpoint: normalizedPath,
            errorCount: count,
            windowId,
            lastStatusCode: statusCode,
          },
        });
      }
    } catch (err) {
      this.logger.error(`Failed to track error rate: ${String(err)}`);
    }
  }
}
