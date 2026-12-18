import { expect, test } from '@playwright/test';
import { expectedUnderline, expectHeaderLocked, expectHorizontalSlide, recordHeaderFrames, recordUnderlineFrames, swipe, waitForSearchIsland } from './helpers';

const siteRoutes = ['/', '/commands/', '/tips/', '/docs/', '/404.html'];
const phoneViewports = [
	{ width: 320, height: 800 },
	{ width: 360, height: 800 },
	{ width: 390, height: 844 },
	{ width: 430, height: 932 },
	{ width: 667, height: 375 },
];

test('site routes fit required mobile viewports', async ({ page }) => {
	// Load each route once and resize through the viewports; layout is CSS-driven.
	for (const route of siteRoutes) {
		await page.goto(route);
		for (const viewport of phoneViewports) {
			await page.setViewportSize(viewport);
			const dimensions = await page.evaluate(() => ({
				documentWidth: document.documentElement.scrollWidth,
				viewportWidth: document.documentElement.clientWidth,
			}));
			expect(dimensions.documentWidth, `${route} should fit ${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(dimensions.viewportWidth);
		}
	}
});

test('mobile navigation has stable touch targets and stays fully in view at every scroll position', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const heights: number[] = [];

	for (const route of siteRoutes) {
		await page.goto(route);
		const header = page.locator('[data-site-header]');
		heights.push(await header.evaluate((element) => element.getBoundingClientRect().height));

		for (const label of ['Home', 'Docs', 'Commands', 'Tips']) {
			const link = page.locator('[data-site-header]').getByRole('link', { name: label, exact: true });
			const box = await link.boundingBox();
			expect(box?.height ?? 0, `${label} should be touch friendly on ${route}`).toBeGreaterThanOrEqual(44);
			expect(box?.width ?? 0, `${label} should be touch friendly on ${route}`).toBeGreaterThanOrEqual(44);
			expect(await link.evaluate((element) => element.scrollWidth <= element.clientWidth), `${label} should not clip on ${route}`).toBe(true);
		}
	}

	expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);

	// Real swipes down and back up, deep into a long page: the header never moves or transforms.
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const positions: number[] = [];
	const frames = await recordHeaderFrames(page, async () => {
		for (const distance of [400, 400, 400, -200, 400, -400]) {
			await swipe(page, distance);
			positions.push(await page.evaluate(() => window.scrollY));
		}
	});
	// The swipes really moved the page, down and back up.
	expect(Math.max(...positions), 'swiped deep').toBeGreaterThan(800);
	expect(positions[3]!, 'swiped back up').toBeLessThan(positions[2]!);
	expect(frames.length).toBeGreaterThan(10);
	expectHeaderLocked(frames);
	await page.evaluate(() => window.scrollTo({ top: 1800, behavior: 'instant' }));
	await expect(header).toBeInViewport({ ratio: 1 });
	// Keyboard focus reaches header links without any reveal step.
	await header.getByRole('link', { name: 'Home', exact: true }).focus();
	await expect(header.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
	expect((await header.boundingBox())?.y).toBe(0);
});

test('the sticky phone header fits every phone width and landscape, and anchors and focus clear it', async ({ page }) => {
	for (const viewport of [{ width: 320, height: 720 }, { width: 360, height: 780 }, { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 667, height: 375 }, { width: 844, height: 390 }]) {
		await page.setViewportSize(viewport);
		await page.goto('/docs/finders/');
		const header = page.locator('[data-site-header]');
		const height = (await header.boundingBox())?.height ?? 0;
		expect(height, `${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(58);
		await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
		const box = await header.boundingBox();
		expect([box?.y, box?.height], `${viewport.width}×${viewport.height} at the bottom`).toEqual([0, height]);

		// A heading reached by its fragment lands below the header, not under it.
		await page.goto('/docs/finders/#keybindings');
		// The fragment scroll is smooth, so wait for it to settle before measuring.
		const heading = page.locator('#keybindings');
		const settledTop = async (locator: typeof heading) => {
			let previous = NaN;
			await expect.poll(async () => {
				const top = (await locator.boundingBox())?.y ?? NaN;
				const still = Math.abs(top - previous) < 0.5;
				previous = top;
				return still;
			}, { intervals: [100] }).toBe(true);
			return previous;
		};
		const headingTop = await settledTop(heading);
		expect(headingTop, `${viewport.width}×${viewport.height} anchor`).toBeGreaterThanOrEqual(height - 0.5);
		expect(headingTop, `${viewport.width}×${viewport.height} anchor`).toBeLessThan(viewport.height);
		expect((await header.boundingBox())?.y).toBe(0);

		// Focus moving back up the page brings its target into view below the header.
		await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
		const target = page.locator('[data-docs-menu] summary');
		await target.focus();
		await expect(target).toBeFocused();
		const focusedTop = await settledTop(target);
		expect(focusedTop, `${viewport.width}×${viewport.height} focus`).toBeGreaterThanOrEqual(height - 0.5);
		expect(focusedTop, `${viewport.width}×${viewport.height} focus`).toBeLessThan(viewport.height);
	}
});

test('mobile search and filter controls are readable and do not scroll horizontally', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });

	for (const route of ['/commands/', '/tips/']) {
		await page.goto(route);
		const search = page.getByRole('searchbox');
		const searchBox = await search.boundingBox();
		expect(searchBox?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(await search.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
	}

	// Phones pick type and category from two selects sharing one 44px row.
	await page.goto('/commands/');
	await expect(page.getByRole('group', { name: 'Filter commands by type' })).toBeHidden();
	const type = page.getByRole('combobox', { name: 'Filter commands by type' });
	const category = page.getByRole('combobox', { name: 'Filter commands by category' });
	const [typeBox, categoryBox] = await Promise.all([type.boundingBox(), category.boundingBox()]);
	for (const box of [typeBox, categoryBox]) expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	expect(Math.abs((typeBox?.y ?? 0) - (categoryBox?.y ?? 1))).toBeLessThanOrEqual(1);
	expect((typeBox?.x ?? 0) + (typeBox?.width ?? 0)).toBeLessThanOrEqual(categoryBox?.x ?? 0);
	for (const trigger of [type, category]) {
		expect(await trigger.evaluate(({ clientWidth, scrollWidth }) => scrollWidth <= clientWidth)).toBe(true);
	}
	// Results start higher than with the former five-button grid.
	const firstRow = await page.locator('[data-command]').first().boundingBox();
	expect(firstRow?.y ?? Infinity).toBeLessThan(520);

	// Open the select exactly once after hydration: a second click on an open
	// select is blocked by its popup, so retrying the click cannot recover.
	await waitForSearchIsland(page);
	await type.click();
	const functions = page.getByRole('option', { name: /^Functions \(/ });
	await expect(functions).toBeVisible();
	await functions.click();
	await expect(page).toHaveURL(/type=function/);
	await expect(type).toContainText('Functions');
	await expect(page.locator('[data-command]').first()).toContainText('Function');
});

test('expanded command details use the mobile typography and heading contract', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/commands/?command=function%3Aupkg');

	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-slot="accordion-content"]')).toBeVisible();
	await expect(command.locator('h2')).toHaveCount(1);
	expect(await command.locator('h3').count()).toBeGreaterThan(0);
	await expect(command.locator('h4')).toHaveCount(0);

	const roleSizes = await page.evaluate(() => {
		const size = (selector: string) => {
			const element = document.querySelector<HTMLElement>(selector);
			return element ? Number.parseFloat(getComputedStyle(element).fontSize) : 0;
		};
		return {
			command: size('[data-command="upkg"] h2 [translate="no"]'),
			heading: size('[data-command="upkg"] [data-detail-section-heading]'),
			label: size('[data-command="upkg"] [data-detail-label]'),
			body: size('[data-command="upkg"] [data-detail-body]'),
			code: size('[data-command="upkg"] [data-detail-code]'),
		};
	});

	expect(roleSizes.command).toBeGreaterThanOrEqual(18);
	expect(roleSizes.heading).toBeGreaterThanOrEqual(16);
	expect(roleSizes.label).toBeGreaterThanOrEqual(16);
	expect(roleSizes.body).toBeGreaterThanOrEqual(16);
	expect(roleSizes.code).toBeGreaterThanOrEqual(16);
});

test('copy controls meet touch target dimensions in expanded references', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-slot="accordion-content"]')).toBeVisible();
	const buttons = command.getByRole('button', { name: /Copy/ });
	expect(await buttons.count()).toBeGreaterThan(0);
	for (const button of await buttons.all()) {
		if (!(await button.isVisible())) continue;
		const box = await button.boundingBox();
		expect(box?.height).toBeGreaterThanOrEqual(44);
		expect(box?.width).toBeGreaterThanOrEqual(44);
	}
});

