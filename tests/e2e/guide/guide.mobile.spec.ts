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

test('phones reach a guide topic soon after the page title', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	const top = async (selector: string) => (await page.locator(selector).first().boundingBox())?.y ?? Infinity;

	await page.goto('/docs/packages/');
	// The topic and section menus share a row, and the idle search status is for screen readers only.
	expect(await top('.docs-outline')).toBeCloseTo(await top('[data-docs-menu]'), 0);
	const status = page.locator('[data-search-status]');
	expect((await status.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(1);
	expect(await top('.markdown-doc')).toBeLessThan(400);
	// An open menu takes the full width, and its links work.
	await page.locator('.docs-outline summary').click();
	expect((await page.locator('.docs-outline').boundingBox())?.width ?? 0).toBeGreaterThan(300);
	await page.locator('.docs-outline').getByRole('link').first().click();
	await expect(page).toHaveURL(/#/);
	// With a query the status has something to say, so it shows.
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.getByRole('searchbox', { name: 'Search the Guide' }).fill('brew');
	await expect(status).toHaveText(/sections? found/);
	await expect.poll(async () => (await status.boundingBox())?.height ?? 0).toBeGreaterThan(10);
});

test('the guide menu, search and copy controls are at least 44px high on phones', async ({ page }) => {
	await page.goto('/docs/finders/');
	for (const control of [page.locator('[data-docs-menu] summary'), page.getByRole('searchbox'), page.locator('.code-copy').first(), page.locator('.docs-outline summary')]) {
		expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	}
});

test('touch tablets keep 44px guide targets', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto('/docs/finders/');
	for (const control of [page.locator('.code-copy').first(), page.getByRole('link', { name: 'Back to the Guide', exact: true })]) {
		expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	}
});

test('each section link and topic link is at least 44px high on touch', async ({ page }) => {
	for (const width of [320, 820, 1180]) {
		await page.setViewportSize({ width, height: 1180 });
		await page.goto('/docs/commands/');
		if (width < 1024) for (const summary of await page.locator('.docs-sidebar summary').all()) await summary.click();
		const links = page.locator('.docs-sidebar a, .docs-snapshot a, .heading-anchor').filter({ visible: true });
		const small = await links.evaluateAll((elements) => elements.filter((element) => element.getBoundingClientRect().height < 44).map((element) => element.textContent || element.getAttribute('href')));
		expect(small, `${width}px`).toEqual([]);
	}
});

test('an open section list does not make the topic list narrow on a tablet', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto('/docs/packages/');
	const browse = page.locator('[data-docs-menu]');
	const closed = (await browse.boundingBox())!.width;
	await page.locator('.docs-outline summary').click();
	expect((await browse.boundingBox())!.width).toBe(closed);
	expect(closed).toBeGreaterThan(300);
	expect(await browse.locator('summary').evaluate((element) => {
		const range = document.createRange();
		range.selectNodeContents(element.firstChild!);
		return range.getClientRects().length;
	})).toBe(1);
});
