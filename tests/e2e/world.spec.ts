import { test, expect } from '@playwright/test';
test('global network search, outage, recovery and scenario', async ({ page }) => {
  await page.goto('/?globe');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByText(/44 sites.*90 routes/)).toBeVisible();
  await expect(page.locator('#bo-gl canvas')).toBeVisible();
  await click('Explore');
  await page.getByLabel('Search network').fill('Nairobi');
  await page.locator('.entry').first().click();
  await click('Take offline');
  await expect(page.getByText('Disrupted')).toBeVisible();
  await click('Restore');
  await expect(page.getByText('Healthy', { exact: true })).toBeVisible();
  await click('Scenarios');
  await page.locator('.entry').first().click();
  await expect(page.getByText('Disrupted')).toBeVisible();
  await click('Activity');
  await expect(page.getByText('Regional impact')).toBeVisible();
  await click('Reset');
  await expect(page.getByText('Healthy', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});
