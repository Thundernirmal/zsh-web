import { expect, test } from '@playwright/test';

test('tip copy buttons sit beside the tip they copy', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	// Tips are in the sequence of their IDs, so select the tip with a search.
	await page.goto('/tips/?q=croot');
	await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('croot');
	const tip = page.getByRole('listitem').filter({ hasText: 'Run croot to go to the root' });
	const copy = tip.getByRole('button', { name: 'Copy command: croot' });
	await expect(copy).toBeVisible();
	const [text, button] = await Promise.all([tip.locator('[data-slot="item-description"]').boundingBox(), copy.boundingBox()]);
	const gap = (button?.x ?? 0) - ((text?.x ?? 0) + (text?.width ?? 0));
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThanOrEqual(16);
	expect(button?.y ?? 0).toBeLessThan((text?.y ?? 0) + (text?.height ?? 0));
});

test('tips search follows the page introduction without a stats row', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/tips/');
	const intro = await page.locator('main header').first().boundingBox();
	const search = await page.getByRole('searchbox', { name: 'Search tips' }).boundingBox();
	expect((search?.y ?? Infinity) - ((intro?.y ?? 0) + (intro?.height ?? 0))).toBeLessThan(48);
	await expect(page.getByText('tip records')).toHaveCount(0);
});

test('the tip search and the category filter share one row', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/tips/');
	const searchBox = await page.getByRole('searchbox').boundingBox();
	const categoryBox = await page.locator('[data-slot="select-trigger"]').boundingBox();
	expect(searchBox).not.toBeNull();
	expect(categoryBox).not.toBeNull();
	expect(Math.abs((searchBox?.y ?? 0) - (categoryBox?.y ?? 0))).toBeLessThanOrEqual(2);
	expect(searchBox?.width ?? 0).toBeGreaterThan(categoryBox?.width ?? 0);
});