test('phones reach the reference soon after the page title', async ({ page }) => {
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
	await page.getByRole('searchbox', { name: 'Search docs' }).fill('brew');
	await expect(status).toHaveText(/matching section/);
	await expect.poll(async () => (await status.boundingBox())?.height ?? 0).toBeGreaterThan(10);

	await page.goto('/commands/?q=upkg');
	await expect(page.locator('[data-command]')).toHaveCount(2);
	expect(await top('[data-command]')).toBeLessThan(400);
});

test('touch devices do not advertise the "/" keyboard shortcut in search fields', async ({ page }) => {
	for (const route of ['/commands/', '/tips/', '/docs/']) {
		await page.goto(route);
		await expect(page.locator('main .keyboard-hint')).toHaveCount(1);
		await expect(page.locator('main .keyboard-hint')).toBeHidden();
	}
});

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

test('phone header keeps a mauve ChevronRight home link and 44px controls on every route', async ({ page }) => {
	for (const route of ['/', '/commands/', '/docs/finders/', '/404.html']) {
		await page.goto(route);
		const header = page.locator('[data-site-header]');
		const home = header.getByRole('link', { name: 'Home', exact: true });
		await expect(home, route).toBeVisible();
		await expect(home).toHaveAttribute('href', '/');
		const mark = await home.evaluate((element) => {
			const svg = element.querySelector('svg')!;
			const box = svg.getBoundingClientRect();
			const probe = document.body.appendChild(Object.assign(document.createElement('span'), { className: 'text-primary' }));
			const mauve = getComputedStyle(probe).color;
			probe.remove();
			return { path: svg.querySelector('path')!.getAttribute('d'), size: [box.width, box.height], mauve: getComputedStyle(svg).color === mauve };
		});
		expect(mark, route).toEqual({ path: 'm9 18 6-6-6-6', size: [18, 18], mauve: true });

		// The wordmark and section icons give way to the labels on phones.
		await expect(header.getByRole('link', { name: "Nirmal's Shell, home", exact: true })).toBeHidden();
		for (const icon of await header.locator('.site-nav-icon').all()) await expect(icon).toBeHidden();

		const toggle = header.getByRole('button', { name: 'Dark theme' });
		const [toggleBox, iconBox] = await Promise.all([toggle.boundingBox(), toggle.locator('svg').boundingBox()]);
		expect([toggleBox?.width, toggleBox?.height], route).toEqual([44, 44]);
		expect([iconBox?.width, iconBox?.height], route).toEqual([18, 18]);
	}

	// The guide's menu, search and copy controls share the same 44px floor.
	await page.goto('/docs/finders/');
	for (const control of [page.locator('[data-docs-menu] summary'), page.getByRole('searchbox'), page.locator('.code-copy').first(), page.locator('.docs-outline summary')]) {
		expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	}
});

