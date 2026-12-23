import { expect, test } from '@playwright/test';
import { expectRoute, headerLink, waitForSearchIsland } from '../helpers';

test('client-side route transitions complete without console errors', async ({ page, browserName }) => {
	const errors: string[] = [];
	// Allow extra time for WebKit navigation under parallel Linux workers;
	// performance budgets remain in the performance specs.
	const navigationTimeout = browserName === 'webkit' ? 10_000 : 5_000;
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));

	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	await headerLink(page, '/commands/').click();
	await expectRoute(page, '/commands/', { timeout: navigationTimeout });
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await headerLink(page, '/tips/').click();
	await expectRoute(page, '/tips/', { timeout: navigationTimeout });
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	// Complete client:visible hydration before leaving the React island.
	await waitForSearchIsland(page);
	await headerLink(page, '/').click();
	await expectRoute(page, '/', { timeout: navigationTimeout });
	await page.goto('/404.html');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	expect(errors).toEqual([]);
});
