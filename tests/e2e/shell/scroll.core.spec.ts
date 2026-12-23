import { expect, test, type Page } from '@playwright/test';
import { expectRoute, headerLink, OTHER_SCRIPTS, scrollPage } from '../helpers';

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Follows a link without a scroll to it. */
async function openPage(page: Page, path: string) {
	await page.locator(`a[href="${path}"]`).first().evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, path);
}

/**
 * The different scroll positions of all rendered frames, in sequence. The recorder starts before the
 * page has content. Firefox can show the end of a page that it has not fully loaded, thus the record
 * does not include the end of the page.
 */
async function recordScroll(page: Page) {
	await page.addInitScript(() => {
		const store = window as unknown as { positions: number[] };
		store.positions = [];
		const tick = () => {
			const y = Math.round(window.scrollY);
			const end = document.documentElement.scrollHeight - window.innerHeight;
			if (document.body && (y === 0 || y < end - 1) && store.positions.at(-1) !== y) store.positions.push(y);
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	return () => page.evaluate(() => (window as unknown as { positions: number[] }).positions);
}

test('Tab through the header keeps the scroll position', async ({ page, browserName }) => {
	// Safari moves Tab focus to links only with Option.
	const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
	for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
		await page.setViewportSize(viewport);
		await page.goto('/commands/');
		const start = 1520;
		await scrollPage(page, start);
		await page.locator('.skip-link').focus();
		for (let count = 0; count < 4; count += 1) {
			await page.keyboard.press(tab);
			expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-site-header]'))), `Tab ${count + 1} at ${viewport.width}px`).toBe(true);
			await page.waitForTimeout(100);
			expect(await scrollY(page), `Tab ${count + 1} at ${viewport.width}px`).toBe(start);
		}
	}
});

test('Back, Forward and reload go to the old position in one step', async ({ page }) => {
	const positions = await recordScroll(page);
	await page.goto('/commands/');
	const old = 2400;
	await scrollPage(page, old);
	// A raw click: a locator click in WebKit scrolls the page first.
	const link = (await headerLink(page, '/tips/').boundingBox())!;
	await page.mouse.click(link.x + link.width / 2, link.y + link.height / 2);
	await expectRoute(page, '/tips/');
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);

	// Back on the client: only the position of the outgoing page and the restored position show.
	await page.evaluate(() => { (window as unknown as { positions: number[] }).positions = []; });
	await page.goBack();
	await expectRoute(page, '/commands/');
	await expect.poll(() => scrollY(page)).toBe(old);
	await page.waitForTimeout(700);
	expect((await positions()).filter((y) => y !== 0 && y !== old)).toEqual([]);

	// A reload starts a new document.
	await page.reload();
	await expect.poll(() => scrollY(page)).toBe(old);
	await page.waitForTimeout(700);
	expect((await positions()).filter((y) => y !== 0 && y !== old)).toEqual([]);

	// Back from a different document.
	await page.goto('/get-started/');
	await page.goBack();
	await expect.poll(() => scrollY(page)).toBe(old);
	await page.waitForTimeout(700);
	expect((await positions()).filter((y) => y !== 0 && y !== old)).toEqual([]);
});

test('two fast steps back do not change the position of the page between them', async ({ page }) => {
	await page.goto('/');
	await openPage(page, '/troubleshooting/');
	await scrollPage(page, 900);
	await openPage(page, '/get-started/');
	await scrollPage(page, 150);
	// The page between them does not open, but its address is there for a short time.
	await page.evaluate(() => {
		history.back();
		addEventListener('popstate', () => { history.back(); }, { once: true });
	});
	await expectRoute(page, '/');
	await page.goForward();
	await expectRoute(page, '/troubleshooting/');
	await expect.poll(() => scrollY(page)).toBe(900);
	await page.reload();
	await expect.poll(() => scrollY(page)).toBe(900);
});

test('Back directly after a scroll keeps the new position', async ({ page }) => {
	await page.goto('/');
	await openPage(page, '/troubleshooting/');
	await scrollPage(page, 300);
	// The step back starts before the browser reports the scroll.
	await page.evaluate(() => { window.scrollTo({ top: 900, behavior: 'instant' }); history.back(); });
	await expectRoute(page, '/');
	await page.goForward();
	await expectRoute(page, '/troubleshooting/');
	await expect.poll(() => scrollY(page)).toBe(900);
});

