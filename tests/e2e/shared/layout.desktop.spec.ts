import { expect, test } from '@playwright/test';

const siteRoutes = ['/', '/commands/', '/tips/', '/docs/', '/404.html'];
const desktopViewports = [
	{ width: 1024, height: 768 },
	{ width: 1280, height: 800 },
	{ width: 1440, height: 900 },
	{ width: 1920, height: 1080 },
];

test('site routes fit and center the content shell at desktop viewports', async ({ page }) => {
	// Load each route once and resize through the viewports; layout is CSS-driven.
	for (const route of siteRoutes) {
		await page.goto(route);
		for (const viewport of desktopViewports) {
			await page.setViewportSize(viewport);
			const dimensions = await page.evaluate(() => {
				const main = document.querySelector<HTMLElement>('main.content-shell');
				const rect = main?.getBoundingClientRect();
				return {
					documentWidth: document.documentElement.scrollWidth,
					viewportWidth: document.documentElement.clientWidth,
					layoutWidth: window.innerWidth,
					mainLeft: rect?.left ?? -1,
					mainWidth: rect?.width ?? -1,
				};
			});

			expect(dimensions.documentWidth, `${route} should fit ${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(dimensions.viewportWidth);
			expect(dimensions.mainWidth).toBeGreaterThan(0);
			expect(dimensions.mainWidth).toBeLessThanOrEqual(1600);
			const rightGutter = dimensions.layoutWidth - dimensions.mainLeft - dimensions.mainWidth;
			expect(Math.abs(dimensions.mainLeft - rightGutter), `${route} should remain centered at ${viewport.width}px`).toBeLessThanOrEqual(16);
		}
	}
});

test('desktop page sections use their wide-screen grid layouts', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	// Both boxes in one read: a font that loads between two reads would move the second.
	const { index, card } = await page.locator('[data-command-index]').evaluate((element) => ({
		index: element.querySelector('dl')!.getBoundingClientRect().toJSON() as DOMRect,
		card: element.querySelector('[data-command-card]')!.getBoundingClientRect().toJSON() as DOMRect,
	}));
	expect(Math.abs(index.y - card.y)).toBeLessThanOrEqual(4);
	expect(card.x).toBeGreaterThanOrEqual(index.x + index.width);

	await page.goto('/commands/');
	await expect(page.getByRole('link', { name: 'upkg details', exact: true })).toHaveAttribute('href', '/commands/upkg/');

	await page.goto('/tips/');
	const searchBox = await page.getByRole('searchbox').boundingBox();
	const categoryBox = await page.locator('[data-slot="select-trigger"]').boundingBox();
	expect(searchBox).not.toBeNull();
	expect(categoryBox).not.toBeNull();
	expect(Math.abs((searchBox?.y ?? 0) - (categoryBox?.y ?? 0))).toBeLessThanOrEqual(2);
	expect(searchBox?.width ?? 0).toBeGreaterThan(categoryBox?.width ?? 0);
});

test('enlarged text never makes a page scroll sideways at laptop width', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 768 });
	for (const route of siteRoutes) {
		await page.goto(route);
		await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
		await expect.poll(() => page.evaluate(() =>
			document.documentElement.scrollWidth - document.documentElement.clientWidth), route).toBeLessThanOrEqual(1);
	}
});

test('desktop search fields advertise the "/" keyboard shortcut', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	for (const route of ['/commands/', '/tips/', '/docs/']) {
		await page.goto(route);
		await expect(page.locator('main .keyboard-hint')).toBeVisible();
	}
});
