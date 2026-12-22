import { expect, test } from '@playwright/test';

test('the home name and terminal stand side by side and start and end together', async ({ page }) => {
	// The opening slides in; measure it at rest.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	for (const width of [1024, 1280, 1440, 1920]) {
		await page.setViewportSize({ width, height: 900 });
		const { offer, terminal, title, lines } = await page.locator('#home-page-header').evaluate((header) => {
			const box = (selector: string) => header.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
			return {
				offer: box('.home-offer'), terminal: box('.terminal-window'),
				title: parseFloat(getComputedStyle(header.querySelector('h1')!).fontSize),
				// The typed command, comment included, stays on one line.
				lines: new Set([...[...header.querySelectorAll('pre .text-foreground')].at(-1)!.getClientRects()].map((rect) => Math.round(rect.y))).size,
			};
		});
		expect(terminal.x, `${width}px`).toBeGreaterThanOrEqual(offer.right);
		expect(Math.abs(terminal.y - offer.y), `${width}px`).toBeLessThanOrEqual(1);
		expect(Math.abs(terminal.bottom - offer.bottom), `${width}px`).toBeLessThanOrEqual(1);
		expect(title, `${width}px`).toBeGreaterThanOrEqual(76);
		expect(title, `${width}px`).toBeLessThanOrEqual(88);
		expect(lines, `${width}px`).toBe(1);
	}
});

test('the home command index shows the pointed or focused command beside it', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	const index = page.locator('[data-command-index]');
	const card = index.locator('[data-command-card]');
	const name = card.locator('[data-card-name]');
	await expect(name).toHaveText('upkg');

	const glog = index.getByRole('link', { name: 'glog', exact: true });
	const gpr = index.getByRole('link', { name: 'gpr', exact: true });
	// Hovering the neighbour first makes each retry a fresh pointerover while the page script loads.
	await expect.poll(async () => {
		await gpr.hover();
		await glog.hover();
		return name.textContent();
	}).toBe('glog');
	await expect(glog).toHaveAccessibleDescription(await card.locator('[data-card-text]').innerText());

	await glog.focus();
	await page.keyboard.press('Tab');
	await expect(gpr).toBeFocused();
	await expect(name).toHaveText('gpr');
	const [linkColor, nameTone] = await Promise.all([
		gpr.evaluate((element) => getComputedStyle(element).getPropertyValue('--tone')),
		card.evaluate((element) => getComputedStyle(element).getPropertyValue('--tone')),
	]);
	expect(nameTone).toBe(linkColor);
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/commands\/gpr\/$/);
});

test('the home search is on the first screen of a laptop', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/');
	const search = await page.getByRole('searchbox', { name: 'Search commands' }).boundingBox();
	expect((search?.y ?? Infinity) + (search?.height ?? 0)).toBeLessThan(700);
});

test('the home command index and its card share the wide-screen row', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	// Both boxes in one read: a font that loads between two reads would move the second.
	const { index, card } = await page.locator('[data-command-index]').evaluate((element) => ({
		index: element.querySelector('dl')!.getBoundingClientRect().toJSON() as DOMRect,
		card: element.querySelector('[data-command-card]')!.getBoundingClientRect().toJSON() as DOMRect,
	}));
	expect(Math.abs(index.y - card.y)).toBeLessThanOrEqual(4);
	expect(card.x).toBeGreaterThanOrEqual(index.x + index.width);
});
