import { expect, test, type Page } from '@playwright/test';

/** The computed colour of Tailwind's text-primary (Catppuccin mauve in the active theme). */
const primaryColor = (page: Page) => page.evaluate(() => {
	const probe = document.body.appendChild(Object.assign(document.createElement('span'), { className: 'text-primary' }));
	const color = getComputedStyle(probe).color;
	probe.remove();
	return color;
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
