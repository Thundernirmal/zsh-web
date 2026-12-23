import { expect, test } from '@playwright/test';

test('on a wide screen, the lines and the text of the setup pages stop together', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const route of ['/get-started/', '/troubleshooting/']) {
		for (const width of [1280, 1920]) {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(route);
			const [line, text] = await page.locator('.steps > section').first().evaluate((section) => [
				section.getBoundingClientRect(), section.lastElementChild!.getBoundingClientRect(),
			].map((box) => box.right));
			expect(Math.abs(line - text), `${route} ${width}px`).toBeLessThanOrEqual(1);
			const main = (await page.locator('main').boundingBox())!;
			expect(line, `${route} ${width}px`).toBeLessThanOrEqual(main.x + 32 + 1280 + 1);
		}
	}
});