test('touch tablets keep 44px header, copy and footer targets', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto('/docs/finders/');
	const toggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme' });
	const toggleBox = await toggle.boundingBox();
	expect([toggleBox?.width, toggleBox?.height]).toEqual([44, 44]);
	for (const control of [page.locator('.code-copy').first(), page.getByRole('link', { name: 'Back to the shell guide', exact: true }), page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true })]) {
		expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	}
	// Room for icons on a tablet, which still lead the labels.
	await expect(page.locator('[data-site-header] .site-nav-icon').first()).toBeVisible();
});

test('the phone underline slides horizontally inside a locked header through taps, deep scroll, Back, Forward and rapid navigation', async ({ page }) => {
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const link = (name: string) => header.getByRole('link', { name, exact: true });
	const commandsLine = await expectedUnderline(page, 'Commands');
	expect(commandsLine.iconShown).toBe(false);

	// A plain tap at the top of the page.
	let frames = await recordUnderlineFrames(page, () => link('Docs').tap());
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Docs'));

	// Deep in a long page, swiped down to, an immediate tap: the header has not moved, and neither has
	// the line's height within it.
	await page.goto('/commands/');
	for (let count = 0; count < 4; count += 1) await swipe(page, 400);
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(800);
	frames = await recordUnderlineFrames(page, () => link('Tips').tap());
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'));

	// Back restores the deep scroll position of the reference, and Forward returns: the header stays
	// locked at the top through both transitions and the line slides back and forth inside it.
	frames = await recordUnderlineFrames(page, () => page.goBack());
	await expect(page.getByRole('heading', { name: 'Command Reference', level: 1 })).toBeAttached();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Commands'));
	frames = await recordUnderlineFrames(page, () => page.goForward());
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'));

	// Two taps in quick succession settle on the last one, with one line in every frame.
	await page.evaluate(() => window.scrollTo(0, 0));
	frames = await recordUnderlineFrames(page, async () => {
		await link('Docs').tap();
		await page.waitForFunction(() => (window as unknown as { underlineRecording: { swaps: number } }).underlineRecording.swaps > 0);
		await link('Tips').tap();
	}, { swaps: 2 });
	expect(frames.swaps).toBe(2);
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'), { monotonic: false });
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
});

