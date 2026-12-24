import { expect, test, type Page } from '@playwright/test';
import { expectRoute, headerLink, OTHER_SCRIPTS, scrollPage, waitForScrollEnd, waitForSearchIsland } from '../helpers';

const rows = (page: Page) => page.locator('[data-command]');
const row = (page: Page, name: string) => page.locator(`[data-command="${name}"]`);
const opened = (page: Page) => page.locator('[data-slot="accordion-content"]');
const trigger = (page: Page, name: string) => row(page, name).locator('[data-slot="accordion-trigger"]');
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** Keeps the code of the search island on hold, as on a slow connection. */
async function holdIsland(page: Page) {
	let release = () => {};
	const released = new Promise<void>((resolve) => { release = resolve; });
	await page.route(/\/_astro\/(SearchCommands|TipsExplorer)[^/]*\.js/, async (route) => {
		await released;
		await route.continue();
	});
	return release;
}

for (const { route, noun, list } of [
	{ route: '/commands/', noun: 'result', list: '[data-command]' },
	{ route: '/tips/', noun: 'tip', list: '[role="listitem"]' },
]) {
	test(`text that a user types before ${route} is ready stays and filters the list`, async ({ page }) => {
		const release = await holdIsland(page);
		await page.goto(route, { waitUntil: 'domcontentloaded' });
		const search = page.getByRole('searchbox');
		await search.pressSequentially('croot');
		release();
		await waitForSearchIsland(page);
		await expect(search).toHaveValue('croot');
		const count = page.getByText(new RegExp(`^\\d+ ${noun}s?$`)).first();
		await expect(count).toBeVisible();
		await expect.poll(async () => Number.parseInt(await count.innerText(), 10) === await page.locator(list).count()).toBe(true);
		await expect(page).toHaveURL(/q=croot/);
	});

	test(`${route} keeps its content while a user types fast`, async ({ page }) => {
		await page.goto(route);
		await waitForSearchIsland(page);
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const search = page.getByRole('searchbox');
		await search.evaluate(async (element: HTMLInputElement) => {
			const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
			for (let press = 1; press <= 150; press += 1) {
				setValue.call(element, 'upkg'.slice(0, 1 + (press % 4)));
				element.dispatchEvent(new Event('input', { bubbles: true }));
				await new Promise((resolve) => { setTimeout(resolve, 5); });
			}
		});
		await search.fill('upkg');
		await expect(search).toHaveValue('upkg');
		await expect(page.locator(list).first()).toBeVisible();
		await expect(page).toHaveURL(/q=upkg$/);
		expect(errors).toEqual([]);
	});
}

/** Shows 72 tips. */
async function showAllRows(page: Page) {
	for (const count of [48, 72]) {
		await page.getByRole('button', { name: /^Show 24 more tips$/i }).click();
		await expect(page.getByRole('listitem')).toHaveCount(count);
	}
}

test('a filter that hides the open row removes it from the URL, and the search stays after reload and Back', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	await expect(trigger(page, 'upkg')).toBeFocused();
	const search = page.getByRole('searchbox');
	await search.fill('commit');
	await expect(row(page, 'gun')).toBeVisible();
	await expect(row(page, 'upkg')).toHaveCount(0);
	await expect(page).toHaveURL((url) => url.searchParams.get('q') === 'commit' && !url.searchParams.has('command'));
	const names = await rows(page).evaluateAll((elements) => elements.map((element) => element.getAttribute('data-command')));

	await row(page, 'gun').locator('a[href="/commands/gun/"]').click();
	await expect(page).toHaveURL(/\/commands\/gun\/$/);
	await page.goBack();
	for (const step of ['Back', 'reload']) {
		if (step === 'reload') await page.reload();
		await waitForSearchIsland(page);
		await expect(search, step).toHaveValue('commit');
		await expect.poll(() => rows(page).evaluateAll((elements) => elements.map((element) => element.getAttribute('data-command'))), step).toEqual(names);
		await expect(opened(page), step).toHaveCount(0);
	}
});

test('a reload directly after one paste keeps the text', async ({ page }) => {
	for (const route of ['/commands/', '/tips/']) {
		await page.goto(route);
		await waitForSearchIsland(page);
		// The time since the last history update is longer than the interval between updates.
		await page.waitForTimeout(700);
		await page.getByRole('searchbox').fill('croot');
		await page.reload();
		await waitForSearchIsland(page);
		await expect(page.getByRole('searchbox'), route).toHaveValue('croot');
		await expect(page).toHaveURL(/q=croot$/);
	}
});

