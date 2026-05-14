import { Module } from '@nestjs/common';
import { AlertingService } from './alerting.service';
import { ErrorRateMiddleware } from './error-rate.middleware';
import { RedisModule } from '../../redis/redis.module';

@Module({
  imports: [RedisModule],
  providers: [AlertingService, ErrorRateMiddleware],
  exports: [AlertingService, ErrorRateMiddleware],
})
export class AlertingModule {}
