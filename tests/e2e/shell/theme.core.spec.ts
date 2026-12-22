import { expect, test } from '@playwright/test';
import { expectRoute } from '../helpers';

for (const [scheme, theme, hex, rgb] of [
	['light', 'latte', '#eff1f5', 'rgb(239, 241, 245)'],
	['dark', 'mocha', '#1e1e2e', 'rgb(30, 30, 46)'],
] as const) {
	test(`browser chrome follows a ${scheme} system scheme with Catppuccin ${theme}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
		await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
		for (const meta of await page.locator('meta[name="theme-color"]').all()) await expect(meta).toHaveAttribute('content', hex);
		const colors = await page.evaluate(() => ({
			html: getComputedStyle(document.documentElement).backgroundColor,
			body: getComputedStyle(document.body).backgroundColor,
			scheme: getComputedStyle(document.documentElement).colorScheme,
		}));
		expect(colors).toEqual({ html: rgb, body: rgb, scheme: scheme });
	});
}

test('a stored theme overrides the system scheme and survives client-side navigation', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.addInitScript(() => localStorage.setItem('theme', 'mocha'));
	await page.goto('/');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await page.locator('[data-site-header]').getByRole('link', { name: 'Tips', exact: true }).click();
	await expect(page).toHaveURL(/\/tips\/?$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	for (const meta of await page.locator('meta[name="theme-color"]').all()) await expect(meta).toHaveAttribute('content', '#1e1e2e');
	expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 30, 46)');
});

test('the header toggle switches, persists, and carries the theme across navigation', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const html = page.locator('html');
	const toggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(html).toHaveAttribute('data-theme', 'latte');
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(html).not.toHaveClass(/theme-switching/);
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('mocha');
	await page.locator('[data-site-header]').getByRole('link', { name: 'Guide', exact: true }).click();
	await expectRoute(page, '/docs/');
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	const swappedToggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(swappedToggle).toHaveAttribute('aria-pressed', 'true');
	await swappedToggle.focus();
	await page.keyboard.press('Enter');
	await expect(html).toHaveAttribute('data-theme', 'latte');
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'latte');
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('latte');
});

test('rapid theme toggles settle on the last choice and the toggle says what a click does', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const html = page.locator('html');
	const toggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(toggle).toHaveAttribute('title', 'Switch to dark theme');
	// A second switch during the reveal supersedes the first instead of queueing behind it.
	await toggle.click();
	await toggle.click();
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(html).not.toHaveClass(/theme-switching/);
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(toggle).toHaveAttribute('title', 'Switch to light theme');
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('mocha');
	await toggle.focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(html).not.toHaveClass(/theme-switching/);
});

test('without JavaScript the system scheme applies and the inert toggle stays hidden', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'dark' });
	const page = await context.newPage();
	await page.goto('/');
	await expect(page.locator('html')).not.toHaveAttribute('data-theme');
	await expect(page.locator('[data-theme-toggle]')).toBeHidden();
	expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 30, 46)');
	await context.close();
});

test('without a stored theme, a live system scheme change switches the theme', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'latte');
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
});

test('a theme choice goes to a second open tab without a reload', async ({ page, context }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const second = await context.newPage();
	await second.emulateMedia({ colorScheme: 'light' });
	await second.goto('/get-started/');
	await expect(second.locator('html')).toHaveAttribute('data-theme', 'latte');
	await page.bringToFront();
	await page.locator('[data-theme-toggle]').click();
	await expect(second.locator('html')).toHaveAttribute('data-theme', 'mocha');
	await expect(second.locator('[data-theme-toggle]')).toHaveAttribute('aria-pressed', 'true');
	await expect(second.locator('html')).not.toHaveClass(/theme-switching/);
});
