import { expect, test } from '@playwright/test';

test('a table with two columns shows both columns on a phone', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/docs/commands/');
    const table = page.locator('.markdown-doc table').filter({ hasText: 'mkcd <dir>' });
    const edge = await table.evaluate((element) => element.getBoundingClientRect().right);
    const right = (locator: ReturnType<typeof page.locator>) => locator.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().right;
    });
    expect(await right(table.getByRole('columnheader', { name: 'Function', exact: true })), `${width}px header`).toBeLessThanOrEqual(edge);
    for (const cell of await table.getByRole('cell').all()) expect(await right(cell), `${width}px cell`).toBeLessThanOrEqual(edge);
    expect(await table.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    // The description is below its command, not next to it.
    const [command, description] = await Promise.all([0, 1].map((index) => table.getByRole('cell').nth(index).boundingBox()));
    expect(description!.y).toBeGreaterThanOrEqual(command!.y + command!.height - 1);
  }
});

test('a wide table uses the full column, and its last column is visible at 1440px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docs/packages/');
  await page.evaluate(() => document.fonts.ready);
  const table = page.locator('.markdown-doc table').filter({ hasText: 'Check for updates' });
  const header = await table.getByRole('columnheader', { name: 'Upgrade', exact: true }).boundingBox();
  const box = await table.boundingBox();
  expect(header!.x + header!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
  expect(await table.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  // Text keeps its measure, and the Guide ends where the lists of the site end.
  expect((await page.locator('.markdown-doc > p').first().boundingBox())!.width).toBeLessThan(800);
  const guide = (await page.locator('.docs-reading').boundingBox())!;
  await page.goto('/commands/');
  const list = (await page.locator('.reading-width').first().boundingBox())!;
  expect(Math.abs(guide.x + guide.width - list.x - list.width)).toBeLessThanOrEqual(1);
});

test('only content that scrolls is a Tab stop, with a name', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const scrollers = page.locator('.markdown-doc :is(table, pre)');
  const wrong = () => scrollers.evaluateAll((elements) => elements.filter((element) => {
    const scrolls = element.scrollWidth > element.clientWidth;
    return element.hasAttribute('tabindex') !== scrolls || element.hasAttribute('aria-label') !== scrolls;
  }).length);
  for (const route of ['/docs/packages/', '/docs/shell-basics/', '/docs/commands/']) {
    await page.goto(route);
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    await expect.poll(wrong, route).toBe(0);
    await expect(scrollers.first(), route).not.toHaveAttribute('tabindex');
  }
  // A narrower window makes a table scroll, and a wider one makes it fit again.
  await page.goto('/docs/packages/');
  const table = page.locator('.markdown-doc table').filter({ hasText: 'Check for updates' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table).toHaveAttribute('tabindex', '0');
  await expect(table).toHaveAttribute('aria-label', 'Scrollable table');
  await expect.poll(wrong).toBe(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(table).not.toHaveAttribute('tabindex');
});

test('inline code does not break in the middle of an option', async ({ page }) => {
  for (const topic of ['finders', 'commands', 'packages', 'nix', 'themes', 'safety']) {
    await page.goto(`/docs/${topic}/`);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const broken = await page.locator('.markdown-doc :not(pre) > code').evaluateAll((codes) => codes.flatMap((code) => {
        const text = code.firstChild as Text;
        return [...text.data.matchAll(/(?<![\w-])--?[A-Za-z][\w-]*/g)].filter((option) => {
          const range = document.createRange();
          range.setStart(text, option.index);
          range.setEnd(text, option.index + option[0].length);
          return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1;
        }).map(() => text.data);
      }));
      expect(broken, `${topic} at ${width}px`).toEqual([]);
    }
  }
});
