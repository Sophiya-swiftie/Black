import { test, expect } from '@playwright/test';

test('trace a detour and repair it in BLANKIN', async ({ page }) => {
  await page.goto('/?globe&lite');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Routes');
  const summary = page.locator('.planner h3');
  await expect(summary).toHaveText('62 ms · 1 link');
  await page.locator('.hopRow [title]').first().click();
  await expect(summary).toContainText('links');
  await page.locator('.planner .repair').click();
  await expect(summary).toHaveText('62 ms · 1 link');
  await click('Swap cities');
  await expect(page.getByLabel('Origin city')).toHaveValue('dublin');
  await click('Focus mode');
  await page.keyboard.press('Escape');
  await expect(page.locator('.planner')).toBeVisible();
});

test('preview a capacity change and apply it in BLANKIN', async ({ page }) => {
  await page.goto('/');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('What-if lab');
  await click('Full capacity');
  await expect(page.getByLabel('Cable capacity')).toHaveValue('100');
  await click('Cut');
  await expect(page.getByLabel('Cable capacity')).toHaveValue('0');
  await page.locator('.lab summary').first().click();
  await expect(page.locator('.lab details small').first()).toBeVisible();
  await click('Apply test');
  await expect(page.locator('.lab')).toHaveCount(0);
  await click('Quick cut');
  await click('Exit quick cut');
});
