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

test('touch devices do not advertise the "/" keyboard shortcut in search fields', async ({ page }) => {
	for (const route of ['/commands/', '/tips/', '/docs/']) {
		await page.goto(route);
		await expect(page.locator('main .keyboard-hint')).toHaveCount(1);
		await expect(page.locator('main .keyboard-hint')).toBeHidden();
	}
});
