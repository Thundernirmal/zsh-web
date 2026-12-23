import { expect, test } from '@playwright/test';
import { serveDist } from './pages-host';

test('a hover and a click on the Guide link make one document request', async ({ page, isMobile }) => {
	test.skip(isMobile, 'A phone has no hover.');
	const server = await serveDist();
	try {
		await page.goto(`${server.origin}/get-started/`);
		server.requests.length = 0;
		const documents = () => server.requests.filter((path) => path === '/docs/').length;
		const link = page.locator('[data-site-header] .site-nav-link[href="/docs/"]');
		await link.hover();
		await expect.poll(documents).toBe(1);
		await page.waitForTimeout(500);
		await link.click();
		await expect(page).toHaveURL(`${server.origin}/docs/`);
		await expect(page.locator('.docs-grid')).toBeVisible();
		expect(documents()).toBe(1);
	} finally {
		await server.close();
	}
});
