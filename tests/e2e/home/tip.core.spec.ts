import { expect, test, type Page } from '@playwright/test';

const tip = (page: Page) => page.locator('[data-tip-roulette]');
const action = (page: Page) => page.locator('[data-tip-action]');

const tips = [
	{ text: 'Run croot to go to the root directory', category: 'navigation', source: 'Git', availability: 'Always available', name: 'croot', href: '/commands/croot/', copy: 'croot' },
	{ text: 'Press Tab after a command', category: 'utility' },
];
const serve = (page: Page, body: unknown) => page.route('**/tips.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }));

test('each built tip gives the data for its link and copy button', async ({ request }) => {
	const built = await (await request.get('/tips.json')).json() as typeof tips;
	expect(built.length).toBeGreaterThan(50);
	for (const { text, name, href, copy } of built) {
		expect(Boolean(name)).toBe(Boolean(href));
		if (name) expect(text).toContain(name);
		if (copy) expect(text).toContain(copy);
	}
	expect(built.filter(({ copy }) => copy).length).toBeGreaterThan(20);
});

test('the first tip links its command and copies it', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	const link = tip(page).locator('[data-tip-text] a');
	const name = await link.innerText();
	const copy = tip(page).getByRole('button', { name: 'Copy command', exact: true });
	await expect(tip(page).locator('[data-copy-ready="true"]')).toHaveCount(1);
	await copy.click();
	const copied = await page.locator('html').getAttribute('data-copied-text');
	expect(copied).toMatch(new RegExp(`^${name}\\b`));
	await expect(tip(page).locator('[data-tip-text]')).toContainText(copied!);
	await link.click();
	await expect(page).toHaveURL(new RegExp(`/commands/${name}/$`));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
});

test('a new tip changes the link and the copy button', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await serve(page, tips.slice(1));
	await page.goto('/');
	await action(page).click();
	await expect(tip(page).locator('[data-tip-text]')).toHaveText(tips[1].text);
	await expect(tip(page).locator('[data-tip-text] a')).toHaveCount(0);
	await tip(page).getByRole('button', { name: 'Copy tip', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-copied-text', tips[1].text);
	await expect(tip(page).getByRole('status')).toHaveText('Copied to clipboard');
});

test('a load failure removes the data of the old tip, and the next try shows a new tip', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	let failures = 1;
	await page.route('**/tips.json', (route) => (failures-- > 0
		? route.fulfill({ status: 500 })
		: route.fulfill({ contentType: 'application/json', body: JSON.stringify(tips.slice(0, 1)) })));
	await page.goto('/');
	await action(page).click();
	await expect(tip(page).locator('[data-tip-text]')).toHaveText('The tips did not load. Try again.');
	await expect(tip(page).locator('[data-tip-category]')).toBeHidden();
	await expect(tip(page).locator('[data-tip-source]')).toBeHidden();
	await expect(tip(page).locator('[data-tip-availability]')).toBeHidden();
	await expect(tip(page).getByRole('link')).toHaveCount(0);
	await expect(tip(page).getByRole('button')).toHaveCount(1);
	await tip(page).getByRole('button', { name: 'Try again' }).click();
	await expect(tip(page).locator('[data-tip-text]')).toHaveText(tips[0].text);
	await expect(tip(page).locator('[data-tip-text]').getByRole('link', { name: 'croot' })).toHaveAttribute('href', '/commands/croot/');
	await expect(tip(page).locator('[data-tip-category-label]')).toHaveText('Navigation');
	await expect(tip(page).getByRole('button', { name: 'Show random tip' })).toBeVisible();
});

