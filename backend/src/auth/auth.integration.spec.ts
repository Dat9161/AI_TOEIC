/**
 * Integration tests for Auth flows
 * Tests: OAuth callback, token refresh, logout invalidation
 *
 * These tests use mocked dependencies (no real DB/Redis needed)
 * to verify the auth service logic end-to-end.
 */

import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { AppException } from '../common/exceptions/app.exception';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function buildMockUser(overrides: Partial<{
  id: string;
  email: string;
  passwordHash: string | null;
  role: string;
  isActive: boolean;
  deletedAt: Date | null;
}> = {}) {
  return {
    id: 'user-123',
    email: 'test@example.com',
    passwordHash: '$2b$12$hashedpassword',
    displayName: 'Test User',
    avatarUrl: null,
    role: 'USER',
    subscriptionTier: 'FREE',
    preferredLanguage: 'vi',
    isActive: true,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function buildMockPrisma() {
  return {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    oAuthAccount: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn().mockResolvedValue({ id: 'rt-new' }),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    securityLog: {
      create: jest.fn(),
    },
    passwordResetToken: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
}

function buildMockRedis() {
  const store = new Map<string, string>();
  return {
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: string, _ttl?: number) => { store.set(key, value); return Promise.resolve('OK'); }),
    setex: jest.fn((key: string, _ttl: number, value: string) => { store.set(key, value); return Promise.resolve('OK'); }),
    del: jest.fn((key: string) => { store.delete(key); return Promise.resolve(1); }),
    incr: jest.fn((key: string, _ttl?: number) => {
      const current = Number(store.get(key) ?? '0');
      const next = current + 1;
      store.set(key, String(next));
      return Promise.resolve(next);
    }),
    expire: jest.fn(() => Promise.resolve(1)),
    ttl: jest.fn(() => Promise.resolve(900)),
    publish: jest.fn(() => Promise.resolve(1)),
    _store: store,
  };
}

function buildMockJwt() {
  return {
    sign: jest.fn(() => 'mock.jwt.token'),
    verify: jest.fn(() => ({ sub: 'user-123', email: 'test@example.com', role: 'USER' })),
  };
}

function buildMockMail() {
  return {
    sendPasswordResetEmail: jest.fn(),
    sendAccountDeletionConfirmation: jest.fn(),
    sendSuspiciousLoginAlert: jest.fn(),
  };
}

function buildMockConfig() {
  return {
    get: jest.fn((key: string, defaultVal?: unknown) => {
      const config: Record<string, unknown> = {
        JWT_SECRET: 'test-secret',
        JWT_ACCESS_SECRET: 'test-access-secret',
        JWT_ACCESS_EXPIRES_IN: '15m',
        JWT_REFRESH_EXPIRES_IN: '30d',
        FRONTEND_URL: 'http://localhost:3000',
      };
      return config[key] ?? defaultVal;
    }),
  };
}

function buildMockSecurityLog() {
  return {
    logEvent: jest.fn().mockResolvedValue(undefined),
  };
}

function buildAuthService(
  prisma = buildMockPrisma(),
  redis = buildMockRedis(),
) {
  return new AuthService(
    prisma as never,
    redis as never,
    buildMockJwt() as never,
    buildMockConfig() as never,
    buildMockSecurityLog() as never,
    buildMockMail() as never,
  );
}

// ─── Integration Tests ────────────────────────────────────────────────────────

describe('Auth Integration: Token Refresh Flow', () => {
  it('should issue new access token when refresh token is valid', async () => {
    const mockPrisma = buildMockPrisma();
    const mockRedis = buildMockRedis();
    const authService = buildAuthService(mockPrisma, mockRedis);

    const user = buildMockUser();
    const refreshToken = 'valid-refresh-token-uuid';
    const tokenHash = hashToken(refreshToken);

    // Pre-populate Redis with the hashed token
    mockRedis._store.set(`refresh:token:${tokenHash}`, user.id);

    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: user.id,
      tokenHash,
      isRevoked: false,
      expiresAt: new Date(Date.now() + 86400000),
      ipAddress: null,
      user,
    });
    mockPrisma.refreshToken.update.mockResolvedValue({});
    mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-2' });

    const result = await authService.refresh(refreshToken);

    expect(result).toHaveProperty('accessToken');
    expect(result).toHaveProperty('refreshToken');
  });

  it('should throw when refresh token is not in Redis (expired)', async () => {
    const mockPrisma = buildMockPrisma();
    const mockRedis = buildMockRedis();
    const authService = buildAuthService(mockPrisma, mockRedis);

    // Redis does NOT have this token
    await expect(authService.refresh('expired-token')).rejects.toThrow(AppException);
  });

  it('should throw when refresh token is revoked in DB', async () => {
    const mockPrisma = buildMockPrisma();
    const mockRedis = buildMockRedis();
    const authService = buildAuthService(mockPrisma, mockRedis);

    const refreshToken = 'revoked-token-uuid';
    const tokenHash = hashToken(refreshToken);

    // Token is in Redis
    mockRedis._store.set(`refresh:token:${tokenHash}`, 'user-123');

    // But revoked in DB
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-123',
      tokenHash,
      isRevoked: true,
      expiresAt: new Date(Date.now() + 86400000),
      user: buildMockUser(),
    });

    await expect(authService.refresh(refreshToken)).rejects.toThrow(AppException);
  });
});

