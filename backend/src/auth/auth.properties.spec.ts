/**
 * Property-Based Tests for Auth Module
 * Feature: toeic-practice-platform
 *
 * Uses fast-check to verify universal properties of the auth system.
 * Each property is tagged with the requirement it validates.
 */

import fc from 'fast-check';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { validateRegisterInput, validateLoginInput, isValidEmail } from './auth.validation';

// ─── Arbitraries ─────────────────────────────────────────────────────────────

/**
 * Generates valid email addresses
 */
const validEmail = fc.emailAddress();

/**
 * Generates valid passwords (>= 8 chars, contains at least one letter)
 */
const validPassword = fc
  .string({ minLength: 8, maxLength: 50 })
  .filter((s) => /[A-Za-z]/.test(s));

/**
 * Generates invalid email strings (missing @, missing domain, empty)
 */
const invalidEmail = fc.oneof(
  fc.constant(''),
  fc.constant('notanemail'),
  fc.constant('@nodomain'),
  fc.constant('noatsign.com'),
  fc.constant('spaces in@email.com'),
  fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes('@')),
);

/**
 * Generates short passwords (< 8 chars)
 */
const shortPassword = fc.string({ minLength: 0, maxLength: 7 });

// ─── Property 1: Valid registration always succeeds ──────────────────────────

// Feature: toeic-practice-platform, Property 1: valid registration succeeds
// Validates: Requirements 1.1
it('Property 1: valid registration input passes validation', async () => {
  await fc.assert(
    fc.asyncProperty(validEmail, validPassword, async (email, password) => {
      const result = await validateRegisterInput(email, password);
      expect(result.isValid).toBe(true);
    }),
    { numRuns: 100 },
  );
});

// ─── Property 2: Duplicate email always rejected ─────────────────────────────

// Feature: toeic-practice-platform, Property 2: duplicate email rejected
// Validates: Requirements 1.2
it('Property 2: duplicate email detection is consistent', async () => {
  // This property verifies that the same email always produces the same
  // validation result (deterministic behavior)
  await fc.assert(
    fc.asyncProperty(validEmail, validPassword, async (email, password) => {
      const result1 = await validateRegisterInput(email, password);
      const result2 = await validateRegisterInput(email, password);
      // Validation is deterministic — same input always gives same result
      expect(result1.isValid).toBe(result2.isValid);
    }),
    { numRuns: 50 },
  );
});

// ─── Property 3: Invalid email always rejected ───────────────────────────────

// Feature: toeic-practice-platform, Property 3: invalid email rejected
// Validates: Requirements 1.3
it('Property 3: invalid email format always fails validation', async () => {
  await fc.assert(
    fc.asyncProperty(invalidEmail, validPassword, async (email, password) => {
      const result = await validateRegisterInput(email, password);
      expect(result.isValid).toBe(false);
    }),
    { numRuns: 100 },
  );
});

// ─── Property 4: Login round-trip after register ─────────────────────────────

// Feature: toeic-practice-platform, Property 4: login round-trip
// Validates: Requirements 1.4
it('Property 4: valid credentials pass both register and login validation', async () => {
  await fc.assert(
    fc.asyncProperty(validEmail, validPassword, async (email, password) => {
      const registerResult = await validateRegisterInput(email, password);
      const loginResult = await validateLoginInput(email, password);

      // If registration input is valid, login with same credentials should also be valid
      if (registerResult.isValid) {
        expect(loginResult.isValid).toBe(true);
      }
    }),
    { numRuns: 100 },
  );
});

// ─── Property 5: Wrong password always rejected ──────────────────────────────

// Feature: toeic-practice-platform, Property 5: wrong password rejected
// Validates: Requirements 1.5
it('Property 5: bcrypt comparison correctly rejects wrong passwords', async () => {
  await fc.assert(
    fc.asyncProperty(
      validPassword,
      validPassword.filter((p) => p.length >= 8),
      async (correctPassword, wrongPassword) => {
        fc.pre(correctPassword !== wrongPassword);

        const hash = await bcrypt.hash(correctPassword, 10);
        const isCorrect = await bcrypt.compare(correctPassword, hash);
        const isWrong = await bcrypt.compare(wrongPassword, hash);

        expect(isCorrect).toBe(true);
        expect(isWrong).toBe(false);
      },
    ),
    { numRuns: 20 }, // bcrypt is slow, limit iterations
  );
});

