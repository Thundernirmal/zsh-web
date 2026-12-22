import { expect, test } from '@playwright/test';

test('tip requirements read naturally and remain searchable', async ({ page }) => {
  await page.goto('/tips/?q=fakeroot');
  await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('fakeroot');
  await expect(page.getByText('Available when pacman, checkupdates, and fakeroot are installed', { exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('$+commands[');
});
