import { expect, test } from '@playwright/test';
import { waitForDeepLinkedCommand } from '../helpers';

test('Nix picker syntax remains a subcommand with its matching example', async ({ page }) => {
  await page.goto('/commands/?command=function%3Anpkg');
  const details = (await waitForDeepLinkedCommand(page, 'npkg')).locator('[data-slot="accordion-content"]');
  await expect(details).toBeVisible();
  const row = details.locator('[data-feature-row], tbody tr').filter({ hasText: 'find [--] [query ...]' }).filter({ visible: true });
  await expect(row).toHaveCount(1);
  await expect(row.locator('dt, th').filter({ visible: true })).toHaveText('find [--] [query ...]');
  await expect(row.getByText('npkg find nvim', { exact: true })).toBeVisible();
  await page.locator('[data-command="npkg"] a[href="/commands/npkg/"]').click();
  await expect(page.getByRole('heading', { name: 'npkg', level: 1 })).toBeVisible();
  await expect(page.locator('[data-feature-row], tbody tr').filter({ hasText: 'find [--] [query ...]' }).filter({ visible: true }).getByText('npkg find nvim', { exact: true })).toBeVisible();
});

test('rewritten shell actions expose their own syntax and parent source', async ({ page }) => {
	await page.goto('/commands/?type=action');
	await expect.poll(() => page.locator('[data-command="upkg"]').count()).toBe(0);
	const action = page.locator('[data-command="upkg-plan"]');
	await action.locator('[data-slot="accordion-trigger"]').click();
	await expect(action.getByText('upkg plan [--only <list>]', { exact: true })).toBeVisible();
	await expect(action.getByRole('button', { name: 'Copy example: upkg plan', exact: true })).toBeVisible();
});

test('full command reference works with JavaScript disabled', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/commands/');
	await page.locator('[data-command="upkg"] a[href="/commands/upkg/"]').click();
	// A copy button has no effect without JavaScript.
	for (const control of await page.locator('[data-copy-control]').all()) await expect(control).toBeHidden();
	await expect(page).toHaveURL(/\/commands\/upkg\/$/);
	await expect(page.getByRole('heading', { level: 1, name: 'upkg' })).toBeVisible();
	await expect(page.getByText('upkg [command] [args] [flags]', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Notes', exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'lib/functions-upkg.zsh (opens in a new tab)', exact: true })).toHaveAttribute('href', /\/blob\/[a-f0-9]{40}\/lib\/functions-upkg.zsh$/);
	await context.close();
});

test('mixed commands show one command-level mutation caution and concise subcommand synonyms', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-command-caution]')).toHaveCount(1);
	await expect(command.locator('[data-example-caution]')).toHaveCount(0);
	await expect(command.locator('[data-command-caution]')).toContainText('Add --dry-run to see the changes first.');
	await expect(command.getByText('Also known as: check, list', { exact: true }).filter({ visible: true })).toHaveCount(1);
});

test('reference text reflows at 200% sizing and a 320px viewport', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/commands/upkg/');
	await page.addStyleTag({ content: 'html { font-size: 200%; }' });
	await expect(page.getByRole('heading', { level: 1, name: 'upkg' })).toBeVisible();
	const widths = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
	expect(widths.content).toBeLessThanOrEqual(widths.viewport);
	await expect(page.locator('main').getByRole('link', { name: 'lib/functions-upkg.zsh (opens in a new tab)', exact: true })).toBeVisible();
});

test('command pages link to the guide sections that mention them', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const mentions = page.getByRole('region', { name: 'In the Guide' });
	await expect(mentions.getByRole('link', { name: 'Packages', exact: true })).toHaveAttribute('href', '/docs/packages/');
	const detection = mentions.getByRole('list', { name: 'Packages sections' }).getByRole('link', { name: 'Detection', exact: true });
	await expect(detection).toHaveAttribute('href', '/docs/packages/#detection');
	await detection.click();
	await expect(page).toHaveURL(/\/docs\/packages\/#detection$/);
	await expect(page.getByRole('heading', { name: 'Detection', level: 3 })).toBeInViewport();

	// Aliases that shadow system tools are never attributed, so no empty section renders.
	await page.goto('/commands/cat/');
	await expect(page.getByRole('region', { name: 'In the Guide' })).toHaveCount(0);
});