test('a section from the address bar has its own position, also after a visit to a different page', async ({ page, browserName }) => {
	// The code of the Guide stays in the browser, so it must not have an effect here.
	await page.goto('/docs/');
	await openPage(page, '/troubleshooting/');
	await scrollPage(page, 200);
	await page.evaluate(() => { location.hash = 'prompt'; });
	await expect.poll(() => scrollY(page)).toBeGreaterThan(300);
	await scrollPage(page, 650);
	await openPage(page, '/tips/');
	await page.goBack();
	await expectRoute(page, '/troubleshooting/');
	await expect(page).toHaveURL(/#prompt$/);
	await expect.poll(() => scrollY(page)).toBe(650);
	await page.goBack();
	await expect(page).toHaveURL(/\/troubleshooting\/$/);
	await expect.poll(() => scrollY(page)).toBe(200);
	await page.goForward();
	await expect(page).toHaveURL(/#prompt$/);
	await expect.poll(() => scrollY(page)).toBe(650);
	// WebKit always goes to the section after a reload.
	if (browserName === 'webkit') return;
	await page.reload();
	await expect.poll(() => scrollY(page)).toBe(650);
});

test('a link to a section jumps from a different page and moves smoothly on the same page', async ({ page }) => {
	const positions = await recordScroll(page);
	await page.goto('/docs/finders/#keybindings');
	const heading = page.locator('#keybindings');
	const top = () => heading.evaluate((element) => Math.round(element.getBoundingClientRect().top));
	await expect.poll(top).toBeLessThan(120);
	await page.waitForTimeout(700);
	const section = await scrollY(page);
	expect(section).toBeGreaterThan(200);
	// Late fonts can move the heading a little, but no frame shows a position on the way to it.
	expect((await positions()).filter((y) => y > 0 && y < section * 0.9)).toEqual([]);

	// On a phone, the section is too far from the top for a smooth movement.
	const target = Math.min(section, 1200);
	await scrollPage(page, target);
	await page.evaluate(() => { (window as unknown as { positions: number[] }).positions = []; });
	await page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true }).evaluate((link: HTMLElement) => link.click());
	await expect.poll(() => scrollY(page)).toBe(0);
	expect((await positions()).filter((y) => y > 0 && y < target).length).toBeGreaterThan(0);
	// The smooth movement is only for that click.
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
	await page.goBack();
	await expect.poll(() => scrollY(page)).toBe(target);
});

test('a link to a distant place on the same page jumps', async ({ page }) => {
	const positions = await recordScroll(page);
	await page.goto('/commands/');
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const end = await scrollY(page);
	expect(end).toBeGreaterThan(3 * (await page.evaluate(() => innerHeight)));
	await page.evaluate(() => { (window as unknown as { positions: number[] }).positions = []; });
	await page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true }).evaluate((link: HTMLElement) => link.click());
	await expect.poll(() => scrollY(page)).toBe(0);
	await page.waitForTimeout(300);
	expect((await positions()).filter((y) => y > 0 && y < end * 0.9)).toEqual([]);
});

for (const path of ['/troubleshooting/', '/docs/themes/']) {
	test(`${path} keeps a new position if other scripts did not load`, async ({ page }) => {
		await page.goto(path);
		await scrollPage(page, 900);
		await page.route(OTHER_SCRIPTS, (route) => route.abort());
		await page.reload();
		await expect.poll(() => scrollY(page)).toBe(900);
		await page.unroute(OTHER_SCRIPTS);
		await scrollPage(page, 300);
		await page.reload();
		await expect.poll(() => scrollY(page)).toBe(300);
		await page.waitForTimeout(500);
		expect(await scrollY(page)).toBe(300);
	});

	test(`${path} keeps a new position if a reload comes before other scripts`, async ({ page }) => {
		await page.goto(path);
		await scrollPage(page, 900);
		let release = () => {};
		const held = new Promise<void>((resolve) => { release = resolve; });
		await page.route(OTHER_SCRIPTS, async (route) => { await held; await route.continue().catch(() => {}); });
		await page.reload({ waitUntil: 'commit' });
		await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
		await expect.poll(() => scrollY(page)).toBe(900);
		await scrollPage(page, 300);
		expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
		await page.evaluate(() => { document.documentElement.dataset.old = ''; location.reload(); });
		await expect(page.locator('html')).not.toHaveAttribute('data-old');
		release();
		await page.waitForLoadState();
		await expect.poll(() => scrollY(page)).toBe(300);
		await page.waitForTimeout(500);
		expect(await scrollY(page)).toBe(300);
	});
}
