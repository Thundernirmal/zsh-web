import { expect, test } from '@playwright/test';

test('guide pagination stacks on narrow phones so topic titles never break mid-word', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/docs/');
	const pagination = page.getByRole('navigation', { name: 'Guide pagination' });
	const next = pagination.getByRole('link', { name: /^Next/ });
	const [navBox, nextBox] = await Promise.all([pagination.boundingBox(), next.boundingBox()]);
	expect(Math.abs((nextBox?.width ?? 0) - (navBox?.width ?? 0))).toBeLessThan(1);
	// One line of title text: nothing wrapped, so no word was split.
	expect(await next.locator('strong').evaluate((element) => {
		const range = document.createRange();
		range.selectNodeContents(element);
		return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
	})).toBe(1);
	await page.setViewportSize({ width: 430, height: 932 });
	const [wideNav, wideNext] = await Promise.all([pagination.boundingBox(), next.boundingBox()]);
	expect(wideNext?.width ?? 0).toBeLessThan((wideNav?.width ?? 0) / 2 + 1);
});
