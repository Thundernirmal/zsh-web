import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('tip roulette loads its catalogue on demand and honors reduced motion', async ({ page }) => {
	const requests: string[] = [];
	await page.route('**/tips.json', async (route) => {
		await route.fulfill({
			contentType: 'application/json',
			body: JSON.stringify([
				{
					text: 'Run croot to enter the Git repository root',
                    commandId: 'command-croot',
                    commandName: 'croot',
					category: 'navigation',
					source: 'globals',
					availability: 'Always available',
				},
			]),
		});
	});
	page.on('request', (request) => {
		if (request.url().endsWith('/tips.json')) requests.push(request.url());
	});
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	expect(requests).toEqual([]);
	const category = page.locator('[data-tip-category]');
	// The card opens on a real catalogue tip with its real badges, not placeholders.
	await expect(page.locator('[data-tip-text]')).not.toHaveText(/Choose Show Random Tip/);
	await expect(category).toBeVisible();
	await expect(category).toHaveAttribute('data-category', /\S/);
	await expect(category.locator('[data-tip-category-label]')).not.toBeEmpty();
	await expect(category.locator('[data-tip-category-icon]:visible')).toHaveCount(1);
	const card = page.locator('[data-tip-roulette]');
	const initialHeight = (await card.boundingBox())?.height;
	const initialText = await page.locator('[data-tip-text]').textContent();
	await page.getByRole('button', { name: 'Show Random Tip' }).click();
	await expect.poll(() => requests.length).toBe(1);
	await expect(page.locator('[data-tip-text]')).not.toHaveText(initialText ?? '');
	await expect(page.locator('[data-tip-reference]')).toHaveCount(0);
	await expect(category).toBeVisible();
	await expect(category).toHaveAttribute('data-category', 'navigation');
	// Space for the longest tip and availability note is reserved, so the swap causes no layout shift.
	expect((await card.boundingBox())?.height).toBeCloseTo(initialHeight ?? 0, 1);
	await expect(category.locator('[data-tip-category-label]')).toHaveText('Navigation');
	await expect(category.locator('[data-tip-category-icon="navigation"]')).toBeVisible();
	await expect(category.locator('[data-tip-category-icon]:visible')).toHaveCount(1);
	const categoryLayout = await category.evaluate((element) => {
		const label = element.querySelector<HTMLElement>('[data-tip-category-label]');
		const badgeRect = element.getBoundingClientRect();
		const labelRect = label?.getBoundingClientRect();
		return {
			display: getComputedStyle(element).display,
			labelInsideBadge: Boolean(
				labelRect
					&& labelRect.width > 0
					&& labelRect.top >= badgeRect.top
					&& labelRect.bottom <= badgeRect.bottom,
			),
		};
	});
	expect(categoryLayout).toEqual({ display: 'flex', labelInsideBadge: true });
	await expect(page.getByRole('button', { name: 'Show Random Tip' })).toBeEnabled();
});

test('homepage introduction reads as one spaced sentence', async ({ page }) => {
	await page.goto('/');
	const intro = page.locator('#home-page-header p');
	await expect(intro).toHaveText(
		'A living guide to aliases, functions, tips, and workflows, extracted directly from the Thundernirmal/zsh (opens in a new tab) repository.',
	);
	await expect(intro.getByRole('link', { name: 'Thundernirmal/zsh (opens in a new tab)' })).toHaveAttribute(
		'href',
		'https://github.com/Thundernirmal/zsh',
	);
});

test('the committed shell guide is reachable from the homepage', async ({ page }) => {
	await page.goto('/');
	const docsAction = page.locator('main').getByRole('link', { name: 'Read Docs', exact: true });
	await expect(docsAction).toHaveAttribute('href', '/docs/');
	await docsAction.click();
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
	await expect(page.getByText('Documentation snapshot', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'View GUIDE.md source' })).toHaveAttribute(
		'href',
		/\/blob\/[0-9a-f]{40}\/GUIDE\.md$/,
	);
	await expect(page.getByRole('link', { name: 'README.md', exact: true })).toHaveAttribute(
		'href',
		/\/blob\/[0-9a-f]{40}\/README\.md$/,
	);
	await page.locator('.docs-card-grid').getByRole('link', { name: /Installation and Requirements/ }).click();
	await expect(page.getByRole('heading', { name: 'Installation and Requirements', level: 1 })).toBeVisible();
	const firstTable = page.locator('.markdown-doc table').first();
	await expect(firstTable).toHaveAttribute('tabindex', '0');
	await firstTable.focus();
	await expect(firstTable).toBeFocused();
});

test('home search opens the command reference with the query applied', async ({ page }) => {
	await page.goto('/');
	const search = page.locator('main').getByRole('search').getByRole('searchbox', { name: 'Search commands' });
	await search.fill('ripgrep');
	await search.press('Enter');
	await expect(page).toHaveURL(/\/commands\/\?q=ripgrep/);
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue('ripgrep');
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});

test('what commands change stays folded until it is opened from the keyboard', async ({ page }) => {
	await page.goto('/');
	const section = page.getByRole('region', { name: 'What they change' });
	const names = section.locator('.effect-names').first();
	await expect(section.getByText(/^\d+ of \d+ commands only read/)).toBeVisible();
	await expect(names).toBeHidden();
	const summary = section.locator('summary');
	await summary.focus();
	await page.keyboard.press('Enter');
	await expect(names).toBeVisible();
	await expect(names).toContainText('gpr');
	await page.keyboard.press('Enter');
	await expect(names).toBeHidden();
});

test('the full-width Install ground reaches both edges without an oversized surface', async ({ page }) => {
	await page.goto('/');
	const ground = await page.locator('.home-install').evaluate((element) => {
		const box = element.getBoundingClientRect();
		// The page's own box: a reserved scrollbar gutter is outside it.
		const page = document.body.getBoundingClientRect();
		// WebKit paints every shadow pixel to leave the page, so each one may only cover its side margin.
		const shadows = [...getComputedStyle(element).boxShadow.matchAll(/(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g)].map((match) => match.slice(1).map(Number));
		return { left: box.left - page.left, right: page.right - box.right, scrollbar: window.innerWidth - page.width, shadows };
	});
	expect(ground.shadows).toHaveLength(2);
	for (const [index, margin] of [ground.left, ground.right].entries()) {
		const [x, y, blur, spread] = ground.shadows[index];
		expect([y, blur, spread]).toEqual([0, 0, 0]);
		expect(Math.abs(x)).toBeGreaterThanOrEqual(margin - 0.5);
		expect(Math.abs(x)).toBeLessThanOrEqual(margin + ground.scrollbar + 1);
	}
});

test('category names on the homepage are underlined links to their filtered list', async ({ page }) => {
	await page.goto('/');
	const category = page.locator('[data-command-index] dt').getByRole('link', { name: 'Git', exact: true });
	expect(await category.evaluate((element) => getComputedStyle(element).textDecorationLine)).toBe('underline');
	await category.click();
	await expect(page).toHaveURL(/\/commands\/\?cat=git$/);
});
