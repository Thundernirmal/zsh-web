import { expect, test } from '@playwright/test';

test('late fonts move the page less than the layout shift limit', async ({ page }) => {
	test.setTimeout(60_000);
	await page.route('**/*.woff2', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 700));
		await route.continue();
	});
	await page.addInitScript(() => {
		const store = window as unknown as { shift: number };
		store.shift = 0;
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) store.shift += entry.value;
		}).observe({ type: 'layout-shift', buffered: true });
	});
	await page.setViewportSize({ width: 1280, height: 800 });
	for (const path of ['/', '/docs/', '/docs/packages/', '/commands/', '/get-started/']) {
		await page.goto(path);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(300);
		expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans Variable"')), path).toBe(true);
		expect(await page.evaluate(() => (window as unknown as { shift: number }).shift), path).toBeLessThan(0.1);
	}
});

test.describe('on a phone', () => {
	// A desktop window keeps space for the scrollbar, so its lines have a different width.
	test.use({ isMobile: true, hasTouch: true });

	for (const width of [320, 360, 384, 402, 412, 430, 440]) {
		test(`late fonts do not move the home page at ${width}px`, async ({ page }) => {
			await page.route('**/*.woff2', async (route) => {
				await new Promise((resolve) => setTimeout(resolve, 1200));
				await route.continue();
			});
			await page.addInitScript(() => {
				const store = window as unknown as { shift: number };
				store.shift = 0;
				new PerformanceObserver((list) => {
					for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) store.shift += entry.value;
				}).observe({ type: 'layout-shift', buffered: true });
			});
			await page.setViewportSize({ width, height: 844 });
			await page.goto('/');
			await page.evaluate(() => document.fonts.ready);
			await page.waitForTimeout(300);
			expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans Variable"'))).toBe(true);
			expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1);
		});
	}
});

test('the title of a list page does not wait for an animation', async ({ page }) => {
	for (const path of ['/commands/', '/docs/', '/get-started/']) {
		await page.goto(path);
		expect(await page.locator('.page-header').evaluate((header) => header.getAnimations().length), path).toBe(0);
		expect(await page.locator('.page-header').evaluate((header) => getComputedStyle(header).animationName), path).toBe('none');
	}
});