describe('Auth Integration: Logout Invalidation', () => {
  it('should invalidate refresh token on logout (updateMany)', async () => {
    const mockPrisma = buildMockPrisma();
    const mockRedis = buildMockRedis();
    const authService = buildAuthService(mockPrisma, mockRedis);

    const refreshToken = 'valid-refresh-token-uuid';
    const tokenHash = hashToken(refreshToken);

    // Token in Redis
    mockRedis._store.set(`refresh:token:${tokenHash}`, 'user-123');
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    await authService.logout(refreshToken);

    // Redis key should be deleted
    expect(mockRedis._store.has(`refresh:token:${tokenHash}`)).toBe(false);

    // DB should be updated
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tokenHash, isRevoked: false }),
        data: expect.objectContaining({ isRevoked: true }),
      }),
    );
  });

  it('should complete logout gracefully when token not in Redis', async () => {
    const mockPrisma = buildMockPrisma();
    const authService = buildAuthService(mockPrisma);

    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    // Should not throw even if token doesn't exist
    await expect(authService.logout('unknown-token')).resolves.not.toThrow();
  });
});

describe('Auth Integration: Account Lockout', () => {
  it('should lock account after 5 failed login attempts', async () => {
    const mockPrisma = buildMockPrisma();
    const mockRedis = buildMockRedis();
    const authService = buildAuthService(mockPrisma, mockRedis);

    const email = 'test@example.com';
    const attemptsKey = `login:attempts:${email}`;

    // Simulate 5 failed attempts already recorded
    for (let i = 0; i < 5; i++) {
      await mockRedis.incr(attemptsKey);
    }

    mockPrisma.user.findUnique.mockResolvedValue(buildMockUser({ email }));

    await expect(
      authService.login({ email, password: 'wrongpassword' }),
    ).rejects.toThrow(AppException);
  });
});

describe('Auth Integration: OAuth Flow', () => {
  it('should create new user on first OAuth login', async () => {
    const mockPrisma = buildMockPrisma();
    const authService = buildAuthService(mockPrisma);

    const oauthProfile = {
      provider: 'google' as const,
      providerAccountId: 'google-123',
      email: 'newuser@gmail.com',
      displayName: 'New User',
      avatarUrl: undefined,
    };

    // No existing OAuth account
    mockPrisma.oAuthAccount.findUnique.mockResolvedValue(null);
    // No existing user with this email
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const newUser = buildMockUser({ email: oauthProfile.email });
    mockPrisma.user.create.mockResolvedValue(newUser);
    mockPrisma.oAuthAccount.create.mockResolvedValue({
      id: 'oauth-1',
      userId: newUser.id,
      provider: 'google',
      providerAccountId: 'google-123',
      user: newUser,
    });
    mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const result = await authService.oauthLogin(oauthProfile);

    expect(result).toHaveProperty('accessToken');
    expect(result).toHaveProperty('refreshToken');
    expect(mockPrisma.user.create).toHaveBeenCalled();
  });

  it('should return existing user on subsequent OAuth login', async () => {
    const mockPrisma = buildMockPrisma();
    const authService = buildAuthService(mockPrisma);

    const existingUser = buildMockUser({ email: 'existing@gmail.com' });

    mockPrisma.oAuthAccount.findUnique.mockResolvedValue({
      id: 'oauth-1',
      userId: existingUser.id,
      provider: 'google',
      providerAccountId: 'google-456',
      user: existingUser,
    });
    mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-2' });

    const result = await authService.oauthLogin({
      provider: 'google',
      providerAccountId: 'google-456',
      email: 'existing@gmail.com',
      displayName: 'Existing User',
      avatarUrl: undefined,
    });

    expect(result).toHaveProperty('accessToken');
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });
});
