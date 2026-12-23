import { expect, test, type Locator, type Page } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

// These projects have a touch screen: `(pointer: coarse)` applies at each width.
const row = (page: Page, name: string) => page.locator(`[data-command="${name}"]`);

async function expectTouchTarget(control: Locator, name: string) {
	await expect(control, name).toBeVisible();
	// The layout height, because a menu that opens has a smaller scale for a moment.
	expect(await control.evaluate((element) => (element as HTMLElement).offsetHeight), name).toBeGreaterThanOrEqual(44);
}

for (const [width, height] of [[844, 390], [320, 568]]) {
	test(`a touch on the first option selects it at ${width}x${height}`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		for (const route of ['/commands/', '/tips/']) {
			await page.goto(`${route}?cat=git`);
			await waitForSearchIsland(page);
			await page.getByRole('combobox', { name: /by category/ }).tap();
			const first = page.getByRole('option').first();
			await expect(first).toBeVisible();
			const header = (await page.locator('[data-site-header]').boundingBox())!;
			await expect.poll(async () => (await first.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
			await first.tap();
			await expect(page).toHaveURL((url) => url.pathname === route && !url.searchParams.has('cat'));
		}
	});
}

test('the list controls are touch targets on tablets', async ({ page }) => {
	for (const [width, height] of [[820, 1180], [1180, 820]]) {
		await page.setViewportSize({ width, height });
		await page.goto('/commands/?q=upkg&type=function&cat=packages');
		await waitForSearchIsland(page);
		await expect(page.getByRole('button', { name: 'Reset all' })).toBeVisible();
		const controls = page.locator('main').locator('button:visible, a.command-reference-link:visible, [role="combobox"]:visible');
		expect(await controls.count()).toBeGreaterThan(8);
		for (const control of await controls.all()) await expectTouchTarget(control, `${await control.innerText()} at ${width}px`);
		await page.getByRole('combobox', { name: /by category/ }).tap();
		for (const option of await page.getByRole('option').all()) await expectTouchTarget(option, `${await option.innerText()} at ${width}px`);
		await page.goto('/commands/?q=upgarde');
		await expectTouchTarget(page.getByRole('button', { name: /upgrade/ }).last(), `suggestion at ${width}px`);
		await page.goto('/tips/?cat=git');
		await waitForSearchIsland(page);
		await expectTouchTarget(page.getByRole('combobox', { name: /by category/ }), `tip category at ${width}px`);
	}
});

test('the first result is visible above a phone keyboard', async ({ page }) => {
	// The keyboard leaves approximately this height on a phone of 390x844.
	await page.setViewportSize({ width: 390, height: 330 });
	for (const [route, list] of [['/commands/', '[data-command]'], ['/tips/', '[role="listitem"]']]) {
		await page.goto(route);
		await waitForSearchIsland(page);
		await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); window.scrollTo({ top: 0, behavior: 'instant' }); });
		const search = page.getByRole('searchbox');
		await search.tap();
		await search.pressSequentially('fbr');
		await expect(page).toHaveURL(/q=fbr/);
		const first = page.locator(list).first();
		await expect(first).toContainText('fbr');
		await expect.poll(async () => {
			const box = (await first.boundingBox())!;
			return box.y + Math.min(box.height, 44);
		}, route).toBeLessThanOrEqual(330);
		const header = (await page.locator('[data-site-header]').boundingBox())!;
		expect((await search.boundingBox())!.y, route).toBeGreaterThanOrEqual(header.y + header.height);
	}
});

test('the category menu shows complete labels on a phone', async ({ page }) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 800 });
		for (const route of ['/commands/', '/tips/']) {
			await page.goto(route);
			await waitForSearchIsland(page);
			await page.getByRole('combobox', { name: /by category/ }).tap();
			const menu = page.locator('[data-slot="select-content"]');
			await expect(menu).toBeVisible();
			await expect(menu.getByRole('option').first()).toBeVisible();
			expect(await menu.evaluate((element) => element.scrollWidth - element.clientWidth), `${route} at ${width}px`).toBeLessThanOrEqual(0);
			const box = (await menu.boundingBox())!;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width);
			await page.keyboard.press('Escape');
		}
	}
});

test('a name does not keep the hover color after a touch', async ({ page }) => {
	await page.goto('/commands/');
	await waitForSearchIsland(page);
	await row(page, 'fbr').locator('[data-slot="accordion-trigger"]').tap();
	await expect(row(page, 'fbr').locator('[data-slot="accordion-content"]')).toBeVisible();
	const color = (name: string) => row(page, name).locator('.command-row-name').evaluate((element) => getComputedStyle(element).color);
	expect(await color('fbr')).toBe(await color('ff'));
});

test('a long list of matched data does not make the page wider at 200%', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/commands/?q=port&type=action');
	await waitForSearchIsland(page);
	await expect(page.getByText(/^Match: .+, /).first()).toBeVisible();
	await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the chevron and the Details link do not overlap with text at 200%', async ({ page }) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/commands/');
		await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
		for (const name of ['fbr', 'fanprofile', 'npkg-remove']) {
			const chevron = (await row(page, name).locator('[data-slot="accordion-trigger-icon"]:visible').boundingBox())!;
			const details = (await row(page, name).locator('.command-reference-link').boundingBox())!;
			const text = (await row(page, name).locator('.command-row-name').boundingBox())!;
			expect(chevron.x + chevron.width, `${name} at ${width}px`).toBeLessThanOrEqual(details.x);
			expect(text.x + text.width, `${name} at ${width}px`).toBeLessThanOrEqual(chevron.x);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
	}
});