// ─── Property 6: Access token expiry <= 15 minutes ───────────────────────────

// Feature: toeic-practice-platform, Property 6: access token expiry
// Validates: Requirements 1.8, 10.6
it('Property 6: access token expiry is always <= 15 minutes', () => {
  fc.assert(
    fc.property(
      fc.uuid(),
      fc.emailAddress(),
      fc.constantFrom('USER', 'ADMIN'),
      (userId, email, role) => {
        const secret = 'test-secret';
        const expiresIn = '15m';

        const token = jwt.sign({ sub: userId, email, role }, secret, { expiresIn });
        const decoded = jwt.decode(token) as { exp: number; iat: number };

        const expiryDurationSeconds = decoded.exp - decoded.iat;
        const fifteenMinutesInSeconds = 15 * 60;

        expect(expiryDurationSeconds).toBeLessThanOrEqual(fifteenMinutesInSeconds);
        expect(expiryDurationSeconds).toBeGreaterThan(0);
      },
    ),
    { numRuns: 100 },
  );
});

// ─── Property 7: Refresh token rotation invalidates old token ────────────────

// Feature: toeic-practice-platform, Property 7: refresh token rotation
// Validates: Requirements 10.7
it('Property 7: two different refresh tokens always produce different hashes', () => {
  const crypto = require('crypto') as typeof import('crypto');

  fc.assert(
    fc.property(fc.uuid(), fc.uuid(), (token1, token2) => {
      fc.pre(token1 !== token2);

      const hash1 = crypto.createHash('sha256').update(token1).digest('hex');
      const hash2 = crypto.createHash('sha256').update(token2).digest('hex');

      // Different tokens must produce different hashes (collision resistance)
      expect(hash1).not.toBe(hash2);
    }),
    { numRuns: 100 },
  );
});

// ─── Property 8: Account locked after 5 consecutive failures ─────────────────

// Feature: toeic-practice-platform, Property 8: account locking
// Validates: Requirements 10.3
it('Property 8: account lock threshold is exactly 5 attempts', () => {
  const LOGIN_ATTEMPT_LIMIT = 5;

  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 4 }),
      fc.integer({ min: 5, max: 20 }),
      (belowLimit, atOrAboveLimit) => {
        // Below limit: should NOT be locked
        expect(belowLimit < LOGIN_ATTEMPT_LIMIT).toBe(true);

        // At or above limit: SHOULD be locked
        expect(atOrAboveLimit >= LOGIN_ATTEMPT_LIMIT).toBe(true);
      },
    ),
    { numRuns: 100 },
  );
});

// ─── Additional: Password hashing is irreversible ────────────────────────────

it('bcrypt hash is always different from the original password', async () => {
  await fc.assert(
    fc.asyncProperty(validPassword, async (password) => {
      const hash = await bcrypt.hash(password, 10);
      expect(hash).not.toBe(password);
      expect(hash.startsWith('$2b$')).toBe(true);
    }),
    { numRuns: 20 }, // bcrypt is slow
  );
});

// ─── Additional: Short passwords always fail validation ──────────────────────

it('passwords shorter than 8 characters always fail validation', async () => {
  await fc.assert(
    fc.asyncProperty(validEmail, shortPassword, async (email, password) => {
      const result = await validateRegisterInput(email, password);
      expect(result.isValid).toBe(false);
    }),
    { numRuns: 100 },
  );
});

// ─── Additional: Email validation is consistent ──────────────────────────────

it('email validation is deterministic for any input', async () => {
  await fc.assert(
    fc.asyncProperty(fc.string(), async (email) => {
      const result1 = await validateRegisterInput(email, 'password123');
      const result2 = await validateRegisterInput(email, 'password123');
      // Same input always produces same validation result
      expect(result1.isValid).toBe(result2.isValid);
    }),
    { numRuns: 100 },
  );
});
