import { expect, test } from '@playwright/test';
import legacyLinks from '../../../src/data/docs-links.json' with { type: 'json' };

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
