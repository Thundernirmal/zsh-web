import { expect, test } from '@playwright/test';
import { headerLink, scrollPage } from '../helpers';

test('the line below the header shows only after the page scrolls', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const alpha = () => page.locator('[data-site-header]').evaluate((header) => {
		const color = getComputedStyle(header).borderBottomColor;
		return color === 'rgba(0, 0, 0, 0)' || color === 'transparent' ? 'hidden' : 'visible';
	});
	for (const route of ['/', '/commands/', '/docs/packages/']) {
		await page.goto(route);
		await expect.poll(alpha, route).toBe('hidden');
		await scrollPage(page, 300);
		await expect.poll(alpha, route).toBe('visible');
		await scrollPage(page, 0);
		await expect.poll(alpha, route).toBe('hidden');
	}
	// A new page starts at the top, and Back returns to the old position.
	await scrollPage(page, 300);
	await headerLink(page, '/tips/').evaluate((link: HTMLElement) => link.click());
	await expect(page).toHaveURL(/\/tips\/$/);
	await expect.poll(alpha).toBe('hidden');
	await page.goBack();
	await expect(page).toHaveURL(/\/docs\/packages\/$/);
	await expect.poll(alpha).toBe('visible');
});
