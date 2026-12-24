import { expect, test, type Page } from '@playwright/test';

const bar = 56;
const phone = { width: 412, height: 800 };
const desktop = { width: 1280, height: 800 };

// While a view transition runs, Chrome on Android puts sticky elements too high by the height of the
// address bar. No browser here has such a bar. Thus a different window height tells the page that
// the bar shows, and a style moves the elements in the same way.
async function openScrolled(page: Page, path: string, size: typeof phone, addressBar: boolean): Promise<void> {
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
	await page.setViewportSize(size);
	await page.goto(path);
	test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'This browser has no view transitions.');
	if (addressBar) {
		await page.addStyleTag({ content: `
			html.theme-switching .site-header { top: -${bar}px; }
			html.theme-switching .docs-sidebar { top: calc(var(--site-header-height) + 1rem - ${bar}px); }
		` });
		await page.evaluate((height) => Object.defineProperty(window, 'innerHeight', { value: height }), size.height - bar);
	}
	await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(900);
}

/** Changes the theme with a click, and gives the different places and positions of the page in all frames. */
async function changeTheme(page: Page, theme: string) {
	const box = (await page.locator('[data-theme-toggle]').boundingBox())!;
	const frames = page.evaluate(() => new Promise<{ places: string[]; positions: string[]; after: string }>((resolve) => {
		const parts = [...document.querySelectorAll('.site-header, .docs-sidebar')];
		const place = () => [scrollY, ...[...parts, document.querySelector('main')!].map((part) => Math.round(part.getBoundingClientRect().top))].join();
		const places = new Set([place()]);
		const positions = new Set<string>();
		let started = false;
		const frame = () => {
			const switching = document.documentElement.classList.contains('theme-switching');
			if (started && !switching) return resolve({ places: [...places], positions: [...positions], after: place() });
			started ||= switching;
			places.add(place());
			if (switching) positions.add(getComputedStyle(parts[0]).position);
			requestAnimationFrame(frame);
		};
		frame();
	}));
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	const result = await frames;
	await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
	return result;
}

const header = (page: Page) => page.locator('[data-site-header]');

for (const [path, name, size] of [['/', 'phone', phone], ['/docs/packages/', 'phone', phone], ['/docs/packages/', 'desktop', desktop]] as const) {
	test(`the sticky parts stay in place while the theme changes below an address bar: ${path}, ${name} width`, async ({ page }) => {
		await openScrolled(page, path, size, true);
		for (const theme of ['mocha', 'latte']) {
			const { places, after } = await changeTheme(page, theme);
			expect(places).toHaveLength(1);
			expect(after).toBe(places[0]);
		}
		// After the reveal, the parts are sticky again and have no style of their own.
		await expect(header(page)).toHaveCSS('position', 'sticky');
		expect(await page.locator('.site-header, .docs-sidebar').evaluateAll((parts) => parts.map((part) => part.getAttribute('style') ?? ''))).not.toContainEqual(expect.stringMatching(/position|top/));
		await page.evaluate(() => window.scrollTo({ top: 1000, behavior: 'instant' }));
		await expect.poll(async () => (await header(page).boundingBox())!.y).toBe(0);
	});
}

for (const [name, size] of [['phone', phone], ['desktop', desktop]] as const) {
	test(`the header stays sticky while the theme changes without an address bar: ${name} width`, async ({ page }) => {
		await openScrolled(page, '/docs/packages/', size, false);
		const { places, positions } = await changeTheme(page, 'mocha');
		expect(places).toHaveLength(1);
		expect(positions).toEqual(['sticky']);
	});
}

test('a scroll ends the theme reveal below an address bar and the header stays in place', async ({ page }) => {
	await openScrolled(page, '/docs/packages/', phone, true);
	// A long reveal shows that the scroll ends it, and not its duration.
	await page.evaluate(() => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (frames, options) {
			return animate.call(this, frames, { ...(options as KeyframeAnimationOptions), duration: 20_000 });
		};
	});
	const box = (await page.locator('[data-theme-toggle]').boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect.poll(() => page.evaluate(() => document.getAnimations().some((animation) => (animation.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)'))).toBe(true);
	await expect(header(page)).toHaveCSS('position', 'relative');
	await page.evaluate(() => window.scrollTo({ top: 1000, behavior: 'instant' }));
	await expect(page.locator('html')).not.toHaveClass(/theme-switching/, { timeout: 5_000 });
	await expect(header(page)).toHaveCSS('position', 'sticky');
	expect((await header(page).boundingBox())!.y).toBe(0);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
});
