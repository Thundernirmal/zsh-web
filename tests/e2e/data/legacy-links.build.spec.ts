import { expect, test, type APIRequestContext } from '@playwright/test';
import legacyLinks from '../../../src/data/docs-links.json' with { type: 'json' };
import searchIndex from '../../../src/data/docs-search.json' with { type: 'json' };

// Contracts on the emitted HTML, CSS and chunks, which no browser engine
// changes, so these run once, in the desktop Chromium project.

async function expectRenderedTargets(request: APIRequestContext, urls: string[]) {
  const pages = new Map<string, string>();
  for (const url of urls) {
    const [route, anchor] = url.split('#');
    if (!pages.has(route)) {
      const response = await request.get(route);
      expect(response.status(), route).toBe(200);
      pages.set(route, await response.text());
    }
    if (anchor) expect(pages.get(route), url).toContain(`id="${anchor}"`);
  }
}

test('every generated legacy target exists in rendered topic HTML', async ({ request }) => {
  await expectRenderedTargets(request, Object.values(legacyLinks));
});

test('every search result opens a heading in rendered topic HTML', async ({ request }) => {
  await expectRenderedTargets(request, searchIndex.map((entry) => entry.url));
});
