import { expect, test } from '@playwright/test';
import source from '../../../src/data/source.json' with { type: 'json' };

test('the footer returns to the top of long pages', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const backToTop = page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true });
	await expect(backToTop).toHaveAttribute('href', '#top');
	await backToTop.click();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
	await expect(page).toHaveURL(/\/docs\/#top$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
	// The guide's legacy-heading redirect leaves the page's own anchor alone.
	await page.reload();
	await expect(page).toHaveURL(/\/docs\/#top$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('footer shows the source date in a readable, machine-tagged form', async ({ page }) => {
	await page.goto('/');
	const date = page.locator('footer time');
	await expect(date).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
	await expect(date).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
	const iso = await date.getAttribute('datetime');
	expect(await date.textContent()).toBe(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)));
});

test('the footer names the shell release and links to it', async ({ page }) => {
	await page.goto('/troubleshooting/');
	const release = page.getByRole('contentinfo').getByRole('link', { name: `${source.release} (opens in a new tab)`, exact: true });
	await expect(release).toBeVisible();
	await expect(release).toHaveAttribute('href', `${source.repository}/releases/tag/${source.release}`);
	for (const link of await page.getByRole('contentinfo').locator('a:not(.footer-top)').all()) {
		expect(await link.evaluate((element) => getComputedStyle(element).fontWeight)).toBe('400');
	}
});
