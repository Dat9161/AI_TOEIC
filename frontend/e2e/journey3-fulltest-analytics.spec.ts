/**
 * E2E Test: Critical Journey 3
 * Thi thử full test → Xem điểm → Xem dashboard analytics
 *
 * Run with: npx playwright test e2e/journey3-fulltest-analytics.spec.ts
 */

import { test, expect, Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

async function loginAsTestUser(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL ?? 'e2e@example.com');
  await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD ?? 'TestPassword123!');
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE_URL}/dashboard`, { timeout: 10000 });
}

test.describe('Journey 3: Full Test → Score → Analytics Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTestUser(page);
  });

  test('should show full test selection page', async ({ page }) => {
    await page.goto(`${BASE_URL}/test`);
    await page.waitForLoadState('networkidle');

    const heading = page.locator('h1');
    await expect(heading).toBeVisible({ timeout: 5000 });
    const headingText = await heading.textContent();
    expect(headingText).toMatch(/thi thử|full test/i);
  });

  test('should show test format options', async ({ page }) => {
    await page.goto(`${BASE_URL}/test`);
    await page.waitForLoadState('networkidle');

    // Should show L&R option
    const lrOption = page.locator('text=Listening & Reading, text=L&R');
    await expect(lrOption.first()).toBeVisible({ timeout: 5000 });
  });

  test('should require confirmation before starting test', async ({ page }) => {
    await page.goto(`${BASE_URL}/test`);
    await page.waitForLoadState('networkidle');

    // Start button should be disabled without confirmation
    const startBtn = page.locator('button:has-text("Bắt đầu thi"), button:has-text("Start test")');
    await expect(startBtn).toBeVisible({ timeout: 5000 });
    await expect(startBtn).toBeDisabled();

    // Check confirmation checkbox
    const confirmCheckbox = page.locator('input[type="checkbox"]');
    await confirmCheckbox.click();

    // Now button should be enabled
    await expect(startBtn).toBeEnabled();
  });

  test('should show analytics dashboard with stats', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Should show dashboard heading
    const heading = page.locator('h1');
    await expect(heading).toBeVisible({ timeout: 5000 });
    const headingText = await heading.textContent();
    expect(headingText).toMatch(/thống kê|analytics/i);

    // Should show stat cards
    const statCards = page.locator('[class*="card"]');
    await expect(statCards.first()).toBeVisible({ timeout: 5000 });
  });

  test('should show time range selector on dashboard', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Should show time range buttons
    const timeRangeBtn = page.locator('button:has-text("7 ngày"), button:has-text("7 days")');
    await expect(timeRangeBtn.first()).toBeVisible({ timeout: 5000 });
  });

  test('should navigate to progress report', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard/progress`);
    await page.waitForLoadState('networkidle');

    const heading = page.locator('h1');
    await expect(heading).toBeVisible({ timeout: 5000 });
    const headingText = await heading.textContent();
    expect(headingText).toMatch(/tiến độ|progress/i);
  });

  test('should show weak areas panel on dashboard', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Should show weak areas section
    const weakAreasSection = page.locator('text=Khu vực cần cải thiện, text=Areas for Improvement');
    await expect(weakAreasSection.first()).toBeVisible({ timeout: 5000 });
  });
});
