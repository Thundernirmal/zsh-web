import { expect, test } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

test('client-side route transitions complete without console errors', async ({ page, browserName }) => {
	const errors: string[] = [];
	// Allow extra time for WebKit navigation under parallel Linux workers;
	// performance budgets remain in performance.spec.ts.
	const navigationTimeout = browserName === 'webkit' ? 10_000 : 5_000;
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));

	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	await page.getByRole('link', { name: 'Commands', exact: true }).click();
	await expect(page).toHaveURL(/\/commands\/?$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await page.getByRole('link', { name: 'Tips', exact: true }).click();
	await expect(page).toHaveURL(/\/tips\/?$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await page.locator('header a[href="/"]:visible').first().click();
	await expect(page).toHaveURL(/\/$/, { timeout: navigationTimeout });
	await expect(page.getByRole('heading', { name: "Nirmal's Shell", level: 1 })).toBeVisible();
	await page.goto('/404.html');
	await expect(page.getByRole('heading', { name: 'Command not found.' })).toBeVisible();

	expect(errors).toEqual([]);
});