test('a reload directly after a key press keeps all the text', async ({ page }) => {
	for (const route of ['/commands/', '/tips/']) {
		await page.goto(route);
		await waitForSearchIsland(page);
		await page.keyboard.type('croot');
		await page.reload();
		await waitForSearchIsland(page);
		await expect(page.getByRole('searchbox')).toHaveValue('croot');
		await expect(page).toHaveURL(/q=croot$/);
		// A new visit does not use the old text.
		await page.goto('/troubleshooting/');
		await page.goto(route);
		await waitForSearchIsland(page);
		await expect(page.getByRole('searchbox')).toHaveValue('');
	}
});

test('Back directly after a change keeps the change for Forward', async ({ page }) => {
	await page.goto('/troubleshooting/');
	for (const route of ['/commands/', '/tips/']) {
		await headerLink(page, route).click();
		await expect(page).toHaveURL(new RegExp(`${route}$`));
		await waitForSearchIsland(page);
		// The first key makes a history update, and the other keys wait for the next one.
		await page.keyboard.type('croot');
		await page.evaluate(() => history.back());
		await expect(page).toHaveURL(/\/troubleshooting\/$/);
		await page.goForward();
		await waitForSearchIsland(page);
		await expect(page.getByRole('searchbox'), route).toHaveValue('croot');
		await expect(page).toHaveURL(/q=croot$/);

		await page.goBack();
		await expect(page).toHaveURL(/\/troubleshooting\/$/);
		// A new visit does not use the old text.
		await headerLink(page, route).click();
		await waitForSearchIsland(page);
		await expect(page.getByRole('searchbox'), route).toHaveValue('');
		await page.goBack();
		await expect(page).toHaveURL(/\/troubleshooting\/$/);
	}
});

test('Back after the page changed keeps the number of tips for Forward', async ({ page }) => {
	await page.goto('/troubleshooting/');
	await headerLink(page, '/tips/').click();
	await expect(page).toHaveURL(/\/tips\/$/);
	await waitForSearchIsland(page);
	await page.evaluate(() => {
		const more = () => [...document.querySelectorAll('button')].find((button) => /^Show 24 more tips$/i.test(button.textContent!.trim()))!;
		more().click();
		return new Promise<void>((resolve) => { setTimeout(() => { more().click(); history.back(); resolve(); }, 100); });
	});
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Troubleshooting');
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	await page.goForward();
	await expect(page.getByRole('listitem')).toHaveCount(72);
});

test('reload, Back and the top link do not move the page to the open row', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	await expect(trigger(page, 'upkg')).toBeFocused();
	await expect(opened(page)).toBeVisible();
	await scrollPage(page, 400);

	await page.reload();
	await expect(opened(page)).toBeVisible();
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 400)).toBeLessThanOrEqual(24);

	// A click on a link in the sticky header makes Playwright scroll the page, so use the keyboard.
	await headerLink(page, '/tips/').evaluate((element) => element.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/tips\/$/);
	await page.goBack();
	await expect(opened(page)).toBeVisible();
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 400)).toBeLessThanOrEqual(24);

	await page.locator('a.footer-top').click();
	await expect(page).toHaveURL(/#top$/);
	await expect(opened(page)).toBeVisible();
	await waitForReady(page);
	await expect.poll(() => scrollY(page)).toBe(0);
	await page.waitForTimeout(500);
	expect(await scrollY(page)).toBe(0);
	// The row stays open for the user who goes down again.
	await expect(row(page, 'upkg').locator('[data-slot="accordion-content"]')).toBeAttached();
});

/** The island has applied its state, and the page has had time to move. */
async function waitForReady(page: Page) {
	await expect(page.locator('[data-search-page] astro-island[ssr]')).toHaveCount(0);
	await page.waitForTimeout(400);
}

test('Back before the search of the next page is ready keeps the position', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	await expect(trigger(page, 'upkg')).toBeFocused();
	await scrollPage(page, 400);

	const releaseIsland = await holdIsland(page);
	await headerLink(page, '/tips/').evaluate((element) => element.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expect(page.locator('#tips-search')).toBeVisible();
	let releasePage = () => {};
	const released = new Promise<void>((resolve) => { releasePage = resolve; });
	await page.route('**/commands/?command=*', async (route) => {
		await released;
		await route.continue();
	});
	await page.goBack();
	// A late scroll of the tips must not change the position of the commands.
	await scrollPage(page, 50);
	// The search of the tips starts while the address is already the address of the commands.
	releaseIsland();
	await expect(page.locator('#tips-search')).toBeAttached();
	await expect(page.locator('[data-search-page] astro-island[ssr]')).toHaveCount(0);
	releasePage();

	await expect(opened(page)).toBeVisible();
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 400)).toBeLessThanOrEqual(24);
	await expect(page).toHaveURL(/command=function%3Aupkg$/);
});

