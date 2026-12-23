import { expect, test, type Page } from '@playwright/test';
import { expectRoute, headerLink, scrollPage, waitForScrollEnd } from '../helpers';

test('inline docs search loads on demand, clears, and links to topic content', async ({ page }) => {
  const indexRequests: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/docs-search.json')) indexRequests.push(request.url()); });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  expect(indexRequests).toHaveLength(0);
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await page.keyboard.press('/');
  await expect(input).toBeFocused();
  await input.fill('fakeroot');
  await expect(page).toHaveURL(/\?q=fakeroot$/);
  const results = page.getByRole('list', { name: 'Guide search results', exact: true });
  const installation = results.getByRole('link', { name: /^Installation and requirements/ });
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(results).not.toBeVisible();
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  await input.fill('not-a-real-guide-topic');
  await expect(page.getByRole('status')).toContainText('No section found');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(input).toBeFocused();
  await input.fill('fakeroot');
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await installation.click();
  await expect(page).toHaveURL(/\/docs\/installation\//);
  await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('fakeroot');
  await expect(installation).toBeVisible();
  expect(indexRequests).toHaveLength(1);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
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
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.fill('fakeroot');
  await expect(page.getByRole('alert')).toContainText('The Guide search did not load');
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

test('guide search restores URL queries on reload and clears without dropping other URL state', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/docs-search.json')) requests.push(request.url()); });
  await page.goto('/docs/nix/?q=%20%20&keep=1#picker-cache-and-dependencies');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  expect(requests).toHaveLength(0);
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.fill('Nix profiles');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await page.reload();
  await expect(input).toHaveValue('Nix profiles');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(input).toBeFocused();
  await expect(page).toHaveURL(/\/docs\/nix\/\?keep=1#picker-cache-and-dependencies$/);
  await page.reload();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await expect(input).toHaveValue('');
  expect(requests).toHaveLength(2);
});

test('sustained typing keeps search responsive and history writes bounded', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const original = history.replaceState.bind(history);
    let writes = 0;
    history.replaceState = (...args) => {
      document.documentElement.dataset.historyWrites = String(++writes);
      return original(...args);
    };
  });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  const initialWrites = Number(await page.locator('html').getAttribute('data-history-writes'));
  const started = Date.now();
  await input.pressSequentially('x'.repeat(140), { delay: 15 });
  await expect(page.getByRole('status')).toContainText('No section found');
  await input.fill('fakeroot');
  await expect(page.getByRole('list', { name: 'Guide search results' }).getByRole('link', { name: /^Installation/ })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('fakeroot');
  const writes = Number(await page.locator('html').getAttribute('data-history-writes')) - initialWrites;
  expect(writes).toBeLessThanOrEqual(Math.ceil((Date.now() - started) / 1000) + 1);
  expect(writes).toBeLessThan(100);
  expect(errors).toEqual([]);
});

test('a rejected history write does not block search and is retried', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => {
    const original = history.replaceState.bind(history);
    let reject = true;
    history.replaceState = (...args) => {
      if (reject) { reject = false; throw new DOMException('History rate limit', 'SecurityError'); }
      return original(...args);
    };
  });
  await page.getByRole('searchbox', { name: 'Search the Guide', exact: true }).fill('fakeroot');
  expect(await page.evaluate(() => sessionStorage.getItem(`docs-query:${history.state.entryId}`))).toBe('fakeroot');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('fakeroot');
  expect(errors).toEqual([]);
});

test('cached result counts do not repeatedly mutate the search live region', async ({ page }) => {
  await page.goto('/docs/?q=fakeroot');
  const status = page.getByRole('status');
  const results = page.getByRole('list', { name: 'Guide search results' }).getByRole('link');
  await expect(results.first()).toBeVisible();
  const count = await results.count();
  expect(count).toBeGreaterThan(0);
  await expect(status).toHaveText(`${count} section${count === 1 ? '' : 's'} found`);
  await status.evaluate((element) => {
    let mutations = 0;
    new MutationObserver((records) => { element.dataset.mutations = String(mutations += records.length); }).observe(element, { childList: true, characterData: true, subtree: true });
    element.dataset.mutations = '0';
  });
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.pressSequentially(' '.repeat(20), { delay: 30 });
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(await input.inputValue());
  await expect(status).toHaveAttribute('data-mutations', '0');
});

