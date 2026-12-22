import { expect, test } from '@playwright/test';

test('scroll reveals never hide content and stay off under reduced motion', async ({ page }) => {
	await page.addInitScript(() => {
		const animate = Element.prototype.animate;
		(window as unknown as { reveals: number }).reveals = 0;
		Element.prototype.animate = function (...args) {
			if (this.matches('.docs-topic-card, .docs-pagination a')) (window as unknown as { reveals: number }).reveals += 1;
			return animate.apply(this, args);
		};
	});
	const reveals = () => page.evaluate(() => (window as unknown as { reveals: number }).reveals);
	const scrollThrough = async () => {
		for (let y = 300; y <= 1500; y += 300) {
			await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
			await page.waitForTimeout(50);
		}
	};
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await scrollThrough();
	expect(await reveals()).toBe(0);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/docs/');
	await scrollThrough();
	await expect.poll(reveals).toBeGreaterThan(0);
	// Each lift is brief and leaves nothing behind; every card ends fully visible.
	const cards = page.locator('.docs-topic-card');
	await expect.poll(() => cards.evaluateAll((elements) => elements.reduce((count, element) => count + element.getAnimations().length, 0))).toBe(0);
	for (const opacity of await cards.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).opacity))) expect(opacity).toBe('1');
});
