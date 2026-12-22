import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('without JavaScript, no page shows a control that has no effect', async ({ page }) => {
	for (const route of ['/', '/get-started/', '/troubleshooting/', '/404.html']) {
		await page.goto(route);
		const snippets = page.locator('[data-shell-snippet]');
		if (route !== '/404.html') expect(await snippets.count()).toBeGreaterThan(0);
		// A submit button operates without a script.
		await expect(page.locator('main button:not([type="submit"])').filter({ visible: true }), route).toHaveCount(0);
		await expect(page.locator('main .keyboard-hint').filter({ visible: true }), route).toHaveCount(0);
	}
	await page.goto('/');
	await page.locator('.home-search input').fill('ripgrep');
	await page.locator('.home-search input').press('Enter');
	await expect(page).toHaveURL(/\/commands\/\?q=ripgrep$/);
});
