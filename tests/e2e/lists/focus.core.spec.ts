import { expect, test, type Page } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

const row = (page: Page, name: string) => page.locator(`[data-command="${name}"]`);

test('focus goes to the search field when a filter chip is removed', async ({ page }) => {
	await page.goto('/commands/?q=git&type=function&cat=git');
	await waitForSearchIsland(page);
	for (const name of [/^Category: .*, remove filter$/, /^Type: .*, remove filter$/, /^Search: .*, remove filter$/]) {
		await page.getByRole('button', { name }).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('button', { name })).toHaveCount(0);
		await expect(page.getByRole('searchbox')).toBeFocused();
	}
});

test('Escape in an open row closes it and moves focus to the row', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aextract');
	const trigger = row(page, 'extract').locator('[data-slot="accordion-trigger"]');
	await expect(trigger).toBeFocused();
	const content = row(page, 'extract').locator('[data-slot="accordion-content"]');
	await content.getByRole('button').first().focus();
	await page.keyboard.press('Escape');
	await expect(content).toHaveCount(0);
	await expect(trigger).toBeFocused();
});

test('Escape closes an open menu and does not close the open row', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aextract');
	await expect(row(page, 'extract').locator('[data-slot="accordion-trigger"]')).toBeFocused();
	await page.getByRole('combobox', { name: /by category/ }).click();
	await expect(page.getByRole('option').first()).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('option')).toHaveCount(0);
	await expect(row(page, 'extract').locator('[data-slot="accordion-content"]')).toBeVisible();
});

for (const [route, rows] of [
	['/commands/', '[data-command] [data-slot="accordion-trigger"]'],
	['/tips/', '[role="listitem"][tabindex]'],
]) {
	test(`j and k operate only in the list of ${route}, and the arrow key enters it from the field`, async ({ page }) => {
		await page.goto(route);
		await waitForSearchIsland(page);
		const focused = () => page.locator(rows).evaluateAll((elements) => elements.indexOf(document.activeElement as HTMLElement));
		await page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await page.keyboard.press('j');
		await page.keyboard.press('k');
		expect(await focused()).toBe(-1);
		expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
		await page.getByRole('combobox', { name: /by category/ }).focus();
		await page.keyboard.press('j');
		expect(await focused()).toBe(-1);

		await page.getByRole('searchbox').focus();
		await page.keyboard.press('ArrowDown');
		await expect.poll(focused).toBe(0);
		await page.keyboard.press('j');
		await expect.poll(focused).toBe(1);
		await page.keyboard.press('k');
		await expect.poll(focused).toBe(0);
	});

	test(`the focused row of ${route} stays visible while a user holds j`, async ({ page }) => {
		await page.goto(route);
		await waitForSearchIsland(page);
		await page.keyboard.press('ArrowDown');
		// Each more "down" without an "up" is a repeated key.
		for (let press = 0; press < 18; press += 1) await page.keyboard.down('j');
		const box = await page.evaluate(() => {
			const { top, bottom } = document.activeElement!.getBoundingClientRect();
			return { top, bottom, height: innerHeight, header: document.querySelector('[data-site-header]')!.getBoundingClientRect().bottom };
		});
		await page.keyboard.up('j');
		await expect.poll(() => page.locator(rows).evaluateAll((elements) => elements.indexOf(document.activeElement as HTMLElement))).toBe(18);
		expect(box.top).toBeGreaterThanOrEqual(box.header);
		expect(box.bottom).toBeLessThanOrEqual(box.height + 1);
	});

	test(`the number of results on ${route} speaks after the user stops`, async ({ page }) => {
		await page.goto(route);
		await waitForSearchIsland(page);
		const status = page.locator('main [role="status"]').first();
		const before = await status.textContent();
		await page.getByRole('searchbox').pressSequentially('fbr', { delay: 50 });
		expect(await status.textContent()).toBe(before);
		const shown = page.locator('[data-list-results]').first();
		await expect(status).toHaveText(await shown.innerText());
		await expect(shown).not.toHaveAttribute('aria-live', /.*/);
	});
}
