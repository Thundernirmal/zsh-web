import { expect, test } from '@playwright/test';

test('mobile guide navigation stays stable while controllers load slowly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return;
    let shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const layout = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
        if (!layout.hadRecentInput) shift += layout.value;
      }
      document.documentElement.dataset.layoutShift = String(shift);
    }).observe({ type: 'layout-shift', buffered: true });
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.layoutShift ??= '0'; }, { once: true });
  });
  await page.route('**/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await page.goto('/docs/');
  await expect(page.locator('[data-docs-search]')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const measurement = await page.locator('html').getAttribute('data-layout-shift');
  expect(measurement, 'A supported, registered layout-shift observer must publish a measurement').not.toBeNull();
  const shift = Number(measurement);
  expect(Number.isFinite(shift)).toBe(true);
  expect(shift).toBeGreaterThanOrEqual(0);
  expect(shift).toBeLessThan(0.1);
});
