import { expect, test } from '@playwright/test';

test('the names in the command lists are names that a user can type, and they open their page', async ({ page }) => {
	await page.goto('/');
	const index = page.locator('[data-command-index]');
	await expect(index.getByRole('link', { name: 'cgm check', exact: true })).toHaveAttribute('href', '/commands/cgm-check/');
	await expect(index.getByRole('link', { name: 'cgm-check', exact: true })).toHaveCount(0);
	await page.locator('.effects summary').click();
	const changes = page.locator('.effect-names').getByRole('link');
	expect(await changes.count()).toBeGreaterThan(10);
	await expect(changes.filter({ hasText: /^npkg remove$/ })).toHaveAttribute('href', '/commands/npkg-remove/');
	await changes.filter({ hasText: /^gpr$/ }).click();
	await expect(page).toHaveURL(/\/commands\/gpr\/$/);
});
