import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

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
    await expect(status).toHaveText('Wait for Commands…');
    await expect(commands).toHaveAttribute('aria-busy', 'true');
    expect(await bar()).not.toBe('none');
    if (isMobile) await tips.tap();
    else await tips.click();
    await expect(status).toHaveText('Wait for Tips…');
    await expect(commands).not.toHaveAttribute('aria-busy');
    await expect(tips).toHaveAttribute('aria-busy', 'true');
    documents.resolve();
    await expect(status).toHaveText('Wait for the search…');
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

test('guide sidebar and pagination announce loading without decorative or joined labels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/docs/');
  const status = page.locator('[data-navigation-status]');
  for (const selector of ['.docs-desktop-menu a[href="/docs/installation/"]', '.docs-pagination-next']) {
    const link = page.locator(selector);
    const target = await link.getAttribute('href');
    expect(target).toBeTruthy();
    const gate = Promise.withResolvers<void>();
    await page.route(`**${target}`, async route => {
      await gate.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await link.click();
      await expect(status).toHaveText('Wait for the page…');
    } finally {
      gate.resolve();
    }
    await page.waitForURL(`**${target}`);
    await expect(status).toBeEmpty();
  }
});

test('a fast page change shows no progress line, and the search does not start the line again', async ({ page }) => {
  await page.addInitScript(() => {
    const store = window as unknown as { lines: number };
    store.lines = 0;
    const tick = () => {
      const header = document.querySelector('[data-site-header]');
      if (header && getComputedStyle(header, '::after').content !== 'none') store.lines += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const lines = () => page.evaluate(() => (window as unknown as { lines: number }).lines);
  // Supply the page from memory, so that the page change is always shorter than the delay.
  const html = await (await page.request.get('/tips/')).text();
  await page.route('**/tips/', route => route.fulfill({ contentType: 'text/html', body: html }));
  const scripts = Promise.withResolvers<void>();
  await page.route('**/TipsExplorer.*.js', async route => {
    await scripts.promise;
    await route.continue();
  });
  await page.goto('/get-started/');
  await page.evaluate(() => {
    const setTimer = window.setTimeout.bind(window);
    // A loaded computer can need more than 200 ms for the change, so the delay is longer here.
    window.setTimeout = ((handler: TimerHandler, delay?: number) => setTimer(handler, delay === 200 ? 5000 : delay)) as typeof setTimeout;
  });
  try {
    await page.locator('[data-site-header] a[href="/tips/"]').click();
    await expect(page).toHaveURL(/\/tips\/$/);
    await expect(page.locator('[data-navigation-status]')).not.toBeEmpty();
    await page.waitForTimeout(400);
    expect(await lines()).toBe(0);
  } finally {
    scripts.resolve();
  }
});