test('search excerpts retain complete context words', async ({ page }) => {
  const text = 'prefixword '.repeat(12) + 'workflow ' + 'completeword '.repeat(20);
  await page.route('**/docs-search.json?*', (route) => route.fulfill({ json: [{ title: 'Example', url: '/docs/nix/', text }] }));
  await page.goto('/docs/?q=workflow');
  const excerpt = page.locator('.docs-search-result span');
  await expect(excerpt).toHaveText(/^…prefixword (?:prefixword )*workflow (?:completeword )*completeword…$/);
});

test('forced colors retain an actual search focus outline', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Forced-colors emulation is supported by Chromium.');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/docs/');
  await page.getByRole('searchbox', { name: 'Search the Guide', exact: true }).focus();
  const outline = await page.locator('.docs-search-field').evaluate((element) => ({ width: getComputedStyle(element).outlineWidth, style: getComputedStyle(element).outlineStyle }));
  expect(outline).toEqual({ width: '2px', style: 'solid' });
});

test('immediate reload and history traversal restore the complete pending query', async ({ page }) => {
  await page.goto('/');
  await headerLink(page, '/docs/').click();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.pressSequentially('fakeroot', { delay: 15 });
  await page.goBack();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expectRoute(page, '/');
  await page.goForward();
  await expect(input).toHaveValue('fakeroot');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await input.fill('nix profiles');
  await page.reload();
  await expect(input).toHaveValue('nix profiles');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  // A new navigation with an explicit query must not reuse an old entry snapshot.
  await page.goto('/docs/?q=upkg');
  await expect(input).toHaveValue('upkg');
});

test('a slow reload keeps a query that is newer than the URL', async ({ page }) => {
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.fill('fakeroot');
  await expect(page).toHaveURL(/q=fakeroot/);
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await scrollPage(page, 300);
  // The next update of the URL comes while the browser waits for the new document.
  await page.route('**/docs/?q=*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1600));
    await route.continue();
  });
  await input.evaluate((element: HTMLInputElement) => {
    element.value = 'nix profiles';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.reload();
  await expect(input).toHaveValue('nix profiles');
  await expect(page).toHaveURL(/q=nix\+profiles/);
});

test('an old search does not move the page after Back', async ({ page }) => {
  await page.goto('/docs/themes/?q=nix');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await scrollPage(page, 500);
  await page.locator('.markdown-doc h2 a, .docs-outline a, .docs-topic-sections a').and(page.locator('[href$="#custom-palette-contract"]')).first().evaluate((link: HTMLElement) => link.click());
  await expect(page).toHaveURL(/#custom-palette-contract$/);
  await page.reload();
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/docs-search.json?*', async (route) => { await held; await route.continue(); });
  const swapped = page.evaluate(() => new Promise<void>((resolve) => { document.addEventListener('astro:page-load', () => resolve(), { once: true }); }));
  await page.goBack();
  await swapped;
  await expect(input).toHaveValue('nix');
  await input.fill('');
  // Firefox moves the page after an edit. Scroll in a different task.
  await page.waitForTimeout(100);
  await scrollPage(page, 1600);
  const answer = page.waitForResponse('**/docs-search.json?*');
  release();
  await answer;
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(1600);
  await expect(input).toHaveValue('');
});

test('a reload before the code runs does not use the query of the page before', async ({ page }) => {
  await page.goto('/docs/?q=nix');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await scrollPage(page, 350);
  let blocked = 0;
  await page.route('**/_astro/*.js', (route) => { blocked += 1; return route.abort(); });
  await page.goto('/docs/themes/?q=fakeroot', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => blocked).toBeGreaterThan(0);
  await page.unroute('**/_astro/*.js');
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).toHaveValue('fakeroot');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the position stays correct after the user cancels a search that Back started', async ({ page }) => {
  await page.goto('/docs/themes/?q=nix');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  const results = page.getByRole('list', { name: 'Guide search results' });
  await expect(results).toBeVisible();
  await scrollPage(page, 500);
  await page.evaluate(() => { location.hash = 'custom-palette-contract'; });
  await expect(page.locator('#custom-palette-contract')).toBeInViewport();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/docs-search.json?*', async (route) => { await held; await route.continue(); });
  await page.reload();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.goBack();
  await expect(page).toHaveURL(/\?q=nix$/);
  await input.fill('');
  await scrollPage(page, 1800);
  // The search is not complete, and it does not have an effect on the position.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(1800);
  release();
  await expect(input).toHaveValue('');
});

/** Goes Back to a search that waits for its index. The page was at 500 there. */
async function goBackToSearch(page: Page) {
  await page.goto('/docs/themes/?q=nix');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await scrollPage(page, 500);
  await page.evaluate(() => { location.hash = 'custom-palette-contract'; });
  await expect(page.locator('#custom-palette-contract')).toBeInViewport();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/docs-search.json?*', async (route) => { await held; await route.continue(); });
  await page.reload();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.goBack();
  await expect(page).toHaveURL(/\?q=nix$/);
  return release;
}

test('a movement by the user during a search that Back started stays after a reload', async ({ page }) => {
  const release = await goBackToSearch(page);
  await scrollPage(page, 1800);
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000);
  const position = await waitForScrollEnd(page);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(position);
  release();
});

