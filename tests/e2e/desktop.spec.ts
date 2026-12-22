import { expect, test, type Page } from '@playwright/test';
import { expectedUnderline, expectHorizontalSlide, recordUnderlineFrames, waitForDeepLinkedCommand, waitForSearchIsland } from './helpers';

const siteRoutes = ['/', '/commands/', '/tips/', '/docs/', '/404.html'];
const desktopViewports = [
	{ width: 1024, height: 768 },
	{ width: 1280, height: 800 },
	{ width: 1440, height: 900 },
	{ width: 1920, height: 1080 },
];

test('site routes fit and center the content shell at desktop viewports', async ({ page }) => {
	// Load each route once and resize through the viewports; layout is CSS-driven.
	for (const route of siteRoutes) {
		await page.goto(route);
		for (const viewport of desktopViewports) {
			await page.setViewportSize(viewport);
			const dimensions = await page.evaluate(() => {
				const main = document.querySelector<HTMLElement>('main.content-shell');
				const rect = main?.getBoundingClientRect();
				return {
					documentWidth: document.documentElement.scrollWidth,
					viewportWidth: document.documentElement.clientWidth,
					layoutWidth: window.innerWidth,
					mainLeft: rect?.left ?? -1,
					mainWidth: rect?.width ?? -1,
				};
			});

			expect(dimensions.documentWidth, `${route} should fit ${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(dimensions.viewportWidth);
			expect(dimensions.mainWidth).toBeGreaterThan(0);
			expect(dimensions.mainWidth).toBeLessThanOrEqual(1600);
			const rightGutter = dimensions.layoutWidth - dimensions.mainLeft - dimensions.mainWidth;
			expect(Math.abs(dimensions.mainLeft - rightGutter), `${route} should remain centered at ${viewport.width}px`).toBeLessThanOrEqual(16);
		}
	}
});

test('desktop navigation exposes the full header and remains visible while scrolling', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/commands/');

	const header = page.locator('[data-site-header]');
	await expect(page.getByRole('link', { name: "Nirmal's Shell, home", exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'GitHub' })).toBeVisible();
	await expect(page.locator('header nav a[aria-label="Home"]')).toBeHidden();
	await expect(page.getByRole('link', { name: 'Commands', exact: true })).toHaveAttribute('aria-current', 'page');
	const docsLink = page.locator('[data-site-header]').getByRole('link', { name: 'Docs', exact: true });
	await expect(docsLink).toBeVisible();
	await expect(docsLink).not.toHaveAttribute('aria-current', 'page');
	await docsLink.click();
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
	await page.goto('/docs/finders/');
	await expect(page.locator('[data-site-header]').getByRole('link', { name: 'Docs', exact: true })).toHaveAttribute('aria-current', 'page');
	await page.goto('/commands/');

	await page.evaluate(() => window.scrollTo(0, 600));
	await expect(header).toBeInViewport({ ratio: 1 });
	expect((await header.boundingBox())?.y).toBe(0);
	const transform = await header.evaluate((element) => getComputedStyle(element).transform);
	expect(transform).toBe('none');
});

test('the header underline marks only the current section and slides to the next one', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/docs/');
	const header = page.locator('[data-site-header]');
	const docs = header.getByRole('link', { name: 'Docs', exact: true });
	const commands = header.getByRole('link', { name: 'Commands', exact: true });
	const color = (link: typeof docs) => link.evaluate((element) => getComputedStyle(element).color);
	const accent = await page.evaluate(() => {
		const probe = document.createElement('i');
		probe.style.color = 'var(--primary)';
		document.body.append(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	});

	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
	// The crisp 2px line spans the visible icon, its 6px gap and the label, ending at the last glyph.
	const line = await docs.locator('.site-nav-underline').boundingBox();
	expect(line?.height).toBe(2);
	const nav = await header.locator('nav').boundingBox();
	const docsLine = await expectedUnderline(page, 'Docs');
	expect(docsLine.iconShown).toBe(true);
	expect(Math.abs((line?.x ?? 0) - (nav?.x ?? 0) - docsLine.left)).toBeLessThan(0.5);
	expect(Math.abs((line?.width ?? 0) - docsLine.width)).toBeLessThan(0.5);
	expect(await color(docs)).toBe(accent);

	// Hover changes only the text colour: no second underline, and no accent.
	const resting = await color(commands);
	await commands.hover();
	await expect.poll(() => color(commands)).not.toBe(resting);
	expect(await color(commands)).not.toBe(accent);
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
	await docs.hover();
	expect(await color(docs)).toBe(accent);

	// It slides horizontally inside the header, as on the blog and the portfolio, with no
	// view-transition snapshot of its own.
	const frames = await recordUnderlineFrames(page, () => commands.click());
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Commands'));
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	await expect(header.getByRole('link', { name: 'Commands', exact: true }).locator('.site-nav-underline')).toHaveCount(1);
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
});

test('desktop home brand follows its intersection target across view transitions', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/');

	let brand = page.locator('[data-scroll-brand]');
	await expect(brand).toHaveAttribute('data-visible', 'false');
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect(brand).toHaveAttribute('data-visible', 'true');
	await expect(brand).toBeVisible();

	await page.getByRole('link', { name: 'Commands', exact: true }).click();
	await expect(page).toHaveURL(/\/commands\/?$/);
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	await expect(page.locator('[data-site-header]')).toHaveCount(1);
	await expect(page.getByRole('link', { name: "Nirmal's Shell, home", exact: true })).toBeVisible();

	await page.getByRole('link', { name: "Nirmal's Shell, home", exact: true }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: "Nirmal's Shell", level: 1 })).toBeVisible();
	brand = page.locator('[data-scroll-brand]');
	await expect(brand).toHaveAttribute('data-visible', 'false');
	await expect(page.locator('[data-site-header]')).toHaveCount(1);
});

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

test('desktop page sections use their wide-screen grid layouts', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	// Both boxes in one read: a font that loads between two reads would move the second.
	const { index, card } = await page.locator('[data-command-index]').evaluate((element) => ({
		index: element.querySelector('dl')!.getBoundingClientRect().toJSON() as DOMRect,
		card: element.querySelector('[data-command-card]')!.getBoundingClientRect().toJSON() as DOMRect,
	}));
	expect(Math.abs(index.y - card.y)).toBeLessThanOrEqual(4);
	expect(card.x).toBeGreaterThanOrEqual(index.x + index.width);

	await page.goto('/commands/');
	await expect(page.getByRole('link', { name: 'upkg details', exact: true })).toHaveAttribute('href', '/commands/upkg/');

	await page.goto('/tips/');
	const searchBox = await page.getByRole('searchbox').boundingBox();
	const categoryBox = await page.locator('[data-slot="select-trigger"]').boundingBox();
	expect(searchBox).not.toBeNull();
	expect(categoryBox).not.toBeNull();
	expect(Math.abs((searchBox?.y ?? 0) - (categoryBox?.y ?? 0))).toBeLessThanOrEqual(2);
	expect(searchBox?.width ?? 0).toBeGreaterThan(categoryBox?.width ?? 0);
});

test('enlarged text never makes a page scroll sideways at laptop width', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 768 });
	for (const route of siteRoutes) {
		await page.goto(route);
		await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
		await expect.poll(() => page.evaluate(() =>
			document.documentElement.scrollWidth - document.documentElement.clientWidth), route).toBeLessThanOrEqual(1);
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

test('tip copy buttons sit beside the tip they copy', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	// Tips are in the sequence of their IDs, so select the tip with a search.
	await page.goto('/tips/?q=croot');
	await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('croot');
	const tip = page.getByRole('listitem').filter({ hasText: 'Run croot to go to the root' });
	const copy = tip.getByRole('button', { name: 'Copy command: croot' });
	await expect(copy).toBeVisible();
	const [text, button] = await Promise.all([tip.locator('[data-slot="item-description"]').boundingBox(), copy.boundingBox()]);
	const gap = (button?.x ?? 0) - ((text?.x ?? 0) + (text?.width ?? 0));
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThanOrEqual(16);
	expect(button?.y ?? 0).toBeLessThan((text?.y ?? 0) + (text?.height ?? 0));
});

test('desktop j/k and arrow keys move through command accordions and tip cards', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const focusedIndex = (locator: ReturnType<typeof page.locator>) =>
		locator.evaluateAll((elements) => elements.indexOf(document.activeElement as HTMLElement));

	// Commands: j/k walk the accordion triggers. Before hydration j is a no-op,
	// so only the first press is retried; later presses move focus and run once.
	await page.goto('/commands/');
	const triggers = page.locator('[data-command] button[data-slot="accordion-trigger"]');
	await expect.poll(async () => {
		await page.keyboard.press('j');
		return focusedIndex(triggers);
	}).toBe(0);
	await page.keyboard.press('j');
	await expect.poll(() => focusedIndex(triggers)).toBe(1);
	await page.keyboard.press('k');
	await expect.poll(() => focusedIndex(triggers)).toBe(0);

	// Tips: j/k enter the rows (roving tabindex); arrows walk them once a row has focus.
	await page.goto('/tips/');
	const tips = page.locator('[role="listitem"][tabindex]');
	await expect.poll(async () => {
		await page.keyboard.press('j');
		return focusedIndex(tips);
	}).toBe(0);
	await page.keyboard.press('ArrowDown');
	await expect.poll(() => focusedIndex(tips)).toBe(1);
	await page.keyboard.press('ArrowUp');
	await expect.poll(() => focusedIndex(tips)).toBe(0);

	// k from outside the list wraps to the last row.
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	const tipCount = await tips.count();
	await page.keyboard.press('k');
	await expect.poll(() => focusedIndex(tips)).toBe(tipCount - 1);
});

test('arrow keys scroll the page unless a list row has focus', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const triggers = page.locator('[data-command] button[data-slot="accordion-trigger"]');
	const focusedIndex = () => triggers.evaluateAll((elements) => elements.indexOf(document.activeElement as HTMLElement));

	for (const route of ['/commands/', '/tips/']) {
		await page.goto(route);
		await expect.poll(async () => {
			await page.keyboard.press('j');
			return page.evaluate(() => document.activeElement?.closest('[data-command], [role="listitem"]') !== null);
		}).toBe(true);
		await page.evaluate(() => {
			(document.activeElement as HTMLElement | null)?.blur();
			window.scrollTo(0, 0);
		});
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await expect.poll(() => page.evaluate(() => window.scrollY), `${route} should scroll`).toBeGreaterThan(0);
		expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
	}

	// Inside expanded details, arrows scroll and j moves to the next row, not the first.
	await page.goto(`/commands/?command=${encodeURIComponent('function:upkg')}`);
	const upkg = await waitForDeepLinkedCommand(page, 'upkg');
	const copyExample = upkg.getByRole('button', { name: /^Copy example/ }).first();
	await expect(copyExample).toBeVisible();
	const upkgIndex = await triggers.evaluateAll((elements) =>
		elements.findIndex((element) => element.closest('[data-command]')?.getAttribute('data-command') === 'upkg'));
	await copyExample.focus();
	const before = await page.evaluate(() => window.scrollY);
	await page.keyboard.press('ArrowDown');
	await expect(copyExample).toBeFocused();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
	await page.keyboard.press('j');
	await expect.poll(focusedIndex).toBe(upkgIndex + 1);
});

test('desktop command and tip explorers support keyboard and extended-result workflows', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/commands/');
	await waitForSearchIsland(page);
	await page.getByRole('searchbox').fill('upkg');
	await expect(page.locator('[data-command]')).toHaveCount(2);
	await expect(page.locator('[data-command="upkg-plan"]')).toBeVisible();
	await page.locator('[data-command="upkg"] [data-slot="accordion-trigger"]').click();
	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-slot="accordion-content"]')).toBeVisible();
	await expect(command.locator('[data-slot="table"]')).toBeVisible();

	await page.goto('/tips/');
	await waitForSearchIsland(page);
	await expect(page.getByRole('listitem')).toHaveCount(24);
	await page.getByRole('button', { name: /Show 24 More Tips/ }).click();
	await expect(page.getByRole('listitem')).toHaveCount(48);
	const tipSearch = page.getByRole('searchbox');
	await tipSearch.fill('definitely-no-matching-tip');
	await expect(page.getByRole('heading', { name: 'No Tips Found' })).toBeVisible();
	await page.getByRole('button', { name: 'Clear Search' }).click();
	await expect(tipSearch).toBeFocused();
	await expect(page).not.toHaveURL(/q=/);

	await page.locator('[data-slot="select-trigger"]').click();
	await page.getByRole('option', { name: /^Navigation \(/ }).click();
	await expect(page).toHaveURL(/cat=navigation/);
	await expect(page.getByRole('listitem').first()).toContainText('Navigation');
});

test('the home search is on the first screen of a laptop', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/');
	const search = await page.getByRole('searchbox', { name: 'Search commands' }).boundingBox();
	expect((search?.y ?? Infinity) + (search?.height ?? 0)).toBeLessThan(700);
});

test('tips search follows the page introduction without a stats row', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/tips/');
	const intro = await page.locator('main header').first().boundingBox();
	const search = await page.getByRole('searchbox', { name: 'Search tips' }).boundingBox();
	expect((search?.y ?? Infinity) - ((intro?.y ?? 0) + (intro?.height ?? 0))).toBeLessThan(48);
	await expect(page.getByText('tip records')).toHaveCount(0);
});

test('desktop search fields advertise the "/" keyboard shortcut', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	for (const route of ['/commands/', '/tips/', '/docs/']) {
		await page.goto(route);
		await expect(page.locator('main .keyboard-hint')).toBeVisible();
	}
});

/** The computed colour of Tailwind's text-primary (Catppuccin mauve in the active theme). */
const primaryColor = (page: Page) => page.evaluate(() => {
	const probe = document.body.appendChild(Object.assign(document.createElement('span'), { className: 'text-primary' }));
	const color = getComputedStyle(probe).color;
	probe.remove();
	return color;
});

test('desktop header follows the shared wordmark and navigation icon spec', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const mauve = await primaryColor(page);

	// "~/shell" in 13px JetBrains Mono with a mauve "~/", named for what it does.
	const brand = header.getByRole('link', { name: "Nirmal's Shell, home", exact: true });
	await expect(brand).toHaveText('~/shell');
	await expect(brand).toHaveAttribute('href', '/');
	expect(await brand.evaluate((element) => ({ font: getComputedStyle(element).fontFamily, size: getComputedStyle(element).fontSize })))
		.toEqual({ font: expect.stringContaining('JetBrains Mono'), size: '13px' });
	expect(await brand.locator('span').first().evaluate((element) => [element.textContent, getComputedStyle(element).color])).toEqual(['~/', mauve]);

	// Lucide outlines lead each section: 15px, stroke 2 in the link's own colour, 6px before an uppercase 12px label.
	const icons = { Docs: 'M12 5v16', Commands: 'M12 19h8', Tips: 'M9 18h6' };
	for (const [label, fragment] of Object.entries(icons)) {
		const link = header.getByRole('link', { name: label, exact: true });
		const icon = link.locator('svg.site-nav-icon');
		await expect(icon).toBeVisible();
		await expect(icon).toHaveAttribute('aria-hidden', 'true');
		expect(await icon.locator('path').getAttribute('d')).toContain(fragment);
		const metrics = await link.evaluate((element) => {
			const svg = element.querySelector('svg')!;
			const text = element.querySelector('.site-nav-label')!;
			const iconBox = svg.getBoundingClientRect();
			const range = document.createRange();
			range.selectNodeContents([...text.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())!);
			const textBox = range.getBoundingClientRect();
			return {
				size: [iconBox.width, iconBox.height],
				stroke: [svg.getAttribute('stroke'), svg.getAttribute('stroke-width')],
				iconColor: getComputedStyle(svg).color,
				linkColor: getComputedStyle(element).color,
				gap: Math.round(textBox.left - iconBox.right),
				fontSize: getComputedStyle(element).fontSize,
				transform: getComputedStyle(element).textTransform,
			};
		});
		expect(metrics, label).toMatchObject({ size: [15, 15], stroke: ['currentColor', '2'], gap: 6, fontSize: '12px', transform: 'uppercase' });
		expect(metrics.iconColor, label).toBe(metrics.linkColor);
	}
	expect(await header.getByRole('link', { name: 'Commands', exact: true }).locator('svg').evaluate((svg) => getComputedStyle(svg).color)).toBe(mauve);

	// GitHub trails Lucide's 14px ArrowUpRight instead of a "↗" text glyph.
	const github = header.getByRole('link', { name: 'GitHub (opens in a new tab)', exact: true });
	await expect(github).not.toContainText('↗');
	expect(await github.locator('svg').evaluate((svg) => [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height])).toEqual([14, 14]);
});

test('desktop header keeps readable labels at intermediate widths and drops icons when crowded', async ({ page }) => {
	await page.goto('/docs/finders/');
	const header = page.locator('[data-site-header]');
	const labels = ['Docs', 'Commands', 'Tips', 'GitHub'];
	const row = () => page.evaluate(() => {
		const nav = document.querySelector('[data-site-header] nav')!;
		const items = [...nav.querySelectorAll<HTMLElement>('.site-brand, .site-nav-link:not(.site-nav-home), .theme-toggle')];
		return {
			tops: new Set(items.map((item) => Math.round(item.getBoundingClientRect().top + item.offsetHeight / 2))).size,
			clipped: items.filter((item) => item.scrollWidth > item.clientWidth + 1).length,
			fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			icons: [...nav.querySelectorAll('.site-nav-icon')].filter((icon) => icon.getBoundingClientRect().width > 0).length,
		};
	});

	for (const width of [640, 700, 768, 900, 1024]) {
		await page.setViewportSize({ width, height: 700 });
		expect(await row(), `${width}px`).toEqual({ tops: 1, clipped: 0, fits: true, icons: 3 });
	}

	// Enlarged text leaves no room for icons: they drop out and every label stays whole.
	await page.setViewportSize({ width: 1024, height: 700 });
	await page.addStyleTag({ content: 'html { font-size: 200%; }' });
	expect(await row()).toEqual({ tops: 1, clipped: 0, fits: true, icons: 0 });
	for (const label of labels) await expect(header.getByRole('link', { name: new RegExp(`^${label}`) })).toBeVisible();
});

test('enlarged text keeps the phone header to two compact rows and the docs index within the viewport', async ({ page }) => {
	// A desktop browser at phone width keeps its scrollbar, so the row has less than 320px.
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto('/docs/');
	const header = page.locator('[data-site-header]');
	// The open topic menu has the longest words on the page.
	await page.locator('.docs-mobile-menu > summary').click();
	await expect(page.locator('.docs-mobile-menu')).toHaveAttribute('open', '');
	for (const [fontSize, rows] of [['100%', 1], ['150%', 2], ['200%', 2]] as const) {
		await page.evaluate((value) => { document.documentElement.style.fontSize = value; window.scrollTo({ top: 0, behavior: 'instant' }); }, fontSize);
		await expect.poll(() => header.evaluate((element) =>
			parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height')) === (element as HTMLElement).offsetHeight,
		), `${fontSize} header offset`).toBe(true);
		const layout = await header.evaluate((element) => {
			const targets = [...element.querySelectorAll<HTMLElement>('.site-nav-link, .theme-toggle')].filter((target) => target.offsetWidth > 0);
			return {
				rows: new Set(targets.map((target) => Math.round(target.getBoundingClientRect().top))).size,
				compact: (element as HTMLElement).offsetHeight <= 44 * 2 + 2,
				targets: targets.every((target) => target.offsetWidth >= 44 && target.offsetHeight === 44),
				fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			};
		});
		expect(layout, fontSize).toEqual({ rows, compact: true, targets: true, fits: true });

		// Anchors still clear the sticky header.
		await page.locator('#explore-the-guide').evaluate((heading) => heading.scrollIntoView({ behavior: 'instant' }));
		const clearance = await page.locator('#explore-the-guide').evaluate((heading) => {
			const bar = document.querySelector('[data-site-header]')!.getBoundingClientRect();
			return { headerTop: bar.top, clear: heading.getBoundingClientRect().top >= bar.bottom };
		});
		expect(clearance, fontSize).toEqual({ headerTop: 0, clear: true });
	}
});

test('footer keeps the shared "$ Back to top" convention', async ({ page }) => {
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto('/commands/');
		const backToTop = page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true });
		const style = await backToTop.evaluate((element) => {
			const prompt = element.querySelector('[aria-hidden="true"]')!;
			const arrow = element.querySelector('svg')!.getBoundingClientRect();
			const probe = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'color: var(--tone-green)' }));
			const green = getComputedStyle(probe).color;
			probe.remove();
			return { font: getComputedStyle(element).fontFamily, size: getComputedStyle(element).fontSize, prompt: prompt.textContent, promptGreen: getComputedStyle(prompt).color === green, arrow: [arrow.width, arrow.height] };
		});
		expect(style, colorScheme).toEqual({ font: expect.stringContaining('JetBrains Mono'), size: '14px', prompt: '$', promptGreen: true, arrow: [14, 14] });
		// The external source link trails the same 14px ArrowUpRight as the header's GitHub link.
		const source = page.getByRole('contentinfo').getByRole('link', { name: 'Source Config (opens in a new tab)', exact: true });
		expect(await source.locator('svg').evaluate((svg) => svg.getBoundingClientRect().width)).toBe(14);
	}
});

test('the underline keeps spanning the visible content across resizes and rapid navigation', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 700 });
	await page.goto('/docs/finders/');
	const header = page.locator('[data-site-header]');
	const line = header.locator('.site-nav-underline');
	const geometry = () => line.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const headerBox = element.closest('[data-site-header]')!.getBoundingClientRect();
		return { left: box.left - element.closest('nav')!.getBoundingClientRect().left, width: box.width, top: box.top - headerBox.top, bottom: headerBox.bottom - box.bottom };
	});
	// Icons shown, then crowded out at 200% text, then the phone row: always the visible content,
	// always at the same header-local height.
	const tops = new Set<number>();
	for (const [width, fontSize] of [[1024, '100%'], [700, '100%'], [1280, '200%'], [1280, '100%'], [390, '100%']] as const) {
		await page.setViewportSize({ width, height: 700 });
		await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, fontSize);
		const expected = await expectedUnderline(page, 'Docs');
		const actual = await geometry();
		expect(Math.abs(actual.left - expected.left), `${width}px at ${fontSize}`).toBeLessThan(0.5);
		expect(Math.abs(actual.width - expected.width), `${width}px at ${fontSize}`).toBeLessThan(0.5);
		expect(actual.bottom, `${width}px at ${fontSize}`).toBeGreaterThan(0);
		if (fontSize === '100%') tops.add(Math.round(actual.top));
	}
	expect([...tops]).toHaveLength(1);

	// A second navigation mid-slide continues from where the line is drawn and settles on its target.
	await page.setViewportSize({ width: 1024, height: 700 });
	const frames = await recordUnderlineFrames(page, async () => {
		await header.getByRole('link', { name: 'Commands', exact: true }).click();
		await page.waitForFunction(() => (window as unknown as { underlineRecording: { swaps: number } }).underlineRecording.swaps > 0);
		await header.getByRole('link', { name: 'Tips', exact: true }).click();
	}, { swaps: 2 });
	expect(frames.swaps).toBe(2);
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'), { monotonic: false });
	await expect(line).toHaveCount(1);
	expect(await line.evaluate((element) => element.getAnimations().length)).toBe(0);
});
