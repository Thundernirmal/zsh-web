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
		// Small steps, as a wheel or a finger makes: a block that a jump puts in view does not animate.
		await page.evaluate(async () => {
			for (let y = 0; y <= 1500; y += 25) {
				window.scrollTo({ top: y, behavior: 'instant' });
				await new Promise(requestAnimationFrame);
			}
		});
	};
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await scrollThrough();
	expect(await reveals()).toBe(0);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	// The same address again is a reload, which keeps the scroll position.
	await page.goto('about:blank');
	await page.goto('/docs/');
	await scrollThrough();
	await expect.poll(reveals).toBeGreaterThan(0);
	// Each lift is brief and leaves nothing behind; every card ends fully visible.
	const cards = page.locator('.docs-topic-card');
	await expect.poll(() => cards.evaluateAll((elements) => elements.reduce((count, element) => count + element.getAnimations().length, 0))).toBe(0);
	for (const opacity of await cards.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).opacity))) expect(opacity).toBe('1');
});

test('a scroll reveal never makes a visible block dim again', async ({ page }) => {
	await page.addInitScript(() => {
		const store = window as unknown as { dimmed: string[]; seen: WeakSet<Element> };
		store.dimmed = [];
		store.seen = new WeakSet();
		const tick = () => {
			for (const block of document.querySelectorAll('.docs-topic-card, .docs-pagination a')) {
				const { top, bottom } = block.getBoundingClientRect();
				if (bottom <= 0 || top >= innerHeight) continue;
				// A block can enter the viewport during its reveal, but a block that was fully visible stays so.
				const opacity = Number(getComputedStyle(block).opacity);
				if (opacity === 1) store.seen.add(block);
				else if (store.seen.has(block)) store.dimmed.push(block.textContent!.trim().slice(0, 30));
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	await page.goto('/docs/');
	await page.waitForTimeout(500);
	for (let y = 150; y <= 1500; y += 150) {
		await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
		await page.waitForTimeout(60);
	}
	expect(await page.evaluate(() => (window as unknown as { dimmed: string[] }).dimmed)).toEqual([]);
});