test('a different window size during a search that Back started does not change the position', async ({ page }) => {
  const release = await goBackToSearch(page);
  await page.keyboard.press('Shift');
  const size = page.viewportSize()!;
  await page.setViewportSize({ ...size, height: size.height + 500 });
  await page.waitForTimeout(350);
  await page.setViewportSize(size);
  await page.waitForTimeout(350);
  release();
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(500);
});

test('a new topic has an empty search if other scripts did not load at a reload', async ({ page }) => {
  // The search is in the script of `DocsLayout`, so that script loads.
  const scripts = /\/_astro\/(Header|page)[^/]*\.js/;
  await page.route(scripts, (route) => route.abort());
  await page.goto('/docs/?q=nix');
  await page.reload();
  await page.unroute(scripts);
  const search = page.locator('[data-docs-search]');
  await expect(search).toHaveAttribute('data-ready', 'true');
  await page.locator('a[href="/docs/installation/"]').last().evaluate((link: HTMLElement) => link.click());
  await expectRoute(page, '/docs/installation/');
  await expect(search).toHaveAttribute('data-ready', 'true');
  await expect(search.locator('input')).toHaveValue('');
  expect(new URL(page.url()).search).toBe('');
});

test('failed search stays failed while typing until Retry or topic navigation', async ({ page }) => {
  let attempts = 0;
  await page.route('**/docs-search.json?*', (route) => { attempts += 1; return route.abort(); });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.pressSequentially('fakeroot', { delay: 50 });
  const retry = page.getByRole('button', { name: 'Retry search' });
  await expect(retry).toBeVisible();
  expect(attempts).toBe(1);
  await retry.focus();
  await retry.press('Enter');
  await expect(input).toBeFocused();
  await expect.poll(() => attempts).toBe(2);
  await expect(retry).toBeVisible();
  await page.route('**/docs-search.json?*', (route) => { attempts += 1; return route.fulfill({ json: [{ title: 'Recovered index', url: '/docs/nix/', text: 'fakeroot' }] }); });
  await page.getByRole('navigation', { name: 'Guide pagination' }).getByRole('link').last().click();
  await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
  await expect(input).toBeEnabled();
  await input.fill('fakeroot');
  await expect(page.getByRole('link', { name: /^Recovered index/ })).toBeVisible();
  expect(attempts).toBe(3);
});

for (const arrival of ['deep link', 'native fragment']) {
  test(`legacy ${arrival} redirects preserve target, scroll and router state through Back`, async ({ page }) => {
    await page.goto(`/docs/?keep=1${arrival === 'deep link' ? '#contents' : ''}`);
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    if (arrival === 'native fragment') await page.evaluate(() => { location.hash = 'contents'; });
    await expect(page).toHaveURL(/\/docs\/\?keep=1#explore-the-guide$/);
    await expect.poll(() => page.evaluate(() => history.state?.index)).toEqual(expect.any(Number));
    await expect.poll(() => page.evaluate(() => document.querySelector(':target')?.id)).toBe('explore-the-guide');
    await expect(page.locator('[data-legacy-links] a:visible')).toHaveCount(0);
    await expect(page.locator('#explore-the-guide')).toBeInViewport();
    await expect.poll(() => page.locator('#explore-the-guide').evaluate((element) => {
      const box = element.getBoundingClientRect();
      const header = document.querySelector('[data-site-header]')!.getBoundingClientRect();
      return box.top >= Math.max(0, header.bottom) && box.top < innerHeight;
    })).toBe(true);
    await page.getByRole('navigation', { name: 'Guide pagination' }).getByRole('link').last().click();
    await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/docs\/\?keep=1#explore-the-guide$/);
    await expect(page.getByRole('heading', { name: 'Guide', level: 1 })).toBeVisible();
    await expect(page.locator('#explore-the-guide')).toBeAttached();
    await page.goForward();
    await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Guide', level: 1 })).toBeVisible();
  });
}

test('displayed typographic quotes and straight quotes find the same guide passage', async ({ page }) => {
  const authored = `Author's "sample phrase"`;
  await page.route('**/docs-search.json?*', (route) => route.fulfill({ json: [{ title: 'Quote fixture', url: '/docs/finders/', text: authored }] }));
  await page.route('**/docs/finders/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<article[^>]*>/, '$&<p data-quote-fixture>Author’s “sample phrase”</p>');
    await route.fulfill({ response, body });
  });
  await page.goto('/docs/finders/');
  const displayed = await page.locator('[data-quote-fixture]').innerText();
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill(displayed);
  const result = page.getByRole('list', { name: 'Guide search results' }).getByRole('link', { name: /^Quote fixture/ });
  await expect(result).toBeVisible();
  await input.fill(authored);
  await expect(result).toBeVisible();
});

