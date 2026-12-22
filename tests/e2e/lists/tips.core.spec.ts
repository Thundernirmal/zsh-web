import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('tips lead to static command documentation', async ({ page }) => {
	await page.goto('/tips/?q=croot');
	// Wait for the visible island to restore the query before its rows replace
	// the initial static catalogue, so navigation tests the hydrated link.
	await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('croot');
	const link = page.getByRole('link', { name: 'croot', exact: true });
	await expect(link).toHaveAttribute('href', '/commands/croot/');
	await link.click();
	await expect(page.getByRole('heading', { name: 'croot', level: 1 })).toBeVisible();
});

test('tip source badges never repeat the category or the linked command', async ({ page }) => {
	await page.goto('/tips/?q=croot');
	const croot = page.getByRole('listitem').filter({ hasText: 'Run croot to go to the root' });
	await expect(croot.locator('[data-category="git"]')).toHaveText('Git');
	await expect(croot.locator('[data-slot="badge"]')).toHaveCount(1);

	await page.goto(`/tips/?q=${encodeURIComponent('npkg search ripgrep')}`);
	const npkg = page.getByRole('listitem').filter({ hasText: 'to search nixpkgs' });
	await expect(npkg.getByRole('link', { name: 'npkg' })).toBeVisible();
	await expect(npkg.locator('[data-slot="badge"]', { hasText: /^Npkg$/ })).toHaveCount(0);

	// Informative sources remain.
	await page.goto(`/tips/?q=${encodeURIComponent('detailed list')}`);
	await expect(page.getByRole('listitem').first().locator('[data-slot="badge"]', { hasText: /^Core$/ })).toBeVisible();
});

test('tip search matches separate words in any order, like command search', async ({ page }) => {
	await page.goto(`/tips/?q=${encodeURIComponent('branch git')}`);
	await expect(page.getByRole('listitem').filter({ hasText: 'Run fbr to select a branch' })).toBeVisible();
	await page.goto(`/tips/?q=${encodeURIComponent('git branch')}`);
	await expect(page.getByRole('listitem').filter({ hasText: 'Run fbr to select a branch' })).toBeVisible();
});

test('showing more tips moves focus to the first newly revealed tip', async ({ page }) => {
	await page.goto('/tips/');
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	const tips = page.getByRole('listitem');
	await expect(tips).toHaveCount(24);
	await waitForSearchIsland(page);
	const showMore = page.getByRole('button', { name: /^Show 24 more tips$/ });
	await showMore.focus();
	await page.keyboard.press('Enter');
	await expect(tips).toHaveCount(48);
	await expect(tips.nth(24)).toBeFocused();
	await expect(tips.nth(24)).toBeInViewport();
});

test('tips show runnable commands as code and copy only concrete invocations', async ({ page }) => {
	await page.addInitScript(() => {
		const writes: string[] = [];
		Object.defineProperty(window, '__clipboardWrites', { value: writes });
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { writes.push(text); } } });
	});
	await page.goto(`/tips/?q=${encodeURIComponent('npkg search ripgrep')}`);
	const tip = page.getByRole('listitem').filter({ hasText: 'to search nixpkgs' });
	await expect(tip.locator('code')).toHaveText('npkg search ripgrep');
	await expect(tip.locator('code').getByRole('link', { name: 'npkg', exact: true })).toHaveAttribute('href', '/commands/npkg/');
	await tip.getByRole('button', { name: 'Copy command: npkg search ripgrep' }).click();
	await expect.poll(() => page.evaluate(() => (window as unknown as { __clipboardWrites: string[] }).__clipboardWrites)).toEqual(['npkg search ripgrep']);

	// Placeholder syntax is shown as code but is not offered for copying.
	await page.goto(`/tips/?q=${encodeURIComponent('see the largest files')}`);
	const bigfiles = page.getByRole('listitem').filter({ hasText: 'see the largest files' });
	await expect(bigfiles.locator('code')).toHaveText('bigfiles [path] [count]');
	await expect(bigfiles.getByRole('button', { name: /^Copy/ })).toHaveCount(0);

	// Incomplete invocations (missing a required pattern, or a capitalised placeholder) are not copyable.
	for (const [query, example] of [['include .git and ignored files', 'ff --no-ignore'], ['include hidden and ignored files', 'ft --hidden --no-ignore'], ['extract the files into DIR', 'extract --destination DIR archive.tar.gz']]) {
		await page.goto(`/tips/?q=${encodeURIComponent(query)}`);
		const tip = page.getByRole('listitem').filter({ hasText: query });
		await expect(tip.locator('code')).toHaveText(example);
		await expect(tip.getByRole('button', { name: /^Copy/ })).toHaveCount(0);
	}
});

test('tip copy buttons are omitted without JavaScript', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto(new URL('/tips/', baseURL).href);
		await expect(page.locator('main code').first()).toBeVisible();
		await expect(page.getByRole('button', { name: /^Copy command/ })).toHaveCount(0);
	} finally { await context.close(); }
});

test('command links in tips are protected from machine translation', async ({ page }) => {
	await page.goto('/tips/');
	const links = page.locator('[role="listitem"] a[href^="/commands/"]');
	await expect(links.first()).toBeVisible();
	expect(await links.evaluateAll((elements) => elements.filter((element) => !element.closest('[translate="no"]')).map((element) => element.textContent))).toEqual([]);
});