test('reduced motion moves the phone underline in place without animating', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const animated = page.evaluate(() => new Promise<number>((resolve) => {
		document.addEventListener('astro:after-swap', () => requestAnimationFrame(() => resolve(
			document.querySelector('[data-site-header] .site-nav-underline')?.getAnimations().length ?? -1,
		)), { once: true });
	}));
	await header.getByRole('link', { name: 'Docs', exact: true }).tap();
	expect(await animated).toBe(0);
	const line = await header.locator('.site-nav-underline').evaluate((element) => {
		const box = element.getBoundingClientRect();
		return { left: box.left - element.closest('nav')!.getBoundingClientRect().left, width: box.width };
	});
	const expected = await expectedUnderline(page, 'Docs');
	expect(Math.abs(line.left - expected.left)).toBeLessThan(0.5);
	expect(Math.abs(line.width - expected.width)).toBeLessThan(0.5);
});

test('the footer wraps its links on phones without stray separator dots', async ({ page }) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/docs/installation/');
		const footer = page.getByRole('contentinfo');
		const rows = await footer.evaluate((element) => {
			// Each visible text fragment and link, grouped into rendered rows by its top edge.
			const pieces: { top: number; text: string }[] = [];
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const text = node.textContent?.trim();
				const parent = node.parentElement!;
				if (!text || parent.closest('.sr-only') || getComputedStyle(parent).display === 'none') continue;
				const range = document.createRange();
				range.selectNodeContents(node);
				for (const rect of range.getClientRects()) if (rect.width > 0) pieces.push({ top: Math.round(rect.top), text });
			}
			const byRow = new Map<number, string[]>();
			for (const piece of pieces) byRow.set(piece.top, [...(byRow.get(piece.top) ?? []), piece.text]);
			return [...byRow.values()].map((row) => row.join(' '));
		});
		expect(rows.join('\n'), `${width}px`).not.toContain('·');
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
		for (const name of ['Source Config (opens in a new tab)', 'Get Started', 'Docs', 'Troubleshooting']) {
			await expect(footer.getByRole('link', { name, exact: true })).toBeVisible();
		}
	}
});