test('multi-term excerpts use a body match when the first term is only in the title', async ({ page }) => {
  const text = 'unrelated introduction '.repeat(20) + 'workflow context ' + 'completeword '.repeat(20);
  await page.route('**/docs-search.json?*', (route) => route.fulfill({ json: [{ title: 'Example', url: '/docs/nix/', text }] }));
  await page.goto('/docs/?q=Example%20workflow');
  await expect(page.locator('.docs-search-result span')).toContainText('workflow context');
  await expect(page.locator('.docs-search-result span')).toHaveText(/^…/);
});

test('missing navigation timing honors a fresh URL query', async ({ page }) => {
  await page.addInitScript(() => {
    history.replaceState({ index: 0, scrollX: 0, scrollY: 0, entryId: 'existing-entry' }, '');
    sessionStorage.setItem('docs-query:existing-entry', 'stale query');
    const getEntries = performance.getEntriesByType.bind(performance);
    performance.getEntriesByType = (type) => type === 'navigation' ? [] : getEntries(type);
  });
  await page.goto('/docs/?q=nix');
  await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).toHaveValue('nix');
});

test('separate document loads of one route retain independent query snapshots', async ({ page }) => {
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await input.fill('alpha');
  const first = await page.evaluate(() => history.state.entryId);
  await page.goto('/docs/?z=1');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await input.fill('beta');
  const second = await page.evaluate(() => history.state.entryId);
  expect(first).toEqual(expect.any(String));
  expect(second).not.toBe(first);
  await page.goBack();
  await expect(input).toHaveValue('alpha');
  await expect.poll(() => page.evaluate(() => history.state.entryId)).toBe(first);
  await page.reload();
  await expect(input).toHaveValue('alpha');
  await page.goForward();
  await expect(input).toHaveValue('beta');
  await expect.poll(() => page.evaluate(() => history.state.entryId)).toBe(second);
});

