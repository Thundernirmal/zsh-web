import { expect, test } from '@playwright/test';

test('home preloads its shared assets and only search pages preload React', async ({ page }) => {
  const { readFile } = await import('node:fs/promises');
  const headers = await readFile('dist/_headers', 'utf8');
  await page.goto('/');
  const css = await page.locator('link[rel="stylesheet"]:not([media])').first().getAttribute('href');
  const router = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(entry => new URL(entry.name).pathname).find(path => path.startsWith('/_astro/router.')));
  expect(router).toBeTruthy();
  expect(headers).toContain(`\n/\n  Link: <${css}>; rel=preload; as=style, <${router}>; rel=preload; as=script; crossorigin`);
  for (const route of ['/', '/docs/', '/commands/', '/tips/']) {
    await page.goto(route);
    const links = await page.locator('link[rel="modulepreload"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
    if (route === '/' || route === '/docs/') {
      expect(links).toEqual([]);
    } else {
      const island = page.locator('[data-search-page] astro-island');
      expect(links).toEqual([await island.getAttribute('component-url'), await island.getAttribute('renderer-url')]);
    }
  }
});
