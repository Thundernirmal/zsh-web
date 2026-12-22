import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('mobile search and filter controls are readable and do not scroll horizontally', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });

	for (const route of ['/commands/', '/tips/']) {
		await page.goto(route);
		const search = page.getByRole('searchbox');
		const searchBox = await search.boundingBox();
		expect(searchBox?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(await search.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
	}

	// Phones pick type and category from two selects sharing one 44px row.
	await page.goto('/commands/');
	await expect(page.getByRole('group', { name: 'Filter commands by type' })).toBeHidden();
	const type = page.getByRole('combobox', { name: 'Filter commands by type' });
	const category = page.getByRole('combobox', { name: 'Filter commands by category' });
	const [typeBox, categoryBox] = await Promise.all([type.boundingBox(), category.boundingBox()]);
	for (const box of [typeBox, categoryBox]) expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	expect(Math.abs((typeBox?.y ?? 0) - (categoryBox?.y ?? 1))).toBeLessThanOrEqual(1);
	expect((typeBox?.x ?? 0) + (typeBox?.width ?? 0)).toBeLessThanOrEqual(categoryBox?.x ?? 0);
	for (const trigger of [type, category]) {
		expect(await trigger.evaluate(({ clientWidth, scrollWidth }) => scrollWidth <= clientWidth)).toBe(true);
	}
	// Results start higher than with the former five-button grid.
	const firstRow = await page.locator('[data-command]').first().boundingBox();
	expect(firstRow?.y ?? Infinity).toBeLessThan(520);

	// Open the select exactly once after hydration: a second click on an open
	// select is blocked by its popup, so retrying the click cannot recover.
	await waitForSearchIsland(page);
	await type.click();
	const functions = page.getByRole('option', { name: /^Functions \(/ });
	await expect(functions).toBeVisible();
	await functions.click();
	await expect(page).toHaveURL(/type=function/);
	await expect(type).toContainText('Functions');
	await expect(page.locator('[data-command]').first()).toContainText('Function');
});

test('phones reach the command results soon after the page title', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/commands/?q=upkg');
	await expect(page.locator('[data-command]')).toHaveCount(2);
	expect((await page.locator('[data-command]').first().boundingBox())?.y ?? Infinity).toBeLessThan(400);
});