test('a late rejected index request cannot disable search on the next topic', async ({ page }) => {
  let attempts = 0;
  let abortOld: (() => Promise<void>) | undefined;
  await page.route('**/docs-search.json?*', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await new Promise<void>((resolve) => { abortOld = async () => { await route.abort(); resolve(); }; });
    } else await route.fulfill({ json: [{ title: 'Recovered index', url: '/docs/nix/', text: 'fresh query' }] });
  });
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('old query');
  await expect.poll(() => Boolean(abortOld)).toBe(true);
  await page.getByRole('navigation', { name: 'Guide pagination' }).getByRole('link').last().click();
  await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
  await expect(input).toBeEnabled();
  await abortOld!();
  await input.fill('fresh query');
  await expect(page.getByRole('link', { name: /^Recovered index/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry search' })).not.toBeVisible();
  expect(attempts).toBe(2);
});

test('a missing docs chunk offers a native page reload with an honest failure status', async ({ page }) => {
  await page.clock.install();
  await page.route('**/_astro/docs*.js', (route) => route.abort());
  await page.goto('/docs/?keep=1');
  await page.clock.fastForward(10_001);
  await expect(page.getByRole('status')).toContainText('The Guide search did not start');
  const reload = page.getByRole('link', { name: 'Reload search' });
  await expect(reload).toBeVisible();
  await expect(reload).toHaveAttribute('href', /\/docs\/\?keep=1$/);
  await page.unroute('**/_astro/docs*.js');
  await reload.click();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('nix');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
});

test('legacy redirects retain query state', async ({ page }) => {
  await page.goto('/docs/?q=nix&keep=1#aliases');
  await expect(page).toHaveURL(/\/docs\/shell-basics\/\?q=nix&keep=1#aliases$/);
  await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).toHaveValue('nix');
});

test('legacy anchors offer an actionable destination without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL('/docs/#setup-and-scope', baseURL).href);
    const link = page.locator('#setup-and-scope');
    await expect(link).toBeVisible();
    await expect(link).toBeInViewport();
    await link.focus();
    await link.press('Enter');
    await expect(page).toHaveURL(/\/docs\/installation\/#setup-and-scope$/);
    await expect(page.getByRole('heading', { name: 'Setup and scope', exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test('a changed index version refreshes the cache after topic navigation', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/docs-search.json?*', (route) => {
    requests.push(route.request().url());
    const updated = new URL(route.request().url()).searchParams.get('v') === 'updated';
    return route.fulfill({ json: [{ title: updated ? 'Updated index' : 'Original index', url: '/docs/nix/', text: updated ? 'newterm' : 'oldterm' }] });
  });
  await page.route('**/docs/nix/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/data-index-url="[^"]+"/, 'data-index-url="/docs-search.json?v=updated"');
    await route.fulfill({ response, body });
  });
  await page.goto('/docs/?q=oldterm');
  await page.getByRole('link', { name: /^Original index/ }).click();
  await expect(page.getByRole('heading', { name: 'Nix profiles', level: 1 })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search the Guide', exact: true }).fill('newterm');
  await expect(page.getByRole('link', { name: /^Updated index/ })).toBeVisible();
  expect(requests).toHaveLength(2);
});

test('ordinary native fragments retain complete router state, query and scroll through traversal', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/nix/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => { location.hash = 'picker-cache-and-dependencies'; });
  await expect.poll(() => page.evaluate(() => history.state?.index)).toEqual(expect.any(Number));
  await expect(page.locator('#picker-cache-and-dependencies')).toBeInViewport();
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.fill('nix profiles');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  await input.evaluate((element) => (element as HTMLInputElement).blur());
  const state = await page.evaluate(() => history.state);
  expect(state).toMatchObject({ index: expect.any(Number), scrollX: expect.any(Number), scrollY: expect.any(Number), entryId: expect.any(String) });
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400);
  await page.locator('.docs-pagination a').last().evaluate((link) => (link as HTMLAnchorElement).click());
  await expect(page.getByRole('heading', { name: 'Credentials', level: 1 })).toBeVisible();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  // Hold the traversal fetch across the URL flush cadence: the outgoing
  // controller stays connected while history already names the Nix entry.
  await input.fill('credentials');
  await input.fill('pending destination edit');
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let requested = false;
  await page.route('**/docs/nix/**', async (route) => {
    const response = await route.fetch();
    requested = true;
    await held;
    await route.fulfill({ response });
  });
  const back = page.goBack();
  await expect.poll(() => requested).toBe(true);
  await page.clock.fastForward(1_001);
  expect(await page.evaluate(() => sessionStorage.getItem(`docs-query:${history.state.entryId}`))).toBe('nix profiles');
  expect(new URL(page.url()).searchParams.get('q')).toBe('nix profiles');
  release();
  await back;
  await expect(page.getByRole('heading', { name: 'Nix profiles', level: 1 })).toBeVisible();
  await expect(input).toHaveValue('nix profiles');
  await expect.poll(() => page.evaluate(() => history.state?.index)).toBe(state.index);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400);
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Credentials', level: 1 })).toBeVisible();
});

