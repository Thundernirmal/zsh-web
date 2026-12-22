import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('filtered and expanded reference states have no accessibility violations', async ({ page }) => {
	await page.goto('/commands/?q=upkg&type=function&cat=packages&command=function%3Aupkg');
	await expect(page.locator('[data-command="upkg"] [data-slot="accordion-content"]')).toBeVisible();
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations).toEqual([]);
});
