import { expect, test } from '@playwright/test';
import { waitForDeepLinkedCommand, waitForSearchIsland } from './helpers';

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
			expect(dimensions.mainWidth).toBeLessThanOrEqual(1000);
			const rightGutter = dimensions.layoutWidth - dimensions.mainLeft - dimensions.mainWidth;
			expect(Math.abs(dimensions.mainLeft - rightGutter), `${route} should remain centered at ${viewport.width}px`).toBeLessThanOrEqual(16);
		}
	}
});

test('desktop navigation exposes the full header and remains visible while scrolling', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/commands/');

	const header = page.locator('[data-site-header]');
	await expect(page.getByRole('link', { name: "Nirmal's Shell" })).toBeVisible();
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
	await expect(header).toHaveAttribute('data-scroll-state', 'visible');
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
	const underline = docs.locator('.site-nav-underline');
	const [line, link] = await Promise.all([underline.boundingBox(), docs.boundingBox()]);
	expect(line?.height).toBe(2);
	expect(Math.abs((line?.width ?? 0) - (link?.width ?? 0))).toBeLessThan(0.5);
	expect(await color(docs)).toBe(accent);

	// Hover changes only the text colour: no second underline, and no accent.
	const resting = await color(commands);
	await commands.hover();
	await expect.poll(() => color(commands)).not.toBe(resting);
	expect(await color(commands)).not.toBe(accent);
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
	await docs.hover();
	expect(await color(docs)).toBe(accent);

	const slid = page.evaluate(() => new Promise<boolean>((resolve) => {
		document.addEventListener('astro:after-swap', () => requestAnimationFrame(() => resolve(
			document.documentElement.getAnimations({ subtree: true })
				.some((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement === '::view-transition-group(site-nav-underline)'),
		)), { once: true });
	}));
	await commands.click();
	expect(await slid).toBe(true);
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
	await expect(page.getByRole('link', { name: "Nirmal's Shell" })).toBeVisible();

	await page.getByRole('link', { name: "Nirmal's Shell" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: "Nirmal's Shell", level: 1 })).toBeVisible();
	brand = page.locator('[data-scroll-brand]');
	await expect(brand).toHaveAttribute('data-visible', 'false');
	await expect(page.locator('[data-site-header]')).toHaveCount(1);
});

test('desktop page sections use their wide-screen grid layouts', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	const commandHeading = await page.getByRole('heading', { name: 'Command Library' }).boundingBox();
	const tipsHeading = await page.getByRole('heading', { name: 'Shell Tips' }).boundingBox();
	expect(commandHeading).not.toBeNull();
	expect(tipsHeading).not.toBeNull();
	expect(Math.abs((commandHeading?.y ?? 0) - (tipsHeading?.y ?? 0))).toBeLessThanOrEqual(4);
	expect(tipsHeading?.x ?? 0).toBeGreaterThan((commandHeading?.x ?? 0) + (commandHeading?.width ?? 0));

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
