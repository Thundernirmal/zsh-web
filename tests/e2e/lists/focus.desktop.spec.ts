import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('each list control shows focus and the selected type in forced-colors mode', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	for (const [route, controls] of [
		['/commands/?q=git', ['input', '[data-command-filter="all"]', '[role="combobox"]:visible', 'button[aria-label^="Search:"]', '[data-slot="accordion-trigger"]', '.command-reference-link']],
		['/tips/', ['input', '[role="combobox"]', '[role="listitem"]']],
	] as const) {
		await page.goto(route);
		await waitForSearchIsland(page);
		for (const selector of controls) {
			const control = page.locator('[data-search-page]').locator(selector).first();
			const outline = () => control.evaluate((element) => {
				const { outlineStyle, outlineWidth } = getComputedStyle(element);
				return outlineStyle === 'none' ? 0 : Number.parseFloat(outlineWidth);
			});
			await page.evaluate(() => (document.activeElement as HTMLElement).blur());
			expect(await outline(), `${selector} without focus`).toBe(0);
			await control.focus();
			expect(await outline(), `${selector} with focus`).toBeGreaterThanOrEqual(2);
		}
	}
	await page.goto('/commands/');
	const background = (type: string) => page.locator(`[data-command-filter="${type}"]`).evaluate((element) => getComputedStyle(element).backgroundColor);
	expect(await background('all')).not.toBe(await background('function'));
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`the selected type is clear in the ${colorScheme} theme`, async ({ page }) => {
		await page.emulateMedia({ colorScheme });
		await page.goto('/commands/');
		const colors = await page.locator('[data-command-filter="all"]').evaluate((element) => {
			const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
			const background = getComputedStyle(document.body).backgroundColor;
			const luminance = (color: string) => {
				// A color can be transparent in part, so it goes on the background of the page.
				for (const style of [background, color]) {
					canvas.fillStyle = style;
					canvas.fillRect(0, 0, 1, 1);
				}
				const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
					const part = value / 255;
					return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
				});
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			return [getComputedStyle(element).borderBottomColor, background].map(luminance);
		});
		const [low, high] = colors.sort((a, b) => a - b);
		expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(3);
	});
}
