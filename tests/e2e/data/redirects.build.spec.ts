import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// Cloudflare Pages applies this file, but the preview server does not. The test
// checks each rule, and that the new page is in the build.
const rules = readFileSync('dist/_redirects', 'utf8')
  .split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => line.split(/\s+/));

test('the old command URLs redirect to the pages with a readable URL', async ({ request }) => {
  const moved = {
    'item-a3d4a7': ['dot-dot', '..'],
    'item-0ac31c': ['dot-dot-dot', '...'],
    'item-28256a': ['dot-dot-dot-dot', '....'],
    'item-280c94': ['dash', '-'],
  };
  expect(rules).toEqual(Object.entries(moved).flatMap(([from, [to]]) => [
    [`/commands/${from}`, `/commands/${to}/`, '301'],
    [`/commands/${from}/`, `/commands/${to}/`, '301'],
  ]));
  for (const [from, [to, name]] of Object.entries(moved)) {
    const page = await request.get(`/commands/${to}/`);
    expect(page.status(), to).toBe(200);
    expect(await page.text()).toContain(`>${name}</h1>`);
    // A rule must not hide a page that exists.
    expect((await request.get(`/commands/${from}/`)).status(), from).toBe(404);
  }
});

test('internal links and the sitemap use the readable command URLs', async ({ request }) => {
  for (const route of ['/', '/commands/', '/commands/zwork/', '/sitemap-0.xml']) {
    const html = await (await request.get(route)).text();
    expect(html, route).toContain('/commands/dot-dot/');
    expect(html, route).not.toContain('/commands/item-');
  }
});
