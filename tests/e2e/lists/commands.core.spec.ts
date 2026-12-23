import { expect, test } from '@playwright/test';
import { categoryLabels } from '../../../src/lib/categories';
import { waitForSearchIsland } from '../helpers';

test('command search, filters, expanded state, and history remain URL synchronized', async ({ page }) => {
	await page.goto('/commands/');
	await expect(page.getByRole('heading', { name: 'Command Reference', level: 1 })).toBeVisible();
	await waitForSearchIsland(page);
	await page.getByRole('searchbox').fill('upkg');
	await expect(page).toHaveURL(/q=upkg/);
	// Wider screens use the type buttons; phones use the equivalent select.
	if ((page.viewportSize()?.width ?? 0) >= 640) {
		await page.getByRole('button', { name: /^Functions \d/ }).click();
	} else {
		await page.getByRole('combobox', { name: 'Filter commands by type' }).click();
		await page.getByRole('option', { name: /^Functions \(/ }).click();
	}
	await expect(page).toHaveURL(/type=function/);
	await page.locator('[data-command="upkg"] [data-slot="accordion-trigger"]').click();
	await expect(page).toHaveURL(/command=function%3Aupkg/);
	await page.reload();
	await expect(page.locator('[data-command="upkg"] [data-slot="accordion-content"]')).toBeVisible();
});

test('filter-removal chips are real buttons keyboard users can activate', async ({ page }) => {
	await page.goto('/commands/?q=git&type=function&cat=git');
	const queryChip = page.getByRole('button', { name: 'Search: “git”, remove filter' });
	const typeChip = page.getByRole('button', { name: 'Type: Functions, remove filter' });
	const categoryChip = page.getByRole('button', { name: `Category: ${categoryLabels.git}, remove filter` });
	// Visibility implies the island hydrated; the chips are React-rendered.
	await expect(queryChip).toBeVisible();
	await expect(typeChip).toBeVisible();
	await expect(categoryChip).toBeVisible();
	// Chips and Reset all share one touch-target size on phones.
	if ((page.viewportSize()?.width ?? 0) < 640) {
		for (const control of [queryChip, typeChip, categoryChip, page.getByRole('button', { name: 'Reset all', exact: true })]) {
			expect((await control.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
	}

	await categoryChip.focus();
	await page.keyboard.press('Enter');
	await expect(categoryChip).toBeHidden();
	await typeChip.focus();
	await page.keyboard.press('Enter');
	await expect(typeChip).toBeHidden();
	await queryChip.focus();
	await page.keyboard.press('Enter');
	await expect(queryChip).toBeHidden();

	await expect.poll(() => page.url()).toMatch(/\/commands\/?$/);
});

for (const name of ['bcat', 'ztheme']) {
	test(`direct links land on ${name} and focus its trigger`, async ({ page }) => {
		const kind = name === 'bcat' ? 'alias' : 'function';
		await page.goto(`/commands/?command=${kind}%3A${name}`);
		const trigger = page.locator(`[data-command="${name}"] [data-slot="accordion-trigger"]`);
		await expect(trigger).toBeFocused();
		await expect.poll(() => trigger.evaluate((element) => {
			const top = element.getBoundingClientRect().top;
			return top >= 0 && top < window.innerHeight;
		})).toBe(true);
	});
}

test('search matches separate tokens and ranks exact command names first', async ({ page }) => {
	await page.goto('/commands/?q=upkg');
	await expect.poll(() => page.locator('[data-command]').count()).toBe(2);
	await expect(page.locator('[data-command]').first()).toHaveAttribute('data-command', 'upkg');
	await page.getByRole('searchbox').fill('upgrade managers');
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});

test('collapsed command rows keep static reference links inline', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/commands/');
	const command = page.locator('[data-command="upkg"]');
	const trigger = command.locator('[data-slot="accordion-trigger"]');
	const commandName = trigger.locator('span[translate="no"]').first();
	const chevron = trigger.locator('[data-slot="accordion-trigger-icon"]:visible');
	const reference = command.getByRole('link', { name: 'Details for upkg', exact: true });
	await expect(reference).toHaveAttribute('href', '/commands/upkg/');
	await expect(reference).toHaveCSS('border-top-style', 'solid');
	await expect(reference).toHaveText('Details');
	await expect(reference).not.toHaveAttribute('target', /.+/);
	const layout = await Promise.all([command.boundingBox(), trigger.boundingBox(), commandName.boundingBox(), chevron.boundingBox(), reference.boundingBox()]);
	const [commandBox, triggerBox, commandNameBox, chevronBox, referenceBox] = layout;
	expect(commandBox).not.toBeNull();
	expect(triggerBox).not.toBeNull();
	expect(commandNameBox).not.toBeNull();
	expect(chevronBox).not.toBeNull();
	expect(referenceBox).not.toBeNull();
	expect(commandBox?.height ?? Infinity).toBeLessThanOrEqual(88);
	expect(referenceBox?.y ?? -1).toBeGreaterThanOrEqual(triggerBox?.y ?? 0);
	expect((referenceBox?.y ?? Infinity) + (referenceBox?.height ?? 0)).toBeLessThanOrEqual(
		(triggerBox?.y ?? 0) + (triggerBox?.height ?? 0),
	);
	expect(Math.abs(
		(referenceBox?.y ?? 0) + (referenceBox?.height ?? 0) / 2
		- ((chevronBox?.y ?? 0) + (chevronBox?.height ?? 0) / 2),
	)).toBeLessThanOrEqual(2);
	expect(Math.abs(
		(referenceBox?.y ?? 0) + (referenceBox?.height ?? 0) / 2
		- ((commandNameBox?.y ?? 0) + (commandNameBox?.height ?? 0) / 2),
	)).toBeLessThanOrEqual(2);

	await page.setViewportSize({ width: 390, height: 844 });
	await page.reload();
	await expect(reference).toHaveText('Details');
	const mobileLayout = await Promise.all([command.boundingBox(), trigger.boundingBox(), commandName.boundingBox(), chevron.boundingBox(), reference.boundingBox()]);
	const [mobileCommandBox, mobileTriggerBox, mobileCommandNameBox, mobileChevronBox, mobileReferenceBox] = mobileLayout;
	expect(mobileCommandBox?.height ?? Infinity).toBeLessThanOrEqual(140);
	expect(mobileReferenceBox?.width ?? 0).toBeGreaterThanOrEqual(44);
	expect(mobileReferenceBox?.height ?? 0).toBeGreaterThanOrEqual(44);
	expect(mobileReferenceBox?.y ?? -1).toBeGreaterThanOrEqual(mobileTriggerBox?.y ?? 0);
	expect((mobileReferenceBox?.y ?? Infinity) + (mobileReferenceBox?.height ?? 0)).toBeLessThanOrEqual(
		(mobileTriggerBox?.y ?? 0) + (mobileTriggerBox?.height ?? 0),
	);
	expect(Math.abs(
		(mobileReferenceBox?.y ?? 0) + (mobileReferenceBox?.height ?? 0) / 2
		- ((mobileChevronBox?.y ?? 0) + (mobileChevronBox?.height ?? 0) / 2),
	)).toBeLessThanOrEqual(2);
	expect(Math.abs(
		(mobileReferenceBox?.y ?? 0) + (mobileReferenceBox?.height ?? 0) / 2
		- ((mobileCommandNameBox?.y ?? 0) + (mobileCommandNameBox?.height ?? 0) / 2),
	)).toBeLessThanOrEqual(2);
});

test('empty command searches suggest a typo-corrected query', async ({ page }) => {
	await page.goto('/commands/?q=upgarde%20packges');
	// The island reads ?q= only once hydrated; until then the static page lists every command.
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue('upgarde packges');
	await expect(page.getByRole('heading', { name: 'No command matches' })).toBeVisible();
	const suggestion = page.getByRole('button', { name: '“upgrade packages”' });
	await expect(suggestion).toBeVisible();
	await suggestion.click();
	await expect(page.getByRole('searchbox')).toHaveValue('upgrade packages');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await expect(page).toHaveURL(/q=upgrade\+packages|q=upgrade%20packages/);
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();

	// Unrelated input gets no suggestion, only the clear action.
	await page.goto('/commands/?q=zxqvw');
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue('zxqvw');
	await expect(page.getByRole('heading', { name: 'No command matches' })).toBeVisible();
	await expect(page.getByText(/Did you mean/)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Clear the search' })).toBeVisible();
});

test('option matches are reported as Options and index what is displayed', async ({ page }) => {
	await page.goto(`/commands/?q=${encodeURIComponent('Use only these manager IDs')}`);
	const upkg = page.locator('[data-command="upkg"]');
	await expect(upkg.getByText('Match: Options', { exact: true })).toBeVisible();
	await expect(upkg.getByText(/Match: .*Notes/)).toHaveCount(0);
	// The registry's "Flag:" prefix is not displayed, so it is not searchable either.
	await page.goto(`/commands/?q=${encodeURIComponent('Flag: --only')}`);
	await expect(page.getByRole('heading', { name: 'No command matches' })).toBeVisible();
	await page.goto(`/commands/?q=${encodeURIComponent('--only <list>')}`);
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});