test('optional tools name executables exactly as typed', async ({ page }) => {
	await page.goto('/commands/zdoctor/');
	const main = page.locator('main');
	const tools = main.locator('dl > div', { has: page.getByText('Optional tools', { exact: true }) }).locator('dd');
	await expect(tools).toHaveAttribute('translate', 'no');
	const names = (await tools.innerText()).split(', ');
	for (const executable of ['secret-tool', 'gdbus', 'fzf']) expect(names.filter((name) => name === executable)).toHaveLength(1);
	await expect(main).not.toContainText('Secret Tool');
	await expect(main).not.toContainText(/\bRequires\b/);
});

test('command pages link their category and related commands', async ({ page }) => {
	await page.goto('/commands/zhelp/');
	const related = page.getByRole('region', { name: 'More Meta commands' });
	await expect(related.getByRole('listitem')).toHaveCount(8);
	await expect(related.getByRole('link', { name: /^zhelp\b/ })).toHaveCount(0);
	await related.getByRole('link', { name: /^tips\b/ }).click();
	await expect(page).toHaveURL(/\/commands\/tips\/$/);

	await page.goto('/commands/zhelp/');
	await page.getByRole('region', { name: 'More Meta commands' }).getByRole('link', { name: 'View all 12 Meta commands' }).click();
	await expect(page).toHaveURL(/\/commands\/\?cat=meta$/);
	await expect(page.locator('[data-command]')).toHaveCount(12);

	await page.goto('/commands/upkg/');
	await page.getByRole('link', { name: 'Packages: show all commands' }).click();
	await expect(page).toHaveURL(/\/commands\/\?cat=packages$/);
	await expect(page.locator('[data-command]')).toHaveCount(4);
});

test('featured examples go beyond the bare command name', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const featured = page.getByRole('region', { name: 'Try an example' });
	await expect(featured.locator('pre')).toHaveText('upkg search ripgrep');
	await expect(featured.getByRole('button', { name: 'Copy example: upkg search ripgrep', exact: true })).toBeVisible();

	// The syntax of zdoctor has placeholders, so its only example shows, with the copy button.
	await page.goto('/commands/zdoctor/');
	await expect(featured.locator('pre')).toHaveText('zdoctor');
	await expect(page.getByRole('button', { name: 'Copy example: zdoctor', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: /^Copy syntax/ })).toHaveCount(0);

	// A command whose syntax is its name skips the redundant block but keeps a copyable syntax.
	await page.goto('/commands/croot/');
	await expect(featured).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Syntax', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Copy syntax: croot', exact: true })).toBeVisible();
});

test('command pages show the featured example once, the type badge, and copy beside the code', async ({ page }) => {
	await page.goto('/commands/bcat/');
	const featured = page.getByRole('region', { name: 'Try an example' });
	await expect(featured.locator('pre')).toHaveText('bcat README.md');
	// The featured example is not repeated in the example list below it.
	await expect(page.locator('main pre').filter({ hasText: /^bcat README\.md$/ })).toHaveCount(1);
	await expect(page.locator('[data-command-badges]').getByText('Alias', { exact: true })).toBeVisible();
	await expect(page.locator('[data-command-badges]').getByRole('link', { name: 'Files: show all commands' })).toBeVisible();
	// Usage's copy button shares a row with the usage code, not with its heading.
	const usageCode = page.locator('main pre').filter({ hasText: /^bcat <file>$/ });
	const usageCopy = page.getByRole('button', { name: 'Copy usage: bcat <file>', exact: true });
	const [codeBox, copyBox] = [await usageCode.boundingBox(), await usageCopy.boundingBox()];
	const codeMiddle = (codeBox?.y ?? 0) + (codeBox?.height ?? 0) / 2;
	expect(codeMiddle).toBeGreaterThanOrEqual(copyBox?.y ?? Infinity);
	expect(codeMiddle).toBeLessThanOrEqual((copyBox?.y ?? 0) + (copyBox?.height ?? 0));
});