test('query snapshots work on an insecure HTTP origin', async ({ page, request, baseURL }) => {
  const origin = 'http://docs-http.test';
  await page.route(`${origin}/**`, async (route) => {
    const url = new URL(route.request().url());
    const response = await request.get(new URL(url.pathname + url.search, baseURL).href);
    await route.fulfill({ response });
  });
  await page.goto(`${origin}/docs/`);
  expect(await page.evaluate(() => isSecureContext)).toBe(false);
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.pressSequentially('fakeroot', { delay: 15 });
  const identity = await page.evaluate(() => history.state.entryId);
  expect(identity).toEqual(expect.any(String));
  await page.reload();
  await expect(input).toHaveValue('fakeroot');
  expect(await page.evaluate(() => history.state.entryId)).toBe(identity);
  // The reload starts a new request for the index, and the test can end before its answer.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

for (const anchor of ['aliases', 'contents']) {
  test(`native legacy #${anchor} redirects carry the complete pending query`, async ({ page }) => {
    await page.clock.install();
    await page.goto('/docs/?keep=1');
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
    await input.fill('nix');
    await input.fill('nix profiles');
    expect(new URL(page.url()).searchParams.get('q')).toBe('nix');
    await page.evaluate((value) => { location.hash = value; }, anchor);
    await expect.poll(() => new URL(page.url()).hash).toBe(anchor === 'contents' ? '#explore-the-guide' : '#aliases');
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('nix profiles');
    expect(new URL(page.url()).searchParams.get('keep')).toBe('1');
    await expect(input).toHaveValue('nix profiles');
    await expect.poll(() => page.evaluate(() => history.state?.index)).toEqual(expect.any(Number));
  });
}

test('a stalled index times out and exposes working retry without losing the query', async ({ page }) => {
  await page.clock.install();
  let attempts = 0;
  await page.route('**/docs-search.json?*', async (route) => {
    attempts += 1;
    if (attempts > 1) await route.fulfill({ json: [{ title: 'Timeout recovery', url: '/docs/nix/', text: 'retained query' }] });
  });
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('retained query');
  await expect.poll(() => attempts).toBe(1);
  await page.clock.fastForward(10_001);
  const retry = page.getByRole('button', { name: 'Retry search' });
  await expect(retry).toBeVisible();
  await page.clock.fastForward(501);
  await expect(page.getByRole('status')).toHaveText('Search is not available');
  await expect(input).toHaveValue('retained query');
  await retry.click();
  await expect(input).toBeFocused();
  await expect(page.getByRole('link', { name: /^Timeout recovery/ })).toBeVisible();
  expect(attempts).toBe(2);
});

test('docs command shortcuts accept either case and select the existing query', async ({ page }) => {
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  for (const key of ['Control+k', 'Control+Shift+K', 'Meta+k', 'Meta+Shift+K']) {
    await input.fill('seed query');
    await headerLink(page, '/commands/').focus();
    await page.keyboard.press(key);
    await expect(input).toBeFocused();
    expect(await input.evaluate((element) => [(element as HTMLInputElement).selectionStart, (element as HTMLInputElement).selectionEnd])).toEqual([0, 'seed query'.length]);
    await page.keyboard.insertText('replacement');
    await expect(input).toHaveValue('replacement');
  }
});

test('partial search initialization keeps the native reload recovery available', async ({ page }) => {
  await page.clock.install();
  await page.route('**/docs/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(/<template data-search-template>[\s\S]*?<\/template>/, '') });
  });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).not.toHaveAttribute('data-ready', 'true');
  await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).toBeDisabled();
  await page.clock.fastForward(10_001);
  await expect(page.getByRole('status')).toContainText('The Guide search did not start');
  const reload = page.getByRole('link', { name: 'Reload search' });
  await expect(reload).toBeVisible();
  await page.unroute('**/docs/');
  await reload.click();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).toBeEnabled();
});

