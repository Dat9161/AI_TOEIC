import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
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

  async sendPasswordResetEmail(email: string, resetToken: string): Promise<void> {
    const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const resetLink = `${frontendUrl}/reset-password?token=${resetToken}`;
    const from = this.configService.get<string>('EMAIL_FROM', 'noreply@toeic.dev');

    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject: 'Reset your password',
        html: `
          <h2>Password Reset Request</h2>
          <p>You requested to reset your password. Click the link below to proceed:</p>
          <a href="${resetLink}">Reset Password</a>
          <p>This link will expire in 1 hour.</p>
          <p>If you did not request this, please ignore this email.</p>
        `,
      });
    } catch (error) {
      this.logger.error(`Failed to send password reset email to ${email}:`, error);
      // Don't throw — email failures should not break the API response
    }
  }

  async sendAccountDeletionConfirmation(email: string, confirmToken: string): Promise<void> {
    const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const confirmLink = `${frontendUrl}/confirm-delete?token=${confirmToken}`;
    const from = this.configService.get<string>('EMAIL_FROM', 'noreply@toeic.dev');

    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject: 'Confirm your account deletion',
        html: `
          <h2>Account Deletion Request</h2>
          <p>You requested to delete your account. Click the link below to confirm:</p>
          <a href="${confirmLink}">Confirm Account Deletion</a>
          <p>This link will expire in 24 hours.</p>
          <p>If you did not request this, please ignore this email and your account will remain active.</p>
          <p><strong>Warning:</strong> Once confirmed, your data will be permanently deleted within 30 days.</p>
        `,
      });
    } catch (error) {
      this.logger.error(`Failed to send account deletion confirmation to ${email}:`, error);
      // Don't throw — email failures should not break the API response
    }
  }

  async sendSuspiciousLoginAlert(
    email: string,
    ipAddress: string,
    timestamp: string,
  ): Promise<void> {
    const from = this.configService.get<string>('EMAIL_FROM', 'noreply@toeic.dev');

    try {
      await this.transporter.sendMail({
        from,
        to: email,
        subject: 'Suspicious login activity detected',
        html: `
          <h2>Suspicious Login Activity</h2>
          <p>We detected login activity from multiple IP addresses within the last hour.</p>
          <p>Latest login from IP: <strong>${ipAddress}</strong> at ${timestamp}</p>
          <p>If this was not you, please change your password immediately.</p>
        `,
      });
    } catch (error) {
      this.logger.error(`Failed to send suspicious login alert to ${email}:`, error);
    }
  }
}
