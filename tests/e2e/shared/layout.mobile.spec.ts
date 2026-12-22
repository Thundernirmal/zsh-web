import { expect, test } from '@playwright/test';

const siteRoutes = ['/', '/commands/', '/tips/', '/docs/', '/404.html'];
const phoneViewports = [
	{ width: 320, height: 800 },
	{ width: 360, height: 800 },
	{ width: 390, height: 844 },
	{ width: 430, height: 932 },
	{ width: 667, height: 375 },
];

test('site routes fit required mobile viewports', async ({ page }) => {
	// Load each route once and resize through the viewports; layout is CSS-driven.
	for (const route of siteRoutes) {
		await page.goto(route);
		for (const viewport of phoneViewports) {
			await page.setViewportSize(viewport);
			const dimensions = await page.evaluate(() => ({
				documentWidth: document.documentElement.scrollWidth,
				viewportWidth: document.documentElement.clientWidth,
			}));
			expect(dimensions.documentWidth, `${route} should fit ${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(dimensions.viewportWidth);
		}
	}
});

test('phones reach the reference soon after the page title', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	const top = async (selector: string) => (await page.locator(selector).first().boundingBox())?.y ?? Infinity;

	await page.goto('/docs/packages/');
	// The topic and section menus share a row, and the idle search status is for screen readers only.
	expect(await top('.docs-outline')).toBeCloseTo(await top('[data-docs-menu]'), 0);
	const status = page.locator('[data-search-status]');
	expect((await status.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(1);
	expect(await top('.markdown-doc')).toBeLessThan(400);
	// An open menu takes the full width, and its links work.
	await page.locator('.docs-outline summary').click();
	expect((await page.locator('.docs-outline').boundingBox())?.width ?? 0).toBeGreaterThan(300);
	await page.locator('.docs-outline').getByRole('link').first().click();
	await expect(page).toHaveURL(/#/);
	// With a query the status has something to say, so it shows.
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.getByRole('searchbox', { name: 'Search docs' }).fill('brew');
	await expect(status).toHaveText(/matching section/);
	await expect.poll(async () => (await status.boundingBox())?.height ?? 0).toBeGreaterThan(10);

	await page.goto('/commands/?q=upkg');
	await expect(page.locator('[data-command]')).toHaveCount(2);
	expect(await top('[data-command]')).toBeLessThan(400);
});

test('touch devices do not advertise the "/" keyboard shortcut in search fields', async ({ page }) => {
	for (const route of ['/commands/', '/tips/', '/docs/']) {
		await page.goto(route);
		await expect(page.locator('main .keyboard-hint')).toHaveCount(1);
		await expect(page.locator('main .keyboard-hint')).toBeHidden();
	}
});
