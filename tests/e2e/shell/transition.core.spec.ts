import { expect, test } from '@playwright/test';
import { expectRoute, headerLink } from '../helpers';

const theme = 'theme-toggle';

test('two fast clicks on the theme button give the first theme again', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/commands/');
	const box = (await page.locator(`.${theme}`).boundingBox())!;
	const point = [box.x + box.width / 2, box.y + box.height / 2] as const;
	await page.evaluate(() => {
		const store = window as unknown as { themes: string[] };
		store.themes = [];
		new MutationObserver(() => {
			const value = document.documentElement.dataset.theme!;
			if (store.themes.at(-1) !== value) store.themes.push(value);
		}).observe(document.documentElement, { attributeFilter: ['data-theme'] });
	});
	// Raw clicks: a locator would wait until the transition stops covering the page.
	await page.mouse.click(...point);
	await page.waitForTimeout(100);
	await page.mouse.click(...point);
	await expect(page.locator('html')).not.toHaveClass(/theme-switching/);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'latte');
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('latte');
	expect(await page.evaluate(() => (window as unknown as { themes: string[] }).themes)).toEqual(['mocha', 'latte']);
	await expect(page.locator(`.${theme}`)).toHaveAttribute('aria-pressed', 'false');
});

test('a click in the header during a page transition opens the page', async ({ page }) => {
	// A slow fade gives slow computers sufficient time to click during the transition.
	await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
		const style = document.createElement('style');
		style.textContent = '::view-transition-old(root), ::view-transition-new(root) { animation-duration: 3s !important; }';
		document.documentElement.append(style);
	}));
	await page.goto('/get-started/');
	const box = (await headerLink(page, '/tips/').boundingBox())!;
	await page.evaluate(() => document.addEventListener('astro:after-swap', () => {
		const style = document.createElement('style');
		style.textContent = '::view-transition-old(root), ::view-transition-new(root) { animation-duration: 3s !important; }';
		document.head.append(style);
	}, { once: true }));
	await headerLink(page, '/docs/').click();
	await expectRoute(page, '/docs/');
	await page.waitForTimeout(100);
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expectRoute(page, '/tips/');
});

test('a page change from a scrolled page fades in place and moves no content', async ({ page, browserName }) => {
	await page.goto('/commands/');
	test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'This browser has no view transitions.');
	await page.evaluate(() => window.scrollTo({ top: 3000, behavior: 'instant' }));
	await page.evaluate(() => {
		const store = window as unknown as { transition: Promise<{ groups: string[]; rootDurations: number[] }> };
		store.transition = new Promise((resolve) => document.addEventListener('astro:before-swap', (event) => {
			void (event as Event & { viewTransition: ViewTransition }).viewTransition.ready.then(() => {
				const effects = document.getAnimations().map((animation) => animation.effect as KeyframeEffect).filter((effect) => effect.pseudoElement?.startsWith('::view-transition'));
				resolve({
					groups: [...new Set(effects.filter((effect) => effect.getKeyframes().some((frame) => 'transform' in frame && frame.transform !== 'none')).map((effect) => effect.pseudoElement!))],
					rootDurations: effects.filter((effect) => /-(old|new)\(root\)/.test(effect.pseudoElement!)).map((effect) => Number(effect.getTiming().duration)),
				});
			});
		}, { once: true }));
	});
	await headerLink(page, '/docs/').click();
	const { groups, rootDurations } = await page.evaluate(() => (window as unknown as { transition: Promise<{ groups: string[]; rootDurations: number[] }> }).transition);
	expect(groups.filter((group) => group !== '::view-transition-group(root)'), browserName).toEqual([]);
	expect(rootDurations.length).toBeGreaterThan(0);
	expect(new Set(rootDurations)).toEqual(new Set([180]));
	await expectRoute(page, '/docs/');
	for (const selector of ['main', 'footer']) {
		expect(await page.locator(selector).evaluate((element) => getComputedStyle(element).viewTransitionName), selector).toBe('none');
	}
});
