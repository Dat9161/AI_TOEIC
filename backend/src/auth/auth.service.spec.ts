import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { SecurityLogService } from '../security-log/security-log.service';
import { MailService } from '../mail/mail.service';
import { AppException } from '../common/exceptions/app.exception';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  refreshToken: {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    findMany: jest.fn(),
  },
  oAuthAccount: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  securityLog: {
    findMany: jest.fn(),
  },
};

const mockRedisService = {
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  incr: jest.fn(),
  ttl: jest.fn(),
  publish: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('mock-access-token'),
};

const mockConfigService = {
  get: jest.fn((key: string, defaultVal?: string) => {
    const config: Record<string, string> = {
      JWT_ACCESS_SECRET: 'test-secret',
      JWT_ACCESS_EXPIRES_IN: '15m',
    };
    return config[key] ?? defaultVal;
  }),
};

const mockSecurityLogService = {
  logEvent: jest.fn().mockResolvedValue(undefined),
};

const mockMailService = {
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
};

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: SecurityLogService, useValue: mockSecurityLogService },
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  // ─── Register ──────────────────────────────────────────────────────────────

  describe('register', () => {
    it('should create a user with valid input', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user-id-1',
        email: 'test@example.com',
        displayName: 'Test User',
        role: 'USER',
        subscriptionTier: 'FREE',
        createdAt: new Date(),
      });

      const result = await service.register({
        email: 'test@example.com',
        password: 'password123',
        displayName: 'Test User',
      });

      expect(result.email).toBe('test@example.com');
      expect(result.id).toBe('user-id-1');
      expect(mockPrismaService.user.create).toHaveBeenCalledTimes(1);
    });

    it('should hash the password with bcrypt', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockImplementation(({ data }) => ({
        id: 'user-id-1',
        email: data.email,
        displayName: data.displayName,
        passwordHash: data.passwordHash,
        role: 'USER',
        subscriptionTier: 'FREE',
        createdAt: new Date(),
      }));

      await service.register({
        email: 'test@example.com',
        password: 'password123',
      });

      const createCall = mockPrismaService.user.create.mock.calls[0][0];
      const hash = createCall.data.passwordHash;

      expect(hash).toBeDefined();
      expect(hash).not.toBe('password123');
      const isValid = await bcrypt.compare('password123', hash);
      expect(isValid).toBe(true);
    });

    it('should throw 409 if email already exists', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'existing-user',
        email: 'test@example.com',
      });

      await expect(
        service.register({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toThrow(AppException);

      await expect(
        service.register({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toMatchObject({ code: 'AUTH_EMAIL_ALREADY_EXISTS' });
    });

    it('should not expose passwordHash in the response', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user-id-1',
        email: 'test@example.com',
        displayName: null,
        passwordHash: 'hashed-password',
        role: 'USER',
        subscriptionTier: 'FREE',
        createdAt: new Date(),
      });

      const result = await service.register({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result).not.toHaveProperty('passwordHash');
    });
  });

  // ─── Login ─────────────────────────────────────────────────────────────────

  describe('login', () => {
    const mockUser = {
      id: 'user-id-1',
      email: 'test@example.com',
      passwordHash: bcrypt.hashSync('password123', 10),
      displayName: 'Test User',
      role: 'USER',
      subscriptionTier: 'FREE',
      isActive: true,
    };

    beforeEach(() => {
      mockRedisService.get.mockResolvedValue(null); // No lock
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.set.mockResolvedValue(undefined);
      mockPrismaService.refreshToken.create.mockResolvedValue({ id: 'token-id' });
      mockPrismaService.securityLog.findMany.mockResolvedValue([]);
    });

    it('should return tokens and user on correct credentials', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.login(
        { email: 'test@example.com', password: 'password123' },
        '127.0.0.1',
        'test-agent',
      );

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.user).toMatchObject({ email: 'test@example.com' });
    });

    it('should throw 401 on wrong password', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockRedisService.incr.mockResolvedValue(1);

      await expect(
        service.login({ email: 'test@example.com', password: 'wrongpassword' }),
      ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    });

    it('should throw 401 if user not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockRedisService.incr.mockResolvedValue(1);

      await expect(
        service.login({ email: 'notfound@example.com', password: 'password123' }),
      ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    });

    it('should throw 423 if account is locked (5+ attempts)', async () => {
      mockRedisService.get.mockResolvedValue('5'); // 5 attempts
      mockRedisService.ttl.mockResolvedValue(600);

      await expect(
        service.login({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toMatchObject({ code: 'AUTH_ACCOUNT_LOCKED' });
    });

    it('should increment attempt counter on failed login', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockRedisService.incr.mockResolvedValue(1);

      await expect(
        service.login({ email: 'test@example.com', password: 'wrongpassword' }),
      ).rejects.toThrow();

      expect(mockRedisService.incr).toHaveBeenCalledWith(
        `login:attempts:test@example.com`,
        900,
      );
    });

    it('should clear attempt counter on successful login', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      await service.login({ email: 'test@example.com', password: 'password123' });

      expect(mockRedisService.del).toHaveBeenCalledWith('login:attempts:test@example.com');
    });

    it('should not return passwordHash in user object', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.login({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result.user).not.toHaveProperty('passwordHash');
    });
  });

  // ─── Refresh ───────────────────────────────────────────────────────────────

  describe('refresh', () => {
    it('should return new tokens for a valid refresh token', async () => {
      const mockStoredToken = {
        id: 'token-id',
        tokenHash: 'some-hash',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 86400000),
        ipAddress: '127.0.0.1',
        user: {
          id: 'user-id-1',
          email: 'test@example.com',
          role: 'USER',
        },
      };

      mockRedisService.get.mockResolvedValue('user-id-1');
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(mockStoredToken);
      mockPrismaService.refreshToken.update.mockResolvedValue({ ...mockStoredToken, isRevoked: true });
      mockPrismaService.refreshToken.create.mockResolvedValue({ id: 'new-token-id' });
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.set.mockResolvedValue(undefined);

      const result = await service.refresh('valid-refresh-token');

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw 401 if token not in Redis', async () => {
      mockRedisService.get.mockResolvedValue(null);

      await expect(service.refresh('invalid-token')).rejects.toMatchObject({
        code: 'AUTH_REFRESH_TOKEN_INVALID',
      });
    });

    it('should throw 401 if token is revoked in DB', async () => {
      mockRedisService.get.mockResolvedValue('user-id-1');
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 'token-id',
        isRevoked: true,
        expiresAt: new Date(Date.now() + 86400000),
        user: { id: 'user-id-1', email: 'test@example.com', role: 'USER' },
      });
      mockRedisService.del.mockResolvedValue(1);

      await expect(service.refresh('revoked-token')).rejects.toMatchObject({
        code: 'AUTH_REFRESH_TOKEN_INVALID',
      });
    });

    it('should throw 401 if token is expired in DB', async () => {
      mockRedisService.get.mockResolvedValue('user-id-1');
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: 'token-id',
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000), // expired
        user: { id: 'user-id-1', email: 'test@example.com', role: 'USER' },
      });
      mockRedisService.del.mockResolvedValue(1);

      await expect(service.refresh('expired-token')).rejects.toMatchObject({
        code: 'AUTH_REFRESH_TOKEN_INVALID',
      });
    });

    it('should revoke old token after rotation', async () => {
      const mockStoredToken = {
        id: 'token-id',
        tokenHash: 'some-hash',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 86400000),
        ipAddress: null,
        user: { id: 'user-id-1', email: 'test@example.com', role: 'USER' },
      };

      mockRedisService.get.mockResolvedValue('user-id-1');
      mockPrismaService.refreshToken.findUnique.mockResolvedValue(mockStoredToken);
      mockPrismaService.refreshToken.update.mockResolvedValue({ ...mockStoredToken, isRevoked: true });
      mockPrismaService.refreshToken.create.mockResolvedValue({ id: 'new-token-id' });
      mockRedisService.del.mockResolvedValue(1);
      mockRedisService.set.mockResolvedValue(undefined);

      await service.refresh('valid-refresh-token');

      expect(mockPrismaService.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'token-id' },
        data: { isRevoked: true },
      });
    });
  });

  // ─── Logout ────────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('should delete token from Redis and revoke in DB', async () => {
      mockRedisService.del.mockResolvedValue(1);
      mockPrismaService.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await service.logout('some-refresh-token');

      expect(mockRedisService.del).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { isRevoked: true } }),
      );
    });
  });
});
