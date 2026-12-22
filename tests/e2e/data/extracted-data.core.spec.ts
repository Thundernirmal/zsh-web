import { expect, test } from '@playwright/test';

test('tip requirements read naturally and remain searchable', async ({ page }) => {
  await page.goto('/tips/?q=fakeroot');
  await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('fakeroot');
  await expect(page.getByText('Available when pacman, checkupdates, and fakeroot are installed', { exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('$+commands[');
});

test('a global alias page gives the setting that starts the alias', async ({ page }) => {
  await page.goto('/commands/ne/');
  await expect(page.getByText('Off by default. Set ZSH_GLOBAL_ALIASES=1 before you load init.zsh.', { exact: true }).first()).toBeVisible();
});

test('command pages explain the options and subcommands of the help text', async ({ page }) => {
  const main = page.locator('main');
  const shows = async (code: string, explanation: string) => {
    await expect(main.locator('pre').getByText(code, { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(main.getByText(explanation, { exact: true }).filter({ visible: true })).toHaveCount(1);
  };
  await page.goto('/commands/ff/');
  await shows('--hidden', 'Include hidden entries (default)');
  await shows('--no-ignore', 'Include .git directories. With fd, also include ignored entries');
  await page.goto('/commands/extract/');
  await shows('-k, --keep, --keep-input', 'Keep the compressed input file');
  await page.goto('/commands/zwork/');
  await shows('path NAME', 'Print the path of a workspace');
  await shows('save NAME', 'Save the current directory as a workspace');
});
