import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as https from 'https';
import * as http from 'http';
import * as nodemailer from 'nodemailer';

export interface AlertPayload {
  title: string;
  message: string;
  severity: 'warning' | 'critical';
  metadata?: Record<string, unknown>;
  timestamp?: string;
}

/**
 * AlertingService — sends alerts via email and/or webhook
 * when error rate exceeds threshold in a 5-minute rolling window.
 *
 * Redis key pattern: `alert:errors:{endpoint}:{window}` where window = floor(now/300)
 */
@Injectable()
export class AlertingService {
  private readonly logger = new Logger(AlertingService.name);
  private readonly alertEmail: string;
  private readonly alertWebhookUrl: string;
  private readonly errorRateThreshold: number;
  private transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    this.alertEmail = this.configService.get<string>('ALERT_EMAIL', '');
    this.alertWebhookUrl = this.configService.get<string>('ALERT_WEBHOOK_URL', '');
    this.errorRateThreshold = this.configService.get<number>('ALERT_ERROR_RATE_THRESHOLD', 10);

    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('SMTP_HOST', 'smtp.gmail.com'),
      port: this.configService.get<number>('SMTP_PORT', 587),
      secure: this.configService.get<number>('SMTP_PORT', 587) === 465,
      auth: {
        user: this.configService.get<string>('SMTP_USER', ''),
        pass: this.configService.get<string>('SMTP_PASS', ''),
      },
    });
  }

  /**
   * Send an alert via all configured channels (email + webhook).
   */
  async sendAlert(payload: AlertPayload): Promise<void> {
    const alertPayload: AlertPayload = {
      ...payload,
      timestamp: payload.timestamp ?? new Date().toISOString(),
    };

    const tasks: Promise<void>[] = [];

    if (this.alertEmail) {
      tasks.push(this.sendEmailAlert(alertPayload));
    }

    if (this.alertWebhookUrl) {
      tasks.push(this.sendWebhookAlert(alertPayload));
    }

    if (tasks.length === 0) {
      this.logger.warn(`Alert triggered but no channels configured: ${payload.title}`);
      return;
    }

    await Promise.allSettled(tasks);
  }

  /**
   * Check if error rate for an endpoint exceeds threshold in the current 5-min window.
   * Returns true if alert should be sent.
   */
  shouldAlert(errorCount: number): boolean {
    return errorCount >= this.errorRateThreshold;
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

  private async sendEmailAlert(payload: AlertPayload): Promise<void> {
    const from = this.configService.get<string>('EMAIL_FROM', 'noreply@toeic.dev');

    try {
      await this.transporter.sendMail({
        from,
        to: this.alertEmail,
        subject: `[${payload.severity.toUpperCase()}] ${payload.title}`,
        html: `
          <h2 style="color: ${payload.severity === 'critical' ? '#dc2626' : '#d97706'}">
            ${payload.severity === 'critical' ? '🚨' : '⚠️'} ${payload.title}
          </h2>
          <p>${payload.message}</p>
          <p><strong>Time:</strong> ${payload.timestamp}</p>
          ${payload.metadata ? `<pre>${JSON.stringify(payload.metadata, null, 2)}</pre>` : ''}
        `,
      });
      this.logger.log(`Alert email sent: ${payload.title}`);
    } catch (err) {
      this.logger.error(`Failed to send alert email: ${String(err)}`);
    }
  }

  private async sendWebhookAlert(payload: AlertPayload): Promise<void> {
    const body = JSON.stringify({
      text: `[${payload.severity.toUpperCase()}] ${payload.title}: ${payload.message}`,
      ...payload,
    });

    try {
      await this.postJson(this.alertWebhookUrl, body);
      this.logger.log(`Alert webhook sent: ${payload.title}`);
    } catch (err) {
      this.logger.error(`Failed to send alert webhook: ${String(err)}`);
    }
  }

  private postJson(url: string, body: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const protocol = parsedUrl.protocol === 'https:' ? https : http;

      const req = protocol.request(
        {
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
          path: parsedUrl.pathname + parsedUrl.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
        },
        (res) => {
          res.resume(); // Drain response
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`Webhook returned HTTP ${res.statusCode}`));
          } else {
            resolve();
          }
        },
      );

      req.setTimeout(5000, () => {
        req.destroy();
        reject(new Error('Webhook request timed out'));
      });

      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }
}
