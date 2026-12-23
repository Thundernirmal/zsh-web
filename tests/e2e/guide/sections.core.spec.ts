import { expect, test, type Page } from '@playwright/test';
import { scrollPage } from '../helpers';

/** Distance from the header to a heading. The scroll padding allows for a taller header, hence the range. */
const gap = (page: Page, id: string) => page.locator(`[id="${id}"]`).evaluate((heading) =>
  Math.round(heading.getBoundingClientRect().top - document.querySelector('[data-site-header]')!.getBoundingClientRect().bottom));
const landsBelowHeader = async (page: Page, id: string) => {
  await expect.poll(() => gap(page, id)).toBeGreaterThanOrEqual(0);
  await expect.poll(() => gap(page, id)).toBeLessThan(48);
};
const settle = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready;
  for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame);
});
/** The section list of this viewport: the open sidebar on a desktop, the disclosure on a phone. */
const outline = (page: Page) => page.locator((page.viewportSize()?.width ?? 0) < 1024 ? '.docs-outline' : '.docs-topic-sections');

for (const arrival of ['typed', 'URL']) {
  test(`a section link during a search opens the section and clears the search (query from ${arrival})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const mobile = (page.viewportSize()?.width ?? 0) < 1024;
    await page.goto(arrival === 'URL' ? '/docs/themes/?q=git&keep=1' : '/docs/themes/?keep=1');
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
    const results = page.getByRole('list', { name: 'Guide search results', exact: true });
    if (arrival === 'typed') await input.fill('git');
    await expect(results).toBeVisible();
    if (mobile) await page.locator('.docs-outline summary').click();
    await outline(page).getByRole('link', { name: 'Custom palette contract', exact: true }).click();

    await expect(page).toHaveURL(/\/docs\/themes\/\?keep=1#custom-palette-contract$/);
    await expect(input).toHaveValue('');
    await expect(results).toBeHidden();
    await landsBelowHeader(page, 'custom-palette-contract');
    // The search stays in its own history entry.
    await settle(page);
    const traverse = async (step: () => Promise<unknown>) => {
      const loaded = page.evaluate(() => new Promise<void>((resolve) => { document.addEventListener('astro:page-load', () => resolve(), { once: true }); }));
      await step();
      await loaded;
      await settle(page);
    };
    await traverse(() => page.goBack());
    await expect(input).toHaveValue('git');
    await expect(results).toBeVisible();
    await traverse(() => page.goForward());
    await expect(input).toHaveValue('');
    await landsBelowHeader(page, 'custom-palette-contract');
  });
}

for (const [route, id] of [['/docs/commands/#general-helpers', 'general-helpers'], ['/docs/#contents', 'explore-the-guide']]) {
  test(`a section link stays below the header when fonts load late (${id})`, async ({ page }) => {
    await page.route('**/*.woff2', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    for (let load = 0; load < 3; load += 1) {
      // A new document each time: a second visit to the same URL would only jump in the page.
      await page.goto('/404.html');
      await page.goto(route);
      await settle(page);
      await landsBelowHeader(page, id);
    }
  });
}

test('late fonts do not move a page that the reader scrolled, or that a reload restored', async ({ page, isMobile, browserName }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/*.woff2', async (route) => { await held; await route.continue(); });
  await page.goto('/docs/commands/#general-helpers', { waitUntil: 'commit' });
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  // Mobile WebKit has no wheel: send the event of a finger and the scroll that it causes.
  const y = () => page.evaluate(() => Math.round(scrollY));
  let previous = NaN;
  await expect.poll(async () => { const now = await y(); const still = now === previous; previous = now; return still; }, { intervals: [150] }).toBe(true);
  if (isMobile) await page.evaluate(() => { dispatchEvent(new Event('touchmove')); scrollBy({ top: 900, behavior: 'instant' }); });
  else { await page.mouse.move(700, 400); await page.mouse.wheel(0, 900); }
  await expect.poll(async () => Math.abs(await gap(page, 'general-helpers'))).toBeGreaterThan(300);
  release();
  await page.waitForLoadState('load');
  await settle(page);
  expect(Math.abs(await gap(page, 'general-helpers'))).toBeGreaterThan(300);

  // A reload puts back the position of the reader. Firefox and WebKit go to the section of the URL themselves.
  if (browserName !== 'chromium') return;
  await scrollPage(page, 300);
  await page.reload();
  await settle(page);
  await expect.poll(y).toBeLessThan(400);
});

test('the outline shows the section at the top of the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/commands/');
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('.docs-outline summary').click();
  // The headings of level 4 are also in the outline.
  for (const name of ['extract', 'ff and ft', 'fanprofile', 'dusage, bigfiles, and path', 'ports and myip', 'fkill and fbr']) {
    await expect(outline(page).getByRole('link', { name, exact: true })).toBeVisible();
  }
  const current = outline(page).locator('[aria-current="location"]');
  await expect(current).toHaveCount(0);
  for (const [id, name] of [['zhelp', 'zhelp'], ['ff-and-ft', 'ff and ft'], ['zdoctor', 'zdoctor']]) {
    await page.locator(`#${id}`).evaluate((heading) => heading.scrollIntoView({ behavior: 'instant' }));
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText(name);
  }
  // Between two headings, the current section is the one that the reader is in.
  await page.evaluate(() => scrollBy({ top: 150, behavior: 'instant' }));
  await expect(current).toHaveText('zdoctor');
  // A short last section cannot reach the top, but its link still marks it.
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await expect(current).toHaveText('fkill and fbr');
  await outline(page).getByRole('link', { name: 'ports and myip', exact: true }).click();
  await expect(current).toHaveText('ports and myip');
});

