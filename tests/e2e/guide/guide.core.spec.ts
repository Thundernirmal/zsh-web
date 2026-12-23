import { expect, test } from '@playwright/test';
import { expectRoute, headerLink, waitForSearchIsland } from '../helpers';
import { guideTopics } from '../../../src/lib/guide-topics.mjs';
import snapshot from '../../../src/data/source.json' with { type: 'json' };

test('maintenance instructions have their own accessible guide page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs/shell-basics/');
  const pipeAlias = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'G', exact: true }) });
  await expect(pipeAlias.getByRole('cell')).toHaveCount(3);
  await expect(pipeAlias.getByRole('cell').nth(1)).toHaveText('| grep');
  await expect(pipeAlias.getByRole('cell').nth(2)).toHaveText('git log G fix');
  await page.goto('/docs/#maintenance-and-verification');
  await expect(page.getByRole('heading', { name: 'Maintenance and checks', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Required checks', level: 3, exact: true })).toBeVisible();
  // Phones drop the breadcrumb: the topic menu already leads back, and the topic starts sooner.
  const back = page.getByRole('link', { name: 'Back to the Guide', exact: true });
  if ((page.viewportSize()?.width ?? 0) < 640) {
    await expect(back).toBeHidden();
    await page.locator('[data-docs-menu] summary').click();
    await page.locator('[data-docs-menu]').getByRole('link', { name: 'Overview', exact: true }).click();
  } else await back.click();
  await expect(page.getByRole('heading', { name: 'Guide', level: 1 })).toBeVisible();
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
  await page.getByRole('navigation', { name: 'Guide navigation', exact: true }).getByRole('link', { name: /Nix profiles/ }).click();
  await expect(page.getByRole('heading', { name: 'Nix profiles', level: 1 })).toBeVisible();
  await expect(menu.locator('a[aria-current="page"]')).toContainText('Nix profiles');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.goto('/docs/#nix-profile-manager-npkg');
  await expect(page).toHaveURL(/\/docs\/nix\/#nix-profile-manager-npkg$/);
  await expect(page.getByRole('heading', { name: 'Nix profile manager: npkg', level: 2 })).toBeVisible();
  // Phones open the in-article outline; desktop lists sections under the active topic.
  const desktop = (page.viewportSize()?.width ?? 0) >= 1024;
  if (desktop) await expect(page.locator('.docs-outline')).toBeHidden();
  else await page.locator('.docs-outline summary').click();
  const sections = desktop
    ? page.getByRole('navigation', { name: 'Guide navigation', exact: true }).getByRole('group', { name: 'On this page', exact: true })
    : page.getByRole('navigation', { name: 'On this page', exact: true });
  await sections.getByRole('link', { name: 'Picker cache and dependencies', exact: true }).click();
  await expect(page).toHaveURL(/#picker-cache-and-dependencies$/);
  await expect(page.getByRole('heading', { name: 'Picker cache and dependencies', exact: true })).toBeInViewport();
  await headerLink(page, '/commands/').click();
  await expectRoute(page, '/commands/');
  await waitForSearchIsland(page);
  await page.getByRole('searchbox').fill('npkg');
  await expect(page).toHaveURL(/q=npkg/);
});

test('guide sidebar keeps every keyboard-focused topic visible in a short viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto('/docs/maintenance/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  const navigation = page.getByRole('navigation', { name: 'Guide navigation', exact: true });
  await expect(navigation.locator('[data-topic-link]')).toHaveCount(guideTopics.length + 1);
  // The active topic's sections are listed in place, so Tab visits them in DOM order too.
  await expect(navigation.getByRole('group', { name: 'On this page', exact: true })).toBeVisible();
  const links = navigation.getByRole('link');
  for (const fontSize of ['100%', '200%']) {
    await page.locator('html').evaluate((element, value) => { element.style.fontSize = value; }, fontSize);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    // Let the shared header's ResizeObserver publish its new sticky offset.
    await expect.poll(() => page.locator('[data-site-header]').evaluate((header) =>
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height')) === Math.round(header.getBoundingClientRect().height),
    )).toBe(true);
    await links.first().focus();
    for (let index = 0; index < await links.count(); index += 1) {
      const link = links.nth(index);
      await expect(link).toBeFocused();
      await expect.poll(() => link.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const header = document.querySelector('[data-site-header]')!.getBoundingClientRect();
        return box.top >= header.bottom && box.bottom <= innerHeight;
      }), { message: `Topic ${index} at ${fontSize} text size stays in view` }).toBe(true);
      if (index + 1 < await links.count()) await page.keyboard.press('Tab');
    }
    expect(await page.locator('.docs-sidebar').evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  }
});

test('custom docs topic layouts reflow from 320px to 1440px', async ({ page }) => {
  // Load each topic once and resize through the widths; layout is CSS-driven.
  for (const topic of guideTopics) {
    await page.goto(`/docs/${topic.slug}/`);
    for (const width of [320, 390, 667, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, content: document.querySelector('.markdown-doc > :is(p, ul, ol)')?.getBoundingClientRect().width ?? 0 }));
      expect(layout.document, `${topic.slug} at ${width}px`).toBeLessThanOrEqual(layout.viewport);
      expect(layout.content).toBeGreaterThan(0);
      expect(layout.content).toBeLessThanOrEqual(800);
    }
  }
});