test('Back keeps the number of tips and the position', async ({ page }) => {
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	const tips = page.getByRole('listitem');
	for (const count of [48, 72]) {
		await page.getByRole('button', { name: /^Show 24 more tips$/i }).click();
		await expect(tips).toHaveCount(count);
	}
	const link = tips.locator('a[href^="/commands/"]').nth(40);
	await link.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
	// Compare the position of the row on the screen, because a font that loads can move the page by some pixels.
	const linkTop = () => link.evaluate((element) => element.getBoundingClientRect().top);
	const before = await linkTop();
	expect(await scrollY(page)).toBeGreaterThan(1000);
	await link.click();
	await expect(page).toHaveURL(/\/commands\/[^/]+\/$/);
	await page.goBack();
	await expect(tips).toHaveCount(72);
	await expect.poll(async () => Math.abs(await linkTop() - before)).toBeLessThanOrEqual(24);
	await page.reload();
	await expect(tips).toHaveCount(72);
	await expect.poll(async () => Math.abs(await linkTop() - before)).toBeLessThanOrEqual(24);
});

test('a URL with a filter shows no row before the filter applies', async ({ page }) => {
	const release = await holdIsland(page);
	for (const [route, list, count] of [
		['/commands/?q=croot', '[data-command]', 55],
		['/commands/?cat=git', '[data-command]', 55],
		['/tips/?q=croot', '[role="listitem"]', 24],
	] as const) {
		await page.goto(route, { waitUntil: 'domcontentloaded' });
		await expect(page.getByRole('searchbox')).toBeVisible();
		await expect(page.locator(list)).toHaveCount(count);
		await expect(page.locator(list).first()).toBeHidden();
		await expect(page.locator('main [data-list-results]').first()).toBeHidden();
	}
	// A page without a filter shows its list at once.
	await page.goto('/commands/', { waitUntil: 'domcontentloaded' });
	await expect(rows(page).first()).toBeVisible();
	await page.goto('/commands/?q=croot', { waitUntil: 'domcontentloaded' });
	release();
	await expect(row(page, 'croot')).toBeVisible();
	await expect.poll(() => rows(page).count()).toBeLessThan(55);
});

test('two fast steps back do not change the position of the page between them', async ({ page }) => {
	await page.goto('/troubleshooting/');
	await headerLink(page, '/tips/').click();
	await expect(page).toHaveURL(/\/tips\/$/);
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 3000);
	await headerLink(page, '/docs/').evaluate((element) => element.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guide');
	await scrollPage(page, 200);
	// The page of the tips does not open, but its address is there for a short time.
	await page.evaluate(() => {
		history.back();
		addEventListener('popstate', () => { history.back(); }, { once: true });
	});
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Troubleshooting');
	await page.goForward();
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 3000)).toBeLessThanOrEqual(24);
	await page.reload();
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 3000)).toBeLessThanOrEqual(24);
});

test('two fast steps back from a list keep its rows and its position', async ({ page }) => {
	await page.goto('/');
	await page.locator('a[href="/troubleshooting/"]').first().evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, '/troubleshooting/');
	await headerLink(page, '/tips/').evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, '/tips/');
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 5000);
	await page.evaluate(() => {
		history.back();
		addEventListener('popstate', () => { history.back(); }, { once: true });
	});
	await expectRoute(page, '/');
	await page.goForward();
	await expectRoute(page, '/troubleshooting/');
	await page.goForward();
	await expectRoute(page, '/tips/');
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 5000)).toBeLessThanOrEqual(24);
});

test('a reload during Back does not copy the search to a different list', async ({ page }) => {
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 5000);
	await headerLink(page, '/commands/').evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, '/commands/');
	await waitForSearchIsland(page);
	await page.getByRole('searchbox').fill('fakeroot');
	await expect(page).toHaveURL(/q=fakeroot/);
	// Only the page change waits. The reload is a navigation of the browser.
	let waiting = false;
	await page.route('**/tips/', async (route) => {
		if (route.request().isNavigationRequest()) await route.continue();
		else waiting = true;
	});
	await page.evaluate(() => history.back());
	await expect.poll(() => waiting).toBe(true);
	await expect(page).toHaveURL(/\/tips\/$/);
	// The held request stays open, so the page starts the reload itself.
	await page.evaluate(() => { document.documentElement.dataset.old = ''; location.reload(); });
	await expect(page.locator('html')).not.toHaveAttribute('data-old');
	await expectRoute(page, '/tips/');
	await waitForReady(page);
	await expect(page.locator('#tips-search')).toHaveValue('');
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await expect.poll(async () => Math.abs(await scrollY(page) - 5000)).toBeLessThanOrEqual(24);
});

