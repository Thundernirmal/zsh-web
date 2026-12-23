import { expect, test } from '@playwright/test';

test('expanded command details use the mobile typography and heading contract', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/commands/?command=function%3Aupkg');

	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-slot="accordion-content"]')).toBeVisible();
	await expect(command.locator('h2')).toHaveCount(1);
	expect(await command.locator('h3').count()).toBeGreaterThan(0);
	await expect(command.locator('h4')).toHaveCount(0);

	const roleSizes = await page.evaluate(() => {
		const size = (selector: string) => {
			const element = document.querySelector<HTMLElement>(selector);
			return element ? Number.parseFloat(getComputedStyle(element).fontSize) : 0;
		};
		return {
			command: size('[data-command="upkg"] h2 [translate="no"]'),
			heading: size('[data-command="upkg"] [data-detail-section-heading]'),
			label: size('[data-command="upkg"] [data-detail-label]'),
			body: size('[data-command="upkg"] [data-detail-body]'),
			code: size('[data-command="upkg"] [data-detail-code]'),
		};
	});

	expect(roleSizes.command).toBeGreaterThanOrEqual(18);
	expect(roleSizes.heading).toBeGreaterThanOrEqual(16);
	expect(roleSizes.label).toBeGreaterThanOrEqual(16);
	expect(roleSizes.body).toBeGreaterThanOrEqual(16);
	expect(roleSizes.code).toBeGreaterThanOrEqual(16);
});

test('copy controls meet touch target dimensions in expanded references', async ({ page }) => {
	await page.goto('/commands/?command=function%3Aupkg');
	const command = page.locator('[data-command="upkg"]');
	await expect(command.locator('[data-slot="accordion-content"]')).toBeVisible();
	const buttons = command.getByRole('button', { name: /Copy/ });
	expect(await buttons.count()).toBeGreaterThan(0);
	for (const button of await buttons.all()) {
		if (!(await button.isVisible())) continue;
		const box = await button.boundingBox();
		expect(box?.height).toBeGreaterThanOrEqual(44);
		expect(box?.width).toBeGreaterThanOrEqual(44);
	}
});

test('copy controls keep 44px targets on touch tablets', async ({ page }) => {
	for (const width of [820, 1180]) {
		await page.setViewportSize({ width, height: 820 });
		await page.goto('/commands/upkg/');
		const buttons = page.locator('main button').filter({ visible: true });
		expect(await buttons.count()).toBeGreaterThan(2);
		for (const button of await buttons.all()) {
			const box = await button.boundingBox();
			expect(box?.height, `${width}px`).toBeGreaterThanOrEqual(44);
			expect(box?.width, `${width}px`).toBeGreaterThanOrEqual(44);
		}
		const links = page.locator('main').locator('[data-command-badges] a, [data-guide-mentions] > li > a, [data-related-commands] a');
		for (const link of await links.all()) expect((await link.boundingBox())?.height, `${width}px`).toBeGreaterThanOrEqual(44);
	}
});
