import { expect, test, type Page } from '@playwright/test';
import { categoryLabels } from '../../../src/lib/categories';
import { waitForSearchIsland } from '../helpers';

const trigger = (page: Page, name: string) => page.locator(`[data-command="${name}"] [data-slot="accordion-trigger"]`);

test('the dot commands are first in the list', async ({ page }) => {
	await page.goto('/commands/');
	const names = await page.locator('[data-command]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-command')));
	expect(names.slice(0, 5)).toEqual(['-', '..', '...', '....', 'bcat']);
});

test('the list shows names that a user can type', async ({ page }) => {
	await page.goto('/commands/?type=action');
	await expect(page.locator('[data-command="ff"]')).toHaveCount(0);
	const action = page.locator('[data-command="cgm-check"]');
	await expect(action.locator('.command-row-name')).toHaveText('cgm check');
	await expect(action.locator('.command-row-meta')).toContainText('Subcommand');
	await expect(action.locator('.command-reference-link')).toHaveAccessibleName('Details for cgm check');
	await expect(action.locator('.command-reference-link')).toHaveAttribute('href', '/commands/cgm-check/');
	await expect(page.getByText('Action', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Type: Subcommands, remove filter' })).toBeVisible();
});

test('the tips for one command are together, in the sequence of the categories', async ({ page }) => {
	await page.goto('/tips/?cat=packages');
	const tips = page.getByRole('listitem');
	await expect.poll(() => tips.evaluateAll((items) => new Set(items.map((item) => item.querySelector('[data-category]')?.getAttribute('data-category'))).size)).toBe(1);
	for (const route of ['/tips/', '/tips/?cat=utility', '/tips/?cat=git']) {
		await page.goto(route);
		await waitForSearchIsland(page);
		const commands = await tips.evaluateAll((items) => items.map((item) => `${item.querySelector('[data-category]')?.getAttribute('data-category')} ${item.querySelector('a[href^="/commands/"]')?.textContent ?? ''}`));
		const groups = commands.filter((command, index) => command !== commands[index - 1]);
		expect(groups.length, route).toBe(new Set(groups).size);
	}
	await page.goto('/tips/');
	await expect(tips.first().locator('[data-category]')).toHaveText(categoryLabels.navigation);
});

test('without JavaScript, all tips are in the page and no control is dead', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		const all = await (await page.request.get(new URL('/tips.json', baseURL).href)).json() as Array<{ text: string }>;
		await page.goto(new URL('/tips/', baseURL).href);
		const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
		expect(all.filter((tip) => !text.includes(tip.text.replace(/\s+/g, ' ')))).toEqual([]);
		for (const route of ['/tips/', '/commands/']) {
			await page.goto(new URL(route, baseURL).href);
			await expect(page.getByText(/JavaScript/)).toBeVisible();
			await expect(page.getByRole('searchbox')).toBeHidden();
			for (const control of await page.locator('main').locator('[role="combobox"], button:not([data-slot="accordion-trigger"])').all()) await expect(control).toBeHidden();
		}
		await expect(page.locator('[data-command]').first()).toBeVisible();
		await expect(page.locator('[data-slot="accordion-trigger-icon"]').first()).toBeHidden();
		await expect(page.locator('.command-reference-link').first()).toBeVisible();
	} finally { await context.close(); }
});

test('the chevron turns, the panel fades, and reduced motion stops both', async ({ page }) => {
	const openRow = async () => {
		await page.goto('/commands/');
		await waitForSearchIsland(page);
		await trigger(page, 'fbr').click();
		await expect(page.locator('[data-command="fbr"] [data-slot="accordion-content"]')).toBeAttached();
		// Before the URL has the row, the next visit is a reload of the same address, which keeps the row open.
		await expect(page).toHaveURL(/command=/);
		return page.locator('[data-command="fbr"]').evaluate((row) => {
			const icon = getComputedStyle(row.querySelector('[data-slot="accordion-trigger-icon"]')!);
			const panel = getComputedStyle(row.querySelector('[data-slot="accordion-content"] > div')!);
			return { turn: icon.rotate, turnTime: Number.parseFloat(icon.transitionDuration), fade: panel.animationName, fadeTime: Number.parseFloat(panel.animationDuration) };
		});
	};
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	const motion = await openRow();
	expect(motion).toEqual({ turn: expect.any(String), turnTime: 0.2, fade: 'enter', fadeTime: 0.16 });
	await expect.poll(() => trigger(page, 'fbr').locator('[data-slot="accordion-trigger-icon"]').evaluate((icon) => getComputedStyle(icon).rotate)).toBe('180deg');
	await expect(trigger(page, 'fbr').locator('svg[data-slot="accordion-trigger-icon"]')).toHaveCount(1);

	await page.emulateMedia({ reducedMotion: 'reduce' });
	const reduced = await openRow();
	expect(reduced.turnTime).toBeLessThan(0.001);
	expect(reduced.fade === 'none' || reduced.fadeTime < 0.001).toBe(true);
});