test('registry flag notes render as an options list', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const options = page.locator('[data-command-options]');
	await expect(options.locator('dt')).toHaveText(['--only <list>', '--skip <list>', '--sudo', '--dry-run', '--parallel', '-h, --help']);
	await expect(options.locator('dd').first()).toHaveText('Use only these manager IDs. Put commas between them');
	await expect(page.getByRole('heading', { name: 'Options', exact: true })).toBeVisible();
	await expect(page.getByText(/^Flag:/)).toHaveCount(0);
	await expect(page.getByText('upkg uses sudo only if you give --sudo')).toBeVisible();
});

test('syntax tokens wrap whole instead of breaking after their hyphens', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/commands/upkg/');
	const flag = page.locator('[data-feature-table] table pre span', { hasText: /^--only=apt,nix$/ });
	await expect(flag).toBeVisible();
	// One client rect means the token sits on a single line.
	expect(await flag.evaluate((element) => element.getClientRects().length)).toBe(1);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('a command page groups its name, description and requirements before the reference', async ({ page }) => {
	await page.goto('/commands/fbr/');
	const header = page.locator('main header');
	await expect(header.getByRole('heading', { name: 'fbr', level: 1 })).toBeVisible();
	await expect(header.locator('[data-command-badges]')).toBeVisible();
	await expect(header.locator('[data-command-metadata]')).toContainText('Availability');
	// Said once: the reference below starts with the example.
	await expect(page.locator('[data-command-metadata]')).toHaveCount(1);
	const [title, description] = [await header.locator('h1').boundingBox(), await header.locator('p').first().boundingBox()];
	expect(description?.x).toBeCloseTo(title?.x ?? 0, 0);
	expect((description?.y ?? Infinity) - ((title?.y ?? 0) + (title?.height ?? 0))).toBeLessThanOrEqual(16);
});

test('command names on a command page are protected from machine translation', async ({ page }) => {
	await page.goto('/commands/upkg/');
	await expect(page.getByRole('heading', { name: 'upkg', level: 1 })).toHaveAttribute('translate', 'no');
	const aliases = page.getByText(/^check, list$/);
	await expect(aliases.first()).toBeAttached();
	expect(await aliases.evaluateAll((elements) => elements.every((element) => element.closest('[translate="no"]')))).toBe(true);
});

test('an argument keeps its color when it contains a space', async ({ page }) => {
	const color = (text: string) => page.locator('main pre span:not(:has(span))', { hasText: text }).filter({ visible: true }).first()
		.evaluate((element) => getComputedStyle(element).color);
	await page.goto('/commands/npkg/');
	const argument = await color('[args]');
	expect(await color('[pkg ...]')).toBe(argument);
	expect(argument).not.toBe(await page.locator('main pre').first().evaluate((element) => getComputedStyle(element).color));

	// A long group wraps between its words. No option breaks after its hyphens.
	await page.goto('/commands/zwork/');
	expect(await color('[query')).toBe(argument);
	const option = page.locator('main pre span:not(:has(span))', { hasText: '--pick' }).first();
	expect(await option.evaluate((element) => element.getClientRects().length)).toBe(1);
});

test('optional tools share one row, and a caution has a warning color and icon', async ({ page }) => {
	await page.goto('/commands/extract/');
	const metadata = page.locator('[data-command-metadata]');
	await expect(metadata.getByText('Optional tools', { exact: true })).toHaveCount(1);
	await expect(metadata).toContainText('unzip, unrar, bunzip2');
	await expect(metadata).not.toContainText('if available');
	const caution = page.locator('[data-command-caution]');
	await expect(caution).toContainText('Use --keep to keep that input.');
	await expect(caution.locator('svg')).toHaveCount(1);
	const warning = await caution.locator('strong').evaluate((element) => getComputedStyle(element).color);
	expect(await caution.evaluate((element) => getComputedStyle(element).color)).not.toBe(warning);
	expect(await caution.evaluate((element) => getComputedStyle(element).borderLeftColor)).toBe(warning);
	// The warning is before the example and the syntax.
	const [warningBox, exampleBox] = [await caution.boundingBox(), await page.getByRole('region', { name: 'Try an example' }).boundingBox()];
	expect(warningBox!.y).toBeLessThan(exampleBox!.y);
});
