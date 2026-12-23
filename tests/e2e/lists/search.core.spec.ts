import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import { categoryLabels } from '../../../src/lib/categories';
import { searchableText, suggestQuery } from '../../../src/lib/command-search';
import { matchesQuery, searchTerms } from '../../../src/lib/search-terms';
import type { ShellCommand } from '../../../src/lib/shell-docs';
import { waitForSearchIsland } from '../helpers';

const commands = JSON.parse(fs.readFileSync('src/data/commands.json', 'utf8')) as ShellCommand[];
const texts = commands.map(searchableText);

const names = (page: Page) => page.locator('[data-command]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-command')!));

async function search(page: Page, route: string, query: string) {
	await page.goto(`${route}?q=${encodeURIComponent(query)}`);
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue(query);
}

test('the results start with names, then descriptions, then other data', async ({ page }) => {
	await search(page, '/commands/', 'port');
	expect((await names(page))[0]).toBe('ports');
	await search(page, '/commands/', 'install');
	const install = await names(page);
	expect([...install].sort()).toEqual(commands.filter((command) => matchesQuery(searchableText(command), 'install')).map((command) => command.name).sort());
	expect(install).toContain('bigfiles');
	expect(install.indexOf('npkg')).toBeLessThan(install.indexOf('bigfiles'));
	await search(page, '/commands/', 'path');
	expect((await names(page))[0]).toBe('path');
});

for (const [phrase, name] of [
	['switch branch', 'fbr'],
	['go back', '-'],
	['password', 'cgm'],
	['port 3000', 'ports'],
	['uninstall', 'npkg-remove'],
	['npkg rm', 'npkg-remove'],
	['npkg delete', 'npkg-remove'],
	['npkg install', 'npkg'],
	['npkg i', 'npkg'],
	['npkg update', 'npkg'],
	['npkg ls', 'npkg'],
	['untar', 'extract'],
	['large files', 'bigfiles'],
]) {
	test(`"${phrase}" finds ${name}`, async ({ page }) => {
		await search(page, '/commands/', phrase);
		expect((await names(page))[0]).toBe(name);
		// The number agrees with the list.
		await expect(page.getByText(new RegExp(`^${(await names(page)).length} results?$`)).first()).toBeVisible();
	});
}

test('synonyms add no results to a query that has its own results, and no suggestion is an opposite', () => {
	expect(searchTerms('install', texts)).toEqual([['install']]);
	expect(searchTerms('switch branch', texts)[0]).toContain('select');
	expect(suggestQuery('uninstall', ['install packages'])).toBeUndefined();
	expect(suggestQuery('install', ['uninstall packages'])).toBeUndefined();
	expect(suggestQuery('upgarde', ['upgrade packages'])).toBe('upgrade');
});

test('an empty command search links to the same search in the Guide and the tips', async ({ page }) => {
	await search(page, '/commands/', 'zxqvw & co');
	const main = page.getByRole('main');
	await expect(main.getByRole('link', { name: /Guide/ })).toHaveAttribute('href', '/docs/?q=zxqvw%20%26%20co');
	await expect(main.getByRole('link', { name: /tips/i })).toHaveAttribute('href', '/tips/?q=zxqvw%20%26%20co');
	await main.getByRole('link', { name: /tips/i }).click();
	await expect(page).toHaveURL(/\/tips\/\?q=/);
	await expect(page.getByRole('searchbox')).toHaveValue('zxqvw & co');
});

test('the tips say which category hides the matches, and can search all categories', async ({ page }) => {
	await page.goto('/tips/?q=upkg&cat=security');
	await waitForSearchIsland(page);
	const main = page.getByRole('main');
	await expect(main.getByRole('listitem')).toHaveCount(0);
	const empty = main.locator('[data-slot="empty"]');
	await expect(empty).toContainText(categoryLabels.security);
	const hidden = Number((await empty.innerText()).match(/(\d+) tips/)?.[1]);
	expect(hidden).toBeGreaterThan(1);
	await empty.getByRole('button', { name: 'Search all categories' }).click();
	await expect(main.getByRole('listitem')).toHaveCount(hidden);
	await expect(page.getByRole('searchbox')).toHaveValue('upkg');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await expect(page).toHaveURL((url) => url.searchParams.get('q') === 'upkg' && !url.searchParams.has('cat'));
});

test('each word of a search has a highlight', async ({ page }) => {
	await search(page, '/commands/', 'undo commit');
	const marks = await page.locator('[data-command="gun"] h2 mark').allInnerTexts();
	expect(marks.map((mark) => mark.toLowerCase())).toEqual(['undo', 'commit']);
});

test('a long word does not make the page wider', async ({ page }) => {
	const word = `https://example.com/${'a'.repeat(48)}`;
	for (const width of [412, 320]) {
		await page.setViewportSize({ width, height: 800 });
		for (const route of ['/commands/', '/tips/']) {
			await search(page, route, word);
			await expect(page.locator('[data-slot="empty"]')).toBeVisible();
			expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${route} at ${width}px`).toBeLessThanOrEqual(0);
		}
	}
});

test('a word that is also a property of each JavaScript object is only text', async ({ page }) => {
	for (const route of ['/commands/', '/tips/']) {
		await page.goto(`${route}?type=constructor&cat=constructor`);
		await waitForSearchIsland(page);
		const search = page.getByRole('searchbox');
		for (const query of ['constructor', '__proto__', 'toString']) {
			await search.fill(query);
			await expect(page.locator('[data-search-page]'), `${route} ${query}`).toContainText(`“${query}”`);
		}
		await search.fill('croot');
		await expect(page.locator('[data-search-page]').getByText('croot').first()).toBeVisible();
	}
});
