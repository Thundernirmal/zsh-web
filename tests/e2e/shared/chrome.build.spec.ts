import { expect, test } from '@playwright/test';

test('site chrome uses Lucide icons rather than arrow glyphs', async ({ page }) => {
  for (const route of ['/', '/commands/', '/commands/upkg/', '/docs/', '/docs/finders/', '/tips/']) {
    await page.goto(route);
    const chrome = await page.locator('[data-site-header], footer, .docs-breadcrumb, .home-cta, main > a.footer-link').allTextContents();
    expect(chrome.join(' '), route).not.toMatch(/[↗↖→←↑↓]/);
  }
});
