import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { AIController } from './ai.controller';
import { AIService } from './ai.service';
import { AIProcessor } from './ai.processor';
import { AIPromptService } from './ai.prompt.service';
import { AIRateLimitService } from './ai.rate-limit.service';
import { AIUsageLogService } from './ai.usage-log.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'ai-jobs',
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: false,
        removeOnFail: false,
        // Job TTL: 5 minutes (300,000 ms)
        timeout: 300000,
      },
    }),
  ],
  controllers: [AIController],
  providers: [
    AIService,
    AIProcessor,
    AIPromptService,
    AIRateLimitService,
    AIUsageLogService,
  ],
  exports: [AIService, AIPromptService, AIRateLimitService, AIUsageLogService],
})
export class AIModule {}
