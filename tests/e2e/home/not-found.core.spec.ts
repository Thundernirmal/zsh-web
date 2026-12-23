import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('404 page is branded and its recovery links work', async ({ page }) => {
	await page.goto('/404.html');
	await expect(page).toHaveTitle(/Page not found \| Nirmal's Shell/);
	await expect(page.getByText('HTTP 404', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Command not found.' })).toBeVisible();
	await expect(page.getByText('zsh: no such page: /requested/page', { exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Return home' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: "Nirmal's Shell" })).toBeVisible();
});

test('the 404 page searches the commands and links to the next steps', async ({ page }) => {
	await page.goto('/404.html');
	const main = page.locator('main');
	await expect(main.getByRole('link', { name: 'Get started', exact: true })).toHaveAttribute('href', '/get-started/');
	await expect(main.getByRole('link', { name: 'Troubleshooting', exact: true })).toHaveAttribute('href', '/troubleshooting/');
	const search = main.getByRole('searchbox', { name: 'Search commands' });
	await search.fill('ripgrep');
	await main.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page).toHaveURL(/\/commands\/\?q=ripgrep$/);
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue('ripgrep');
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});
