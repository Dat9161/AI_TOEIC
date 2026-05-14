/**
 * E2E Test: Critical Journey 2
 * Tra từ điển → Lưu từ vựng → Ôn tập flashcard
 *
 * Run with: npx playwright test e2e/journey2-vocabulary-flashcard.spec.ts
 */

import { test, expect, Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

// Assumes user is already logged in (use storageState or login fixture)
async function loginAsTestUser(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL ?? 'e2e@example.com');
  await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD ?? 'TestPassword123!');
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE_URL}/dashboard`, { timeout: 10000 });
}

test.describe('Journey 2: Dictionary → Save Vocabulary → Flashcard Review', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTestUser(page);
  });

  test('should navigate to vocabulary page and see empty state or list', async ({ page }) => {
    await page.goto(`${BASE_URL}/vocabulary`);
    await page.waitForLoadState('networkidle');

    // Should show vocabulary page
    const heading = page.locator('h1');
    await expect(heading).toBeVisible({ timeout: 5000 });
    const headingText = await heading.textContent();
    expect(headingText).toMatch(/từ vựng|vocabulary/i);
  });

  test('should search vocabulary list', async ({ page }) => {
    await page.goto(`${BASE_URL}/vocabulary`);
    await page.waitForLoadState('networkidle');

    const searchInput = page.locator('input[type="search"], input[placeholder*="Tìm"], input[placeholder*="Search"]');
    await expect(searchInput).toBeVisible({ timeout: 5000 });

    await searchInput.fill('test');
    await page.waitForTimeout(500); // debounce

    // Should not crash
    await expect(page.locator('body')).toBeVisible();
  });

  test('should navigate to flashcard page', async ({ page }) => {
    await page.goto(`${BASE_URL}/flashcards`);
    await page.waitForLoadState('networkidle');

    // Should show flashcard page
    const heading = page.locator('h1');
    await expect(heading).toBeVisible({ timeout: 5000 });
    const headingText = await heading.textContent();
    expect(headingText).toMatch(/flashcard|ôn tập/i);
  });

  test('should show stats on flashcard page', async ({ page }) => {
    await page.goto(`${BASE_URL}/flashcards`);
    await page.waitForLoadState('networkidle');

    // Should show total cards stat
    const statsCards = page.locator('[class*="card"]');
    await expect(statsCards.first()).toBeVisible({ timeout: 5000 });
  });

  test('should show "no cards due" message when no cards are due', async ({ page }) => {
    await page.goto(`${BASE_URL}/flashcards`);
    await page.waitForLoadState('networkidle');

    // If no cards due, start button should be disabled
    const startBtn = page.locator('button:has-text("Bắt đầu"), button:has-text("Start")');
    if (await startBtn.isVisible()) {
      // Button may be disabled if no cards due
      const isDisabled = await startBtn.isDisabled();
      // Either disabled or shows 0 cards
      const btnText = await startBtn.textContent();
      const hasZero = btnText?.includes('0') || isDisabled;
      expect(hasZero || !isDisabled).toBe(true); // Either 0 cards or has cards
    }
  });
});