test('guide search results open the matching section, labelled with its topic', async ({ page }) => {
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('fakeroot');
  const result = page.getByRole('list', { name: 'Guide search results', exact: true }).getByRole('link').first();
  await expect(result.locator('small')).toHaveText('Installation and requirements');
  const href = await result.getAttribute('href');
  expect(href).toMatch(/^\/docs\/installation\/#[a-z0-9-]+$/);
  const section = await result.locator('strong').innerText();
  await expect(page.getByRole('status').first()).toHaveText(/^\d+ sections? found$/);
  await result.click();
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[/#]/g, '\\$&')}$`));
  await expect(page.getByRole('heading', { name: section, exact: true })).toBeInViewport();
});

test('guide search highlights matches and supports keyboard result navigation', async ({ page }) => {
  await page.route('**/docs-search.json?*', (route) => route.fulfill({ json: [
    { title: 'First Workflow', topic: 'Fixture', url: '/docs/nix/', text: 'A “Workflow” example with workflow steps.' },
    { title: 'Second', topic: 'Fixture', url: '/docs/finders/', text: 'Another workflow.' },
  ] }));
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('workflow');
  const links = page.getByRole('list', { name: 'Guide search results', exact: true }).getByRole('link');
  await expect(links).toHaveCount(2);
  // Matches keep their displayed case and punctuation; text content is unchanged.
  await expect(links.first().locator('strong mark')).toHaveText('Workflow');
  await expect(links.first().locator('span mark')).toHaveText(['Workflow', 'workflow']);
  await expect(links.first().locator('span')).toHaveText('A “Workflow” example with workflow steps.');

  await input.press('ArrowDown');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(input).toBeFocused();
  await input.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('workflow');

  // Topic labels highlight matches as well.
  await input.fill('fixture');
  await expect(links.first().locator('small mark')).toHaveText('Fixture');
  await expect(links.first().locator('small')).toHaveText('Fixture');
});

test('search readiness does not shift guide content', async ({ page }) => {
  // A late layout change above the article moves fragment targets after the
  // browser or router has scrolled to them, and jolts readers mid-scroll.
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_astro/docs*.js', async (route) => { await held; await route.continue(); });
  await page.goto('/docs/finders/', { waitUntil: 'commit' });
  const article = page.locator('.markdown-doc');
  await expect(article).toBeVisible();
  const top = () => article.evaluate((element) => element.getBoundingClientRect().top + scrollY);
  const before = await top();
  release();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-search-status]')).toHaveText('Search the full Guide.');
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(0.5);
});

for (const arrival of ['typed', 'URL']) {
  test(`same-page section results keep search and history in sync when the query was ${arrival}`, async ({ page }) => {
    await page.goto(arrival === 'URL' ? '/docs/finders/?q=zoxide' : '/docs/finders/');
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
    const results = page.getByRole('list', { name: 'Guide search results', exact: true });
    if (arrival === 'typed') {
      await input.fill('zoxide');
      await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('zoxide');
    }
    const sameTopic = results.locator('a[href="/docs/finders/#zoxide"]');
    await expect(sameTopic).toBeVisible();
    // Keyboard activation follows the same path as a click.
    await sameTopic.focus();
    await page.keyboard.press('Enter');

    const expectSection = async () => {
      await expect(page).toHaveURL(/\/docs\/finders\/#zoxide$/);
      await expect(input).toHaveValue('');
      await expect(results).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Zoxide', exact: true, level: 3 })).toBeInViewport();
    };
    const expectSearch = async () => {
      await expect(page).toHaveURL(/\/docs\/finders\/\?q=zoxide$/);
      await expect(input).toHaveValue('zoxide');
      await expect(sameTopic).toBeVisible();
    };
    await expectSection();
    const sectionId = await page.evaluate(() => history.state?.entryId);
    expect(sectionId).toEqual(expect.any(String));
    await page.goBack();
    await expectSearch();
    const searchId = await page.evaluate(() => history.state?.entryId);
    expect(searchId).not.toBe(sectionId);
    await page.goForward();
    await expectSection();
    await page.reload();
    await expectSection();
    await page.goBack();
    await expectSearch();
    expect(await page.evaluate(() => history.state?.entryId)).toBe(searchId);
  });
}

test('search status stays visible until the controller is ready or has failed', async ({ page }) => {
  const status = page.locator('[data-search-status]');
  const height = () => status.evaluate((element) => element.getBoundingClientRect().height);
  const contentTop = () => page.locator('.markdown-doc').evaluate((element) => element.getBoundingClientRect().top + window.scrollY);

  // Delayed controller: the loading message remains readable until ready.
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_astro/docs*.js', async (route) => { await held; await route.continue(); });
  // Module scripts hold back DOMContentLoaded and load, so only wait for the response.
  await page.goto('/docs/finders/', { waitUntil: 'commit' });
  await expect(status).toHaveText('The Guide search is not ready yet. You can select a topic.');
  await expect(page.locator('[data-docs-search]')).not.toHaveAttribute('data-ready', 'true');
  expect(await height()).toBeGreaterThan(1);
  const loadingTop = await contentTop();
  release();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  // The loading message sat inside the field, so the content stays where it was, and the idle
  // message is for screen readers only.
  await expect(status).toHaveText('Search the full Guide.');
  await expect(status).toHaveAttribute('role', 'status');
  expect(await height()).toBeLessThanOrEqual(1);
  expect(await contentTop()).toBe(loadingTop);
  await page.unroute('**/_astro/docs*.js');

  // Failed controller: the initialization failure is shown, not collapsed.
  await page.clock.install();
  await page.route('**/_astro/docs*.js', (route) => route.abort());
  await page.goto('/docs/?fail=1');
  await expect(status).toBeVisible();
  expect(await height()).toBeGreaterThan(1);
  await page.clock.fastForward(10_001);
  await expect(status).toHaveText('The Guide search did not start. Reload the search, or select a topic.');
  await expect(status).toBeVisible();
  expect(await height()).toBeGreaterThan(1);
});

test('search puts full words and headings first, and accepts other names', async ({ page }) => {
  await page.goto('/docs/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  const titles = page.locator('.docs-search-result strong');
  const top = async (query: string) => {
    await input.fill(query);
    await expect(titles.first()).toBeVisible();
    return (await titles.allInnerTexts()).slice(0, 3);
  };
  // The section that explains a command is the first result, also when it has a heading of level 4.
  for (const [query, section] of [['ff', 'ff and ft'], ['fkill', 'fkill and fbr'], ['ztheme', 'Theme discovery and session switching']] as const) {
    expect((await top(query))[0], query).toBe(section);
  }
  // "ls" is a word there, and only a part of "credentials".
  await input.fill('ls');
  await expect(titles.first()).toHaveText('File operations and viewing');
  await expect(page.locator('.docs-search-result').first().locator('mark').first()).toHaveText('ls');
  // The notation of a key name makes no difference.
  const plus = await top('ctrl+r');
  expect(plus[0]).toBe('Keybindings');
  expect(await top('ctrl-r')).toEqual(plus);
  await expect(page.locator('.docs-search-result mark').first()).toHaveText('Ctrl+R');
  expect((await top('keyring'))[0]).toBe('Credential manager: cgm');
  expect(await top('clipboard')).toContain('Working across machines');
});

test('Escape goes back to the text from which a shortcut opened the search', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/commands/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  const y = () => page.evaluate(() => Math.round(scrollY));
  for (const [key, query] of [['/', ''], ['/', 'ff'], ['Control+k', 'nix']]) {
    const link = page.locator('.markdown-doc a.heading-anchor[href="#ff-and-ft"]');
    await link.focus();
    await page.evaluate(() => scrollTo({ top: 2500, behavior: 'instant' }));
    await expect.poll(y).toBe(2500);
    await page.keyboard.press(key);
    await expect(input).toBeInViewport();
    if (query) {
      await input.fill(query);
      await expect(page.locator('.docs-search-result').first()).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
    await expect(page.locator('[data-search-panel]')).toBeHidden();
    // The status row must not move the text again when its message changes.
    await expect(page.locator('[data-search-status]')).toHaveText('Search the full Guide.');
    await expect.poll(y).toBe(2500);
    await expect(link).toBeFocused();
  }
});

test('the search field has one control that clears it, and results are rows', async ({ page }) => {
  await page.goto('/docs/?q=nix');
  const result = page.locator('.docs-search-result').first();
  await expect(result).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear search', exact: true })).toBeVisible();
  expect(await result.evaluate((element) => { const style = getComputedStyle(element); return [style.borderLeftWidth, style.borderRightWidth, style.borderBottomWidth]; })).toEqual(['0px', '0px', '1px']);
  // Scripts cannot read the style of the native control of Chromium and WebKit, so look for the rule.
  const rules = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule) => rule instanceof CSSStyleRule && rule.selectorText.includes('search-cancel-button')).map((rule) => (rule as CSSStyleRule).style.display));
  expect(rules).toContain('none');
});

test('results stay in view above the keyboard of a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 330 });
  await page.goto('/docs/packages/');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await expect(input).toBeEnabled();
  await input.click();
  const header = (await page.locator('[data-site-header]').boundingBox())!;
  await expect.poll(async () => (await page.locator('.docs-search-field').boundingBox())!.y - header.height).toBeLessThanOrEqual(24);
  expect((await page.locator('.docs-search-field').boundingBox())!.y).toBeGreaterThanOrEqual(header.height);
  await input.fill('brew');
  const result = page.locator('.docs-search-result').first();
  await expect(result).toBeVisible();
  expect((await result.locator('strong').boundingBox())!.y + (await result.locator('strong').boundingBox())!.height).toBeLessThan(330);
});
