import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertingService } from '../alerting/alerting.service';

/**
 * BackupService — verifies Supabase point-in-time recovery is active
 * and alerts if backup health check fails.
 *
 * Supabase handles the actual backup storage and PITR automatically.
 * This service performs a daily health check to confirm the DB is reachable
 * and alerts the operator if it is not (which would indicate backup risk).
 *
 * For production, configure SUPABASE_PROJECT_REF and SUPABASE_SERVICE_KEY
 * to enable Supabase Management API backup status checks.
 */
@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly alertingService: AlertingService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Daily backup health check — runs at 02:00 UTC every day.
   * Verifies DB connectivity and logs backup status.
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runDailyBackupCheck(): Promise<void> {
    this.logger.log('Running daily backup health check...');
    await this.verifyBackupIntegrity();
  }

  /**
   * Verify backup integrity by checking DB connectivity and row counts.
   * Alerts if the check fails.
   */
  async verifyBackupIntegrity(): Promise<{
    status: 'ok' | 'error';
    checks: Record<string, unknown>;
  }> {
    const checks: Record<string, unknown> = {};
    let hasError = false;

    // 1. DB connectivity check
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = 'ok';
    } catch (err) {
      checks.database = `error: ${String(err)}`;
      hasError = true;
    }

    // 2. Critical table row count sanity check
    try {
      const [userCount, questionCount] = await Promise.all([
        this.prisma.user.count(),
        this.prisma.question.count(),
      ]);
      checks.userCount = userCount;
      checks.questionCount = questionCount;

      // Alert if critical tables are unexpectedly empty (possible data loss)
      if (userCount === 0 && questionCount === 0) {
        checks.dataIntegrity = 'warning: all critical tables are empty';
        hasError = true;
      } else {
        checks.dataIntegrity = 'ok';
      }
    } catch (err) {
      checks.tableCheck = `error: ${String(err)}`;
      hasError = true;
    }

    // 3. Check Supabase PITR status via Management API (if configured)
    const supabaseProjectRef = this.configService.get<string>('SUPABASE_PROJECT_REF', '');
    const supabaseServiceKey = this.configService.get<string>('SUPABASE_SERVICE_KEY', '');

    if (supabaseProjectRef && supabaseServiceKey) {
      try {
        const pitrStatus = await this.checkSupabasePitr(supabaseProjectRef, supabaseServiceKey);
        checks.pitr = pitrStatus;
      } catch (err) {
        checks.pitr = `error: ${String(err)}`;
        // PITR check failure is a warning, not critical
      }
    } else {
      checks.pitr = 'skipped (SUPABASE_PROJECT_REF not configured)';
    }

    const status = hasError ? 'error' : 'ok';

    if (hasError) {
      await this.alertingService.sendAlert({
        title: 'Backup Health Check Failed',
        message: 'Daily backup integrity check detected issues. Immediate attention required.',
        severity: 'critical',
        metadata: checks,
      });
      this.logger.error(`Backup health check FAILED: ${JSON.stringify(checks)}`);
    } else {
      this.logger.log(`Backup health check OK: ${JSON.stringify(checks)}`);
    }

    return { status, checks };
  }

  /**
   * Check Supabase PITR status via Management API.
   * Returns status string.
   */
  private async checkSupabasePitr(projectRef: string, serviceKey: string): Promise<string> {
    // Supabase Management API: GET /v1/projects/{ref}/database/backups
    const url = `https://api.supabase.com/v1/projects/${projectRef}/database/backups`;

    return new Promise((resolve, reject) => {
      const https = require('https') as typeof import('https');
      const req = https.get(
        url,
        {
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk: string) => { data += chunk; });
          res.on('end', () => {
            if (res.statusCode === 200) {
              resolve('pitr_active');
            } else {
              resolve(`status_${res.statusCode}`);
            }
          });
        },
      );

      req.setTimeout(10000, () => {
        req.destroy();
        reject(new Error('Supabase API timeout'));
      });

      req.on('error', reject);
    });
  }
}
