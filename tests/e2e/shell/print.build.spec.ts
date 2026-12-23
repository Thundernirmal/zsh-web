import { expect, test } from '@playwright/test';

for (const path of ['/docs/packages/', '/commands/npkg/', '/commands/', '/get-started/', '/']) {
	test(`${path} prints all its text in Latte and without controls`, async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('theme', 'mocha'));
		await page.goto(path);
		await page.emulateMedia({ media: 'print' });
		// The text width of A4 and Letter with the page margins.
		for (const width of [688, 710]) {
			await page.setViewportSize({ width, height: 1000 });
			const result = await page.evaluate(() => ({
				background: getComputedStyle(document.body).backgroundColor,
				controls: [...document.querySelectorAll<HTMLElement>('.skip-link, .site-header, .docs-sidebar, .docs-search, input:not([aria-hidden]), main button:not([data-slot="accordion-trigger"])')]
					.filter((element) => element.getClientRects().length > 0).map((element) => element.className),
				// Text that is wider than its box cannot scroll on paper.
				cut: [...document.querySelectorAll<HTMLElement>('main :is(table, pre, code, [data-slot="table-container"])')]
					.filter((element) => element.getClientRects().length > 0 && element.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((element) => element.textContent!.slice(0, 40)),
				scrollers: [...document.querySelectorAll<HTMLElement>('main *')].filter((element) => element.scrollWidth > element.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowX) && element.getClientRects().length > 0).map((element) => element.className),
				fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
				display: getComputedStyle(document.querySelector('main')!).display,
			}));
			expect(result, `${width}px`).toEqual({ background: 'rgb(239, 241, 245)', controls: [], cut: [], scrollers: [], fits: true, display: 'block' });
		}
	});
}