test('guide navigation has its final responsive state with JavaScript disabled', async ({ browser, baseURL }) => {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(new URL('/docs/', baseURL).href);
      await expect(page.getByRole('searchbox', { name: 'Search the Guide', exact: true })).not.toBeVisible();
      await expect(page.getByText('The Guide search must have JavaScript. Select a topic.', { exact: true })).toBeVisible();
      const navigation = page.getByRole('navigation', { name: 'Guide navigation', exact: true });
      if (width < 1024) {
        await expect(navigation).not.toBeVisible();
        const summary = page.locator('[data-docs-menu] summary');
        await summary.focus();
        await summary.press('Enter');
      }
      await expect(navigation).toBeVisible();
      await expect(navigation.locator('[data-topic-link]')).toHaveCount(guideTopics.length + 1);
      await navigation.getByRole('link', { name: /Nix profiles/ }).click();
      await expect(page.getByRole('heading', { name: 'Nix profiles', level: 1 })).toBeVisible();
    } finally { await context.close(); }
  }
});

test('narrow guide tables preserve copy-sensitive identifiers and scroll by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/docs/shell-basics/');
  await page.evaluate(() => document.fonts.ready);
  // One line of text, in a table that becomes a list and in a table that scrolls.
  for (const identifier of ['INTERACTIVE_COMMENTS', 'git log G fix']) {
    const code = page.locator('.markdown-doc td code').getByText(identifier, { exact: true });
    expect(await code.evaluate((element) => { const range = document.createRange(); range.selectNodeContents(element); return range.getClientRects().length; })).toBe(1);
  }
  const table = page.locator('.markdown-doc table').filter({ hasText: 'git log G fix' });
  await expect(table).toHaveAttribute('tabindex', '0');
  expect(await table.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await table.focus();
  await table.press('ArrowRight');
  await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test('the Guide names its shell release and links to its source', async ({ page }) => {
  await page.goto('/docs/');
  const source = page.getByRole('complementary', { name: 'Guide source' });
  const release = source.getByRole('link', { name: `Shell release ${snapshot.release} (opens in a new tab)`, exact: true });
  await expect(release).toBeVisible();
  await expect(release).toHaveAttribute('href', `${snapshot.repository}/releases/tag/${snapshot.release}`);
  const commit = source.getByRole('link', { name: /^Source commit [a-f0-9]{8} \(opens in a new tab\)$/ });
  await expect(commit).toHaveAttribute('href', /\/tree\/[a-f0-9]{40}$/);
  expect(await commit.evaluate((link) => getComputedStyle(link).textDecorationLine)).toContain('underline');
  await commit.focus();
  await expect(commit).toBeFocused();
  await expect(source.getByRole('link', { name: 'Open GUIDE.md (opens in a new tab)', exact: true })).toBeVisible();
});

test('guide prose links command mentions to their static references', async ({ page }) => {
  await page.goto('/docs/commands/');
  const article = page.locator('.markdown-doc');
  const zhelp = article.locator('a[href="/commands/zhelp/"]').first();
  await expect(zhelp).toHaveText('zhelp');
  await expect(zhelp.locator('code')).toHaveCount(1);
  await expect(article.locator('pre a')).toHaveCount(0);
  await expect(article.locator(':is(h1, h2, h3, h4) a[href^="/commands/"]')).toHaveCount(0);
  await zhelp.click();
  await expect(page).toHaveURL(/\/commands\/zhelp\/$/);
  await expect(page.getByRole('heading', { name: 'zhelp', level: 1 })).toBeVisible();

  // Subcommand mentions reach the action page, and a command links once per section.
  await page.goto('/docs/credentials/');
  await expect(page.locator('.markdown-doc a[href="/commands/cgm-check/"]').first()).toHaveText(/^cgm check/);
  const perSection = await page.locator('.markdown-doc').evaluate((root) => {
    const counts: number[] = [];
    let current = new Map<string, number>();
    for (const element of root.querySelectorAll('h2, a[href^="/commands/"]')) {
      if (element.tagName === 'H2') { counts.push(...current.values()); current = new Map(); continue; }
      const href = element.getAttribute('href') ?? '';
      current.set(href, (current.get(href) ?? 0) + 1);
    }
    return Math.max(0, ...counts, ...current.values());
  });
  expect(perSection).toBe(1);
});

test('guide headings expose shareable section links', async ({ page }) => {
  await page.goto('/docs/packages/');
  const heading = page.getByRole('heading', { name: 'Detection', exact: true, level: 3 });
  const anchor = page.getByRole('link', { name: 'Link to section: Detection', exact: true });
  await expect(anchor).toHaveAttribute('href', '#detection');
  // The self-link sits beside the heading, so its accessible name is untouched.
  await expect(heading.getByRole('link')).toHaveCount(0);
  if (await page.evaluate(() => matchMedia('(hover: none)').matches)) {
    // Touch screens cannot hover, so the mark stays faintly visible.
    await expect(anchor).toHaveCSS('opacity', '0.6');
  } else {
    await expect(anchor).toHaveCSS('opacity', '0');
    await heading.hover();
    await expect(anchor).toHaveCSS('opacity', '1');
    await page.mouse.move(0, 0);
  }
  await anchor.focus();
  await expect(anchor).toHaveCSS('opacity', '1');
  await anchor.click();
  await expect(page).toHaveURL(/\/docs\/packages\/#detection$/);
  await expect(heading).toBeInViewport();
  await expect(page.locator('.markdown-doc :is(h2, h3, h4)')).toHaveCount(await page.locator('.markdown-doc .heading-anchor').count());
});

test('guide code blocks copy their exact contents and report failures', async ({ page }) => {
  await page.addInitScript(() => {
    const writes: string[] = [];
    Object.defineProperty(window, '__clipboardWrites', { value: writes });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
      if (document.documentElement.dataset.clipboardFails) throw new Error('blocked');
      writes.push(text);
    } } });
  });
  await page.goto('/docs/finders/');
  const block = page.locator('.markdown-doc .code-block').first();
  const button = block.getByRole('button', { name: 'Copy code', exact: true });
  await expect(button).toBeVisible();
  const expected = (await block.locator('pre').textContent())?.replace(/\n$/, '');
  expect(expected).toContain('z projects');
  await button.click();
  await expect(block.getByRole('button', { name: 'Copied to clipboard' })).toHaveText('Copied');
  await expect(block.getByRole('status')).toHaveText('Copied to clipboard');
  expect(await page.evaluate(() => (window as unknown as { __clipboardWrites: string[] }).__clipboardWrites)).toEqual([expected]);

  // The button lives in a toolbar above the code, never over it.
  await expect(block.locator('.code-block-bar')).toContainText('zsh');
  const [buttonBox, preBox] = await Promise.all([button.boundingBox(), block.locator('pre').boundingBox()]);
  expect((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0)).toBeLessThanOrEqual((preBox?.y ?? 0) + 0.5);
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    expect(buttonBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(buttonBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  }

  await page.evaluate(() => { document.documentElement.dataset.clipboardFails = 'true'; });
  await block.getByRole('button', { name: /^Cop/ }).click();
  const dialog = page.getByRole('dialog', { name: /\bcode\b/ });
  await expect(dialog.getByRole('textbox')).toHaveValue(expected ?? '');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(block.getByRole('status')).toHaveText('');
  await expect(block.getByRole('button', { name: 'Copy code', exact: true })).toBeFocused();
});

