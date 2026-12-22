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
  await expect(page.getByText('On backup', { exact: true })).toBeVisible();
  await click('Activity');
  await expect(page.getByText('Regional impact')).toBeVisible();
  await click('Reset');
  await expect(page.getByText('Healthy', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});

test('guided Atlantic cut explains detours and returns to the original route', async ({ page }) => {
  await page.goto('/?globe');
  await page.getByRole('button', { name: 'Cut cable', exact: true }).click();
  await expect(page.locator('.path')).toHaveCount(2);
  await expect(page.locator('.backups')).toContainText('New York → Ashburn → Dublin');
  await expect(page.locator('.backups')).toContainText('New York → London → Dublin');
  await page.getByRole('button', { name: 'Repair cable' }).click();
  await expect(page.locator('.explanation')).toContainText('direct 62 ms route');
  await expect(page.locator('.path')).toHaveCount(0);
});

test('network stays visible without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/?globe');
  await expect(page.locator('.light-earth')).toBeVisible();
  await page.getByRole('button', { name: 'Cut cable', exact: true }).click();
  await expect(page.locator('.light-earth path[stroke="#ff526a"]')).toBeVisible();
});
test('Earth images can fail without removing the network', async ({ page }) => {
  await page.route('**/earth-*.jpg', (route) => route.abort());
  await page.goto('/?globe');
  await expect(page.locator('.light-earth')).toBeVisible();
  await page.getByRole('button', { name: 'Cut cable', exact: true }).click();
  await expect(page.locator('.path')).toHaveCount(2);
  await expect(page.locator('.light-earth')).toBeVisible();
});
