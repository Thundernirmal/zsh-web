import { expect, test } from '@playwright/test';
import { expectHeaderLocked, recordHeaderFrames, swipe } from '../helpers';

const siteRoutes = ['/', '/commands/', '/tips/', '/docs/', '/404.html'];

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
