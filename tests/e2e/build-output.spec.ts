import { expect, test } from '@playwright/test';
import legacyLinks from '../../src/data/docs-links.json' with { type: 'json' };

// Contracts on the emitted HTML, CSS and chunks, which no browser engine
// changes, so these run once, in the desktop Chromium project.

test('every generated legacy target exists in rendered topic HTML', async ({ request }) => {
  const pages = new Map<string, string>();
  for (const url of Object.values(legacyLinks)) {
    const [route, anchor] = url.split('#');
    if (!pages.has(route)) {
      const response = await request.get(route);
      expect(response.status(), route).toBe(200);
      pages.set(route, await response.text());
    }
    expect(pages.get(route), url).toContain(`id="${anchor}"`);
  }
});

test('emitted legacy-link CSS keeps its hiding rule independent of :has support', async ({ page, request }) => {
  await page.goto('/docs/');
  const paths = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  const rules: string[] = [];
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    rules.push(...Array.from((await response.text()).matchAll(/[^{}]*\[data-legacy-links\][^{}]*\{[^{}]*\}/g), (match) => match[0]));
  }
  expect(rules.length).toBeGreaterThan(0);
  expect(rules.join('')).not.toContain(':has(');
  expect(rules.join('')).toMatch(/a:not\(:target\)[^{]*\{[^}]*display:none/);
});

test('docs routes use the same external controller chunk', async ({ page, request }) => {
  const controllers = new Set<string>();
  const inspectLoadedScripts = async () => {
    const urls = await page.evaluate(() => performance.getEntriesByType('resource')
      .map((entry) => entry.name).filter((url) => new URL(url).pathname.endsWith('.js')));
    for (const url of urls) {
      const response = await request.get(url);
      expect(response.ok()).toBe(true);
      if ((await response.text()).includes('data-docs-search')) controllers.add(new URL(url).pathname);
    }
  };
  await page.goto('/');
  await inspectLoadedScripts();
  expect(controllers.size).toBe(0);
  for (const path of ['/docs/', '/docs/nix/']) {
    await page.goto(path);
    await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
    await inspectLoadedScripts();
    expect(controllers.size).toBe(1);
  }
});

test('site chrome uses Lucide icons rather than arrow glyphs', async ({ page }) => {
  for (const route of ['/', '/commands/', '/commands/upkg/', '/docs/', '/docs/finders/', '/tips/']) {
    await page.goto(route);
    const chrome = await page.locator('[data-site-header], footer, .docs-breadcrumb, .home-cta, main > a.footer-link').allTextContents();
    expect(chrome.join(' '), route).not.toMatch(/[↗↖→←↑↓]/);
  }
});

test('home preloads its shared assets and only search pages preload React', async ({ page }) => {
  const { readFile } = await import('node:fs/promises');
  const headers = await readFile('dist/_headers', 'utf8');
  await page.goto('/');
  const css = await page.locator('link[rel="stylesheet"]').first().getAttribute('href');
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