/**
 * Changes a list, and starts a reload before the browser has the last update of the URL. The reloaded page
 * cannot load the `blocked` code.
 */
async function reloadAfterChange(page: Page, blocked?: string | RegExp) {
	await page.goto('/tips/?q=a');
	await waitForSearchIsland(page);
	// Only this reload is slow.
	await page.route('**/tips/?*', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1500));
		await route.continue();
	}, { times: 1 });
	if (blocked) await page.route(blocked, (route) => route.abort());
	// The first text goes into the URL immediately. The update for the second text comes 500ms later, while
	// the browser waits for the reload.
	await page.evaluate(async () => {
		const input = document.querySelector<HTMLInputElement>('#tips-search')!;
		const frame = () => new Promise(requestAnimationFrame);
		for (const text of ['ea', 'e']) {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
			input.dispatchEvent(new Event('input', { bubbles: true }));
			await new Promise((resolve) => { setTimeout(resolve, 20); });
			await frame();
		}
		for (let click = 0; click < 2; click += 1) {
			[...document.querySelectorAll('button')].find((button) => /^Show 24 more tips$/i.test(button.textContent!.trim()))!.click();
			await frame();
		}
		window.scrollTo({ top: 4500, behavior: 'instant' });
		await frame();
		document.documentElement.dataset.old = '';
		location.reload();
	});
	await expect(page.locator('html')).not.toHaveAttribute('data-old');
}

async function expectChangedList(page: Page) {
	await waitForReady(page);
	await expect(page.locator('#tips-search')).toHaveValue('e');
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await expect.poll(async () => Math.abs(await scrollY(page) - 4500)).toBeLessThanOrEqual(24);
}

test('a slow reload directly after a change keeps the search, the rows and the position', async ({ page }) => {
	await reloadAfterChange(page);
	await expectChangedList(page);
});

test('a list keeps its state after a reload that could not load other scripts', async ({ page }) => {
	await reloadAfterChange(page, OTHER_SCRIPTS);
	await expectChangedList(page);
});

test('a list keeps its state after a second reload, if the first reload could not load code', async ({ page }) => {
	await reloadAfterChange(page, '**/_astro/*.js');
	await page.waitForLoadState();
	await page.unroute('**/_astro/*.js');
	await page.reload();
	await expectChangedList(page);
});

test('a list keeps a new position if other scripts did not load', async ({ page }) => {
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 4500);
	await page.route(OTHER_SCRIPTS, (route) => route.abort());
	await page.reload();
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 4500)).toBeLessThanOrEqual(24);
	await page.unroute(OTHER_SCRIPTS);
	await scrollPage(page, 1200);
	await page.reload();
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 1200)).toBeLessThanOrEqual(24);
});

test('a list keeps a movement by the user before its code is ready', async ({ page }) => {
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await scrollPage(page, 900);
	const release = await holdIsland(page);
	await page.reload();
	await expect.poll(async () => Math.abs(await scrollY(page) - 900)).toBeLessThanOrEqual(24);
	await page.keyboard.press('PageDown');
	await expect.poll(() => scrollY(page)).toBeGreaterThan(1000);
	const position = await waitForScrollEnd(page);
	await page.reload();
	release();
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - position)).toBeLessThanOrEqual(24);
});

test('a step to an entry without a state does not use the state of a different entry', async ({ page }) => {
	// The code does not load, so the first entry has no state.
	await page.route('**/_astro/*.js', (route) => route.abort());
	await page.goto('/tips/');
	const entry = () => page.evaluate(() => navigation.currentEntry!.index);
	const first = await entry();
	await page.unroute('**/_astro/*.js');
	await page.goto('/commands/');
	await waitForSearchIsland(page);
	await headerLink(page, '/tips/').evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, '/tips/');
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 5000);
	await headerLink(page, '/docs/').evaluate((link: HTMLElement) => link.click());
	await expectRoute(page, '/docs/');
	let waiting = false;
	await page.route('**/tips/', async (route) => {
		if (route.request().isNavigationRequest()) await route.continue();
		else waiting = true;
	});
	await page.evaluate(() => { document.documentElement.dataset.old = ''; history.back(); });
	await expect.poll(() => waiting).toBe(true);
	await page.evaluate(() => history.go(-2));
	await expect(page.locator('html')).not.toHaveAttribute('data-old');
	await expectRoute(page, '/tips/');
	await waitForReady(page);
	// Firefox, and at times WebKit, stay in the third entry: the router opens its address when the held
	// request stops. Each entry must have its own rows and position.
	const [rowCount, top] = await entry() === first ? [24, 0] : [72, 5000];
	await expect(page.getByRole('listitem')).toHaveCount(rowCount);
	await expect.poll(async () => Math.abs(await scrollY(page) - top)).toBeLessThanOrEqual(24);
});

