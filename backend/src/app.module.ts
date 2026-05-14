import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RedisModule } from './redis/redis.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { MailModule } from './mail/mail.module';
import { SecurityLogModule } from './security-log/security-log.module';
import { QuestionModule } from './question/question.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { PracticeModule } from './practice/practice.module';
import { AIModule } from './ai/ai.module';
import { VocabularyModule } from './vocabulary/vocabulary.module';
import { FlashcardModule } from './flashcard/flashcard.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AdminModule } from './admin/admin.module';
import { NotificationModule } from './notification/notification.module';
import { MediaModule } from './media/media.module';
import { AlertingModule } from './common/alerting/alerting.module';
import { ErrorRateMiddleware } from './common/alerting/error-rate.middleware';
import { BackupModule } from './common/backup/backup.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

@Module({
  imports: [
    // Configuration module — loads .env file
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Prisma module — global, provides PrismaService
    PrismaModule,

    // Redis module — global, provides ioredis client
    RedisModule,

    // Bull Queue — uses Redis for job queue
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('REDIS_URL', 'redis://localhost:6379');
        // Parse Redis URL to extract host, port, and password
        const url = new URL(redisUrl);
        return {
          redis: {
            host: url.hostname,
            port: parseInt(url.port || '6379', 10),
            password: url.password || undefined,
            tls: url.protocol === 'rediss:' ? {} : undefined,
          },
        };
      },
      inject: [ConfigService],
    }),

    // Auth module
    AuthModule,

    // User module
    UserModule,

    // Mail module
    MailModule,

    // Security log module
    SecurityLogModule,

    // Question module
    QuestionModule,

    // Audit log module
    AuditLogModule,

    // Practice module
    PracticeModule,

    // AI module
    AIModule,

    // Vocabulary module
    VocabularyModule,

    // Flashcard module
    FlashcardModule,

    // Analytics module
    AnalyticsModule,

    // Admin module
    AdminModule,

    // Notification module
    NotificationModule,

    // Media module
    MediaModule,

    // Alerting module — error rate tracking + alerts
    AlertingModule,

    // Backup module — daily backup health check + PITR verification
    BackupModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Global JWT auth guard — all routes require auth unless @Public()
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // Global roles guard
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    // Global exception filter
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ErrorRateMiddleware).forRoutes('*');
  }
}
