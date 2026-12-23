import { expect, test } from '@playwright/test';

test('an option in inline code stays on one line', async ({ page }) => {
	await page.goto('/troubleshooting/');
	await page.evaluate(() => document.fonts.ready);
	for (const width of [1440, 1024, 390]) {
		await page.setViewportSize({ width, height: 900 });
		const broken = await page.locator('main :not(pre) > code').evaluateAll((codes) => codes.filter((code) => {
			const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
			const range = document.createRange();
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				for (const option of node.textContent!.matchAll(/\S*-\S*/g)) {
					range.setStart(node, option.index);
					range.setEnd(node, option.index + option[0].length);
					if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) return true;
				}
			}
			return false;
		}).map((code) => code.textContent));
		expect(broken, `${width}px`).toEqual([]);
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
	}
});