test('each Guide page links to Get started and Troubleshooting', async ({ page }) => {
  for (const route of ['/docs/', '/docs/nix/']) {
    await page.goto(route);
    if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('[data-docs-menu] summary').click();
    const navigation = page.getByRole('navigation', { name: 'Guide navigation', exact: true });
    await expect(navigation.getByRole('link', { name: 'Get started', exact: true })).toHaveAttribute('href', '/get-started/');
    await expect(navigation.getByRole('link', { name: 'Troubleshooting', exact: true })).toHaveAttribute('href', '/troubleshooting/');
  }
  // On the overview, both links come before the text that names the README on GitHub.
  await page.goto('/docs/');
  const links = await page.locator('.docs-reading a').evaluateAll((elements) => elements.map((element) => element.getAttribute('href')));
  expect(links.indexOf('/get-started/')).toBeGreaterThanOrEqual(0);
  expect(links.indexOf('/troubleshooting/')).toBeLessThan(links.findIndex((href) => href?.endsWith('README.md')));
});

test('the sidebar shows the current section and does not move the page', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'The sidebar is only on a desktop.');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/commands/#fkill-and-fbr');
  const current = outline(page).locator('[aria-current="location"]');
  await expect(current).toHaveText('fkill and fbr');
  await expect(current).toBeInViewport({ ratio: 1 });
  await settle(page);
  const position = await page.evaluate(() => scrollY);
  // The reader can scroll the sidebar, and it stays there until the section changes.
  await page.locator('.docs-sidebar').evaluate((sidebar) => { sidebar.scrollTop = 0; });
  await settle(page);
  expect(await page.locator('.docs-sidebar').evaluate((sidebar) => sidebar.scrollTop)).toBe(0);
  expect(await page.evaluate(() => scrollY)).toBe(position);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.evaluate(() => document.getElementById('zdoctor')!.scrollIntoView({ behavior: 'instant' }));
  await expect(current).toHaveText('zdoctor');
  await expect(current).toBeInViewport({ ratio: 1 });
});

test('Back and Forward between a page and a section from the address bar keep both positions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/themes/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const y = () => page.evaluate(() => Math.round(scrollY));
  await scrollPage(page, 250);
  // The browser makes this entry, not the router.
  await page.evaluate(() => { location.hash = 'custom-palette-contract'; });
  await landsBelowHeader(page, 'custom-palette-contract');
  await settle(page);
  await scrollPage(page, 700);
  for (let round = 0; round < 2; round += 1) {
    await page.goBack();
    await expect.poll(y).toBe(250);
    await settle(page);
    expect(await y()).toBe(250);
    await page.goForward();
    await expect.poll(y).toBe(700);
    await settle(page);
    expect(await y()).toBe(700);
  }
  await page.reload();
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.goBack();
  await expect.poll(y).toBe(250);
});

test('Back and Forward between two sections keep the position of each section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/packages/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const y = () => page.evaluate(() => Math.round(scrollY));
  const links = outline(page).locator('a');
  const positions: number[] = [];
  for (const link of [links.first(), links.last()]) {
    await link.evaluate((element: HTMLElement) => element.click());
    await settle(page);
    positions.push(await y());
  }
  const [first, last] = positions;
  expect(last - first).toBeGreaterThan(500);
  for (let round = 0; round < 2; round += 1) {
    await page.goBack();
    await expect.poll(y).toBe(first);
    await settle(page);
    expect(await y()).toBe(first);
    await page.goForward();
    await expect.poll(y).toBe(last);
    await settle(page);
    expect(await y()).toBe(last);
  }
});

test('"Back to top" during a search keeps the query and does not get the page again', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/themes/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const input = page.getByRole('searchbox', { name: 'Search the Guide', exact: true });
  await input.fill('git');
  await expect(page.getByRole('list', { name: 'Guide search results' })).toBeVisible();
  let requests = 0;
  page.on('request', (request) => { if (new URL(request.url()).pathname === '/docs/themes/') requests += 1; });
  await scrollPage(page, 600);
  await page.locator('a.footer-top').click();
  await expect(page).toHaveURL(/\?q=git#top$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await settle(page);
  await expect(input).toHaveValue('git');
  expect(requests).toBe(0);
});