test('section links land just below the header on pages with code blocks above the target', async ({ page }) => {
  // Copy toolbars above the heading must not push it down after the router has scrolled. The
  // scroll padding allows for a taller header until the real one is measured, hence the range.
  const gap = () => page.locator('#general-helpers').evaluate((heading) =>
    Math.round(heading.getBoundingClientRect().top - document.querySelector('[data-site-header]')!.getBoundingClientRect().bottom));
  const landed = async () => {
    await expect(page).toHaveURL(/\/docs\/commands\/#general-helpers$/);
    await expect(page.locator('.markdown-doc pre:not([data-copy-ready])')).toHaveCount(0);
    await expect.poll(gap).toBeGreaterThanOrEqual(0);
    await expect.poll(gap).toBeLessThanOrEqual(48);
  };
  await page.goto('/docs/commands/#general-helpers');
  await landed();
  await page.goto('/commands/zwork/');
  await page.locator('main a[href="/docs/commands/#general-helpers"]').first().click();
  await landed();
  await page.goto('/docs/#general-helpers');
  await landed();
});

test('guide copy buttons stay clear of long code lines at every scroll position', async ({ page }) => {
  const long = 'upkg search ripgrep --only=apt,dnf,pacman,brew,flatpak,nix,npm --skip=paru --dry-run';
  await page.route('**/docs/finders/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<article[^>]*>/, `$&<pre data-long-fixture><code class="language-zsh">${long}\n${long} --sudo\nshort</code></pre>`);
    await route.fulfill({ response, body });
  });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/docs/finders/');
    const pre = page.locator('pre[data-long-fixture]');
    const button = page.locator('.code-block', { has: pre }).getByRole('button', { name: 'Copy code', exact: true });
    await expect(button).toBeVisible();
    expect(await pre.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    for (const position of ['start', 'middle', 'end']) {
      await pre.evaluate((element, where) => {
        const max = element.scrollWidth - element.clientWidth;
        element.scrollLeft = where === 'start' ? 0 : where === 'middle' ? max / 2 : max;
      }, position);
      const overlap = await pre.evaluate((element) => {
        const code = element.getBoundingClientRect();
        const control = element.closest('.code-block')!.querySelector('button')!.getBoundingClientRect();
        return control.bottom > code.top + 0.5 && control.top < code.bottom;
      });
      expect(overlap, `${width}px at ${position}`).toBe(false);
    }
  }
});

test('the guide overview links to its pinned source and opens its topics', async ({ page }) => {
  await page.goto('/docs/');
  await expect(page.getByRole('link', { name: 'Open GUIDE.md (opens in a new tab)', exact: true })).toHaveAttribute('href', /\/blob\/[0-9a-f]{40}\/GUIDE\.md$/);
  await expect(page.getByRole('link', { name: 'README.md (opens in a new tab)', exact: true })).toHaveAttribute('href', /\/blob\/[0-9a-f]{40}\/README\.md$/);
  await page.locator('.docs-card-grid').getByRole('link', { name: /Installation and requirements/ }).click();
  await expect(page.getByRole('heading', { name: 'Installation and requirements', level: 1 })).toBeVisible();
});

test('command links in the guide are protected from machine translation', async ({ page }) => {
  await page.goto('/docs/commands/');
  const links = page.locator('.markdown-doc a[href^="/commands/"]');
  expect(await links.count()).toBeGreaterThan(0);
  expect(await links.evaluateAll((elements) => elements.filter((element) => !element.closest('[translate="no"]')).map((element) => element.textContent))).toEqual([]);
});
