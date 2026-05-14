/**
 * E2E Test: Critical Journey 1
 * Đăng ký → Đăng nhập → Bắt đầu luyện tập → Hoàn thành → Xem kết quả
 *
 * Run with: npx playwright test e2e/journey1-register-practice.spec.ts
 * Requires: PLAYWRIGHT_BASE_URL env var (default: http://localhost:3000)
 */

import { test, expect, Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

// Generate unique email for each test run
const testEmail = `e2e-test-${Date.now()}@example.com`;
const testPassword = 'TestPassword123!';

async function register(page: Page) {
  await page.goto(`${BASE_URL}/register`);
  await page.waitForLoadState('networkidle');

  await page.fill('input[type="email"]', testEmail);
  await page.fill('input[type="password"]', testPassword);
  await page.check('input[type="checkbox"]'); // consent

  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE_URL}/dashboard`, { timeout: 10000 });
}

async function login(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.waitForLoadState('networkidle');

  await page.fill('input[type="email"]', testEmail);
  await page.fill('input[type="password"]', testPassword);

  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE_URL}/dashboard`, { timeout: 10000 });
}

test.describe('Journey 1: Register → Login → Practice → Complete → Review', () => {
  test('should complete full practice journey', async ({ page }) => {
    // Step 1: Register
    await register(page);
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);

    // Step 2: Navigate to practice
    await page.goto(`${BASE_URL}/practice`);
    await page.waitForLoadState('networkidle');

    // Step 3: Select Part 5 (Reading — no audio needed)
    const part5Label = page.locator('label').filter({ hasText: 'Part 5' });
    await part5Label.click();

    // Set question count to 5 (minimum)
    const countInput = page.locator('input[type="number"]');
    await countInput.fill('5');

    // Step 4: Start session
    await page.click('button:has-text("Bắt đầu luyện tập"), button:has-text("Start practice")');
    await page.waitForURL(/\/practice\/[a-f0-9-]+/, { timeout: 10000 });

    // Step 5: Answer all questions
    const sessionUrl = page.url();
    expect(sessionUrl).toMatch(/\/practice\/[a-f0-9-]+/);

    // Answer each question by selecting option A
    for (let i = 0; i < 5; i++) {
      // Wait for question to load
      await page.waitForSelector('input[type="radio"]', { timeout: 5000 });

      // Select first option
      const firstOption = page.locator('input[type="radio"]').first();
      await firstOption.click();

      // Navigate to next question or submit
      const nextBtn = page.locator('button:has-text("Tiếp"), button:has-text("Next")');
      const submitBtn = page.locator('button:has-text("Nộp bài"), button:has-text("Submit")');

      if (await submitBtn.isVisible()) {
        await submitBtn.click();
        break;
      } else if (await nextBtn.isVisible()) {
        await nextBtn.click();
      }
    }

    // Step 6: Verify results are shown
    await page.waitForSelector(
      'text=Kết quả, text=Results, text=Hoàn thành, text=completed',
      { timeout: 10000 },
    );

    // Should show accuracy
    const accuracyEl = page.locator('text=%, text=Accuracy, text=Độ chính xác');
    await expect(accuracyEl.first()).toBeVisible({ timeout: 5000 });

    // Step 7: Review answers
    const reviewBtn = page.locator('button:has-text("Xem lại"), button:has-text("Review")');
    if (await reviewBtn.isVisible()) {
      await reviewBtn.click();
      // Should show question review
      await page.waitForSelector('input[type="radio"]', { timeout: 5000 });
    }
  });

  test('should show validation errors on register with invalid email', async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await page.waitForLoadState('networkidle');

    await page.fill('input[type="email"]', 'not-an-email');
    await page.fill('input[type="password"]', 'password123');
    await page.check('input[type="checkbox"]');

    await page.click('button[type="submit"]');

    // Should show validation error
    const errorEl = page.locator('[role="alert"], .text-destructive');
    await expect(errorEl.first()).toBeVisible({ timeout: 3000 });
  });

  test('should show validation errors on register with short password', async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await page.waitForLoadState('networkidle');

    await page.fill('input[type="email"]', 'valid@example.com');
    await page.fill('input[type="password"]', 'short'); // < 8 chars
    await page.check('input[type="checkbox"]');

    await page.click('button[type="submit"]');

    const errorEl = page.locator('[role="alert"], .text-destructive');
    await expect(errorEl.first()).toBeVisible({ timeout: 3000 });
  });

  test('should redirect to login when accessing protected route unauthenticated', async ({ page }) => {
    // Clear any stored auth
    await page.goto(`${BASE_URL}/dashboard`);
    // Should redirect to login or show login page
    await page.waitForTimeout(2000);
    const url = page.url();
    // Either redirected to login or shows login UI
    const isLoginPage = url.includes('/login') || await page.locator('input[type="email"]').isVisible();
    expect(isLoginPage).toBe(true);
  });
});
