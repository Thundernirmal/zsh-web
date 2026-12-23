import { expect, test } from '@playwright/test';
import commands from '../../../src/data/commands.json' with { type: 'json' };
import { commandCaution } from '../../../src/lib/command-cautions';
import { commandHref, commandLabel, type ShellCommand } from '../../../src/lib/shell-docs';

// Contracts on the static pages of all commands. No browser engine changes them.
const all = commands as ShellCommand[];
const changing = all.filter(({ mutation }) => mutation === 'write' || mutation === 'mixed');

test('each command that changes something has its own caution', async ({ page }) => {
	expect(changing.map(({ name }) => name)).toContain('fbr');
	const missing = all.filter((command) => command.mutation !== 'read' && !commandCaution(command)).map(({ name }) => name);
	expect(missing, 'Add these commands to src/lib/command-cautions.ts').toEqual([]);

	const cautions = new Set<string>();
	for (const command of changing) {
		await page.goto(commandHref(command));
		const caution = page.locator('main [data-command-caution]');
		await expect(caution).toHaveCount(1);
		await expect(caution).toHaveText(/^Caution: /);
		cautions.add(await caution.innerText());
	}
	expect(cautions.size).toBe(changing.length);
});

test('a read-only command has no caution', async ({ page }) => {
	for (const command of all.filter(({ mutation }) => mutation === 'read')) expect(commandCaution(command), command.name).toBeUndefined();
	await page.goto('/commands/cgm-check/');
	await expect(page.locator('[data-command-caution]')).toHaveCount(0);
});

test('each command page has a unique title and description that give the type', async ({ page }) => {
	const types: Record<string, string> = { alias: 'Zsh alias', function: 'Zsh function', global_alias: 'Zsh global alias', action: 'Zsh subcommand' };
	const titles = new Set<string>();
	const descriptions = new Set<string>();
	for (const command of all) {
		await page.goto(commandHref(command));
		await expect(page).toHaveTitle(`${commandLabel(command)}: ${types[command.type]} | Nirmal's Shell`);
		const description = await page.locator('meta[name="description"]').getAttribute('content');
		expect(description).toContain(types[command.type]);
		expect(description).toContain(command.description!);
		expect(description).toContain(command.type.includes('alias') ? command.command! : command.usage!);
		titles.add(await page.title());
		descriptions.add(description!);
	}
	expect(titles.size).toBe(all.length);
	expect(descriptions.size).toBe(all.length);
});

test('the page of a subcommand shows the command that a user can type', async ({ page }) => {
	await page.goto('/commands/cgm-check/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('cgm check');
	await expect(page.locator('[data-command-badges]').getByText('Subcommand', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Copy link to cgm check', exact: true })).toBeVisible();
	await page.goto('/commands/cgm/');
	await expect(page.locator('[data-related-commands] a[href="/commands/cgm-check/"] [translate="no"]')).toHaveText('cgm check');
});

test('each global alias links to the Guide section that tells how to enable it', async ({ page }) => {
	const globals = all.filter(({ type }) => type === 'global_alias');
	expect(globals).toHaveLength(7);
	for (const command of globals) {
		await page.goto(commandHref(command));
		await expect(page.locator('[data-guide-mentions] a[href="/docs/shell-basics/#global-aliases"]')).toHaveCount(1);
	}
	await page.locator('[data-guide-mentions] a[href="/docs/shell-basics/#global-aliases"]').click();
	await expect(page.locator('#global-aliases')).toBeInViewport();
});

test('each command is in the related list of a different command', async ({ request }) => {
	const linked = new Set<string>();
	for (const command of all) {
		const html = await (await request.get(commandHref(command))).text();
		const list = /<ul[^>]*data-related-commands[^>]*>(.*?)<\/ul>/s.exec(html)?.[1] ?? '';
		const links = [...list.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
		expect(links).not.toContain(commandHref(command));
		for (const href of links) linked.add(href);
	}
	expect(all.map(commandHref).filter((href) => !linked.has(href))).toEqual([]);
});

test('each copy button names the text beside it, and no two names are the same', async ({ page }) => {
	for (const command of all) {
		await page.goto(commandHref(command));
		const rows = await page.locator('main pre + span button').filter({ visible: true }).evaluateAll((buttons) =>
			buttons.map((button) => ({ name: button.getAttribute('aria-label') ?? '', code: button.closest('span')?.previousElementSibling?.textContent ?? '' })));
		expect(rows.length, command.name).toBeGreaterThan(0);
		for (const { name, code } of rows) expect(name.replace(/^Copy (?:example|syntax|usage|expansion): /, '')).toBe(code);
		expect(new Set(rows.map(({ name }) => name)).size, command.name).toBe(rows.length);
	}
});
