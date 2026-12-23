import { expect, test } from '@playwright/test';

test('each control on the home and setup pages has a visible focus outline in forced colors', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	for (const route of ['/', '/get-started/', '/troubleshooting/', '/404.html']) {
		await page.goto(route);
		await expect(page.locator('main')).toBeVisible();
		await page.evaluate(() => document.querySelectorAll('details').forEach((element) => { element.open = true; }));
		await page.locator('main').focus();
		const missing: string[] = [];
		for (;;) {
			await page.keyboard.press('Tab');
			const focused = await page.evaluate(() => {
				const element = document.activeElement as HTMLElement;
				if (!element.closest('main *')) return null;
				// The search form shows the outline for its field.
				const outlined = [element, element.closest('form')].some((target) => {
					if (!target) return false;
					const { outlineStyle, outlineWidth } = getComputedStyle(target);
					return outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2;
				});
				return { name: element.outerHTML.slice(0, 120), outlined };
			});
			if (!focused) break;
			if (!focused.outlined) missing.push(focused.name);
		}
		expect(missing, route).toEqual([]);
	}
});
