import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { SecurityLogService } from '../security-log/security-log.service';
import { MailService } from '../mail/mail.service';
import { AppException } from '../common/exceptions/app.exception';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { OAuthProfile } from './strategies/google.strategy';

const BCRYPT_COST = 12;
const LOGIN_ATTEMPT_LIMIT = 5;
const LOGIN_ATTEMPT_TTL = 900; // 15 minutes in seconds
const REFRESH_TOKEN_TTL = 30 * 24 * 60 * 60; // 30 days in seconds
const PASSWORD_RESET_TTL = 3600; // 1 hour in seconds

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly securityLogService: SecurityLogService,
    private readonly mailService: MailService,
  ) {}

  // ─── Register ────────────────────────────────────────────────────────────────

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new AppException(
        'AUTH_EMAIL_ALREADY_EXISTS',
        'An account with this email already exists',
        409,
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName ?? null,
      },
    });

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      subscriptionTier: user.subscriptionTier,
      createdAt: user.createdAt,
    };
  }

  // ─── Login ───────────────────────────────────────────────────────────────────

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string): Promise<TokenPair & { user: object }> {
    const attemptKey = `login:attempts:${dto.email}`;

    // Check if account is locked
    const attempts = await this.redis.get(attemptKey);
    if (attempts && parseInt(attempts, 10) >= LOGIN_ATTEMPT_LIMIT) {
      const ttl = await this.redis.ttl(attemptKey);

      await this.securityLogService.logEvent(
        'ACCOUNT_LOCKED',
        undefined,
        ipAddress,
        userAgent,
        { email: dto.email },
      );

      throw new AppException(
        'AUTH_ACCOUNT_LOCKED',
        'Account is temporarily locked due to too many failed login attempts',
        423,
        [{ retryAfterSeconds: ttl > 0 ? ttl : LOGIN_ATTEMPT_TTL }],
      );
    }

    // Find user
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.isActive) {
      await this.incrementLoginAttempts(attemptKey, dto.email, ipAddress, userAgent);
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        'Invalid email or password',
        401,
      );
    }

    // Verify password
    const passwordValid = user.passwordHash
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : false;

    if (!passwordValid) {
      await this.incrementLoginAttempts(attemptKey, dto.email, ipAddress, userAgent);
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        'Invalid email or password',
        401,
      );
    }

    // Clear login attempts on success
    await this.redis.del(attemptKey);

    // Generate tokens
    const tokens = await this.generateAndStoreTokens(user.id, user.email, user.role, ipAddress);

    // Log success
    await this.securityLogService.logEvent(
      'LOGIN_SUCCESS',
      user.id,
      ipAddress,
      userAgent,
    );

    // Check for suspicious login (multiple IPs in 1 hour)
    await this.checkSuspiciousLogin(user.id, user.email, ipAddress);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        subscriptionTier: user.subscriptionTier,
      },
    };
  }

  // ─── Refresh ─────────────────────────────────────────────────────────────────

  async refresh(refreshToken: string): Promise<TokenPair> {
    const tokenHash = this.hashToken(refreshToken);
    const redisKey = `refresh:token:${tokenHash}`;

    // Check Redis first
    const cachedUserId = await this.redis.get(redisKey);
    if (!cachedUserId) {
      throw new AppException(
        'AUTH_REFRESH_TOKEN_INVALID',
        'Invalid or expired refresh token',
        401,
      );
    }

    // Check DB
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken || storedToken.isRevoked || storedToken.expiresAt < new Date()) {
      await this.redis.del(redisKey);
      throw new AppException(
        'AUTH_REFRESH_TOKEN_INVALID',
        'Invalid or expired refresh token',
        401,
      );
    }

    // Revoke old token
    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { isRevoked: true },
    });
    await this.redis.del(redisKey);

    // Generate new tokens
    const tokens = await this.generateAndStoreTokens(
      storedToken.user.id,
      storedToken.user.email,
      storedToken.user.role,
      storedToken.ipAddress ?? undefined,
    );

    return tokens;
  }

  // ─── Logout ──────────────────────────────────────────────────────────────────

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);
    const redisKey = `refresh:token:${tokenHash}`;

    // Delete from Redis
    await this.redis.del(redisKey);

    // Revoke in DB
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, isRevoked: false },
      data: { isRevoked: true },
    });
  }

  // ─── OAuth ───────────────────────────────────────────────────────────────────

  async oauthLogin(
    profile: OAuthProfile,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<TokenPair & { user: object }> {
    // Find existing OAuth account
    let oauthAccount = await this.prisma.oAuthAccount.findUnique({
      where: { providerAccountId: profile.providerAccountId },
      include: { user: true },
    });

    let user = oauthAccount?.user;

    if (!oauthAccount) {
      // Find or create user by email
      let existingUser = profile.email
        ? await this.prisma.user.findUnique({ where: { email: profile.email } })
        : null;

      if (!existingUser) {
        existingUser = await this.prisma.user.create({
          data: {
            email: profile.email,
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl ?? null,
            passwordHash: null,
          },
        });
      }

      oauthAccount = await this.prisma.oAuthAccount.create({
        data: {
          userId: existingUser.id,
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
        include: { user: true },
      });

      user = oauthAccount.user;
    }

    if (!user) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', 'OAuth login failed', 401);
    }

    const tokens = await this.generateAndStoreTokens(user.id, user.email, user.role, ipAddress);

    await this.securityLogService.logEvent(
      'LOGIN_SUCCESS',
      user.id,
      ipAddress,
      userAgent,
      { provider: profile.provider },
    );

    await this.checkSuspiciousLogin(user.id, user.email, ipAddress);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        subscriptionTier: user.subscriptionTier,
      },
    };
  }

  // ─── Forgot Password ─────────────────────────────────────────────────────────

  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Always return success — don't reveal if email exists
    if (!user) {
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const redisKey = `pwd:reset:${resetToken}`;

    await this.redis.set(redisKey, user.id, PASSWORD_RESET_TTL);
    await this.mailService.sendPasswordResetEmail(email, resetToken);
  }

  // ─── Reset Password ──────────────────────────────────────────────────────────

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const redisKey = `pwd:reset:${token}`;
    const userId = await this.redis.get(redisKey);

    if (!userId) {
      throw new AppException(
        'AUTH_TOKEN_INVALID',
        'Invalid or expired password reset token',
        401,
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Delete reset token
    await this.redis.del(redisKey);

    // Revoke all refresh tokens for this user
    const userTokens = await this.prisma.refreshToken.findMany({
      where: { userId, isRevoked: false },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });

    // Delete from Redis
    for (const t of userTokens) {
      await this.redis.del(`refresh:token:${t.tokenHash}`);
    }

    await this.securityLogService.logEvent('PASSWORD_CHANGE', userId);
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────────

  private async generateAndStoreTokens(
    userId: string,
    email: string,
    role: string,
    ipAddress?: string,
  ): Promise<TokenPair> {
    const accessSecret = this.configService.get<string>('JWT_ACCESS_SECRET', 'default-access-secret');
    const accessExpiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');

    const accessToken = this.jwtService.sign(
      { sub: userId, email, role },
      { secret: accessSecret, expiresIn: '15m' as const },
    );

    const refreshToken = uuidv4();
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        ipAddress: ipAddress ?? null,
      },
    });

    await this.redis.set(`refresh:token:${tokenHash}`, userId, REFRESH_TOKEN_TTL);

    return { accessToken, refreshToken };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async incrementLoginAttempts(
    attemptKey: string,
    email: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const count = await this.redis.incr(attemptKey, LOGIN_ATTEMPT_TTL);

    await this.securityLogService.logEvent(
      'LOGIN_FAILED',
      undefined,
      ipAddress,
      userAgent,
      { email, attemptCount: count },
    );

    if (count >= LOGIN_ATTEMPT_LIMIT) {
      await this.securityLogService.logEvent(
        'ACCOUNT_LOCKED',
        undefined,
        ipAddress,
        userAgent,
        { email },
      );
    }
  }

  private async checkSuspiciousLogin(
    userId: string,
    email: string,
    ipAddress?: string,
  ): Promise<void> {
    if (!ipAddress) return;

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const recentLogins = await this.prisma.securityLog.findMany({
      where: {
        userId,
        eventType: 'LOGIN_SUCCESS',
        createdAt: { gte: oneHourAgo },
        ipAddress: { not: null },
      },
      select: { ipAddress: true },
    });

    const distinctIps = new Set(recentLogins.map((l) => l.ipAddress).filter(Boolean));

    if (distinctIps.size > 2) {
      await this.securityLogService.logEvent(
        'SUSPICIOUS_LOGIN',
        userId,
        ipAddress,
        undefined,
        { distinctIpCount: distinctIps.size },
      );

      const payload = JSON.stringify({
        userId,
        email,
        ipAddress,
        timestamp: new Date().toISOString(),
      });

      await this.redis.publish('events:suspicious.login', payload);
    }
  }
}
