import { expect, test } from '@playwright/test';
import { waitForDeepLinkedCommand, waitForSearchIsland } from '../helpers';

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
	const copyButton = upkg.locator('[data-slot="accordion-content"]').getByRole('button', { name: /^Copy/ }).first();
	await expect(copyButton).toBeVisible();
	const upkgIndex = await triggers.evaluateAll((elements) =>
		elements.findIndex((element) => element.closest('[data-command]')?.getAttribute('data-command') === 'upkg'));
	await copyButton.focus();
	const before = await page.evaluate(() => window.scrollY);
	await page.keyboard.press('ArrowDown');
	await expect(copyButton).toBeFocused();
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
