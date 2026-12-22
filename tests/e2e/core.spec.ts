import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { waitForDeepLinkedCommand, waitForSearchIsland } from './helpers';

test('Nix picker syntax remains a subcommand with its matching example', async ({ page }) => {
  await page.goto('/commands/?command=function%3Anpkg');
  const details = (await waitForDeepLinkedCommand(page, 'npkg')).locator('[data-slot="accordion-content"]');
  await expect(details).toBeVisible();
  const row = details.locator('[data-feature-row], tbody tr').filter({ hasText: 'find [--] [query ...]' }).filter({ visible: true });
  await expect(row).toHaveCount(1);
  await expect(row.locator('dt, th').filter({ visible: true })).toHaveText('find [--] [query ...]');
  await expect(row.getByText('npkg find nvim', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'npkg details', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'npkg', level: 1 })).toBeVisible();
  await expect(page.locator('[data-feature-row], tbody tr').filter({ hasText: 'find [--] [query ...]' }).filter({ visible: true }).getByText('npkg find nvim', { exact: true })).toBeVisible();
});

test('tip requirements read naturally and remain searchable', async ({ page }) => {
  await page.goto('/tips/?q=fakeroot');
  await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('fakeroot');
  await expect(page.getByText('Available when pacman, checkupdates, and fakeroot are installed', { exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('$+commands[');
});

test('maintenance instructions have their own accessible guide page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/shell-basics/');
  const pipeAlias = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'G', exact: true }) });
  await expect(pipeAlias.getByRole('cell')).toHaveCount(3);
  await expect(pipeAlias.getByRole('cell').nth(1)).toHaveText('| grep');
  await expect(pipeAlias.getByRole('cell').nth(2)).toHaveText('git log G fix');
  await page.goto('/docs/#maintenance-and-verification');
  await expect(page.getByRole('heading', { name: 'Maintenance and Verification', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Required checks', level: 3, exact: true })).toBeVisible();
  const table = page.locator('.markdown-doc table').first();
  await expect(table).toHaveAttribute('tabindex', '0');
  await table.focus();
  await expect(table).toBeFocused();
  // Phones drop the breadcrumb: the topic menu already leads back, and the topic starts sooner.
  const back = page.getByRole('link', { name: 'Back to the shell guide', exact: true });
  if ((page.viewportSize()?.width ?? 0) < 640) {
    await expect(back).toBeHidden();
    await page.locator('[data-docs-menu] summary').click();
    await page.locator('[data-docs-menu]').getByRole('link', { name: 'Overview', exact: true }).click();
  } else await back.click();
  await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
});

test('custom docs share site chrome and support mobile topic navigation', async ({ page }) => {
  await page.goto('/docs/');
  await expect(page.locator('[data-site-header]')).toHaveCount(1);
  // Playwright's default light color scheme selects Catppuccin Latte.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'latte');
  const styles = await page.locator('body').evaluate((node) => ({ color: getComputedStyle(node).backgroundColor, font: getComputedStyle(node).fontFamily }));
  expect(styles.color).toBe('rgb(239, 241, 245)');
  expect(styles.font).toContain('Instrument Sans');
  const menu = page.locator('[data-docs-menu]');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await expect(menu).not.toHaveAttribute('open');
    const summary = menu.locator('summary');
    const box = await summary.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await summary.press('Enter');
    await expect(menu).toHaveAttribute('open');
  }
  await page.getByRole('navigation', { name: 'Guide navigation', exact: true }).getByRole('link', { name: /Nix Profiles and Pickers/ }).click();
  await expect(page.getByRole('heading', { name: 'Nix Profiles and Pickers', level: 1 })).toBeVisible();
  await expect(menu.locator('a[aria-current="page"]')).toContainText('Nix Profiles and Pickers');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.goto('/docs/#nix-profile-manager-npkg');
  await expect(page).toHaveURL(/\/docs\/nix\/#nix-profile-manager-npkg$/);
  await expect(page.getByRole('heading', { name: 'Nix profile manager: npkg', level: 2 })).toBeVisible();
  // Phones open the in-article outline; desktop lists sections under the active topic.
  const desktop = (page.viewportSize()?.width ?? 0) >= 1024;
  if (desktop) await expect(page.locator('.docs-outline')).toBeHidden();
  else await page.locator('.docs-outline summary').click();
  const sections = desktop
    ? page.getByRole('navigation', { name: 'Guide navigation', exact: true }).getByRole('list', { name: 'On This Page', exact: true })
    : page.getByRole('navigation', { name: 'On This Page', exact: true });
  await sections.getByRole('link', { name: 'Picker cache and dependencies', exact: true }).click();
  await expect(page).toHaveURL(/#picker-cache-and-dependencies$/);
  await expect(page.getByRole('heading', { name: 'Picker cache and dependencies', exact: true })).toBeInViewport();
  await page.locator('[data-site-header]').getByRole('link', { name: 'Commands', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Command Reference', level: 1 })).toBeVisible();
  await waitForSearchIsland(page);
  await page.getByRole('searchbox').fill('npkg');
  await expect(page).toHaveURL(/q=npkg/);
});

test('inline docs search loads on demand, clears, and links to topic content', async ({ page }) => {
  const indexRequests: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/docs-search.json')) indexRequests.push(request.url()); });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  expect(indexRequests).toHaveLength(0);
  const input = page.getByRole('searchbox', { name: 'Search docs', exact: true });
  await page.keyboard.press('/');
  await expect(input).toBeFocused();
  await input.fill('fakeroot');
  await expect(page).toHaveURL(/\?q=fakeroot$/);
  const results = page.getByRole('list', { name: 'Guide search results', exact: true });
  const installation = results.getByRole('link', { name: /^Installation and Requirements/ });
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(results).not.toBeVisible();
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  await input.fill('not-a-real-guide-topic');
  await expect(page.getByRole('status')).toContainText('No matches');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(input).toBeFocused();
  await input.fill('fakeroot');
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await installation.click();
  await expect(page).toHaveURL(/\/docs\/installation\//);
  await expect(page.getByRole('heading', { name: 'Installation and Requirements', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('fakeroot');
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Installation and Requirements', level: 1 })).toBeVisible();
  await expect(input).toHaveValue('');
});

test('docs search reports a load failure and retries without losing the query', async ({ page }) => {
  let requests = 0;
  await page.route('**/docs-search.json?*', async (route) => {
    requests += 1;
    if (requests === 1) await route.abort();
    else await route.continue();
  });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search docs', exact: true });
  await input.fill('fakeroot');
  await expect(page.getByRole('alert')).toContainText('Couldn’t load guide search');
  await expect(input).toHaveValue('fakeroot');
  const retry = page.getByRole('button', { name: 'Retry search', exact: true });
  await retry.focus();
  await retry.press('Enter');
  await expect(input).toBeFocused();
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await expect(page.getByRole('alert')).not.toBeVisible();
  await input.press('Tab');
  await expect(page.getByRole('button', { name: 'Clear search', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('list', { name: 'Guide search results' }).getByRole('link').first()).toBeFocused();
  expect(requests).toBe(2);
});

for (const [scheme, theme, hex, rgb] of [
	['light', 'latte', '#eff1f5', 'rgb(239, 241, 245)'],
	['dark', 'mocha', '#1e1e2e', 'rgb(30, 30, 46)'],
] as const) {
	test(`browser chrome follows a ${scheme} system scheme with Catppuccin ${theme}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/');
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
		await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light dark');
		for (const meta of await page.locator('meta[name="theme-color"]').all()) await expect(meta).toHaveAttribute('content', hex);
		const colors = await page.evaluate(() => ({
			html: getComputedStyle(document.documentElement).backgroundColor,
			body: getComputedStyle(document.body).backgroundColor,
			scheme: getComputedStyle(document.documentElement).colorScheme,
		}));
		expect(colors).toEqual({ html: rgb, body: rgb, scheme: scheme });
	});
}

test('a stored theme overrides the system scheme and survives client-side navigation', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.addInitScript(() => localStorage.setItem('theme', 'mocha'));
	await page.goto('/');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await page.locator('[data-site-header]').getByRole('link', { name: 'Tips', exact: true }).click();
	await expect(page).toHaveURL(/\/tips\/?$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	for (const meta of await page.locator('meta[name="theme-color"]').all()) await expect(meta).toHaveAttribute('content', '#1e1e2e');
	expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 30, 46)');
});

test('the header toggle switches, persists, and carries the theme across navigation', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const html = page.locator('html');
	const toggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(html).toHaveAttribute('data-theme', 'latte');
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(html).not.toHaveClass(/theme-switching/);
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('mocha');
	await page.locator('[data-site-header]').getByRole('link', { name: 'Docs', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	const swappedToggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(swappedToggle).toHaveAttribute('aria-pressed', 'true');
	await swappedToggle.focus();
	await page.keyboard.press('Enter');
	await expect(html).toHaveAttribute('data-theme', 'latte');
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'latte');
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('latte');
});

test('rapid theme toggles settle on the last choice and the toggle says what a click does', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	const html = page.locator('html');
	const toggle = page.locator('[data-site-header]').getByRole('button', { name: 'Dark theme', exact: true });
	await expect(toggle).toHaveAttribute('title', 'Switch to dark theme');
	// A second switch during the reveal supersedes the first instead of queueing behind it.
	await toggle.click();
	await toggle.click();
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(html).not.toHaveClass(/theme-switching/);
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(toggle).toHaveAttribute('title', 'Switch to light theme');
	expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('mocha');
	await toggle.focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await expect(html).toHaveAttribute('data-theme', 'mocha');
	await expect(html).not.toHaveClass(/theme-switching/);
});

test('without JavaScript the system scheme applies and the inert toggle stays hidden', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'dark' });
	const page = await context.newPage();
	await page.goto('/');
	await expect(page.locator('html')).not.toHaveAttribute('data-theme');
	await expect(page.locator('[data-theme-toggle]')).toBeHidden();
	expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(30, 30, 46)');
	await context.close();
});

test('without a stored theme, a live system scheme change switches the theme', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'latte');
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
});

test('command search, filters, expanded state, and history remain URL synchronized', async ({ page }) => {
	await page.goto('/commands/');
	await waitForSearchIsland(page);
	await page.getByRole('searchbox').fill('upkg');
	await expect(page).toHaveURL(/q=upkg/);
	// Wider screens use the type buttons; phones use the equivalent select.
	if ((page.viewportSize()?.width ?? 0) >= 640) {
		await page.getByRole('button', { name: /^Functions,/ }).click();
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

test('function syntax copy hands over a runnable example, not the template', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'System clipboard permissions are Chromium-only; mocked failure/retry and share coverage runs on all engines.');
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	await expect(command.getByRole('heading', { name: 'Syntax', exact: true })).toBeVisible();
	await expect(command.getByText('upkg [command] [args] [flags]')).toBeVisible();

	const syntaxCopy = command.getByRole('button', { name: 'Copy example: upkg' });
	await expect(syntaxCopy).toBeVisible();
	// Click once; a copied button is renamed for 1.6s, so a retried click would stall.
	await syntaxCopy.click();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('upkg');
});

test('filter-removal chips are real buttons keyboard users can activate', async ({ page }) => {
	await page.goto('/commands/?q=git&type=function&cat=git');
	const queryChip = page.getByRole('button', { name: 'Remove query filter: git' });
	const typeChip = page.getByRole('button', { name: 'Remove type filter: Functions' });
	const categoryChip = page.getByRole('button', { name: 'Remove category filter: Git' });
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

test('client-side route transitions complete without console errors', async ({ page, browserName }) => {
	const errors: string[] = [];
	// Allow extra time for WebKit navigation under parallel Linux workers;
	// performance budgets remain in performance.spec.ts.
	const navigationTimeout = browserName === 'webkit' ? 10_000 : 5_000;
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));

	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	await page.getByRole('link', { name: 'Commands', exact: true }).click();
	await expect(page).toHaveURL(/\/commands\/?$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await page.getByRole('link', { name: 'Tips', exact: true }).click();
	await expect(page).toHaveURL(/\/tips\/?$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await page.locator('header a[href="/"]:visible').first().click();
	await expect(page).toHaveURL(/\/$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: "Nirmal's Shell", level: 1 })).toBeVisible();
	await page.goto('/404.html');
	await expect(page.getByRole('heading', { name: 'Command not found.' })).toBeVisible();

	expect(errors).toEqual([]);
});

test('404 page is branded and its recovery links work', async ({ page }) => {
	await page.goto('/404.html');
	await expect(page).toHaveTitle(/Page Not Found \| Nirmal's Shell/);
	await expect(page.getByText('HTTP 404', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Command not found.' })).toBeVisible();
	await expect(page.getByText('zsh: no such page: /requested/page', { exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Return Home' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: "Nirmal's Shell" })).toBeVisible();
});

test('terminal prompt cursor is aligned inline with the prompt indicator', async ({ page }) => {
	// motion-safe entrance animations skew boundingBox() while in flight; measure at rest.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const route of ['/', '/404.html']) {
		await page.goto(route);
		await page.evaluate(() => document.fonts.ready);
		const chevron = page.locator('pre code svg.lucide-chevron-right').last();
		const cursor = page.locator('pre code .bg-category-packages').first();
		await expect(chevron).toBeVisible();
		await expect(cursor).toBeVisible();

        await expect.poll(async () => page.evaluate(() => {
          // After a typed command the cursor follows its last visible line, which wraps on narrow phones.
          const element = document.querySelector('pre code .bg-category-packages');
          const cursor = element?.getBoundingClientRect();
          const typed = element?.previousElementSibling;
          const chevron = typed?.matches('.text-foreground')
            ? Array.from(typed.getClientRects()).at(-1)
            : Array.from(document.querySelectorAll('pre code svg.lucide-chevron-right')).at(-1)?.getBoundingClientRect();
          return chevron && cursor ? Math.abs(chevron.y + chevron.height / 2 - cursor.y - cursor.height / 2) : Infinity;
        })).toBeLessThanOrEqual(1);
	}
});

test('rewritten shell actions expose their own syntax and parent source', async ({ page }) => {
	await page.goto('/commands/?type=action');
	await expect.poll(() => page.locator('[data-command="upkg"]').count()).toBe(0);
	const action = page.locator('[data-command="upkg-plan"]');
	await action.locator('[data-slot="accordion-trigger"]').click();
	await expect(action.getByText('upkg plan [--only <list>]', { exact: true })).toBeVisible();
	await expect(action.getByRole('button', { name: 'Copy example: upkg plan', exact: true })).toBeVisible();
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

test('full command reference works with JavaScript disabled', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/commands/');
	await page.getByRole('link', { name: 'upkg details', exact: true }).click();
	await expect(page).toHaveURL(/\/commands\/upkg\/$/);
	await expect(page.getByRole('heading', { level: 1, name: 'upkg' })).toBeVisible();
	await expect(page.getByText('upkg [command] [args] [flags]', { exact: true })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Notes', exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'lib/functions-upkg.zsh', exact: true })).toHaveAttribute('href', /\/blob\/[a-f0-9]{40}\/lib\/functions-upkg.zsh$/);
	await context.close();
});

test('search matches separate tokens and ranks exact command names first', async ({ page }) => {
	await page.goto('/commands/?q=upkg');
	await expect.poll(() => page.locator('[data-command]').count()).toBe(2);
	await expect(page.locator('[data-command]').first()).toHaveAttribute('data-command', 'upkg');
	await page.getByRole('searchbox').fill('upgrade managers');
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});

test('command sharing copies its permanent static reference URL', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	await command.getByRole('button', { name: 'Copy link to upkg', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-copied-text', 'https://zsh.nirmalkatariya.com/commands/upkg/');
});

test('copy rejection offers the text selected in a dialog, and retry succeeds', async ({ page }) => {
	await page.addInitScript(() => {
		let calls = 0;
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
			document.documentElement.dataset.clipboardCalls = String(++calls);
			if (calls === 1) throw new Error('Clipboard blocked');
		} } });
	});
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	const copy = command.getByRole('button', { name: 'Copy example: upkg', exact: true });
	await copy.focus();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-calls', '1');
	const dialog = page.getByRole('dialog', { name: 'Clipboard unavailable. Copy this text manually.' });
	await expect(dialog).toBeVisible();
	const field = dialog.getByRole('textbox');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('upkg');
	expect(await field.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toBe('upkg');
	// The page-wide audit lives in a11y.spec.ts; check the failure state in place.
	expect((await new AxeBuilder({ page }).include('#manual-copy').analyze()).violations).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(copy).toBeFocused();
	await expect(command.getByText('upkg [command] [args] [flags]', { exact: true })).toBeVisible();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-calls', '2');
	await expect(command.getByRole('status').filter({ hasText: 'Copied to clipboard' })).toHaveCount(1);
	await expect(dialog).toBeHidden();
});

test('a late copy rejection stays silent once its command collapses or the page changes', async ({ page }) => {
	// The clipboard holds each write open until the test rejects it.
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => new Promise<void>((_, reject) => {
			(window as unknown as { rejectClipboard: () => void }).rejectClipboard = () => reject(new Error('Clipboard blocked'));
			document.documentElement.dataset.clipboardPending = 'true';
		}) } });
	});
	const rejectLate = async () => {
		await page.evaluate(async () => {
			(window as unknown as { rejectClipboard: () => void }).rejectClipboard();
			await new Promise((resolve) => setTimeout(resolve, 100));
		});
		// The dialog is built on first use, so it must not exist at all.
		await expect(page.locator('#manual-copy')).toHaveCount(0);
	};

	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	const copy = command.getByRole('button', { name: 'Copy example: upkg', exact: true });
	await copy.focus();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-pending', 'true');
	await page.keyboard.press('Escape');
	await expect(copy).toHaveCount(0);
	await rejectLate();

	await page.goto('/get-started/');
	await page.locator('[data-shell-snippet]').filter({ hasText: 'zdoctor' })
		.getByRole('button', { name: 'Copy zdoctor command', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-pending', 'true');
	await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Docs', exact: true }).click();
	await expect(page).toHaveURL(/\/docs\/$/);
	await expect(page.locator('[data-shell-snippet]')).toHaveCount(0);
	await rejectLate();
});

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

test('setup and troubleshooting are reachable from the homepage', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	await page.locator('main').getByRole('link', { name: 'Get Started', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Install the shared configuration' })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	await page.locator('main').getByRole('link', { name: 'Troubleshooting', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Secret Service is unavailable' })).toBeVisible();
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

test('homepage actions and guide content follow the site motion preference', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/');
	const homeAction = page.locator('main').getByRole('link', { name: 'Get Started', exact: true });
	await expect(homeAction).toHaveAttribute('href', '/get-started/');
	await expect(page.locator('main').getByRole('link', { name: 'Browse Commands', exact: true })).toHaveCount(0);
	expect(await homeAction.locator('..').evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	await page.goto('/get-started/');
	const guideContent = page.locator('main > .steps');
	expect(await guideContent.evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.reload();
	expect(await guideContent.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
});

test('getting started distinguishes and copies terminal commands and configuration', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.goto('/get-started/');
	const snippets = page.locator('[data-shell-snippet]');
	await expect(snippets).toHaveCount(5);
	await expect(page.getByText('Run in terminal', { exact: true })).toHaveCount(4);
	await expect(page.getByText('Add to ~/.zshrc', { exact: true })).toHaveCount(1);
	await expect(snippets.filter({ hasText: 'git clone' }).locator('[data-shell-prompt]')).toHaveText('$');
	await expect(snippets.filter({ hasText: 'source "$HOME/.config/zsh/init.zsh"' }).locator('[data-shell-prompt]')).toHaveCount(0);
	const copyButtons = snippets.getByRole('button', { name: /^Copy/ });
	await expect(copyButtons).toHaveCount(5);
	if ((page.viewportSize()?.width ?? 0) < 640) {
		for (const button of await copyButtons.all()) {
			const box = await button.boundingBox();
			expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
	}

	const cloneSnippet = snippets.filter({ hasText: 'git clone' });
	const copyClone = cloneSnippet.getByRole('button', { name: 'Copy clone command', exact: true });
	await expect(cloneSnippet).toHaveAttribute('data-copy-ready', 'true');
	await copyClone.click();
	await expect(page.locator('html')).toHaveAttribute(
		'data-copied-text',
		'git clone https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"',
	);
	await expect(cloneSnippet.getByRole('status')).toHaveText('Copied to clipboard');

	const configSnippet = snippets.filter({ hasText: 'source "$HOME/.config/zsh/init.zsh"' });
	await configSnippet.getByRole('button', { name: 'Copy Zsh configuration', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute(
		'data-copied-text',
		'if [ -r "$HOME/.config/zsh/init.zsh" ]; then\n  source "$HOME/.config/zsh/init.zsh"\nfi',
	);
	await expect(configSnippet.getByRole('button', { name: 'Copied to clipboard', exact: true })).toBeVisible();
});

test('getting started offers a blocked command for manual copying', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
			throw new Error('Clipboard blocked');
		} } });
	});
	await page.goto('/get-started/');
	const zdoctorSnippet = page.locator('[data-shell-snippet]').filter({ hasText: 'zdoctor' });
	const copy = zdoctorSnippet.getByRole('button', { name: 'Copy zdoctor command', exact: true });
	await copy.click();
	const dialog = page.getByRole('dialog', { name: 'Clipboard unavailable. Copy this command manually.' });
	await expect(dialog.getByRole('textbox')).toHaveValue('zdoctor');
	await expect(dialog.getByRole('textbox')).toBeFocused();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(copy).toBeFocused();
	await expect(zdoctorSnippet.getByRole('status')).toHaveText('');
	await expect(zdoctorSnippet.getByText('zdoctor', { exact: true })).toBeVisible();
});

test('reading links are visually distinct without hover', async ({ page }) => {
	await page.goto('/get-started/');
	const inlineLink = page.getByRole('link', { name: 'zdoctor', exact: true });
	const navigationLink = page.getByRole('link', { name: 'Browse Commands', exact: true });
	for (const link of [inlineLink, navigationLink]) {
		const styles = await link.evaluate((element) => {
			const style = getComputedStyle(element);
			const parentStyle = getComputedStyle(element.parentElement as HTMLElement);
			return {
				color: style.color,
				parentColor: parentStyle.color,
				decoration: style.textDecorationLine,
			};
		});
		expect(styles.decoration).toContain('underline');
		expect(styles.color).not.toBe(styles.parentColor);
	}
	expect((await inlineLink.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(32);
});

test('mixed commands show one command-level mutation caution and concise subcommand synonyms', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-command-caution]')).toHaveCount(1);
	await expect(command.locator('[data-example-caution]')).toHaveCount(0);
	await expect(command.getByText('Some subcommands change stored data or packages. Check the selected operation before running.', { exact: true })).toHaveCount(1);
	await expect(command.getByText('Also known as: check, list', { exact: true }).filter({ visible: true })).toHaveCount(1);
});

test('collapsed command rows keep static reference links inline', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/commands/');
	const command = page.locator('[data-command="upkg"]');
	const trigger = command.locator('[data-slot="accordion-trigger"]');
	const commandName = trigger.locator('span[translate="no"]').first();
	const chevron = trigger.locator('[data-slot="accordion-trigger-icon"]:visible');
	const reference = command.getByRole('link', { name: 'upkg details', exact: true });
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

test('reference text reflows at 200% sizing and a 320px viewport', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/commands/upkg/');
	await page.addStyleTag({ content: 'html { font-size: 200%; }' });
	await expect(page.getByRole('heading', { level: 1, name: 'upkg' })).toBeVisible();
	const widths = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
	expect(widths.content).toBeLessThanOrEqual(widths.viewport);
	await expect(page.locator('main').getByRole('link', { name: 'lib/functions-upkg.zsh', exact: true })).toBeVisible();
});

test('command pages link to the guide sections that mention them', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const mentions = page.getByRole('region', { name: 'In the Guide' });
	await expect(mentions.getByRole('link', { name: 'Package Workflows', exact: true })).toHaveAttribute('href', '/docs/packages/');
	const detection = mentions.getByRole('list', { name: 'Package Workflows sections' }).getByRole('link', { name: 'Detection', exact: true });
	await expect(detection).toHaveAttribute('href', '/docs/packages/#detection');
	await detection.click();
	await expect(page).toHaveURL(/\/docs\/packages\/#detection$/);
	await expect(page.getByRole('heading', { name: 'Detection', level: 3 })).toBeInViewport();

	// Aliases that shadow system tools are never attributed, so no empty section renders.
	await page.goto('/commands/cat/');
	await expect(page.getByRole('region', { name: 'In the Guide' })).toHaveCount(0);
});

test('dependency badges name executables exactly as typed', async ({ page }) => {
	await page.goto('/commands/zdoctor/');
	const main = page.locator('main');
	for (const executable of ['secret-tool', 'gdbus', 'fzf']) {
		const name = main.locator('[translate="no"]', { hasText: new RegExp(`^${executable}$`) });
		await expect(name).toHaveCount(1);
		await expect(name.locator('..')).toHaveText(`Uses ${executable} if available`);
	}
	await expect(main).not.toContainText('Secret Tool');
	await expect(main).not.toContainText(/\bRequires\b/);
});

test('command pages link their category and related commands', async ({ page }) => {
	await page.goto('/commands/zhelp/');
	const related = page.getByRole('region', { name: 'More Meta Commands' });
	await expect(related.getByRole('listitem')).toHaveCount(8);
	await expect(related.getByRole('link', { name: /^zhelp\b/ })).toHaveCount(0);
	await related.getByRole('link', { name: /^tips\b/ }).click();
	await expect(page).toHaveURL(/\/commands\/tips\/$/);

	await page.goto('/commands/zhelp/');
	await page.getByRole('region', { name: 'More Meta Commands' }).getByRole('link', { name: 'View all 12 Meta commands' }).click();
	await expect(page).toHaveURL(/\/commands\/\?cat=meta$/);
	await expect(page.locator('[data-command]')).toHaveCount(12);

	await page.goto('/commands/upkg/');
	await page.getByRole('link', { name: 'Browse all Package Updates commands' }).click();
	await expect(page).toHaveURL(/\/commands\/\?cat=packages$/);
	await expect(page.locator('[data-command]')).toHaveCount(4);
});

test('featured examples go beyond the bare command name', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const featured = page.getByRole('region', { name: 'Runnable example' });
	await expect(featured.locator('pre')).toHaveText('upkg search ripgrep');
	await expect(featured.getByRole('button', { name: 'Copy example' })).toBeVisible();

	// A command whose only example is its name skips the redundant block but keeps a copyable syntax.
	await page.goto('/commands/zdoctor/');
	await expect(page.getByRole('region', { name: 'Runnable example' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Syntax', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Copy example: zdoctor' })).toBeVisible();
});

test('command pages show the featured example once, the type badge, and copy beside the code', async ({ page }) => {
	await page.goto('/commands/bcat/');
	const featured = page.getByRole('region', { name: 'Runnable example' });
	await expect(featured.locator('pre')).toHaveText('bcat README.md');
	// The featured example is not repeated in the example list below it.
	await expect(page.locator('main pre').filter({ hasText: /^bcat README\.md$/ })).toHaveCount(1);
	await expect(page.locator('[data-command-badges]').getByText('Alias', { exact: true })).toBeVisible();
	await expect(page.locator('[data-command-badges]').getByRole('link', { name: 'Browse all Files commands' })).toBeVisible();
	// Usage's copy button shares a row with the usage code, not with its heading.
	const usageCode = page.locator('main pre').filter({ hasText: /^bcat <file>$/ });
	const usageCopy = page.getByRole('button', { name: 'Copy usage', exact: true });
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

test('empty command searches suggest a typo-corrected query', async ({ page }) => {
	await page.goto('/commands/?q=upgarde%20packges');
	// The island reads ?q= only once hydrated; until then the static page lists every command.
	await waitForSearchIsland(page);
	await expect(page.getByRole('searchbox')).toHaveValue('upgarde packges');
	await expect(page.getByRole('heading', { name: 'No Commands Found' })).toBeVisible();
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
	await expect(page.getByRole('heading', { name: 'No Commands Found' })).toBeVisible();
	await expect(page.getByText(/Did you mean/)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Clear Search' })).toBeVisible();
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
	const tips = page.getByRole('listitem');
	await expect(tips).toHaveCount(24);
	await waitForSearchIsland(page);
	const showMore = page.getByRole('button', { name: /^Show 24 More Tips$/ });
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

test('the footer returns to the top of long pages', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const backToTop = page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true });
	await expect(backToTop).toHaveAttribute('href', '#top');
	await backToTop.click();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
	await expect(page).toHaveURL(/\/docs\/#top$/);
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeInViewport();
	// The guide's legacy-heading redirect leaves the page's own anchor alone.
	await page.reload();
	await expect(page).toHaveURL(/\/docs\/#top$/);
	await expect(page.getByRole('heading', { name: 'Shell Guide', level: 1 })).toBeVisible();
});

test('scroll reveals never hide content and stay off under reduced motion', async ({ page }) => {
	await page.addInitScript(() => {
		const animate = Element.prototype.animate;
		(window as unknown as { reveals: number }).reveals = 0;
		Element.prototype.animate = function (...args) {
			if (this.matches('.docs-topic-card, .docs-pagination a')) (window as unknown as { reveals: number }).reveals += 1;
			return animate.apply(this, args);
		};
	});
	const reveals = () => page.evaluate(() => (window as unknown as { reveals: number }).reveals);
	const scrollThrough = async () => {
		for (let y = 300; y <= 1500; y += 300) {
			await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
			await page.waitForTimeout(50);
		}
	};
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await scrollThrough();
	expect(await reveals()).toBe(0);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/docs/');
	await scrollThrough();
	await expect.poll(reveals).toBeGreaterThan(0);
	// Each lift is brief and leaves nothing behind; every card ends fully visible.
	const cards = page.locator('.docs-topic-card');
	await expect.poll(() => cards.evaluateAll((elements) => elements.reduce((count, element) => count + element.getAnimations().length, 0))).toBe(0);
	for (const opacity of await cards.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).opacity))) expect(opacity).toBe('1');
});

test('footer shows the source date in a readable, machine-tagged form', async ({ page }) => {
	await page.goto('/');
	const date = page.locator('footer time');
	await expect(date).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
	await expect(date).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
	const iso = await date.getAttribute('datetime');
	expect(await date.textContent()).toBe(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)));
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

test('homepage terminal keeps example comments beside their command', async ({ page }) => {
	await page.goto('/');
	const command = page.locator('main figure pre span.align-middle', { hasText: 'upkg search ripgrep' });
	await expect(command).toBeVisible();
	const comment = command.locator('span', { hasText: /^\s*# search all detected managers$/ });
	if ((page.viewportSize()?.width ?? 0) < 640) {
		// Phones drop the comment instead of wrapping it onto a line of its own.
		await expect(comment).toBeHidden();
		expect((await command.innerText()).trim()).toBe('upkg search ripgrep');
	} else {
		await expect(comment).toBeVisible();
		// The comment starts on the command's own line.
		const lines = await command.evaluate((element) => {
			const commandTop = element.getClientRects()[0].top;
			const commentTop = element.querySelector('span')!.getClientRects()[0].top;
			return { commandTop, commentTop };
		});
		expect(Math.abs(lines.commentTop - lines.commandTop)).toBeLessThanOrEqual(2);
	}
});

test('option matches are reported as Options and index what is displayed', async ({ page }) => {
	await page.goto(`/commands/?q=${encodeURIComponent('Use only these manager IDs')}`);
	const upkg = page.locator('[data-command="upkg"]');
	await expect(upkg.getByText('Match: Options', { exact: true })).toBeVisible();
	await expect(upkg.getByText(/Match: .*Notes/)).toHaveCount(0);
	// The registry's "Flag:" prefix is not displayed, so it is not searchable either.
	await page.goto(`/commands/?q=${encodeURIComponent('Flag: --only')}`);
	await expect(page.getByRole('heading', { name: 'No Commands Found' })).toBeVisible();
	await page.goto(`/commands/?q=${encodeURIComponent('--only <list>')}`);
	await expect(page.locator('[data-command="upkg"]')).toBeVisible();
});

test('command identifiers are protected from machine translation', async ({ page }) => {
	const unprotected = (selector: string) => page.locator(selector).evaluateAll((elements) =>
		elements.filter((element) => !element.closest('[translate="no"]')).map((element) => element.textContent));

	await page.goto('/tips/');
	await expect(page.getByRole('listitem').first()).toBeVisible();
	expect(await unprotected('[role="listitem"] a[href^="/commands/"]')).toEqual([]);

	await page.goto('/docs/commands/');
	expect(await page.locator('.markdown-doc a[href^="/commands/"]').count()).toBeGreaterThan(0);
	expect(await unprotected('.markdown-doc a[href^="/commands/"]')).toEqual([]);

	await page.goto('/commands/upkg/');
	await expect(page.getByRole('heading', { name: 'upkg', level: 1 })).toHaveAttribute('translate', 'no');
	const aliases = page.getByText(/^check, list$/);
	await expect(aliases.first()).toBeAttached();
	expect(await aliases.evaluateAll((elements) => elements.every((element) => element.closest('[translate="no"]')))).toBe(true);
});

test('slow navigation acknowledges taps, switches targets and waits for search', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/get-started/');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const header = page.locator('[data-site-header]');
  const status = header.locator('[data-navigation-status]');
  const commands = header.getByRole('link', { name: 'Commands' });
  const tips = header.getByRole('link', { name: 'Tips' });
  const bar = () => header.evaluate(el => getComputedStyle(el, '::after').content);
  const documents = Promise.withResolvers<void>();
  const scripts = Promise.withResolvers<void>();
  await page.route(/\/(commands|tips)\/$/, async route => {
    await documents.promise;
    await route.continue();
  });
  await page.route('**/TipsExplorer.*.js', async route => {
    await scripts.promise;
    await route.continue();
  });
  try {
    if (isMobile) await commands.tap();
    else await commands.click();
    await expect(status).toHaveText('Loading Commands…');
    await expect(commands).toHaveAttribute('aria-busy', 'true');
    expect(await bar()).not.toBe('none');
    if (isMobile) await tips.tap();
    else await tips.click();
    await expect(status).toHaveText('Loading Tips…');
    await expect(commands).not.toHaveAttribute('aria-busy');
    await expect(tips).toHaveAttribute('aria-busy', 'true');
    documents.resolve();
    await expect(status).toHaveText('Loading search…');
    await expect(tips).toHaveAttribute('aria-current', 'page');
  } finally {
    documents.resolve();
    scripts.resolve();
  }
  await waitForSearchIsland(page);
  await expect(status).toBeEmpty();
  expect(await bar()).toBe('none');
  await page.goBack();
  await expect(page).toHaveURL(/\/get-started\/$/);
  await expect(status).toBeEmpty();
});

test('an idle home page never requests the search pages or their React modules', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/^\/(commands|tips)\/?$|^\/_astro\/(client|SearchCommands|TipsExplorer)\..*\.js$/.test(path)) {
      requests.push(path);
    }
  });
  await page.goto('/');
  // Astro waits 300 ms after intersection. Even without Pages' HTTP Link
  // headers, the HTML requests alone would expose a viewport prefetch.
  await page.waitForTimeout(1000);
  expect(requests).toEqual([]);
  for (const path of ['/commands/', '/tips/']) {
    await expect(page.locator(`header a[href="${path}"]`)).toHaveAttribute('data-astro-prefetch', 'false');
  }
});