test('the random tip button keeps the focus, and a second Enter operates', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	let release = () => {};
	const held = new Promise<void>((resolve) => { release = resolve; });
	let requests = 0;
	await page.route('**/tips.json', async (route) => {
		requests += 1;
		await held;
		await route.fulfill({ contentType: 'application/json', body: JSON.stringify(tips.slice(0, 1)) });
	});
	await page.goto('/');
	await action(page).focus();
	await page.keyboard.press('Enter');
	await expect(action(page)).toHaveAttribute('aria-disabled', 'true');
	await expect(action(page)).toBeFocused();
	await page.keyboard.press('Enter');
	release();
	await expect(tip(page).locator('[data-tip-text]')).toHaveText(tips[0].text);
	await expect(action(page)).toBeFocused();
	await expect(action(page)).not.toHaveAttribute('aria-disabled');
	expect(requests).toBe(1);
	const announcement = tip(page).locator('[data-tip-announcement]');
	await announcement.evaluate((element) => { element.textContent = ''; });
	await page.keyboard.press('Enter');
	await expect(announcement).toHaveText(tips[0].text);
});

test('the tip changes five times and becomes slower', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await serve(page, Array.from({ length: 40 }, (_, index) => ({ text: `Tip number ${index}`, category: 'git' })));
	await page.goto('/');
	await action(page).scrollIntoViewIfNeeded();
	// The timers of a busy machine are late, so the test reads the delays and not the clock.
	const delays = await page.evaluate(async () => {
		const requested: number[] = [];
		const { setTimeout: original } = window;
		window.setTimeout = ((callback: () => void, delay?: number) => {
			if (delay && delay <= 200) requested.push(delay);
			return original(callback, delay);
		}) as typeof window.setTimeout;
		const announcement = document.querySelector('[data-tip-announcement]')!;
		const done = new Promise<void>((resolve) => new MutationObserver(() => resolve()).observe(announcement, { childList: true }));
		document.querySelector<HTMLElement>('[data-tip-action]')!.click();
		await done;
		return requested;
	});
	expect(delays).toEqual([60, 90, 120, 150, 180]);
});

test('Copy waits for the last tip, and a confirmation does not stay beside a new tip', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await serve(page, Array.from({ length: 40 }, (_, index) => ({ text: `Tip number ${index}`, category: 'git' })));
	await page.goto('/');
	const copy = tip(page).locator('[data-copy-button]');
	const status = tip(page).getByRole('status');
	await expect(tip(page).locator('[data-copy-ready="true"]')).toHaveCount(1);
	await copy.click();
	await expect(status).toHaveText('Copied to clipboard');
	// Stop the animation at its first change. A machine that is busy thus cannot miss it.
	const during = await page.evaluate(async () => {
		const { setTimeout: original } = window;
		const held: Array<() => void> = [];
		window.setTimeout = ((callback: () => void, delay?: number) => {
			if (delay === 60) return original(callback, delay);
			held.push(callback);
			return 0;
		}) as typeof window.setTimeout;
		document.documentElement.dataset.copiedText = '';
		const text = document.querySelector('[data-tip-text]')!;
		const changed = new Promise<void>((resolve) => new MutationObserver(() => resolve()).observe(text, { childList: true }));
		document.querySelector<HTMLElement>('[data-tip-action]')!.click();
		await changed;
		const button = document.querySelector<HTMLElement>('[data-tip-roulette] [data-copy-button]')!;
		const result = {
			status: document.querySelector('[data-tip-roulette] [data-copy-status]')!.textContent,
			disabled: button.getAttribute('aria-disabled'),
		};
		button.click();
		await new Promise(requestAnimationFrame);
		window.setTimeout = original;
		return { ...result, copied: document.documentElement.dataset.copiedText };
	});
	expect(during).toEqual({ status: '', disabled: 'true', copied: '' });
	// A second press shows the last tip immediately, and Copy operates again.
	await action(page).click();
	await expect(copy).not.toHaveAttribute('aria-disabled');
	await copy.click();
	await expect(page.locator('html')).toHaveAttribute('data-copied-text', await tip(page).locator('[data-tip-text]').innerText());
	await expect(status).toHaveText('Copied to clipboard');
});
