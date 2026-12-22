import { expect, test } from '@playwright/test';

test('no line of the Guide starts with the punctuation after inline code', async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const topic of ['installation', 'commands', 'packages']) {
      await page.goto(`/docs/${topic}/`);
      await page.evaluate(() => document.fonts.ready);
      const result = await page.locator('.markdown-doc').evaluate((guide) => {
        const starts: string[] = [];
        let total = 0;
        const texts = document.createTreeWalker(guide, NodeFilter.SHOW_TEXT);
        for (let text = texts.nextNode() as Text | null; text; text = texts.nextNode() as Text | null) {
          const before = text.previousSibling instanceof Element ? text.previousSibling : undefined;
          const code = before?.matches('code') ? before : before?.querySelector(':scope > code:last-child');
          if (!code || !/^[.,;:!?)]/.test(text.data)) continue;
          total += 1;
          const range = document.createRange();
          range.setStart(text, 0);
          range.setEnd(text, 1);
          if (range.getBoundingClientRect().top >= code.getBoundingClientRect().bottom - 2) starts.push(code.textContent + text.data.slice(0, 10));
        }
        return { total, starts };
      });
      expect(result.total, topic).toBeGreaterThan(10);
      expect(result.starts, `${topic} at ${width}px`).toEqual([]);
    }
  }
});
