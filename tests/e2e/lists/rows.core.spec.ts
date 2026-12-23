import { expect, test, type Page } from '@playwright/test';
import { waitForSearchIsland } from '../helpers';

const row = (page: Page, name: string) => page.locator(`[data-command="${name}"]`);
const trigger = (page: Page, name: string) => row(page, name).locator('[data-slot="accordion-trigger"]');
const top = (page: Page, name: string) => row(page, name).evaluate((element) => element.getBoundingClientRect().top);

test('a row stays at its position when the open row above it closes', async ({ page }) => {
	await page.goto('/commands/');
	await waitForSearchIsland(page);
	await trigger(page, 'cgm').click();
	await expect(row(page, 'cgm').locator('[data-slot="accordion-content"]')).toBeVisible();
	await trigger(page, 'cgm-check').evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
	const before = await top(page, 'cgm-check');
	await trigger(page, 'cgm-check').click();
	await expect(row(page, 'cgm-check').locator('[data-slot="accordion-content"]')).toBeVisible();
	await expect(row(page, 'cgm').locator('[data-slot="accordion-content"]')).toHaveCount(0);
	await page.waitForTimeout(400);
	expect(Math.abs(await top(page, 'cgm-check') - before)).toBeLessThanOrEqual(2);
	await expect(trigger(page, 'cgm-check')).toBeInViewport();
});

test('the list of matching fields is fully visible', async ({ page }) => {
	await page.goto('/commands/?q=manager');
	await waitForSearchIsland(page);
	const matches = page.getByText(/^Match: /);
	await expect(matches.first()).toBeVisible();
	for (const label of await matches.all()) {
		const cut = await label.evaluate((element) => [element.scrollWidth - element.clientWidth, element.scrollHeight - element.clientHeight]);
		expect(Math.max(...cut), await label.innerText()).toBeLessThanOrEqual(0);
	}
});