test('a reload directly after a scroll keeps the new position', async ({ page }) => {
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await page.getByRole('button', { name: /^Show 24 more tips$/i }).click();
	await expect(page.getByRole('listitem')).toHaveCount(48);
	await scrollPage(page, 900);
	await page.evaluate(() => { window.scrollTo({ top: 2500, behavior: 'instant' }); location.reload(); });
	await expect(page.getByRole('listitem')).toHaveCount(48);
	await waitForReady(page);
	await expect.poll(async () => Math.abs(await scrollY(page) - 2500)).toBeLessThanOrEqual(24);
});

test('"Back to top" and the skip link keep the number of tips', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await showAllRows(page);
	await scrollPage(page, 3000);
	await page.locator('a.footer-top').evaluate((link: HTMLElement) => link.click());
	await expect(page).toHaveURL(/\/tips\/#top$/);
	await expect.poll(() => scrollY(page)).toBe(0);
	await waitForReady(page);
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await page.locator('.skip-link').evaluate((link: HTMLElement) => link.click());
	await expect(page).toHaveURL(/#main-content$/);
	await waitForReady(page);
	await expect(page.getByRole('listitem')).toHaveCount(72);

	// Each entry has its own number of rows and its own position.
	await page.goBack();
	await expect(page).toHaveURL(/#top$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/tips\/$/);
	await expect(page.getByRole('listitem')).toHaveCount(72);
	await expect.poll(async () => Math.abs(await scrollY(page) - 3000)).toBeLessThanOrEqual(24);
	await page.goForward();
	await expect.poll(() => scrollY(page)).toBe(0);
	await page.reload();
	await expect(page.getByRole('listitem')).toHaveCount(72);
});

test('Back directly after "Back to top" keeps the number of tips in the two entries', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await page.getByRole('button', { name: /^Show 24 more tips$/i }).click();
	await expect(page.getByRole('listitem')).toHaveCount(48);
	// The page does these steps itself, so a slow computer cannot make the time between them longer than the
	// interval between two updates of the history.
	const hash = await page.getByRole('button', { name: /^Show 24 more tips$/i }).evaluate(async (button: HTMLElement) => {
		button.click();
		document.querySelector<HTMLElement>('a.footer-top')!.click();
		await new Promise((resolve) => setTimeout(resolve, 100));
		const entry = location.hash;
		history.back();
		return entry;
	});
	expect(hash).toBe('#top');
	for (let round = 0; round < 2; round += 1) {
		if (round) await page.goBack();
		await expect(page).toHaveURL(/\/tips\/$/);
		await expect(page.getByRole('listitem')).toHaveCount(72);
		await page.goForward();
		await expect(page).toHaveURL(/#top$/);
		await expect(page.getByRole('listitem')).toHaveCount(72);
	}
	await page.reload();
	await expect(page.getByRole('listitem')).toHaveCount(72);
});

for (const route of ['/commands/', '/tips/']) {
	test(`"Back to top" with a filter does not get ${route} again`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(route);
		await waitForSearchIsland(page);
		await page.getByRole('searchbox').fill('git');
		await expect(page).toHaveURL(/q=git$/);
		await waitForReady(page);
		await scrollPage(page, 200);
		let requests = 0;
		page.on('request', (request) => { if (new URL(request.url()).pathname === route) requests += 1; });
		await page.locator('main').evaluate((main) => { main.dataset.old = ''; });
		await page.locator('a.footer-top').evaluate((link: HTMLElement) => link.click());
		await expect(page).toHaveURL(/\?q=git#top$/);
		await expect.poll(() => scrollY(page)).toBe(0);
		await waitForReady(page);
		await expect(page.getByRole('searchbox')).toHaveValue('git');
		await page.goBack();
		await expect(page).toHaveURL(/\?q=git$/);
		await expect.poll(async () => Math.abs(await scrollY(page) - 200)).toBeLessThanOrEqual(24);
		await page.goForward();
		await expect(page).toHaveURL(/#top$/);
		await expect.poll(() => scrollY(page)).toBe(0);
		expect(requests).toBe(0);
		await expect(page.locator('main')).toHaveAttribute('data-old', '');
	});
}
